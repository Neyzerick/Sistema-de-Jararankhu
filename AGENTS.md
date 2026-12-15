# Jararankhu: guía persistente para Codex

## Propósito

Jararankhu es un sistema de operación para un anticafé: administra grupos,
estadías por tiempo, pedidos, cocina, cobros, caja y reportes.

## Stack y estructura

- `backend/`: NestJS, Prisma y PostgreSQL. API bajo el prefijo `/api`.
- `frontend/`: Next.js App Router, React y Tailwind CSS.
- El esquema y las migraciones están en `backend/prisma/`.
- Consulta `docs/reglas-negocio.md` cuando cambies un flujo funcional y
  `docs/arquitectura.md` para ubicar módulos y pantallas.

## Reglas de trabajo

- Para cambios pequeños, responde brevemente, revisa solo los archivos relevantes
  y limita la salida de las herramientas. Ejecuta las verificaciones del proyecto
  que correspondan y resume sus resultados. Amplía la investigación solo si
  aparece un fallo o una dependencia que lo justifique.
- Mantén el cambio dentro del módulo afectado; no modifiques pantallas ajenas
  solo para reutilizar estilos o lógica.
- Toda modificación de dinero, pagos, pedidos o caja debe conservar la
  trazabilidad: validación en backend, datos históricos y registro de auditoría.
- No edites manualmente la base de datos para sustituir una migración de Prisma.
- No uses `prisma migrate reset` salvo una solicitud explícita; elimina datos.
- Conserva la interfaz responsive, en especial las pantallas de Caja, Pedidos,
  Cocina y Reportes.
- No expongas secretos de `.env`, contraseñas, tokens ni la URL de conexión.

## Verificación

Para cambios backend relevantes ejecuta, según corresponda:

```powershell
cd backend
npm test
npm run build
npm run lint
```

Para cambios frontend:

```powershell
cd frontend
npx tsc --noEmit
npm run lint
```

Ejecuta `npx prisma migrate deploy` únicamente cuando haya una migración nueva
que deba aplicarse a la base configurada. Reporta claramente pruebas, advertencias
y migraciones ejecutadas.
