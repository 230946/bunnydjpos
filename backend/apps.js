/**
 * BUNNYDJPOS / DJPOS
 * © 2026 Juan Manuel Franco Rodríguez. Todos los derechos reservados.
 * Software de uso propietario y registrado. Prohibida su reproducción,
 * distribución o modificación sin autorización expresa del autor.
 */
/**
 * apps.js — Catálogo de las apps de la plataforma djmpos.com (menú 📱 Apps del super admin).
 *
 * Es una lista escrita a mano: al crear, publicar o retirar una app, actualiza esta lista
 * y docs/apps.md. El estado en vivo (en línea / detenida) sale de pm2 cuando la app tiene
 * proceso en este servidor.
 *
 * estado:
 *   produccion  publicada en el servidor, con su propio proceso
 *   modulo      parte de DJPOS (mismo proceso), con su propia página
 *   desarrollo  hecha, pero todavía no publicada
 *   aparte      proyecto independiente que no corre en este servidor
 *   retirada    se quitó del servidor; el código queda guardado
 */
const APPS = [
  // ── Publicadas en el servidor ──────────────────────────────────
  {
    id: 'djpos', nombre: 'DJPOS', icono: '🧾', estado: 'produccion',
    que: 'Punto de venta multi-negocio: restaurantes, bares, minimercados y peluquerías/spa, con domicilios, menú QR, pagos Bold y el super admin de toda la plataforma.',
    url: 'https://djmpos.com', pm2: ['bunnydjpos'], puerto: 3001,
    tecnologia: 'Node.js + Express · HTML/JS sin framework', base: 'MariaDB (bunnydjpos)',
    repo: '230946/bunnydjpos', servidor: '~/bunnydjpos (usuario bunnyburgerdj)',
    actualizar: 'sudo -u bunnyburgerdj -i bash /home/bunnyburgerdj/bunnydjpos/deploy.sh',
    docs: { sistema: 'djpos', archivo: 'README.md' },
  },
  {
    id: 'damacore', nombre: 'DAMACore', icono: '🧩', estado: 'produccion',
    que: 'ERP y CRM con agentes de IA: compras, inventario, ventas, tienda en línea y chat con clientes. Una instalación por empresa, administradas desde 🧩 Empresas DAMACore.',
    url: 'https://maryvelas.djmpos.com', pm2: ['ordena-panel', 'ordena-maryvelas', 'ordena-demo'],
    tecnologia: 'Node.js · SQLite · SDK de Claude', base: 'SQLite, un archivo por empresa',
    repo: '230946/ordena-erp', servidor: '~/ordena-src (código) · una carpeta por empresa',
    actualizar: 'deploy/actualizar-desde-github.sh del repositorio ordena-erp',
    docs: { sistema: 'damacore', archivo: 'README.md' },
    notas: 'ordena-panel es el panel de empresas (solo dentro del servidor y admin.djmpos.com); ordena-maryvelas es la tienda de Mary\'Velas; ordena-demo es la demostración.',
  },
  {
    id: 'plaza', nombre: 'Plaza Local', icono: '🛍️', estado: 'produccion',
    que: 'Centro comercial digital para negocios de Girardot, Flandes, Ricaurte y Melgar: directorio, página de cada negocio, menú con pedido por WhatsApp y panel del dueño.',
    url: 'https://plaza.djmpos.com', pm2: ['plaza-local'], puerto: 3002,
    tecnologia: 'Next.js 15 · React 19 · TypeScript · Prisma', base: 'PostgreSQL',
    repo: '230946/plaza-local', servidor: '~/plaza-local (usuario bunnyburgerdj)',
    actualizar: 'Subir plaza-local.tar.gz por SSH y escribir plaza-actualizar (ver DEPLOY_MANUAL.md)',
    docs: { sistema: 'plaza', archivo: 'README.md' },
    notas: 'Los paquetes de versiones anteriores quedan en ~/plaza-anteriores: se borran desde 🖥️ Servidor → Espacio en disco.',
  },

  // ── Módulos de DJPOS con página propia ─────────────────────────
  {
    id: 'domicilios', nombre: 'Domicilios', icono: '🛵', estado: 'modulo',
    que: 'Pedidos a domicilio de cualquier negocio: página pública de pedidos, panel del negocio, app del domiciliario y enlace de seguimiento por pedido.',
    url: 'https://djmpos.com/domicilios', tecnologia: 'Parte de DJPOS', base: 'MariaDB (tablas domicilios_*)',
    repo: '230946/bunnydjpos', docs: { sistema: 'djpos', archivo: 'flujos.md' },
  },
  {
    id: 'soporte', nombre: 'Soporte técnico', icono: '🎧', estado: 'modulo',
    que: 'Mesa de ayuda con tickets, base de conocimiento y academia para los clientes de la plataforma.',
    url: 'https://djmpos.com/soporte', tecnologia: 'Parte de DJPOS', base: 'MariaDB (tablas sop_*)',
    repo: '230946/bunnydjpos', docs: { sistema: 'djpos', archivo: 'api.md' },
  },
  {
    id: 'vitrina', nombre: 'Vitrina DJPOS', icono: '🪟', estado: 'modulo',
    que: 'Catálogo público de los negocios que usan DJPOS, con vitrina destacada para los planes Plus y Premium.',
    url: 'https://djmpos.com/vitrina', tecnologia: 'Parte de DJPOS', base: 'MariaDB',
    repo: '230946/bunnydjpos', docs: { sistema: 'djpos', archivo: 'api.md' },
  },
  {
    id: 'atril', nombre: 'Atril', icono: '🎼', estado: 'modulo',
    que: 'Lector de PDF y partituras de uso personal, con notas y biblioteca privada por usuario de DJPOS.',
    url: 'https://djmpos.com/atril', tecnologia: 'Parte de DJPOS', base: 'Archivos en backend/atril-data',
    repo: '230946/bunnydjpos', docs: { sistema: 'djpos', archivo: 'api.md' },
  },

  // ── Hechas, sin publicar ───────────────────────────────────────
  {
    id: 'hotel', nombre: 'Hotel', icono: '🏨', estado: 'desarrollo',
    que: 'Módulo de DJPOS para hoteles: habitaciones, recepción, reserva en línea con pago Bold y clientes enviados al CRM de DAMACore.',
    tecnologia: 'Parte de DJPOS', base: 'MariaDB (tablas htl_*)', repo: '230946/bunnydjpos · rama feat/hotel',
    notas: 'Al publicarlo hay que quitar de server.js el borrado de las tablas htl_* al arrancar y agregar "hotel" a los tipos de negocio.',
  },
  {
    id: 'tienda', nombre: 'Tienda en línea', icono: '🛒', estado: 'desarrollo',
    que: 'Tienda en línea de cada negocio de DJPOS: carrito, pago por pasos con Bold y personalización.',
    tecnologia: 'Parte de DJPOS', base: 'MariaDB (tablas tienda_*)', repo: '230946/bunnydjpos · rama feat/tienda-en-linea',
  },

  // ── Proyectos aparte ───────────────────────────────────────────
  {
    id: 'cobro', nombre: 'Cobro por rutas', icono: '💵', estado: 'aparte',
    que: 'Préstamos con cobradores por ruta: cuotas, mora, abonos, ahorro del cliente y control de la tasa de usura. Panel web y vista del cobrador.',
    puerto: 3003, tecnologia: 'Node.js + Express', base: 'MySQL (cobrorutas)',
    servidor: 'Solo en el PC (Escritorio\\cobro-rutas); sin repositorio en GitHub',
    notas: 'Va separado de DJPOS a propósito: su propio código, base y proceso.',
  },
  {
    id: 'motoraton', nombre: 'Moto Ratón', icono: '🏍️', estado: 'retirada',
    que: 'App Android de mototaxi con modo pasajero y conductor, mapas y viajes en tiempo real.',
    tecnologia: 'Kotlin · Jetpack Compose (Android)', base: '—',
    servidor: 'App en el PC (AndroidStudioProjects\\MotoRaton)',
    notas: 'Su API se quitó de DJPOS en la auditoría 2026-12 (tablas mr_*). Para volver a usarla hay que publicar de nuevo un backend.',
  },
  {
    id: 'solarvida', nombre: 'SolarVida', icono: '☀️', estado: 'aparte',
    que: 'Página web de paneles solares con simulador de ahorro e inversión y contacto por WhatsApp.',
    tecnologia: 'HTML, CSS y JavaScript estáticos', base: '—', repo: '230946/paneles-solares',
  },
];

// Lista con el estado de pm2 de cada app que tiene proceso aquí
function listar(pm2) {
  const porNombre = new Map((pm2 || []).map(p => [p.nombre, p]));
  return APPS.map(a => ({
    ...a,
    procesos: (a.pm2 || []).map(n => {
      const p = porNombre.get(n);
      return p ? { nombre: n, estado: p.estado, memoria: p.memoria, desde: p.desde, reinicios: p.reinicios }
        : { nombre: n, estado: pm2 ? 'no está en pm2' : 'desconocido' };
    }),
  }));
}

module.exports = { APPS, listar };
