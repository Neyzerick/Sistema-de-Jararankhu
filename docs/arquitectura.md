# Arquitectura de Jararankhu

## Vista general

El frontend Next.js usa `frontend/lib/api.ts`, que llama al proxy same-origin
`/api`; este Route Handler reenvía las solicitudes al backend NestJS. NestJS usa
Prisma para PostgreSQL y registra sus rutas con el prefijo `/api`.

```text
Frontend Next.js  ->  Proxy `/api`  ->  API NestJS  ->  Prisma  ->  PostgreSQL
       UI               sesión            reglas        acceso       datos
```

## Backend

| Dominio | Responsabilidad | Ubicación principal |
| --- | --- | --- |
| Autenticación | JWT, sesión, roles y guards | `backend/src/auth/` |
| Usuarios | Usuarios, roles y estado de acceso | `backend/src/users/` |
| Estadías | Grupos, integrantes, estado y tiempo | `backend/src/stays/` |
| Pedidos | Crear, editar, enviar, cocina y entrega | `backend/src/orders/` |
| Pagos | Cobros, pagos parciales y correcciones de medio | `backend/src/payments/` |
| Caja | Turnos, movimientos, arqueo, cierres y reportes | `backend/src/cash/` |
| Configuración | Menú, cortesías, adicionales y tarifarios | `backend/src/settings/` |
| Auditoría | Registro de acciones relevantes | `backend/src/audit/` |
| Persistencia | Cliente Prisma y esquema de datos | `backend/src/prisma/`, `backend/prisma/` |

`backend/src/app.module.ts` integra los módulos. Los controladores definen las
rutas HTTP; los servicios contienen las reglas de negocio. Cambios en tablas o
restricciones requieren una migración nueva en `backend/prisma/migrations/`.

## Frontend

| Pantalla o componente | Responsabilidad |
| --- | --- |
| `frontend/app/dashboard/page.tsx` | Panel principal de estadías y grupos |
| `frontend/app/dashboard/orders/page.tsx` | Consumos y pedidos del grupo |
| `frontend/app/dashboard/kitchen/page.tsx` | Preparación y entrega en cocina |
| `frontend/app/dashboard/cash/page.tsx` | Caja, cobros, movimientos y cierres |
| `frontend/app/dashboard/reports/page.tsx` | Reportes, PDF/Excel y gráficas |
| `frontend/app/dashboard/settings/page.tsx` | Catálogos y tarifarios |
| `frontend/components/cash/` | Modales de cobro, arqueo y movimientos |
| `frontend/components/stays/` | Registro inicial de grupos |

El dashboard usa `frontend/components/auth-provider.tsx` para sesión y roles.
Cada pantalla debe conservar los permisos recibidos del backend; ocultar un botón
en frontend no reemplaza un guard o validación en NestJS.

La recuperación de acceso se realiza desde Usuarios mediante
`POST /api/users/:id/reset-password`, solo para
administradores. `POST /api/auth/change-password` conserva el cambio obligatorio
de la clave temporal. Los endpoints públicos `auth/forgot-password` y
`auth/reset-password`, junto con la página `/forgot-password`, fueron retirados.
La ayuda permanece en el login.

La limpieza de rutas sin consumidores de la interfaz retiró el cierre y checkout
separados de estadías, la extensión de tiempo y la cancelación de estadías activas.
El tiempo se finaliza en el cobro desde `PaymentsService`; se conservan el inicio
de estadía y la cancelación de registros pendientes. Cocina conserva preparación
y entrega por cantidades (`fulfillment`), sin el antiguo `batch-ready`.
También se retiraron la edición de notas generales de pedido, la edición de datos
personales de usuarios, los listados auxiliares de roles/categorías y el alias
administrativo `reset-access`. Se mantienen las notas por ítem, asignación de
roles, catálogo y recuperación administrativa mediante `reset-password`.

La migración `20261117120000_remove_legacy_password_reset_tokens` elimina solo
`tokens_recuperacion` y los tokens antiguos que pudiera contener. No elimina
usuarios, contraseñas ni auditorías. Su aplicación se realiza con el procedimiento
normal de despliegue de migraciones.

## Datos que requieren especial cuidado

- `Stay` y `StayMember`: ciclo de vida de grupos y personas.
- `Order` y `OrderItem`: pedidos, cortesías, adicionales, agrandados y avance de
  cocina.
- `Payment` y `PaymentDetail`: historial de cobros y sus conceptos; el medio de
  un pago solo se corrige mientras el turno de caja está abierto.
- `CashShift` y `CashMovement`: caja por turno, efectivo, QR y arqueo.
- `PricingScheme`: tarifario vigente; sus precios se fotografían al cobrar.
- `AuditLog`: evidencia de operaciones sensibles.
