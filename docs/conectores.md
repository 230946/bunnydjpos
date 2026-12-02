# Conectores e integraciones de DJPOS

Servicios externos y sistemas propios con los que DJPOS se comunica, qué datos viajan y cómo se configuran.

```mermaid
flowchart LR
  DJ[DJPOS backend]
  DJ <-->|links de pago · webhook firmado| BOLD[Bold<br/>integrations.api.bold.co]
  DJ -->|facturas · recuperación de clave ·<br/>aviso de clave cambiada| SMTP[Servidor SMTP<br/>nodemailer]
  DJ -->|chat de domicilios<br/>claude-haiku-4-5| CL[Claude API<br/>Anthropic]
  DJ -->|conclusiones del atril<br/>claude-opus-5-5| CL
  DJ -->|consola única<br/>X-Panel-Llave| PANEL[Panel de empresas<br/>DAMACore :3009]
  DJ -->|GET /api/pos/resumen<br/>clave del POS| ERP[DAMACore del negocio]
  WEB[Navegador] -->|chat comercial en el inicio<br/>widget.js| ERPW[erp.djmpos.com]
  WEB --> CDN[CDN: Chart.js · Leaflet ·<br/>pdf.js · qrcodejs · Google Fonts]
  WEB --> MAPS[OpenStreetMap · Google Maps ·<br/>api.qrserver.com · wa.me]
```

## Bold (pagos digitales)

| | |
|---|---|
| Código | `backend/routes/bold.js`, `frontend/js/bold-pago.js`, `frontend/js/pago-qr.js` |
| API | `BOLD_API_URL` (por defecto `https://integrations.api.bold.co`), cabecera `Authorization: x-api-key <identity_key>` |
| Llaves | Por negocio, en la tabla `bold_config` (las guarda el administrador en su panel), no en el `.env` |
| Webhook | `POST /api/webhooks/bold/:negocioId`, cuerpo crudo, firma HMAC-SHA256 del cuerpo en base64 con la llave secreta, comparación en tiempo constante |
| Datos | `bold_pagos`: monto, estado (`PENDIENTE`, `PAGADA`, `REVISAR`, `RECHAZADA`, `ANULADA`, `CANCELADA`, `EXPIRADA`), `payment_id`, método |
| Reglas | Monto mínimo 1.000 COP; link de monto cerrado que vence a los 15 min; si el monto pagado no coincide queda `REVISAR` y no se puede usar en una venta |

Flujo completo en [flujos.md → Pago con Bold](flujos.md#pago-con-bold).

## Correo (SMTP)

| | |
|---|---|
| Código | `backend/mailer.js` (nodemailer) |
| Variables | `SMTP_HOST`, `SMTP_PORT` (587 por defecto), `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` |
| Usos | Factura de una venta al correo del cliente (`routes/admin.js`), enlace de recuperación de clave y aviso de clave cambiada (`routes/auth.js`, `routes/superadmin.js`) |
| Sin configurar | Si faltan las variables (o el usuario contiene `tucorreo`), los envíos se omiten sin romper la operación |

## Claude (Anthropic)

| Uso | Archivo | Modelo | Datos que se envían |
|---|---|---|---|
| Asistente que arma pedidos a domicilio | `routes/domicilios.js` (`POST /api/domicilios/chat`) | `claude-haiku-4-5` | Menú del negocio y la conversación del cliente; no se guarda en el servidor |
| Conclusiones de lectura en el atril | `routes/atril.js` (`POST /atril/api/docs/:id/conclusion`) | `claude-opus-5-5` | Texto de las páginas elegidas y los resaltados del usuario |

La clave se lee de `ANTHROPIC_API_KEY` (la toma el SDK `@anthropic-ai/sdk` automáticamente). **No está en `.env.example`**: ver auditoría.

## DAMACore (ERP/CRM propio)

| Conexión | Dirección | Autenticación | Para qué |
|---|---|---|---|
| Consola única | DJPOS → panel de empresas (`DAMACORE_PANEL_URL`, por defecto `http://127.0.0.1:3009`) | `X-Panel-Llave` = `DAMACORE_PANEL_LLAVE` (igual a `PANEL_LLAVE_DJPOS` del panel); solo vale desde la misma máquina | Crear y administrar empresas DAMACore desde el super admin |
| Resumen de ventas de la tienda | DJPOS → `<url del ERP>/api/pos/resumen` | Clave del POS guardada en `neg_ordena` | Reportes del super admin con los pedidos pagados en la tienda en línea del ERP |
| Chat comercial | Navegador en djmpos.com → `erp.djmpos.com/js/widget.js` | Público | Agente de IA de DAMACore atendiendo a prospectos en la página de inicio |

## Servicios en el navegador

| Servicio | Dónde | Para qué |
|---|---|---|
| Chart.js (jsDelivr) | administraciones y super admin | Gráficas (hay dos versiones mezcladas: `@4` y `@4.4.0`) |
| Leaflet + OpenStreetMap (unpkg) | `domicilios.html`, administraciones, `reservas-peluqueria.html`, super admin | Mapas de entrega y ubicación de domiciliarios |
| pdf.js (cdnjs) | `atril.html` | Visor de PDF |
| qrcodejs (cdnjs) | pantallas con QR | QR de mesas y de pago |
| api.qrserver.com | `superadmin.html` | Imagen de QR generada por un servicio externo |
| Google Fonts | varias | Tipografías |
| wa.me | 12 enlaces | Abrir conversación de WhatsApp con el negocio o el cliente |

## Variables de entorno

Archivo `backend/.env` (no se sube a git). Plantilla: `backend/.env.example`.

| Variable | Obligatoria | Uso |
|---|---|---|
| `DB_TYPE` | sí | `mysql` (producción). `pg` existe en el código pero no se usa |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASS`, `DB_NAME` | sí | Conexión a MariaDB |
| `PORT` | sí | Puerto del backend (3001 en producción) |
| `JWT_SECRET` | sí | Firma de los tokens de sesión y del desafío 2FA |
| `JWT_EXPIRES` | no | Duración de la sesión |
| `SUPERADMIN_EMAIL`, `SUPERADMIN_PASS` | solo la primera vez | Crea el super admin inicial; luego se quita la clave del `.env` |
| `PUBLIC_URL` | sí | Dirección pública para enlaces en correos |
| `UPLOADS_DIR` | no | Carpeta de fotos y comprobantes (`./uploads`) |
| `ATRIL_DIR` | no | Carpeta de PDFs del atril |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | no | Correo (falta en `.env.example`) |
| `ANTHROPIC_API_KEY` | no | Chat de domicilios y atril (falta en `.env.example`) |
| `BOLD_API_URL` | no | Cambiar la dirección de la API de Bold |
| `DAMACORE_PANEL_LLAVE`, `DAMACORE_PANEL_URL` | para la consola | Consola única de DAMACore |
| `MR_TARIFA_BASE`, `MR_TARIFA_KM`, `MR_TARIFA_MIN`, `MR_TARIFA_MINIMA`, `MR_RECARGO_EXPRESS`, `MR_COMISION_PCT`, `MR_AUTOVERIFICAR` | no | Tarifas de Moto Ratón |
| `ALLOWED_ORIGIN` | — | Está en `.env.example` pero **el código no la lee** (CORS está abierto a `*`) |

## Librerías del backend

`express`, `cors`, `ws` (WebSocket), `mysql2`, `pg` (sin uso en producción), `jsonwebtoken`, `bcryptjs`, `multer` (subida de archivos),
`nodemailer`, `qrcode`, `xlsx` (exportar inventario), `uuid`, `dotenv`, `@anthropic-ai/sdk`.
