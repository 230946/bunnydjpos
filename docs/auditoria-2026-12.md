# Auditoría de DJPOS — diciembre de 2026

Revisión del repositorio `bunnydjpos` en la rama `main` (commit `256596f`, 2026-12-01): estructura, base de datos, API,
conectores y código sin uso. Cada punto de limpieza tiene un código (L1, L2…).

## Estado de la limpieza (2026-12-02)

Aprobada por el dueño del proyecto y hecha en la rama `limpieza/auditoria-2026-12`:

| Punto | Estado |
|---|---|
| L1 Imágenes sin uso (35 archivos, 14,5 MB) | ✅ Borradas |
| L2 `xlsx.full.min.js` | ✅ Borrada |
| L3 Tabla `asistencia` | ✅ Fuera del código y del esquema. En producción se borra sola al arrancar **solo si está vacía**; si tiene filas, el log lo avisa y se deja. `facturas_electronicas` **se conserva**: se usará para la facturación electrónica (ERP con RADIAN y, a futuro, los POS) |
| L4 Scripts `migrate_*`, `fix_*`, `diag_*`, `test_pos.js` | ✅ Borrados (22 archivos) |
| L5 Esquemas SQL reemplazados | ✅ Borrados (4) |
| L6 Guías desactualizadas | ✅ Borradas y reemplazadas por [instalacion.md](instalacion.md) |
| L7 Endpoints sin pantalla | ✅ Quitados los 19 sueltos y **Moto Ratón completo** (ruta, 18 endpoints, tablas `mr_*` con la misma regla de L3) |
| L8 `control-personal/` | ✅ Borrado, con su arranque en `iniciar-todo.bat` y `detener-todo.bat` |
| L9 Arreglos pequeños | Pendiente (no es borrado) |
| L10 `djmpos-bold` | Pendiente: está fuera de este repositorio |

Resultado: 78 tablas y 405 endpoints. Verificado arrancando el servidor contra una base con las tablas antiguas: las vacías se borraron, la que tenía datos se respetó,
`/api/health` responde y las rutas vigentes siguen activas.

**Estado de los riesgos:** todos cerrados. R0 a R5 corregidos, R6 resuelto con la limpieza (L6) y R7 resuelto (el `JWT_SECRET` de producción se cambió el 2026-12-02).

## R4 y R5 · corregidos (2026-12-02)

