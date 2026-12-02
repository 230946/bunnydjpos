# Base de datos de DJPOS

> Documento generado a partir del esquema real: `schema_mariadb.sql` más las migraciones que corre `server.js` al arrancar
> y las tablas que crean las rutas. Se obtuvo levantando DJPOS contra una base MariaDB vacía (2026-12-02).
> Para regenerarlo, ver [auditoria-2026-12.md](auditoria-2026-12.md#cómo-se-generó).

- Motor: **MariaDB / MySQL** (`DB_TYPE=mysql`), zona horaria fija `-05:00` (ver `backend/db.js`).
- **82 tablas**, 909 columnas, 53 llaves foráneas declaradas.
- Llaves primarias `VARCHAR(36)` con UUID generado en Node (`uuid.v4`).
- **Multi-negocio:** casi todas las tablas tienen `negocio_id → negocios.id`. Para no saturar los diagramas, esa relación no se dibuja.
- En los diagramas, línea continua = llave foránea declarada en la base; línea punteada = relación por nombre de columna que el código respeta pero la base no obliga.

## Cómo se crea y se actualiza el esquema

```mermaid
flowchart LR
  A[schema_mariadb.sql<br/>instalación inicial] --> B[(MariaDB<br/>bunnydjpos)]
  C[server.js · runMigrations<br/>agrega columnas faltantes al arrancar] --> B
  D[routes/*.js<br/>CREATE TABLE IF NOT EXISTS<br/>al cargar cada módulo] --> B
  E[migrate_*.js / fix_*.js<br/>scripts manuales antiguos] -. obsoletos, ver auditoría .-> B
```

## Plataforma, negocios y planes

```mermaid
erDiagram
  contratos {
    varchar id PK
    varchar usuario_id FK
  }
  modulos {
    varchar id PK
    varchar nombre
  }
  negocios {
    varchar id PK
    varchar nombre
  }
  negocio_modulos {
    varchar negocio_id PK
    varchar modulo_id PK
  }
  neg_contratos {
    varchar id PK
    enum estado
  }
  neg_ordena {
    varchar negocio_id PK
  }
  neg_planes {
    int id PK
  }
  platform_log {
    bigint id PK
    varchar usuario_id FK
  }
  vitrina_config {
    varchar negocio_id PK
  }
  usuarios {
    varchar id PK
    varchar rol_id FK
  }
  modulos ||--o{ negocio_modulos : "modulo_id"
  usuarios ||..o{ contratos : "usuario_id"
  usuarios ||..o{ platform_log : "usuario_id"
```

### `contratos`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| negocio_id | varchar(36) | no |  |  |
| usuario_id | varchar(36) | no | MUL |  |
| tipo | varchar(20) | no |  | 'mixto' |
| salario_base | decimal(12,2) | no |  | 0.00 |
| valor_hora | decimal(10,2) | no |  | 0.00 |
| multiplicador_hora_extra | decimal(4,2) | no |  | 1.50 |
| fecha_inicio | date | no |  |  |
| fecha_fin | date | sí |  | NULL |
| creado | datetime | sí |  | current_timestamp() |

Relaciones: `usuario_id` → `usuarios` (implícita)

### `modulos`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| clave | varchar(50) | no | UNI |  |
| nombre | varchar(80) | no |  |  |
| descripcion | varchar(200) | sí |  | NULL |
| icono | varchar(30) | sí |  | NULL |
| orden | int(11) | no |  | 0 |

### `negocios`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| nombre | varchar(120) | no |  |  |
| tipo | varchar(30) | no |  | 'restaurante' |
| nit | varchar(30) | sí |  | NULL |
| direccion | varchar(200) | sí |  | NULL |
| ciudad | varchar(80) | sí |  | NULL |
| telefono | varchar(30) | sí |  | NULL |
| email | varchar(120) | sí |  | NULL |
| logo_url | varchar(300) | sí |  | NULL |
| activo | tinyint(1) | no |  | 1 |
| creado | timestamp | no |  | current_timestamp() |
| actualizado | timestamp | no |  | current_timestamp() |
| departamento | varchar(100) | sí |  | NULL |
| idiomas | varchar(255) | sí |  | '["es"]' |
| color_primario | varchar(20) | sí |  | NULL |
| moneda | varchar(3) | no |  | 'COP' |
| zona_horaria | varchar(50) | no |  | 'America/Bogota' |
| costo_domicilio | decimal(10,2) | no |  | 0.00 |

### `negocio_modulos`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| negocio_id | varchar(36) | no | PRI |  |
| modulo_id | varchar(36) | no | PRI |  |
| activo | tinyint(1) | no |  | 1 |
| activado_en | timestamp | no |  | current_timestamp() |

Relaciones: `modulo_id` → `modulos`

### `neg_contratos`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| negocio_id | varchar(36) | no | MUL |  |
| numero | varchar(50) | sí |  | NULL |
| tipo | enum('mensual','trimestral','semestral','anual') | sí |  | 'mensual' |
| plan | varchar(50) | sí |  | 'basic' |
| valor | decimal(10,2) | sí |  | 0.00 |
| fecha_inicio | date | no |  |  |
| fecha_fin | date | sí |  | NULL |
| estado | enum('pendiente','activo','vencido','cancelado') | sí | MUL | 'pendiente' |
| notas | text | sí |  | NULL |
| creado | datetime | sí |  | current_timestamp() |
| actualizado | datetime | sí |  | current_timestamp() |

### `neg_ordena`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| negocio_id | varchar(36) | no | PRI |  |
| url | varchar(300) | no |  |  |
| api_key | varchar(200) | no |  |  |
| actualizado | datetime | sí |  | current_timestamp() |

### `neg_planes`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | int(11) | no | PRI |  |
| negocio_id | varchar(36) | no | UNI |  |
| plan | varchar(50) | sí |  | 'free' |
| precio | decimal(10,2) | sí |  | 0.00 |
| fecha_inicio | date | sí |  | NULL |
| fecha_fin | date | sí |  | NULL |
| notas | text | sí |  | NULL |
| creado | datetime | sí |  | current_timestamp() |
| actualizado | datetime | sí |  | current_timestamp() |

### `platform_log`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | bigint(20) | no | PRI |  |
| negocio_id | varchar(36) | sí | MUL | NULL |
| negocio_nombre | varchar(200) | sí |  | NULL |
| usuario_id | varchar(36) | sí |  | NULL |
| usuario_nombre | varchar(200) | sí |  | NULL |
| accion | varchar(100) | sí |  | NULL |
| detalle | text | sí |  | NULL |
| ip | varchar(45) | sí |  | NULL |
| creado | datetime | sí | MUL | current_timestamp() |

Relaciones: `usuario_id` → `usuarios` (implícita)

### `vitrina_config`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| negocio_id | varchar(36) | no | PRI |  |
| activo | tinyint(1) | no |  | 0 |
| estilo | varchar(20) | no |  | 'claro' |
| eslogan | varchar(160) | sí |  | NULL |
| banner_url | varchar(255) | sí |  | NULL |
| horario | varchar(160) | sí |  | NULL |
| whatsapp | varchar(30) | sí |  | NULL |
| instagram | varchar(120) | sí |  | NULL |
| facebook | varchar(200) | sí |  | NULL |
| actualizado | timestamp | no |  | current_timestamp() |

## Usuarios, roles y seguridad

```mermaid
erDiagram
  password_resets {
    char token_hash PK
    varchar usuario_id FK
  }
  roles {
    varchar id PK
    varchar nombre
  }
  sesiones {
    varchar id PK
    varchar usuario_id FK
  }
  totp_respaldo {
    varchar id PK
    varchar usuario_id FK
  }
  usuarios {
    varchar id PK
    varchar rol_id FK
    varchar nombre
  }
  usuarios ||--o{ password_resets : "usuario_id"
  usuarios ||--o{ sesiones : "usuario_id"
  usuarios ||--o{ totp_respaldo : "usuario_id"
  roles ||--o{ usuarios : "rol_id"
```

### `password_resets`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| token_hash | char(64) | no | PRI |  |
| usuario_id | varchar(36) | no | MUL |  |
| creado | timestamp | no |  | current_timestamp() |
| expira | datetime | no |  |  |
| usado | datetime | sí |  | NULL |

Relaciones: `usuario_id` → `usuarios`

### `roles`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| negocio_id | varchar(36) | sí | MUL | NULL |
| nombre | varchar(60) | no |  |  |
| descripcion | varchar(200) | sí |  | NULL |
| es_sistema | tinyint(1) | no |  | 0 |
| permisos | longtext | sí |  | NULL |
| creado | timestamp | no |  | current_timestamp() |

### `sesiones` ⚠️

> **Solo se escribe al iniciar sesión; nadie la lee ni la limpia (crece sin límite).**

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| usuario_id | varchar(36) | no | MUL |  |
| token_hash | varchar(255) | no |  |  |
| dispositivo | varchar(200) | sí |  | NULL |
| ip | varchar(45) | sí |  | NULL |
| expira | timestamp | no |  | current_timestamp() |
| creado | timestamp | no |  | current_timestamp() |

Relaciones: `usuario_id` → `usuarios`

### `totp_respaldo`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| usuario_id | varchar(36) | no | MUL |  |
| code_hash | char(64) | no |  |  |
| usado | datetime | sí |  | NULL |

Relaciones: `usuario_id` → `usuarios`

### `usuarios`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| negocio_id | varchar(36) | sí | MUL | NULL |
| rol_id | varchar(36) | sí | MUL | NULL |
| nombre | varchar(120) | no |  |  |
| email | varchar(120) | no | UNI |  |
| username | varchar(60) | sí | UNI | NULL |
| password_hash | varchar(255) | no |  |  |
| es_superadmin | tinyint(1) | no |  | 0 |
| activo | tinyint(1) | no |  | 1 |
| avatar_url | varchar(300) | sí |  | NULL |
| creado | timestamp | no |  | current_timestamp() |
| actualizado | timestamp | no |  | current_timestamp() |
| sueldo_base | decimal(12,2) | sí |  | NULL |
| tarifa_hora | decimal(10,2) | sí |  | NULL |
| comision_pct | decimal(5,2) | sí |  | NULL |
| documento | varchar(30) | sí |  | NULL |
| fecha_nacimiento | date | sí |  | NULL |
| direccion | varchar(200) | sí |  | NULL |
| telefono | varchar(30) | sí |  | NULL |
| cargo | varchar(100) | sí |  | NULL |
| fecha_inicio | date | sí |  | NULL |
| tipo_contrato | varchar(50) | sí |  | NULL |
| contacto_emergencia_nombre | varchar(150) | sí |  | NULL |
| contacto_emergencia_telefono | varchar(30) | sí |  | NULL |
| multiplicador_hora_extra | decimal(4,2) | no |  | 1.50 |
| numero_empleado | int(11) | sí |  | NULL |
| es_maestro | tinyint(1) | no |  | 0 |
| totp_secret | varchar(64) | sí |  | NULL |
| totp_activo | tinyint(1) | no |  | 0 |
| totp_ultimo_paso | bigint(20) | sí |  | NULL |
| token_version | int(11) | no |  | 0 |

Relaciones: `rol_id` → `roles`

## Ventas, caja y mesas (restaurante, bar, minimercado)

```mermaid
erDiagram
  cajas {
    varchar id PK
    varchar usuario_id FK
    date fecha
    varchar estado
  }
  clientes {
    varchar id PK
    varchar nombre
  }
  comandas {
    varchar id PK
    varchar mesa_id FK
    varchar mesero_id FK
    varchar estado
  }
  comprobante_pago {
    varchar id PK
    varchar nomina_detalle_id FK
  }
  config_factura {
    varchar negocio_id PK
  }
  config_impresora {
    varchar negocio_id PK
    varchar nombre
  }
  facturas_electronicas {
    varchar id PK
    varchar venta_id FK
    enum estado
  }
  fiados {
    varchar id PK
    varchar cliente_id FK
    varchar mesa_id FK
    decimal total
    varchar estado
    varchar venta_id FK
    varchar usuario_id FK
  }
  mesas {
    varchar id PK
    varchar nombre
  }
  mesa_estado {
    varchar mesa_id PK
    varchar mesero_id FK
  }
  pedidos_cliente {
    varchar id PK
    varchar mesa_id FK
    varchar estado
    varchar comanda_id FK
  }
  ventas {
    varchar id PK
    varchar mesa_id FK
    decimal total
    varchar mesero_id FK
    varchar cajero_id FK
    varchar estado
    varchar comanda_id FK
    varchar cliente_id FK
  }
  venta_items {
    int id PK
    varchar venta_id FK
    varchar inventario_id FK
    varchar nombre
    varchar menu_item_id FK
  }
  usuarios {
    varchar id PK
    varchar rol_id FK
  }
  inventario {
    varchar id PK
    varchar proveedor_id FK
  }
  nomina_detalle {
    varchar id PK
    varchar periodo_id FK
    varchar usuario_id FK
    varchar contrato_id FK
  }
  menu_items {
    varchar id PK
    varchar categoria_id FK
    varchar inventario_id FK
  }
  usuarios ||--o{ cajas : "usuario_id"
  mesas ||--o{ comandas : "mesa_id"
  usuarios ||--o{ comandas : "mesero_id"
  mesas ||--o{ mesa_estado : "mesa_id"
  usuarios ||--o{ mesa_estado : "mesero_id"
  mesas ||--o{ pedidos_cliente : "mesa_id"
  mesas ||--o{ ventas : "mesa_id"
  usuarios ||--o{ ventas : "mesero_id"
  usuarios ||--o{ ventas : "cajero_id"
  ventas ||--o{ venta_items : "venta_id"
  inventario ||--o{ venta_items : "inventario_id"
  nomina_detalle ||..o{ comprobante_pago : "nomina_detalle_id"
  ventas ||..o{ facturas_electronicas : "venta_id"
  clientes ||..o{ fiados : "cliente_id"
  mesas ||..o{ fiados : "mesa_id"
  ventas ||..o{ fiados : "venta_id"
  usuarios ||..o{ fiados : "usuario_id"
  comandas ||..o{ pedidos_cliente : "comanda_id"
  comandas ||..o{ ventas : "comanda_id"
  clientes ||..o{ ventas : "cliente_id"
  menu_items ||..o{ venta_items : "menu_item_id"
```

### `cajas`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| negocio_id | varchar(36) | no | MUL |  |
| usuario_id | varchar(36) | sí | MUL | NULL |
| fecha | date | no |  | curdate() |
| monto_apertura | decimal(12,2) | no |  | 0.00 |
| monto_cierre | decimal(12,2) | sí |  | NULL |
| total_ventas | decimal(12,2) | no |  | 0.00 |
| total_gastos | decimal(12,2) | no |  | 0.00 |
| total_efectivo | decimal(12,2) | no |  | 0.00 |
| total_tarjeta | decimal(12,2) | no |  | 0.00 |
| total_nequi | decimal(12,2) | no |  | 0.00 |
| estado | varchar(20) | no |  | 'abierta' |
| notas | text | sí |  | NULL |
| apertura_en | timestamp | no |  | current_timestamp() |
| cierre_en | timestamp | sí |  | NULL |

Relaciones: `usuario_id` → `usuarios`

### `clientes`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| negocio_id | varchar(36) | no | MUL |  |
| nombre | varchar(120) | no |  |  |
| telefono | varchar(30) | sí |  | NULL |
| email | varchar(150) | sí |  | NULL |
| documento | varchar(40) | sí |  | NULL |
| activo | tinyint(1) | no |  | 1 |
| creado | timestamp | no |  | current_timestamp() |
| direccion | varchar(255) | sí |  | NULL |
| notas | varchar(500) | sí |  | NULL |
| departamento | varchar(80) | sí |  | NULL |
| ciudad | varchar(80) | sí |  | NULL |
| tipo_documento | varchar(20) | sí |  | NULL |

### `comandas`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| negocio_id | varchar(36) | no | MUL |  |
| mesa_id | varchar(36) | sí | MUL | NULL |
| mesa_num | int(11) | sí |  | NULL |
| mesa_nombre | varchar(60) | sí |  | NULL |
| mesero_id | varchar(36) | sí | MUL | NULL |
| items | longtext | no |  |  |
| estado | varchar(20) | no |  | 'nuevo' |
| prioridad | int(11) | no |  | 0 |
| notas | text | sí |  | NULL |
| creado | timestamp | no |  | current_timestamp() |
| actualizado | timestamp | no |  | current_timestamp() |
| tipo | varchar(20) | no |  | 'cocina' |
| es_adicion | tinyint(1) | no |  | 0 |
| pagado | decimal(10,2) | no |  | 0.00 |
| descuento | decimal(10,2) | no |  | 0.00 |

Relaciones: `mesa_id` → `mesas`, `mesero_id` → `usuarios`

### `comprobante_pago`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| nomina_detalle_id | varchar(36) | no | UNI |  |
| generado | datetime | sí |  | current_timestamp() |

Relaciones: `nomina_detalle_id` → `nomina_detalle` (implícita)

### `config_factura`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| negocio_id | varchar(36) | no | PRI |  |
| datos | longtext | no |  |  |
| actualizado | timestamp | no |  | current_timestamp() |

### `config_impresora`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| negocio_id | varchar(36) | no | PRI |  |
| tipo | varchar(30) | no |  | 'termica' |
| nombre | varchar(120) | sí |  | NULL |
| ancho_papel | int(11) | no |  | 80 |
| ip_impresora | varchar(60) | sí |  | NULL |
| puerto | int(11) | sí |  | 9100 |
| copias | int(11) | no |  | 1 |
| imprimir_logo | tinyint(1) | no |  | 1 |
| imprimir_cocina | tinyint(1) | no |  | 1 |
| actualizado | timestamp | no |  | current_timestamp() |

### `facturas_electronicas` ⚠️

> **Se crea al arrancar pero ningún código la lee ni la escribe.**

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| negocio_id | varchar(36) | no | MUL |  |
| venta_id | varchar(36) | no | MUL |  |
| proveedor | varchar(30) | no |  | 'numrot' |
| estado | enum('pendiente','enviada','aceptada','rechazada','error') | no |  | 'pendiente' |
| prefijo | varchar(10) | sí |  | NULL |
| numero | varchar(30) | sí |  | NULL |
| cufe | varchar(120) | sí |  | NULL |
| xml_url | varchar(500) | sí |  | NULL |
| pdf_url | varchar(500) | sí |  | NULL |
| qr_data | text | sí |  | NULL |
| error_mensaje | text | sí |  | NULL |
| respuesta_proveedor | longtext | sí |  | NULL |
| enviado_en | datetime | sí |  | NULL |
| creado | datetime | sí |  | current_timestamp() |

Relaciones: `venta_id` → `ventas` (implícita)

### `fiados`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| negocio_id | varchar(36) | no | MUL |  |
| cliente_id | varchar(36) | sí |  | NULL |
| cliente_nombre | varchar(120) | no |  |  |
| cliente_telefono | varchar(30) | no |  |  |
| mesa_id | varchar(36) | sí |  | NULL |
| mesa_num | varchar(20) | sí |  | NULL |
| items | longtext | no |  |  |
| subtotal | decimal(12,2) | no |  | 0.00 |
| descuento | decimal(12,2) | no |  | 0.00 |
| total | decimal(12,2) | no |  | 0.00 |
| estado | varchar(20) | no |  | 'pendiente' |
| venta_id | varchar(36) | sí |  | NULL |
| pagado_metodo | varchar(20) | sí |  | NULL |
| pagado_en | timestamp | sí |  | NULL |
| usuario_id | varchar(36) | sí |  | NULL |
| creado | timestamp | no |  | current_timestamp() |
| pagado_monto | decimal(10,2) | no |  | 0.00 |

Relaciones: `cliente_id` → `clientes` (implícita), `mesa_id` → `mesas` (implícita), `venta_id` → `ventas` (implícita), `usuario_id` → `usuarios` (implícita)

### `mesas`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| negocio_id | varchar(36) | no | MUL |  |
| numero | int(11) | no |  |  |
| nombre | varchar(60) | sí |  | NULL |
| capacidad | int(11) | no |  | 4 |
| zona | varchar(60) | sí |  | NULL |
| activa | tinyint(1) | no |  | 1 |
| creado | timestamp | no |  | current_timestamp() |

### `mesa_estado`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| mesa_id | varchar(36) | no | PRI |  |
| ocupada | tinyint(1) | no |  | 0 |
| pedido | longtext | no |  |  |
| mesero_id | varchar(36) | sí | MUL | NULL |
| actualizado | timestamp | no |  | current_timestamp() |
| sesion_token | varchar(36) | sí |  | NULL |

Relaciones: `mesa_id` → `mesas`, `mesero_id` → `usuarios`

### `pedidos_cliente`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| negocio_id | varchar(36) | no | MUL |  |
| mesa_id | varchar(36) | no | MUL |  |
| mesa_num | int(11) | sí |  | NULL |
| mesa_nombre | varchar(60) | sí |  | NULL |
| cliente_nombre | varchar(100) | sí |  | NULL |
| items | longtext | no |  |  |
| notas | text | sí |  | NULL |
| estado | varchar(20) | no |  | 'pendiente_aprobacion' |
| motivo_rechazo | varchar(255) | sí |  | NULL |
| comanda_id | varchar(36) | sí |  | NULL |
| creado | timestamp | no |  | current_timestamp() |
| actualizado | timestamp | no |  | current_timestamp() |
| cliente_celular | varchar(30) | sí |  | NULL |

Relaciones: `mesa_id` → `mesas`, `comanda_id` → `comandas` (implícita)

### `ventas`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| negocio_id | varchar(36) | no | MUL |  |
| tipo | varchar(20) | no |  | 'pos' |
| mesa_id | varchar(36) | sí | MUL | NULL |
| mesa_num | int(11) | sí |  | NULL |
| cliente_nombre | varchar(100) | sí |  | NULL |
| items | longtext | no |  |  |
| subtotal | decimal(12,2) | no |  | 0.00 |
| descuento | decimal(12,2) | no |  | 0.00 |
| iva | decimal(12,2) | no |  | 0.00 |
| total | decimal(12,2) | no |  | 0.00 |
| metodo_pago | varchar(20) | no |  | 'efectivo' |
| recibido | decimal(12,2) | no |  | 0.00 |
| cambio | decimal(12,2) | no |  | 0.00 |
| numero_factura | varchar(30) | sí |  | NULL |
| qr_data | text | sí |  | NULL |
| mesero_id | varchar(36) | sí | MUL | NULL |
| cajero_id | varchar(36) | sí | MUL | NULL |
| estado | varchar(20) | no |  | 'pagada' |
| creado | timestamp | no |  | current_timestamp() |
| comanda_id | varchar(36) | sí |  | NULL |
| monto_efectivo | decimal(10,2) | no |  | 0.00 |
| monto_tarjeta | decimal(10,2) | no |  | 0.00 |
| monto_nequi | decimal(10,2) | no |  | 0.00 |
| anulado_en | timestamp | sí |  | NULL |
| anulado_por | varchar(36) | sí |  | NULL |
| motivo_anulacion | varchar(255) | sí |  | NULL |
| evidencia_pago_url | varchar(300) | sí |  | NULL |
| evidencia_confirmada_en | datetime | sí |  | NULL |
| evidencia_confirmada_por | varchar(36) | sí |  | NULL |
| cliente_id | varchar(36) | sí |  | NULL |

Relaciones: `mesa_id` → `mesas`, `mesero_id` → `usuarios`, `cajero_id` → `usuarios`, `comanda_id` → `comandas` (implícita), `cliente_id` → `clientes` (implícita)

### `venta_items`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | int(11) | no | PRI |  |
| venta_id | varchar(36) | no | MUL |  |
| negocio_id | varchar(36) | no | MUL |  |
| inventario_id | varchar(36) | sí | MUL | NULL |
| nombre | varchar(120) | no |  |  |
| cantidad | decimal(12,3) | no |  | 1.000 |
| precio_unit | decimal(12,2) | no |  | 0.00 |
| subtotal_item | decimal(12,2) | no |  | 0.00 |
| creado | timestamp | no |  | current_timestamp() |
| menu_item_id | varchar(36) | sí | MUL | NULL |

Relaciones: `venta_id` → `ventas`, `inventario_id` → `inventario`, `menu_item_id` → `menu_items` (implícita)

## Menú, inventario, compras y gastos

```mermaid
erDiagram
  gastos {
    varchar id PK
    varchar categoria_id FK
    varchar usuario_id FK
    date fecha
    varchar proveedor_id FK
  }
  gasto_categorias {
    varchar id PK
    varchar nombre
  }
  inventario {
    varchar id PK
    varchar nombre
    varchar proveedor_id FK
  }
  inventario_movimientos {
    int id PK
    varchar inventario_id FK
    varchar usuario_id FK
  }
  menu_categorias {
    varchar id PK
    varchar nombre
  }
  menu_items {
    varchar id PK
    varchar categoria_id FK
    varchar nombre
    varchar inventario_id FK
  }
  menu_item_recetas {
    int id PK
    varchar menu_item_id FK
    varchar inventario_id FK
  }
  pedidos_proveedor {
    varchar id PK
    varchar proveedor_id FK
    varchar usuario_id FK
    varchar estado
    decimal total
    varchar gasto_id FK
  }
  proveedores {
    varchar id PK
    varchar nombre
  }
  usuarios {
    varchar id PK
    varchar rol_id FK
  }
  gasto_categorias ||--o{ gastos : "categoria_id"
  usuarios ||--o{ gastos : "usuario_id"
  proveedores ||--o{ inventario : "proveedor_id"
  inventario ||--o{ inventario_movimientos : "inventario_id"
  usuarios ||--o{ inventario_movimientos : "usuario_id"
  menu_categorias ||--o{ menu_items : "categoria_id"
  menu_items ||--o{ menu_item_recetas : "menu_item_id"
  inventario ||--o{ menu_item_recetas : "inventario_id"
  proveedores ||--o{ pedidos_proveedor : "proveedor_id"
  usuarios ||--o{ pedidos_proveedor : "usuario_id"
  proveedores ||..o{ gastos : "proveedor_id"
  inventario ||..o{ menu_items : "inventario_id"
  gastos ||..o{ pedidos_proveedor : "gasto_id"
```

### `gastos`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| negocio_id | varchar(36) | no | MUL |  |
| categoria_id | varchar(36) | sí | MUL | NULL |
| usuario_id | varchar(36) | sí | MUL | NULL |
| descripcion | varchar(200) | no |  |  |
| monto | decimal(12,2) | no |  | 0.00 |
| metodo_pago | varchar(20) | no |  | 'efectivo' |
| comprobante | varchar(300) | sí |  | NULL |
| fecha | date | no |  | curdate() |
| creado | timestamp | no |  | current_timestamp() |
| proveedor_id | varchar(36) | sí |  | NULL |
| pagado_en | datetime | sí |  | NULL |
| pagado_metodo | varchar(20) | sí |  | NULL |
| pagado_monto | decimal(10,2) | no |  | 0.00 |

Relaciones: `categoria_id` → `gasto_categorias`, `usuario_id` → `usuarios`, `proveedor_id` → `proveedores` (implícita)

### `gasto_categorias`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| negocio_id | varchar(36) | no | MUL |  |
| nombre | varchar(80) | no |  |  |
| color | varchar(20) | sí |  | '#378ADD' |
| creado | timestamp | no |  | current_timestamp() |

### `inventario`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| negocio_id | varchar(36) | no | MUL |  |
| codigo | varchar(60) | sí |  | NULL |
| nombre | varchar(120) | no |  |  |
| categoria | varchar(80) | no |  | 'General' |
| stock | decimal(12,3) | no |  | 0.000 |
| stock_min | decimal(12,3) | no |  | 0.000 |
| stock_max | decimal(12,3) | sí |  | NULL |
| unidad | varchar(20) | no |  | 'unidades' |
| costo | decimal(12,2) | no |  | 0.00 |
| precio_venta | decimal(12,2) | no |  | 0.00 |
| proveedor_id | varchar(36) | sí | MUL | NULL |
| foto_url | varchar(300) | sí |  | NULL |
| es_producto | tinyint(1) | no |  | 0 |
| activo | tinyint(1) | no |  | 1 |
| creado | timestamp | no |  | current_timestamp() |
| actualizado | timestamp | no |  | current_timestamp() |
| iva_pct | decimal(5,2) | no |  | 0.00 |
| codigo_barras | varchar(50) | sí |  | NULL |
| modulo | varchar(30) | no |  | 'restaurante' |
| unidad_compra | varchar(30) | sí |  | NULL |
| descripcion | varchar(300) | sí |  | NULL |
| margen | decimal(6,2) | sí |  | NULL |
| es_paquete | tinyint(1) | no |  | 0 |
| cantidad_paquete | int(11) | sí |  | NULL |

Relaciones: `proveedor_id` → `proveedores`

### `inventario_movimientos`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | int(11) | no | PRI |  |
| inventario_id | varchar(36) | no | MUL |  |
| negocio_id | varchar(36) | no | MUL |  |
| tipo | varchar(20) | no |  |  |
| cantidad | decimal(12,3) | no |  |  |
| stock_antes | decimal(12,3) | no |  | 0.000 |
| stock_despues | decimal(12,3) | no |  | 0.000 |
| referencia | varchar(100) | sí |  | NULL |
| nota | varchar(200) | sí |  | NULL |
| usuario_id | varchar(36) | sí | MUL | NULL |
| creado | timestamp | no |  | current_timestamp() |

Relaciones: `inventario_id` → `inventario`, `usuario_id` → `usuarios`

### `menu_categorias`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| negocio_id | varchar(36) | no | MUL |  |
| nombre | varchar(80) | no |  |  |
| descripcion | varchar(200) | sí |  | NULL |
| icono | varchar(10) | sí |  | NULL |
| orden | int(11) | no |  | 0 |
| activa | tinyint(1) | no |  | 1 |
| creado | timestamp | no |  | current_timestamp() |
| participacion_pct | decimal(5,2) | no |  | 0.00 |

### `menu_items`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| negocio_id | varchar(36) | no | MUL |  |
| categoria_id | varchar(36) | sí | MUL | NULL |
| nombre | varchar(120) | no |  |  |
| descripcion | varchar(300) | sí |  | NULL |
| precio | decimal(12,2) | no |  | 0.00 |
| foto_url | varchar(300) | sí |  | NULL |
| emoji | varchar(10) | sí |  | '🍽️' |
| disponible | tinyint(1) | no |  | 1 |
| tiempo_prep | int(11) | sí |  | 15 |
| orden | int(11) | no |  | 0 |
| creado | timestamp | no |  | current_timestamp() |
| nombre_zh | varchar(200) | sí |  | NULL |
| descripcion_zh | text | sí |  | NULL |
| promo_activo | tinyint(1) | no |  | 0 |
| promo_precio | decimal(10,2) | sí |  | NULL |
| promo_desde | date | sí |  | NULL |
| promo_hasta | date | sí |  | NULL |
| destacado | tinyint(1) | no |  | 0 |
| destacado_texto | varchar(100) | sí |  | NULL |
| favorito | tinyint(1) | no |  | 0 |
| inventario_id | varchar(36) | sí |  | NULL |
| stock | decimal(12,3) | sí |  | NULL |
| stock_min | decimal(12,3) | no |  | 0.000 |

Relaciones: `categoria_id` → `menu_categorias`, `inventario_id` → `inventario` (implícita)

### `menu_item_recetas`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | int(11) | no | PRI |  |
| menu_item_id | varchar(36) | no | MUL |  |
| negocio_id | varchar(36) | no | MUL |  |
| inventario_id | varchar(36) | no | MUL |  |
| cantidad | decimal(12,3) | no |  | 1.000 |

Relaciones: `menu_item_id` → `menu_items`, `inventario_id` → `inventario`

### `pedidos_proveedor`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| negocio_id | varchar(36) | no | MUL |  |
| proveedor_id | varchar(36) | no | MUL |  |
| usuario_id | varchar(36) | sí | MUL | NULL |
| estado | varchar(20) | no |  | 'pendiente' |
| items | longtext | no |  |  |
| total | decimal(12,2) | no |  | 0.00 |
| notas | text | sí |  | NULL |
| fecha_pedido | date | no |  | curdate() |
| fecha_entrega | date | sí |  | NULL |
| creado | timestamp | no |  | current_timestamp() |
| gasto_id | varchar(36) | sí |  | NULL |

Relaciones: `proveedor_id` → `proveedores`, `usuario_id` → `usuarios`, `gasto_id` → `gastos` (implícita)

### `proveedores`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| negocio_id | varchar(36) | no | MUL |  |
| nombre | varchar(120) | no |  |  |
| nit | varchar(30) | sí |  | NULL |
| contacto | varchar(100) | sí |  | NULL |
| telefono | varchar(30) | sí |  | NULL |
| email | varchar(120) | sí |  | NULL |
| direccion | varchar(200) | sí |  | NULL |
| ciudad | varchar(80) | sí |  | NULL |
| activo | tinyint(1) | no |  | 1 |
| notas | text | sí |  | NULL |
| creado | timestamp | no |  | current_timestamp() |
| catalogo_url | varchar(300) | sí |  | NULL |

## Personal, turnos y nómina

```mermaid
erDiagram
  asistencia {
    varchar id PK
    varchar usuario_id FK
  }
  empleados {
    varchar id PK
    varchar nombre
  }
  horarios {
    varchar id PK
    varchar usuario_id FK
    varchar empleado_pel_id FK
    date fecha
  }
  nomina_ajustes {
    varchar id PK
    varchar usuario_id FK
  }
  nomina_detalle {
    varchar id PK
    varchar periodo_id FK
    varchar usuario_id FK
    varchar contrato_id FK
  }
  periodos_nomina {
    varchar id PK
    enum estado
  }
  usuarios {
    varchar id PK
    varchar rol_id FK
  }
  contratos {
    varchar id PK
    varchar usuario_id FK
  }
  usuarios ||--o{ asistencia : "usuario_id"
  usuarios ||..o{ horarios : "usuario_id"
  usuarios ||..o{ nomina_ajustes : "usuario_id"
  usuarios ||..o{ nomina_detalle : "usuario_id"
  contratos ||..o{ nomina_detalle : "contrato_id"
```

### `asistencia` ⚠️

> **No se usa: la asistencia real está en `horarios` (fichaje de turno).**

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| usuario_id | varchar(36) | no | MUL |  |
| negocio_id | varchar(36) | no | MUL |  |
| entrada | timestamp | no |  | current_timestamp() |
| salida | timestamp | sí |  | NULL |
| nota | varchar(200) | sí |  | NULL |

Relaciones: `usuario_id` → `usuarios`

### `empleados`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| negocio_id | varchar(36) | no | MUL |  |
| nombre | varchar(100) | no |  |  |
| documento | varchar(30) | no |  |  |
| celular | varchar(30) | no |  |  |
| rol | varchar(30) | no |  | 'domiciliario' |
| activo | tinyint(1) | sí |  | 1 |
| token | varchar(80) | no | UNI |  |
| lat | decimal(10,7) | sí |  | NULL |
| lng | decimal(10,7) | sí |  | NULL |
| gps_at | timestamp | sí |  | NULL |
| foto_url | varchar(300) | sí |  | NULL |
| vehiculo | varchar(20) | sí |  | NULL |
| placa | varchar(20) | sí |  | NULL |
| color_vehiculo | varchar(40) | sí |  | NULL |
| created_at | timestamp | no |  | current_timestamp() |
| pin_hash | varchar(100) | sí |  | NULL |

### `horarios`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| usuario_id | varchar(36) | sí | MUL | NULL |
| negocio_id | varchar(36) | no | MUL |  |
| dia_semana | int(11) | no |  |  |
| hora_entrada | time | sí |  | NULL |
| hora_salida | time | sí |  | NULL |
| activo | tinyint(1) | no |  | 1 |
| creado | timestamp | no |  | current_timestamp() |
| empleado_pel_id | varchar(36) | sí |  | NULL |
| fecha | date | sí |  | NULL |
| es_libre | tinyint(1) | no |  | 0 |
| especial | tinyint(1) | no |  | 0 |

Relaciones: `usuario_id` → `usuarios` (implícita)

### `nomina_ajustes`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| negocio_id | varchar(36) | no | MUL |  |
| usuario_id | varchar(36) | no | MUL |  |
| periodo | varchar(7) | no |  |  |
| tipo | enum('bonificacion','descuento') | no |  |  |
| concepto | varchar(150) | no |  |  |
| monto | decimal(12,2) | no |  |  |
| creado | datetime | sí |  | current_timestamp() |

Relaciones: `usuario_id` → `usuarios` (implícita)

### `nomina_detalle`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| periodo_id | varchar(36) | no | MUL |  |
| negocio_id | varchar(36) | no |  |  |
| usuario_id | varchar(36) | no | MUL |  |
| contrato_id | varchar(36) | sí |  | NULL |
| horas_trabajadas | decimal(8,2) | no |  | 0.00 |
| horas_extra | decimal(8,2) | no |  | 0.00 |
| sueldo_base | decimal(12,2) | no |  | 0.00 |
| tarifa_hora | decimal(10,2) | no |  | 0.00 |
| pago_horas | decimal(12,2) | no |  | 0.00 |
| bonificaciones | decimal(12,2) | no |  | 0.00 |
| total_deducciones | decimal(12,2) | no |  | 0.00 |
| neto_pagar | decimal(12,2) | no |  | 0.00 |
| aprobado | tinyint(1) | no |  | 0 |
| creado | datetime | sí |  | current_timestamp() |

Relaciones: `usuario_id` → `usuarios` (implícita), `contrato_id` → `contratos` (implícita)

### `periodos_nomina`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| negocio_id | varchar(36) | no | MUL |  |
| periodo | varchar(7) | no |  |  |
| estado | enum('abierto','calculado','aprobado','pagado') | no |  | 'abierto' |
| calculado | datetime | sí |  | NULL |
| aprobado | datetime | sí |  | NULL |
| pagado | datetime | sí |  | NULL |
| creado | datetime | sí |  | current_timestamp() |

## Peluquería y spa

```mermaid
erDiagram
  pel_cajas {
    varchar id PK
    enum estado
  }
  pel_categorias_producto {
    varchar id PK
    varchar nombre
  }
  pel_categorias_servicio {
    varchar id PK
    varchar nombre
  }
  pel_citas {
    varchar id PK
    varchar cliente_id FK
    varchar empleado_id FK
    varchar estado
    varchar venta_id FK
    varchar servicio_id FK
  }
  pel_cita_detalle {
    varchar id PK
    varchar cita_id FK
    varchar servicio_id FK
    varchar nombre
    varchar empleado_id FK
  }
  pel_clientes {
    varchar id PK
    varchar nombre
  }
  pel_cliente_paquetes {
    varchar id PK
    varchar cliente_id FK
    varchar paquete_id FK
    varchar venta_id FK
    enum estado
  }
  pel_cliente_paquete_saldo {
    varchar id PK
    varchar cliente_paquete_id FK
    varchar servicio_id FK
  }
  pel_comisiones_config {
    varchar id PK
    varchar empleado_id FK
    varchar servicio_id FK
  }
  pel_comision_detalle {
    varchar id PK
    varchar venta_detalle_id FK
    varchar empleado_id FK
    enum estado
  }
  pel_empleados {
    varchar id PK
    varchar nombre
    varchar categoria_id FK
  }
  pel_movimientos_caja {
    varchar id PK
    varchar caja_id FK
    varchar usuario_id FK
  }
  pel_movimientos_inv {
    varchar id PK
    varchar producto_id FK
    varchar referencia_id FK
    varchar usuario_id FK
  }
  pel_nomina_pagos {
    varchar id PK
    varchar empleado_id FK
  }
  pel_paquetes {
    varchar id PK
    varchar nombre
  }
  pel_paquete_servicios {
    varchar id PK
    varchar paquete_id FK
    varchar servicio_id FK
  }
  pel_pausas_turno {
    varchar id PK
    varchar empleado_id FK
  }
  pel_pedidos_proveedor {
    varchar id PK
    varchar proveedor_id FK
    varchar usuario_id FK
    decimal total
    varchar estado
  }
  pel_productos {
    varchar id PK
    varchar categoria_id FK
    varchar proveedor_id FK
    varchar nombre
  }
  pel_proveedores {
    varchar id PK
    varchar nombre
  }
  pel_servicios {
    varchar id PK
    varchar categoria_id FK
    varchar nombre
  }
  pel_ventas {
    varchar id PK
    varchar caja_id FK
    varchar cliente_id FK
    varchar empleado_id FK
    varchar usuario_id FK
    datetime fecha
    decimal total
    enum estado
  }
  pel_venta_detalle {
    varchar id PK
    varchar venta_id FK
    varchar ref_id FK
    varchar empleado_id FK
    varchar cliente_paquete_id FK
  }
  pel_venta_pagos {
    varchar id PK
    varchar venta_id FK
  }
  usuarios {
    varchar id PK
    varchar rol_id FK
  }
  pel_clientes ||..o{ pel_citas : "cliente_id"
  pel_empleados ||..o{ pel_citas : "empleado_id"
  pel_ventas ||..o{ pel_citas : "venta_id"
  pel_servicios ||..o{ pel_citas : "servicio_id"
  pel_citas ||..o{ pel_cita_detalle : "cita_id"
  pel_servicios ||..o{ pel_cita_detalle : "servicio_id"
  pel_empleados ||..o{ pel_cita_detalle : "empleado_id"
  pel_clientes ||..o{ pel_cliente_paquetes : "cliente_id"
  pel_paquetes ||..o{ pel_cliente_paquetes : "paquete_id"
  pel_ventas ||..o{ pel_cliente_paquetes : "venta_id"
  pel_cliente_paquetes ||..o{ pel_cliente_paquete_saldo : "cliente_paquete_id"
  pel_servicios ||..o{ pel_cliente_paquete_saldo : "servicio_id"
  pel_empleados ||..o{ pel_comisiones_config : "empleado_id"
  pel_servicios ||..o{ pel_comisiones_config : "servicio_id"
  pel_venta_detalle ||..o{ pel_comision_detalle : "venta_detalle_id"
  pel_empleados ||..o{ pel_comision_detalle : "empleado_id"
  pel_cajas ||..o{ pel_movimientos_caja : "caja_id"
  usuarios ||..o{ pel_movimientos_caja : "usuario_id"
  pel_productos ||..o{ pel_movimientos_inv : "producto_id"
  usuarios ||..o{ pel_movimientos_inv : "usuario_id"
  pel_empleados ||..o{ pel_nomina_pagos : "empleado_id"
  pel_paquetes ||..o{ pel_paquete_servicios : "paquete_id"
  pel_servicios ||..o{ pel_paquete_servicios : "servicio_id"
  pel_empleados ||..o{ pel_pausas_turno : "empleado_id"
  pel_proveedores ||..o{ pel_pedidos_proveedor : "proveedor_id"
  usuarios ||..o{ pel_pedidos_proveedor : "usuario_id"
  pel_proveedores ||..o{ pel_productos : "proveedor_id"
  pel_cajas ||..o{ pel_ventas : "caja_id"
  pel_clientes ||..o{ pel_ventas : "cliente_id"
  pel_empleados ||..o{ pel_ventas : "empleado_id"
  usuarios ||..o{ pel_ventas : "usuario_id"
  pel_ventas ||..o{ pel_venta_detalle : "venta_id"
  pel_empleados ||..o{ pel_venta_detalle : "empleado_id"
  pel_cliente_paquetes ||..o{ pel_venta_detalle : "cliente_paquete_id"
  pel_ventas ||..o{ pel_venta_pagos : "venta_id"
```

### `pel_cajas`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| negocio_id | varchar(36) | no | MUL |  |
| usuario_apertura | varchar(36) | no |  |  |
| usuario_cierre | varchar(36) | sí |  | NULL |
| fecha_apertura | datetime | no |  |  |
| fecha_cierre | datetime | sí |  | NULL |
| monto_inicial | decimal(12,2) | no |  | 0.00 |
| monto_final_real | decimal(12,2) | sí |  | NULL |
| monto_final_calc | decimal(12,2) | sí |  | NULL |
| diferencia | decimal(12,2) | sí |  | NULL |
| estado | enum('abierta','cerrada') | no |  | 'abierta' |
| observaciones | text | sí |  | NULL |

### `pel_categorias_producto`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| negocio_id | varchar(36) | no | MUL |  |
| nombre | varchar(80) | no |  |  |

### `pel_categorias_servicio`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| negocio_id | varchar(36) | no | MUL |  |
| nombre | varchar(80) | no |  |  |

### `pel_citas`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| negocio_id | varchar(36) | no | MUL |  |
| cliente_id | varchar(36) | sí |  | NULL |
| cliente_nombre | varchar(120) | no |  |  |
| cliente_tel | varchar(30) | sí |  | NULL |
| empleado_id | varchar(36) | sí |  | NULL |
| empleado_nombre | varchar(80) | sí |  | NULL |
| fecha_hora | datetime | no |  |  |
| duracion_min | int(11) | no |  | 30 |
| estado | varchar(20) | no |  | 'Pendiente' |
| notas | text | sí |  | NULL |
| venta_id | varchar(36) | sí |  | NULL |
| precio | decimal(12,2) | no |  | 0.00 |
| metodo_pago | varchar(30) | sí |  | NULL |
| servicio_id | varchar(36) | sí |  | NULL |
| servicio_nombre | varchar(120) | sí |  | NULL |
| creado | datetime | sí |  | current_timestamp() |

Relaciones: `cliente_id` → `pel_clientes` (implícita), `empleado_id` → `pel_empleados` (implícita), `venta_id` → `pel_ventas` (implícita), `servicio_id` → `pel_servicios` (implícita)

### `pel_cita_detalle`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| cita_id | varchar(36) | no | MUL |  |
| servicio_id | varchar(36) | no |  |  |
| nombre | varchar(120) | no |  |  |
| precio | decimal(12,2) | no |  | 0.00 |
| empleado_id | varchar(36) | sí |  | NULL |
| empleado_nombre | varchar(80) | sí |  | NULL |
| completado | tinyint(1) | no |  | 0 |
| completado_at | datetime | sí |  | NULL |

Relaciones: `cita_id` → `pel_citas` (implícita), `servicio_id` → `pel_servicios` (implícita), `empleado_id` → `pel_empleados` (implícita)

### `pel_clientes`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| negocio_id | varchar(36) | no | MUL |  |
| nombre | varchar(100) | no | MUL |  |
| apellido | varchar(100) | sí |  | NULL |
| telefono | varchar(30) | sí | MUL | NULL |
| email | varchar(150) | sí |  | NULL |
| fecha_nacimiento | date | sí |  | NULL |
| notas | text | sí |  | NULL |
| activo | tinyint(1) | no |  | 1 |
| creado | datetime | sí |  | current_timestamp() |

### `pel_cliente_paquetes`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| negocio_id | varchar(36) | no | MUL |  |
| cliente_id | varchar(36) | no |  |  |
| paquete_id | varchar(36) | no |  |  |
| venta_id | varchar(36) | sí |  | NULL |
| fecha_compra | datetime | sí |  | current_timestamp() |
| fecha_vencimiento | date | no |  |  |
| estado | enum('activo','agotado','vencido','cancelado') | no |  | 'activo' |

Relaciones: `cliente_id` → `pel_clientes` (implícita), `paquete_id` → `pel_paquetes` (implícita), `venta_id` → `pel_ventas` (implícita)

### `pel_cliente_paquete_saldo`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| cliente_paquete_id | varchar(36) | no | MUL |  |
| servicio_id | varchar(36) | no |  |  |
| cantidad_total | int(11) | no |  | 0 |
| cantidad_usada | int(11) | no |  | 0 |

Relaciones: `cliente_paquete_id` → `pel_cliente_paquetes` (implícita), `servicio_id` → `pel_servicios` (implícita)

### `pel_comisiones_config`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| negocio_id | varchar(36) | no | MUL |  |
| empleado_id | varchar(36) | no |  |  |
| servicio_id | varchar(36) | sí |  | NULL |
| pct_comision | decimal(5,2) | no |  | 0.00 |

Relaciones: `empleado_id` → `pel_empleados` (implícita), `servicio_id` → `pel_servicios` (implícita)

### `pel_comision_detalle`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| negocio_id | varchar(36) | no | MUL |  |
| venta_detalle_id | varchar(36) | no |  |  |
| empleado_id | varchar(36) | no |  |  |
| base_calculo | decimal(12,2) | no |  |  |
| pct_aplicado | decimal(5,2) | sí |  | NULL |
| monto_comision | decimal(12,2) | no |  |  |
| estado | enum('pendiente','pagada') | no |  | 'pendiente' |
| fecha_pago | datetime | sí |  | NULL |

Relaciones: `venta_detalle_id` → `pel_venta_detalle` (implícita), `empleado_id` → `pel_empleados` (implícita)

### `pel_empleados`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| negocio_id | varchar(36) | no | MUL |  |
| nombre | varchar(120) | no |  |  |
| apellido | varchar(100) | sí |  | NULL |
| cedula | varchar(30) | sí |  | NULL |
| cargo | varchar(50) | sí |  | NULL |
| especialidad | varchar(100) | sí |  | NULL |
| telefono | varchar(30) | sí |  | NULL |
| email | varchar(150) | sí |  | NULL |
| tipo_comision | enum('porcentaje','fijo','ninguna') | no |  | 'ninguna' |
| pct_comision | decimal(5,2) | no |  | 0.00 |
| monto_comision | decimal(10,2) | no |  | 0.00 |
| pct_comision_producto | decimal(5,2) | no |  | 0.00 |
| activo | tinyint(1) | no |  | 1 |
| creado | datetime | sí |  | current_timestamp() |
| sueldo_base | decimal(12,2) | sí |  | NULL |
| tarifa_hora | decimal(10,2) | sí |  | NULL |
| foto_url | varchar(300) | sí |  | NULL |
| categoria_id | varchar(36) | sí |  | NULL |

### `pel_movimientos_caja`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| negocio_id | varchar(36) | no |  |  |
| caja_id | varchar(36) | no | MUL |  |
| tipo | enum('ingreso','egreso') | no |  |  |
| concepto | varchar(150) | no |  |  |
| monto | decimal(12,2) | no |  |  |
| usuario_id | varchar(36) | sí |  | NULL |
| creado | datetime | sí |  | current_timestamp() |

Relaciones: `caja_id` → `pel_cajas` (implícita), `usuario_id` → `usuarios` (implícita)

### `pel_movimientos_inv`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| negocio_id | varchar(36) | no | MUL |  |
| producto_id | varchar(36) | no |  |  |
| tipo | enum('entrada','salida_venta','ajuste','devolucion','merma') | no |  |  |
| cantidad | int(11) | no |  |  |
| referencia_id | varchar(36) | sí |  | NULL |
| motivo | varchar(255) | sí |  | NULL |
| usuario_id | varchar(36) | sí |  | NULL |
| creado | datetime | sí |  | current_timestamp() |

Relaciones: `producto_id` → `pel_productos` (implícita), `usuario_id` → `usuarios` (implícita)

### `pel_nomina_pagos`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| negocio_id | varchar(36) | no | MUL |  |
| empleado_id | varchar(36) | no |  |  |
| desde | date | no |  |  |
| hasta | date | no |  |  |
| dias_trabajados | int(11) | no |  | 0 |
| horas_netas | decimal(8,2) | no |  | 0.00 |
| pago_sueldo | decimal(12,2) | no |  | 0.00 |
| pago_tarifa | decimal(12,2) | no |  | 0.00 |
| comision_pagada | decimal(12,2) | no |  | 0.00 |
| total_pagado | decimal(12,2) | no |  | 0.00 |
| fecha_pago | datetime | sí |  | current_timestamp() |

Relaciones: `empleado_id` → `pel_empleados` (implícita)

### `pel_paquetes`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| negocio_id | varchar(36) | no | MUL |  |
| nombre | varchar(120) | no |  |  |
| descripcion | varchar(255) | sí |  | NULL |
| precio | decimal(12,2) | no |  | 0.00 |
| tipo | enum('sesiones','tiempo_ilimitado') | no |  | 'sesiones' |
| vigencia_dias | int(11) | no |  | 30 |
| activo | tinyint(1) | no |  | 1 |
| creado | datetime | sí |  | current_timestamp() |

### `pel_paquete_servicios`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| paquete_id | varchar(36) | no | MUL |  |
| servicio_id | varchar(36) | no |  |  |
| cantidad_incluida | int(11) | no |  | 1 |

Relaciones: `paquete_id` → `pel_paquetes` (implícita), `servicio_id` → `pel_servicios` (implícita)

### `pel_pausas_turno`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| empleado_id | varchar(36) | no | MUL |  |
| negocio_id | varchar(36) | no |  |  |
| motivo | varchar(80) | no |  | 'Descanso' |
| inicio | datetime | no |  | current_timestamp() |
| fin | datetime | sí |  | NULL |

Relaciones: `empleado_id` → `pel_empleados` (implícita)

### `pel_pedidos_proveedor`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| negocio_id | varchar(36) | no | MUL |  |
| proveedor_id | varchar(36) | no |  |  |
| usuario_id | varchar(36) | sí |  | NULL |
| items | longtext | sí |  | NULL |
| total | decimal(12,2) | no |  | 0.00 |
| notas | text | sí |  | NULL |
| estado | varchar(20) | no |  | 'pendiente' |
| fecha_entrega | date | sí |  | NULL |
| creado | datetime | sí |  | current_timestamp() |

Relaciones: `proveedor_id` → `pel_proveedores` (implícita), `usuario_id` → `usuarios` (implícita)

### `pel_productos`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| negocio_id | varchar(36) | no | MUL |  |
| categoria_id | varchar(36) | sí |  | NULL |
| proveedor_id | varchar(36) | sí |  | NULL |
| sku | varchar(50) | sí |  | NULL |
| nombre | varchar(150) | no | MUL |  |
| descripcion | varchar(255) | sí |  | NULL |
| precio_costo | decimal(12,2) | no |  | 0.00 |
| precio_venta | decimal(12,2) | no |  | 0.00 |
| stock_actual | int(11) | no |  | 0 |
| stock_minimo | int(11) | no |  | 0 |
| unidad | varchar(20) | no |  | 'unidad' |
| activo | tinyint(1) | no |  | 1 |
| creado | datetime | sí |  | current_timestamp() |
| en_venta | tinyint(1) | no |  | 0 |
| iva_pct | decimal(5,2) | no |  | 0.00 |
| es_paquete | tinyint(1) | no |  | 0 |
| cantidad_paquete | int(11) | sí |  | NULL |
| imagen_url | varchar(300) | sí |  | NULL |
| codigo_barras | varchar(50) | sí |  | NULL |

Relaciones: `proveedor_id` → `pel_proveedores` (implícita)

### `pel_proveedores`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| negocio_id | varchar(36) | no | MUL |  |
| nombre | varchar(150) | no |  |  |
| telefono | varchar(30) | sí |  | NULL |
| email | varchar(150) | sí |  | NULL |
| activo | tinyint(1) | no |  | 1 |
| creado | datetime | sí |  | current_timestamp() |

### `pel_servicios`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| negocio_id | varchar(36) | no | MUL |  |
| categoria_id | varchar(36) | sí |  | NULL |
| nombre | varchar(120) | no |  |  |
| descripcion | text | sí |  | NULL |
| precio | decimal(12,2) | no |  | 0.00 |
| duracion_min | int(11) | no |  | 30 |
| activo | tinyint(1) | no |  | 1 |
| creado | datetime | sí |  | current_timestamp() |

### `pel_ventas`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| negocio_id | varchar(36) | no | MUL |  |
| caja_id | varchar(36) | sí |  | NULL |
| cliente_id | varchar(36) | sí |  | NULL |
| empleado_id | varchar(36) | sí |  | NULL |
| usuario_id | varchar(36) | sí |  | NULL |
| fecha | datetime | sí |  | current_timestamp() |
| subtotal | decimal(12,2) | no |  | 0.00 |
| descuento | decimal(12,2) | no |  | 0.00 |
| total | decimal(12,2) | no |  | 0.00 |
| estado | enum('completada','anulada') | no |  | 'completada' |
| notas | text | sí |  | NULL |
| anulado_en | datetime | sí |  | NULL |
| anulado_por | varchar(36) | sí |  | NULL |
| motivo_anulacion | varchar(255) | sí |  | NULL |
| numero_factura | int(11) | sí |  | NULL |
| evidencia_pago_url | varchar(300) | sí |  | NULL |
| evidencia_confirmada_en | datetime | sí |  | NULL |
| evidencia_confirmada_por | varchar(36) | sí |  | NULL |

Relaciones: `caja_id` → `pel_cajas` (implícita), `cliente_id` → `pel_clientes` (implícita), `empleado_id` → `pel_empleados` (implícita), `usuario_id` → `usuarios` (implícita)

### `pel_venta_detalle`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| venta_id | varchar(36) | no | MUL |  |
| tipo_item | enum('servicio','producto','paquete') | no |  | 'servicio' |
| ref_id | varchar(36) | sí |  | NULL |
| empleado_id | varchar(36) | sí |  | NULL |
| cliente_paquete_id | varchar(36) | sí |  | NULL |
| descripcion | varchar(150) | no |  |  |
| cantidad | decimal(10,2) | no |  | 1.00 |
| precio_unitario | decimal(12,2) | no |  |  |
| descuento | decimal(12,2) | no |  | 0.00 |
| subtotal | decimal(12,2) | no |  |  |
| iva_pct | decimal(5,2) | no |  | 0.00 |

Relaciones: `venta_id` → `pel_ventas` (implícita), `empleado_id` → `pel_empleados` (implícita), `cliente_paquete_id` → `pel_cliente_paquetes` (implícita)

### `pel_venta_pagos`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| venta_id | varchar(36) | no | MUL |  |
| metodo | varchar(50) | no |  | 'Efectivo' |
| monto | decimal(12,2) | no |  |  |
| referencia | varchar(100) | sí |  | NULL |

Relaciones: `venta_id` → `pel_ventas` (implícita)

## Domicilios

```mermaid
erDiagram
  domicilios_pedidos {
    varchar id PK
    varchar estado
    varchar domiciliario_id FK
    varchar venta_id FK
    decimal total
  }
  domicilios_riders {
    varchar id PK
    varchar nombre
  }
  ventas {
    varchar id PK
    varchar mesa_id FK
    varchar mesero_id FK
    varchar cajero_id FK
    varchar comanda_id FK
    varchar cliente_id FK
  }
  ventas ||..o{ domicilios_pedidos : "venta_id"
```

### `domicilios_pedidos`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| negocio_id | varchar(36) | no | MUL |  |
| tipo | varchar(20) | no |  | 'restaurante' |
| cliente_nombre | varchar(100) | no |  |  |
| cliente_tel | varchar(30) | no |  |  |
| cliente_dir | text | no |  |  |
| items | longtext | no |  |  |
| notas | text | sí |  | NULL |
| estado | varchar(20) | no | MUL | 'pendiente' |
| domiciliario_id | varchar(36) | sí |  | NULL |
| pago_estado | varchar(20) | no |  | 'pendiente' |
| venta_id | varchar(36) | sí |  | NULL |
| calificacion | tinyint(4) | sí |  | NULL |
| calificacion_nota | varchar(255) | sí |  | NULL |
| metodo_pago | varchar(20) | no |  | 'efectivo' |
| monto_efectivo | decimal(10,2) | no |  | 0.00 |
| monto_tarjeta | decimal(10,2) | no |  | 0.00 |
| monto_nequi | decimal(10,2) | no |  | 0.00 |
| subtotal | decimal(12,2) | sí |  | 0.00 |
| total | decimal(12,2) | sí |  | 0.00 |
| created_at | timestamp | no |  | current_timestamp() |
| actualizado | timestamp | no |  | current_timestamp() |
| llego_en | timestamp | sí |  | NULL |
| tipo_entrega | varchar(20) | no |  | 'domicilio' |
| costo_domicilio | decimal(10,2) | no |  | 0.00 |

Relaciones: `venta_id` → `ventas` (implícita)

### `domicilios_riders`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| negocio_id | varchar(36) | no | MUL |  |
| nombre | varchar(100) | no |  |  |
| telefono | varchar(30) | sí |  | NULL |
| token | varchar(80) | no | UNI |  |
| activo | tinyint(1) | sí |  | 1 |
| created_at | timestamp | no |  | current_timestamp() |

## Pagos digitales Bold

```mermaid
erDiagram
  bold_config {
    varchar negocio_id PK
  }
  bold_pagos {
    varchar id PK
    varchar estado
    varchar payment_id FK
    varchar venta_id FK
  }
  ventas {
    varchar id PK
    varchar mesa_id FK
    varchar mesero_id FK
    varchar cajero_id FK
    varchar comanda_id FK
    varchar cliente_id FK
  }
  ventas ||..o{ bold_pagos : "venta_id"
```

### `bold_config`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| negocio_id | varchar(36) | no | PRI |  |
| identity_key | varchar(200) | sí |  | NULL |
| secret_key | varchar(200) | sí |  | NULL |
| activo | tinyint(1) | no |  | 0 |
| modo_pruebas | tinyint(1) | no |  | 0 |
| actualizado | timestamp | no |  | current_timestamp() |

### `bold_pagos`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| negocio_id | varchar(36) | no | MUL |  |
| referencia | varchar(60) | no | UNI |  |
| link | varchar(60) | no | MUL |  |
| url | varchar(300) | no |  |  |
| monto | decimal(12,2) | no |  |  |
| estado | varchar(20) | no |  | 'PENDIENTE' |
| payment_id | varchar(60) | sí |  | NULL |
| metodo | varchar(30) | sí |  | NULL |
| venta_id | varchar(36) | sí |  | NULL |
| creado_por | varchar(36) | sí |  | NULL |
| creado | timestamp | no |  | current_timestamp() |
| vence_en | datetime | no |  |  |
| pagado_en | datetime | sí |  | NULL |
| ultima_consulta | datetime | sí |  | NULL |

Relaciones: `venta_id` → `ventas` (implícita)

## Soporte técnico y formación

```mermaid
erDiagram
  sop_comentarios {
    varchar id PK
    varchar ticket_id FK
    varchar autor_id FK
  }
  sop_config {
    varchar negocio_id PK
  }
  sop_cursos {
    varchar id PK
  }
  sop_kb_articulos {
    varchar id PK
    varchar categoria_id FK
  }
  sop_kb_categorias {
    varchar id PK
    varchar nombre
  }
  sop_lecciones {
    varchar id PK
    varchar curso_id FK
  }
  sop_progreso {
    varchar id PK
    varchar curso_id FK
    varchar leccion_id FK
  }
  sop_respuestas {
    varchar id PK
  }
  sop_tickets {
    varchar id PK
    enum estado
    varchar agente_id FK
  }
  sop_tickets ||..o{ sop_comentarios : "ticket_id"
  sop_cursos ||..o{ sop_lecciones : "curso_id"
  sop_cursos ||..o{ sop_progreso : "curso_id"
  sop_lecciones ||..o{ sop_progreso : "leccion_id"
```

### `sop_comentarios`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| ticket_id | varchar(36) | no | MUL |  |
| negocio_id | varchar(36) | no | MUL |  |
| autor_tipo | enum('cliente','agente') | no |  |  |
| autor_id | varchar(36) | sí |  | NULL |
| autor_nombre | varchar(120) | no |  |  |
| cuerpo | text | no |  |  |
| interno | tinyint(1) | no |  | 0 |
| creado | datetime | sí |  | current_timestamp() |

Relaciones: `ticket_id` → `sop_tickets` (implícita)

### `sop_config`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| negocio_id | varchar(36) | no | PRI |  |
| sla_json | longtext | sí |  | NULL |
| auto_asignar | varchar(20) | no |  | 'off' |
| agentes_rr | longtext | sí |  | NULL |
| rr_cursor | int(11) | no |  | 0 |
| actualizado | datetime | sí |  | current_timestamp() |

### `sop_cursos`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| negocio_id | varchar(36) | no | MUL |  |
| titulo | varchar(160) | no |  |  |
| descripcion | varchar(400) | sí |  | NULL |
| icono | varchar(30) | sí |  | '?' |
| color | varchar(20) | sí |  | '#6C4FF6' |
| audiencia | enum('agentes','clientes','ambos') | no |  | 'agentes' |
| publicado | tinyint(1) | no |  | 0 |
| orden | int(11) | no |  | 0 |
| creado | datetime | sí |  | current_timestamp() |

### `sop_kb_articulos`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| negocio_id | varchar(36) | no | MUL |  |
| categoria_id | varchar(36) | sí | MUL | NULL |
| titulo | varchar(200) | no |  |  |
| slug | varchar(220) | no |  |  |
| resumen | varchar(300) | sí |  | NULL |
| cuerpo | mediumtext | no |  |  |
| publicado | tinyint(1) | no |  | 0 |
| vistas | int(11) | no |  | 0 |
| util_si | int(11) | no |  | 0 |
| util_no | int(11) | no |  | 0 |
| creado | datetime | sí |  | current_timestamp() |
| actualizado | datetime | sí |  | current_timestamp() |

### `sop_kb_categorias`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| negocio_id | varchar(36) | no | MUL |  |
| nombre | varchar(120) | no |  |  |
| slug | varchar(140) | no |  |  |
| descripcion | varchar(300) | sí |  | NULL |
| icono | varchar(30) | sí |  | '?' |
| orden | int(11) | no |  | 0 |
| creado | datetime | sí |  | current_timestamp() |

### `sop_lecciones`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| curso_id | varchar(36) | no | MUL |  |
| negocio_id | varchar(36) | no |  |  |
| titulo | varchar(160) | no |  |  |
| nivel | varchar(20) | sí |  | 'B�sico' |
| orden | int(11) | no |  | 0 |
| contenido | longtext | no |  |  |
| creado | datetime | sí |  | current_timestamp() |

Relaciones: `curso_id` → `sop_cursos` (implícita)

### `sop_progreso`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| negocio_id | varchar(36) | no | MUL |  |
| curso_id | varchar(36) | no | MUL |  |
| leccion_id | varchar(36) | no | MUL |  |
| alumno_ref | varchar(120) | no |  |  |
| alumno_nombre | varchar(120) | sí |  | NULL |
| puntaje | int(11) | no |  | 0 |
| xp | int(11) | no |  | 0 |
| completado_en | datetime | sí |  | current_timestamp() |

Relaciones: `curso_id` → `sop_cursos` (implícita), `leccion_id` → `sop_lecciones` (implícita)

### `sop_respuestas`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| negocio_id | varchar(36) | no | MUL |  |
| titulo | varchar(120) | no |  |  |
| atajo | varchar(40) | sí |  | NULL |
| cuerpo | text | no |  |  |
| creado | datetime | sí |  | current_timestamp() |

### `sop_tickets`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| negocio_id | varchar(36) | no | MUL |  |
| codigo | varchar(16) | no | UNI |  |
| token | varchar(40) | no |  |  |
| asunto | varchar(160) | no |  |  |
| descripcion | text | no |  |  |
| categoria | varchar(30) | no |  | 'otro' |
| prioridad | enum('baja','media','alta','urgente') | no |  | 'media' |
| estado | enum('abierto','en_progreso','resuelto','cerrado') | no |  | 'abierto' |
| solicitante_nombre | varchar(120) | no |  |  |
| solicitante_email | varchar(160) | sí |  | NULL |
| solicitante_tel | varchar(40) | sí |  | NULL |
| agente_id | varchar(36) | sí |  | NULL |
| agente_nombre | varchar(120) | sí |  | NULL |
| creado | datetime | sí |  | current_timestamp() |
| actualizado | datetime | sí |  | current_timestamp() |
| cerrado_en | datetime | sí |  | NULL |
| tags | varchar(300) | sí |  | NULL |
| sla_fr_at | datetime | sí |  | NULL |
| sla_res_at | datetime | sí |  | NULL |
| primera_respuesta_en | datetime | sí |  | NULL |
| resuelto_en | datetime | sí |  | NULL |
| csat_score | tinyint(4) | sí |  | NULL |
| csat_comentario | varchar(500) | sí |  | NULL |
| csat_en | datetime | sí |  | NULL |

## Moto Ratón (transporte)

```mermaid
erDiagram
  mr_conductores {
    varchar id PK
    varchar nombre
  }
  mr_pasajeros {
    varchar id PK
    varchar nombre
  }
  mr_viajes {
    varchar id PK
    varchar pasajero_id FK
    varchar conductor_id FK
    varchar estado
  }
  mr_pasajeros ||..o{ mr_viajes : "pasajero_id"
  mr_conductores ||..o{ mr_viajes : "conductor_id"
```

### `mr_conductores`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| nombre | varchar(100) | no |  |  |
| documento | varchar(30) | no | UNI |  |
| celular | varchar(30) | no | UNI |  |
| pin_hash | varchar(100) | no |  |  |
| token | varchar(80) | no | UNI |  |
| placa | varchar(20) | no |  |  |
| moto | varchar(60) | sí |  | NULL |
| color_moto | varchar(40) | sí |  | NULL |
| soat_vence | date | sí |  | NULL |
| verificado | tinyint(1) | no |  | 0 |
| en_linea | tinyint(1) | no | MUL | 0 |
| lat | decimal(10,7) | sí |  | NULL |
| lng | decimal(10,7) | sí |  | NULL |
| gps_at | timestamp | sí |  | NULL |
| calificacion_prom | decimal(3,2) | sí |  | NULL |
| activo | tinyint(1) | no |  | 1 |
| creado | timestamp | no |  | current_timestamp() |

### `mr_pasajeros`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| nombre | varchar(100) | no |  |  |
| celular | varchar(30) | no | UNI |  |
| pin_hash | varchar(100) | no |  |  |
| token | varchar(80) | no | UNI |  |
| activo | tinyint(1) | no |  | 1 |
| creado | timestamp | no |  | current_timestamp() |

### `mr_viajes`

| Columna | Tipo | Nulo | Llave | Por defecto |
|---|---|---|---|---|
| id | varchar(36) | no | PRI |  |
| pasajero_id | varchar(36) | no | MUL |  |
| conductor_id | varchar(36) | sí | MUL | NULL |
| servicio | varchar(20) | no |  | 'estandar' |
| estado | varchar(20) | no | MUL | 'buscando' |
| metodo_pago | varchar(20) | no |  | 'efectivo' |
| origen_lat | decimal(10,7) | no |  |  |
| origen_lng | decimal(10,7) | no |  |  |
| origen_dir | varchar(255) | sí |  | NULL |
| destino_lat | decimal(10,7) | no |  |  |
| destino_lng | decimal(10,7) | no |  |  |
| destino_dir | varchar(255) | sí |  | NULL |
| distancia_km | decimal(6,1) | no |  | 0.0 |
| minutos_est | int(11) | no |  | 0 |
| tarifa | decimal(10,2) | no |  | 0.00 |
| comision | decimal(10,2) | no |  | 0.00 |
| calificacion | tinyint(4) | sí |  | NULL |
| calificacion_nota | varchar(255) | sí |  | NULL |
| cancelado_por | varchar(20) | sí |  | NULL |
| creado | timestamp | no |  | current_timestamp() |
| aceptado_en | timestamp | sí |  | NULL |
| llego_en | timestamp | sí |  | NULL |
| iniciado_en | timestamp | sí |  | NULL |
| finalizado_en | timestamp | sí |  | NULL |
| cancelado_en | timestamp | sí |  | NULL |

Relaciones: `pasajero_id` → `mr_pasajeros` (implícita), `conductor_id` → `mr_conductores` (implícita)

