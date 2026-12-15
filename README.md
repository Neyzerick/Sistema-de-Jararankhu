# Jararanco Anticafé — Sistema de Gestión y Control de Tiempo

Sistema web integral de gestión y control para **Jararanco Anticafé**, un modelo de negocio anticafé donde los clientes pagan principalmente por su tiempo de permanencia y por los productos consumidos.

---

## 🏗️ Arquitectura del Proyecto

```
jararanco/
├── backend/              # API REST con NestJS 12, Prisma 7.10, PostgreSQL 18
│   ├── prisma/           # Schema, migraciones y seed de base de datos
│   ├── src/
│   │   ├── prisma/       # Servicio global PrismaClient con Driver Adapter pg
│   │   ├── auth/         # Autenticación JWT, Guards y decoradores RBAC
│   │   ├── users/        # Gestión de usuarios, roles y activación
│   │   ├── tables/       # Gestión y disponibilidad de mesas y espacios
│   │   ├── stays/        # Control de tiempo en vivo, estadías y tarifas
│   │   ├── audit/        # Registro de auditoría de acciones del sistema
│   │   ├── app.module.ts
│   │   └── main.ts       # Configuración global de pipes, CORS y prefijo /api
│   └── test/             # Tests unitarios y de integración E2E (18 tests)
├── frontend/             # Aplicación Next.js 16 (App Router), React 19, Tailwind CSS
│   ├── app/
│   │   ├── login/        # Pantalla de inicio de sesión responsive
│   │   ├── dashboard/    # Panel de control por rol
│   │   │   ├── stays/    # Tablero táctil de mesas, cronómetros y estadías
│   │   │   └── users/    # Gestión de usuarios y asignación de roles
│   │   ├── layout.tsx    # Proveedor de autenticación global y estilos Jararankhu
│   │   └── page.tsx      # Redirección inteligente según estado de sesión
│   ├── components/       # AuthProvider y componentes UI
│   └── lib/              # Cliente HTTP (apiFetch) y utilidades de token
└── README.md
```

---

## CAPTCHA del login

El login muestra una imagen PNG con un código alfanumérico de cuatro caracteres,
como `MC2M`. El backend guarda la respuesta en memoria durante cinco minutos y
consume el reto al validarlo. El formulario pide otra imagen al pulsar **Cambiar
código** o tras un intento fallido.

## 👥 Roles y Permisos

El sistema implementa control de acceso basado en roles (**RBAC**). Un usuario puede tener múltiples roles asignados simultáneamente:

| Rol | Permisos en el Sistema |
| :--- | :--- |
| `ADMINISTRADOR` | Acceso total: creación/edición de mesas, configuración de tarifas de tiempo, historial completo, gestión de usuarios y roles. |
| `CAJERO` | Visualización de mesas, apertura y finalización de estadías (check-out con desglose monetario), control de turnos y cobros. |
| `MESERO` | Interfaz mobile-first para abrir estadías, monitorear cronómetros en vivo, marcar bebidas de cortesía y reubicar mesas. |
| `COCINERO` | Preparación de pedidos y comandas (fase posterior). |

---

## ⏱️ Control de Tiempo y Tarifas (Sprint 2)

- **Cálculo de Permanencia**: Cronómetro en tiempo real horas:minutos:segundos en el navegador.
- **Fórmula de Cobro**:
  * Margen de tolerancia de gracia configurable (ej. 5 minutos; si se retiran antes, costo 0).
  * Tiempo mínimo configurable (ej. 30 minutos).
  * Cálculo proporcional por minuto transcurrido a partir del precio por hora por persona.
  * Costo final = `(minutos_facturables / 60) * precio_por_hora * personas`.
- **Cortesía de Bienvenida**: Registro interactivo de bebida de cortesía (☕) por estadía para evitar duplicados.
- **Reubicación de Mesa**: Permite mudar un grupo a otra mesa disponible preservando el tiempo acumulado sin cortes.

---

## 🚀 Requisitos Previos

- **Node.js** >= 22 (recomendado v24+)
- **PostgreSQL** >= 16 (verificado con PostgreSQL 18.6)
- **Base de datos local creada**: `jararanco`
- **npm** >= 10

