/**
 * BUNNYDJPOS / DJPOS
 * © 2026 Juan Manuel Franco Rodríguez. Todos los derechos reservados.
 * Software de uso propietario y registrado. Prohibida su reproducción,
 * distribución o modificación sin autorización expresa del autor.
 */
/**
 * BUNNYDJPOS — server.js
 * Servidor principal API REST + WebSocket para cocina en tiempo real
 */
require('dotenv').config();
const express    = require('express');
const cors       = require('cors');
const http       = require('http');
const { WebSocketServer } = require('ws');
const bcrypt     = require('bcryptjs');
const { v4: uuid } = require('uuid');
const path       = require('path');
const multer     = require('multer');
const { pool, ph } = require('./db');
const { authMiddleware, requireAdmin } = require('./middleware/auth');

// ── Routers ──────────────────────────────────────────────────────
const authRouter       = require('./routes/auth');
const superadminRouter = require('./routes/superadmin');
const usuariosRouter   = require('./routes/usuarios');
const adminRouter      = require('./routes/admin');
const posRouter        = require('./routes/pos');
const inventarioRouter = require('./routes/inventario');
const clientesRouter    = require('./routes/clientes');
const peluqueriaRouter  = require('./routes/peluqueria');
const domiciliosRouter  = require('./routes/domicilios');
const publicoRouter     = require('./routes/publico');
const turnoRouter       = require('./routes/turno');
const soporteRouter     = require('./routes/soporte');
const atrilRouter       = require('./routes/atril');
const boldRouter        = require('./routes/bold');
const vitrinaRouter     = require('./routes/vitrina');

const app    = express();
const server = http.createServer(app);
const PORT   = process.env.PORT || 3001;

// ── Middlewares ───────────────────────────────────────────────────
app.use(cors({ origin: '*' }));
// Tiempos de cada petición a /api para el panel Servidor del superadmin
app.use(require('./monitor').medirPeticiones);
// Webhook de Bold: va antes de express.json porque la firma se calcula sobre
// los bytes exactos del cuerpo.
app.post('/api/webhooks/bold/:negocioId', express.raw({ type: '*/*', limit: '1mb' }), boldRouter.webhook);
// Licencia (ver licencia.js): fuera de los dominios de la licencia no se abre nada. El webhook de Bold, arriba,
// siempre entra para no perder pagos ya hechos.
const licencia = require('./licencia');
app.use(licencia.middleware);
{ const l = licencia.resumen(); if (l.ok) console.log('Licencia de DJPOS:', l.dominios.join(', '), l.vence ? '· vence ' + l.vence.slice(0, 10) : '· sin vencimiento');
  else console.warn(`⚠ Sin licencia válida (${l.motivo}): DJPOS solo responde en http://localhost directo.`); }
app.use(express.json({ limit: '10mb' }));
app.use('/uploads', express.static(process.env.UPLOADS_DIR || './uploads'));
// Respaldo: algunos navegadores piden /favicon.ico directo, sin importar el
// <link rel="icon"> de cada página — si no existe, se ve el ícono genérico.
app.get('/favicon.ico', (_, res) => res.sendFile(path.join(__dirname, '..', 'frontend', 'img', 'logo.png')));
// Ningún GET de página/API se cachea — cubre las rutas con res.sendFile
// (login, pos, cocina, menu, etc.) que no pasan por express.static.
app.use((req, res, next) => {
  if (req.method === 'GET') res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  next();
});

// Lector de PDF Atril: se entra con el usuario de DJMPOS y cada usuario tiene
// su propia biblioteca de PDFs y notas (la ven el PC y el celular).
app.use('/atril/api', atrilRouter);

// ── Servir frontend desde el servidor (evita problema file://) ────
// En producción se sirve la copia ofuscada que genera deploy.sh (scripts/ofuscar-frontend.js) en frontend-dist/;
// si no existe (desarrollo), el frontend original.
const frontendDist = path.join(__dirname, '..', 'frontend-dist');
const frontendPath = require('fs').existsSync(path.join(frontendDist, 'inicio.html')) ? frontendDist : path.join(__dirname, '..', 'frontend');
if (frontendPath === frontendDist) console.log('Frontend: copia ofuscada (frontend-dist/)');
app.disable('etag');  // sin cache en desarrollo
app.use(express.static(frontendPath, { etag: false, lastModified: false }));
// Rutas directas para cada panel
app.get('/',                 (_, res) => res.sendFile(path.join(frontendPath, 'inicio.html')));
app.get('/login',            (_, res) => res.sendFile(path.join(frontendPath, 'login.html')));
app.get('/restablecer',      (_, res) => res.sendFile(path.join(frontendPath, 'restablecer.html')));
// POS
app.get('/pos',              (_, res) => res.sendFile(path.join(frontendPath, 'pos-restaurante.html')));
app.get('/minimercado',      (_, res) => res.sendFile(path.join(frontendPath, 'pos-minimercado.html')));
app.get('/peluqueria',       (_, res) => res.sendFile(path.join(frontendPath, 'pos-peluqueria.html')));
app.get('/cocina',           (_, res) => res.sendFile(path.join(frontendPath, 'cocina.html')));
app.get('/menu',             (_, res) => res.sendFile(path.join(frontendPath, 'menu-cliente.html')));
app.get('/cuenta',           (_, res) => res.sendFile(path.join(frontendPath, 'cuenta-cliente.html')));
// Lector de PDF de estudio (Atril) — todo vive en el navegador, sin API
app.get('/atril',            (_, res) => res.sendFile(path.join(frontendPath, 'atril.html')));
// Domicilios
app.get('/domicilios',       (_, res) => res.sendFile(path.join(frontendPath, 'domicilios.html')));
app.get('/domiciliario',     (_, res) => res.sendFile(path.join(frontendPath, 'domiciliario.html')));
app.get('/rider',            (_, res) => res.sendFile(path.join(frontendPath, 'rider.html')));
// Admin
app.get('/admin',            (_, res) => res.sendFile(path.join(frontendPath, 'admin-restaurante.html')));
app.get('/minimercado-admin',(_, res) => res.sendFile(path.join(frontendPath, 'admin-minimercado.html')));
app.get('/peluqueria-admin', (_, res) => res.sendFile(path.join(frontendPath, 'admin-peluqueria.html')));
app.get('/soporte',          (_, res) => res.sendFile(path.join(frontendPath, 'soporte.html')));
app.get('/soporte-admin',    (_, res) => res.sendFile(path.join(frontendPath, 'admin-soporte.html')));
// Pantalla del panel de empresas de DAMACore dentro del super admin (los datos van por /api/superadmin/damacore)
app.get('/damacore-panel', (req, res, next) => req.originalUrl.split('?')[0].endsWith('/') ? next() : res.redirect(301, '/damacore-panel/'));
app.get(['/damacore-panel/', '/damacore-panel/:f'], require('./routes/damacore').pantalla);
app.get('/superadmin',       (_, res) => res.sendFile(path.join(frontendPath, 'superadmin.html')));
// Portales
app.get('/portal',           (_, res) => res.sendFile(path.join(frontendPath, 'portal.html')));
app.get('/portal-empleado',  (_, res) => res.sendFile(path.join(frontendPath, 'portal-empleado.html')));
app.get('/turno',            (_, res) => res.sendFile(path.join(frontendPath, 'portal-turno.html')));
app.get('/reservas',         (_, res) => res.sendFile(path.join(frontendPath, 'reservas-peluqueria.html')));
// Vitrina pública del negocio: se sirve con las etiquetas Open Graph del
// negocio (nombre, eslogan, portada) para que el link se vea bonito al
// compartirlo por WhatsApp, Facebook o Instagram.
app.get('/vitrina', async (req, res) => {
  const fs = require('fs');
  let html;
  try { html = fs.readFileSync(path.join(frontendPath, 'vitrina.html'), 'utf8'); }
  catch { return res.status(404).end(); }
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
  let og = '';
  const n = String(req.query.n || '');
  if (/^[\w-]{8,64}$/.test(n)) {
    try {
      const { rows } = await pool.query(`SELECT nombre, logo_url FROM negocios WHERE id=? AND activo=1 LIMIT 1`, [n]);
      const cfg = await vitrinaRouter.configDe(n);
      if (rows[0] && cfg.activo && vitrinaRouter.PLANES_VITRINA.includes(await vitrinaRouter.planDe(n))) {
        const proto = String(req.get('x-forwarded-proto') || req.protocol).split(',')[0];
        const base = `${proto}://${req.get('host')}`;
        const img = cfg.banner_url || rows[0].logo_url || '/img/logo.png';
        const desc = cfg.eslogan || `Productos, promociones y pedidos de ${rows[0].nombre}`;
        og = [
          `<title>${esc(rows[0].nombre)}</title>`,
          `<meta name="description" content="${esc(desc)}">`,
          `<meta property="og:type" content="website">`,
          `<meta property="og:title" content="${esc(rows[0].nombre)}">`,
          `<meta property="og:description" content="${esc(desc)}">`,
          `<meta property="og:image" content="${esc(/^https?:/.test(img) ? img : base + img)}">`,
          `<meta property="og:url" content="${esc(base + '/vitrina?n=' + n)}">`,
          `<meta name="twitter:card" content="summary_large_image">`,
        ].join('\n');
      }
    } catch (_) {}
  }
  if (!og) og = '<title>Vitrina</title>';
  res.type('html').send(html.replace('<!--OG-->', og));
});

