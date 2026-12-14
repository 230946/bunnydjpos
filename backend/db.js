/**
 * BUNNYDJPOS / DJPOS
 * © 2026 Juan Manuel Franco Rodríguez. Todos los derechos reservados.
 * Software de uso propietario y registrado. Prohibida su reproducción,
 * distribución o modificación sin autorización expresa del autor.
 */
/**
 * db.js — Conexión para MariaDB / MySQL (XAMPP)
 * Compatible también con PostgreSQL si DB_TYPE=pg
 */
require('dotenv').config();

// ── Medición de consultas (panel Servidor del superadmin) ─────────
// Solo la forma de la consulta: los valores se cambian por ? para no guardar datos.
const medicion = { minutos: new Map(), sql: new Map(), desde: Date.now(), lentas: [] };
function plantillaSql(sql) {
  return String(sql).replace(/'(?:[^'\\]|\\.)*'/g, '?').replace(/"(?:[^"\\]|\\.)*"/g, '?')
    .replace(/\b\d+(\.\d+)?\b/g, '?').replace(/\(\s*\?(\s*,\s*\?)+\s*\)/g, '(?…)')
    .replace(/\s+/g, ' ').trim().slice(0, 220);
}
function registrarConsulta(sql, ms, err) {
  // Las migraciones del arranque (CREATE/ALTER…) fallan a propósito cuando ya están hechas: no cuentan
  if (/^\s*(CREATE|ALTER|DROP|RENAME|TRUNCATE)\b/i.test(sql)) return;
  const k = Math.floor(Date.now() / 60000);
  const b = medicion.minutos.get(k) || { n: 0, ms: 0, max: 0, err: 0, lentas: 0 };
  b.n++; b.ms += ms; b.max = Math.max(b.max, ms); b.err += err ? 1 : 0; b.lentas += ms >= 500 ? 1 : 0;
  medicion.minutos.set(k, b);
  if (medicion.minutos.size > 70) for (const v of medicion.minutos.keys()) if (v < k - 60) medicion.minutos.delete(v);
  const p = plantillaSql(sql);
  // Las últimas 25 consultas de 500 ms o más, con su hora
  if (ms >= 500) { medicion.lentas.push({ t: Date.now(), ms: Math.round(ms), sql: p, err: !!err }); if (medicion.lentas.length > 25) medicion.lentas.shift(); }
  const x = medicion.sql.get(p) || { n: 0, ms: 0, max: 0, err: 0 };
  x.n++; x.ms += ms; x.max = Math.max(x.max, ms); x.err += err ? 1 : 0;
  medicion.sql.set(p, x);
  if (medicion.sql.size > 2000) medicion.sql.clear();
}

const DB_TYPE = (process.env.DB_TYPE || 'mysql').toLowerCase();
let pool;

