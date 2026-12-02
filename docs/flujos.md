# Flujos de DJPOS

Diagramas de los procesos principales. Los nombres de rutas y tablas son los reales del código;
el detalle de cada endpoint está en [api.md](api.md) y el de cada tabla en [base-de-datos.md](base-de-datos.md).

- [Ingreso y segundo factor](#ingreso-y-segundo-factor)
- [Venta en el punto de venta](#venta-en-el-punto-de-venta)
- [Pago con Bold](#pago-con-bold)
- [Caja del día](#caja-del-día)
- [Domicilios](#domicilios)
- [Peluquería: reserva, atención y cobro](#peluquería-reserva-atención-y-cobro)
- [Soporte técnico](#soporte-técnico)
- [Super admin y consola DAMACore](#super-admin-y-consola-damacore)
- [Despliegue](#despliegue)

## Ingreso y segundo factor

`POST /api/auth/login` (con límite de intentos por IP). Cada pantalla envía su ámbito: una caja (`pos`) o un panel (`admin`).
Los administradores (super admin o rol con permiso `personal`) no operan la caja, el resto del personal no entra a los paneles,
y los administradores siempre pasan por un segundo factor con app autenticadora (TOTP).

```mermaid
flowchart TD
  A[Usuario escribe correo y clave] --> B{POST /api/auth/login<br/>clave correcta?}
  B -- no --> X[Error · cuenta el intento<br/>middleware/limites.js]
  B -- sí --> C{¿Fuera de turno?<br/>bloqueoFueraDeTurno}
  C -- sí --> X2[403 · no puede entrar ahora]
  C -- no --> D{¿Ámbito correcto?<br/>admin en panel · personal en caja}
  D -- no --> X3[403 + otro_ambito<br/>la pantalla lo redirige]
  D -- sí --> E{¿Es administrador?}
  E -- no --> T[JWT de sesión<br/>sessionStorage.bdj_token]
  E -- sí --> F{¿Tiene 2FA activo?}
  F -- no --> G[Muestra QR para configurar<br/>la app autenticadora]
  F -- sí --> H[Pide el código de 6 dígitos]
  G --> H
  H --> I{POST /api/auth/2fa<br/>desafío de 10 min + código}
  I -- no --> X4[Error · límite 30 intentos / 15 min]
  I -- sí --> T
  T --> S[(sesiones: registro del ingreso)]
```

Recuperar la clave: `POST /api/auth/forgot-password` envía un enlace de un solo uso por correo (`password_resets`), `restablecer.html`
lo valida (`/reset-password/validar`) y fija la clave nueva (`/reset-password`).

## Venta en el punto de venta

Restaurante y bar trabajan por mesa con comandas que van a cocina; minimercado cobra directo. El inventario se descuenta
en cascada: receta del plato (`menu_item_recetas`) → vínculo directo a un insumo → stock propio del producto.

```mermaid
sequenceDiagram
  autonumber
  actor M as Mesero / cajero
  participant POS as pos-*.html
  participant API as /api/pos
  participant WS as WebSocket del negocio
  participant K as cocina.html
  participant DB as MariaDB
  M->>POS: Abre mesa y agrega productos
  POS->>API: PUT /mesas/:id/pedido
  API->>DB: mesa_estado (pedido en curso)
  POS->>API: POST /comandas
  API->>DB: comandas
  API-->>WS: nueva_comanda
  WS-->>K: aparece en cocina
  K->>API: PUT /comandas/:id/estado (preparando → listo)
  API-->>WS: comanda_actualizada
  M->>POS: Cobrar (efectivo, tarjeta, Nequi, Bold, mixto)
  POS->>API: POST /ventas (items, pagos, mesa)
  API->>DB: revisa stock (receta > insumo > stock propio)
  API->>DB: ventas + venta_items + descuenta inventario
  API->>DB: mesa liberada · comandas pagadas
  API-->>WS: inventario_actualizado · mesa_liberada · caja_actualizada
  opt Pago por transferencia
    POS->>API: POST /ventas/:id/evidencia (foto del comprobante)
  end
```

Variantes: **fiado** (`/pos/fiados`, se paga después), **pago parcial** de una comanda (`/comandas/:id/pago-parcial`),
**pedido desde el QR de la mesa** (`menu-cliente.html` crea `pedidos_cliente`, el mesero lo aprueba o rechaza).

## Pago con Bold

`routes/bold.js`. Cada negocio guarda sus llaves en `bold_config`. El webhook de un link puede tardar hasta 10 minutos,
así que la caja además consulta el estado y, si hace falta, le pregunta directo a Bold.

```mermaid
sequenceDiagram
  autonumber
  participant POS as Caja (js/bold-pago.js)
  participant API as DJPOS /api/bold
  participant B as Bold
  actor C as Cliente
  POS->>API: POST /pagos (monto)
  API->>B: crea link de pago (monto cerrado, vence en 15 min)
  API-->>POS: QR + id · bold_pagos = PENDIENTE
  C->>B: Paga (tarjeta, PSE, Nequi, QR Bre-B)
  par Aviso de Bold
    B->>API: POST /api/webhooks/bold/:negocioId (firma HMAC)
  and Consulta de la caja
    loop cada pocos segundos
      POS->>API: GET /pagos/:id
      API->>B: consulta el link si no hay aviso
    end
  end
  API->>API: aprobarPago: monto igual → PAGADA · distinto → REVISAR
  POS->>API: POST /api/pos/ventas con bold_pago_id
  API->>API: reclamarPago (un pago solo sirve para una venta)
```

Un pago aprobado siempre cuenta, aunque llegue después de que el link venció o el cajero canceló: queda PAGADA sin venta y
la caja lo ofrece al cobrar de nuevo ese monto (`GET /pagos/sin-usar`), para que el cliente no pague dos veces.

## Caja del día

Hay **una caja por negocio por día** (índice único `uq_caja_fecha (negocio_id, fecha)`): si otro usuario ya la abrió, se le avisa con su nombre.

```mermaid
stateDiagram-v2
  [*] --> SinAbrir
  SinAbrir --> Abierta: POST /api/admin/caja/abrir<br/>monto de apertura
  Abierta --> Abierta: ventas · gastos · movimientos<br/>(caja_actualizada por WebSocket)
  Abierta --> Cerrada: cerrar caja<br/>arqueo por medio de pago
  Cerrada --> Abierta: POST /caja/reabrir<br/>mismo usuario, cambio de turno
  Cerrada --> [*]
```

## Domicilios

El cliente pide desde `domicilios.html`: con el menú público o conversando con un asistente de IA (`POST /domicilios/chat`, Claude)
que arma el pedido por él; el historial de la conversación viaja en cada mensaje y el servidor no lo guarda. El negocio lo gestiona
en el panel; el domiciliario lo toma desde su app (`domiciliario.html`) o desde un enlace único por pedido (`rider.html`).

```mermaid
stateDiagram-v2
  [*] --> pendiente: POST /api/domicilios/pedido<br/>(cliente, sin sesión)
  pendiente --> aceptado: el negocio lo confirma
  pendiente --> cancelado
  aceptado --> en_preparacion
  en_preparacion --> listo: cocina termina<br/>(pedido_listo_domicilio)
  aceptado --> cancelado
  listo --> en_camino: domiciliario lo toma<br/>rider/disponibles/:id/tomar
  en_camino --> en_camino: GPS · rider/ubicacion<br/>"llegué" · mis-entregas/:id/llegue
  en_camino --> entregado: cobra y entrega
  entregado --> [*]: el cliente califica<br/>pedido/:id/calificar
  cancelado --> [*]
```

Al entregarse se registra el pago (`pago_estado`, montos por medio de pago) y la venta (`venta_id`), y queda en el reporte
`/domicilios/reportes/resumen`.

## Peluquería: reserva, atención y cobro

```mermaid
flowchart LR
  subgraph Cliente
    R1[reservas-peluqueria.html] -->|GET booking/:negocio/servicios<br/>empleados · disponibilidad| R2[Elige servicio,<br/>profesional y hora]
    R2 -->|POST booking/:negocio/reservar| C[(pel_citas +<br/>pel_cita_detalle)]
  end
  subgraph Empleado
    E1[portal-empleado.html<br/>ingresa con su cédula] -->|tomar-cita| C
    E1 -->|completar-servicio · pausa · turno| C
  end
  subgraph Caja
    P1[pos-peluqueria.html] -->|cobra la cita o venta directa| V[(pel_ventas<br/>pel_venta_detalle<br/>pel_venta_pagos)]
    V --> CM[(pel_comision_detalle)]
    V --> PQ[(pel_cliente_paquetes<br/>saldo de sesiones)]
  end
  C --> P1
  CM --> N[Nómina y comisiones<br/>admin-peluqueria.html]
  T[Tarea cada 5 min] -->|citas vencidas → NoAsistio| C
```

## Soporte técnico

Para negocios de tipo soporte: los clientes abren tickets y consultan la base de conocimiento y la academia sin sesión
(`/api/soporte/pub/...`); el equipo los atiende en `admin-soporte.html`.

```mermaid
sequenceDiagram
  actor C as Cliente
  participant S as soporte.html
  participant API as /api/soporte
  participant A as admin-soporte.html
  C->>S: Busca en la base de conocimiento
  S->>API: GET pub/:negocio/kb/buscar
  C->>S: Abre un ticket
  S->>API: POST pub/:negocio/tickets
  API-->>A: soporte_ticket_nuevo (WebSocket)
  API-->>C: código + token del ticket
  A->>API: responde · cambia estado · comentario interno
  C->>S: Consulta con código y token
  S->>API: GET pub/ticket · POST pub/ticket/comentario
  C->>API: POST pub/ticket/csat (calificación al cerrar)
```

## Super admin y consola DAMACore

```mermaid
flowchart TD
  SA[superadmin.html] -->|POST /api/superadmin/negocios| N[(negocios)]
  SA -->|crear-admin| U[(usuarios del negocio)]
  SA -->|planes · contratos · reportes · series| P[(neg_planes · neg_contratos<br/>platform_log)]
  SA -->|negocios/:id/ordena| O[(neg_ordena: URL y clave<br/>del ERP del negocio)]
  O -->|GET /api/pos/resumen| ERP[DAMACore del negocio]
  SA -->|pestaña Empresas DAMACore<br/>iframe /damacore-panel/| PAN[routes/damacore.js]
  PAN -->|valida super admin y reenvía<br/>con X-Panel-Llave| PANEL[Panel de empresas :3009]
  PANEL -->|crear empresa · respaldo ·<br/>reinicio · plan| E[Instalaciones DAMACore]
```

La consola solo permite las rutas de una lista blanca (`me`, `empresas`, `bitacora`, `trabajos/:id`, `empresas/:id/<acción>`);
el panel acepta la clave interna solo desde la misma máquina y sin `X-Forwarded-For`, y anota en su bitácora quién hizo cada cambio.

## Despliegue

```mermaid
flowchart LR
  DEV[PC de desarrollo<br/>iniciar-todo.bat + XAMPP] -->|git push| GH[GitHub<br/>230946/bunnydjpos · main]
  GH -->|PR fusionado| M[main]
  M -->|"sudo -u bunnyburgerdj -i bash ~/bunnydjpos/deploy.sh"| D[deploy.sh]
  D --> D1[git pull origin main]
  D1 --> D2[npm install --omit=dev]
  D2 --> D3[pm2 restart bunnydjpos]
  D3 --> D4[runMigrations al arrancar]
  D4 --> D5[GET /api/health]
```

Reglas de operación: **no** usar `pm2 update` ni `pm2 kill` en la VM (tumbó djmpos.com el 2026-11-20); si PM2 queda caído,
`sudo systemctl restart pm2-bunnyburgerdj`. El aviso «In-memory PM2 is out-of-date» es informativo.
