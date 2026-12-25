# Documentación técnica de DJPOS

DJPOS (repositorio `bunnydjpos`) es el sistema de punto de venta multi-negocio de la plataforma djmpos.com.
Atiende restaurantes, bares, minimercados y peluquerías/spa, con domicilios, soporte técnico, pagos Bold
y el super admin desde el que se administra toda la plataforma, incluidas las empresas de DAMACore.

© 2026 Juan Manuel Franco Rodríguez. Software de uso propietario y registrado.

| Documento | Contenido |
|---|---|
| [Arquitectura](#arquitectura) | Piezas del sistema y cómo se conectan (este documento) || [Apps de la plataforma](apps.md) | Todas las apps: publicadas, módulos, sin publicar y proyectos aparte |
| [Flujos](flujos.md) | Diagramas de los procesos principales: ingreso, venta, Bold, domicilios, citas, caja, despliegue |
| [Base de datos](base-de-datos.md) | Las 78 tablas por área, con diagramas entidad-relación y todas las columnas |
| [API](api.md) | Los 421 endpoints, quién puede llamarlos y en qué archivo están |
| [Conectores](conectores.md) | Servicios externos (Bold, correo, IA, DAMACore), variables de entorno y librerías |
| [Instalación y operación](instalacion.md) | Montarlo en el PC, actualizar producción, comandos útiles, respaldo |
| [Auditoría 2026-12](auditoria-2026-12.md) | Hallazgos, limpieza realizada y riesgos pendientes |

## Ecosistema djmpos.com

Todo corre en una sola máquina virtual de Google Cloud (`bunnydjpos-prod`) con nginx al frente y PM2 manteniendo los procesos.
Cada sistema tiene su propio proceso, su base de datos y su subdominio; el único punto de administración es el super admin de DJPOS.

```mermaid
flowchart TB
  subgraph Internet
    U1[Clientes del negocio<br/>menú QR · domicilios · reservas · soporte]
    U2[Equipo del negocio<br/>cajeros · meseros · cocina · domiciliarios]
    U3[Super admin<br/>dueño de la plataforma]
    BOLD[(Bold<br/>pagos)]
    IA[(Claude API<br/>Anthropic)]
    SMTP[(Servidor de correo)]
  end
  subgraph VM["VM bunnydjpos-prod (Google Cloud)"]
    NG[nginx + certbot<br/>djmpos.com · *.djmpos.com]
    subgraph PM2
      DJ[DJPOS<br/>Node/Express :3001]
      PANEL[Panel de empresas DAMACore<br/>:3009 solo 127.0.0.1]
      ERP1[DAMACore Mary'Velas<br/>maryvelas.djmpos.com]
      ERP2[DAMACore demo<br/>:3011]
      PL[Plaza Local<br/>plaza.djmpos.com :3002]
    end
    PG[(PostgreSQL<br/>Plaza Local)]
    DB[(MariaDB<br/>bunnydjpos)]
    SQ1[(SQLite por empresa)]
    UP[/uploads · atril/]
  end
  U1 & U2 & U3 --> NG
  NG --> DJ & ERP1 & ERP2 & PL
  PL --> PG
  DJ -. "pm2: apagar · prender<br/>reiniciar" .-> PL
  DJ --> DB & UP
  DJ -- "consola única<br/>clave interna" --> PANEL
  PANEL -- "crea / actualiza<br/>instalaciones" --> ERP1 & ERP2
  ERP1 & ERP2 --> SQ1
  DJ -- "resumen de ventas<br/>clave del POS" --> ERP1
  DJ <--> BOLD
  ERP1 <--> BOLD
  DJ --> IA & SMTP
  ERP1 --> IA
```

DAMACore (ERP/CRM) se documenta en su propio repositorio: `ordena-erp/docs/`; Plaza Local, en el README y el DEPLOY_MANUAL de `plaza-local`.
Las dos aparecen también en **📚 Documentación** del super admin. La lista completa de apps está en [Apps de la plataforma](apps.md).

## Arquitectura

```mermaid
flowchart LR
  subgraph Navegador["Navegador (HTML + JS sin framework)"]
    P1[POS por tipo de negocio<br/>pos-*.html]
    P2[Administración<br/>admin-*.html]
    P3[Cocina · menú QR · cuenta<br/>cocina, menu-cliente, cuenta-cliente]
    P4[Domicilios<br/>domicilios, domiciliario, rider]
    P5[Peluquería<br/>reservas, portal-empleado]
    P6[Soporte · atril · vitrina<br/>soporte, admin-soporte, atril, vitrina]
    P7[Super admin<br/>superadmin, analitica-superadmin]
    P8[Portales<br/>portal, portal-turno, login]
  end
  subgraph Backend["backend/ (Express 4)"]
    S[server.js<br/>páginas · migraciones · WebSocket]
    MW[middleware/<br/>auth · cuentas · limites]
    R[routes/*.js<br/>17 módulos de API]
    M[mailer.js · totp.js]
  end
  P1 & P2 & P3 & P4 & P5 & P6 & P7 & P8 -- "fetch /api + JWT" --> S
  P1 & P2 & P3 -. "WebSocket por negocio" .- S
  S --> MW --> R --> DB[(MariaDB)]
  R --> M
```

### Piezas

| Pieza | Dónde | Qué hace |
|---|---|---|
| Servidor | `backend/server.js` | Sirve las páginas, monta las rutas, corre las migraciones al arrancar, publica el WebSocket. La tarea periódica de marcar citas no asistidas vive en `routes/peluqueria.js` (cada 5 minutos) |
| Conexión a la base | `backend/db.js` | Pool `mysql2` con zona horaria `-05:00`, conversión de JSON y booleanos, `pool.transaction()` |
| Autenticación | `backend/middleware/auth.js`, `routes/auth.js`, `totp.js` | JWT en `Authorization: Bearer`, permisos por rol (`requirePermiso`), super admin y usuario maestro, segundo factor TOTP con códigos de respaldo |
| Límites | `backend/middleware/limites.js` | Límite de intentos por IP para ingreso y domiciliarios |
| Cuentas protegidas | `backend/middleware/cuentas.js` | La clave y el 2FA de un administrador (super admin o rol con permiso `personal`) solo los cambia el usuario maestro, o el propio administrador sabiendo su clave actual |
| Rutas | `backend/routes/*.js` | Un archivo por módulo; ver [API](api.md) |
| Monitor | `backend/monitor.js`, `backend/disco.js` | Rendimiento del servidor y de la base, procesos de pm2, tablas sin uso, espacio en disco y limpieza (panel 🖥️ Servidor) |
| Tipos de negocio | `backend/tipos-negocio.js` | Apagar y prender tipos de negocio (`plataforma_tipos`); con el tipo apagado, sus usuarios no entran |
| Catálogo de apps | `backend/apps.js` | La lista del menú 📱 Apps; ver [Apps de la plataforma](apps.md) |
| Páginas | `frontend/*.html` | Cada pantalla es un HTML con su JavaScript dentro; utilidades compartidas en `frontend/js/` |
| PWA | `frontend/pos-sw.js`, `manifest-*.json`, `/api/manifest/:app` | Instalación como app en celulares y tabletas |
| Legal | `legal/` | Aviso de privacidad, términos y condiciones, registro de autoría |
| Licencia | `backend/licencia.js`, `backend/scripts/ofuscar-frontend.js` | Solo atiende los dominios de la licencia firmada (`LICENCIA` en `.env`); en producción sirve el frontend ofuscado de `frontend-dist/`. Ver [Instalación](instalacion.md#licencia-y-frontend-ofuscado-protección-contra-copias) |

### Tipos de negocio y sus pantallas

| Tipo | Caja (POS) | Administración | Otras |
|---|---|---|---|
| Restaurante | `/pos` → `pos-restaurante.html` | `/admin` → `admin-restaurante.html` | `/cocina`, `/menu` (QR de mesa), `/cuenta` |
| Bar | `pos-bar.html` | `admin-bar.html` | Cocina y menú QR compartidos |
| Minimercado | `/minimercado` → `pos-minimercado.html` | `/minimercado-admin` | Lector de código de barras, inventario |
| Peluquería / spa | `/peluqueria` → `pos-peluqueria.html` | `/peluqueria-admin` | `/reservas` (público), `/portal-empleado` |
| Domicilios (cualquier tipo) | — | `/domicilios` | `/domiciliario`, `/rider` (enlace por pedido) |
| Soporte técnico | `/soporte` | `/soporte-admin` | Base de conocimiento y academia públicas |
| Plataforma | — | `/superadmin` | `analitica-superadmin.html`, consola DAMACore en `/damacore-panel/`, **🏪 Tipos de negocio** (apagar y prender), **📱 Apps** (catálogo con estado en vivo), **🖥️ Servidor** (rendimiento, base de datos, apps de pm2, espacio en disco y limpieza), **📚 Documentación** (esta documentación, con descarga en PDF) |

Pantallas generales: `/` (inicio comercial), `/login`, `/restablecer`, `/portal` (elige la app), `/turno` (fichaje), `/vitrina` (catálogo público), `/atril` (partituras y notas).

### Multi-negocio y permisos

- Cada usuario pertenece a un negocio (`usuarios.negocio_id`); el token JWT lleva ese `negocio_id` y todas las consultas filtran por él.
- Los roles (`roles`) traen la lista de permisos (`pos_cobro`, `pos_mesas`, `pos_menu`, `inventario`, `gastos`, `personal`, `reportes`, `soporte`, …) que valida `requirePermiso(...)`.
- `usuarios.es_superadmin` habilita `/api/superadmin`; el **usuario maestro** (al arrancar se marca el super admin más antiguo) es el único que puede cambiar la clave o el 2FA de cuentas de administrador.
- El tiempo real usa un WebSocket por negocio: `caja_actualizada`, `nueva_comanda`, `comanda_actualizada`, `inventario_actualizado`, `pedido_cliente_nuevo`, `pedido_listo_domicilio`, `soporte_ticket_nuevo`, entre otros.

## Cómo mantener esta documentación

- `base-de-datos.md` y `api.md` se generan con un script a partir del esquema real y del código; ver [auditoria-2026-12.md → Cómo se generó](auditoria-2026-12.md#cómo-se-generó). Si agregas tablas o rutas, regénéralos en vez de editarlos a mano.
- Los diagramas usan [Mermaid](https://mermaid.js.org): GitHub los dibuja solos al abrir el archivo.
