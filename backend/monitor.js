/**
 * BUNNYDJPOS / DJPOS
 * © 2026 Juan Manuel Franco Rodríguez. Todos los derechos reservados.
 * Software de uso propietario y registrado. Prohibida su reproducción,
 * distribución o modificación sin autorización expresa del autor.
 */
/**
 * monitor.js — Rendimiento del servidor para el panel del superadmin.
 * Mide en memoria (no guarda nada en la base de datos):
 *  - cada 10 s: CPU y memoria de la máquina, memoria de Node y retraso del
 *    event loop (última hora);
 *  - cada petición a /api: cuántas, cuánto tardan y cuántas fallan (por
 *    minuto, última hora) y las rutas más lentas desde que arrancó.
 * Se pierde al reiniciar el proceso, que es lo esperado.
 */
const os = require('os');
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { monitorEventLoopDelay } = require('perf_hooks');
const { pool } = require('./db');

const ARRANQUE = Date.now();
const loop = monitorEventLoopDelay({ resolution: 20 });
loop.enable();

// ── Muestras cada 10 s (última hora = 360) ───────────────────────
const muestras = [];
let cpuPrev = os.cpus();
function cpuPct() {
  const ahora = os.cpus();
  let ocupado = 0, total = 0;
  ahora.forEach((c, i) => {
    const p = cpuPrev[i]?.times; if (!p) return;
    const t = c.times;
    const tot = (t.user + t.nice + t.sys + t.idle + t.irq) - (p.user + p.nice + p.sys + p.idle + p.irq);
    total += tot; ocupado += tot - (t.idle - p.idle);
  });
  cpuPrev = ahora;
  return total > 0 ? Math.round(ocupado / total * 1000) / 10 : 0;
}
// En Linux "libre" no cuenta la caché que el sistema suelta cuando hace falta: MemAvailable sí
// En Linux también se separa la caché (se libera sola cuando un programa la pide) y el swap.
function memoria() {
  const total = os.totalmem();
  try {
    const mi = Object.fromEntries(fs.readFileSync('/proc/meminfo', 'utf8').split('\n')
      .map(l => /^(\w+):\s+(\d+) kB/.exec(l)).filter(Boolean).map(m => [m[1], +m[2] * 1024]));
    if (mi.MemAvailable != null) {
      const cache = (mi.Cached || 0) + (mi.Buffers || 0) + (mi.SReclaimable || 0);
      return { total, disponible: mi.MemAvailable, cache, libre: mi.MemFree,
        swap_total: mi.SwapTotal || 0, swap_usado: (mi.SwapTotal || 0) - (mi.SwapFree || 0) };
    }
  } catch { /* no es Linux */ }
  return { total, disponible: os.freemem() };
}
// ── MySQL: contadores de SHOW GLOBAL STATUS ──────────────────────
// Son acumulados desde que arrancó MySQL: la tasa sale de restar dos lecturas.
const qBd = async (sql) => (await pool.query(sql, [], { silent: true, medir: false })).rows;
async function statusBd() {
  const rows = await qBd('SHOW GLOBAL STATUS');
  return Object.fromEntries(rows.map(r => [r.Variable_name, Number(r.Value)]).filter(([, v]) => Number.isFinite(v)));
}
let stPrev = null, tasasBd = null;
const pct = (a, b) => b > 0 ? Math.round(a / b * 1000) / 10 : null;
function tasas(a, b, seg) {
  const d = k => Math.max(0, (b[k] || 0) - (a[k] || 0));
  const ps = k => Math.round(d(k) / seg * 10) / 10;
  const lecturas = d('Innodb_buffer_pool_read_requests');
  return {
    seg, qps: ps('Questions'),
    select: ps('Com_select'), insert: ps('Com_insert'), update: ps('Com_update'), delete: ps('Com_delete'),
    lentas: d('Slow_queries'),
    cache: lecturas ? Math.round((1 - d('Innodb_buffer_pool_reads') / lecturas) * 1000) / 10 : null,
    tmp_disco: pct(d('Created_tmp_disk_tables'), d('Created_tmp_tables')),
    tmp_n: d('Created_tmp_tables'), tmp_disco_n: d('Created_tmp_disk_tables'),
    escaneos: ps('Select_scan'), uniones_sin_indice: d('Select_full_join'),
    filas_leidas: ps('Innodb_rows_read'), filas_escritas: Math.round((d('Innodb_rows_inserted') + d('Innodb_rows_updated') + d('Innodb_rows_deleted')) / seg * 10) / 10,
    bloqueos: d('Innodb_row_lock_waits'), bloqueo_ms: d('Innodb_row_lock_time'), tablas_bloqueadas: d('Table_locks_waited'),
    entrada: ps('Bytes_received'), salida: ps('Bytes_sent'),
    conexiones_nuevas: ps('Connections'), abortadas: d('Aborted_connects') + d('Aborted_clients'),
  };
}
async function muestrearBd() {
  try {
    const st = await statusBd(); st._t = Date.now();
    if (stPrev) tasasBd = tasas(stPrev, st, (st._t - stPrev._t) / 1000);
    stPrev = st;
  } catch { tasasBd = null; }
}

