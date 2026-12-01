/**
 * BUNNYDJPOS / DJPOS
 * © 2026 Juan Manuel Franco Rodríguez. Todos los derechos reservados.
 * Software de uso propietario y registrado. Prohibida su reproducción,
 * distribución o modificación sin autorización expresa del autor.
 */
/**
 * routes/damacore.js — Consola única: el super admin de DJPOS administra las empresas de DAMACore.
 *
 * DAMACore (ERP/CRM) corre aparte: una instalación por empresa y un «panel de empresas»
 * (ordena-erp/panel, puerto 3009, solo en 127.0.0.1). Aquí no se duplica nada: el super admin
 * ve la pantalla del panel dentro de superadmin.html y cada petición pasa por este backend, que
 * valida la sesión de super admin (superadmin.js monta este router después de authMiddleware y
 * superadminOnly) y la reenvía al panel con la clave interna PANEL_LLAVE_DJPOS.
 *
 * Variables (.env):
 *   DAMACORE_PANEL_URL    dirección local del panel (por defecto http://127.0.0.1:3009)
 *   DAMACORE_PANEL_LLAVE  la misma clave que PANEL_LLAVE_DJPOS en el .env del panel
 */
const router = require('express').Router();

const BASE  = () => String(process.env.DAMACORE_PANEL_URL || 'http://127.0.0.1:3009').replace(/\/+$/, '');
const LLAVE = () => String(process.env.DAMACORE_PANEL_LLAVE || '');

// Solo las rutas que existen en el panel; cualquier otra se rechaza aquí mismo.
const RUTAS = [
  [/^me$/,                                   ['GET']],
  [/^empresas$/,                             ['GET', 'POST']],
  [/^bitacora$/,                             ['GET']],
  [/^trabajos\/[0-9a-f]{12}$/,               ['GET']],
  [/^empresas\/[\w.-]{1,60}\/[a-z]{1,20}$/,  ['GET', 'POST', 'PUT']],
];

router.all(/^\/(.+)$/, async (req, res) => {
  const ruta = req.params[0];
  const ok = RUTAS.find(([re]) => re.test(ruta));
  if (!ok) return res.status(404).json({ error: 'Ruta no encontrada.' });
  if (!ok[1].includes(req.method)) return res.status(405).json({ error: 'Método no permitido.' });
  if (!LLAVE()) return res.status(503).json({ error: 'Falta conectar el panel de DAMACore: define DAMACORE_PANEL_LLAVE en el .env de DJPOS (la misma que PANEL_LLAVE_DJPOS del panel).' });

  const conCuerpo = req.method !== 'GET';
  const ctl = new AbortController();
  // crear una empresa responde enseguida (sigue en segundo plano); respaldos y reinicios pueden tardar hasta 2 minutos
  const espera = setTimeout(() => ctl.abort(), 150000);
  try {
    const r = await fetch(`${BASE()}/api/${ruta}`, {
      method: req.method,
      headers: {
        'X-Panel': '1',
        'X-Panel-Llave': LLAVE(),
        'X-Panel-Usuario': String(req.user?.email || req.user?.id || 'super admin').replace(/[^\w.@ -]/g, '').slice(0, 80),
        ...(conCuerpo ? { 'Content-Type': 'application/json' } : {}),
      },
      body: conCuerpo ? JSON.stringify(req.body || {}) : undefined,
      signal: ctl.signal,
    });
    const txt = await r.text();
    res.status(r.status).type('application/json').set('Cache-Control', 'no-store').send(txt || '{}');
  } catch (e) {
    const msg = e.name === 'AbortError' ? 'El panel de DAMACore tardó demasiado en responder.' : 'El panel de DAMACore no responde. Revisa que esté encendido: pm2 status ordena-panel';
    res.status(502).json({ error: msg });
  } finally {
    clearTimeout(espera);
  }
});

/* Archivos de la pantalla del panel (index.html, panel.js, panel.css), servidos en /damacore-panel/ desde el mismo
   origen que superadmin.html para que la pantalla use la sesión del super admin. No tienen datos: los datos solo
   salen por /api/superadmin/damacore con sesión de super admin. */
const ARCHIVOS = { 'index.html': 'text/html; charset=utf-8', 'panel.js': 'text/javascript; charset=utf-8', 'panel.css': 'text/css; charset=utf-8' };
async function pantalla(req, res) {
  const f = req.params.f || 'index.html';
  if (!ARCHIVOS[f]) return res.status(404).send('No encontrado');
  try {
    const r = await fetch(`${BASE()}/${f === 'index.html' ? '' : f}`);
    if (!r.ok) return res.status(502).send('El panel de DAMACore no responde.');
    res.set({
      'Content-Type': ARCHIVOS[f],
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; connect-src 'self'; frame-ancestors 'self'; base-uri 'none'; form-action 'self'",
      'X-Robots-Tag': 'noindex, nofollow',
    }).send(Buffer.from(await r.arrayBuffer()));
  } catch (e) {
    res.status(502).send('El panel de DAMACore no responde.');
  }
}

module.exports = { router, pantalla };
