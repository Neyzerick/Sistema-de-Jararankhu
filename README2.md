# Jararankhu Anticafé — Análisis técnico y trazabilidad actual

> Fecha del análisis: 1 de noviembre de 2026.  
> Alcance: lectura estática del código fuente, esquema Prisma, migraciones, seeds, API NestJS y frontend Next.js. No se consultaron datos reales de PostgreSQL ni se modificó código de negocio.

## 1. Resumen ejecutivo

Jararankhu es un sistema web para operar un **anticafé**: el negocio cobra la permanencia de sus clientes por persona y también los productos que consumen. El sistema actual cubre las operaciones del día a día:

- Inicio de sesión, usuarios, roles y cambio de contraseñas.
- Registro de grupos en estadía y control de tiempo individual.
- Tarifación escalonada de permanencia y cortesías.
- Toma de pedidos, preparación en cocina y entrega.
- Cobro de grupo, personas individuales, consumos o pagos parciales.
- Apertura, movimientos, arqueo y cierre de caja.
- Registro de auditoría para operaciones relevantes.

La arquitectura es una aplicación monolítica con dos aplicaciones web separadas y una base de datos PostgreSQL:

```mermaid
flowchart LR
  U[Personal del anticafé] --> F[Frontend\nNext.js 16 + React 19]
  F -->|/api/*; cookie HttpOnly| BFF[Proxy BFF\nNext Route Handler]
  BFF -->|Authorization Bearer JWT| API[Backend\nNestJS 12]
  API -->|Prisma 7 + pg adapter| DB[(PostgreSQL)]
  API --> A[registros_auditoria]
```

El token JWT no se expone al JavaScript del navegador: el proxy de Next.js lo recibe de una cookie `HttpOnly` y lo incorpora como `Bearer` al llamar al backend.

---

## 2. Estructura del repositorio

```text
Sistema de Jararankhu/
├── backend/                 API REST y reglas de negocio
│   ├── prisma/              Esquema, migraciones y seeds PostgreSQL
│   ├── src/
│   │   ├── auth/            JWT, guardias, contraseñas y sesión
│   │   ├── users/           Usuarios y roles
│   │   ├── stays/           Estadías, integrantes y tarifación
│   │   ├── orders/          Menú, pedidos y cocina
│   │   ├── payments/        Cobros y liquidaciones
│   │   ├── cash/            Turnos, movimientos y arqueos
│   │   ├── audit/           Bitácora de eventos
│   │   └── prisma/          Cliente de BD global
│   └── test/                Pruebas E2E por dominio
├── frontend/                Interfaz web
│   ├── app/                 Rutas Next.js App Router
│   ├── components/          Componentes de autenticación, caja y estadías
│   └── lib/                 Cliente API, roles y tarifario para UI
└── README2.md               Este análisis
```

Tecnologías principales:

- Backend: NestJS 12, TypeScript, Prisma 7.10, PostgreSQL, bcryptjs y JWT.
- Frontend: Next.js 16.3, React 19, Tailwind CSS 4 y lucide-react.
- Pruebas backend: Vitest y Supertest.

---

## 3. Base de datos

La fuente de verdad de la estructura es [`backend/prisma/schema.prisma`](backend/prisma/schema.prisma). Hay **15 modelos** y varios estados enumerados.

### 3.1 Dominios y tablas

| Dominio | Modelos Prisma | Tablas PostgreSQL | Propósito |
|---|---|---|---|
| Identidad | `User`, `Role`, `UserRole` | `usuarios`, `roles`, `usuario_roles` | Usuarios y asignación de múltiples roles. |
| Estadías | `Stay`, `StayMember` | `estadias`, `estadia_miembros` | Grupo, integrantes, tiempo, costo y estado de cobro. |
| Caja | `CashShift`, `CashMovement` | `turnos_caja`, `movimientos_caja` | Apertura/cierre por turno y entradas/salidas manuales. |
| Cobros | `Payment`, `PaymentDetail` | `pagos`, `detalles_pago` | Pago principal y cada línea liquidada. |
| Auditoría | `AuditLog` | `registros_auditoria` | Quién hizo qué, sobre qué entidad, cuándo y con detalle JSON. |
| Menú y pedidos | `MenuItem`, `Order`, `OrderItem` | `items_menu`, `pedidos`, `items_pedido` | Catálogo, batches por estadía e ítems consumidos. |

