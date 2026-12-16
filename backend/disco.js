/**
 * BUNNYDJPOS / DJPOS
 * © 2026 Juan Manuel Franco Rodríguez. Todos los derechos reservados.
 * Software de uso propietario y registrado. Prohibida su reproducción,
 * distribución o modificación sin autorización expresa del autor.
 */
/**
 * disco.js — Qué ocupa espacio en el servidor y qué se puede limpiar
 * (panel Servidor del superadmin).
 *  - Imágenes subidas que ninguna tabla menciona: se MUEVEN a
 *    backend/respaldos/uploads/<lote>/ y se pueden devolver.
 *  - Registros de pm2: se vacían.
 *  - Caché de npm: se limpia con `npm cache clean`.
 *  - Lotes de respaldo: se borran a mano cuando ya no hagan falta.
 * Lo que necesita root (registros del sistema, paquetes de apt) solo se informa.
 */
const os = require('os');
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const { execFile } = require('child_process');
const { pool } = require('./db');

const UPLOADS = path.resolve(process.env.UPLOADS_DIR || './uploads');
const RESPALDOS = path.join(__dirname, 'respaldos');
const LOTES = path.join(RESPALDOS, 'uploads');
const IMG = /\.(jpe?g|png|webp|gif|svg|avif)$/i;
const RECIENTE_MS = 24 * 3600 * 1000; // lo subido hace menos de un día no se toca (puede estar guardándose)

function ejecutar(cmd, args, timeout = 8000) {
  return new Promise(ok => execFile(cmd, args, { timeout, maxBuffer: 16 * 1024 * 1024, windowsHide: true },
    (e, out) => ok(e ? null : out)));
}
const junto = n => {
  const p = path.join(path.dirname(process.execPath), process.platform === 'win32' ? n + '.cmd' : n);
  return fs.existsSync(p) ? p : n;
};

// Tamaño de una carpeta (sin seguir enlaces). Se corta a las 300 000 entradas.
async function medir(dir) {
  let bytes = 0, archivos = 0, vistos = 0;
  const pila = [dir];
  while (pila.length && vistos < 300000) {
    const d = pila.pop();
    let lista;
    try { lista = await fsp.readdir(d, { withFileTypes: true }); } catch { continue; }
    for (const e of lista) {
      vistos++;
      const p = path.join(d, e.name);
      if (e.isDirectory()) pila.push(p);
      else if (e.isFile()) { try { bytes += (await fsp.stat(p)).size; archivos++; } catch {} }
    }
  }
  return fs.existsSync(dir) ? { bytes, archivos, incompleto: vistos >= 300000 } : null;
}

// Nombres de archivo de imagen que aparecen en cualquier columna de texto de la BD
async function nombresEnBd() {
  const q = async (sql, p = []) => (await pool.query(sql, p, { silent: true, medir: false })).rows;
  const cols = await q(`SELECT TABLE_NAME AS t, COLUMN_NAME AS c FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND DATA_TYPE IN ('char','varchar','tinytext','text','mediumtext','longtext','json')
      AND TABLE_NAME IN (SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE')`);
  // Si alguna tabla no se puede leer, la consulta falla y no se marca nada como
  // "sin uso": mejor no mostrar nada que mostrar una imagen que sí se usa.
  const porTabla = new Map();
  for (const { t, c } of cols) { if (!porTabla.has(t)) porTabla.set(t, []); porTabla.get(t).push(c); }
  const nombres = new Set();
  const re = /[A-Za-z0-9_.-]+\.(?:jpe?g|png|webp|gif|svg|avif)/gi;
  for (const [t, cs] of porTabla) {
    const cond = cs.map(c => `\`${c}\` LIKE '%.%'`).join(' OR ');
    const filas = await q(`SELECT ${cs.map(c => `\`${c}\``).join(',')} FROM \`${t}\` WHERE ${cond}`);
    for (const f of filas) for (const v of Object.values(f)) {
      if (v == null) continue;
      for (const m of String(v).match(re) || []) nombres.add(m.toLowerCase());
    }
  }
  return nombres;
}

// Imágenes de uploads que nadie menciona (ni la BD ni el frontend)
let _front = null;
function nombresEnFrontend() {
  if (_front) return _front;
  const s = new Set(), dir = path.join(__dirname, '..', 'frontend');
  const recorrer = d => {
    let lista; try { lista = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of lista) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) { if (e.name !== 'img') recorrer(p); }
      else if (/\.(html|js|css|json)$/i.test(e.name))
        for (const m of fs.readFileSync(p, 'utf8').match(/uploads\/([A-Za-z0-9_.-]+)/g) || []) s.add(m.slice(8).toLowerCase());
    }
  };
  recorrer(dir);
  return (_front = s);
}

