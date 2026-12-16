/**
 * BUNNYDJPOS / DJPOS
 * © 2026 Juan Manuel Franco Rodríguez. Todos los derechos reservados.
 * Software de uso propietario y registrado. Prohibida su reproducción,
 * distribución o modificación sin autorización expresa del autor.
 */
/**
 * routes/superadmin.js
 * Solo accesible por usuarios con es_superadmin = 1
 */
const router  = require('express').Router();
const bcrypt  = require('bcryptjs');
const { v4: uuid } = require('uuid');
const { pool, ph } = require('../db');
const { authMiddleware, superadminOnly } = require('../middleware/auth');
const { maestroOnly, cargarCuenta } = require('../middleware/cuentas');
const { enviarAvisoClaveCambiada } = require('../mailer');
const { TIPOS, nombreTipo, tiposApagados, tipoApagado, cambiarTipo } = require('../tipos-negocio');
const multer  = require('multer');
const path    = require('path');

// Solo imágenes; la extensión sale del tipo real (lo subido se sirve desde /uploads)
const LOGO_EXT = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif' };
const logoStorage = multer.diskStorage({
  destination: process.env.UPLOADS_DIR || './uploads',
  filename: (_, file, cb) => cb(null, 'logo-' + uuid() + LOGO_EXT[file.mimetype])
});
const uploadLogo = multer({ storage: logoStorage, limits: { fileSize: 5 * 1024 * 1024 }, fileFilter: (_, file, cb) => cb(null, !!LOGO_EXT[file.mimetype]) });

router.use(authMiddleware, superadminOnly);

