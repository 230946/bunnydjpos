/**
 * BUNNYDJPOS / DJPOS
 * © 2026 Juan Manuel Franco Rodríguez. Todos los derechos reservados.
 * Software de uso propietario y registrado. Prohibida su reproducción,
 * distribución o modificación sin autorización expresa del autor.
 */
/**
 * licencia.js — protección contra copias.
 * DJPOS solo atiende los dominios de su licencia: la línea LICENCIA=… de backend/.env, firmada con la llave
 * privada del autor (Ed25519). Aquí solo está la llave pública: comprueba la firma, pero no puede crear licencias.
 * Sin licencia válida para el dominio de la petición, todo responde «Licencia no válida».
 * Sin licencia solo funciona en el propio equipo (http://localhost:3001 directo), para desarrollo y para
 * las comprobaciones internas del servidor (deploy.sh, monitor).
 *
 * La licencia se emite en el equipo del autor con ordena-erp/deploy/emitir-licencia.js (producto djpos).
 * Comprobar la del .env:   node licencia.js --comprobar      (sale con código 1 si no es válida)
 */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');

const LLAVE_PUBLICA = crypto.createPublicKey({ key: Buffer.from('MCowBQYDK2VwAyEA0vIhrYJn7l+KdP/iwSgoKWK0MWnweomW1Wuul1cd31k=', 'base64'), format: 'der', type: 'spki' });
const PRODUCTO = 'djpos';
const ENV = path.join(__dirname, '.env');

/** {ok, datos} o {ok:false, motivo}. Sin «vence» la licencia no vence. */
function verificar(token, ahora = Date.now()) {
  token = String(token || '').trim();
  if (!token) return { ok: false, motivo: 'sin licencia' };
  const [cuerpo, firma, ...resto] = token.split('.');
  if (!cuerpo || !firma || resto.length) return { ok: false, motivo: 'licencia mal formada' };
  let bueno = false;
  try { bueno = crypto.verify(null, Buffer.from(cuerpo), LLAVE_PUBLICA, Buffer.from(firma, 'base64url')); } catch (e) { /* firma ilegible */ }
  if (!bueno) return { ok: false, motivo: 'firma no válida' };
  let d; try { d = JSON.parse(Buffer.from(cuerpo, 'base64url').toString('utf8')); } catch (e) { return { ok: false, motivo: 'licencia mal formada' }; }
  if (d.v !== 1 || d.producto !== PRODUCTO || !Array.isArray(d.dominios) || !d.dominios.length) return { ok: false, motivo: 'licencia de otro producto o mal formada' };
  if (d.vence && !(Date.parse(d.vence) > ahora)) return { ok: false, motivo: 'licencia vencida', datos: d };
  return { ok: true, datos: d };
}

/* la licencia se vuelve a leer del .env sin reiniciar: cada 10 minutos y, mientras no sea válida, cada 30 s */
let token = process.env.LICENCIA || '', estado = verificar(token), leida = 0;
function releer() {
  leida = Date.now();
  try { const m = fs.readFileSync(ENV, 'utf8').match(/^[ \t]*LICENCIA[ \t]*=[ \t]*(\S+)[ \t]*\r?$/m); token = m ? m[1].replace(/^(['"])(.*)\1$/, '$2') : ''; }
  catch (e) { if (e.code !== 'ENOENT') return; }
  const antes = estado.ok; estado = verificar(token);
  if (antes && !estado.ok) console.warn('⚠ La licencia de DJPOS dejó de ser válida:', estado.motivo);
}
setInterval(releer, 10 * 60e3).unref();
function vigente() {
  if (estado.ok && estado.datos.vence && Date.parse(estado.datos.vence) <= Date.now()) estado = verificar(token);
  if (!estado.ok && Date.now() - leida > 30e3) releer();
  return estado.ok;
}

const hostDe = req => String(req.headers.host || '').toLowerCase().replace(/:\d+$/, '').replace(/\.$/, '');
/* directo en el propio equipo: socket local, Host localhost y sin cabeceras de un proxy */
const local = req => /^(::1|127\.\d+\.\d+\.\d+|::ffff:127\.\d+\.\d+\.\d+)$/.test(req.socket.remoteAddress || '')
  && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(hostDe(req))
  && req.headers['x-forwarded-for'] === undefined && req.headers['x-real-ip'] === undefined && req.headers.forwarded === undefined;

function permite(req) { return local(req) || (vigente() && estado.datos.dominios.includes(hostDe(req))); }

/** middleware de Express: va antes de las rutas y de los archivos del frontend */
function middleware(req, res, next) {
  if (permite(req)) return next();
  const motivo = !estado.ok ? estado.motivo : 'dominio no autorizado';
  res.setHeader('Cache-Control', 'no-store');
  if (req.path.startsWith('/api/') || req.path.startsWith('/atril/api')) return res.status(503).json({ error: 'Esta instalación no tiene una licencia válida.', licencia: false });
  res.status(503).set('X-Robots-Tag', 'noindex').type('html').send(`<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Licencia no válida</title></head><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#F5F7F8;font-family:system-ui,Segoe UI,sans-serif;color:#18232A"><main style="max-width:440px;margin:24px;padding:32px 28px;background:#fff;border-radius:20px;box-shadow:0 12px 28px rgba(20,40,50,.09);text-align:center"><div style="font-size:40px" aria-hidden="true">🔒</div><h1 style="font-size:22px;margin:8px 0">Licencia no válida</h1><p style="color:#5F6E76;line-height:1.5;margin:0">Esta instalación de DJPOS no está autorizada para este sitio (${motivo}). DJPOS es software propietario de Juan Manuel Franco Rodríguez; su copia o uso sin licencia está prohibido.</p></main></body></html>`);
}

function resumen() { return estado.ok ? { ok: true, dominios: estado.datos.dominios, vence: estado.datos.vence || null } : { ok: false, motivo: estado.motivo }; }

module.exports = { middleware, permite, verificar, resumen };

/* node licencia.js --comprobar */
if (require.main === module && process.argv.includes('--comprobar')) {
  releer(); const r = verificar(token);
  if (r.ok) { console.log(`✓ Licencia de DJPOS válida para ${r.datos.dominios.join(', ')}${r.datos.vence ? ' · vence ' + r.datos.vence.slice(0, 10) : ' · sin vencimiento'}`); process.exit(0); }
  console.error(`❌ Licencia de DJPOS no válida (${r.motivo}). Pon en backend/.env la línea LICENCIA=… que emite el autor.`); process.exit(1);
}
