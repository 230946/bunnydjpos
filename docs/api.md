# API de DJPOS

> Inventario generado leyendo `backend/server.js` y `backend/routes/*.js` (421 endpoints).
> **Acceso** combina el middleware de la ruta con los `router.use(...)` que la preceden en su archivo.
> «público» = no hay middleware: la ruta valida por su cuenta (token de un enlace, clave del negocio) o es abierta a propósito
> (menú, reservas, webhook de Bold). «sesión» = cualquier usuario con sesión iniciada del negocio.
> ⚠️ = ninguna pantalla de este repositorio la llama (ver [auditoria-2026-12.md](auditoria-2026-12.md)).

## Convenciones

- Base: `https://djmpos.com` (producción). Todas las respuestas son JSON.
- Sesión: `Authorization: Bearer <token JWT>`; el navegador guarda el token en `sessionStorage.bdj_token`.
- Multi-negocio: el `negocio_id` sale del token, nunca del cuerpo de la petición.
- Tiempo real: WebSocket en `wss://djmpos.com?negocio_id=<id>` (eventos como `caja_actualizada`, comandas, pedidos).

| Módulo | Prefijo | Endpoints |
|---|---|---|
| [Páginas y utilidades generales](#páginas-y-utilidades-generales) | `/` | 33 |
| [Administración del negocio](#administración-del-negocio) | `/api/admin` | 57 |
| [Atril (partituras)](#atril-partituras) | `/atril/api` | 7 |
| [Autenticación](#autenticación) | `/api/auth` | 8 |
| [Pagos Bold](#pagos-bold) | `/api/bold` | 7 |
| [Clientes](#clientes) | `/api/admin` | 6 |
| [Consola DAMACore (super admin)](#consola-damacore-super-admin) | `/api/superadmin/damacore` | 1 |
| [Documentación técnica (super admin)](#documentación-técnica-super-admin) | `/api/superadmin/docs` | 2 |
| [Domicilios](#domicilios) | `/api/domicilios` | 27 |
| [Inventario](#inventario) | `/api/inventario` | 11 |
| [Peluquería y spa](#peluquería-y-spa) | `/api/peluqueria` | 96 |
| [Punto de venta (restaurante, bar, minimercado)](#punto-de-venta-restaurante-bar-minimercado) | `/api/pos` | 48 |
| [Público (sin sesión)](#público-sin-sesión) | `/api/publico` | 6 |
| [Soporte técnico](#soporte-técnico) | `/api/soporte` | 46 |
| [Super admin (plataforma)](#super-admin-plataforma) | `/api/superadmin` | 35 |
| [Fichaje de turno](#fichaje-de-turno) | `/api/turno` | 3 |
| [Usuarios, personal y nómina](#usuarios-personal-y-nómina) | `/api/admin` | 27 |
| [Vitrina pública](#vitrina-pública) | `/api/vitrina` | 1 |

## Páginas y utilidades generales

Archivo: `backend/server.js`

| Método | Ruta | Acceso | Línea |
|---|---|---|---|
| POST | `/api/webhooks/bold/:negocioId` | público | 48 |
| GET | `/favicon.ico` | público | 53 |
| GET | `/` | público | 70 |
| GET | `/login` | público | 71 |
| GET | `/restablecer` | público | 72 |
| GET | `/pos` | público | 74 |
| GET | `/minimercado` | público | 75 |
| GET | `/peluqueria` | público | 76 |
| GET | `/cocina` | público | 77 |
| GET | `/menu` | público | 78 |
| GET | `/cuenta` | público | 79 |
| GET | `/atril` | público | 81 |
| GET | `/domicilios` | público | 83 |
| GET | `/domiciliario` | público | 84 |
| GET | `/rider` | público | 85 |
| GET | `/admin` | público | 87 |
| GET | `/minimercado-admin` | público | 88 |
| GET | `/peluqueria-admin` | público | 89 |
| GET | `/soporte` | público | 90 |
| GET | `/soporte-admin` | público | 91 |
| GET | `/damacore-panel` | público | 93 |
| GET | `/damacore-panel/` | público | 94 |
| GET | `/superadmin` | público | 95 |
| GET | `/portal` | público | 97 |
| GET | `/portal-empleado` | público | 98 |
| GET | `/turno` | público | 99 |
| GET | `/reservas` | público | 100 |
| GET | `/vitrina` | público | 104 |
| GET | `/api/health` | público | 170 |
| GET | `/api/negocio-pub/:id` | público | 195 |
| GET | `/api/manifest/:app` | público | 290 |
| POST | `/api/negocios/:id/logo` | sesión | 329 |
| POST | `/api/peluqueria/empleados/:id/foto` | sesión | 342 |

## Administración del negocio

Archivo: `backend/routes/admin.js` · prefijo `/api/admin`

| Método | Ruta | Acceso | Línea |
|---|---|---|---|
| GET | `/api/admin/gastos/categorias` | sesión | 174 |
| POST | `/api/admin/gastos/categorias` | permiso gastos | 184 |
| DELETE | `/api/admin/gastos/categorias/:id` | permiso gastos | 196 |
| GET | `/api/admin/gastos` | permiso gastos | 205 |
| POST | `/api/admin/gastos` | permiso gastos | 227 |
| GET | `/api/admin/gastos/cuentas-proveedor` | permiso gastos | 257 |
| PUT | `/api/admin/gastos/abonar-proveedor` | permiso gastos | 276 |
| PUT | `/api/admin/gastos/:id` | permiso gastos | 320 |
| PUT | `/api/admin/gastos/:id/pagar` | permiso gastos | 337 |
| DELETE | `/api/admin/gastos/:id` | permiso gastos | 374 |
| GET | `/api/admin/gastos/resumen` | permiso gastos | 383 |
| GET | `/api/admin/caja` | sesión | 405 |
| GET | `/api/admin/caja/pendiente` | sesión | 447 |
| GET | `/api/admin/caja/resumen` | permiso pos_cobro | 463 |
| GET | `/api/admin/caja/historial` | permiso pos_cobro | 478 |
| POST | `/api/admin/caja/abrir` | sesión | 503 |
| POST | `/api/admin/caja/reabrir` | sesión | 553 |
| POST | `/api/admin/caja/cerrar` | sesión | 576 |
| GET | `/api/admin/config/factura` | sesión | 624 |
| POST | `/api/admin/config/qr-pago/:tipo` | permiso personal | 650 |
| DELETE | `/api/admin/config/qr-pago/:tipo` | permiso personal | 657 |
| PUT | `/api/admin/config/factura` | permiso personal | 666 |
| GET | `/api/admin/config/impresora` | sesión | 685 |
| PUT | `/api/admin/config/impresora` | permiso personal | 694 |
| GET | `/api/admin/config/domicilios` | sesión | 708 |
| PUT | `/api/admin/config/domicilios` | permiso personal | 717 |
| GET | `/api/admin/proveedores` | sesión | 729 |
| POST | `/api/admin/proveedores` | permiso proveedores | 739 |
| PUT | `/api/admin/proveedores/:id` | permiso proveedores | 754 |
| POST | `/api/admin/proveedores/:id/catalogo` | permiso proveedores | 767 |
| DELETE | `/api/admin/proveedores/:id/catalogo` | permiso proveedores | 777 |
| GET | `/api/admin/pedidos-proveedor` | sesión | 789 |
| GET | `/api/admin/pedidos-proveedor/top-articulos` | sesión | 804 |
| POST | `/api/admin/pedidos-proveedor` | permiso proveedores | 830 |
| PUT | `/api/admin/pedidos-proveedor/:id` | permiso proveedores | 844 |
| PUT | `/api/admin/pedidos-proveedor/:id/estado` | permiso proveedores | 857 |
| PUT | `/api/admin/pedidos-proveedor/:id/registrar-gasto` | permiso proveedores | 913 |
| GET | `/api/admin/reportes/participacion` | permiso reportes | 940 |
| GET | `/api/admin/reportes/resumen` | permiso reportes | 996 |
| GET | `/api/admin/reportes/ventas-por-hora` | permiso reportes | 1062 |
| GET | `/api/admin/reportes/categoria-vendida` | permiso reportes o pos_cobro | 1093 |
| GET | `/api/admin/reportes/ventas-por-dia` | permiso reportes | 1124 |
| GET | `/api/admin/ventas/recientes` | sesión | 1160 |
| GET | `/api/admin/ventas` | permiso reportes | 1190 |
| GET | `/api/admin/empleados` | sesión | 1227 |
| POST | `/api/admin/empleados` | permiso personal | 1238 |
| PUT | `/api/admin/empleados/:id` | permiso personal | 1258 |
| POST | `/api/admin/empleados/:id/foto` | permiso personal | 1281 |
| DELETE | `/api/admin/empleados/:id` | permiso personal | 1290 |
| POST | `/api/admin/menu/sync-inventario` | permiso inventario | 1301 |
| POST | `/api/admin/menu/auto-link-inventario` | permiso inventario | 1332 |
| GET | `/api/admin/facturas` | sesión | 1366 |
| PATCH | `/api/admin/facturas/:id/anular` | permiso reportes | 1404 |
| GET | `/api/admin/facturas/:id` | sesión | 1470 |
| GET | `/api/admin/comprobantes` | permiso personal | 1492 |
| PUT | `/api/admin/comprobantes/:id/confirmar` | permiso personal | 1515 |
| POST | `/api/admin/facturas/:id/email` | sesión | 1531 |

## Atril (partituras)

Archivo: `backend/routes/atril.js` · prefijo `/atril/api`

| Método | Ruta | Acceso | Línea |
|---|---|---|---|
| GET | `/atril/api/docs` | sesión | 37 |
| GET | `/atril/api/docs/:id/meta` | sesión | 55 |
| PUT | `/atril/api/docs/:id/meta` | sesión | 61 |
| PUT | `/atril/api/docs/:id/file` | sesión | 84 |
| GET | `/atril/api/docs/:id/file` | sesión | 124 |
| POST | `/atril/api/docs/:id/conclusion` | sesión | 136 |
| DELETE | `/atril/api/docs/:id` | sesión | 185 |

## Autenticación

Archivo: `backend/routes/auth.js` · prefijo `/api/auth`

| Método | Ruta | Acceso | Línea |
|---|---|---|---|
| POST | `/api/auth/login` | público | 75 |
| POST | `/api/auth/2fa` | público | 152 |
| POST | `/api/auth/forgot-password` | público | 245 |
| POST | `/api/auth/reset-password/validar` | público | 274 |
| POST | `/api/auth/reset-password` | público | 284 |
| POST | `/api/auth/logout` | sesión | 320 |
| GET | `/api/auth/me` | sesión | 325 |
| POST | `/api/auth/cambiar-password` | sesión | 343 |

## Pagos Bold

Archivo: `backend/routes/bold.js` · prefijo `/api/bold`

| Método | Ruta | Acceso | Línea |
|---|---|---|---|
| GET | `/api/bold/estado` | sesión | 175 |
| GET | `/api/bold/config` | permiso personal | 183 |
| PUT | `/api/bold/config` | permiso personal | 198 |
| POST | `/api/bold/pagos` | sesión | 217 |
| GET | `/api/bold/pagos/sin-usar` | sesión | 263 |
| GET | `/api/bold/pagos/:id` | sesión | 274 |
| POST | `/api/bold/pagos/:id/cancelar` | sesión | 288 |

## Clientes

Archivo: `backend/routes/clientes.js` · prefijo `/api/admin`

| Método | Ruta | Acceso | Línea |
|---|---|---|---|
| GET | `/api/admin/clientes/buscar` | sesión | 56 |
| GET | `/api/admin/clientes/:id` | sesión | 72 |
| GET | `/api/admin/clientes` | permiso clientes | 85 |
| POST | `/api/admin/clientes` | sesión | 96 |
| PUT | `/api/admin/clientes/:id` | sesión | 112 |
| DELETE | `/api/admin/clientes/:id` | sesión | 129 |

## Consola DAMACore (super admin)

Archivo: `backend/routes/damacore.js` · prefijo `/api/superadmin/damacore`

| Método | Ruta | Acceso | Línea |
|---|---|---|---|
| ALL | `/api/superadmin/damacore/^\/(.+)$/` | super admin (heredado de superadmin.js) | 34 |

## Documentación técnica (super admin)

Archivo: `backend/routes/documentacion.js` · prefijo `/api/superadmin/docs`

| Método | Ruta | Acceso | Línea |
|---|---|---|---|
| GET | `/api/superadmin/docs/` | super admin (heredado de superadmin.js) | 49 |
| GET | `/api/superadmin/docs/:sistema/:archivo` | super admin (heredado de superadmin.js) | 57 |

## Domicilios

Archivo: `backend/routes/domicilios.js` · prefijo `/api/domicilios`

| Método | Ruta | Acceso | Línea |
|---|---|---|---|
| GET | `/api/domicilios/menu/:negocioId` | público | 239 |
| POST | `/api/domicilios/pedido` | público | 349 |
| POST | `/api/domicilios/chat` | público | 514 |
| GET | `/api/domicilios/pedido/:id` | público | 621 |
| POST | `/api/domicilios/empleado-login` | público | 650 |
| GET | `/api/domicilios/rider/disponibles` | empleado (portal) | 702 |
| POST | `/api/domicilios/rider/disponibles/:id/tomar` | empleado (portal) | 718 |
| GET | `/api/domicilios/rider/mis-entregas` | empleado (portal) | 736 |
| PUT | `/api/domicilios/rider/mis-entregas/:id/estado` | empleado (portal) | 751 |
| PUT | `/api/domicilios/rider/mis-entregas/:id/llegue` | empleado (portal) | 776 |
| POST | `/api/domicilios/rider/ubicacion` | empleado (portal) | 793 |
| GET | `/api/domicilios/rider/ubicaciones` | sesión | 806 |
| GET | `/api/domicilios/rider/historial` | empleado (portal) | 824 |
| GET | `/api/domicilios/mis-pedidos` | público | 857 |
| GET | `/api/domicilios/rider/:token` | público | 876 |
| PUT | `/api/domicilios/rider/:token/pedido/:pedidoId` | público | 900 |
| GET | `/api/domicilios/pedidos` | sesión | 928 |
| GET | `/api/domicilios/reportes/resumen` | sesión | 965 |
| GET | `/api/domicilios/pedidos/:id/prefactura` | sesión | 1028 |
| PUT | `/api/domicilios/pedidos/:id` | sesión | 1050 |
| POST | `/api/domicilios/pedidos/:id/reenviar-aviso` | sesión | 1080 |
| GET | `/api/domicilios/pendientes-count` | sesión | 1102 |
| GET | `/api/domicilios/riders` | sesión | 1115 |
| POST | `/api/domicilios/riders` | sesión | 1126 |
| PUT | `/api/domicilios/riders/:id` | sesión | 1141 |
| DELETE | `/api/domicilios/riders/:id` | sesión | 1154 |
| POST | `/api/domicilios/pedido/:id/calificar` | público | 1165 |

## Inventario

Archivo: `backend/routes/inventario.js` · prefijo `/api/inventario`

| Método | Ruta | Acceso | Línea |
|---|---|---|---|
| GET | `/api/inventario/` | sesión | 87 |
| GET | `/api/inventario/categorias` | sesión | 108 |
| GET | `/api/inventario/next-codigo` | sesión | 118 |
| GET | `/api/inventario/:id` | sesión | 134 |
| POST | `/api/inventario/` | permiso inventario | 148 |
| PUT | `/api/inventario/:id` | permiso inventario | 180 |
| DELETE | `/api/inventario/:id` | permiso inventario_borrar | 223 |
| POST | `/api/inventario/:id/movimiento` | permiso inventario | 236 |
| GET | `/api/inventario/alertas/bajo-stock` | sesión | 268 |
| GET | `/api/inventario/exportar/excel` | sesión | 282 |
| POST | `/api/inventario/importar/excel` | permiso inventario | 312 |

## Peluquería y spa

Archivo: `backend/routes/peluqueria.js` · prefijo `/api/peluqueria`

| Método | Ruta | Acceso | Línea |
|---|---|---|---|
| GET | `/api/peluqueria/portal-empleado/:id` | público | 26 |
| GET | `/api/peluqueria/portal-negocio/:negocio_id` | público | 127 |
| POST | `/api/peluqueria/portal-negocio/:negocioId/tomar-cita` | público | 246 |
| POST | `/api/peluqueria/portal-empleado/:empId/tomar-cita` | público | 262 |
| POST | `/api/peluqueria/portal-negocio/:negocioId/completar-servicio` | público | 300 |
| POST | `/api/peluqueria/portal-empleado/:empId/completar-servicio` | público | 315 |
| POST | `/api/peluqueria/portal-negocio/:negocioId/cita-estado` | público | 343 |
| POST | `/api/peluqueria/portal-empleado/:empId/cita-estado` | público | 367 |
| POST | `/api/peluqueria/portal-negocio/:negocioId/pausa` | público | 406 |
| POST | `/api/peluqueria/portal-empleado/:empId/pausa` | público | 417 |
| POST | `/api/peluqueria/portal-negocio/:negocioId/turno` | público | 497 |
| POST | `/api/peluqueria/portal-empleado/:empId/turno` | público | 513 |
| GET | `/api/peluqueria/portal-negocio/:negocioId/citas-historial` | público | 577 |
| GET | `/api/peluqueria/portal-empleado/:empId/citas-historial` | público | 591 |
| GET | `/api/peluqueria/booking/:negocioId/info` | público | 681 |
| GET | `/api/peluqueria/booking/:negocioId/servicios` | público | 692 |
| GET | `/api/peluqueria/booking/:negocioId/empleados` | público | 703 |
| GET | `/api/peluqueria/booking/:negocioId/disponibilidad` | público | 714 |
| POST | `/api/peluqueria/booking/:negocioId/reservar` | público | 770 |
| GET | `/api/peluqueria/booking/:negocioId/paquetes` | público | 812 |
| POST | `/api/peluqueria/ventas/:id/evidencia` | sesión | 850 |
| GET | `/api/peluqueria/comprobantes` | permiso personal | 861 |
| PUT | `/api/peluqueria/comprobantes/:id/confirmar` | permiso personal | 891 |
| GET | `/api/peluqueria/categorias-servicio` | sesión | 1314 |
| POST | `/api/peluqueria/categorias-servicio` | sesión | 1323 |
| PUT | `/api/peluqueria/categorias-servicio/:id` | sesión | 1336 |
| DELETE | `/api/peluqueria/categorias-servicio/:id` | sesión | 1347 |
| GET | `/api/peluqueria/servicios` | sesión | 1361 |
| POST | `/api/peluqueria/servicios` | sesión | 1383 |
| PUT | `/api/peluqueria/servicios/:id` | sesión | 1397 |
| PATCH | `/api/peluqueria/servicios/:id/toggle` | sesión | 1409 |
| GET | `/api/peluqueria/empleados` | sesión | 1423 |
| POST | `/api/peluqueria/empleados` | sesión | 1434 |
| PUT | `/api/peluqueria/empleados/:id` | sesión | 1449 |
| PATCH | `/api/peluqueria/empleados/:id/comision` | sesión | 1464 |
| PATCH | `/api/peluqueria/empleados/:id/toggle` | sesión | 1475 |
| GET | `/api/peluqueria/horarios-empleado/:empleadoId` | sesión | 1489 |
| POST | `/api/peluqueria/horarios-empleado` | sesión | 1501 |
| GET | `/api/peluqueria/clientes` | sesión | 1531 |
| GET | `/api/peluqueria/clientes/:id` | sesión | 1560 |
| POST | `/api/peluqueria/clientes` | sesión | 1570 |
| PUT | `/api/peluqueria/clientes/:id` | sesión | 1584 |
| GET | `/api/peluqueria/clientes/:id/historial` | sesión | 1597 |
| GET | `/api/peluqueria/citas` | sesión | 1615 |
| GET | `/api/peluqueria/citas/:id` | sesión | 1658 |
| POST | `/api/peluqueria/citas` | sesión | 1672 |
| PUT | `/api/peluqueria/citas/:id` | sesión | 1711 |
| PATCH | `/api/peluqueria/citas/:id/empleado` | sesión | 1746 |
| PATCH | `/api/peluqueria/citas/:id/cliente` | sesión | 1777 |
| PATCH | `/api/peluqueria/citas/:id/estado` | sesión | 1807 |
| PATCH | `/api/peluqueria/citas/:id/completar` | sesión | 1827 |
| POST | `/api/peluqueria/ventas` | sesión | 2007 |
| GET | `/api/peluqueria/ventas` | sesión | 2110 |
| GET | `/api/peluqueria/ventas/:id` | sesión | 2131 |
| GET | `/api/peluqueria/cajas/actual` | sesión | 2147 |
| POST | `/api/peluqueria/cajas/abrir` | sesión | 2157 |
| POST | `/api/peluqueria/cajas/cerrar` | sesión | 2175 |
| GET | `/api/peluqueria/nomina` | sesión | 2331 |
| POST | `/api/peluqueria/nomina/pagar` | sesión | 2340 |
| GET | `/api/peluqueria/comisiones` | sesión | 2373 |
| PATCH | `/api/peluqueria/comisiones/:id/pagar` | sesión | 2395 |
| PATCH | `/api/peluqueria/comisiones/empleado/:empleadoId/pagar-todas` | sesión | 2406 |
| POST | `/api/peluqueria/comisiones/recalcular` | sesión | 2418 |
| GET | `/api/peluqueria/proveedores` | sesión | 2483 |
| POST | `/api/peluqueria/proveedores` | sesión | 2492 |
| PUT | `/api/peluqueria/proveedores/:id` | sesión | 2505 |
| GET | `/api/peluqueria/pedidos-proveedor` | sesión | 2520 |
| POST | `/api/peluqueria/pedidos-proveedor` | sesión | 2533 |
| PUT | `/api/peluqueria/pedidos-proveedor/:id/estado` | sesión | 2547 |
| GET | `/api/peluqueria/categorias-producto` | sesión | 2584 |
| POST | `/api/peluqueria/categorias-producto` | sesión | 2593 |
| PUT | `/api/peluqueria/categorias-producto/:id` | sesión | 2606 |
| DELETE | `/api/peluqueria/categorias-producto/:id` | sesión | 2617 |
| GET | `/api/peluqueria/productos` | sesión | 2652 |
| GET | `/api/peluqueria/productos/next-sku` | sesión | 2671 |
| PATCH | `/api/peluqueria/productos/:id/toggle-venta` | sesión | 2687 |
| POST | `/api/peluqueria/productos` | sesión | 2697 |
| PUT | `/api/peluqueria/productos/:id` | sesión | 2720 |
| POST | `/api/peluqueria/productos/:id/foto` | sesión | 2734 |
| PATCH | `/api/peluqueria/productos/:id/toggle` | sesión | 2746 |
| POST | `/api/peluqueria/productos/:id/movimiento` | sesión | 2756 |
| GET | `/api/peluqueria/paquetes` | sesión | 2780 |
| POST | `/api/peluqueria/paquetes` | sesión | 2802 |
| PUT | `/api/peluqueria/paquetes/:id` | sesión | 2822 |
| PATCH | `/api/peluqueria/paquetes/:id/toggle` | sesión | 2840 |
| GET | `/api/peluqueria/clientes/:id/paquetes` | sesión | 2851 |
| POST | `/api/peluqueria/clientes/:id/paquetes` | sesión | 2885 |
| GET | `/api/peluqueria/dashboard` | permiso ADMIN_ACCESS_PERMS | 2923 |
| GET | `/api/peluqueria/reportes/resumen` | sesión | 2992 |
| GET | `/api/peluqueria/reportes/top-servicios` | sesión | 3065 |
| GET | `/api/peluqueria/reportes/ventas-por-hora` | sesión | 3083 |
| GET | `/api/peluqueria/reportes/servicios-por-empleado` | sesión | 3097 |
| GET | `/api/peluqueria/caja` | permiso pos_cobro | 3125 |
| GET | `/api/peluqueria/facturas` | sesión | 3193 |
| GET | `/api/peluqueria/facturas/:id` | sesión | 3225 |
| PATCH | `/api/peluqueria/facturas/:id/anular` | sesión | 3251 |

## Punto de venta (restaurante, bar, minimercado)

Archivo: `backend/routes/pos.js` · prefijo `/api/pos`

| Método | Ruta | Acceso | Línea |
|---|---|---|---|
| GET | `/api/pos/mesas` | sesión | 217 |
| POST | `/api/pos/mesas` | permiso pos_mesas | 232 |
| PUT | `/api/pos/mesas/:id` | permiso pos_mesas | 248 |
| DELETE | `/api/pos/mesas/:id` | permiso pos_mesas | 260 |
| GET | `/api/pos/mesas/:id/qr` | permiso pos_mesas | 269 |
| GET | `/api/pos/mesas/:id/qr-cuenta` | permiso pos_mesas | 284 |
| PUT | `/api/pos/mesas/:id/pedido` | sesión | 298 |
| POST | `/api/pos/mesas/:id/liberar` | sesión | 316 |
| GET | `/api/pos/menu/categorias` | sesión | 339 |
| POST | `/api/pos/menu/categorias` | permiso pos_menu o personal | 351 |
| PUT | `/api/pos/menu/categorias/:id` | permiso pos_menu o personal | 364 |
| DELETE | `/api/pos/menu/categorias/:id` | permiso pos_menu o personal | 378 |
| GET | `/api/pos/menu/items` | sesión | 390 |
| GET | `/api/pos/menu/items/alertas` | sesión | 420 |
| GET | `/api/pos/menu/items/:id` | permiso pos_menu o personal | 437 |
| POST | `/api/pos/menu/items` | permiso pos_menu o personal | 451 |
| PUT | `/api/pos/menu/items/:id` | permiso pos_menu o personal | 473 |
| PUT | `/api/pos/menu/items/:id/favorito` | sesión | 499 |
| POST | `/api/pos/menu/items/:id/foto` | permiso pos_menu o personal | 516 |
| DELETE | `/api/pos/menu/items/:id/foto` | permiso pos_menu o personal | 527 |
| DELETE | `/api/pos/menu/items/:id` | permiso pos_menu o personal | 536 |
| GET | `/api/pos/menu/items/:id/receta` | permiso pos_menu o personal | 549 |
| POST | `/api/pos/menu/items/:id/receta` | permiso pos_menu o personal | 563 |
| PUT | `/api/pos/menu/items/:id/receta/:rid` | permiso pos_menu o personal | 588 |
| DELETE | `/api/pos/menu/items/:id/receta/:rid` | permiso pos_menu o personal | 600 |
| GET | `/api/pos/comandas` | sesión | 614 |
| POST | `/api/pos/comandas` | sesión | 630 |
| PUT | `/api/pos/comandas/reducir` | sesión | 685 |
| PUT | `/api/pos/comandas/:id/estado` | sesión | 722 |
| PUT | `/api/pos/comandas/:id/descuento` | sesión | 739 |
| PUT | `/api/pos/comandas/:id/pago-parcial` | sesión | 761 |
| DELETE | `/api/pos/comandas/:id` | sesión | 862 |
| PUT | `/api/pos/comandas/limpiar/todo` | sesión | 882 |
| GET | `/api/pos/pedidos-cliente/pendientes` | sesión | 907 |
| PUT | `/api/pos/pedidos-cliente/:id/aprobar` | sesión | 921 |
| PUT | `/api/pos/pedidos-cliente/:id/rechazar` | sesión | 989 |
| POST | `/api/pos/ventas` | sesión | 1010 |
| POST | `/api/pos/ventas/:id/evidencia` | sesión | 1188 |
| POST | `/api/pos/fiados` | sesión | 1205 |
| PUT | `/api/pos/fiados/:id/agregar-item` | sesión | 1289 |
| GET | `/api/pos/fiados` | sesión | 1325 |
| PUT | `/api/pos/fiados/:id/pagar` | sesión | 1337 |
| DELETE | `/api/pos/fiados/:id` | sesión | 1441 |
| GET | `/api/pos/clientes` | sesión | 1476 |
| POST | `/api/pos/clientes` | sesión | 1488 |
| PUT | `/api/pos/clientes/:id/notas` | sesión | 1510 |
| GET | `/api/pos/ventas` | sesión | 1519 |
| GET | `/api/pos/ventas/top-platos` | sesión | 1537 |

## Público (sin sesión)

Archivo: `backend/routes/publico.js` · prefijo `/api/publico`

| Método | Ruta | Acceso | Línea |
|---|---|---|---|
| GET | `/api/publico/tipos-apagados` | público | 18 |
| GET | `/api/publico/menu/:negocio_id` | público | 22 |
| GET | `/api/publico/mesa/:mesa_id` | público | 52 |
| GET | `/api/publico/cuenta/:mesa_id` | público | 82 |
| POST | `/api/publico/pedidos` | público | 127 |
| GET | `/api/publico/pedidos/:id` | público | 205 |

## Soporte técnico

Archivo: `backend/routes/soporte.js` · prefijo `/api/soporte`

| Método | Ruta | Acceso | Línea |
|---|---|---|---|
| GET | `/api/soporte/pub/:negocioId/info` | público | 269 |
| GET | `/api/soporte/pub/:negocioId/kb` | público | 281 |
| GET | `/api/soporte/pub/:negocioId/kb/buscar` | público | 299 |
| GET | `/api/soporte/pub/:negocioId/kb/articulo/:slug` | público | 314 |
| POST | `/api/soporte/pub/:negocioId/kb/articulo/:id/util` | público | 328 |
| GET | `/api/soporte/pub/:negocioId/academia` | público | 340 |
| GET | `/api/soporte/pub/:negocioId/academia/curso/:id` | público | 354 |
| GET | `/api/soporte/pub/:negocioId/academia/progreso` | público | 370 |
| POST | `/api/soporte/pub/:negocioId/academia/progreso` | público | 383 |
| POST | `/api/soporte/pub/:negocioId/tickets` | público | 408 |
| GET | `/api/soporte/pub/ticket` | público | 478 |
| POST | `/api/soporte/pub/ticket/comentario` | público | 491 |
| POST | `/api/soporte/pub/ticket/csat` | público | 515 |
| GET | `/api/soporte/resumen` | permiso soporte o personal | 540 |
| GET | `/api/soporte/agentes` | permiso soporte o personal | 557 |
| GET | `/api/soporte/dashboard` | permiso soporte o personal | 566 |
| GET | `/api/soporte/tickets` | permiso soporte o personal | 617 |
| GET | `/api/soporte/tickets/:id` | permiso soporte o personal | 648 |
| POST | `/api/soporte/tickets/:id/comentario` | permiso soporte o personal | 664 |
| PATCH | `/api/soporte/tickets/:id` | permiso soporte o personal | 690 |
| GET | `/api/soporte/respuestas` | permiso soporte o personal | 736 |
| POST | `/api/soporte/respuestas` | permiso soporte o personal | 743 |
| PUT | `/api/soporte/respuestas/:id` | permiso soporte o personal | 753 |
| DELETE | `/api/soporte/respuestas/:id` | permiso soporte o personal | 764 |
| GET | `/api/soporte/config` | permiso soporte o personal | 772 |
| PUT | `/api/soporte/config` | permiso soporte o personal | 778 |
| GET | `/api/soporte/kb/categorias` | permiso soporte o personal | 802 |
| POST | `/api/soporte/kb/categorias` | permiso soporte o personal | 810 |
| PUT | `/api/soporte/kb/categorias/:id` | permiso soporte o personal | 823 |
| DELETE | `/api/soporte/kb/categorias/:id` | permiso soporte o personal | 834 |
| GET | `/api/soporte/kb/articulos` | permiso soporte o personal | 842 |
| GET | `/api/soporte/kb/articulos/:id` | permiso soporte o personal | 852 |
| POST | `/api/soporte/kb/articulos` | permiso soporte o personal | 870 |
| PUT | `/api/soporte/kb/articulos/:id` | permiso soporte o personal | 883 |
| DELETE | `/api/soporte/kb/articulos/:id` | permiso soporte o personal | 896 |
| GET | `/api/soporte/academia/cursos` | permiso soporte o personal | 904 |
| POST | `/api/soporte/academia/cursos` | permiso soporte o personal | 913 |
| PUT | `/api/soporte/academia/cursos/:id` | permiso soporte o personal | 928 |
| DELETE | `/api/soporte/academia/cursos/:id` | permiso soporte o personal | 942 |
| GET | `/api/soporte/academia/cursos/:id/lecciones` | permiso soporte o personal | 951 |
| POST | `/api/soporte/academia/cursos/:id/lecciones` | permiso soporte o personal | 961 |
| PUT | `/api/soporte/academia/lecciones/:id` | permiso soporte o personal | 976 |
| DELETE | `/api/soporte/academia/lecciones/:id` | permiso soporte o personal | 988 |
| GET | `/api/soporte/academia/mios` | permiso soporte o personal | 997 |
| GET | `/api/soporte/academia/mios/:cursoId` | permiso soporte o personal | 1012 |
| POST | `/api/soporte/academia/mios/progreso` | permiso soporte o personal | 1025 |

## Super admin (plataforma)

Archivo: `backend/routes/superadmin.js` · prefijo `/api/superadmin`

| Método | Ruta | Acceso | Línea |
|---|---|---|---|
| GET | `/api/superadmin/negocios` | super admin | 137 |
| GET | `/api/superadmin/servidor` | super admin | 150 |
| POST | `/api/superadmin/servidor/tablas/:tabla/borrar` | super admin | 156 |
| GET | `/api/superadmin/apps` | super admin | 170 |
| GET | `/api/superadmin/servidor/disco` | super admin | 179 |
| POST | `/api/superadmin/servidor/disco/imagenes/mover` | super admin | 184 |
| POST | `/api/superadmin/servidor/disco/lotes/:lote/devolver` | super admin | 192 |
| POST | `/api/superadmin/servidor/disco/lotes/:lote/borrar` | super admin | 199 |
| POST | `/api/superadmin/servidor/disco/logs/vaciar` | super admin | 208 |
| POST | `/api/superadmin/servidor/disco/paquetes/borrar` | super admin | 216 |
| POST | `/api/superadmin/servidor/pm2/:nombre/:accion` | super admin | 224 |
| POST | `/api/superadmin/servidor/disco/npm/limpiar` | super admin | 233 |
| GET | `/api/superadmin/tipos` | super admin | 241 |
| PUT | `/api/superadmin/tipos/:tipo` | super admin | 254 |
| POST | `/api/superadmin/negocios` | super admin | 266 |
| PUT | `/api/superadmin/negocios/:id` | super admin | 298 |
| POST | `/api/superadmin/negocios/:id/logo` | super admin | 317 |
| GET | `/api/superadmin/negocios/:id/ordena` | super admin | 349 |
| PUT | `/api/superadmin/negocios/:id/ordena` | super admin | 355 |
| DELETE | `/api/superadmin/negocios/:id/ordena` | super admin | 372 |
| GET | `/api/superadmin/negocios/:id/uso` | super admin | 377 |
| DELETE | `/api/superadmin/negocios/:id` | super admin | 392 |
| POST | `/api/superadmin/negocios/:id/crear-admin` | super admin | 441 |
| PUT | `/api/superadmin/usuarios/:id/password` | super admin, usuario maestro | 472 |
| PUT | `/api/superadmin/usuarios/:id/2fa` | super admin, usuario maestro | 497 |
| GET | `/api/superadmin/usuarios` | super admin | 510 |
| GET | `/api/superadmin/reportes` | super admin | 528 |
| GET | `/api/superadmin/series-mensuales` | super admin | 585 |
| GET | `/api/superadmin/planes` | super admin | 640 |
| PUT | `/api/superadmin/planes/:negocio_id` | super admin | 655 |
| GET | `/api/superadmin/actividad` | super admin | 676 |
| GET | `/api/superadmin/contratos` | super admin | 692 |
| POST | `/api/superadmin/contratos` | super admin | 706 |
| PUT | `/api/superadmin/contratos/:id` | super admin | 727 |
| DELETE | `/api/superadmin/contratos/:id` | super admin | 743 |

## Fichaje de turno

Archivo: `backend/routes/turno.js` · prefijo `/api/turno`

| Método | Ruta | Acceso | Línea |
|---|---|---|---|
| GET | `/api/turno/:negocioId` | público | 52 |
| GET | `/api/turno/:negocioId/historial-pago` | público | 71 |
| POST | `/api/turno/:negocioId` | público | 92 |

## Usuarios, personal y nómina

Archivo: `backend/routes/usuarios.js` · prefijo `/api/admin`

| Método | Ruta | Acceso | Línea |
|---|---|---|---|
| GET | `/api/admin/roles` | sesión | 160 |
| POST | `/api/admin/roles` | permiso personal | 172 |
| PUT | `/api/admin/roles/:id` | permiso personal | 185 |
| DELETE | `/api/admin/roles/:id` | permiso personal | 201 |
| POST | `/api/admin/roles/:id/usuarios` | permiso personal | 216 |
| GET | `/api/admin/usuarios` | sesión | 286 |
| GET | `/api/admin/usuarios/:id` | sesión | 302 |
| POST | `/api/admin/usuarios` | permiso personal | 320 |
| PUT | `/api/admin/usuarios/:id` | permiso personal | 355 |
| PUT | `/api/admin/usuarios/:id/password` | permiso personal | 391 |
| DELETE | `/api/admin/usuarios/:id` | permiso personal | 407 |
| GET | `/api/admin/horarios` | sesión | 460 |
| POST | `/api/admin/horarios` | permiso horarios | 484 |
| DELETE | `/api/admin/horarios/:id` | permiso horarios | 530 |
| GET | `/api/admin/asistencia` | permiso personal | 546 |
| DELETE | `/api/admin/asistencia` | permiso personal | 568 |
| GET | `/api/admin/nomina` | permiso personal | 680 |
| GET | `/api/admin/nomina/preview/:usuarioId` | permiso personal | 712 |
| POST | `/api/admin/nomina/periodos/:periodo/calcular` | permiso personal | 740 |
| POST | `/api/admin/nomina/periodos/:periodo/aprobar` | permiso personal | 761 |
| POST | `/api/admin/nomina/periodos/:periodo/reabrir` | permiso personal | 779 |
| PATCH | `/api/admin/nomina/detalle/:id/aprobar` | permiso personal | 794 |
| POST | `/api/admin/nomina/periodos/:periodo/pagar` | permiso personal | 809 |
| GET | `/api/admin/nomina/detalle/:id/comprobante` | permiso personal | 866 |
| GET | `/api/admin/nomina/ajustes` | permiso personal | 884 |
| POST | `/api/admin/nomina/ajustes` | permiso personal | 897 |
| DELETE | `/api/admin/nomina/ajustes/:id` | permiso personal | 921 |

## Vitrina pública

Archivo: `backend/routes/vitrina.js` · prefijo `/api/vitrina`

| Método | Ruta | Acceso | Línea |
|---|---|---|---|
| GET | `/api/vitrina/publica/:negocioId` | público | 71 |
