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

## Flujo de Caja

Desde `frontend/`, con las dependencias instaladas y Google Chrome disponible,
ejecutar `npm run test:caja`. Playwright compila el frontend con Webpack y
levanta el sitio en el puerto local 3187. Cada escenario usa un contexto de
navegador nuevo y respuestas de API simuladas. Si falla un escenario, la traza
queda en `frontend/test-results/`.

- **Cajero, en escritorio y móvil.** Abrir con el fondo sugerido, seleccionar
  un integrante, cobrar una venta externa, ver el detalle y activar la impresión
  del comprobante. Corregir el medio a QR, registrar un ingreso y cerrar con
  arqueo. Comprobar los importes, los identificadores enviados y el fondo
  sugerido para el siguiente turno.
- **Administración, en escritorio y móvil.** Abrir el historial de cierres,
  filtrar los cobros por turno y consultar un comprobante histórico sin
  desglose. La acción de corrección corresponde a cobros del turno abierto.
- **Persistencia y auditoría.** Desde `backend/`, sobre una base PostgreSQL
  exclusiva de pruebas con el esquema y los datos iniciales, ejecutar
  `npm run test:e2e -- test/cash-payments.e2e-spec.ts`. Esta suite opera sobre
  turnos y estadías y prepara una cuenta de prueba. Verifica apertura, pagos,
  detalles históricos, corrección del medio, auditoría con el usuario y el
  turno, bloqueo de correcciones tras el cierre, arqueo y fondo siguiente.

## Flujo de Pedidos

En `frontend/`, ejecutar `npm run test:pedidos` con Google Chrome instalado.
La configuración de Playwright es la misma que para Caja. Cada escenario se
ejecuta en escritorio y móvil con una API simulada.

- Abrir el grupo con el enlace que usa Caja, completar su cupo de cortesías e
  iniciar la estadía con la primera comanda.
- Editar una cortesía con una comanda ya enviada. Si otro mesero usa el último
  cupo, comprobar el aviso, reducir la cantidad y guardar conservando la nota.
- En una venta externa, agregar y eliminar un adicional, cancelar el registro
  provisional y comprobar el regreso a Caja.
- En una estadía activa, cancelar una edición, guardar cantidades, agrandados
  y notas mientras hay un refresco pendiente, enviar a Cocina y entregar en dos
  tandas según las cantidades normales y agrandadas preparadas.

En `backend/`, ejecutar `npm run test:e2e -- test/orders.e2e-spec.ts test/stays.e2e-spec.ts`
sobre una base exclusiva de pruebas con el esquema y los datos iniciales. Estas
suites verifican el ciclo de la estadía, la creación concurrente de borradores,
el cupo al agregar o editar cortesías concurrentemente y el envío único a Cocina. Al editar y enviar se
comprueban también los registros de auditoría. Para verificar las reglas de
entrega parcial ejecutar `npm test -- src/orders/orders.service.spec.ts`.

## Flujo de Cocina

Desde `frontend/`, ejecutar `npm run test:cocina` con Google Chrome instalado.
Los recorridos de escritorio y móvil verifican la preparación por tandas,
las notas, el plegado de grupos, los filtros y el retiro tras la entrega.
También prueban la recuperación de un fallo parcial y el aviso de una comanda
nueva durante el refresco con el sonido activado o silenciado.

En PostgreSQL de pruebas, la suite `test/orders.e2e-spec.ts` comprueba que
Pedidos ve las unidades confirmadas en Cocina, que su preparación queda en
auditoría y que una línea entregada desaparece de la cola.

## Flujo de Usuarios

Desde `frontend/`, ejecutar `npm run test:usuarios`. Playwright prueba en
escritorio y móvil el alta, la sugerencia de nombre de usuario, la entrega de
la clave temporal, los roles, la activación y la eliminación. También verifica
la búsqueda, los filtros, la paginación, las acciones bloqueadas sobre la cuenta
propia y el mensaje que recibe el administrador si hay historial vinculado.
Los datos y el portapapeles de estos recorridos son simulados.

Desde `backend/`, la suite `npm run test:e2e -- test/auth.e2e-spec.ts` verifica
el acceso con clave temporal, el cambio obligatorio, los roles y la protección
de cuentas propias o con historial. Ejecutarla en una base exclusiva de pruebas.

### Limpieza de cuentas creadas por las pruebas de Usuarios

Desde `backend/`, revisa la lista de cuentas y turnos de la base configurada
mediante `DATABASE_URL`. La vista previa solo consulta la base.

```powershell
npm run db:limpiar-pruebas
```

Para aplicar la limpieza revisada, con las pruebas detenidas:

```powershell
npm run db:limpiar-pruebas -- --aplicar
```

El comando comprueba el usuario, nombre, apellido y correo generados por
`test/auth.e2e-spec.ts`. Conserva las cuentas iniciales de la semilla y las
cuentas que tengan vínculos operativos, salvo el turno cerrado que la prueba
de eliminación registra con Bs 100 de apertura y cierre, sin fondo para el
siguiente turno, pagos ni movimientos. La eliminación de las cuentas y de
esos turnos se registra en auditoría dentro de la misma transacción. Los
eventos anteriores de auditoría se conservan. Repetir el comando sin cuentas
pendientes no genera cambios.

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