---

## ⚙️ Configuración del Entorno

### Backend (`backend/.env`)

```env
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/jararanco?schema=public"
JWT_SECRET="jararanco-dev-secret-change-in-production"
# La sesión se renueva con interacción humana y cierra tras una hora sin actividad.
SESSION_IDLE_TIMEOUT="1h"
PORT=3001
ADMIN_INITIAL_PASSWORD="define-una-contrasena-inicial-unica-y-segura"
```

### Frontend (`frontend/.env.local`) (Opcional en desarrollo)

```env
NEXT_PUBLIC_API_URL="http://localhost:3001/api"
```

---

## 🛠️ Instalación y Puesta en Marcha

### 1. Base de Datos, Migraciones y Seed

Desde la carpeta `backend/`:

```bash
cd backend

# Instalar dependencias
npm install --legacy-peer-deps

# Ejecutar migraciones de Prisma
npx prisma migrate dev

# Reiniciar una base local desde cero y cargar datos iniciales
# (usuarios, cortesías, adicionales y tarifario oficial activo)
npm run db:reset
```

> **Cuenta inicial creada por el seed:**
> - **Usuario:** `admin`
> - **Contraseña:** el valor privado de `ADMIN_INITIAL_PASSWORD` configurado en `backend/.env`.
> - **Rol:** `ADMINISTRADOR`

### 2. Ejecución del Backend

```bash
cd backend
npm run start:dev
```
*API disponible en:* `http://localhost:3001/api`

#### Cómo probar la API con Swagger UI

Con el backend en desarrollo, abre [Swagger UI](http://localhost:3001/api/docs).
En **Sistema**, despliega **GET /api**, pulsa **Try it out** y luego **Execute**.
En **Server response** verás el código `200` y el texto `Jararankhu`.
También puedes consultar **GET /api/public/menu** para ver el menú por categoría.
Ambas consultas son públicas y de solo lectura.

Para probar una operación con candado, usa **Authorize** con un token de acceso
vigente de tu sesión de pruebas. Los permisos corresponden al rol de esa cuenta.
Swagger envía peticiones reales al backend. Usa datos de prueba para crear
pedidos, registrar cobros o cerrar caja. La documentación se desactiva con
`NODE_ENV=production`. El documento OpenAPI está en `/api/docs-json` en desarrollo.

### 3. Ejecución del Frontend

```bash
cd frontend
npm run dev
```
*Aplicación web en:* `http://localhost:3000`

---

## 🧪 Pruebas Automatizadas

```bash
# Backend: Pruebas unitarias y de integración E2E
cd backend
npm run test:e2e

# Backend: Compilación y Linter
npm run build
npm run lint

# Frontend: Tipado y compilación de producción
cd ../frontend
npx tsc --noEmit
npm run build
```

---

## 📦 Estado del Proyecto

- [x] **Sprint 1 — Autenticación y Usuarios**: JWT, roles dinámicos, guardias RBAC, gestión de usuarios, auditoría, PostgreSQL 18 + Prisma 7.10.
- [x] **Sprint 2 — Estadías y Control de Tiempo**: Catálogo de mesas, check-in de grupos, cronómetros en vivo, cambio de mesa, bebida de cortesía, finalización de estadía con cálculo tarifario e historial.
- [ ] **Sprint 3 — Pagos y Caja**: Turnos de caja, cobros, formas de pago y balance.
- [ ] **Sprint 4 — Gastos**: Registro de egresos y compras del negocio.
- [ ] **Sprint 5 — Reportes e Integración MVP**: Reportes de ocupación, ventas y recaudación.


## PRUEBA PILOTO
```bash
cd backend

# ADVERTENCIA: elimina todos los datos de la base local configurada.
# Deja creada una base lista para desarrollo con catálogo y tarifario oficial.
npm run db:reset

npx prisma studio
```

# Terminal 1
```bash
cd backend
npm run build
npm run start:prod
```


# Terminal 2
```bash
cd frontend
npm run build -- --webpack
npm run start -- --hostname 0.0.0.0
```