// ── Auto-migrate ──────────────────────────────────────────────
const _runDDL = async (sql) => {
  try { await pool.query(sql); } catch(e) { console.error('DDL Error:', e.message); }
};
(async () => {
  await _runDDL(`CREATE TABLE IF NOT EXISTS neg_planes (
    id INT AUTO_INCREMENT PRIMARY KEY,
    negocio_id VARCHAR(36) NOT NULL COLLATE utf8mb4_unicode_ci,
    plan ENUM('free','basic','premium') DEFAULT 'free',
    precio DECIMAL(10,2) DEFAULT 0,
    fecha_inicio DATE,
    fecha_fin DATE,
    notas TEXT,
    creado DATETIME DEFAULT NOW(),
    actualizado DATETIME DEFAULT NOW() ON UPDATE NOW(),
    UNIQUE KEY uq_np_neg (negocio_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
  await _runDDL(`ALTER TABLE neg_planes CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  await _runDDL(`ALTER TABLE neg_planes MODIFY COLUMN plan VARCHAR(50) DEFAULT 'free'`);
  await _runDDL(`CREATE TABLE IF NOT EXISTS platform_log (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    negocio_id VARCHAR(36) COLLATE utf8mb4_unicode_ci,
    negocio_nombre VARCHAR(200),
    usuario_id VARCHAR(36) COLLATE utf8mb4_unicode_ci,
    usuario_nombre VARCHAR(200),
    accion VARCHAR(100),
    detalle TEXT,
    ip VARCHAR(45),
    creado DATETIME DEFAULT NOW(),
    INDEX idx_pl_creado (creado),
    INDEX idx_pl_neg (negocio_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
  await _runDDL(`ALTER TABLE platform_log CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  await _runDDL(`CREATE TABLE IF NOT EXISTS neg_contratos (
    id VARCHAR(36) PRIMARY KEY,
    negocio_id VARCHAR(36) NOT NULL COLLATE utf8mb4_unicode_ci,
    numero VARCHAR(50),
    tipo ENUM('mensual','trimestral','semestral','anual') DEFAULT 'mensual',
    plan VARCHAR(50) DEFAULT 'basic',
    valor DECIMAL(10,2) DEFAULT 0,
    fecha_inicio DATE NOT NULL,
    fecha_fin DATE,
    estado ENUM('pendiente','activo','vencido','cancelado') DEFAULT 'pendiente',
    notas TEXT,
    creado DATETIME DEFAULT NOW(),
    actualizado DATETIME DEFAULT NOW() ON UPDATE NOW(),
    INDEX idx_nc_neg (negocio_id),
    INDEX idx_nc_estado (estado)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
  // Negocios que venden con Ordena ERP (p. ej. una tienda en línea): sus ventas se consultan a su Ordena
  await _runDDL(`CREATE TABLE IF NOT EXISTS neg_ordena (
    negocio_id VARCHAR(36) NOT NULL COLLATE utf8mb4_unicode_ci PRIMARY KEY,
    url VARCHAR(300) NOT NULL,
    api_key VARCHAR(200) NOT NULL,
    actualizado DATETIME DEFAULT NOW() ON UPDATE NOW()
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
})();

// ── Ventas de los negocios que usan Ordena ERP ─────────────────
// Ordena responde GET /api/pos/resumen?desde&hasta (con la clave del POS): pedidos PAGADOS en el rango,
// base = valor de los productos sin el envío. El plan del negocio (neg_planes) define el porcentaje.
async function _resumenOrdena(url, api_key, desde, hasta) {
  const r = await fetch(`${url.replace(/\/+$/, '')}/api/pos/resumen?desde=${desde}&hasta=${hasta}`,
    { headers: { Authorization: 'Bearer ' + api_key }, signal: AbortSignal.timeout(6000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || ('Ordena respondió ' + r.status));
  return j;
}
async function _ventasOrdena(desde, hasta) {
  const { rows } = await pool.query('SELECT negocio_id, url, api_key FROM neg_ordena').catch(() => ({ rows: [] }));
  const out = {};
  await Promise.all(rows.map(async o => {
    try {
      const j = await _resumenOrdena(o.url, o.api_key, desde, hasta);
      out[o.negocio_id] = { total_ventas: parseInt(j.total_ventas) || 0, ingresos: parseFloat(j.ingresos) || 0, ultima_venta: j.ultima_venta || null };
    } catch (e) { out[o.negocio_id] = { total_ventas: 0, ingresos: 0, ultima_venta: null, error: e.message }; }
  }));
  return out;
}

async function logAct(negocio_id, negocio_nombre, usuario_id, usuario_nombre, accion, detalle, ip) {
  try {
    await pool.query(
      `INSERT INTO platform_log (negocio_id,negocio_nombre,usuario_id,usuario_nombre,accion,detalle,ip) VALUES (?,?,?,?,?,?,?)`,
      [negocio_id||null, negocio_nombre||null, usuario_id||null, usuario_nombre||null, accion, detalle||null, ip||null]
    );
  } catch {}
}

// Al crear/renovar (editar) un contrato, el Plan del negocio (neg_planes)
// se actualiza automáticamente para reflejar plan/precio/fechas del contrato.
async function _syncPlanDesdeContrato(negocio_id, plan, valor, fecha_inicio, fecha_fin, notaContrato) {
  await pool.query(`
    INSERT INTO neg_planes (negocio_id,plan,precio,fecha_inicio,fecha_fin,notas)
    VALUES (?,?,?,?,?,?)
    ON DUPLICATE KEY UPDATE plan=VALUES(plan),precio=VALUES(precio),
      fecha_inicio=VALUES(fecha_inicio),fecha_fin=VALUES(fecha_fin),
      notas=VALUES(notas),actualizado=NOW()
  `, [negocio_id, plan||'free', parseFloat(valor)||0, fecha_inicio||null, fecha_fin||null, notaContrato||null]);
}

// ════════════════════════════════════════════════════════════════
// NEGOCIOS
// ════════════════════════════════════════════════════════════════

router.get('/negocios', async (req, res) => {
  try {
    const { rows } = await pool.query(`
      SELECT n.*,
        (SELECT COUNT(*) FROM usuarios u WHERE u.negocio_id = n.id) AS total_usuarios,
        (SELECT COUNT(*) FROM negocio_modulos nm WHERE nm.negocio_id = n.id AND nm.activo=1) AS modulos_activos
      FROM negocios n ORDER BY n.creado DESC
    `);
    res.json(rows);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── Rendimiento del servidor ───────────────────────────────────
router.get('/servidor', async (_, res) => {
  try { res.json(await require('../monitor').estado()); }
  catch (e) { res.status(500).json({ error: e.message }); }
});

// Borrar una tabla que el código ya no usa (con respaldo en JSON). Hay que escribir su nombre.
router.post('/servidor/tablas/:tabla/borrar', async (req, res) => {
  try {
    const tabla = req.params.tabla;
    if (!/^[A-Za-z0-9_]{1,64}$/.test(tabla)) return res.status(400).json({ error: 'Nombre de tabla inválido' });
    if ((req.body?.confirmar || '').trim() !== tabla)
      return res.status(400).json({ error: 'El nombre escrito no coincide con el de la tabla' });
    const r = await require('../monitor').borrarTablaSinUso(tabla);
    logAct(null, null, req.user?.id, req.user?.nombre, 'tabla_borrada',
      `${r.tabla}: ${r.filas} filas, respaldo en ${r.respaldo}`, req.ip);
    res.json({ ok: true, ...r });
  } catch (e) { res.status(e.status || 500).json({ error: e.message }); }
});

// ── Apps de la plataforma (catálogo + estado en pm2) ────────────
router.get('/apps', async (_, res) => {
  try {
    const pm2 = await require('../monitor').procesosPm2();
    res.json({ apps: require('../apps').listar(pm2), pm2_disponible: !!pm2 });
  } catch (e) { res.status(500).json({ error: e.message }); }
});
// ── Espacio en disco: qué ocupa y qué se puede limpiar ─────────
const disco = () => require('../disco');
const kb = b => `${Math.round((b || 0) / 1024)} KB`;
router.get('/servidor/disco', async (req, res) => {
  try { res.json(await disco().estado(req.query.forzar === '1')); }
  catch (e) { res.status(e.status || 500).json({ error: e.message }); }
});
// Mueve a backend/respaldos/uploads/<lote> las imágenes que nadie usa (todas o las indicadas)
router.post('/servidor/disco/imagenes/mover', async (req, res) => {
  try {
    const r = await disco().moverSinUso(req.body?.nombres);
    if (r.archivos) logAct(null, null, req.user?.id, req.user?.nombre, 'imagenes_sin_uso',
      `${r.archivos} imágenes (${kb(r.bytes)}) movidas al lote ${r.lote}`, req.ip);
    res.json({ ok: true, ...r });
  } catch (e) { res.status(e.status || 500).json({ error: e.message }); }
});
router.post('/servidor/disco/lotes/:lote/devolver', async (req, res) => {
  try {
    const r = await disco().devolverLote(req.params.lote);
    logAct(null, null, req.user?.id, req.user?.nombre, 'imagenes_devueltas', `${r.archivos} imágenes del lote ${req.params.lote}`, req.ip);
    res.json({ ok: true, ...r });
  } catch (e) { res.status(e.status || 500).json({ error: e.message }); }
});
router.post('/servidor/disco/lotes/:lote/borrar', async (req, res) => {
  try {
    if ((req.body?.confirmar || '').trim().toUpperCase() !== 'BORRAR')
      return res.status(400).json({ error: 'Escribe BORRAR para confirmar' });
    const r = await disco().borrarLote(req.params.lote);
    logAct(null, null, req.user?.id, req.user?.nombre, 'respaldo_borrado', `lote ${req.params.lote}: ${r.archivos} imágenes (${kb(r.bytes)})`, req.ip);
    res.json({ ok: true, ...r });
  } catch (e) { res.status(e.status || 500).json({ error: e.message }); }
});
router.post('/servidor/disco/logs/vaciar', async (req, res) => {
  try {
    const r = await disco().vaciarLogs();
    logAct(null, null, req.user?.id, req.user?.nombre, 'logs_vaciados', `${r.archivos} registros de pm2 (${kb(r.bytes)})`, req.ip);
    res.json({ ok: true, ...r });
  } catch (e) { res.status(e.status || 500).json({ error: e.message }); }
});
// Borra paquetes .tar.gz/.zip viejos (todos o las rutas indicadas, siempre de la lista que se detectó)
router.post('/servidor/disco/paquetes/borrar', async (req, res) => {
  try {
    const r = await disco().borrarPaquetes(req.body?.rutas);
    logAct(null, null, req.user?.id, req.user?.nombre, 'paquetes_borrados', `${r.archivos} paquetes (${kb(r.bytes)})`, req.ip);
    res.json({ ok: true, ...r });
  } catch (e) { res.status(e.status || 500).json({ error: e.message }); }
});
// Apagar / prender / reiniciar apps de pm2
router.post('/servidor/pm2/:nombre/:accion', async (req, res) => {
  try {
    const { nombre, accion } = req.params;
    const r = await require('../monitor').accionPm2(nombre, accion);
    const txt = { stop: 'apagada', start: 'prendida', restart: 'reiniciada' }[accion];
    logAct(null, null, req.user?.id, req.user?.nombre, 'pm2_' + accion, `app ${nombre} ${txt}`, req.ip);
    res.json({ ok: true, ...r });
  } catch (e) { res.status(e.status || 500).json({ error: e.message }); }
});
router.post('/servidor/disco/npm/limpiar', async (req, res) => {
  try {
    const r = await disco().limpiarNpm();
    logAct(null, null, req.user?.id, req.user?.nombre, 'cache_npm', `caché de npm limpia (${kb(r.bytes)})`, req.ip);
    res.json({ ok: true, ...r });
  } catch (e) { res.status(e.status || 500).json({ error: e.message }); }
});
// ── Tipos de negocio: apagar / prender ─────────────────────────
router.get('/tipos', async (_, res) => {
  try {
    const apagados = await tiposApagados();
    const { rows } = await pool.query(
      `SELECT tipo, nombre, activo FROM negocios ORDER BY nombre`);
    res.json(TIPOS.map(t => {
      const negs = rows.filter(r => r.tipo === t.id);
      return { ...t, activo: !apagados.has(t.id), total: negs.length,
        activos: negs.filter(n => n.activo).map(n => n.nombre) };
    }));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.put('/tipos/:tipo', async (req, res) => {
  try {
    const tipo = req.params.tipo;
    if (!TIPOS.some(t => t.id === tipo)) return res.status(404).json({ error: 'Tipo de negocio desconocido' });
    const activo = !!req.body.activo;
    await cambiarTipo(tipo, activo);
    logAct(null, null, req.user?.id, req.user?.nombre, activo ? 'tipo_prendido' : 'tipo_apagado',
      `${nombreTipo(tipo)} ${activo ? 'prendido' : 'apagado'}`, req.ip);
    res.json({ ok: true, tipo, activo });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.post('/negocios', async (req, res) => {
  try {
    const { nombre, tipo='restaurante', nit, direccion, ciudad, telefono, email, departamento, idiomas, color_primario, moneda, zona_horaria } = req.body;
    if (!nombre) return res.status(400).json({ error: 'nombre requerido' });
    if (await tipoApagado(tipo))
      return res.status(400).json({ error: `El tipo ${nombreTipo(tipo)} está apagado. Préndelo en Negocios → Tipos de negocio para crear uno.` });
    const id = uuid();
    const idiomasStr = Array.isArray(idiomas) ? JSON.stringify(idiomas) : (idiomas || '["es"]');
    await pool.query(
      `INSERT INTO negocios (id,nombre,tipo,nit,direccion,ciudad,telefono,email,departamento,idiomas,color_primario,moneda,zona_horaria)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [id, nombre, tipo, nit||null, direccion||null, ciudad||null, telefono||null, email||null,
       departamento||null, idiomasStr, color_primario||null, moneda||'COP', zona_horaria||'America/Bogota']
    );
    // Crear rol admin por defecto
    const rolId = uuid();
    const permisos = JSON.stringify({
      pos_mesas:true,pos_menu:true,pos_cocina:true,pos_cobro:true,
      inventario:true,reportes:true,gastos:true,horarios:true,
      personal:true,minimercado:true,proveedores:true,facturacion:true
    });
    await pool.query(
      `INSERT INTO roles (id,negocio_id,nombre,descripcion,es_sistema,permisos)
       VALUES (?,?,'Administrador','Acceso completo al negocio',1,?)`,
      [rolId, id, permisos]
    );
    const { rows } = await pool.query(`SELECT * FROM negocios WHERE id=?`, [id]);
    logAct(id, nombre, req.user?.id, req.user?.nombre, 'negocio_creado', `${nombre} (${tipo})`, req.ip);
    res.status(201).json(rows[0]);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.put('/negocios/:id', async (req, res) => {
  try {
    const { nombre, tipo, nit, direccion, ciudad, telefono, email, activo, departamento, idiomas, color_primario, moneda, zona_horaria } = req.body;
    if (await tipoApagado(tipo)) {
      const { rows: act } = await pool.query(`SELECT tipo FROM negocios WHERE id=?`, [req.params.id]);
      if (act[0] && act[0].tipo !== tipo)
        return res.status(400).json({ error: `El tipo ${nombreTipo(tipo)} está apagado. Préndelo en Negocios → Tipos de negocio para pasar este negocio a ese tipo.` });
    }
    const idiomasStr = Array.isArray(idiomas) ? JSON.stringify(idiomas) : (idiomas || '["es"]');
    await pool.query(
      `UPDATE negocios SET nombre=?,tipo=?,nit=?,direccion=?,ciudad=?,telefono=?,email=?,activo=?,departamento=?,idiomas=?,color_primario=?,moneda=?,zona_horaria=?,actualizado=NOW()
       WHERE id=?`,
      [nombre, tipo, nit, direccion, ciudad, telefono, email, activo?1:0,
       departamento||null, idiomasStr, color_primario||null, moneda||'COP', zona_horaria||'America/Bogota', req.params.id]
    );
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.post('/negocios/:id/logo', uploadLogo.single('logo'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Archivo requerido' });
    const url = `/uploads/${req.file.filename}`;
    await pool.query(`UPDATE negocios SET logo_url=?, actualizado=NOW() WHERE id=?`, [url, req.params.id]);
    res.json({ url });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Tablas sin negocio_id cuyas filas cuelgan de otra tabla del negocio:
// [tabla hija, columna que apunta al padre, tabla padre (con negocio_id)]
const HIJAS_SIN_NEGOCIO = [
  ['mesa_estado',               'mesa_id',            'mesas'],
  ['sesiones',                  'usuario_id',         'usuarios'],
  ['pel_cita_detalle',          'cita_id',            'pel_citas'],
  ['pel_cliente_paquete_saldo', 'cliente_paquete_id', 'pel_cliente_paquetes'],
  ['pel_paquete_servicios',     'paquete_id',         'pel_paquetes'],
  ['pel_venta_detalle',         'venta_id',           'pel_ventas'],
  ['pel_venta_pagos',           'venta_id',           'pel_ventas'],
  ['comprobante_pago',          'nomina_detalle_id',  'nomina_detalle'],
];

async function tablasConNegocioId(q) {
  const rows = await q(`
    SELECT c.TABLE_NAME AS t FROM INFORMATION_SCHEMA.COLUMNS c
    JOIN INFORMATION_SCHEMA.TABLES tb ON tb.TABLE_SCHEMA=c.TABLE_SCHEMA AND tb.TABLE_NAME=c.TABLE_NAME
    WHERE c.TABLE_SCHEMA=DATABASE() AND c.COLUMN_NAME='negocio_id' AND tb.TABLE_TYPE='BASE TABLE'`);
  return rows.map(r => r.t);
}

// Cuántos registros tiene el negocio en cada tabla (para decidir si se puede borrar)
// ── Conexión de un negocio con su Ordena ERP (para la comisión) ──
router.get('/negocios/:id/ordena', async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT url, actualizado FROM neg_ordena WHERE negocio_id=?', [req.params.id]);
    res.json(rows[0] ? { url: rows[0].url, tiene_clave: true, actualizado: rows[0].actualizado } : { url: '', tiene_clave: false });
  } catch (e) { res.status(500).json({ error: e.message }); }
});
router.put('/negocios/:id/ordena', async (req, res) => {
  try {
    const url = String(req.body.url || '').trim().replace(/\/+$/, ''), clave = String(req.body.api_key || '').trim();
    if (!/^https?:\/\/[\w.-]+(:\d+)?$/.test(url)) return res.status(400).json({ error: 'La dirección debe ser como https://tienda.djmpos.com (sin rutas).' });
    const { rows: prev } = await pool.query('SELECT api_key FROM neg_ordena WHERE negocio_id=?', [req.params.id]);
    const api_key = clave || prev[0]?.api_key;
    if (!api_key) return res.status(400).json({ error: 'Pega la clave del POS que se genera en Ordena → Administración → Tienda en línea.' });
    const hoy = new Date(Date.now() - 5*60*60*1000).toISOString().slice(0, 10);
    const prueba = await _resumenOrdena(url, api_key, hoy.slice(0, 8) + '01', hoy).catch(e => ({ error: e.message }));
    if (prueba.error) return res.status(400).json({ error: 'No se pudo conectar con Ordena: ' + prueba.error });
    await pool.query(`INSERT INTO neg_ordena (negocio_id,url,api_key) VALUES (?,?,?)
      ON DUPLICATE KEY UPDATE url=VALUES(url), api_key=VALUES(api_key), actualizado=NOW()`, [req.params.id, url, api_key]);
    const { rows: neg } = await pool.query('SELECT nombre FROM negocios WHERE id=?', [req.params.id]);
    logAct(req.params.id, neg[0]?.nombre, req.user?.id, req.user?.nombre, 'ordena_conectado', url, req.ip);
    res.json({ ok: true, url, mes: prueba });
  } catch (e) { res.status(500).json({ error: e.message }); }
});
router.delete('/negocios/:id/ordena', async (req, res) => {
  try { await pool.query('DELETE FROM neg_ordena WHERE negocio_id=?', [req.params.id]); res.json({ ok: true }); }
  catch (e) { res.status(500).json({ error: e.message }); }
});

router.get('/negocios/:id/uso', async (req, res) => {
  try {
    const q = async (sql, params) => (await pool.query(sql, params)).rows;
    const tablas = [];
    for (const t of await tablasConNegocioId(q)) {
      const [{ n }] = await q(`SELECT COUNT(*) AS n FROM \`${t}\` WHERE negocio_id=?`, [req.params.id]);
      if (Number(n)) tablas.push({ tabla: t, filas: Number(n) });
    }
    tablas.sort((a, b) => b.filas - a.filas);
    res.json({ total: tablas.reduce((s, x) => s + x.filas, 0), tablas });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Sin ?permanente=1 solo desactiva. Con ?permanente=1 borra el negocio y TODOS
// sus datos; exige body.confirmar === nombre del negocio.
router.delete('/negocios/:id', async (req, res) => {
  try {
    const id = req.params.id;
    if (req.query.permanente !== '1') {
      await pool.query(`UPDATE negocios SET activo=0 WHERE id=?`, [id]);
      return res.json({ ok: true });
    }
    const { rows: neg } = await pool.query(`SELECT nombre FROM negocios WHERE id=?`, [id]);
    if (!neg.length) return res.status(404).json({ error: 'Negocio no encontrado' });
    const nombre = neg[0].nombre;
    if ((req.body?.confirmar || '').trim() !== nombre.trim())
      return res.status(400).json({ error: 'El nombre escrito no coincide con el del negocio' });

    const borrados = await pool.transaction(async q => {
      await q('SET FOREIGN_KEY_CHECKS=0');
      try {
        // Un superadmin nunca se borra junto con el negocio
        await q(`UPDATE usuarios SET negocio_id=NULL WHERE negocio_id=? AND es_superadmin=1`, [id]);
        const existentes = new Set((await q(
          `SELECT TABLE_NAME AS t FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE()`)).map(r => r.t));
        let total = 0;
        for (const [hija, col, padre] of HIJAS_SIN_NEGOCIO) {
          if (!existentes.has(hija) || !existentes.has(padre)) continue;
          const r = await q(`DELETE FROM \`${hija}\` WHERE \`${col}\` IN (SELECT id FROM \`${padre}\` WHERE negocio_id=?)`, [id]);
          total += r.affectedRows;
        }
        for (const t of await tablasConNegocioId(q)) {
          const r = await q(`DELETE FROM \`${t}\` WHERE negocio_id=?`, [id]);
          total += r.affectedRows;
        }
        await q(`DELETE FROM negocios WHERE id=?`, [id]);
        return total;
      } finally {
        await q('SET FOREIGN_KEY_CHECKS=1');
      }
    });
    logAct(null, nombre, req.user?.id, req.user?.nombre, 'negocio_eliminado', `${nombre} (${id}) — ${borrados} registros borrados`, req.ip);
    res.json({ ok: true, borrados });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ════════════════════════════════════════════════════════════════
// MÓDULOS POR NEGOCIO
// ════════════════════════════════════════════════════════════════

// ════════════════════════════════════════════════════════════════
// CREAR ADMIN DE NEGOCIO (desde SuperAdmin)
// ════════════════════════════════════════════════════════════════

router.post('/negocios/:id/crear-admin', async (req, res) => {
  try {
    const { nombre, email, username, password } = req.body;
    if (!nombre || !password) return res.status(400).json({ error: 'nombre y password requeridos' });
    // Obtener rol admin del negocio
    const { rows: roles } = await pool.query(
      `SELECT id FROM roles WHERE negocio_id=? AND es_sistema=1 LIMIT 1`, [req.params.id]
    );
    const rol_id = roles[0]?.id || null;
    const hash = await bcrypt.hash(password, 12);
    const id = uuid();
    await pool.query(
      `INSERT INTO usuarios (id,negocio_id,rol_id,nombre,email,username,password_hash)
       VALUES (?,?,?,?,?,?,?)`,
      [id, req.params.id, rol_id, nombre, email||null, username||null, hash]
    );
    logAct(req.params.id, null, req.user?.id, req.user?.nombre, 'admin_creado', `${nombre} (login: ${username||email})`, req.ip);
    res.status(201).json({ id, mensaje: `Admin creado. Login: ${username||email}` });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ════════════════════════════════════════════════════════════════
// MÓDULOS CATÁLOGO
// ════════════════════════════════════════════════════════════════

// ════════════════════════════════════════════════════════════════
// USUARIOS GLOBALES
// ════════════════════════════════════════════════════════════════

// Solo el usuario maestro. Su propia clave se cambia sabiendo la actual,
// con POST /auth/cambiar-password o con el enlace por correo.
router.put('/usuarios/:id/password', maestroOnly, async (req, res) => {
  try {
    const { password } = req.body || {};
    if (typeof password !== 'string' || password.length < 8) {
      return res.status(400).json({ error: 'La contraseña debe tener al menos 8 caracteres' });
    }
    if (Buffer.byteLength(password) > 72) return res.status(400).json({ error: 'La contraseña es demasiado larga' });
    if (req.params.id === req.user.id) {
      return res.status(400).json({ error: 'Cambia tu propia clave desde "Cambiar contraseña"' });
    }
    const cuenta = await cargarCuenta(req.params.id);
    if (!cuenta) return res.status(404).json({ error: 'Usuario no encontrado' });
    const hash = await bcrypt.hash(password, 12);
    await pool.query(
      `UPDATE usuarios SET password_hash=?, token_version=token_version+1, actualizado=NOW() WHERE id=?`,
      [hash, cuenta.id]
    );
    logAct(cuenta.negocio_id, null, req.user.id, req.user.nombre, 'clave_cambiada_por_maestro', `${cuenta.nombre} (${cuenta.email})`, req.ip);
    res.json({ ok: true });
    enviarAvisoClaveCambiada({ to: cuenta.email, nombre: cuenta.nombre })
      .catch(e => console.error('No se pudo enviar el aviso de cambio de contraseña:', e.message));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Celular perdido: el usuario vuelve a configurar el código al entrar.
router.put('/usuarios/:id/2fa', maestroOnly, async (req, res) => {
  try {
    const cuenta = await cargarCuenta(req.params.id);
    if (!cuenta) return res.status(404).json({ error: 'Usuario no encontrado' });
    await pool.transaction(async (q) => {
      await q(`UPDATE usuarios SET totp_secret=NULL, totp_activo=0, totp_ultimo_paso=NULL, token_version=token_version+1 WHERE id=?`, [cuenta.id]);
      await q(`DELETE FROM totp_respaldo WHERE usuario_id=?`, [cuenta.id]);
    });
    logAct(cuenta.negocio_id, null, req.user.id, req.user.nombre, '2fa_reiniciado_por_maestro', `${cuenta.nombre} (${cuenta.email})`, req.ip);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.get('/usuarios', async (_, res) => {
  try {
    const { rows } = await pool.query(`
      SELECT u.id, u.nombre, u.email, u.username, u.negocio_id,
             u.es_superadmin, u.es_maestro, u.totp_activo, u.activo, u.creado, u.numero_empleado,
             n.nombre AS negocio_nombre, r.nombre AS rol_nombre
      FROM usuarios u
      LEFT JOIN negocios n ON n.id = u.negocio_id
      LEFT JOIN roles r    ON r.id = u.rol_id
      ORDER BY u.creado ASC
    `);
    res.json(rows);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ════════════════════════════════════════════════════════════════
// REPORTES DE FACTURACIÓN POR NEGOCIO
// ════════════════════════════════════════════════════════════════
router.get('/reportes', async (req, res) => {
  try {
    const now = new Date(Date.now() - 5*60*60*1000);
    const pad = n => String(n).padStart(2,'0');
    const firstDay = `${now.getUTCFullYear()}-${pad(now.getUTCMonth()+1)}-01`;
    const today = `${now.getUTCFullYear()}-${pad(now.getUTCMonth()+1)}-${pad(now.getUTCDate())}`;
    const desde = req.query.desde || firstDay;
    const hasta = req.query.hasta || today;
    const { rows } = await pool.query(`
      SELECT n.id AS negocio_id, n.nombre, n.tipo,
        COALESCE(
          (SELECT plan FROM neg_contratos WHERE negocio_id=n.id AND estado='activo' ORDER BY fecha_fin DESC LIMIT 1),
          np.plan,
          'free'
        ) AS plan,
        COUNT(v.id) AS total_ventas,
        COALESCE(SUM(v.total),0) AS ingresos,
        COALESCE(AVG(v.total),0) AS promedio,
        MAX(v.creado) AS ultima_venta
      FROM negocios n
      LEFT JOIN neg_planes np ON np.negocio_id = n.id
      LEFT JOIN (
        SELECT id, negocio_id, total, creado FROM ventas
        UNION ALL
        SELECT id, negocio_id, total, fecha AS creado FROM pel_ventas WHERE estado='completada'
      ) v ON v.negocio_id = n.id AND DATE(v.creado) BETWEEN ? AND ?
      WHERE n.activo = 1
      GROUP BY n.id, n.nombre, n.tipo, np.plan
      ORDER BY ingresos DESC
    `, [desde, hasta]);

    // sumar las ventas pagadas de los negocios que venden con Ordena ERP
    const ord = await _ventasOrdena(desde, hasta);
    for (const r of rows) {
      const o = ord[r.negocio_id]; if (!o) continue;
      r.total_ventas = (parseInt(r.total_ventas) || 0) + o.total_ventas;
      r.ingresos = (parseFloat(r.ingresos) || 0) + o.ingresos;
      if (o.ultima_venta && (!r.ultima_venta || new Date(o.ultima_venta) > new Date(r.ultima_venta))) r.ultima_venta = o.ultima_venta;
      r.fuente = 'ordena'; if (o.error) r.ordena_error = o.error;
    }
    rows.sort((a, b) => (parseFloat(b.ingresos) || 0) - (parseFloat(a.ingresos) || 0));

    const rate = { basic:0.05, plus:0.07, premium:0.09, personalizado:0.07 };
    const totalIngresos = rows.reduce((s,r) => s + parseFloat(r.ingresos||0), 0);
    const totalVentas   = rows.reduce((s,r) => s + parseInt(r.total_ventas||0), 0);
    const conVentas     = rows.filter(r => parseInt(r.total_ventas||0) > 0).length;
    const comBasic      = rows.filter(r=>r.plan==='basic').reduce((s,r)=>s+parseFloat(r.ingresos||0)*0.05,0);
    const comPlus       = rows.filter(r=>r.plan==='plus'||r.plan==='personalizado').reduce((s,r)=>s+parseFloat(r.ingresos||0)*0.07,0);
    const comPremium    = rows.filter(r=>r.plan==='premium').reduce((s,r)=>s+parseFloat(r.ingresos||0)*0.09,0);
    const totalComision = comBasic + comPlus + comPremium;
    res.json({ rows, totalIngresos, totalVentas, conVentas, comBasic, comPlus, comPremium, totalComision, desde, hasta });
  } catch(e) { res.status(500).json({ error: e.message }); }
});

// ════════════════════════════════════════════════════════════════
// SERIES MENSUALES (tendencia de ventas y crecimiento de negocios)
// ════════════════════════════════════════════════════════════════
router.get('/series-mensuales', async (req, res) => {
  try {
    const meses = Math.min(Math.max(parseInt(req.query.meses) || 12, 1), 24);
    const now = new Date(Date.now() - 5*60*60*1000);
    // Primer día del mes que inicia el rango (hace `meses-1` meses)
    const inicioRango = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (meses - 1), 1));
    const inicioStr = inicioRango.toISOString().slice(0,10);

    const { rows: ventasPorMes } = await pool.query(`
      SELECT DATE_FORMAT(v.creado, '%Y-%m') AS mes,
        COUNT(*) AS ventas, COALESCE(SUM(v.total),0) AS ingresos
      FROM (
        SELECT total, creado FROM ventas
        UNION ALL
        SELECT total, fecha AS creado FROM pel_ventas WHERE estado='completada'
      ) v
      WHERE v.creado >= ?
      GROUP BY mes
    `, [inicioStr]);

    const { rows: negociosPorMes } = await pool.query(`
      SELECT DATE_FORMAT(creado, '%Y-%m') AS mes, COUNT(*) AS nuevos
      FROM negocios WHERE creado >= ?
      GROUP BY mes
    `, [inicioStr]);

    const { rows: baseRows } = await pool.query(
      `SELECT COUNT(*) AS n FROM negocios WHERE creado < ?`, [inicioStr]
    );
    let acumulado = parseInt(baseRows[0]?.n || 0);

    const ventasMap = Object.fromEntries(ventasPorMes.map(r => [r.mes, r]));
    const negociosMap = Object.fromEntries(negociosPorMes.map(r => [r.mes, r]));

    const result = [];
    for (let i = 0; i < meses; i++) {
      const d = new Date(Date.UTC(inicioRango.getUTCFullYear(), inicioRango.getUTCMonth() + i, 1));
      const mes = `${d.getUTCFullYear()}-${String(d.getUTCMonth()+1).padStart(2,'0')}`;
      const nuevos = parseInt(negociosMap[mes]?.nuevos || 0);
      acumulado += nuevos;
      result.push({
        mes,
        ventas: parseInt(ventasMap[mes]?.ventas || 0),
        ingresos: parseFloat(ventasMap[mes]?.ingresos || 0),
        negocios_nuevos: nuevos,
        negocios_acumulado: acumulado,
      });
    }
    res.json({ meses: result });
  } catch(e) { res.status(500).json({ error: e.message }); }
});

// ════════════════════════════════════════════════════════════════
// PLANES / LICENCIAS
// ════════════════════════════════════════════════════════════════
router.get('/planes', async (_, res) => {
  try {
    const { rows } = await pool.query(`
      SELECT n.id AS negocio_id, n.nombre, n.tipo, n.activo AS neg_activo,
             COALESCE(p.plan,'free') AS plan,
             COALESCE(p.precio,0) AS precio,
             p.fecha_inicio, p.fecha_fin, p.notas, p.actualizado
      FROM negocios n
      LEFT JOIN neg_planes p ON p.negocio_id = n.id
      ORDER BY n.nombre
    `);
    res.json(rows);
  } catch(e) { res.status(500).json({ error: e.message }); }
});

router.put('/planes/:negocio_id', async (req, res) => {
  try {
    const { plan, precio, fecha_inicio, fecha_fin, notas } = req.body;
    const nid = req.params.negocio_id;
    await pool.query(`
      INSERT INTO neg_planes (negocio_id,plan,precio,fecha_inicio,fecha_fin,notas)
      VALUES (?,?,?,?,?,?)
      ON DUPLICATE KEY UPDATE plan=VALUES(plan),precio=VALUES(precio),
        fecha_inicio=VALUES(fecha_inicio),fecha_fin=VALUES(fecha_fin),
        notas=VALUES(notas),actualizado=NOW()
    `, [nid, plan||'free', parseFloat(precio)||0, fecha_inicio||null, fecha_fin||null, notas||null]);
    const { rows: neg } = await pool.query(`SELECT nombre FROM negocios WHERE id=?`, [nid]);
    logAct(nid, neg[0]?.nombre, req.user?.id, req.user?.nombre, 'plan_cambiado',
      `Plan → ${plan}, precio: ${precio}`, req.ip);
    res.json({ ok: true });
  } catch(e) { res.status(500).json({ error: e.message }); }
});

// ════════════════════════════════════════════════════════════════
// LOG DE ACTIVIDAD GLOBAL
// ════════════════════════════════════════════════════════════════
router.get('/actividad', async (req, res) => {
  try {
    const limite = Math.min(parseInt(req.query.limite)||200, 500);
    const nid = req.query.negocio_id;
    let q = `SELECT * FROM platform_log`;
    const params = [];
    if (nid) { q += ` WHERE negocio_id = ?`; params.push(nid); }
    q += ` ORDER BY creado DESC LIMIT ${limite}`;
    const { rows } = await pool.query(q, params);
    res.json(rows);
  } catch(e) { res.status(500).json({ error: e.message }); }
});

// ════════════════════════════════════════════════════════════════
// CONTRATOS
// ════════════════════════════════════════════════════════════════
router.get('/contratos', async (_, res) => {
  try {
    const { rows } = await pool.query(`
      SELECT c.*,
        (SELECT n.nombre FROM negocios n WHERE n.id = c.negocio_id) AS negocio_nombre,
        (SELECT n.tipo   FROM negocios n WHERE n.id = c.negocio_id) AS negocio_tipo
      FROM neg_contratos c
      WHERE EXISTS (SELECT 1 FROM negocios n WHERE n.id = c.negocio_id)
      ORDER BY c.creado DESC
    `);
    res.json(rows);
  } catch(e) { res.status(500).json({ error: e.message }); }
});

router.post('/contratos', async (req, res) => {
  try {
    const { negocio_id, numero, tipo, plan, valor, fecha_inicio, fecha_fin, estado, notas } = req.body;
    if (!negocio_id || !fecha_inicio) return res.status(400).json({ error: 'negocio_id y fecha_inicio requeridos' });
    const id = uuid();
    const year = new Date(Date.now() - 5*60*60*1000).getUTCFullYear();
    const { rows: cnt } = await pool.query(`SELECT COUNT(*)+1 AS n FROM neg_contratos WHERE YEAR(creado)=?`, [year]);
    const autoNum = numero || `CONT-${year}-${String(cnt[0].n).padStart(3,'0')}`;
    await pool.query(
      `INSERT INTO neg_contratos (id,negocio_id,numero,tipo,plan,valor,fecha_inicio,fecha_fin,estado,notas)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
      [id, negocio_id, autoNum, tipo||'mensual', plan||'basic', parseFloat(valor)||0,
       fecha_inicio, fecha_fin||null, estado||'pendiente', notas||null]
    );
    await _syncPlanDesdeContrato(negocio_id, plan, valor, fecha_inicio, fecha_fin, `Sincronizado desde contrato ${autoNum}`);
    const { rows: neg } = await pool.query(`SELECT nombre FROM negocios WHERE id=?`, [negocio_id]);
    logAct(negocio_id, neg[0]?.nombre, req.user?.id, req.user?.nombre, 'contrato_creado', `N° ${autoNum}`, req.ip);
    res.status(201).json({ id, numero: autoNum });
  } catch(e) { res.status(500).json({ error: e.message }); }
});

router.put('/contratos/:id', async (req, res) => {
  try {
    const { negocio_id, numero, tipo, plan, valor, fecha_inicio, fecha_fin, estado, notas } = req.body;
    await pool.query(
      `UPDATE neg_contratos SET negocio_id=?,numero=?,tipo=?,plan=?,valor=?,
       fecha_inicio=?,fecha_fin=?,estado=?,notas=?,actualizado=NOW() WHERE id=?`,
      [negocio_id, numero, tipo||'mensual', plan||'basic', parseFloat(valor)||0,
       fecha_inicio, fecha_fin||null, estado||'pendiente', notas||null, req.params.id]
    );
    await _syncPlanDesdeContrato(negocio_id, plan, valor, fecha_inicio, fecha_fin, `Sincronizado desde contrato ${numero||''}`);
    const { rows: neg } = await pool.query(`SELECT nombre FROM negocios WHERE id=?`, [negocio_id]);
    logAct(negocio_id, neg[0]?.nombre, req.user?.id, req.user?.nombre, 'contrato_editado', `N° ${numero||''}`, req.ip);
    res.json({ ok: true });
  } catch(e) { res.status(500).json({ error: e.message }); }
});

router.delete('/contratos/:id', async (req, res) => {
  try {
    await pool.query(`DELETE FROM neg_contratos WHERE id=?`, [req.params.id]);
    res.json({ ok: true });
  } catch(e) { res.status(500).json({ error: e.message }); }
});

// ── Consola única: empresas de DAMACore (ver routes/damacore.js) ──
router.use('/damacore', require('./damacore').router);

// ── Documentación técnica de DJPOS y DAMACore (ver routes/documentacion.js) ──
router.use('/docs', require('./documentacion'));

module.exports = router;
