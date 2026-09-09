# Jararanco Anticafé — Sistema de Gestión y Control de Tiempo

Sistema web integral de gestión y control para **Jararanco Anticafé**, un modelo de negocio anticafé donde los clientes pagan por su tiempo de permanencia y por los productos consumidos.

---

## 🏗️ Arquitectura del Proyecto

```
jararanco/
├── backend/              # API REST con NestJS 12, Prisma 7, PostgreSQL 18
│   ├── prisma/           # Schema, migraciones y seed de base de datos
│   ├── src/
│   │   ├── prisma/       # Servicio global PrismaClient con Driver Adapter pg
│   │   ├── auth/         # Autenticación JWT, Guards y decoradores RBAC
│   │   ├── users/        # Gestión de usuarios, roles y activación
│   │   ├── audit/        # Registro de auditoría de acciones del sistema
│   │   ├── app.module.ts
│   │   └── main.ts       # Configuración global de pipes, CORS y prefijo /api
│   └── test/             # Tests unitarios y de integración E2E
├── frontend/             # Aplicación Next.js 16 (App Router), React 19, Tailwind CSS
│   ├── app/
│   │   ├── login/        # Pantalla de inicio de sesión responsive
│   │   ├── dashboard/    # Panel de control por rol y gestión de usuarios
│   │   ├── layout.tsx    # Proveedor de autenticación global
│   │   └── page.tsx      # Redirección inteligente según estado de sesión
│   ├── components/       # AuthProvider y componentes UI
│   └── lib/              # Cliente HTTP (apiFetch) y utilidades de token
└── README.md
```

---

## 👥 Roles del Sistema

El sistema implementa control de acceso basado en roles (**RBAC**). Un usuario puede tener múltiples roles asignados simultáneamente:

| Rol | Descripción |
| :--- | :--- |
| `ADMINISTRADOR` | Acceso total al sistema, creación y gestión de usuarios y roles. |
| `CAJERO` | Cobros, apertura y cierre de turnos de caja, movimientos de efectivo. |
| `MESERO` | Atención de mesas, registro de estadías, pedidos de clientes. |
| `COCINERO` | Visualización y preparación de comandas en cocina. |

---

## 🚀 Requisitos Previos

- **Node.js** >= 22 (recomendado v24+)
- **PostgreSQL** >= 16 (verificado con PostgreSQL 18.6)
- **Base de datos creada**: `jararanco`
- **npm** >= 10

---

## ⚙️ Configuración del Entorno

### Backend (`backend/.env`)

Crea o revisa el archivo `backend/.env` con los siguientes parámetros:

```env
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/jararanco?schema=public"
JWT_SECRET="jararanco-dev-secret-change-in-production"
JWT_EXPIRATION="8h"
PORT=3001
```

### Frontend (`frontend/.env.local`) (Opcional en desarrollo)

```env
NEXT_PUBLIC_API_URL="http://localhost:3001/api"
```

---

## 🛠️ Instalación y Puesta en Marcha

### 1. Base de Datos y Migraciones

Desde la carpeta `backend/`:

```bash
cd backend

# Instalar dependencias
npm install --legacy-peer-deps

# Ejecutar migraciones de Prisma
npx prisma migrate dev

# Ejecutar el seed (crea los roles y el usuario admin inicial)
npx tsx prisma/seed.ts
```

> **Usuario inicial creado por el seed:**
> - **Usuario**: `admin`
> - **Contraseña**: `admin123`
> - **Rol**: `ADMINISTRADOR`

### 2. Ejecución del Backend

```bash
cd backend
npm run start:dev
```

El backend iniciará en: `http://localhost:3001/api`

### 3. Ejecución del Frontend

Desde la carpeta `frontend/`:

```bash
cd frontend

# Instalar dependencias si no se han instalado
npm install

# Iniciar en modo desarrollo
npm run dev
```

El frontend iniciará en: `http://localhost:3000`

---

## 🧪 Pruebas Automatizadas

### Backend

```bash
cd backend

# Pruebas unitarias
npm run test

# Pruebas de integración E2E (autenticación, roles, CRUD de usuarios)
npm run test:e2e

# Análisis estático de código (linter)
npm run lint

# Compilación TypeScript
npm run build
```

### Frontend

```bash
cd frontend

# Verificación de tipos TypeScript
npx tsc --noEmit

# Compilación de producción Next.js
npm run build
```

---

## 📦 Estado Actual — Sprint 1 Completado

- [x] Conexión PostgreSQL + Prisma 7 con `@prisma/adapter-pg`
- [x] Modelos de base de datos: `User`, `Role`, `UserRole`, `AuditLog`
- [x] Migraciones y Script de Seed con contraseña hasheada (bcrypt)
- [x] Autenticación JWT con expiración configurable
- [x] Guards de autenticación (`JwtAuthGuard`) y roles (`RolesGuard`)
- [x] Endpoints protegidos en backend con prefijo global `/api`
- [x] Registro de auditoría (`AuditService`)
- [x] Frontend Next.js responsive con tema temático cálido (café)
- [x] Pantalla de Login con validación y manejo de errores
- [x] Dashboard con vista diferenciada y módulos según rol
- [x] Módulo completo de Gestión de Usuarios (creación, multi-rol, activar/desactivar)
- [x] 100% de tests E2E y unitarios pasando sin errores