async function imagenesSinUso() {
  let lista;
  try { lista = await fsp.readdir(UPLOADS, { withFileTypes: true }); } catch { return []; }
  const usados = await nombresEnBd(), front = nombresEnFrontend();
  const res = [];
  for (const e of lista) {
    if (!e.isFile() || !IMG.test(e.name)) continue;
    const k = e.name.toLowerCase();
    if (usados.has(k) || front.has(k)) continue;
    const st = await fsp.stat(path.join(UPLOADS, e.name)).catch(() => null);
    if (!st || Date.now() - st.mtimeMs < RECIENTE_MS) continue;
    res.push({ nombre: e.name, bytes: st.size, fecha: st.mtimeMs });
  }
  return res.sort((a, b) => b.bytes - a.bytes);
}

async function registrosPm2() {
  const out = await ejecutar(junto('pm2'), ['jlist'], 5000);
  const rutas = new Set();
  try {
    for (const p of JSON.parse(out.slice(out.indexOf('[')))) {
      if (p.pm2_env?.pm_out_log_path) rutas.add(p.pm2_env.pm_out_log_path);
      if (p.pm2_env?.pm_err_log_path) rutas.add(p.pm2_env.pm_err_log_path);
    }
  } catch {}
  const pm2Home = process.env.PM2_HOME || path.join(os.homedir(), '.pm2');
  // Registros de procesos que ya no existen y el propio de pm2
  try { for (const f of fs.readdirSync(path.join(pm2Home, 'logs'))) rutas.add(path.join(pm2Home, 'logs', f)); } catch {}
  rutas.add(path.join(pm2Home, 'pm2.log'));
  const res = [];
  for (const r of rutas) {
    const st = await fsp.stat(r).catch(() => null);
    if (st?.isFile()) res.push({ archivo: path.basename(r), ruta: r, bytes: st.size });
  }
  return res.sort((a, b) => b.bytes - a.bytes);
}

async function lotes() {
  let l; try { l = await fsp.readdir(LOTES, { withFileTypes: true }); } catch { return []; }
  const res = [];
  for (const e of l) if (e.isDirectory()) {
    const m = await medir(path.join(LOTES, e.name));
    res.push({ lote: e.name, archivos: m?.archivos || 0, bytes: m?.bytes || 0 });
  }
  return res.sort((a, b) => b.lote.localeCompare(a.lote));
}

// Paquetes comprimidos que quedan de subidas anteriores (.tar.gz, .tgz):
// en la carpeta personal, /tmp y las carpetas personales de otros usuarios que se puedan leer.
const PAQ = /\.(tar\.gz|tgz)$/i; // .zip no: suelen ser documentos de personas
const SALTAR = new Set(['node_modules', '.npm', '.git', '.pm2', '.cache', '.nvm', 'respaldos', 'uploads', 'atril-data', 'backups', 'bd_Bar']);
async function paquetes() {
  const raices = new Set([os.homedir(), os.tmpdir()]);
  if (process.platform === 'linux') try { for (const u of fs.readdirSync('/home')) raices.add(path.join('/home', u)); } catch {}
  const res = [], vistos = new Set();
  const recorrer = async (d, prof) => {
    let lista; try { lista = await fsp.readdir(d, { withFileTypes: true }); } catch { return; }
    for (const e of lista) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) { if (prof < 2 && !SALTAR.has(e.name)) await recorrer(p, prof + 1); continue; }
      if (!e.isFile() || !PAQ.test(e.name) || vistos.has(p)) continue;
      vistos.add(p);
      const st = await fsp.stat(p).catch(() => null);
      if (!st) continue;
      let borrable = true; try { await fsp.access(d, fs.constants.W_OK); } catch { borrable = false; }
      res.push({ ruta: p, nombre: e.name, bytes: st.size, fecha: st.mtimeMs, borrable });
    }
  };
  for (const r of raices) await recorrer(r, 0);
  return res.sort((a, b) => b.bytes - a.bytes);
}
async function borrarPaquetes(rutas) {
  const lista = await paquetes();
  if (!Array.isArray(rutas) || !rutas.length) throw error('Indica qué paquetes borrar');
  const pedidos = new Set(rutas);
  let n = 0, bytes = 0, sinPermiso = 0;
  for (const p of lista) {
    if (!pedidos.has(p.ruta)) continue;
    if (!p.borrable) { sinPermiso++; continue; }
    try { await fsp.unlink(p.ruta); n++; bytes += p.bytes; } catch { sinPermiso++; }
  }
  _cache = null;
  return { archivos: n, bytes, sin_permiso: sinPermiso };
}

