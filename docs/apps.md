# Apps de la plataforma

Todas las apps que forman parte de djmpos.com o que se han construido alrededor de ella: qué hace cada una,
dónde corre, con qué está hecha y cómo se actualiza. En el super admin, el menú **📱 Apps** muestra esta misma lista
con el estado en vivo de cada proceso.

> La lista vive en `backend/apps.js`. Al crear, publicar o retirar una app, actualiza ese archivo y este documento.

## Resumen

| App | Estado | Dirección | Proceso (pm2) | Tecnología | Datos |
|---|---|---|---|---|---|
| 🧾 DJPOS | Publicada | djmpos.com | `bunnydjpos` (:3001) | Node.js + Express | MariaDB `bunnydjpos` |
| 🧩 DAMACore | Publicada | maryvelas.djmpos.com · admin.djmpos.com | `ordena-panel`, `ordena-maryvelas`, `ordena-demo` | Node.js · SDK de Claude | SQLite por empresa |
| 🛍️ Plaza Local | Publicada | plaza.djmpos.com | `plaza-local` (:3002) | Next.js 15 · Prisma | PostgreSQL |
| 🛵 Domicilios | Módulo de DJPOS | djmpos.com/domicilios | `bunnydjpos` | DJPOS | MariaDB `domicilios_*` |
| 🎧 Soporte técnico | Módulo de DJPOS | djmpos.com/soporte | `bunnydjpos` | DJPOS | MariaDB `sop_*` |
| 🪟 Vitrina DJPOS | Módulo de DJPOS | djmpos.com/vitrina | `bunnydjpos` | DJPOS | MariaDB |
| 🎼 Atril | Módulo de DJPOS | djmpos.com/atril | `bunnydjpos` | DJPOS | Archivos en `backend/atril-data` |
| 🏨 Hotel | Sin publicar | — | — | DJPOS (rama `feat/hotel`) | MariaDB `htl_*` |
| 🛒 Tienda en línea | Sin publicar | — | — | DJPOS (rama `feat/tienda-en-linea`) | MariaDB `tienda_*` |
| 💵 Cobro por rutas | Proyecto aparte | — | — (en el PC, :3003) | Node.js + Express | MySQL `cobrorutas` |
| 🏍️ Moto Ratón | Retirada del servidor | — | — | Kotlin (Android) | — |
| ☀️ SolarVida | Proyecto aparte | — | — | HTML/CSS/JS estático | — |

## Cómo están conectadas

```mermaid
flowchart TB
  subgraph VM["VM bunnydjpos-prod (Google Cloud) · nginx + certbot"]
    subgraph DJ["DJPOS · bunnydjpos :3001"]
      POS[POS y administración<br/>restaurante · bar · minimercado · peluquería]
      MOD[Domicilios · Soporte · Vitrina · Atril]
      SA[Super admin<br/>Apps · Servidor · Documentación]
    end
    subgraph DC["DAMACore"]
      PANEL[ordena-panel<br/>panel de empresas]
      MV[ordena-maryvelas]
      DEMO[ordena-demo]
    end
    PL[Plaza Local · plaza-local :3002]
    DB[(MariaDB)]
    SQ[(SQLite por empresa)]
    PG[(PostgreSQL)]
  end
  DJ --> DB
  SA -- "consola única" --> PANEL
  PANEL -- "crea y actualiza" --> MV & DEMO
  MV & DEMO --> SQ
  PL --> PG
  SA -. "pm2: apagar · prender · reiniciar" .-> DC & PL
  BOLD[(Bold)] <--> DJ & MV
```

Todas corren con el usuario `bunnyburgerdj` y un solo pm2, por eso el panel **🖥️ Servidor** del super admin
puede ver y controlar sus procesos. La app `bunnydjpos` solo se puede reiniciar desde ahí: si se apaga, se apaga el panel.

## Publicadas en el servidor

### 🧾 DJPOS

Punto de venta multi-negocio: restaurantes, bares, minimercados y peluquerías/spa, con domicilios, menú QR, pagos Bold
y el super admin desde el que se administra toda la plataforma.

| Dato | Valor |
|---|---|
| Dirección | https://djmpos.com |
| Código | GitHub `230946/bunnydjpos` · en el servidor `~/bunnydjpos` |
| Proceso | pm2 `bunnydjpos`, puerto 3001 |
| Datos | MariaDB `bunnydjpos`; fotos en `backend/uploads` |
| Actualizar | `sudo -u bunnyburgerdj -i bash /home/bunnyburgerdj/bunnydjpos/deploy.sh` |
| Documentación | [README](README.md) y el resto de esta carpeta |