function muestrear() {
  const m = memoria();
  // Consultas de la app en los últimos 10 s
  const k = Math.floor(Date.now() / 60000), med = pool.medicion;
  const bm = med?.minutos.get(k);
  muestras.push({
    t: Date.now(), cpu: cpuPct(),
    mem: Math.round((1 - m.disponible / m.total) * 1000) / 10,
    rss: process.memoryUsage().rss,
    loop: Math.round(loop.percentile(99) / 1e5) / 10, // ms
    qps: tasasBd?.qps ?? null,
    hilos: stPrev?.Threads_running ?? null,
    conectados: stPrev?.Threads_connected ?? null,
    cache: tasasBd?.cache ?? null,
    tmp: tasasBd?.tmp_n ?? null, tmp_disco: tasasBd?.tmp_disco_n ?? null,
    consulta_ms: bm?.n ? Math.round(bm.ms / bm.n * 10) / 10 : null,
  });
  loop.reset();
  if (muestras.length > 360) muestras.shift();
}
setTimeout(() => muestrearBd().then(muestrear), 2000).unref();
setInterval(() => muestrearBd().then(muestrear), 10000).unref();

// ── Peticiones a /api ────────────────────────────────────────────
const minutos = new Map(); // minuto (epoch/60000) → { n, ms, max, err }
const rutas = new Map();   // "GET /api/pos/mesas/:id" → { n, ms, max, err }
function medirPeticiones(req, res, next) {
  if (!req.originalUrl.startsWith('/api/')) return next();
  const t0 = process.hrtime.bigint();
  res.on('finish', () => {
    const ms = Number(process.hrtime.bigint() - t0) / 1e6;
    const err = res.statusCode >= 500 ? 1 : 0;
    const k = Math.floor(Date.now() / 60000);
    const b = minutos.get(k) || { n: 0, ms: 0, max: 0, err: 0 };
    b.n++; b.ms += ms; b.max = Math.max(b.max, ms); b.err += err;
    minutos.set(k, b);
    for (const viejo of minutos.keys()) if (viejo < k - 60) minutos.delete(viejo);
    // La ruta con sus parámetros (:id), no la URL con datos reales
    const r = req.route ? `${req.method} ${req.baseUrl}${req.route.path}` : `${req.method} (sin ruta)`;
    const x = rutas.get(r) || { n: 0, ms: 0, max: 0, err: 0 };
    x.n++; x.ms += ms; x.max = Math.max(x.max, ms); x.err += err;
    rutas.set(r, x);
    if (rutas.size > 1000) rutas.clear();
  });
  next();
}

