# Limpieza de código y guía de lectura

## Del registro de un grupo a su primera comanda

Imagina que dos personas llegan a las 15:00, el mesero anota dos bebidas y pulsa «Iniciar estadía» a las 15:07. Las 15:07 son el inicio para calcular el tiempo de ambas personas y, si se envían las bebidas en ese momento, también el inicio de la espera de esa comanda.

1. **Registrar.** En Caja, `registrarGrupoDesdeCaja` envía los datos a `POST /api/stays`. En el backend, `registerStay` guarda el grupo como `PENDIENTE` y crea un registro por persona. La respuesta incluye cero minutos transcurridos y una estimación para las horas solicitadas. [Pantalla de Caja](../frontend/app/dashboard/cash/page.tsx) · [Servicio de Estadías](../backend/src/stays/stays.service.ts)
2. **Armar el borrador.** Al seleccionar el grupo en Pedidos, el mesero puede agregar o quitar productos. El borrador conserva su fecha de envío vacía y todavía puede editarse. [Pantalla de Pedidos](../frontend/components/pedidos/use-pedidos.ts)
3. **Iniciar.** En `startStay`, la condición `status: 'PENDIENTE'` permite una sola transición a `ACTIVA`. El servidor fija la hora del grupo y de sus integrantes activos, y guarda los umbrales de Yapa del tarifario para esa estadía de sala. Si encuentra un borrador con productos, lo despacha en la misma transacción y crea el siguiente borrador. Una mesa puede iniciar sin consumos. Para confirmar una venta externa se exige al menos un producto y su costo de tiempo es cero. [Inicio de la estadía](../backend/src/stays/stays.service.ts) · [Despacho de la comanda](../backend/src/orders/dispatch-order.ts)
4. **Cancelar antes de iniciar.** Si el grupo se retira a las 15:05, `cancelPendingStay` comprueba que siga pendiente. Elimina primero los integrantes y luego la estadía. La base elimina por cascada sus pedidos e ítems. La auditoría conserva quién canceló el registro. [Servicio de Estadías](../backend/src/stays/stays.service.ts)

## Seguir una comanda de principio a fin

Para estudiar Pedidos y Cocina, sigue una tanda con un producto de cocina y otro de entrega directa. Observa cuándo cambian el pedido completo, cada producto y las cantidades de cada tamaño.

1. En [use-pedidos.ts](../frontend/components/pedidos/use-pedidos.ts), empieza por `seleccionarGrupo`. Al abrir un grupo, la pantalla recupera o crea su borrador. En `getOrCreateOrder`, el backend bloquea la estadía antes de buscar el borrador para que dos pestañas puedan recuperar el mismo. [Servicio de pedidos](../backend/src/orders/orders.service.ts)
2. Lee `addItem` en ese mismo servicio. Al agregar un producto, el backend guarda su destino y precio. Para sumar cantidades a una línea existente comprueba, entre otras cosas, que coincidan precio, destino y notas. Así una modificación posterior del catálogo puede dar lugar a una línea distinta.
3. Para la primera tanda, `startStay` inicia la estadía y despacha el borrador con productos en una transacción. Para una estadía ya activa, `sendToKitchen` comprueba que el pedido siga pendiente, le asigna el número de tanda y deja un borrador disponible para el próximo envío. Ambos caminos llaman a `dispatchOrder`. [Inicio de estadía](../backend/src/stays/stays.service.ts) · [Despacho](../backend/src/orders/dispatch-order.ts)
4. En `dispatchOrder`, el producto de entrega directa queda listo y ya cuenta como preparado. El de cocina queda en preparación, al igual que la comanda completa. En Cocina, `confirmarSeleccion` registra cuántas unidades normales y agrandadas están preparadas. Si se interrumpe una confirmación con varios productos, el tablero vuelve a consultar el avance guardado. [Selección en Cocina](../frontend/components/cocina/use-preparacion.ts)
5. En `entregarUnidadesPreparadas`, Pedidos permite entregar lo disponible aunque queden unidades en preparación. En el backend, `updateItemFulfillment` valida los totales por tamaño. Después, `syncOrderStatus` recalcula el estado de la comanda a partir de todos sus productos vigentes. La actualización y su auditoría se guardan en la misma transacción. [Preparación y entrega](../backend/src/orders/order-fulfillment.service.ts)

