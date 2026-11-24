# Frontend de Jararankhu

Jararankhu opera un anticafé. El frontend usa Next.js, React, TypeScript y Tailwind CSS para presentar el menú público y las pantallas de trabajo del personal.

```powershell
npm run dev
```

La aplicación se abre en `http://localhost:3000`. El proxy de Next.js reenvía las solicitudes de `/api` al backend NestJS. La variable `BACKEND_URL` define el destino del proxy. Consulta `.env.example` y la [arquitectura del sistema](../docs/arquitectura.md) para ubicar la configuración y los módulos.

## Cómo leer el código para la defensa

Empieza por el archivo `page.tsx` del flujo. La página organiza los componentes. Los archivos `use-*.ts` contienen hooks propios que coordinan estado, consultas y acciones. Los archivos `tipos-*.ts` describen los datos que usa cada módulo.

1. **Acceso y roles.** El [formulario de ingreso](components/acceso/formulario-ingreso.tsx) llama al [proveedor de sesión](components/proveedor-sesion.tsx). El [proxy de Next.js](app/api/%5B...path%5D/route.ts) guarda el token en una cookie `HttpOnly`. El proveedor consulta el perfil y aplica los [permisos de navegación](lib/permisos-sesion.ts). El servidor verifica los permisos de cada solicitud.
2. **Registro y pedidos.** [Caja](app/dashboard/cash/page.tsx) registra un grupo pendiente y abre su ficha en Pedidos. [El hook de pedidos](components/pedidos/use-pedidos.ts) maneja el borrador, las cortesías y las yapas. Al iniciar la estadía, el servidor inicia el reloj y envía la primera comanda si el borrador tiene productos.
3. **Cocina y entrega.** [El hook de cocina](components/cocina/use-cocina.ts) consulta comandas cada diez segundos. [La preparación](components/cocina/use-preparacion.ts) registra cantidades normales y agrandadas por producto. El mesero confirma en Pedidos la entrega de las unidades preparadas.
4. **Turno y cobro.** [Caja](app/dashboard/cash/page.tsx) reúne el turno, las estadías pendientes y la selección de integrantes. [El modal de cobro](components/caja/modal-cobro.tsx) calcula un importe preliminar y permite distribuirlo entre efectivo y QR. El servidor valida y registra el cobro. Después de la confirmación, la pantalla actualiza el turno.
5. **Reportes y administración.** [Reportes](app/dashboard/reports/page.tsx) consulta los totales y recibe los archivos PDF y Excel del servidor. [Configuración](app/dashboard/settings/page.tsx) administra el catálogo y los tarifarios. [Usuarios](components/usuarios/use-usuarios.ts) gestiona roles, acceso y claves temporales.
6. **Menú público.** [El componente del menú](components/menu-publico.tsx) consulta un catálogo de solo lectura desde `/api/public/menu`. El visitante puede abrirlo desde el QR sin iniciar sesión.

Cuando te pregunten por una acción, sigue el recorrido **evento de la pantalla → función del componente o del hook → solicitud a la API → actualización de la pantalla**. Por ejemplo, en un cobro mixto, el modal comprueba la suma de efectivo y QR, envía el detalle a `/payments` y actualiza Caja al recibir la confirmación.

## Nombres técnicos que vas a encontrar

En [el registro de grupos](components/estadias/modal-registrar-grupo.tsx), Caja pasa las propiedades `formulario`, `alCambiar`, `alCerrar` y `alConfirmar`. El modal lee `formulario.cantidadPersonas` para mostrar cuántos integrantes hay. Al pulsar «+», llama a `alCambiar` con la nueva cantidad. Al confirmar el registro, Caja envía esa cantidad en el campo `peopleCount` que reconoce el servidor.

En un botón puedes ver `onClick={alCerrar}`. React reconoce el evento `onClick` y ejecuta la función `alCerrar` que recibió el componente.

- Next.js usa `page.tsx`, `layout.tsx`, `loading.tsx` y `route.ts` para reconocer páginas, diseños, pantallas de carga y controladores HTTP. Las carpetas bajo `app/` representan las URLs vigentes.
- React define `useState` para guardar estado y `useEffect` para sincronizar efectos como consultas y temporizadores. Los hooks propios usan el prefijo `use`, como en `usePedidos`.
- Los campos `stayId` (identificador de estadía), `amountCash` (importe en efectivo) y `mustChangePassword` (cambio de clave obligatorio) pertenecen al contrato con el backend. `consultarApi`, en [cliente-api.ts](lib/cliente-api.ts), centraliza las solicitudes JSON y los errores.

## Verificación

```powershell
npx tsc --noEmit
npm run lint
npx playwright test --config pruebas/configuracion-flujos.ts
```
