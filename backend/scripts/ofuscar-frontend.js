/**
 * BUNNYDJPOS / DJPOS
 * © 2026 Juan Manuel Franco Rodríguez. Todos los derechos reservados.
 * Software de uso propietario y registrado. Prohibida su reproducción,
 * distribución o modificación sin autorización expresa del autor.
 */
/**
 * scripts/ofuscar-frontend.js — copia frontend/ a frontend-dist/ con el código comprimido y ofuscado, para que
 * quien descargue las páginas desde el navegador no reciba el código legible. El servidor sirve frontend-dist/
 * cuando existe; el repositorio (frontend/) no se toca, así «git pull» sigue funcionando.
 *
 * - Scripts en línea de cada página, js/*.js y pos-sw.js: sin comentarios ni espacios, y con las variables
 *   internas renombradas. Los nombres globales se conservan porque los usan los onclick="…" de las páginas.
 * - <style> en línea y css/*.css: comprimidos.  - Comentarios HTML: quitados.
 * Si un script no se puede procesar, se deja tal cual y se avisa (la página sigue funcionando).
 *
 * Uso (lo corre deploy.sh):  node backend/scripts/ofuscar-frontend.js
 */
'use strict';
const fs = require('fs'), path = require('path');
const RAIZ = path.join(__dirname, '..', '..'), SRC = path.join(RAIZ, 'frontend');
const DEST = path.join(RAIZ, 'frontend-dist'), TMP = DEST + '.tmp', VIEJO = DEST + '.viejo';
let esbuild; try { esbuild = require('esbuild'); } catch (e) { console.error('⚠ Falta esbuild (npm install en backend/). Se sigue sirviendo el frontend sin ofuscar.'); process.exit(1); }

const AVISO = '/*! DJPOS © 2026 Juan Manuel Franco Rodríguez. Software propietario: prohibida su copia, reproducción o uso sin licencia. */';
const avisos = [];
const js = (code, nombre, banner = true) => {
  try { return esbuild.transformSync(code, { loader: 'js', minify: true, legalComments: 'none', charset: 'utf8', sourcefile: nombre, ...(banner ? { banner: AVISO } : {}) }).code.trim(); }
  catch (e) { avisos.push(`${nombre}: ${String(e.message).split('\n')[0]}`); return null; }
};
const css = (code, nombre) => {
  try { return esbuild.transformSync(code, { loader: 'css', minify: true, legalComments: 'none', charset: 'utf8', sourcefile: nombre }).code.trim(); }
  catch (e) { avisos.push(`${nombre}: ${String(e.message).split('\n')[0]}`); return null; }
};

function html(src, nombre) {
  let n = 0;
  // scripts en línea (sin src) de JavaScript; los de datos (JSON-LD, plantillas) quedan iguales
  src = src.replace(/<script(\s[^>]*)?>([\s\S]*?)<\/script>/gi, (todo, attrs = '', cuerpo) => {
    if (/\ssrc\s*=/i.test(attrs) || !cuerpo.trim()) return todo;
    const t = (attrs.match(/\stype\s*=\s*["']?([^"'\s>]+)/i) || [])[1];
    if (t && !/^(text\/javascript|application\/javascript|module)$/i.test(t)) return todo;
    const r = js(cuerpo, `${nombre} (script ${++n})`, false); return r === null ? todo : `<script${attrs}>${r}</script>`;
  });
  src = src.replace(/<style(\s[^>]*)?>([\s\S]*?)<\/style>/gi, (todo, attrs = '', cuerpo) => {
    const r = css(cuerpo, `${nombre} (style)`); return r === null ? todo : `<style${attrs}>${r}</style>`;
  });
  // comentarios HTML (no los condicionales <!--[if …]>)
  src = src.replace(/<!--(?!\[if)[\s\S]*?-->/g, '');
  src = src.replace(/^[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n');
  // el aviso va después del <!doctype>, para no cambiar el modo en que el navegador pinta la página
  const marca = '<!-- DJPOS © 2026 Juan Manuel Franco Rodríguez. Software propietario: prohibida su copia. -->';
  return /^\s*<!doctype[^>]*>/i.test(src) ? src.replace(/^\s*(<!doctype[^>]*>)/i, `$1\n${marca}`) : marca + '\n' + src;
}

fs.rmSync(TMP, { recursive: true, force: true });
fs.cpSync(SRC, TMP, { recursive: true });
let nHtml = 0, nJs = 0, nCss = 0, antes = 0, despues = 0;
(function recorrer(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name), rel = path.relative(TMP, p).replace(/\\/g, '/');
    if (e.isDirectory()) { recorrer(p); continue; }
    const ext = path.extname(e.name).toLowerCase(); if (!['.html', '.js', '.css'].includes(ext)) continue;
    const src = fs.readFileSync(p, 'utf8'); let out = null;
    if (ext === '.html') { out = html(src, rel); nHtml++; }
    else if (ext === '.js') { out = js(src, rel); if (out !== null) nJs++; }
    else { out = css(src, rel); if (out !== null) nCss++; }
    if (out === null) continue;
    fs.writeFileSync(p, out); antes += src.length; despues += out.length;
  }
})(TMP);

// cambio casi instantáneo: la carpeta anterior se aparta y la nueva toma su lugar
fs.rmSync(VIEJO, { recursive: true, force: true });
if (fs.existsSync(DEST)) fs.renameSync(DEST, VIEJO);
fs.renameSync(TMP, DEST);
fs.rmSync(VIEJO, { recursive: true, force: true });

for (const a of avisos) console.warn('  ⚠ sin ofuscar:', a);
console.log(`✓ Frontend ofuscado en frontend-dist/: ${nHtml} páginas, ${nJs} JS, ${nCss} CSS (${Math.round(antes / 1024)} KB → ${Math.round(despues / 1024)} KB)`);