### 3.2 Relaciones de negocio

```mermaid
erDiagram
  USER ||--o{ USER_ROLE : tiene
  ROLE ||--o{ USER_ROLE : asigna
  USER ||--o{ STAY : registra
  STAY ||--|{ STAY_MEMBER : contiene
  STAY ||--o{ ORDER : origina
  ORDER ||--|{ ORDER_ITEM : incluye
  MENU_ITEM ||--o{ ORDER_ITEM : cataloga
  CASH_SHIFT ||--o{ PAYMENT : recauda
  CASH_SHIFT ||--o{ CASH_MOVEMENT : registra
  STAY ||--o{ PAYMENT : liquida
  STAY_MEMBER ||--o{ PAYMENT : puede_liquidar
  PAYMENT ||--|{ PAYMENT_DETAIL : desglosa
  ORDER_ITEM }o--|| PAYMENT : es_cobrado_por
  USER ||--o{ AUDIT_LOG : ejecuta
```

### 3.3 Estados principales

- `StayStatus`: `ACTIVA`, `FINALIZADA`, `CANCELADA`.
- `StayMemberStatus`: `ACTIVO`, `FINALIZADO`, `EXONERADO`.
- `StayPaymentStatus`: `PENDIENTE`, `PAGADO`, `EXONERADO`.
- `OrderStatus` / `OrderItemStatus`: `PENDIENTE`, `EN_PREPARACION`, `LISTO`, `ENTREGADO`, `CANCELADO`.
- `ShiftStatus`: `ABIERTO`, `CERRADO`.
- Métodos: efectivo, QR, tarjeta, transferencia, prepago y mixto. La implementación operativa de caja trabaja especialmente con efectivo, QR y mixto.

### 3.4 Integridad e historial

- Un usuario con estadías, turnos, movimientos o pagos no se puede eliminar físicamente; debe desactivarse.
- Varias relaciones son `Restrict` para conservar la historia contable.
- Los datos de un turno incluyen fondo inicial, esperado, contado, diferencia, ventas por medio de pago y desglose de billetes/monedas en JSON.
- Un pago almacena monto original, motivo de modificación, efectivo recibido, cambio y detalles de cada integrante o producto liquidado.

---

## 4. Backend: API y reglas

El backend arranca en el puerto `3001`, usa prefijo global `/api`, CORS local y validación global con `whitelist`, `transform` y rechazo de propiedades inesperadas. También hay limitación global de **100 solicitudes por IP/minuto**.

### 4.1 Módulos API

| Dominio | Rutas principales | Permisos |
|---|---|---|
| Auth | `POST /auth/login`, `POST /auth/logout`, `GET /auth/profile`, renovación, cambio y evaluación de clave | Login/evaluación públicos; las demás operaciones requieren sesión. |
| Usuarios | Crear/listar/consultar/eliminar usuarios, asignar roles, activar/desactivar y restablecer clave | `ADMINISTRADOR`. |
| Estadías | `/stays/active`, historial, detalle, registrar, iniciar, renombrar integrantes y cancelar registros pendientes | Admin/Cajero/Mesero. La finalización se realiza al cobrar en Caja. |
| Pedidos | menú, grupos activos, pedidos, ítems, envío a cocina, listo y entrega | Varía por acción; cocina para `COCINERO`. |
| Pagos | crear cobro, pendientes e historial | Cobro/historial: Admin/Cajero. |
| Caja | turno actual, abrir, cerrar, movimientos, historial | Admin/Cajero. |