// ── Multer para logos y fotos ─────────────────────────────────────
// Solo imágenes, y la extensión sale del tipo real (no del nombre que manda el
// navegador): lo subido se sirve tal cual desde /uploads en el mismo dominio,
// así que un .html subido aquí podría robar la sesión de quien lo abra.
const IMG_EXT = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif' };
const storage = multer.diskStorage({
  destination: process.env.UPLOADS_DIR || './uploads',
  filename: (_, file, cb) => cb(null, uuid() + IMG_EXT[file.mimetype])
});
const upload = multer({ storage, limits: { fileSize: 5 * 1024 * 1024 }, fileFilter: (_, file, cb) => cb(null, !!IMG_EXT[file.mimetype]) });

// ── WebSocket (cocina en tiempo real) ─────────────────────────────
const wss = new WebSocketServer({ server });
const clients = new Map(); // negocio_id → Set<ws>

wss.on('connection', (ws, req) => {
  const url    = new URL(req.url, `http://localhost`);
  const negocio = url.searchParams.get('negocio_id') || 'global';
  if (!clients.has(negocio)) clients.set(negocio, new Set());
  clients.get(negocio).add(ws);
  ws.on('close', () => clients.get(negocio)?.delete(ws));
});

function broadcast(negocio_id, tipo, data) {
  const msg = JSON.stringify({ tipo, data, ts: Date.now() });
  clients.get(negocio_id)?.forEach(ws => {
    if (ws.readyState === 1) ws.send(msg);
  });
}
app.locals.broadcast = broadcast;

// ── Rutas ─────────────────────────────────────────────────────────
app.get('/api/health', async (_, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ ok: true, version: '1.0.0', name: 'BUNNYDJPOS' });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

app.use('/api/auth',       authRouter);
app.use('/api/superadmin', superadminRouter);
app.use('/api/admin',      usuariosRouter);
app.use('/api/admin',      adminRouter);
app.use('/api/admin',      clientesRouter);
app.use('/api/pos',        posRouter);
app.use('/api/inventario', inventarioRouter);
app.use('/api/peluqueria', peluqueriaRouter);
app.use('/api/domicilios', domiciliosRouter);
app.use('/api/publico',   publicoRouter);
app.use('/api/turno',     turnoRouter);
app.use('/api/soporte',   soporteRouter);
app.use('/api/bold',      boldRouter);
app.use('/api/vitrina',   vitrinaRouter);

