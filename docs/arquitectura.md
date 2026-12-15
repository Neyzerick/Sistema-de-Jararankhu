# Arquitectura de Jararankhu

## Vista general

El frontend Next.js usa `frontend/lib/cliente-api.ts`, que llama al proxy same-origin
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

Las columnas de PostgreSQL usan nombres en español. Prisma las vincula con
`@map` a los campos que usan los servicios y la API. Si una migración renombra
columnas, se aplica con el backend detenido. Antes de volver a iniciarlo se
regenera el cliente de Prisma con `npx prisma generate`.

Configuración → Respaldos usa `GET` y `POST /api/settings/backups`, con acceso
exclusivo de administrador. El backend ejecuta `pg_dump` en formato Custom y
guarda el `.dump` terminado en la carpeta `BACKUP_DIRECTORY`.
En Windows, la carpeta por defecto es `%LOCALAPPDATA%\Jararankhu\Respaldos`
de la cuenta que ejecuta NestJS. Si `pg_dump` no está en su `PATH`, se configura
`PG_DUMP_PATH` con la ruta absoluta al ejecutable de PostgreSQL.

## Frontend

| Pantalla o componente | Responsabilidad |
| --- | --- |
| `frontend/app/dashboard/page.tsx` | Panel principal de estadías y grupos |
| `frontend/app/dashboard/orders/page.tsx` | Consumos y pedidos del grupo |
| `frontend/app/dashboard/kitchen/page.tsx` | Preparación y entrega en cocina |
| `frontend/app/dashboard/cash/page.tsx` | Caja, cobros, movimientos y cierres |
| `frontend/app/dashboard/reports/page.tsx` | Reportes, PDF/Excel y gráficas |
| `frontend/app/dashboard/settings/page.tsx` | Catálogos y tarifarios |
| `frontend/components/caja/` | Apertura y resumen del turno, movimientos, cobros, tarjetas de pendientes, arqueo, historial y comprobante |
| `frontend/components/estadias/` | Registro inicial de grupos |
| `frontend/components/pedidos/` | Catálogo, grupos, borrador, edición de productos y entrega de comandas |
| `frontend/components/cocina/` | Controles del tablero, grupos, tarjetas de comanda y selección de unidades por producto |
| `frontend/components/configuracion/` | Edición de productos, orden por sección y tarifarios |
| `frontend/components/usuarios/` | Directorio de empleados, alta y edición con roles, estado de acceso, claves temporales y eliminación |

La ruta `/dashboard/orders` compone los paneles de catálogo y grupos. Cada
panel conserva sus filtros. En el detalle de un grupo aparecen el borrador
editable y las comandas enviadas. `use-pedidos.ts` coordina la selección,
las operaciones de la API y el refresco cada diez segundos. Caja abre el grupo
mediante `?stayId=…`. El inicio de la estadía y el envío de la primera comanda
se confirman juntos en el backend. Los envíos posteriores usan la ruta de pedidos.
Ambas rutas comparten `dispatch-order.ts`, que aplica el destino guardado en cada
ítem y deja listos los ítems de entrega directa.

Configuración edita cada fila de la tabla con un borrador local. Orden del menú mantiene
un borrador por sección mientras se edita y confirma la lista completa en
`PATCH /api/settings/catalog/order`. La API valida el orden previo para evitar
sobrescribir otro cambio. La vista previa del mesero usa la cuadrícula y las
tarjetas de Pedidos. Muestra los productos disponibles según el orden del
borrador y permite simular el panel de celular o de computadora.
Al guardar un producto con una foto, el proxy reenvía la solicitud multipart a
Configuración. El backend valida y convierte la foto a WebP y guarda los datos del
producto y la imagen en una sola transacción. Cada producto conserva una sola foto
subida en la tabla `fotos_items_menu`. Una URL pública con un identificador nuevo
por versión permite mostrarla en el catálogo y en los menús. Las rutas de las
imágenes anteriores siguen siendo compatibles.
La pestaña Categorías usa `/api/settings/categories` para gestionar el ciclo de vida
de las categorías del menú. Archivar con traslado actualiza la categoría y sus
productos en una transacción. El catálogo y Pedidos consultan el nombre vigente
para agruparlos y mostrarlos.