### 4.2 Autenticación y autorización

1. `POST /auth/login` busca por usuario o correo, verifica estado, bloqueo y bcrypt.
2. Tras 3 intentos incorrectos, bloquea la cuenta durante 15 minutos.
3. Si es válido, firma un JWT HS256 con usuario, correo y roles.
4. `JwtAuthGuard` valida token, vigencia y estado activo del usuario.
5. `RolesGuard` contrasta el rol requerido por cada endpoint.

Roles disponibles:

| Rol | Responsabilidad actual |
|---|---|
| `ADMINISTRADOR` | Acceso completo y gestión de usuarios. |
| `CAJERO` | Estadías, caja, cobros y pedidos. |
| `MESERO` | Registrar/consultar estadías y tomar/gestionar pedidos. |
| `COCINERO` | Consultar pedidos/menú y gestionar preparación. |

La creación de usuarios devuelve una contraseña temporal y obliga a cambiarla en el primer acceso. La recuperación de acceso se realiza exclusivamente mediante el administrador desde Usuarios, con auditoría y cambio obligatorio de la nueva clave temporal. No hay recuperación pública por correo ni por token.

### 4.3 Estadías y tarifación

Una estadía guarda el nombre del grupo, cantidad de personas, horas solicitadas, creador y estado. Al crearla, el sistema genera un `StayMember` por persona.

Cada integrante puede liquidarse de forma independiente desde Caja: el cobro registra su salida. La liquidación de todos los integrantes finaliza el grupo. El registro comienza como `PENDIENTE` y se inicia desde Pedidos; solo los registros pendientes pueden cancelarse desde la interfaz. Se retiraron las rutas antiguas de cierre, checkout separado, extensión y cancelación de estadías activas.

El tarifario vigente es escalonado por persona:

| Permanencia | Costo por persona |
|---|---:|
| Menos de 1 h 06 min | Bs 6 |
| 1:06 a menos de 1:16 | Bs 7 |
| 1:16 a menos de 1:26 | Bs 8 |
| 1:26 a menos de 1:36 | Bs 9 |
| 1:36 a menos de 1:46 | Bs 10 |
| 1:46 a menos de 2:06 | Bs 11 |
| 2:06 a menos de 2:16 | Bs 12 |
| 2:16 a menos de 2:26 | Bs 13 |
| 2:26 a menos de 2:36 | Bs 14 |
| 2:36 a menos de 3:06 | Bs 15 |
| 3:06 a menos de 3:16 | Bs 16 |
| 3:16 a menos de 3:26 | Bs 17 |
| 3:26 a menos de 4:06 | Bs 18 |
| 4:06 a menos de 5:06 | Bs 21 |
| 5:06 a menos de 6:06 | Bs 24 |
| 6:06 a menos de 7:06 | Bs 26 |
| 7:06 a menos de 8:06 | Bs 28 |
| Desde 8:06 | Bs 30, tarifa de día |

Hay alertas de cortesía adicional desde 2:36 h y una segunda desde 5:06 h. El menú limita a una bebida de cortesía por integrante.

### 4.4 Pedidos y cocina

```mermaid
stateDiagram-v2
  [*] --> PENDIENTE: crear/editar pedido
  PENDIENTE --> EN_PREPARACION: enviar a cocina
  EN_PREPARACION --> LISTO: cocina marca ítem/batch listo
  LISTO --> ENTREGADO: atención entrega
  PENDIENTE --> CANCELADO
  EN_PREPARACION --> CANCELADO
```

- Cada estadía activa puede tener batches de pedido.
- Al abrir el pedido, se obtiene o crea el batch pendiente no enviado.
- El mesero/cajero agrega ítems, variantes y notas; solo los pendientes son editables.
- Enviar a cocina coloca el batch e ítems en preparación.
- Cocina puede marcar ítems seleccionados o todo el batch como listo.
- La entrega transforma únicamente los ítems listos a entregados, manteniendo los demás en preparación.
- Los ítems adicionales se cobran una vez; las cortesías no suman al pago.