Los tipos de negocio se pueden **apagar y volver a prender** desde 🏪 Negocios → Tipos de negocio, sin borrar nada.

### 🧩 DAMACore

ERP y CRM con agentes de IA: compras, inventario, ventas, tienda en línea y chat con clientes.
Hay una instalación por empresa, y todas se administran desde **🧩 Empresas DAMACore** en el super admin.

| Dato | Valor |
|---|---|
| Direcciones | https://maryvelas.djmpos.com (Mary'Velas) · admin.djmpos.com (panel, entrada de emergencia) |
| Código | GitHub `230946/ordena-erp` · en el servidor `~/ordena-src` |
| Procesos | `ordena-panel` (panel de empresas, solo dentro del servidor), `ordena-maryvelas`, `ordena-demo` (demostración) |
| Datos | Un archivo SQLite por empresa |
| Actualizar | `deploy/actualizar-desde-github.sh` del repositorio `ordena-erp` |
| Documentación | Sección **DAMACore** de 📚 Documentación (se lee de `~/ordena-src/docs`) |

### 🛍️ Plaza Local

Centro comercial digital para negocios de Girardot, Flandes, Ricaurte y Melgar: directorio, página de cada negocio,
menú con pedido por WhatsApp y panel del dueño. Tiene su propio plan **Gratis**, distinto de la Vitrina de DJPOS.

| Dato | Valor |
|---|---|
| Dirección | https://plaza.djmpos.com |
| Código | GitHub `230946/plaza-local` · en el servidor `~/plaza-local` |
| Proceso | pm2 `plaza-local`, puerto 3002 |
| Datos | PostgreSQL |
| Actualizar | Subir `plaza-local.tar.gz` por SSH y escribir `plaza-actualizar` |
| Documentación | Sección **Plaza Local** de 📚 Documentación (su README y su DEPLOY_MANUAL) |

Los paquetes de versiones anteriores quedan en `~/plaza-anteriores`; se borran desde 🖥️ Servidor → Espacio en disco.

## Módulos de DJPOS con página propia

Corren dentro del proceso `bunnydjpos` y usan su misma base de datos y su mismo inicio de sesión.

| Módulo | Páginas | Qué hace |
|---|---|---|
| 🛵 Domicilios | `/domicilios`, `/domiciliario`, `/rider` | Pedidos a domicilio de cualquier negocio, app del domiciliario y enlace de seguimiento |
| 🎧 Soporte técnico | `/soporte`, `/soporte-admin` | Tickets, base de conocimiento y academia |
| 🪟 Vitrina DJPOS | `/vitrina` | Catálogo público de los negocios; vitrina destacada en los planes Plus y Premium |
| 🎼 Atril | `/atril` | Lector de PDF y partituras con biblioteca privada por usuario |

## Hechas, sin publicar

| App | Dónde está | Qué falta para publicarla |
|---|---|---|
| 🏨 Hotel | Rama `feat/hotel` de `bunnydjpos` | Unir la rama; quitar de `server.js` el borrado de las tablas `htl_*` al arrancar y agregar `hotel` a los tipos de negocio (`backend/tipos-negocio.js`) |
| 🛒 Tienda en línea | Rama `feat/tienda-en-linea` (también incluida en `feat/hotel`) | Unir la rama |

Mientras no se publiquen, sus tablas (`htl_*`, `tienda_*`) aparecen en 🖥️ Servidor → «Tablas que el código ya no usa».
**No las borres.**

## Proyectos aparte

| App | Qué es | Dónde está |
|---|---|---|
| 💵 Cobro por rutas | Préstamos con cobradores por ruta: cuotas, mora, abonos, ahorro del cliente y control de la tasa de usura | Solo en el PC (`Escritorio\cobro-rutas`, puerto 3003, base MySQL `cobrorutas`). Va separado de DJPOS a propósito |
| 🏍️ Moto Ratón | App Android de mototaxi con modo pasajero y conductor | App en el PC (`AndroidStudioProjects\MotoRaton`). Su API se quitó de DJPOS en la [auditoría 2026-12](auditoria-2026-12.md); para volver a usarla hay que publicar un backend |
| ☀️ SolarVida | Página de paneles solares con simulador de ahorro | GitHub `230946/paneles-solares` (HTML estático) |