// ── Info pública de negocio (para mostrar nombre en login) ────────
app.get('/api/negocio-pub/:id', async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT nombre, tipo, logo_url, nit, direccion, ciudad, telefono, departamento, idiomas, color_primario, moneda, zona_horaria, costo_domicilio FROM negocios WHERE id=? AND activo=1 LIMIT 1`,
      [req.params.id]
    );
    if (!rows[0]) return res.status(404).json({ error: 'No encontrado' });

    // Incluir info del contrato vigente (si existe la tabla)
    let contrato = null;
    try {
      const { rows: cr } = await pool.query(
        `SELECT id, estado, fecha_inicio, fecha_fin, tipo, valor FROM neg_contratos
         WHERE negocio_id=?
         ORDER BY FIELD(estado,'activo','pendiente','vencido','cancelado'), fecha_fin DESC
         LIMIT 1`,
        [req.params.id]
      );
      if (cr[0]) {
        let { id: cid, estado, fecha_fin, fecha_inicio, tipo, valor } = cr[0];
        const hoy = new Date();
        // Auto-activar: pendiente → activo si fecha_inicio llegó y fecha_fin no ha pasado aún
        if (estado === 'pendiente' && fecha_inicio) {
          const inicio = new Date(String(fecha_inicio).slice(0,10)+'T12:00:00');
          const fin2 = fecha_fin ? new Date(String(fecha_fin).slice(0,10)+'T12:00:00') : null;
          if (inicio <= hoy && (!fin2 || fin2 >= hoy)) {
            await pool.query(`UPDATE neg_contratos SET estado='activo', actualizado=NOW() WHERE id=?`, [cid]);
            estado = 'activo';
          }
        }
        // Auto-vencer: activo → pendiente (renovación) si fecha_fin ya pasó
        let renovacion = false;
        if (estado === 'activo' && fecha_fin) {
          const fin2 = new Date(String(fecha_fin).slice(0,10)+'T12:00:00');
          if (fin2 < hoy) {
            await pool.query(`UPDATE neg_contratos SET estado='pendiente', actualizado=NOW() WHERE id=?`, [cid]);
            estado = 'pendiente';
            renovacion = true;
          }
        }
        const fin = fecha_fin;
        let dias = null;
        if (fin) {
          const ms = new Date(String(fin).slice(0,10)+'T12:00:00') - hoy;
          dias = Math.ceil(ms / (1000*60*60*24));
        }
        contrato = {
          estado,
          fecha_fin: fin ? String(fin).slice(0,10) : null,
          dias_para_vencer: dias,
          renovacion,
          tipo: tipo || 'mensual',
          valor: parseFloat(valor) || 0
        };
      }
    } catch (_) {}

    let plan = 'free';
    try {
      const { rows: planRows } = await pool.query(
        `SELECT COALESCE(
           (SELECT c.plan FROM neg_contratos c WHERE c.negocio_id=? AND c.estado='activo' ORDER BY c.fecha_fin DESC LIMIT 1),
           np.plan, 'free'
         ) AS plan
         FROM negocios n LEFT JOIN neg_planes np ON np.negocio_id=n.id WHERE n.id=? LIMIT 1`,
        [req.params.id, req.params.id]
      );
      plan = planRows[0]?.plan || 'free';
    } catch (_) {}

    res.json({ ...rows[0], contrato, plan });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── Manifest de PWA personalizado por negocio ─────────────────────
// Evita tener que crear/mantener un archivo .json distinto por cada
// negocio nuevo (restaurante, minimercado, etc.) — el nombre, ícono y
// color se toman en vivo de la tabla `negocios` según ?n=.
const MANIFEST_APPS = {
  domicilios:        { label: 'Domicilios',      startUrl: '/domicilios.html',          themeColor: '#6C4FF6' },
  'citas-peluqueria': { label: 'Reservar Cita',   startUrl: '/reservas-peluqueria.html', themeColor: '#0B8457' },
  // Pantallas del personal (interna: el nombre corto es la pantalla, no el
  // negocio, para distinguir "POS" de "Admin" en la pantalla de inicio).
  'pos-restaurante':   { label: 'POS Restaurante',   startUrl: '/pos-restaurante.html',   themeColor: '#0B8457', interna: true },
  'pos-minimercado':   { label: 'POS Minimercado',   startUrl: '/pos-minimercado.html',   themeColor: '#0B8457', interna: true },
  'pos-peluqueria':    { label: 'POS Peluquería',    startUrl: '/pos-peluqueria.html',    themeColor: '#0B8457', interna: true },
  'pos-bar':           { label: 'POS Barra',         startUrl: '/pos-bar.html',           themeColor: '#086644', interna: true, icon: '/img/logo-bar.png', iconSizes: '256x256' },
  'admin-restaurante': { label: 'Admin Restaurante', startUrl: '/admin-restaurante.html', themeColor: '#0B8457', interna: true },
  'admin-minimercado': { label: 'Admin Minimercado', startUrl: '/admin-minimercado.html', themeColor: '#0B8457', interna: true },
  'admin-peluqueria':  { label: 'Admin Peluquería',  startUrl: '/admin-peluqueria.html',  themeColor: '#0B8457', interna: true },
  'admin-bar':         { label: 'Admin Barra',       startUrl: '/admin-bar.html',         themeColor: '#086644', interna: true, icon: '/img/logo-bar.png', iconSizes: '256x256' },
  cocina:              { label: 'Cocina',            startUrl: '/cocina.html',            themeColor: '#0B8457', interna: true },
  'admin-soporte':     { label: 'Soporte',           startUrl: '/admin-soporte.html',     themeColor: '#0B8457', interna: true },
  superadmin:          { label: 'SuperAdmin',        startUrl: '/superadmin.html',        themeColor: '#0B8457', interna: true },
};
app.get('/api/manifest/:app', async (req, res) => {
  const cfg = MANIFEST_APPS[req.params.app];
  if (!cfg) return res.status(404).json({ error: 'App no encontrada' });
  const negocioId = req.query.n;
  let nombre = 'BunnyDJPOS', icon = cfg.icon || '/img/logo.png', iconSizes = cfg.iconSizes || '1000x1000', theme = cfg.themeColor;
  let startUrl = cfg.startUrl;
  if (negocioId) {
    try {
      const { rows } = await pool.query(
        `SELECT nombre, logo_url, color_primario FROM negocios WHERE id=? AND activo=1 LIMIT 1`,
        [negocioId]
      );
      if (rows[0]) {
        nombre = rows[0].nombre || nombre;
        if (rows[0].logo_url) { icon = rows[0].logo_url; iconSizes = 'any'; }
        if (rows[0].color_primario) theme = rows[0].color_primario;
      }
    } catch (_) {}
    startUrl += `?n=${encodeURIComponent(negocioId)}`;
  }
  res.set('Content-Type', 'application/manifest+json');
  res.json({
    // id distinto por negocio: dos negocios en el mismo celular son dos apps.
    id: startUrl,
    name: `${nombre} — ${cfg.label}`,
    short_name: cfg.interna ? cfg.label : (nombre.length > 12 ? nombre.slice(0, 12) : nombre),
    description: `${cfg.label} de ${nombre}, BunnyDJPOS`,
    start_url: startUrl,
    scope: cfg.startUrl,
    display: 'standalone',
    orientation: 'any',
    background_color: '#ffffff',
    theme_color: theme,
    icons: [{ src: icon, sizes: iconSizes, type: 'image/png', purpose: 'any' }],
  });
});

// ── Subir logo de negocio ─────────────────────────────────────────
// Solo el super admin o un administrador de ese mismo negocio.
app.post('/api/negocios/:id/logo', authMiddleware, requireAdmin, (req, res, next) =>
  req.user.es_superadmin || req.user.negocio_id === req.params.id ? next() : res.status(403).json({ error: 'No puedes cambiar el logo de otro negocio' }),
  upload.single('logo'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Sube una imagen JPG, PNG, WEBP o GIF de hasta 5 MB' });
    const url = `/uploads/${req.file.filename}`;
    await pool.query(`UPDATE negocios SET logo_url=${ph(1)} WHERE id=${ph(2)}`, [url, req.params.id]);
    res.json({ url });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── Subir foto de empleado peluquería ─────────────────────────────
// Solo usuarios con sesión del negocio dueño del empleado (se valida antes de guardar el archivo).
app.post('/api/peluqueria/empleados/:id/foto', authMiddleware, async (req, res, next) => {
  try {
    const { rows } = await pool.query(`SELECT negocio_id FROM pel_empleados WHERE id=${ph(1)} LIMIT 1`, [req.params.id]);
    if (!rows[0]) return res.status(404).json({ error: 'Empleado no encontrado' });
    if (!req.user.es_superadmin && rows[0].negocio_id !== req.user.negocio_id) return res.status(403).json({ error: 'Ese empleado es de otro negocio' });
    next();
  } catch (e) { res.status(500).json({ error: e.message }); }
}, upload.single('foto'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Sube una imagen JPG, PNG, WEBP o GIF de hasta 5 MB' });
    const url = `/uploads/${req.file.filename}`;
    await pool.query(`UPDATE pel_empleados SET foto_url=${ph(1)} WHERE id=${ph(2)}`, [url, req.params.id]);
    res.json({ url });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ── Seed: crear superadmin si no existe ───────────────────────────
async function seedSuperadmin() {
  try {
    const email = process.env.SUPERADMIN_EMAIL || 'superadmin@bunnydjpos.com';
    const pass  = process.env.SUPERADMIN_PASS || '';
    const { rows } = await pool.query(`SELECT id FROM usuarios WHERE es_superadmin=1 LIMIT 1`);
    if (rows.length) return console.log('✅ Superadmin ya existe');
    if (pass.length < 12) return console.error('⚠️  Superadmin NO creado: define SUPERADMIN_PASS (mínimo 12 caracteres) en .env.');
    const hash = await bcrypt.hash(pass, 12);
    await pool.query(
      `INSERT INTO usuarios (id,nombre,email,username,password_hash,es_superadmin)
       VALUES (${ph(1)},${ph(2)},${ph(3)},${ph(4)},${ph(5)},1)`,
      [uuid(), 'Super Admin', email, 'superadmin', hash]
    );
    console.log(`✅ Superadmin creado: ${email}. Ya puedes quitar SUPERADMIN_PASS del .env.`);
  } catch (e) {
    console.error('Error creando superadmin:', e.message);
  }
}

// ── Seed: el superadmin original es el usuario maestro ───────────
// Si todavía no hay maestro, se marca la cuenta superadmin más antigua.
async function seedMaestro() {
  try {
    const { rows } = await pool.query(`SELECT id FROM usuarios WHERE es_maestro=1 LIMIT 1`);
    if (rows.length) return console.log('✅ Usuario maestro ya existe');
    const { rows: sa } = await pool.query(
      `SELECT id, email FROM usuarios WHERE es_superadmin=1 AND activo=1 ORDER BY creado ASC LIMIT 1`
    );
    if (!sa.length) return console.warn('⚠️  No hay superadmin para marcar como usuario maestro.');
    await pool.query(`UPDATE usuarios SET es_maestro=1 WHERE id=?`, [sa[0].id]);
    console.log(`✅ Usuario maestro: ${sa[0].email}`);
  } catch (e) {
    console.error('Error marcando el usuario maestro:', e.message);
  }
}

// ── Migraciones automáticas ───────────────────────────────────────
async function runMigrations() {
  const migrations = [
    { table: 'inventario', column: 'iva_pct',      sql: `ALTER TABLE inventario ADD COLUMN iva_pct DECIMAL(5,2) NOT NULL DEFAULT 0` },
    { table: 'inventario', column: 'codigo_barras', sql: `ALTER TABLE inventario ADD COLUMN codigo_barras VARCHAR(50) NULL` },
    { table: 'negocios',   column: 'departamento', sql: `ALTER TABLE negocios ADD COLUMN departamento VARCHAR(100) NULL` },
    { table: 'negocios',   column: 'idiomas',      sql: `ALTER TABLE negocios ADD COLUMN idiomas VARCHAR(255) NULL DEFAULT '["es"]'` },
    { table: 'negocios',   column: 'color_primario', sql: `ALTER TABLE negocios ADD COLUMN color_primario VARCHAR(20) NULL` },
    { table: 'negocios',   column: 'moneda',       sql: `ALTER TABLE negocios ADD COLUMN moneda VARCHAR(3) NOT NULL DEFAULT 'COP'` },
    { table: 'negocios',   column: 'zona_horaria', sql: `ALTER TABLE negocios ADD COLUMN zona_horaria VARCHAR(50) NOT NULL DEFAULT 'America/Bogota'` },
    { table: 'comandas',   column: 'es_adicion',   sql: `ALTER TABLE comandas ADD COLUMN es_adicion TINYINT(1) NOT NULL DEFAULT 0` },
    { table: 'comandas',   column: 'pagado',       sql: `ALTER TABLE comandas ADD COLUMN pagado DECIMAL(10,2) NOT NULL DEFAULT 0` },
    { table: 'comandas',   column: 'descuento',    sql: `ALTER TABLE comandas ADD COLUMN descuento DECIMAL(10,2) NOT NULL DEFAULT 0` },
    { table: 'fiados',     column: 'pagado_monto', sql: `ALTER TABLE fiados ADD COLUMN pagado_monto DECIMAL(10,2) NOT NULL DEFAULT 0` },
    { table: 'gastos',     column: 'proveedor_id', sql: `ALTER TABLE gastos ADD COLUMN proveedor_id VARCHAR(36) NULL` },
    { table: 'gastos',     column: 'pagado_en',    sql: `ALTER TABLE gastos ADD COLUMN pagado_en DATETIME NULL` },
    { table: 'gastos',     column: 'pagado_metodo', sql: `ALTER TABLE gastos ADD COLUMN pagado_metodo VARCHAR(20) NULL` },
    { table: 'gastos',     column: 'pagado_monto', sql: `ALTER TABLE gastos ADD COLUMN pagado_monto DECIMAL(10,2) NOT NULL DEFAULT 0` },
    { table: 'pedidos_proveedor', column: 'gasto_id', sql: `ALTER TABLE pedidos_proveedor ADD COLUMN gasto_id VARCHAR(36) NULL` },
    { table: 'proveedores', column: 'catalogo_url', sql: `ALTER TABLE proveedores ADD COLUMN catalogo_url VARCHAR(300) NULL` },
    { table: 'ventas', column: 'comanda_id', sql: `ALTER TABLE ventas ADD COLUMN comanda_id VARCHAR(36) NULL` },
    // % de las ventas de la categoría que se le paga al arrendador (0 = no aplica)
    { table: 'menu_categorias', column: 'participacion_pct', sql: `ALTER TABLE menu_categorias ADD COLUMN participacion_pct DECIMAL(5,2) NOT NULL DEFAULT 0` },
    { table: 'menu_items', column: 'nombre_zh',    sql: `ALTER TABLE menu_items ADD COLUMN nombre_zh VARCHAR(200) NULL` },
    { table: 'menu_items', column: 'descripcion_zh', sql: `ALTER TABLE menu_items ADD COLUMN descripcion_zh TEXT NULL` },
    { table: 'domicilios_pedidos', column: 'pago_estado', sql: `ALTER TABLE domicilios_pedidos ADD COLUMN pago_estado VARCHAR(20) NOT NULL DEFAULT 'pendiente'` },
    { table: 'domicilios_pedidos', column: 'venta_id',    sql: `ALTER TABLE domicilios_pedidos ADD COLUMN venta_id VARCHAR(36) NULL` },
    { table: 'empleados', column: 'lat',    sql: `ALTER TABLE empleados ADD COLUMN lat DECIMAL(10,7) NULL` },
    { table: 'empleados', column: 'lng',    sql: `ALTER TABLE empleados ADD COLUMN lng DECIMAL(10,7) NULL` },
    { table: 'empleados', column: 'gps_at', sql: `ALTER TABLE empleados ADD COLUMN gps_at TIMESTAMP NULL` },
    { table: 'empleados', column: 'foto_url', sql: `ALTER TABLE empleados ADD COLUMN foto_url VARCHAR(300) NULL` },
    { table: 'empleados', column: 'vehiculo', sql: `ALTER TABLE empleados ADD COLUMN vehiculo VARCHAR(20) NULL` },
    { table: 'empleados', column: 'placa',    sql: `ALTER TABLE empleados ADD COLUMN placa VARCHAR(20) NULL` },
    { table: 'empleados', column: 'color_vehiculo', sql: `ALTER TABLE empleados ADD COLUMN color_vehiculo VARCHAR(40) NULL` },
    { table: 'ventas', column: 'monto_efectivo', sql: `ALTER TABLE ventas ADD COLUMN monto_efectivo DECIMAL(10,2) NOT NULL DEFAULT 0` },
    { table: 'ventas', column: 'monto_tarjeta',  sql: `ALTER TABLE ventas ADD COLUMN monto_tarjeta  DECIMAL(10,2) NOT NULL DEFAULT 0` },
    { table: 'ventas', column: 'monto_nequi',    sql: `ALTER TABLE ventas ADD COLUMN monto_nequi    DECIMAL(10,2) NOT NULL DEFAULT 0` },
    { table: 'ventas', column: 'anulado_en',        sql: `ALTER TABLE ventas ADD COLUMN anulado_en TIMESTAMP NULL` },
    { table: 'ventas', column: 'anulado_por',       sql: `ALTER TABLE ventas ADD COLUMN anulado_por VARCHAR(36) NULL` },
    { table: 'ventas', column: 'motivo_anulacion',  sql: `ALTER TABLE ventas ADD COLUMN motivo_anulacion VARCHAR(255) NULL` },
    { table: 'ventas', column: 'evidencia_pago_url', sql: `ALTER TABLE ventas ADD COLUMN evidencia_pago_url VARCHAR(300) NULL` },
    // Revisión mensual de comprobantes: quién y cuándo confirmó el pago
    { table: 'ventas', column: 'evidencia_confirmada_en',  sql: `ALTER TABLE ventas ADD COLUMN evidencia_confirmada_en DATETIME NULL` },
    { table: 'ventas', column: 'evidencia_confirmada_por', sql: `ALTER TABLE ventas ADD COLUMN evidencia_confirmada_por VARCHAR(36) NULL` },
    { table: 'pel_ventas', column: 'evidencia_pago_url',       sql: `ALTER TABLE pel_ventas ADD COLUMN evidencia_pago_url VARCHAR(300) NULL` },
    { table: 'pel_ventas', column: 'evidencia_confirmada_en',  sql: `ALTER TABLE pel_ventas ADD COLUMN evidencia_confirmada_en DATETIME NULL` },
    { table: 'pel_ventas', column: 'evidencia_confirmada_por', sql: `ALTER TABLE pel_ventas ADD COLUMN evidencia_confirmada_por VARCHAR(36) NULL` },
    { table: 'menu_items', column: 'foto_url', sql: `ALTER TABLE menu_items ADD COLUMN foto_url VARCHAR(255) NULL` },
    { table: 'domicilios_pedidos', column: 'calificacion',      sql: `ALTER TABLE domicilios_pedidos ADD COLUMN calificacion TINYINT NULL` },
    { table: 'domicilios_pedidos', column: 'calificacion_nota', sql: `ALTER TABLE domicilios_pedidos ADD COLUMN calificacion_nota VARCHAR(255) NULL` },
    { table: 'domicilios_pedidos', column: 'metodo_pago',    sql: `ALTER TABLE domicilios_pedidos ADD COLUMN metodo_pago VARCHAR(20) NOT NULL DEFAULT 'efectivo'` },
    { table: 'domicilios_pedidos', column: 'monto_efectivo', sql: `ALTER TABLE domicilios_pedidos ADD COLUMN monto_efectivo DECIMAL(10,2) NOT NULL DEFAULT 0` },
    { table: 'domicilios_pedidos', column: 'monto_tarjeta',  sql: `ALTER TABLE domicilios_pedidos ADD COLUMN monto_tarjeta  DECIMAL(10,2) NOT NULL DEFAULT 0` },
    { table: 'domicilios_pedidos', column: 'monto_nequi',    sql: `ALTER TABLE domicilios_pedidos ADD COLUMN monto_nequi    DECIMAL(10,2) NOT NULL DEFAULT 0` },
    { table: 'domicilios_pedidos', column: 'llego_en',       sql: `ALTER TABLE domicilios_pedidos ADD COLUMN llego_en TIMESTAMP NULL` },
    { table: 'domicilios_pedidos', column: 'tipo_entrega',   sql: `ALTER TABLE domicilios_pedidos ADD COLUMN tipo_entrega VARCHAR(20) NOT NULL DEFAULT 'domicilio'` },
    { table: 'mesa_estado', column: 'sesion_token', sql: `ALTER TABLE mesa_estado ADD COLUMN sesion_token VARCHAR(36) NULL` },
    { table: 'menu_items', column: 'promo_activo',    sql: `ALTER TABLE menu_items ADD COLUMN promo_activo TINYINT(1) NOT NULL DEFAULT 0` },
    { table: 'menu_items', column: 'promo_precio',    sql: `ALTER TABLE menu_items ADD COLUMN promo_precio DECIMAL(10,2) NULL` },
    { table: 'menu_items', column: 'promo_desde',     sql: `ALTER TABLE menu_items ADD COLUMN promo_desde DATE NULL` },
    { table: 'menu_items', column: 'promo_hasta',     sql: `ALTER TABLE menu_items ADD COLUMN promo_hasta DATE NULL` },
    { table: 'menu_items', column: 'destacado',       sql: `ALTER TABLE menu_items ADD COLUMN destacado TINYINT(1) NOT NULL DEFAULT 0` },
    { table: 'menu_items', column: 'destacado_texto', sql: `ALTER TABLE menu_items ADD COLUMN destacado_texto VARCHAR(100) NULL` },
    { table: 'venta_items', column: 'menu_item_id',   sql: `ALTER TABLE venta_items ADD COLUMN menu_item_id VARCHAR(36) NULL, ADD INDEX idx_vi_menu_item (menu_item_id)` },
    { table: 'menu_items', column: 'favorito',       sql: `ALTER TABLE menu_items ADD COLUMN favorito TINYINT(1) NOT NULL DEFAULT 0` },
    { table: 'negocios', column: 'costo_domicilio', sql: `ALTER TABLE negocios ADD COLUMN costo_domicilio DECIMAL(10,2) NOT NULL DEFAULT 0` },
    { table: 'domicilios_pedidos', column: 'costo_domicilio', sql: `ALTER TABLE domicilios_pedidos ADD COLUMN costo_domicilio DECIMAL(10,2) NOT NULL DEFAULT 0` },
    {
      table: 'domicilios_pedidos', column: '__create__',
      createSql: `CREATE TABLE IF NOT EXISTS domicilios_pedidos (
        id VARCHAR(36) PRIMARY KEY,
        negocio_id VARCHAR(36) NOT NULL,
        tipo VARCHAR(20) NOT NULL DEFAULT 'restaurante',
        cliente_nombre VARCHAR(100) NOT NULL,
        cliente_tel VARCHAR(30) NOT NULL,
        cliente_dir TEXT NOT NULL,
        items JSON NOT NULL,
        notas TEXT,
        estado VARCHAR(20) NOT NULL DEFAULT 'pendiente',
        domiciliario_id VARCHAR(36),
        pago_estado VARCHAR(20) NOT NULL DEFAULT 'pendiente',
        venta_id VARCHAR(36) NULL,
        calificacion TINYINT NULL,
        calificacion_nota VARCHAR(255) NULL,
        metodo_pago VARCHAR(20) NOT NULL DEFAULT 'efectivo',
        monto_efectivo DECIMAL(10,2) NOT NULL DEFAULT 0,
        monto_tarjeta DECIMAL(10,2) NOT NULL DEFAULT 0,
        monto_nequi DECIMAL(10,2) NOT NULL DEFAULT 0,
        subtotal DECIMAL(12,2) DEFAULT 0,
        total DECIMAL(12,2) DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        actualizado TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_negocio (negocio_id),
        INDEX idx_estado (estado)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`
    },
    {
      table: 'empleados', column: '__create__',
      createSql: `CREATE TABLE IF NOT EXISTS empleados (
        id VARCHAR(36) PRIMARY KEY,
        negocio_id VARCHAR(36) NOT NULL,
        nombre VARCHAR(100) NOT NULL,
        documento VARCHAR(30) NOT NULL,
        celular VARCHAR(30) NOT NULL,
        rol VARCHAR(30) NOT NULL DEFAULT 'domiciliario',
        activo TINYINT(1) DEFAULT 1,
        token VARCHAR(80) UNIQUE NOT NULL,
        lat DECIMAL(10,7) NULL,
        lng DECIMAL(10,7) NULL,
        gps_at TIMESTAMP NULL,
        foto_url VARCHAR(300) NULL,
        vehiculo VARCHAR(20) NULL,
        placa VARCHAR(20) NULL,
        color_vehiculo VARCHAR(40) NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_negocio (negocio_id),
        UNIQUE KEY uk_neg_doc (negocio_id, documento)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`
    },
    {
      table: 'domicilios_riders', column: '__create__',
      createSql: `CREATE TABLE IF NOT EXISTS domicilios_riders (
        id VARCHAR(36) PRIMARY KEY,
        negocio_id VARCHAR(36) NOT NULL,
        nombre VARCHAR(100) NOT NULL,
        telefono VARCHAR(30),
        token VARCHAR(80) UNIQUE NOT NULL,
        activo TINYINT(1) DEFAULT 1,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_negocio (negocio_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`
    },
    {
      table: 'menu_item_recetas', column: '__create__',
      createSql: `CREATE TABLE IF NOT EXISTS menu_item_recetas (
        id            INT AUTO_INCREMENT PRIMARY KEY,
        menu_item_id  VARCHAR(36) NOT NULL,
        negocio_id    VARCHAR(36) NOT NULL,
        inventario_id VARCHAR(36) NOT NULL,
        cantidad      DECIMAL(12,3) NOT NULL DEFAULT 1,
        FOREIGN KEY (menu_item_id)  REFERENCES menu_items(id)  ON DELETE CASCADE,
        FOREIGN KEY (negocio_id)    REFERENCES negocios(id)    ON DELETE CASCADE,
        FOREIGN KEY (inventario_id) REFERENCES inventario(id)  ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
      // Sin COLLATE explícito, MariaDB 11+ crea la tabla con el collation
      // por defecto del charset (utf8mb4_uca1400_ai_ci), que no coincide con
      // utf8mb4_unicode_ci usado en menu_items/inventario/negocios — eso
      // rompe las FK con errno 150 "incorrectly formed" en instalaciones
      // nuevas de MariaDB (no en las viejas, que traían utf8mb4_unicode_ci
      // como default de servidor).
    },
    {
      table: 'pedidos_cliente', column: '__create__',
      createSql: `CREATE TABLE IF NOT EXISTS pedidos_cliente (
        id VARCHAR(36) PRIMARY KEY,
        negocio_id VARCHAR(36) NOT NULL,
        mesa_id VARCHAR(36) NOT NULL,
        mesa_num INT,
        mesa_nombre VARCHAR(60),
        cliente_nombre VARCHAR(100),
        items JSON NOT NULL,
        notas TEXT,
        estado VARCHAR(20) NOT NULL DEFAULT 'pendiente_aprobacion',
        motivo_rechazo VARCHAR(255),
        comanda_id VARCHAR(36),
        creado TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        actualizado TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (negocio_id) REFERENCES negocios(id) ON DELETE CASCADE,
        FOREIGN KEY (mesa_id) REFERENCES mesas(id) ON DELETE CASCADE,
        INDEX idx_negocio_estado (negocio_id, estado),
        INDEX idx_mesa (mesa_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
    },
    { table: 'pedidos_cliente', column: 'cliente_nombre', sql: `ALTER TABLE pedidos_cliente ADD COLUMN cliente_nombre VARCHAR(100) NULL` },
    { table: 'pedidos_cliente', column: 'cliente_celular', sql: `ALTER TABLE pedidos_cliente ADD COLUMN cliente_celular VARCHAR(30) NULL` },

    // ── Columnas que routes/pos.js y routes/inventario.js ya esperaban pero
    // nunca quedaron como migración — instalaciones corridas desde un
    // schema_mariadb.sql viejo (como esta) se quedaban sin ellas y cualquier
    // alta de artículo de menú, inventario o venta fallaba con "Unknown
    // column". No son solo para el módulo bar: afectan todo el POS.
    { table: 'menu_items', column: 'inventario_id', sql: `ALTER TABLE menu_items ADD COLUMN inventario_id VARCHAR(36) NULL` },
    { table: 'menu_items', column: 'stock',         sql: `ALTER TABLE menu_items ADD COLUMN stock DECIMAL(12,3) NULL` },
    { table: 'menu_items', column: 'stock_min',      sql: `ALTER TABLE menu_items ADD COLUMN stock_min DECIMAL(12,3) NOT NULL DEFAULT 0` },

    { table: 'inventario', column: 'modulo',           sql: `ALTER TABLE inventario ADD COLUMN modulo VARCHAR(30) NOT NULL DEFAULT 'restaurante'` },
    { table: 'inventario', column: 'unidad_compra',    sql: `ALTER TABLE inventario ADD COLUMN unidad_compra VARCHAR(30) NULL` },
    { table: 'inventario', column: 'descripcion',      sql: `ALTER TABLE inventario ADD COLUMN descripcion VARCHAR(300) NULL` },
    { table: 'inventario', column: 'margen',           sql: `ALTER TABLE inventario ADD COLUMN margen DECIMAL(6,2) NULL` },
    { table: 'inventario', column: 'es_paquete',       sql: `ALTER TABLE inventario ADD COLUMN es_paquete TINYINT(1) NOT NULL DEFAULT 0` },
    { table: 'inventario', column: 'cantidad_paquete', sql: `ALTER TABLE inventario ADD COLUMN cantidad_paquete INT NULL` },

    { table: 'ventas', column: 'cliente_id', sql: `ALTER TABLE ventas ADD COLUMN cliente_id VARCHAR(36) NULL` },

    // routes/usuarios.js lee/escribe esta columna en /admin/usuarios y en
    // nómina, pero solo existía como script manual (migrate_empleado_numero.js,
    // nunca corrido acá) — sin esto, GET /admin/usuarios tiraba 500 en
    // cualquier instalación nueva.
    { table: 'usuarios', column: 'numero_empleado', sql: `ALTER TABLE usuarios ADD COLUMN numero_empleado INT DEFAULT NULL COMMENT 'ID secuencial por negocio'` },

    {
      table: 'clientes', column: '__create__',
      createSql: `CREATE TABLE IF NOT EXISTS clientes (
        id         VARCHAR(36)  PRIMARY KEY,
        negocio_id VARCHAR(36)  NOT NULL,
        nombre     VARCHAR(120) NOT NULL,
        telefono   VARCHAR(30)  NULL,
        email      VARCHAR(150) NULL,
        documento  VARCHAR(40)  NULL,
        activo     TINYINT(1)   NOT NULL DEFAULT 1,
        creado     TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (negocio_id) REFERENCES negocios(id) ON DELETE CASCADE,
        INDEX idx_negocio_nombre (negocio_id, nombre)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
    },
    // La creación de `clientes` de arriba se quedó corta — routes/clientes.js
    // siempre inserta/actualiza estas columnas pero nunca se agregaron.
    { table: 'clientes', column: 'direccion',    sql: `ALTER TABLE clientes ADD COLUMN direccion VARCHAR(255) NULL` },
    { table: 'clientes', column: 'notas',        sql: `ALTER TABLE clientes ADD COLUMN notas VARCHAR(500) NULL` },
    { table: 'clientes', column: 'departamento', sql: `ALTER TABLE clientes ADD COLUMN departamento VARCHAR(80) NULL` },
    { table: 'clientes', column: 'ciudad',       sql: `ALTER TABLE clientes ADD COLUMN ciudad VARCHAR(80) NULL` },

    {
      table: 'fiados', column: '__create__',
      createSql: `CREATE TABLE IF NOT EXISTS fiados (
        id              VARCHAR(36)   PRIMARY KEY,
        negocio_id      VARCHAR(36)   NOT NULL,
        cliente_id      VARCHAR(36)   NULL,
        cliente_nombre  VARCHAR(120)  NOT NULL,
        cliente_telefono VARCHAR(30)  NOT NULL,
        mesa_id         VARCHAR(36)   NULL,
        mesa_num        VARCHAR(20)   NULL,
        items           JSON          NOT NULL,
        subtotal        DECIMAL(12,2) NOT NULL DEFAULT 0,
        descuento       DECIMAL(12,2) NOT NULL DEFAULT 0,
        total           DECIMAL(12,2) NOT NULL DEFAULT 0,
        estado          VARCHAR(20)   NOT NULL DEFAULT 'pendiente',
        venta_id        VARCHAR(36)   NULL,
        pagado_metodo   VARCHAR(20)   NULL,
        pagado_en       TIMESTAMP     NULL,
        usuario_id      VARCHAR(36)   NULL,
        creado          TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (negocio_id) REFERENCES negocios(id) ON DELETE CASCADE,
        INDEX idx_negocio_estado (negocio_id, estado)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
    },

    // ── Pagos con Bold (routes/bold.js)
    {
      table: 'bold_config', column: '__create__',
      createSql: `CREATE TABLE IF NOT EXISTS bold_config (
        negocio_id   VARCHAR(36)  PRIMARY KEY,
        identity_key VARCHAR(200) NULL,
        secret_key   VARCHAR(200) NULL,
        activo       TINYINT(1)   NOT NULL DEFAULT 0,
        modo_pruebas TINYINT(1)   NOT NULL DEFAULT 0,
        actualizado  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (negocio_id) REFERENCES negocios(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
    },
    {
      table: 'bold_pagos', column: '__create__',
      createSql: `CREATE TABLE IF NOT EXISTS bold_pagos (
        id          VARCHAR(36)   PRIMARY KEY,
        negocio_id  VARCHAR(36)   NOT NULL,
        referencia  VARCHAR(60)   NOT NULL UNIQUE,
        link        VARCHAR(60)   NOT NULL,
        url         VARCHAR(300)  NOT NULL,
        monto       DECIMAL(12,2) NOT NULL,
        estado      VARCHAR(20)   NOT NULL DEFAULT 'PENDIENTE',
        payment_id  VARCHAR(60)   NULL,
        metodo      VARCHAR(30)   NULL,
        venta_id    VARCHAR(36)   NULL,
        creado_por  VARCHAR(36)   NULL,
        creado      TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
        vence_en    DATETIME      NOT NULL,
        pagado_en   DATETIME      NULL,
        ultima_consulta DATETIME  NULL,
        FOREIGN KEY (negocio_id) REFERENCES negocios(id) ON DELETE CASCADE,
        INDEX idx_negocio_estado (negocio_id, estado),
        INDEX idx_link (link)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
    },

    // Única cuenta que puede cambiar claves de administradores (middleware/cuentas.js)
    { table: 'usuarios', column: 'es_maestro', sql: `ALTER TABLE usuarios ADD COLUMN es_maestro TINYINT(1) NOT NULL DEFAULT 0` },
    // PIN de ingreso de domiciliarios (routes/domicilios.js, routes/admin.js)
    { table: 'empleados', column: 'pin_hash', sql: `ALTER TABLE empleados ADD COLUMN pin_hash VARCHAR(100) NULL` },
    // Código de 6 dígitos para administradores (routes/auth.js, totp.js)
    { table: 'usuarios', column: 'totp_secret',      sql: `ALTER TABLE usuarios ADD COLUMN totp_secret VARCHAR(64) NULL` },
    { table: 'usuarios', column: 'totp_activo',      sql: `ALTER TABLE usuarios ADD COLUMN totp_activo TINYINT(1) NOT NULL DEFAULT 0` },
    { table: 'usuarios', column: 'totp_ultimo_paso', sql: `ALTER TABLE usuarios ADD COLUMN totp_ultimo_paso BIGINT NULL` },
    {
      table: 'totp_respaldo', column: '__create__',
      createSql: `CREATE TABLE IF NOT EXISTS totp_respaldo (
        id         VARCHAR(36) PRIMARY KEY,
        usuario_id VARCHAR(36) NOT NULL,
        code_hash  CHAR(64)    NOT NULL,
        usado      DATETIME    NULL,
        FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE,
        INDEX idx_usuario_code (usuario_id, code_hash)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
    },
    // Sube con cada cambio de contraseña para invalidar sesiones abiertas (middleware/auth.js)
    { table: 'usuarios', column: 'token_version', sql: `ALTER TABLE usuarios ADD COLUMN token_version INT NOT NULL DEFAULT 0` },

    // ── Recuperación de contraseña por enlace (routes/auth.js)
    {
      table: 'password_resets', column: '__create__',
      createSql: `CREATE TABLE IF NOT EXISTS password_resets (
        token_hash CHAR(64)    PRIMARY KEY,
        usuario_id VARCHAR(36) NOT NULL,
        creado     TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
        expira     DATETIME    NOT NULL,
        usado      DATETIME    NULL,
        FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE,
        INDEX idx_usuario_creado (usuario_id, creado)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
    },
  ];
  // Primero todas las tablas y después las columnas: en una base nueva, agregar una
  // columna a una tabla que se crea más abajo en la lista fallaba en el primer arranque.
  const ordenadas = [...migrations.filter(m => m.createSql), ...migrations.filter(m => !m.createSql)];
  for (const m of ordenadas) {
    try {
      if (m.createSql) {
        // Migración tipo CREATE TABLE IF NOT EXISTS
        await pool.query(m.createSql);
        console.log(`✅ Tabla ${m.table} OK`);
      } else {
        // Migración tipo ADD COLUMN
        if (!(await pool.columnaExiste(m.table, m.column))) {
          await pool.query(m.sql);
          pool.columnaAgregada(m.table, m.column);
          console.log(`✅ Migración ${m.table}.${m.column} OK`);
        }
      }
    } catch (e) {
      console.error(`Error migración ${m.table}:`, e.message);
    }
  }

  // El módulo Hotel se retiró: se borran sus tablas (hijas antes que padres
  // por las llaves foráneas). IF EXISTS hace que solo actúe una vez.
  for (const t of ['htl_reserva_cargos', 'htl_pagos', 'htl_reservas', 'htl_servicios', 'htl_habitaciones']) {
    try {
      await pool.query(`DROP TABLE IF EXISTS ${t}`);
    } catch (e) {
      console.error(`Error borrando ${t}:`, e.message);
    }
  }

  // Tablas retiradas en la auditoría 2026-12 (docs/auditoria-2026-12.md): Moto Ratón
  // (sin pantallas) y asistencia (reemplazada por horarios). facturas_electronicas
  // se conserva para la facturación electrónica. Solo se borran si están vacías; si alguna tiene datos se deja
  // y se avisa, para que nadie pierda información sin revisarla antes.
  for (const t of ['mr_viajes', 'mr_conductores', 'mr_pasajeros', 'asistencia']) {
    try {
      const { rows } = await pool.query(
        `SELECT COUNT(*) AS n FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`, [t]);
      if (!parseInt(rows[0]?.n)) continue;
      const { rows: filas } = await pool.query(`SELECT COUNT(*) AS n FROM ${t}`);
      if (parseInt(filas[0]?.n) > 0) { console.warn(`⚠️  Tabla retirada ${t} tiene ${filas[0].n} filas: no se borra. Revísala y bórrala a mano.`); continue; }
      await pool.query(`DROP TABLE ${t}`);
      console.log(`🗑️  Tabla retirada ${t} borrada (estaba vacía)`);
    } catch (e) {
      console.error(`Error retirando ${t}:`, e.message);
    }
  }
}

// ── Limpieza de la tabla sesiones ─────────────────────────────────
// Cada ingreso deja una fila (routes/auth.js). Se conservan 30 días como historial
// de ingresos y lo más viejo se borra, para que la tabla no crezca sin límite.
async function limpiarSesiones() {
  try {
    const { rows } = await pool.query(`DELETE FROM sesiones WHERE expira < NOW() - INTERVAL 30 DAY`);
    if (rows.affectedRows) console.log(`🧹 Sesiones de más de 30 días borradas: ${rows.affectedRows}`);
  } catch (e) {
    console.error('Error limpiando sesiones:', e.message);
  }
}

// ── Arrancar ──────────────────────────────────────────────────────
server.listen(PORT, async () => {
  console.log(`\n🐰 BUNNYDJPOS API → http://localhost:${PORT}`);
  console.log(`   WebSocket   → ws://localhost:${PORT}?negocio_id=<id>`);
  await seedSuperadmin();
  await runMigrations();
  await seedMaestro();
  await limpiarSesiones();
  setInterval(limpiarSesiones, 24 * 60 * 60 * 1000);
});