### 4.5 Pagos y caja

Para cobrar, debe existir exactamente un turno de caja abierto. Un pago puede incluir:

- Toda una estadía.
- Una o varias personas específicas.
- Ítems de consumo específicos.
- Un pago parcial de grupo.
- Efectivo, QR o combinación de ambos, con cálculo de cambio para efectivo.

El cobro se ejecuta en una transacción: crea el pago, genera detalles, marca integrantes/ítems como pagados y actualiza el saldo/estado de la estadía. Un monto superior al pendiente se rechaza salvo que se ingrese motivo de modificación autorizado.

El flujo de caja es:

```mermaid
flowchart LR
  A[Abrir turno\nFondo inicial] --> B[Registrar ventas\ny movimientos]
  B --> C[Calcular efectivo esperado]
  C --> D[Contar efectivo\npor denominación]
  D --> E[Cerrar turno\nDiferencia e historial]
```

---

## 5. Frontend: pantallas y navegación

El frontend usa App Router. Toda petición del cliente pasa por `frontend/app/api/[...path]/route.ts`, un BFF de mismo origen.

### 5.1 Pantallas implementadas

| Ruta | Función |
|---|---|
| `/` | Redirección a login o módulo inicial según sesión/rol. |
| `/login` | Inicio de sesión. |
| `/change-password` | Cambio obligatorio o voluntario de clave. |
| `/dashboard` | Inicio y accesos por rol. |
| `/dashboard/users` | Gestión de usuarios para administrador. |
| `/dashboard/cash` | Operación de caja y estadías. |
| `/dashboard/stays` | Redirige a `/dashboard/cash`. |
| `/dashboard/orders` | Grupos, menú, pedidos y entrega. |
| `/dashboard/kitchen` | Cola y preparación de cocina. |

El inicio por defecto depende del rol: administrador → panel; cajero → caja; mesero → pedidos; cocinero → cocina.

### 5.2 Sesión en frontend

1. El login llama a `/api/auth/login`.
2. El BFF recibe el JWT de NestJS, lo elimina de la respuesta y configura `session_token` como cookie `HttpOnly`, `SameSite=Lax`. La vigencia de la cookie se deriva del `exp` firmado por NestJS.
3. Las siguientes solicitudes llevan esa cookie automáticamente.
4. El BFF la traduce a `Authorization: Bearer <JWT>` contra NestJS.
5. `AuthProvider` consulta `/auth/profile` al iniciar y aplica redirecciones por acceso y rol.
6. La interfaz renueva la ventana de inactividad solo tras interacción humana (clic, teclado, toque o desplazamiento), no por sondeos automáticos. Sin actividad por una hora, la sesión vence; existe además un máximo absoluto de 12 horas.

Esto es mejor que guardar el token en `localStorage`, porque scripts inyectados en el navegador no pueden leer una cookie `HttpOnly`.

---

## 6. Trazabilidad de una operación completa

Ejemplo: un grupo llega, consume y paga.

```mermaid
sequenceDiagram
  participant P as Personal
  participant FE as Frontend
  participant BE as NestJS
  participant DB as PostgreSQL

  P->>FE: Registrar grupo
  FE->>BE: POST /stays
  BE->>DB: Inserta estadía + integrantes + auditoría
  P->>FE: Añadir consumo y enviar a cocina
  FE->>BE: POST/PATCH /orders
  BE->>DB: Pedido + ítems + estado + auditoría
  P->>FE: Cocina marca listo / atención entrega
  FE->>BE: PATCH/POST /orders/:id/...
  BE->>DB: Actualiza ítems y pedido + auditoría
  P->>FE: Cobrar
  FE->>BE: POST /payments
  BE->>DB: Transacción: pago, detalle, ítems/miembros, estadía
  BE->>DB: Registro PAYMENT_PROCESSED
```

