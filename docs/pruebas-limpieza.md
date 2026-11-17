# Verificación de la limpieza de los puntos 1 y 2

## Pruebas automáticas sin base de datos

Desde la raíz del proyecto en PowerShell:

```powershell
cd backend
npm test
```

Incluye las reglas de los servicios y `src/cleanup-routes.spec.ts`, que verifica
las 10 rutas retiradas, 21 rutas conservadas y permisos. Esta suite HTTP usa
servicios simulados: no se conecta a PostgreSQL. Las pruebas anteriores de
recuperación administrativa también se mantienen.

Para ejecutar solo las pruebas de rutas de esta limpieza:

```powershell
npm test -- src/cleanup-routes.spec.ts
```

Las dos rutas antiguas que coinciden con patrones dinámicos (`GET /users/roles`
y `PATCH /orders/:id/items/batch-ready`) rechazan sus identificadores con 400.
Las otras ocho devuelven 404. Ninguna ejecuta operaciones del negocio.

Verificaciones de compilación y lint:

```powershell
# Dentro de backend
npm run build
npm run lint

cd ../frontend
npx tsc --noEmit
npm run lint
```

## Recorrido manual con datos de prueba

Con backend y frontend en ejecución, realizar este recorrido en un entorno de
pruebas: los cobros crean registros reales de pagos y caja.

1. Registrar un grupo provisional y cancelarlo antes de iniciarlo. Debe
   desaparecer sin generar un cobro.
2. Registrar otro grupo con dos personas. En Pedidos, agregar productos,
   editar las notas de un ítem e iniciar la estadía. Cocina debe recibir el
   pedido y el reloj debe comenzar en ese momento.
3. En Cocina, confirmar cantidades preparadas. En Pedidos, entregar las
   unidades preparadas. Verificar que las notas por ítem se conserven.
4. En Caja, cobrar una persona: debe registrar su salida y mantener pendiente
   a la otra. Cobrar la segunda persona con los adicionales pendientes: el
   grupo debe quedar finalizado y saldado.
5. Como administrador, crear un usuario de prueba, cambiar sus roles,
   desactivarlo/reactivarlo y restablecer su contraseña. El usuario debe
   ingresar con la clave temporal y cambiarla obligatoriamente.
6. En Configuración, crear un producto de prueba, editarlo, archivarlo y
   desarchivarlo. Confirmar que el catálogo y los filtros sigan funcionando.
7. Consultar historial de Caja y generar el reporte PDF del turno de prueba.

## Alcance

No se modificó el servicio de pagos, el esquema de datos ni el historial de
auditoría en esta etapa. Se conserva la compatibilidad antigua de pagos/Caja
para una revisión posterior. No se ejecutan migraciones para esta limpieza.

Los archivos `*.e2e-spec.ts` son pruebas diferentes que utilizan la base de
datos configurada. No forman parte de `npm test`; deben ejecutarse únicamente
contra una base de pruebas aislada. Se actualizaron las referencias afectadas
por esta limpieza, pero ejecutar `npm run test:e2e` no es necesario para los
comandos de verificación indicados arriba.