## Cuando una persona paga y la otra se queda

Ana y Luis entraron a las 15:07. A las 16:07 Ana pide su cuenta. Quiere pagar en efectivo su hora de sala y una de las dos unidades de un adicional. Luis se queda y más tarde paga por QR. Sigue el recorrido en este orden.

1. **Caja abre la cuenta de Ana.** En la pantalla, `abrirCobro` envía a `POST /api/payments/checkouts` el identificador de la estadía y el de Ana. En el servidor, `openCheckout` comprueba el turno abierto y fija una hora de corte. Aunque el cajero tarde unos minutos en recibir el dinero, el tiempo de Ana se calcula hasta las 16:07. Si cierra la ventana y abre otra, el servidor toma un nuevo corte. [Pantalla de Caja](../frontend/app/dashboard/cash/page.tsx) · [Servicio de cobros](../backend/src/payments/payments.service.ts)
2. **El cajero elige qué consumos entran.** En la ventana selecciona una unidad del adicional y confirma. El servidor comprueba qué unidades quedan pendientes y usa el precio guardado en el pedido. Una bebida de cortesía tiene precio base cero, aunque su agrandado puede tener costo. Si los consumos cambiaron desde que se abrió la ventana, se puede actualizar el detalle conservando el corte de Ana. [Ventana de cobro](../frontend/components/caja/modal-cobro.tsx) · [Revisión de la cuenta](../backend/src/payments/payment-checkout.ts)
3. **El pago guarda lo ocurrido.** En `processPaymentWithCheckout`, busca primero `membersToCharge` y después `orderItemsToCharge`. El comprobante conserva el tiempo y la tarifa de Ana, además de la cantidad y el precio del adicional. Ana queda finalizada y pagada. Luis sigue activo desde las 15:07 y queda una unidad por cobrar. Si se pierde la respuesta a la confirmación, el servidor reconoce el intento al reintentarlo y recupera el comprobante guardado. [Servicio de cobros](../backend/src/payments/payments.service.ts)
4. **Luis liquida la mesa.** Su ventana tiene su propia hora de corte. Como es el último integrante pendiente, la liquidación incluye la unidad restante y los demás cargos pendientes del grupo. Busca `allSettled` para ver dónde el servidor comprueba que todo quedó saldado antes de finalizar la estadía. Cada cobro conserva su comprobante. [Liquidación del grupo](../backend/src/payments/payments.service.ts)
5. **Caja cierra el turno.** Supón que ambos pagan en el mismo turno, que el fondo inicial es de Bs 100, que Ana paga Bs 10 en efectivo y Luis Bs 12 por QR, y que no hay otros pagos ni movimientos. Se recaudaron Bs 22. El efectivo esperado en el cajón es de Bs 110 y el saldo QR es de Bs 12. Si al contar hay Bs 109, el cierre registra una diferencia de −Bs 1 y exige una observación. Estos importes sirven para seguir el arqueo con números de ejemplo. [Cálculo de saldos](../backend/src/cash/cash-balances.ts) · [Cierre de turno](../backend/src/cash/cash.service.ts)
6. **Reportes lee los dos comprobantes.** En `ShiftReportService.build`, cada pago suma al turno en que se registró. Los detalles permiten separar el ingreso por estadía del ingreso por productos y distribuir cada concepto entre efectivo y QR. Así se puede seguir el dinero desde una línea del comprobante hasta el resumen del turno. [Reporte por turno](../backend/src/cash/shift-report.service.ts)

## Inventario revisado por módulo

### Tarifarios · del formulario al comprobante