// ── Lecturas que tardan (se guardan 5 s) ─────────────────────────
function ejecutar(cmd, args) {
  return new Promise(ok => execFile(cmd, args, { timeout: 4000, maxBuffer: 8 * 1024 * 1024, windowsHide: true },
    (e, out) => ok(e ? null : out)));
}
// pm2 suele estar junto al node que corre el servidor (nvm)
function binPm2() {
  const junto = path.join(path.dirname(process.execPath), process.platform === 'win32' ? 'pm2.cmd' : 'pm2');
  return fs.existsSync(junto) ? junto : 'pm2';
}
async function procesosPm2() {
  const out = await ejecutar(binPm2(), ['jlist']);
  if (!out) return null;
  try {
    // Solo estos campos: pm2_env trae las variables de entorno (claves) y no deben salir de aquí
    return JSON.parse(out.slice(out.indexOf('['))).map(p => ({
      nombre: p.name, pid: p.pid, estado: p.pm2_env?.status, cpu: p.monit?.cpu ?? 0, memoria: p.monit?.memory ?? 0,
      desde: p.pm2_env?.pm_uptime || null, reinicios: p.pm2_env?.restart_time ?? 0,
      // Este mismo servidor: si se apaga se cae el panel, así que solo se puede reiniciar
      propio: p.pid === process.pid || (process.env.pm_id != null && String(p.pm_id) === String(process.env.pm_id)),
    }));
  } catch { return null; }
}

// Apagar / prender / reiniciar una app de pm2 (solo las que pm2 lista)
async function accionPm2(nombre, accion) {
  if (!['stop', 'start', 'restart'].includes(accion)) { const e = new Error('Acción inválida'); e.status = 400; throw e; }
  const lista = await procesosPm2();
  if (!lista) { const e = new Error('No se pudo leer pm2 en este equipo'); e.status = 500; throw e; }
  const app = lista.find(p => p.nombre === nombre);
  if (!app) { const e = new Error('Esa app no está en pm2'); e.status = 404; throw e; }
  if (app.propio && accion === 'stop') { const e = new Error('Esta es la app del propio panel: si se apaga, el panel se cae. Solo se puede reiniciar.'); e.status = 400; throw e; }
  if (app.propio && accion === 'restart') {
    // Responder primero: el reinicio corta este mismo proceso
    setTimeout(() => execFile(binPm2(), ['restart', nombre], { windowsHide: true }, () => {}), 800);
    return { nombre, accion, diferido: true };
  }
  const out = await new Promise(ok => execFile(binPm2(), [accion, nombre], { timeout: 20000, windowsHide: true }, (e, o, err) => ok({ e, err })));
  if (out.e) { const e = new Error('pm2 no pudo: ' + String(out.err || out.e.message).trim().split('\n').pop()); e.status = 500; throw e; }
  _cache = null;
  return { nombre, accion };
}
// Procesos del sistema que más consumen. Solo el nombre del programa: los
// argumentos pueden llevar claves.
async function procesosSistema() {
  if (process.platform !== 'linux') return null;
  const out = await ejecutar('ps', ['-eo', 'pid=,user=,pcpu=,pmem=,rss=,etimes=,comm=', '--sort=-pcpu']);
  if (!out) return null;
  return out.trim().split('\n').slice(0, 15).map(l => {
    const [pid, usuario, cpu, mem, rss, seg, ...cmd] = l.trim().split(/\s+/);
    return { pid: +pid, usuario, cpu: +cpu, mem: +mem, rss: +rss * 1024, segundos: +seg, programa: cmd.join(' ') };
  });
}
function discos() {
  if (!fs.statfsSync) return [];
  const rutas = [...new Set([path.parse(process.cwd()).root, path.resolve(process.env.UPLOADS_DIR || './uploads')])];
  const vistos = new Set();
  return rutas.map(r => {
    try { const s = fs.statfsSync(r); return { ruta: r, total: s.blocks * s.bsize, libre: s.bavail * s.bsize }; }
    catch { return null; }
  }).filter(x => x && !vistos.has(x.total) && vistos.add(x.total)); // la misma partición una sola vez
}
// Texto de una consulta en curso: sin valores (pueden ser datos de clientes)
const sinValores = sql => sql == null ? null : String(sql).replace(/'(?:[^'\\]|\\.)*'/g, '?').replace(/"(?:[^"\\]|\\.)*"/g, '?')
  .replace(/\b\d+(\.\d+)?\b/g, '?').replace(/\s+/g, ' ').trim().slice(0, 220);