En Cocina, `use-cocina.ts` consulta las comandas enviadas y actualiza el tablero
cada diez segundos. `use-preparacion.ts` conserva la selección mientras se
cambia de filtro o se pliega un grupo. Al confirmar, envía las cantidades de
cada producto a `fulfillment`. Pedidos consulta ese avance para entregar a mesa.

El dashboard usa `frontend/components/proveedor-sesion.tsx` para sesión y roles.

Las dos rutas de acceso en `frontend/pages/api/auth/` usan el socket Node para
obtener la IP en LAN y comparten con las demás rutas el proxy y las cookies.
Configura el mismo `AUDIT_PROXY_SECRET` privado en Next.js y NestJS. Para
Cloudflare Tunnel, configura además `AUDIT_CLOUDFLARE_PEER` en Next.js con la
IP del conector que sobrescribe `CF-Connecting-IP`. Ese origen debe estar
reservado al proxy confiable. Si el túnel y los clientes comparten un mismo
interlocutor, aísla el conector antes de confiar en ese encabezado.
En conexiones directas se usa la IP del socket. El navegador se conserva como
User-Agent en `registros_auditoria.navegador`. Las filas históricas conservan
valores nulos para ambos campos.
La sección Registro de accesos consulta `GET /api/users/access-logs`, una ruta
de solo lectura para administradores que entrega los ingresos y salidas con
paginación por cursor.

En Caja, la página coordina el turno, la selección de integrantes y la recarga
de los datos al confirmar una operación. Las pestañas y tarjetas reciben esos
datos y comunican las acciones a la página. El comprobante recibe el pago
seleccionado con los campos definidos en `tipos-cobro.ts` y muestra el detalle
histórico. El registro de grupos pertenece a `components/estadias/` y el cálculo
de tarifas compartido con Configuración está en `lib/tarifas-estadia.ts`.
Pedidos calcula la Yapa sobre los umbrales guardados al iniciar la estadía.
El canje queda en el ítem con su integrante y umbral, y se valida dentro del
bloqueo por estadía. Cocina conserva el destino del producto. Caja y Reportes
distinguen la Yapa como beneficio de Bs 0.
Cada pantalla debe conservar los permisos recibidos del backend; ocultar un botón
en frontend no reemplaza un guard o validación en NestJS.

La ruta pública `frontend/app/menu/page.tsx` permite consultar el menú desde un
QR sin autenticación. Solicita `GET /api/public/menu` mediante el proxy
same-origin. Ese endpoint se limita a productos adicionales disponibles, no
archivados y pertenecientes a categorías activas; entrega únicamente nombre,
descripción, imagen, precio y categoría. No reutiliza las rutas administrativas de
Configuración ni expone datos operativos, de caja o de usuarios.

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
También se retiraron la edición de notas generales de pedido, los listados
auxiliares de roles/categorías y el alias administrativo `reset-access`.
La edición de datos y roles de usuario se realiza mediante `PATCH /users/:id/profile`.
Se mantienen las notas por ítem, catálogo y recuperación administrativa mediante
`reset-password`.

La migración `20261117120000_remove_legacy_password_reset_tokens` elimina solo
`tokens_recuperacion` y los tokens antiguos que pudiera contener. No elimina
usuarios, contraseñas ni auditorías. Su aplicación se realiza con el procedimiento
normal de despliegue de migraciones.

## Datos que requieren especial cuidado

- `Stay` y `StayMember`: ciclo de vida de grupos y personas.
- `Order` y `OrderItem`: pedidos, cortesías, adicionales, agrandados, avance
  y valores de precio y destino guardados al agregar cada ítem.
- `Payment` y `PaymentDetail`: historial de cobros y sus conceptos; el medio de
  un pago solo se corrige mientras el turno de caja está abierto.
- `POST /api/payments/checkouts` devuelve un corte firmado por el servidor para
  la ventana de pago. Caja mantiene el corte en memoria mientras la ventana
  está abierta. La confirmación valida los cargos vigentes y registra el pago
  con el corte aplicado en la misma transacción.
- `CashShift` y `CashMovement`: caja por turno, efectivo, QR y arqueo.
- `PricingScheme`: tarifario vigente; sus precios se fotografían al cobrar.
- `AuditLog`: evidencia de operaciones sensibles.
