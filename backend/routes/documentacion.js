/**
 * BUNNYDJPOS / DJPOS
 * © 2026 Juan Manuel Franco Rodríguez. Todos los derechos reservados.
 * Software de uso propietario y registrado. Prohibida su reproducción,
 * distribución o modificación sin autorización expresa del autor.
 */
/**
 * routes/documentacion.js — Documentación técnica dentro del super admin.
 *
 * Entrega los Markdown de docs/ de cada sistema para que superadmin.html los muestre
 * (con sus diagramas) y permita guardarlos en PDF. Se monta en superadmin.js, así que
 * solo el super admin llega aquí: la documentación describe rutas, base de datos y riesgos.
 *
 * Fuentes (se leen en cada petición, así que quedan al día con cada despliegue):
 *   DJPOS     docs/ de este repositorio
 *   DAMACore  DAMACORE_DOCS_DIR o, si no está definida, ~/ordena-src/docs (la copia que
 *             actualiza deploy/actualizar-desde-github.sh de DAMACore)
 *   Plaza     PLAZA_DOCS_DIR o ~/plaza-local: su README.md y su DEPLOY_MANUAL.md (no tiene docs/)
 */
const router = require('express').Router();
const fs = require('fs');
const path = require('path');
const os = require('os');

const SISTEMAS = {
  djpos: { titulo: 'DJPOS', sub: 'Punto de venta multi-negocio', dir: () => path.join(__dirname, '..', '..', 'docs') },
  damacore: { titulo: 'DAMACore', sub: 'ERP y CRM con agentes de IA', dir: () => process.env.DAMACORE_DOCS_DIR || path.join(os.homedir(), 'ordena-src', 'docs') },
  plaza: { titulo: 'Plaza Local', sub: 'Centro comercial digital', dir: () => process.env.PLAZA_DOCS_DIR || path.join(os.homedir(), 'plaza-local'),
    solo: ['README.md', 'DEPLOY_MANUAL.md'] },
};
// Orden de lectura; los archivos que no estén aquí van al final en orden alfabético
const ORDEN = ['README.md', 'apps.md', 'flujos.md', 'base-de-datos.md', 'api.md', 'conectores.md', 'instalacion.md', 'DEPLOY_MANUAL.md'];
const NOMBRE_OK = /^[a-z0-9][a-z0-9-]{0,60}\.md$/;

function archivos(dir, solo) {
  let xs;
  try { xs = fs.readdirSync(dir).filter(f => solo ? solo.includes(f) : (f === 'README.md' || NOMBRE_OK.test(f))); }
  catch { return null; }
  if (solo && !xs.length) return null;
  const pos = f => { const i = ORDEN.indexOf(f); return i < 0 ? 100 : i; };
  return xs.sort((a, b) => pos(a) - pos(b) || a.localeCompare(b)).map(f => {
    let titulo = f.replace(/\.md$/i, '');
    try { const m = fs.readFileSync(path.join(dir, f), 'utf8').match(/^#\s+(.+)$/m); if (m) titulo = m[1].trim(); } catch {}
    return { archivo: f, titulo };
  });
}

// Lista de documentos por sistema
router.get('/', (req, res) => {
  res.set('Cache-Control', 'no-store').json(Object.entries(SISTEMAS).map(([id, s]) => {
    const docs = archivos(s.dir(), s.solo);
    return { id, titulo: s.titulo, sub: s.sub, disponible: !!docs, docs: docs || [] };
  }));
});

// Un documento (Markdown). Solo nombres de la lista, nunca rutas.
router.get('/:sistema/:archivo', (req, res) => {
  const s = SISTEMAS[req.params.sistema];
  if (!s) return res.status(404).json({ error: 'Sistema no encontrado' });
  const docs = archivos(s.dir(), s.solo) || [];
  const d = docs.find(x => x.archivo === req.params.archivo);
  if (!d) return res.status(404).json({ error: 'Documento no encontrado' });
  try {
    res.set('Cache-Control', 'no-store').type('text/markdown; charset=utf-8').send(fs.readFileSync(path.join(s.dir(), d.archivo), 'utf8'));
  } catch { res.status(404).json({ error: 'Documento no encontrado' }); }
});

module.exports = router;
