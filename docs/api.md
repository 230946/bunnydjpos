# API de DJPOS

> Inventario generado leyendo `backend/server.js` y `backend/routes/*.js` (442 endpoints).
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
| [Domicilios](#domicilios) | `/api/domicilios` | 28 |
| [Inventario](#inventario) | `/api/inventario` | 13 |
| [Moto Ratón](#moto-ratón) | `/api/motoraton` | 18 |
| [Peluquería y spa](#peluquería-y-spa) | `/api/peluqueria` | 105 |
| [Punto de venta (restaurante, bar, minimercado)](#punto-de-venta-restaurante-bar-minimercado) | `/api/pos` | 49 |
| [Público (sin sesión)](#público-sin-sesión) | `/api/publico` | 5 |
| [Soporte técnico](#soporte-técnico) | `/api/soporte` | 46 |
| [Super admin (plataforma)](#super-admin-plataforma) | `/api/superadmin` | 28 |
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
| GET | `/api/health` | público | 166 |
| GET | `/api/negocio-pub/:id` | público | 192 |
| GET | `/api/manifest/:app` | público | 287 |
| POST | `/api/negocios/:id/logo` | público | 325 |
| POST | `/api/peluqueria/empleados/:id/foto` | público | 335 |

## Administración del negocio

Archivo: `backend/routes/admin.js` · prefijo `/api/admin`

| Método | Ruta | Acceso | Línea |
|---|---|---|---|
| GET | `/api/admin/gastos/categorias` | sesión | 172 |
| POST | `/api/admin/gastos/categorias` | permiso gastos | 182 |
| DELETE | `/api/admin/gastos/categorias/:id` | permiso gastos | 194 |
| GET | `/api/admin/gastos` | permiso gastos | 203 |
| POST | `/api/admin/gastos` | permiso gastos | 225 |
| GET | `/api/admin/gastos/cuentas-proveedor` | permiso gastos | 255 |
| PUT | `/api/admin/gastos/abonar-proveedor` | permiso gastos | 274 |
| PUT | `/api/admin/gastos/:id` | permiso gastos | 318 |
| PUT | `/api/admin/gastos/:id/pagar` | permiso gastos | 335 |
| DELETE | `/api/admin/gastos/:id` | permiso gastos | 372 |
| GET | `/api/admin/gastos/resumen` | permiso gastos | 381 |
| GET | `/api/admin/caja` | sesión | 403 |
| GET | `/api/admin/caja/pendiente` | sesión | 445 |
| GET | `/api/admin/caja/resumen` | permiso pos_cobro | 461 |
| GET | `/api/admin/caja/historial` | permiso pos_cobro | 476 |
| POST | `/api/admin/caja/abrir` | sesión | 501 |
| POST | `/api/admin/caja/reabrir` | sesión | 551 |
| POST | `/api/admin/caja/cerrar` | sesión | 574 |
| GET | `/api/admin/config/factura` | sesión | 622 |
| POST | `/api/admin/config/qr-pago/:tipo` | permiso personal | 648 |
| DELETE | `/api/admin/config/qr-pago/:tipo` | permiso personal | 655 |
| PUT | `/api/admin/config/factura` | permiso personal | 664 |
| GET | `/api/admin/config/impresora` | sesión | 683 |
| PUT | `/api/admin/config/impresora` | permiso personal | 692 |
| GET | `/api/admin/config/domicilios` | sesión | 706 |
| PUT | `/api/admin/config/domicilios` | permiso personal | 715 |
| GET | `/api/admin/proveedores` | sesión | 727 |
| POST | `/api/admin/proveedores` | permiso proveedores | 737 |
| PUT | `/api/admin/proveedores/:id` | permiso proveedores | 752 |
| POST | `/api/admin/proveedores/:id/catalogo` | permiso proveedores | 765 |
| DELETE | `/api/admin/proveedores/:id/catalogo` | permiso proveedores | 775 |
| GET | `/api/admin/pedidos-proveedor` | sesión | 787 |
| GET | `/api/admin/pedidos-proveedor/top-articulos` | sesión | 802 |
| POST | `/api/admin/pedidos-proveedor` | permiso proveedores | 828 |
| PUT | `/api/admin/pedidos-proveedor/:id` | permiso proveedores | 842 |
| PUT | `/api/admin/pedidos-proveedor/:id/estado` | permiso proveedores | 855 |
| PUT | `/api/admin/pedidos-proveedor/:id/registrar-gasto` | permiso proveedores | 911 |
| GET | `/api/admin/reportes/participacion` | permiso reportes | 938 |
| GET | `/api/admin/reportes/resumen` | permiso reportes | 994 |
| GET | `/api/admin/reportes/ventas-por-hora` | permiso reportes | 1060 |
| GET | `/api/admin/reportes/categoria-vendida` | permiso reportes o pos_cobro | 1091 |
| GET | `/api/admin/reportes/ventas-por-dia` | permiso reportes | 1122 |
| GET | `/api/admin/ventas/recientes` | sesión | 1158 |
| GET | `/api/admin/ventas` | permiso reportes | 1188 |
| GET | `/api/admin/empleados` | sesión | 1225 |
| POST | `/api/admin/empleados` | permiso personal | 1236 |
| PUT | `/api/admin/empleados/:id` | permiso personal | 1256 |
| POST | `/api/admin/empleados/:id/foto` | permiso personal | 1279 |
| DELETE | `/api/admin/empleados/:id` | permiso personal | 1288 |
| POST | `/api/admin/menu/sync-inventario` | permiso inventario | 1299 |
| POST | `/api/admin/menu/auto-link-inventario` | permiso inventario | 1330 |
| GET | `/api/admin/facturas` | sesión | 1364 |
| PATCH | `/api/admin/facturas/:id/anular` | permiso reportes | 1402 |
| GET | `/api/admin/facturas/:id` | sesión | 1468 |
| GET | `/api/admin/comprobantes` | permiso personal | 1490 |
| PUT | `/api/admin/comprobantes/:id/confirmar` | permiso personal | 1513 |
| POST | `/api/admin/facturas/:id/email` | sesión | 1529 |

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
| GET | `/api/domicilios/link/:negocioId` ⚠️ | sesión | 1165 |
| POST | `/api/domicilios/pedido/:id/calificar` | público | 1175 |

## Inventario

Archivo: `backend/routes/inventario.js` · prefijo `/api/inventario`

| Método | Ruta | Acceso | Línea |
|---|---|---|---|
| GET | `/api/inventario/` | sesión | 95 |
| GET | `/api/inventario/categorias` | sesión | 116 |
| GET | `/api/inventario/next-codigo` | sesión | 126 |
| GET | `/api/inventario/:id` | sesión | 142 |
| POST | `/api/inventario/` | permiso inventario | 156 |
| PUT | `/api/inventario/:id` | permiso inventario | 188 |
| DELETE | `/api/inventario/:id` | permiso inventario_borrar | 231 |
| POST | `/api/inventario/:id/foto` ⚠️ | sesión | 241 |
| POST | `/api/inventario/:id/movimiento` | permiso inventario | 255 |
| GET | `/api/inventario/:id/movimientos` ⚠️ | sesión | 286 |
| GET | `/api/inventario/alertas/bajo-stock` | sesión | 299 |
| GET | `/api/inventario/exportar/excel` | sesión | 313 |
| POST | `/api/inventario/importar/excel` | permiso inventario | 343 |

## Moto Ratón

Archivo: `backend/routes/motoraton.js` · prefijo `/api/motoraton`

| Método | Ruta | Acceso | Línea |
|---|---|---|---|
| POST | `/api/motoraton/pasajero/registro` ⚠️ | público | 135 |
| POST | `/api/motoraton/conductor/registro` ⚠️ | público | 153 |
| POST | `/api/motoraton/login` ⚠️ | público | 178 |
| POST | `/api/motoraton/cotizar` ⚠️ | público | 196 |
| POST | `/api/motoraton/viajes` ⚠️ | pasajero (Moto Ratón) | 214 |
| GET | `/api/motoraton/pasajero/actual` ⚠️ | pasajero (Moto Ratón) | 258 |
| GET | `/api/motoraton/pasajero/historial` ⚠️ | pasajero (Moto Ratón) | 272 |
| GET | `/api/motoraton/viajes/:id` ⚠️ | público | 286 |
| POST | `/api/motoraton/viajes/:id/cancelar` ⚠️ | público | 303 |
| POST | `/api/motoraton/viajes/:id/calificar` ⚠️ | pasajero (Moto Ratón) | 334 |
| GET | `/api/motoraton/conductor/perfil` ⚠️ | conductor (Moto Ratón) | 357 |
| PUT | `/api/motoraton/conductor/en-linea` ⚠️ | conductor (Moto Ratón) | 360 |
| POST | `/api/motoraton/conductor/ubicacion` ⚠️ | conductor (Moto Ratón) | 370 |
| GET | `/api/motoraton/conductor/solicitudes` ⚠️ | conductor (Moto Ratón) | 385 |
| GET | `/api/motoraton/conductor/actual` ⚠️ | conductor (Moto Ratón) | 407 |
| POST | `/api/motoraton/viajes/:id/aceptar` ⚠️ | conductor (Moto Ratón) | 418 |
| PUT | `/api/motoraton/viajes/:id/estado` ⚠️ | conductor (Moto Ratón) | 439 |
| GET | `/api/motoraton/conductor/ganancias` ⚠️ | conductor (Moto Ratón) | 453 |

## Peluquería y spa

Archivo: `backend/routes/peluqueria.js` · prefijo `/api/peluqueria`

| Método | Ruta | Acceso | Línea |
|---|---|---|---|
| GET | `/api/peluqueria/portal-empleado/:id` | público | 24 |
| GET | `/api/peluqueria/portal-negocio/:negocio_id` | público | 125 |
| POST | `/api/peluqueria/portal-negocio/:negocioId/tomar-cita` | público | 244 |
| POST | `/api/peluqueria/portal-empleado/:empId/tomar-cita` | público | 260 |
| POST | `/api/peluqueria/portal-negocio/:negocioId/completar-servicio` | público | 298 |
| POST | `/api/peluqueria/portal-empleado/:empId/completar-servicio` | público | 313 |
| POST | `/api/peluqueria/portal-negocio/:negocioId/cita-estado` | público | 341 |
| POST | `/api/peluqueria/portal-empleado/:empId/cita-estado` | público | 365 |
| POST | `/api/peluqueria/portal-negocio/:negocioId/pausa` | público | 404 |
| POST | `/api/peluqueria/portal-empleado/:empId/pausa` | público | 415 |
| POST | `/api/peluqueria/portal-negocio/:negocioId/turno` | público | 495 |
| POST | `/api/peluqueria/portal-empleado/:empId/turno` | público | 511 |
| GET | `/api/peluqueria/portal-negocio/:negocioId/citas-historial` | público | 575 |
| GET | `/api/peluqueria/portal-empleado/:empId/citas-historial` | público | 589 |
| GET | `/api/peluqueria/booking/:negocioId/info` | público | 679 |
| GET | `/api/peluqueria/booking/:negocioId/servicios` | público | 690 |
| GET | `/api/peluqueria/booking/:negocioId/empleados` | público | 701 |
| GET | `/api/peluqueria/booking/:negocioId/disponibilidad` | público | 712 |
| POST | `/api/peluqueria/booking/:negocioId/reservar` | público | 768 |
| GET | `/api/peluqueria/booking/:negocioId/paquetes` | público | 810 |
| POST | `/api/peluqueria/ventas/:id/evidencia` | sesión | 848 |
| GET | `/api/peluqueria/comprobantes` | permiso personal | 859 |
| PUT | `/api/peluqueria/comprobantes/:id/confirmar` | permiso personal | 889 |
| GET | `/api/peluqueria/categorias-servicio` | sesión | 1312 |
| POST | `/api/peluqueria/categorias-servicio` | sesión | 1321 |
| PUT | `/api/peluqueria/categorias-servicio/:id` | sesión | 1334 |
| DELETE | `/api/peluqueria/categorias-servicio/:id` | sesión | 1345 |
| GET | `/api/peluqueria/servicios` | sesión | 1359 |
| POST | `/api/peluqueria/servicios` | sesión | 1381 |
| PUT | `/api/peluqueria/servicios/:id` | sesión | 1395 |
| PATCH | `/api/peluqueria/servicios/:id/toggle` | sesión | 1407 |
| GET | `/api/peluqueria/empleados` | sesión | 1421 |
| POST | `/api/peluqueria/empleados` | sesión | 1432 |
| PUT | `/api/peluqueria/empleados/:id` | sesión | 1447 |
| PATCH | `/api/peluqueria/empleados/:id/comision` | sesión | 1462 |
| PATCH | `/api/peluqueria/empleados/:id/toggle` | sesión | 1473 |
| GET | `/api/peluqueria/horarios-empleado/:empleadoId` | sesión | 1487 |
| POST | `/api/peluqueria/horarios-empleado` | sesión | 1499 |
| GET | `/api/peluqueria/comisiones-config/:empleadoId` ⚠️ | sesión | 1525 |
| POST | `/api/peluqueria/comisiones-config` ⚠️ | sesión | 1538 |
| DELETE | `/api/peluqueria/comisiones-config/:id` ⚠️ | sesión | 1557 |
| GET | `/api/peluqueria/clientes` | sesión | 1571 |
| GET | `/api/peluqueria/clientes/:id` | sesión | 1600 |
| POST | `/api/peluqueria/clientes` | sesión | 1610 |
| PUT | `/api/peluqueria/clientes/:id` | sesión | 1624 |
| PATCH | `/api/peluqueria/clientes/:id/toggle` ⚠️ | sesión | 1636 |
| GET | `/api/peluqueria/clientes/:id/historial` | sesión | 1647 |
| GET | `/api/peluqueria/citas` | sesión | 1665 |
| GET | `/api/peluqueria/citas/:id` | sesión | 1708 |
| POST | `/api/peluqueria/citas` | sesión | 1722 |
| PUT | `/api/peluqueria/citas/:id` | sesión | 1761 |
| PATCH | `/api/peluqueria/citas/:id/empleado` | sesión | 1796 |
| PATCH | `/api/peluqueria/citas/:id/cliente` | sesión | 1827 |
| PATCH | `/api/peluqueria/citas/:id/estado` | sesión | 1857 |
| PATCH | `/api/peluqueria/citas/:id/completar` | sesión | 1877 |
| POST | `/api/peluqueria/ventas` | sesión | 2057 |
| GET | `/api/peluqueria/ventas` | sesión | 2160 |
| GET | `/api/peluqueria/ventas-empleado-hoy` ⚠️ | sesión | 2181 |
| GET | `/api/peluqueria/ventas/:id` | sesión | 2194 |
| PATCH | `/api/peluqueria/ventas/:id/anular` ⚠️ | sesión | 2206 |
| GET | `/api/peluqueria/cajas/actual` | sesión | 2220 |
| POST | `/api/peluqueria/cajas/abrir` | sesión | 2230 |
| POST | `/api/peluqueria/cajas/cerrar` | sesión | 2248 |
| POST | `/api/peluqueria/cajas/movimiento` ⚠️ | sesión | 2287 |
| GET | `/api/peluqueria/cajas/historial` ⚠️ | permiso pos_cobro | 2306 |
| GET | `/api/peluqueria/nomina` | sesión | 2433 |
| POST | `/api/peluqueria/nomina/pagar` | sesión | 2442 |
| GET | `/api/peluqueria/comisiones` | sesión | 2475 |
| PATCH | `/api/peluqueria/comisiones/:id/pagar` | sesión | 2497 |
| PATCH | `/api/peluqueria/comisiones/empleado/:empleadoId/pagar-todas` | sesión | 2508 |
| POST | `/api/peluqueria/comisiones/recalcular` | sesión | 2520 |
| GET | `/api/peluqueria/proveedores` | sesión | 2585 |
| POST | `/api/peluqueria/proveedores` | sesión | 2594 |
| PUT | `/api/peluqueria/proveedores/:id` | sesión | 2607 |
| GET | `/api/peluqueria/pedidos-proveedor` | sesión | 2622 |
| POST | `/api/peluqueria/pedidos-proveedor` | sesión | 2635 |
| PUT | `/api/peluqueria/pedidos-proveedor/:id/estado` | sesión | 2649 |
| GET | `/api/peluqueria/categorias-producto` | sesión | 2686 |
| POST | `/api/peluqueria/categorias-producto` | sesión | 2695 |
| PUT | `/api/peluqueria/categorias-producto/:id` | sesión | 2708 |
| DELETE | `/api/peluqueria/categorias-producto/:id` | sesión | 2719 |
| GET | `/api/peluqueria/productos` | sesión | 2754 |
| GET | `/api/peluqueria/productos/next-sku` | sesión | 2773 |
| PATCH | `/api/peluqueria/productos/:id/toggle-venta` | sesión | 2789 |
| POST | `/api/peluqueria/productos` | sesión | 2799 |
| PUT | `/api/peluqueria/productos/:id` | sesión | 2822 |
| POST | `/api/peluqueria/productos/:id/foto` | sesión | 2836 |
| PATCH | `/api/peluqueria/productos/:id/toggle` | sesión | 2848 |
| POST | `/api/peluqueria/productos/:id/movimiento` | sesión | 2858 |
| GET | `/api/peluqueria/productos/:id/movimientos` ⚠️ | sesión | 2878 |
| GET | `/api/peluqueria/paquetes` | sesión | 2892 |
| POST | `/api/peluqueria/paquetes` | sesión | 2914 |
| PUT | `/api/peluqueria/paquetes/:id` | sesión | 2934 |
| PATCH | `/api/peluqueria/paquetes/:id/toggle` | sesión | 2952 |
| GET | `/api/peluqueria/clientes/:id/paquetes` | sesión | 2963 |
| POST | `/api/peluqueria/clientes/:id/paquetes` | sesión | 2997 |
| GET | `/api/peluqueria/dashboard` | permiso ADMIN_ACCESS_PERMS | 3035 |
| GET | `/api/peluqueria/reportes/resumen` | sesión | 3104 |
| GET | `/api/peluqueria/reportes/top-servicios` | sesión | 3177 |
| GET | `/api/peluqueria/reportes/ventas-por-hora` | sesión | 3195 |
| GET | `/api/peluqueria/reportes/servicios-por-empleado` | sesión | 3209 |
| GET | `/api/peluqueria/caja` | permiso pos_cobro | 3237 |
| GET | `/api/peluqueria/facturas` | sesión | 3305 |
| GET | `/api/peluqueria/facturas/:id` | sesión | 3337 |
| PATCH | `/api/peluqueria/facturas/:id/anular` | sesión | 3363 |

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
| POST | `/api/pos/menu/items/:id/ajustar-stock` ⚠️ | permiso pos_menu o personal | 516 |
| POST | `/api/pos/menu/items/:id/foto` | permiso pos_menu o personal | 540 |
| DELETE | `/api/pos/menu/items/:id/foto` | permiso pos_menu o personal | 551 |
| DELETE | `/api/pos/menu/items/:id` | permiso pos_menu o personal | 560 |
| GET | `/api/pos/menu/items/:id/receta` | permiso pos_menu o personal | 573 |
| POST | `/api/pos/menu/items/:id/receta` | permiso pos_menu o personal | 587 |
| PUT | `/api/pos/menu/items/:id/receta/:rid` | permiso pos_menu o personal | 612 |
| DELETE | `/api/pos/menu/items/:id/receta/:rid` | permiso pos_menu o personal | 624 |
| GET | `/api/pos/comandas` | sesión | 638 |
| POST | `/api/pos/comandas` | sesión | 654 |
| PUT | `/api/pos/comandas/reducir` | sesión | 709 |
| PUT | `/api/pos/comandas/:id/estado` | sesión | 746 |
| PUT | `/api/pos/comandas/:id/descuento` | sesión | 763 |
| PUT | `/api/pos/comandas/:id/pago-parcial` | sesión | 785 |
| DELETE | `/api/pos/comandas/:id` | sesión | 886 |
| PUT | `/api/pos/comandas/limpiar/todo` | sesión | 906 |
| GET | `/api/pos/pedidos-cliente/pendientes` | sesión | 931 |
| PUT | `/api/pos/pedidos-cliente/:id/aprobar` | sesión | 945 |
| PUT | `/api/pos/pedidos-cliente/:id/rechazar` | sesión | 1013 |
| POST | `/api/pos/ventas` | sesión | 1034 |
| POST | `/api/pos/ventas/:id/evidencia` | sesión | 1212 |
| POST | `/api/pos/fiados` | sesión | 1229 |
| PUT | `/api/pos/fiados/:id/agregar-item` | sesión | 1313 |
| GET | `/api/pos/fiados` | sesión | 1349 |
| PUT | `/api/pos/fiados/:id/pagar` | sesión | 1361 |
| DELETE | `/api/pos/fiados/:id` | sesión | 1465 |
| GET | `/api/pos/clientes` | sesión | 1500 |
| POST | `/api/pos/clientes` | sesión | 1512 |
| PUT | `/api/pos/clientes/:id/notas` | sesión | 1534 |
| GET | `/api/pos/ventas` | sesión | 1543 |
| GET | `/api/pos/ventas/top-platos` | sesión | 1561 |

## Público (sin sesión)

Archivo: `backend/routes/publico.js` · prefijo `/api/publico`

| Método | Ruta | Acceso | Línea |
|---|---|---|---|
| GET | `/api/publico/menu/:negocio_id` | público | 17 |
| GET | `/api/publico/mesa/:mesa_id` | público | 47 |
| GET | `/api/publico/cuenta/:mesa_id` | público | 77 |
| POST | `/api/publico/pedidos` | público | 122 |
| GET | `/api/publico/pedidos/:id` | público | 200 |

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
| GET | `/api/superadmin/negocios` | super admin | 134 |
| POST | `/api/superadmin/negocios` | super admin | 146 |
| PUT | `/api/superadmin/negocios/:id` | super admin | 176 |
| POST | `/api/superadmin/negocios/:id/logo` | super admin | 190 |
| GET | `/api/superadmin/negocios/:id/ordena` | super admin | 222 |
| PUT | `/api/superadmin/negocios/:id/ordena` | super admin | 228 |
| DELETE | `/api/superadmin/negocios/:id/ordena` | super admin | 245 |
| GET | `/api/superadmin/negocios/:id/uso` | super admin | 250 |
| DELETE | `/api/superadmin/negocios/:id` | super admin | 265 |
| GET | `/api/superadmin/negocios/:id/modulos` ⚠️ | super admin | 310 |
| POST | `/api/superadmin/negocios/:id/modulos` ⚠️ | super admin | 322 |
| POST | `/api/superadmin/negocios/:id/crear-admin` | super admin | 339 |
| GET | `/api/superadmin/modulos` ⚠️ | super admin | 364 |
| POST | `/api/superadmin/modulos` ⚠️ | super admin | 370 |
| PUT | `/api/superadmin/modulos/:id` ⚠️ | super admin | 383 |
| DELETE | `/api/superadmin/modulos/:id` ⚠️ | super admin | 394 |
| PUT | `/api/superadmin/usuarios/:id/password` | super admin, usuario maestro | 406 |
| PUT | `/api/superadmin/usuarios/:id/2fa` | super admin, usuario maestro | 431 |
| GET | `/api/superadmin/usuarios` | super admin | 444 |
| GET | `/api/superadmin/reportes` | super admin | 462 |
| GET | `/api/superadmin/series-mensuales` | super admin | 519 |
| GET | `/api/superadmin/planes` | super admin | 574 |
| PUT | `/api/superadmin/planes/:negocio_id` | super admin | 589 |
| GET | `/api/superadmin/actividad` | super admin | 610 |
| GET | `/api/superadmin/contratos` | super admin | 626 |
| POST | `/api/superadmin/contratos` | super admin | 638 |
| PUT | `/api/superadmin/contratos/:id` | super admin | 659 |
| DELETE | `/api/superadmin/contratos/:id` | super admin | 675 |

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