- **R4:** `server.js · limpiarSesiones` borra al arrancar y cada 24 horas las filas de `sesiones` de más de 30 días; la tabla queda como historial reciente de ingresos. Probado: una sesión de hace 40 días se borra y la de hoy se conserva.
- **R5:** `.env.example` ahora explica `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, `ANTHROPIC_API_KEY` y `BOLD_API_URL`, y ya no trae `ALLOWED_ORIGIN`, que el código nunca leyó (CORS sigue abierto a `*`; restringirlo es una decisión aparte).

## R2 y R3 · Arranque con errores — corregidos (2026-12-02)

- **R2:** en una base nueva, `runMigrations` (`server.js`) agregaba columnas a tablas que se creaban más abajo en su propia lista, `peluqueria.js` modificaba `pel_productos` antes de crearla y la tarea de citas no asistidas corría antes de que existieran las tablas. Ahora `runMigrations` crea primero todas las tablas y después las columnas, `pel_productos` se crea antes de sus columnas y la tarea espera a que las tablas estén listas.
- **R3:** las migraciones de peluquería (`_ddl`) y de `horarios` (`usuarios.js`) intentaban agregar en cada reinicio columnas que ya existían, y dejaban unos 13 «DB Error» falsos en el log. Ahora revisan si la columna o el índice ya existen antes de agregarlos.

Probado: una base nueva desde `schema_mariadb.sql` arranca con 0 errores en el primer y en el segundo arranque y queda idéntica (853 columnas) a la armada con varios reinicios; una base existente también arranca con 0 errores.

## R1 · Portales que entran solo con la cédula — corregido (2026-12-02)

Los portales de peluquería (`/api/peluqueria/portal-empleado/*`, `/portal-negocio/*`) y el fichaje (`/api/turno/*`, que además muestra los pagos de nómina)
se identifican con la cédula o el documento del empleado, sin límite de intentos y con el dato en la URL (quedaba en los registros de nginx).

Corrección (sin cambiar cómo ingresan los empleados):
- `middleware/limites.js · limiteCredencial`: cuenta solo las respuestas de credencial incorrecta (401/403/404) y bloquea 15 minutos tras 10 fallos
  en un mismo portal o 30 desde una misma IP. El uso normal nunca suma.
- La cédula y el documento viajan en las cabeceras `X-Cedula` y `X-Documento`; `portal-empleado.html` y `portal-turno.html` ya las usan.
  El servidor sigue aceptando el dato en la URL solo para pantallas viejas abiertas (se puede quitar más adelante).

Probado: 20 usos correctos seguidos → todos 200; 10 cédulas o documentos equivocados → 403/404 y desde el 11.º → 429; la forma antigua sigue respondiendo;
en el navegador el empleado ingresa a su portal y ninguna URL lleva la cédula. Pendiente a futuro: un PIN por empleado en vez de la cédula.

## R0 · Subidas de archivos sin sesión — corregido (2026-12-02)

Encontrado al revisar la documentación: `POST /api/negocios/:id/logo` y `POST /api/peluqueria/empleados/:id/foto` (`server.js`) **no pedían sesión**
y aceptaban cualquier tipo de archivo conservando su extensión. Cualquiera podía cambiar el logo de cualquier negocio o la foto de cualquier
empleado, o subir un `.html` que quedaba publicado en `/uploads/` del mismo dominio y podía robar la sesión (incluida la de super admin) de quien lo abriera.

Corrección:
- El logo exige sesión de super admin o de un administrador **de ese mismo negocio**; la foto de empleado, sesión del negocio dueño del empleado.
- Esas dos y otras tres subidas que no filtraban el tipo (`routes/admin.js` foto de empleado, `routes/peluqueria.js` foto de producto, `routes/superadmin.js` logo)
  aceptan solo JPG, PNG, WEBP o GIF, y la extensión del archivo guardado sale del tipo real, no del nombre.
- `admin-peluqueria.html` ahora envía la sesión al subir la foto del empleado y avisa si falla.

Probado: sin sesión → 401; administrador de otro negocio → 403; `.html` → 400; imagen válida del propio negocio → 200.
**Pendiente en producción:** revisar si `uploads/` ya tiene archivos que no sean imágenes (ver la guía de despliegue de este arreglo).

## Resumen (antes de la limpieza)

| | Cantidad |
|---|---|
| Archivos versionados | 206 (unas 68.000 líneas de código) |
| Tablas en la base | 82 (909 columnas, 53 llaves foráneas) |
| Endpoints de API | 442 en 18 módulos |
| Páginas HTML | 53 (incluye 13 manuales) |
| Tablas sin uso real | 3 |
| Endpoints que ninguna pantalla llama | 37 (18 son de Moto Ratón, que no tiene pantalla en este repositorio) |
| Archivos sobrantes | 35 imágenes (14,5 MB) + 1 librería + 24 scripts y esquemas antiguos + 1 proyecto aparte |
| Riesgos que conviene corregir | 7 |

## Riesgos y errores encontrados

Ordenados de mayor a menor importancia. Ninguno está corregido todavía.

| # | Qué pasa | Dónde | Impacto | Propuesta |
|---|---|---|---|---|
| R1 | Los portales de peluquería y el fichaje de turno se autentican **solo con la cédula** del empleado, sin límite de intentos. En el portal por negocio, la cédula va en la URL (queda en los registros de nginx). | `routes/peluqueria.js` (`portal-negocio/*`, `portal-empleado/*`, 12 rutas), `routes/turno.js` | Quien conozca o adivine una cédula puede tomar, completar o cambiar citas, o fichar por otro empleado | Agregar `crearLimiteLogin` como en domicilios, y pasar la cédula en el cuerpo (POST) en vez de la URL. A futuro, PIN por empleado |
| R2 | En una base **nueva**, las tablas de peluquería se modifican antes de crearse: el primer arranque deja errores y hay que reiniciar para que todo quede bien | `routes/peluqueria.js` (bloque de DDL al cargar) | Afecta cualquier instalación nueva (p. ej. el ambiente de pruebas planeado) | Crear las tablas antes de las columnas, o pasarlas a `runMigrations` en `server.js` |
| R3 | En **cada reinicio** el log muestra unos 13 «DB Error: Duplicate column», porque las migraciones de peluquería y horarios no revisan si la columna ya existe | `routes/peluqueria.js`, `routes/usuarios.js` | Ruido que esconde errores reales en `pm2 logs` | Usar la misma revisión de columna que `runMigrations` |
| R4 | La tabla `sesiones` recibe una fila en cada ingreso y **nadie la lee ni la limpia** | `routes/auth.js:44` | Crece sin límite | Borrar filas vencidas a diario, o usarla para cerrar sesiones desde el super admin |
| R5 | `.env.example` está incompleto: faltan `ANTHROPIC_API_KEY` y `SMTP_*`; trae `ALLOWED_ORIGIN`, que el código no lee (CORS está abierto a `*`) | `backend/.env.example`, `server.js:45` | Una instalación nueva queda sin correo ni IA sin saber por qué | Completar la plantilla; decidir si se restringe CORS a `PUBLIC_URL` |
| R7 | El `DEPLOY_MANUAL.md` borrado mostraba como ejemplo un `JWT_SECRET` con forma de clave real (`bunnydjpos_secret_2026_…`). Sigue visible en el historial de git | historial de git | Si producción usa ese valor, cualquiera con acceso al repositorio puede fabricar sesiones válidas, incluso de super admin | Revisar `JWT_SECRET` en el `.env` del servidor; si coincide, cambiarlo por uno aleatorio largo (cierra todas las sesiones abiertas) |
| R6 | `DEPLOY_MANUAL.md` tiene la IP antigua (`34.63.16.136`); `INSTALACION_COMPLETA.md` e `INSTALACION_FASE1.md` explican PostgreSQL y los esquemas viejos de 3 fases | raíz del repositorio | Quien siga esas guías instala mal | Reemplazarlas por [flujos.md → Despliegue](flujos.md#despliegue) y una guía de instalación nueva (ver L6) |

Observaciones menores: el chat de domicilios usa `claude-haiku-4-5` (hay modelos más nuevos); Chart.js se carga en dos versiones (`@4` y `@4.4.0`);
el código conserva una rama para PostgreSQL (`DB_TYPE=pg`, dependencia `pg`) que producción no usa.

## Propuesta de limpieza

Detalle y evidencia de cada punto, tal como se propuso. Todo lo borrado queda en el historial de git y se puede recuperar.

### L1 · Imágenes sin uso (14,5 MB)

Restos de la tarjeta de cumpleaños y de los módulos hotel/ferretería/ropa, que se retiraron en los commits `32f6edb` y `319c1db`.
Ningún HTML, JS ni el backend las nombra, ni siquiera armando el nombre por partes, y la base no guarda rutas a `/img/` salvo `logo.png`.

`frontend/img/`: `Diseño_1 (1).png`, `Diseño_1 (2).png`, `Diseño_1 (3).png`, `Diseño_1 (4).png`, `Diseño_1 (4) - QR y telefono.png`,
`Emblema de brindis «La última».png`, `Marco1.jpg`…`Marco5.jpg`, `marco1-transparente.png`…`marco5-transparente.png`,
`Restaurante.png`, `Restaurante1.png`…`Restaurante7.png`, `contorno.PNG`, `contorno-azul.png`, `contorno-dorado.png`, `contorno-negro.png`,
`contorno-verde.png`, `decoracion.PNG`, `happy.jpg`, `images.jpg`, `logo-blanco.png`, `logo2.PNG`, `desktop.ini`.

Riesgo: bajo. Si alguna imagen se usa fuera de DJPOS (redes, impresos), conviene guardarla en otra carpeta antes.

### L2 · Librería de Excel sin uso (864 KB)

`frontend/js/xlsx.full.min.js`: ninguna página la carga. La exportación de inventario se arma en el servidor (`routes/inventario.js` con el paquete `xlsx`).
Riesgo: bajo.

### L3 · Tablas sin uso

| Tabla | Evidencia | Acción |
|---|---|---|
| `asistencia` | Ninguna consulta la lee ni la escribe; la asistencia real está en `horarios` (`routes/usuarios.js:540`) | Quitarla de `schema_mariadb.sql` y de `limpiar_datos_transaccionales.sql`; borrarla en producción después de un respaldo |
| `facturas_electronicas` | Se crea en `routes/clientes.js:33` y nada más la toca | **Se conserva** (decisión del 2026-12-02): reservada para la facturación electrónica con RADIAN |

Riesgo: bajo. Antes de borrarlas en producción, revisar que estén vacías.

### L4 · Scripts de una sola vez ya aplicados (21 archivos)

Todas sus columnas ya están en el esquema o en `runMigrations`. Se verificó levantando una base nueva: las 10 columnas que agregan existen.

- `backend/migrate_*.js` (17): `add_clientes_permiso`, `add_margen`, `assign_codigos`, `caja_per_user`, `cliente_depto_ciudad`, `clientes`, `empleado_numero`,
  `inventario_borrar`, `inventario_campos`, `inventario_columns`, `inventario_modulo`, `menu_categorias_modulo_varchar`, `menu_inventario`, `pagos_split`, `recetas`, `stock_min`, `unidad_compra`.
- `backend/fix_cafe_unidades.js`, `backend/fix_margen_column.js`, `backend/diag_columnas.js`, `backend/diag_recetas.js`.

⚠️ **`migrate_caja_per_user.js` es peligroso**: cambia la caja a una por cajero, y el código actual trabaja con una caja por negocio por día
(`routes/admin.js:525`). Si alguien lo corre, cambia las reglas de caja en silencio.

También `backend/test_pos.js` (22 líneas, prueba manual de julio). Riesgo: nulo; no los usa `package.json`, ni `deploy.sh`, ni el servidor.

### L5 · Esquemas SQL reemplazados

`backend/schema.sql`, `schema_fase2.sql`, `schema_fase3.sql` y `schema_bar.sql`: `schema_mariadb.sql` dice en su encabezado que «reemplaza los 3 schemas anteriores».
Se conserva `schema_mariadb.sql`, que es el que sirve para instalar. Riesgo: nulo.

### L6 · Guías de instalación desactualizadas

`INSTALACION_COMPLETA.md`, `INSTALACION_FASE1.md` y `DEPLOY_MANUAL.md` (ver R6). Propuesta: reemplazarlas por una sola `docs/instalacion.md` vigente
(MariaDB, `schema_mariadb.sql`, `.env`, PM2, nginx, `deploy.sh`) y borrarlas.

### L7 · Endpoints sin pantalla

Ninguna página del repositorio los llama. Para cada uno se revisó la ruta completa y también cuando se arma por partes (`${API}/…`).

| Grupo | Endpoints | Propuesta |
|---|---|---|
| Catálogo de módulos del super admin | `GET/POST /api/superadmin/modulos`, `PUT/DELETE /modulos/:id`, `GET/POST /negocios/:id/modulos` | Borrar si los módulos ya se manejan con los planes (`neg_planes`). **Confirmar** |
| Peluquería | `comisiones-config` (3), `ventas-empleado-hoy`, `PATCH ventas/:id/anular` (la pantalla usa `facturas/:id/anular`), `cajas/movimiento`, `cajas/historial`, `productos/:id/movimientos`, `PATCH clientes/:id/toggle` | Borrar |
| Inventario y menú | `POST /api/inventario/:id/foto`, `GET /api/inventario/:id/movimientos`, `POST /api/pos/menu/items/:id/ajustar-stock` | Borrar, o conectar a una pantalla si se quieren |
| Domicilios | `GET /api/domicilios/link/:negocioId` | Borrar |
| **Moto Ratón** | Los 18 de `/api/motoraton` + tablas `mr_conductores`, `mr_pasajeros`, `mr_viajes` (commit `739c015`, 2026-10-28) | **Decisión tuya**: si es la base de una app móvil en curso, se deja y se documenta. Si no, se retira completo (ruta, tablas, variables `MR_*`) |

### L8 · Proyecto `control-personal/`

Un backend y frontend aparte de fichaje y turnos (puerto 3002). Solo lo arranca `iniciar-todo.bat` en el PC; `deploy.sh` no lo publica y producción no lo usa.
DJPOS ya tiene el fichaje en `/turno` (`routes/turno.js`) y el horario y la nómina en el panel. Propuesta: retirarlo, y también su arranque en `iniciar-todo.bat` y `detener-todo.bat`.
**Confirmar** que no lo usa ningún cliente.

### L9 · Arreglos pequeños (no son borrados)

- `frontend/manual-domiciliario.html` existe pero ninguna pantalla lo enlaza: agregar el botón «Manual» en `domiciliario.html`, como en las otras apps.
- `legal/` tiene cada documento en `.doc`, `.html` y a veces `.md`: dejar una sola fuente por documento.

### L10 · Prototipo `djmpos-bold` (fuera de este repositorio)

`Ordena y Bold/djmpos-bold` es el primer prototipo de Bold: 154 líneas, ventas en memoria y sin base de datos, ni en git ni en producción.
`routes/bold.js` lo reemplazó por completo. Propuesta: archivarlo. Detalle en la auditoría de DAMACore.

## Trabajo pendiente fuera de `main`

No es código basura, pero conviene decidirlo para que el repositorio quede limpio:

| Rama | Estado | Fecha |
|---|---|---|
| Copia local `bunnydjpos` en `feat/tienda-en-linea` | **15 archivos con cambios sin commit** (tienda en línea, radio, `routes/tienda.js`…). Solo existen en este PC | 2026-11-13 |
| `origin/feat/autoregistro` | 1 commit sin fusionar: autorregistro con prueba gratis de 15 días | 2026-11-24 |
| `origin/feat/cobro-minimo` | 2 commits: cobro mínimo de $55.000/mes y vencimiento de contratos | 2026-11-24 |
| `origin/feat/seo`, `origin/feat/seo-landings` | 3 y 4 commits: SEO de la portada y páginas por tipo de negocio | 2026-11-24 |
| `origin/feat/radio-djmpos` | 1 commit: botón «Radio DJMPOS» | 2026-11-23 |

Recomendación: guardar en un commit los cambios de `feat/tienda-en-linea`, porque si el PC falla se pierden, y decidir rama por rama si se fusiona o se cierra.

## Recomendaciones de mantenimiento (sin borrar nada)

- **Código repetido entre administraciones**: `admin-bar.html` (6.163 líneas), `admin-restaurante.html` (5.656), `admin-minimercado.html` (4.366) y `admin-peluqueria.html` (4.017)
  repiten bloques enteros (listas de departamentos y ciudades, inventario, cobro). Moverlos poco a poco a `frontend/js/` reduce errores que se arreglan en una pantalla y quedan en otra.
- Unificar las migraciones en `server.js` (ver R2 y R3) para que una instalación nueva quede bien en el primer arranque.
- Regenerar `base-de-datos.md` y `api.md` cada vez que cambien tablas o rutas.

## Cómo se generó

1. Copia de `main` en una carpeta aparte (`git worktree`), sin tocar la copia de trabajo con cambios pendientes.
2. Base MariaDB 10.4 temporal (XAMPP, otra carpeta de datos y otro puerto): `schema_mariadb.sql` y luego dos arranques de `server.js`
   para que corran las migraciones y las tablas de cada módulo. El esquema se leyó de `information_schema`.
3. Endpoints: lectura de `app.<método>(…)` en `server.js` y `router.<método>(…)` en `routes/*.js`, con el prefijo de `app.use(…)` y la protección de `router.use(…)`.
4. Uso: búsqueda de cada tabla en las consultas (`FROM`, `JOIN`, `INSERT`, `UPDATE`, `DELETE`), de cada endpoint en `frontend/` y de cada archivo en todo el repositorio.
   Los casos dudosos se revisaron a mano.