1. **Preparar una versión.** El formulario carga una copia de los tramos iniciales. Si se cambia el fin de un tramo, actualiza el inicio del siguiente. Caja también usa esos precios iniciales como estimación mientras carga el tarifario vigente. [Formulario](../frontend/components/configuracion/panel-tarifarios.tsx) · [Tramos y estimación](../frontend/lib/tarifas-estadia.ts)
2. **Validar los límites.** El formulario reúne los errores de edición y el servidor valida de nuevo al crear o activar. Con dos intervalos de 0 a 66 y de 66 a 76, el minuto 65 corresponde al primero y el 66 al segundo. El minuto exacto de cierre del último tramo conserva su precio. Para prolongarlo más allá, el servidor comprueba que alcanza la tarifa de día completo. [Reglas y cálculo](../backend/src/settings/pricing.service.ts)
3. **Guardar o activar.** Guardar una versión inactiva deja disponible la actual. Al activar otra, la anterior termina en el mismo instante en que la siguiente empieza. El servidor ordena las modificaciones simultáneas y guarda cada cambio con su auditoría en una transacción. Así un fallo durante el cambio conserva la versión que Caja estaba usando. [Administración de versiones](../backend/src/settings/settings.service.ts)
4. **Seguir el precio histórico.** Al abrir un cobro, el servidor fija la versión y el costo de tiempo para las personas elegidas. Al confirmar, guarda la versión aplicada y los importes en el comprobante. Activar otro tarifario afecta a los cortes nuevos. Una versión asociada a pagos se conserva en el historial. [Servicio de cobros](../backend/src/payments/payments.service.ts) · [Pruebas de cobros históricos](../backend/src/payments/payments.service.spec.ts)

### Resumen de los módulos revisados

| Módulo | Hallazgo y decisión |
| --- | --- |
| Pedidos | Editar y quitar un ítem repetían el bloqueo, la lectura del producto y la comprobación del grupo. Ambas operaciones utilizan ahora el mismo método y conservan sus validaciones específicas. La interfaz calculaba dos propiedades sin lectores, `requestedRegular` e `isFullyPrepared`, que se retiraron de su resumen local. |
| Cocina y Estadías | Se documentaron la transición del grupo pendiente, las dos rutas de despacho y el avance por tamaño. La consulta del tablero sigue filtrando por destino, mientras que el estado global se calcula con todos los productos vigentes. |
| Cobros y Caja | Los historiales de cobros y movimientos repetían la validación de fecha, turno y paginación. Comparten esa regla en [cash-history.ts](../backend/src/cash/cash-history.ts). En la ventana de cobro, el botón de restablecer y el cambio de cargos usan la misma función para reiniciar los importes. |
| Reportes | Se conservó el reparto propio del reporte. Al distribuir lo cobrado entre los conceptos del comprobante, considera el cargo de TV y los subtotales históricos. El arqueo, en cambio, calcula cuánto efectivo debe haber físicamente en caja. [Reporte](../backend/src/cash/shift-report.service.ts) · [Saldos](../backend/src/cash/cash-balances.ts) |
| Configuración | El validador de tramos recibía el precio de día completo sin leerlo. Se retiró ese argumento de las llamadas y pruebas. La duración mínima que verifica es de 480 minutos. [Validador de tramos](../backend/src/settings/pricing.service.ts) |
| Acceso y Usuarios | El inicio de sesión y la consulta del perfil repetían los campos públicos del empleado. Ambos usan la misma selección explícita. Desactivar y eliminar un administrador también comparten ahora la consulta que cuenta a los demás administradores activos. [Sesión](../backend/src/auth/auth.service.ts) · [Usuarios](../backend/src/users/users.service.ts) |

### Otros elementos retirados

La búsqueda de referencias en la interfaz también permitió retirar el componente `EtiquetaSeccionMenu`, la función `obtenerCortesiasTarifario`, el tipo `MotivoModificacion` y una importación de React sin uso. El catálogo sigue consumiendo los estilos de sección del mismo archivo de la etiqueta. En el cálculo de la tarifa por minutos se eliminó una condición cuyas dos salidas devolvían el mismo precio.

### Parecidos que conviene conservar

- En Cocina, seleccionar unidades expresa la intención local del cocinero. El servidor valida de nuevo las cantidades porque otro empleado puede haber confirmado el mismo producto mientras la pantalla estaba abierta.
- Las tarjetas de cortesía y adicional comparten parte de la presentación. La cortesía tiene un cupo por grupo y admite agrandados en bebidas elegibles. Los adicionales tienen precio por unidad. Se conservaron sus controles propios.
- La validación de fortaleza de contraseña tiene consumidores en el navegador y en el servidor. El navegador muestra el resultado al escribir y el servidor aplica la regla al cambiar la contraseña.

Las [reglas de negocio](reglas-negocio.md) describen qué debe ocurrir en cada flujo. La [guía de pruebas](pruebas-limpieza.md) indica cómo comprobarlo.