async function baseDeDatos() {
  const t0 = Date.now();
  const bd = {};
  try { await qBd('SELECT 1'); bd.ping_ms = Date.now() - t0; bd.ok = true; }
  catch (e) { return { ok: false, error: e.message }; }
  try { bd.version = (await qBd('SELECT VERSION() AS v'))[0].v; } catch {}
  try {
    const st = stPrev || await statusBd();
    const vars = Object.fromEntries((await qBd(`SHOW GLOBAL VARIABLES WHERE Variable_name IN
      ('max_connections','innodb_buffer_pool_size','long_query_time','slow_query_log','performance_schema')`))
      .map(r => [r.Variable_name, r.Value]));
    const paginas = st.Innodb_buffer_pool_pages_total, libres = st.Innodb_buffer_pool_pages_free;
    Object.assign(bd, {
      desde_s: st.Uptime, conectados: st.Threads_connected, ejecutando: st.Threads_running,
      max_usadas: st.Max_used_connections, max_conexiones: +vars.max_connections || null,
      cache_tamano: +vars.innodb_buffer_pool_size || null,
      cache_uso: paginas ? pct(paginas - libres, paginas) : null,
      registro_lentas: vars.slow_query_log === 'ON' || vars.slow_query_log === '1',
      umbral_lenta_s: vars.long_query_time != null ? +vars.long_query_time : null,
      // Desde que arrancó MySQL
      total: {
        consultas: st.Questions, lentas: st.Slow_queries,
        cache: st.Innodb_buffer_pool_read_requests ? Math.round((1 - st.Innodb_buffer_pool_reads / st.Innodb_buffer_pool_read_requests) * 1000) / 10 : null,
        tmp_disco: pct(st.Created_tmp_disk_tables, st.Created_tmp_tables),
        bloqueos: st.Innodb_row_lock_waits, bloqueo_prom_ms: st.Innodb_row_lock_waits ? Math.round(st.Innodb_row_lock_time / st.Innodb_row_lock_waits) : 0,
        deadlocks: st.Innodb_deadlocks ?? null, abortadas: (st.Aborted_connects || 0) + (st.Aborted_clients || 0),
        uniones_sin_indice: st.Select_full_join, escaneos: st.Select_scan,
      },
      ahora: tasasBd,
    });
    bd.perf_schema = vars.performance_schema === 'ON' || vars.performance_schema === '1';
  } catch {}

  // Lo que mide la app: cada consulta que hace, por minuto y por forma
  const med = pool.medicion;
  if (med) {
    const k = Math.floor(Date.now() / 60000), por_minuto = [];
    for (let i = k - 59; i <= k; i++) {
      const b = med.minutos.get(i);
      por_minuto.push({ t: i * 60000, n: b?.n || 0, prom: b?.n ? Math.round(b.ms / b.n * 10) / 10 : null, max: b ? Math.round(b.max) : null, err: b?.err || 0, lentas: b?.lentas || 0 });
    }
    // Sin las migraciones del arranque (CREATE/ALTER…, revisar la estructura): no son parte del uso normal
    const lista = [...med.sql.entries()].filter(([sql]) => !/^(CREATE|ALTER|DROP|SHOW|SET|RENAME)\b/i.test(sql) && !/INFORMATION_SCHEMA/i.test(sql)).map(([sql, x]) => ({ sql, n: x.n, prom: Math.round(x.ms / x.n * 10) / 10, max: Math.round(x.max), total: Math.round(x.ms), err: x.err }));
    bd.app = {
      desde: med.desde, por_minuto, pool: pool.estadoPool?.(), ultimas_lentas: [...(med.lentas || [])].reverse(),
      lentas: [...lista].sort((a, b) => b.prom - a.prom).slice(0, 12),
      costosas: [...lista].sort((a, b) => b.total - a.total).slice(0, 12),
      frecuentes: [...lista].sort((a, b) => b.n - a.n).slice(0, 12),
    };
  }

  // Consultas corriendo ahora mismo
  try {
    // SHOW FULL PROCESSLIST y no information_schema.PROCESSLIST: esa crea una tabla temporal en disco cada vez
    const pl = (await qBd('SHOW FULL PROCESSLIST'))
      .filter(p => !['Sleep', 'Daemon', 'Binlog Dump'].includes(p.Command) && p.User !== 'system user' && !/^SHOW FULL PROCESSLIST/i.test(p.Info || ''))
      .sort((a, b) => Number(b.Time) - Number(a.Time)).slice(0, 15);
    bd.en_curso = pl.map(p => ({ id: p.Id, usuario: p.User, comando: p.Command, segundos: Number(p.Time), estado: p.State, consulta: sinValores(p.Info) }));
  } catch {}

  // Lo que MySQL acumuló por forma de consulta (si performance_schema está prendido)
  if (bd.perf_schema) {
    try {
      const ds = await qBd(`SELECT DIGEST_TEXT AS sql_txt, COUNT_STAR AS n, ROUND(AVG_TIMER_WAIT/1e9,1) AS prom,
          ROUND(MAX_TIMER_WAIT/1e9) AS max, ROUND(SUM_TIMER_WAIT/1e9) AS total,
          SUM_ROWS_EXAMINED AS examinadas, SUM_ROWS_SENT AS enviadas, SUM_NO_INDEX_USED AS sin_indice
        FROM performance_schema.events_statements_summary_by_digest
        WHERE SCHEMA_NAME = DATABASE() AND DIGEST_TEXT IS NOT NULL ORDER BY SUM_TIMER_WAIT DESC LIMIT 12`);
      bd.mysql_costosas = ds.map(x => ({ sql: sinValores(x.sql_txt), n: Number(x.n), prom: Number(x.prom), max: Number(x.max), total: Number(x.total),
        examinadas: Number(x.examinadas), enviadas: Number(x.enviadas), sin_indice: Number(x.sin_indice) }));
    } catch {}
  }

  try {
    const t = await qBd(`SELECT TABLE_NAME AS tabla, TABLE_ROWS AS filas, DATA_LENGTH AS datos, INDEX_LENGTH AS indices, DATA_FREE AS libre
      FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() ORDER BY DATA_LENGTH + INDEX_LENGTH DESC`);
    const n = v => Number(v || 0);
    bd.tamano = t.reduce((s, x) => s + n(x.datos) + n(x.indices), 0);
    bd.tablas = t.length;
    bd.sin_uso = t.filter(x => !tablaEnUso(x.tabla)).map(x => ({ tabla: x.tabla, filas: n(x.filas), bytes: n(x.datos) + n(x.indices) }));
    bd.pesadas = t.slice(0, 10).map(x => ({ tabla: x.tabla, filas: n(x.filas), datos: n(x.datos), indices: n(x.indices), bytes: n(x.datos) + n(x.indices), libre: n(x.libre) }));
  } catch {}
  return bd;
}