let _cache = null;
async function estado(forzar) {
  if (!forzar && _cache && _cache.hasta > Date.now()) return _cache.datos;
  const raiz = path.join(__dirname, '..');
  const [uploads, sinUso, logs, npm, respaldos, tablas, atril, nm, git, lts] = await Promise.all([
    medir(UPLOADS), imagenesSinUso(), registrosPm2(),
    medir(path.join(os.homedir(), '.npm')), medir(RESPALDOS), medir(path.join(RESPALDOS, 'tablas')),
    medir(path.join(__dirname, 'atril-data')), medir(path.join(__dirname, 'node_modules')),
    medir(path.join(raiz, '.git')), lotes(),
  ]);
  const paq = await paquetes();
  let disco = null;
  try { const s = fs.statfsSync(UPLOADS); disco = { total: s.blocks * s.bsize, libre: s.bavail * s.bsize }; } catch {}
  const datos = {
    ahora: Date.now(), disco,
    uploads, sin_uso: sinUso, sin_uso_bytes: sinUso.reduce((a, x) => a + x.bytes, 0),
    logs, logs_bytes: logs.reduce((a, x) => a + x.bytes, 0),
    npm, respaldos, respaldo_tablas: tablas, lotes: lts,
    paquetes: paq, paquetes_bytes: paq.reduce((a, x) => a + x.bytes, 0),
    otros: [
      { nombre: 'Lector de PDF (atril-data)', ...(atril || {}) },
      { nombre: 'Librerías de Node (node_modules)', ...(nm || {}) },
      { nombre: 'Historial de git (.git)', ...(git || {}) },
    ].filter(x => x.bytes != null),
  };
  _cache = { hasta: Date.now() + 60000, datos };
  return datos;
}

function error(msg, status = 400) { const e = new Error(msg); e.status = status; return e; }
const nombreSeguro = n => /^[A-Za-z0-9_.-]{1,120}$/.test(n) && !n.startsWith('.');

// Mueve a un lote de respaldo las imágenes pedidas, revisando de nuevo que sigan sin uso
async function moverSinUso(nombres) {
  const sinUso = new Map((await imagenesSinUso()).map(x => [x.nombre, x]));
  const pedidos = Array.isArray(nombres) ? nombres : [...sinUso.keys()];
  const lote = new Date().toISOString().replace(/[:.]/g, '-');
  const dir = path.join(LOTES, lote);
  let n = 0, bytes = 0;
  for (const nombre of pedidos) {
    if (!nombreSeguro(String(nombre)) || !sinUso.has(nombre)) continue;
    if (!n) await fsp.mkdir(dir, { recursive: true });
    await fsp.rename(path.join(UPLOADS, nombre), path.join(dir, nombre))
      .catch(async () => { await fsp.copyFile(path.join(UPLOADS, nombre), path.join(dir, nombre)); await fsp.unlink(path.join(UPLOADS, nombre)); });
    n++; bytes += sinUso.get(nombre).bytes;
  }
  _cache = null;
  return { lote: n ? lote : null, archivos: n, bytes };
}

async function devolverLote(lote) {
  if (!nombreSeguro(lote)) throw error('Lote inválido');
  const dir = path.join(LOTES, lote);
  let lista; try { lista = await fsp.readdir(dir); } catch { throw error('Ese lote no existe', 404); }
  let n = 0;
  for (const f of lista) {
    if (fs.existsSync(path.join(UPLOADS, f))) continue; // no pisar
    await fsp.rename(path.join(dir, f), path.join(UPLOADS, f))
      .catch(async () => { await fsp.copyFile(path.join(dir, f), path.join(UPLOADS, f)); await fsp.unlink(path.join(dir, f)); });
    n++;
  }
  if (!(await fsp.readdir(dir)).length) await fsp.rmdir(dir);
  _cache = null;
  return { archivos: n };
}

async function borrarLote(lote) {
  if (!nombreSeguro(lote)) throw error('Lote inválido');
  const dir = path.join(LOTES, lote);
  if (!fs.existsSync(dir)) throw error('Ese lote no existe', 404);
  const m = await medir(dir);
  await fsp.rm(dir, { recursive: true, force: true });
  _cache = null;
  return { archivos: m?.archivos || 0, bytes: m?.bytes || 0 };
}

async function vaciarLogs() {
  const logs = await registrosPm2();
  let bytes = 0;
  for (const l of logs) { try { await fsp.truncate(l.ruta, 0); bytes += l.bytes; } catch {} }
  _cache = null;
  return { archivos: logs.length, bytes };
}

async function limpiarNpm() {
  const antes = await medir(path.join(os.homedir(), '.npm'));
  const out = await ejecutar(junto('npm'), ['cache', 'clean', '--force'], 60000);
  if (out == null) throw error('No se pudo limpiar la caché de npm', 500);
  const despues = await medir(path.join(os.homedir(), '.npm'));
  _cache = null;
  return { bytes: Math.max(0, (antes?.bytes || 0) - (despues?.bytes || 0)) };
}

module.exports = { estado, moverSinUso, devolverLote, borrarLote, vaciarLogs, limpiarNpm, borrarPaquetes };