if (DB_TYPE === 'mysql' || DB_TYPE === 'mariadb') {
  const mysql = require('mysql2/promise');
  const _pool = mysql.createPool({
    host:     process.env.DB_HOST     || '127.0.0.1',
    port:     parseInt(process.env.DB_PORT || '3306'),
    user:     process.env.DB_USER     || 'root',
    password: process.env.DB_PASS     || '',
    database: process.env.DB_NAME     || 'bunnydjpos',
    waitForConnections: true,
    connectionLimit: 10,
    // Sin esto, mysql2 interpreta las fechas que MySQL ya devuelve en -05:00
    // (por el SET time_zone de abajo) como si fueran hora LOCAL DEL SERVIDOR
    // NODE (normalmente UTC en la nube) y les resta 5 horas de más al
    // convertirlas a objeto Date — dejando todas las horas mostradas
    // desfasadas. Debe coincidir con el SET time_zone de la conexión.
    timezone: '-05:00',
    // MariaDB/MySQL: parsear JSON automáticamente
    typeCast: function(field, next) {
      // Convertir TINYINT(1) a boolean JS
      if (field.type === 'TINY' && field.length === 1) {
        return field.string() === '1';
      }
      // Parsear campos JSON automáticamente — mysql2 reporta las columnas
      // JSON con collation "binary", así que field.string() sin encoding
      // decodifica mal cualquier caracter multibyte (emojis, tildes) dentro
      // del JSON. Forzar utf8 explícito evita ese mojibake.
      if (field.type === 'JSON') {
        const val = field.string('utf8');
        if (val === null) return null;
        try { return JSON.parse(val); } catch { return val; }
      }
      return next();
    }
  });

  // Fijar zona horaria Colombia (UTC-5) en cada nueva conexión
  _pool.on('connection', (conn) => {
    conn.query("SET time_zone = '-05:00'");
  });

  pool = {
    query: async (sql, params, { silent = false, medir = true } = {}) => {
      const t0 = medir ? performance.now() : 0; let fallo = false;
      try {
        const [result] = await _pool.query(sql, params || []);
        if (Array.isArray(result)) return { rows: result };
        // INSERT/UPDATE/DELETE devuelven un ResultSetHeader (no un array).
        // Se exponen affectedRows/insertId como props del array vacío para
        // que `const { rows } = await pool.query(...); rows.affectedRows`
        // siga funcionando en los call sites existentes.
        const rows = [];
        rows.affectedRows = result.affectedRows;
        rows.insertId = result.insertId;
        rows.changedRows = result.changedRows;
        return { rows };
      } catch (e) {
        fallo = true;
        if (!silent) console.error('DB Error:', e.message, '\nSQL:', sql.slice(0,120));
        throw e;
      } finally {
        if (medir) registrarConsulta(sql, performance.now() - t0, fallo);
      }
    },
    medicion,
    // Conexiones del pool de la app: en uso, libres y peticiones esperando una
    estadoPool: () => {
      const p = _pool.pool || {};
      const total = p._allConnections?.length ?? null, libres = p._freeConnections?.length ?? null;
      return { limite: 10, total, libres, en_uso: total != null && libres != null ? total - libres : null,
        esperando: p._connectionQueue?.length ?? null };
    },
    // Ejecuta fn(q) en una sola conexión dentro de BEGIN/COMMIT; si fn lanza,
    // hace ROLLBACK. q(sql, params) devuelve las filas (o el ResultSetHeader).
    transaction: async (fn) => {
      const conn = await _pool.getConnection();
      try {
        await conn.beginTransaction();
        const q = async (sql, params) => {
          const t0 = performance.now(); let fallo = false;
          try { return (await conn.query(sql, params || []))[0]; }
          catch (e) { fallo = true; throw e; }
          finally { registrarConsulta(sql, performance.now() - t0, fallo); }
        };
        const out = await fn(q);
        await conn.commit();
        return out;
      } catch (e) {
        await conn.rollback().catch(() => {});
        throw e;
      } finally {
        conn.release();
      }
    },
    // ¿Existe la columna? Para las migraciones del arranque. Cada consulta a
    // information_schema.COLUMNS crea una tabla temporal en disco, así que las
    // columnas se leen una sola vez; si una no aparece (tabla recién creada o
    // columna nueva) se confirma con una consulta directa.
    columnaExiste: async (tabla, columna) => {
      const clave = `${tabla}.${columna}`.toLowerCase();
      _columnas ||= _pool.query(`SELECT TABLE_NAME AS t, COLUMN_NAME AS c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE()`)
        .then(([r]) => new Set(r.map(x => `${x.t}.${x.c}`.toLowerCase())))
        .catch(e => { _columnas = null; throw e; });
      const cache = await _columnas;
      if (cache.has(clave)) return true;
      const [r] = await _pool.query(
        `SELECT COUNT(*) AS n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`, [tabla, columna]);
      const existe = Number(r[0]?.n) > 0;
      if (existe) cache.add(clave);
      return existe;
    },
    columnaAgregada: (tabla, columna) => { _columnas?.then(s => s.add(`${tabla}.${columna}`.toLowerCase())).catch(() => {}); },
  };
  let _columnas = null;

  // Migración de collation: convierte cualquier tabla que no esté en utf8mb4_unicode_ci
  // (ej. utf8mb4_0900_ai_ci de MySQL 8, o utf8mb4_uca1400_ai_ci de MariaDB 10.10+)
  // a utf8mb4_unicode_ci, que es lo que esperan todas las comparaciones del código.
  // Mezclar collations entre tablas (ej. empleados vs domicilios_pedidos creadas en
  // momentos distintos) rompe cualquier WHERE que compare esas columnas con
  // "Illegal mix of collations".
  ;(async () => {
    try {
      const [tables] = await _pool.query(
        `SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES
         WHERE TABLE_SCHEMA=DATABASE() AND TABLE_COLLATION LIKE 'utf8mb4%' AND TABLE_COLLATION != 'utf8mb4_unicode_ci'`
      );
      for (const t of tables) {
        await _pool.query(
          `ALTER TABLE \`${t.TABLE_NAME}\` CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
        );
        console.log(`[collation] Convertida tabla: ${t.TABLE_NAME}`);
      }
      if (tables.length) console.log('[collation] Todas las tablas unificadas a utf8mb4_unicode_ci');
    } catch (e) { console.error('[collation fix]', e.message); }
  })();

} else {
  // PostgreSQL
  const { Pool } = require('pg');
  pool = new Pool({
    host:     process.env.DB_HOST || 'localhost',
    port:     parseInt(process.env.DB_PORT || '5432'),
    user:     process.env.DB_USER || 'postgres',
    password: process.env.DB_PASS || '',
    database: process.env.DB_NAME || 'bunnydjpos',
    max: 10,
  });
}

// Placeholders: MySQL usa ?  |  PostgreSQL usa $1 $2...
function ph(n) { return (DB_TYPE === 'pg') ? `$${n}` : '?'; }

module.exports = { pool, ph, dbType: DB_TYPE };