let _cache = null;
async function estado() {
  if (_cache && _cache.hasta > Date.now()) return _cache.datos;
  const [pm2, procesos, bd] = await Promise.all([procesosPm2(), procesosSistema(), baseDeDatos()]);
  const m = memoria(), mu = process.memoryUsage(), cpus = os.cpus();
  const k = Math.floor(Date.now() / 60000);
  const porMinuto = [];
  for (let i = k - 59; i <= k; i++) {
    const b = minutos.get(i);
    porMinuto.push({ t: i * 60000, n: b?.n || 0, prom: b ? Math.round(b.ms / b.n) : null, max: b ? Math.round(b.max) : null, err: b?.err || 0 });
  }
  const datos = {
    ahora: Date.now(),
    sistema: {
      host: os.hostname(), so: `${os.type()} ${os.release()}`, desde_s: Math.round(os.uptime()),
      cpus: cpus.length, modelo: cpus[0]?.model?.trim() || '', carga: os.loadavg(),
      cpu: muestras.at(-1)?.cpu ?? null, mem_total: m.total, mem_disponible: m.disponible, discos: discos(),
      mem_cache: m.cache ?? null, swap_total: m.swap_total ?? null, swap_usado: m.swap_usado ?? null,
    },
    node: {
      pid: process.pid, version: process.version, desde_s: Math.round((Date.now() - ARRANQUE) / 1000),
      rss: mu.rss, heap_usado: mu.heapUsed, heap_total: mu.heapTotal, loop_p99: muestras.at(-1)?.loop ?? null,
    },
    bd, pm2, procesos,
    historial: muestras,
    peticiones: {
      por_minuto: porMinuto,
      lentas: [...rutas.entries()].map(([ruta, x]) => ({ ruta, n: x.n, prom: Math.round(x.ms / x.n), max: Math.round(x.max), err: x.err }))
        .sort((a, b) => b.prom - a.prom).slice(0, 12),
    },
  };
  _cache = { hasta: Date.now() + 4000, datos };
  return datos;
}