Por tanto, para una venta se puede reconstruir quién atendió, cuándo comenzó el grupo, sus miembros, qué pidió, quién preparó/entregó, quién cobró, bajo qué turno, por qué medio y qué detalle se liquidó.

---

## 7. Seeds y datos iniciales

`prisma/seed.ts` registra roles, administrador inicial, usuarios piloto de cajero/mesero y un catálogo de cortesías. Exige contraseñas desde variables de entorno.

`prisma/seed-adicionales.ts` carga el catálogo de productos vendibles: bebidas, frappés, licuados, comida rápida, sándwiches y snacks, con precios e imágenes. Este script es necesario para tener productos cobrables completos.

Las imágenes se sirven desde `frontend/public/img/menu/`.

---

## 8. Pruebas y validación revisada

El repositorio tiene E2E por módulos:

- Autenticación y usuarios: login, perfil, usuario temporal, cambio de clave, bloqueo, roles y protección del historial.
- Estadías: creación, validaciones, extensión, activos, cierre e historial.
- Pedidos: menú, grupos, creación/reutilización de pedidos, cortesías, edición, eliminación y envío a cocina.
- Caja y pagos: turnos, movimientos, pagos, cambio, división de cuentas y arqueo.

Durante este análisis se verificó:

```text
backend:  npm run build       ✓
frontend: npx tsc --noEmit   ✓
```

No se ejecutaron las pruebas E2E, porque operan contra la base de datos configurada y pueden crear/modificar registros.

---

## 9. Hallazgos y prioridades

### Documentación y consistencia

1. El `README.md` histórico dice que pagos/caja son pendientes y menciona mesas. El código actual ya implementa pagos/caja y no tiene modelo de mesas; la documentación debe actualizarse.
2. El flujo heredado de recuperación pública por token fue retirado. El login conserva la ayuda para solicitar una clave temporal al administrador; la eliminación de la tabla de tokens antiguos se incluye en una migración nueva.
3. La pantalla `/dashboard/stays` es solo una redirección; el flujo está integrado dentro de Caja.

### Funcionalidades aún no implementadas

- No hay panel ni API de reportes.
- No hay pantalla para consultar auditoría.
- No hay API/pantalla para administrar catálogo, precios o disponibilidad del menú.
- Gastos, inventario, configuración y reportes aparecen en navegación como “Pronto”.

### Riesgos técnicos a priorizar

1. **Correlativo de pago concurrente.** `paymentNumber` se calcula leyendo el último pago y sumando uno. No existe una restricción única visible ni una secuencia de BD; dos cobros simultáneos pueden generar el mismo número. Debe resolverse con secuencia/identidad PostgreSQL o una restricción única y manejo transaccional.
2. **Vigencia de sesión.** La cookie del BFF obtiene su duración del `exp` del JWT; así evita desalinearse. La configuración `SESSION_IDLE_TIMEOUT` establece una hora de inactividad y `SESSION_ABSOLUTE_TIMEOUT_HOURS` limita la sesión continua a 12 horas.
3. **Auditoría no bloqueante.** Si falla al escribir un log, la operación principal no falla. Es útil para disponibilidad, pero implica que una operación exitosa podría quedar sin evidencia de auditoría.
4. **Uso de `any` en servicios.** Hay varios tipos dinámicos en pagos, usuarios, guardias y pedidos; reducirlos mejoraría seguridad de tipos y mantenibilidad.

---

## 10. Estado de trabajo al momento del análisis

La rama activa es `master`. Se detectaron cambios locales sin confirmar en archivos de autenticación/navegación del frontend. Este análisis no los alteró ni asume que estén desplegados.

Este archivo documenta el estado que se observa en el árbol de trabajo actual; debe actualizarse cuando se agreguen módulos de reportes, gastos, inventario, configuración o administración de menú.
