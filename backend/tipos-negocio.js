/**
 * BUNNYDJPOS / DJPOS
 * © 2026 Juan Manuel Franco Rodríguez. Todos los derechos reservados.
 * Software de uso propietario y registrado. Prohibida su reproducción,
 * distribución o modificación sin autorización expresa del autor.
 */
/**
 * tipos-negocio.js
 * El superadmin puede apagar un tipo de negocio completo (restaurante, bar…)
 * y volverlo a prender cuando quiera. Con el tipo apagado: su personal no
 * entra, no se crean negocios de ese tipo y no se ofrece en la página de
 * inicio. Los datos no se tocan. Un tipo sin fila en la tabla está encendido.
 */
const { pool } = require('./db');

const TIPOS = [
  { id: 'restaurante', nombre: 'Restaurante' },
  { id: 'bar',         nombre: 'Bar / Cafetería' },
  { id: 'minimercado', nombre: 'Minimercado' },
  { id: 'tienda',      nombre: 'Tienda (ropa y accesorios)' },
  { id: 'peluqueria',  nombre: 'Peluquería / Salón' },
];
const nombreTipo = id => TIPOS.find(t => t.id === id)?.nombre || id;

let _listo = null;
function asegurarTabla() {
  return _listo ||= pool.query(`CREATE TABLE IF NOT EXISTS plataforma_tipos (
    tipo VARCHAR(30) NOT NULL COLLATE utf8mb4_unicode_ci PRIMARY KEY,
    activo TINYINT(1) NOT NULL DEFAULT 1,
    actualizado DATETIME DEFAULT NOW() ON UPDATE NOW()
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`).catch(e => { _listo = null; throw e; });
}

// Se lee en cada request autenticado: se guarda 15 s en memoria.
let _cache = { hasta: 0, apagados: new Set() };
async function tiposApagados() {
  if (_cache.hasta > Date.now()) return _cache.apagados;
  try {
    await asegurarTabla();
    const { rows } = await pool.query(`SELECT tipo FROM plataforma_tipos WHERE activo=0`, [], { silent: true });
    _cache = { hasta: Date.now() + 15000, apagados: new Set(rows.map(r => r.tipo)) };
  } catch (e) {
    // Si la tabla no se puede leer no se apaga nada: no debe tumbar a todos los negocios
    console.error('[tipos-negocio]', e.message);
    _cache = { hasta: Date.now() + 15000, apagados: new Set() };
  }
  return _cache.apagados;
}

async function tipoApagado(tipo) {
  return !!tipo && (await tiposApagados()).has(tipo);
}

const mensajeApagado = tipo =>
  `El servicio de ${nombreTipo(tipo)} está apagado por ahora. Comunícate con DJMPOS para volver a activarlo.`;

async function cambiarTipo(tipo, activo) {
  await asegurarTabla();
  await pool.query(
    `INSERT INTO plataforma_tipos (tipo, activo) VALUES (?, ?) ON DUPLICATE KEY UPDATE activo=VALUES(activo)`,
    [tipo, activo ? 1 : 0]);
  _cache.hasta = 0;
}

module.exports = { TIPOS, nombreTipo, tiposApagados, tipoApagado, mensajeApagado, cambiarTipo };