// ── Tablas que el código ya no usa ───────────────────────────────
// Una tabla está en uso si su nombre aparece en algún .js del backend. Se lee
// el código una vez; es lo que había al arrancar el proceso.
let _codigo = null;
function codigoBackend() {
  if (_codigo) return _codigo;
  const partes = [];
  const recorrer = dir => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (['node_modules', 'uploads', 'respaldos', '.git'].includes(e.name)) continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) recorrer(p);
      else if (e.name.endsWith('.js')) partes.push(fs.readFileSync(p, 'utf8'));
    }
  };
  recorrer(__dirname);
  return (_codigo = partes.join('\n'));
}
function tablaEnUso(tabla) {
  const esc = String(tabla).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp('(^|[^A-Za-z0-9_])' + esc + '([^A-Za-z0-9_]|$)', 'i').test(codigoBackend());
}

// Borra una tabla que el código no usa. Antes guarda todas sus filas en
// backend/respaldos/tablas/<tabla>-<fecha>.json para poder recuperarlas.
async function borrarTablaSinUso(tabla) {
  const { rows: existe } = await pool.query(`SELECT TABLE_NAME AS t FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`, [tabla], { silent: true, medir: false });
  if (!existe.length) { const e = new Error('Esa tabla no existe'); e.status = 404; throw e; }
  if (tablaEnUso(tabla)) { const e = new Error('El código todavía usa esa tabla: no se puede borrar desde aquí'); e.status = 400; throw e; }
  const nombre = existe[0].t;
  const filas = await qBd(`SELECT * FROM \`${nombre}\``);
  const [{ 'Create Table': crear } = {}] = await qBd(`SHOW CREATE TABLE \`${nombre}\``).catch(() => [{}]);
  const dir = path.join(__dirname, 'respaldos', 'tablas');
  fs.mkdirSync(dir, { recursive: true });
  const archivo = path.join(dir, `${nombre}-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
  fs.writeFileSync(archivo, JSON.stringify({ tabla: nombre, fecha: new Date().toISOString(), crear: crear || null, filas }, null, 1));
  await qBd(`DROP TABLE \`${nombre}\``);
  _cache = null;
  return { tabla: nombre, filas: filas.length, respaldo: path.relative(path.join(__dirname, '..'), archivo) };
}

module.exports = { medirPeticiones, estado, borrarTablaSinUso, accionPm2, procesosPm2 };
