# Reglas de negocio de Jararankhu

Este documento describe reglas funcionales que ya orientan el sistema. Debe
actualizarse cuando una decisión de negocio cambie.

## Roles

- `ADMINISTRADOR`: configuración, catálogos, tarifarios, reportes, usuarios e
  historial completo.
- `CAJERO`: caja, arqueo, cobros y correcciones permitidas durante el turno.
- `MESERO`: grupos, estadías y pedidos.
- `COCINERO`: preparación y entrega de pedidos.

## Inicio de sesión

- La auditoría registra ingreso y cierre de sesión recibido por el servidor con
  usuario, fecha, hora, IP y la identificación de navegador que envía el cliente.
  Cerrar una pestaña no genera por sí solo un evento de salida.

- El empleado ingresa con usuario y contraseña y copia el código alfanumérico
  de cuatro caracteres que muestra la imagen del formulario.
- El backend verifica el código antes de consultar la cuenta. El reto vence en
  cinco minutos y se usa una vez. El empleado puede cambiar la imagen, y el
  formulario la renueva tras un intento fallido conservando las credenciales.
  Solo las contraseñas incorrectas cuentan para bloquear la cuenta
  durante 5 minutos al tercer intento consecutivo.
  El formulario muestra los intentos restantes y una cuenta regresiva durante
  el bloqueo.
- El formulario distingue un código incorrecto o vencido de un rechazo de
  credenciales después de aceptar el código.

## Recuperación de acceso

- La recuperación se realiza exclusivamente mediante un administrador, quien
  verifica la identidad del empleado antes de entregarle una clave temporal.
- Desde Usuarios se genera una nueva clave temporal, se guarda su hash bcrypt y
  se exige cambiarla al ingresar. La operación conserva su registro de auditoría.
- No hay recuperación pública por correo ni por enlace con token. El login
  conserva la ayuda que indica contactar al administrador.

## Gestión de usuarios

- Solo los administradores pueden consultar el Registro de accesos en Gestión
  de Usuarios. Muestra los ingresos y cierres de sesión del más reciente al
  más antiguo, en hora de Bolivia.
- Los administradores pueden editar el nombre, el apellido, el usuario de
  acceso y los roles. La edición registra los valores anteriores y nuevos
  en auditoría. El sistema conserva al menos un administrador activo al
  modificar roles.

## Grupos y estadías

- Al registrar un grupo se crea primero una estadía `PENDIENTE`: no corre tiempo
  ni se cobra todavía.
- Un grupo pendiente se trabaja desde Consumos y Pedidos. Puede preparar y
  editar su primer pedido, pero Cocina no lo recibe todavía.
- Al pulsar «Iniciar estadía», el grupo pasa a activo y toma como nombre su hora
  real de inicio en formato HH:mm de Bolivia. La primera comanda, si existe, se
  envía en la misma operación. Cada comanda mide su espera desde su propio envío.
- Una vez iniciada la estadía de sala, Caja puede añadir el uso de TV desde la
  tarjeta del grupo. El cargo único de Bs 15 se registra en auditoría y queda
  detallado en el comprobante y los reportes.
  Cualquier integrante puede pagarlo completo en un cobro parcial. Si sigue
  pendiente, se incluye al liquidar el grupo.
- Una venta externa queda «Por confirmar» hasta confirmar su primer pedido.
  Pedidos, Cocina, Caja, comprobantes y reportes la identifican por la hora
  de confirmación en Bolivia. Puede tener una referencia de cliente y admite
  productos de la sección Adicional.
- En venta externa, «Enviar pedido» confirma las unidades del borrador. Cuando
  ya se envió la comanda y el borrador está vacío, «Cobrar pedido» abre el
  cobro de esa venta en Caja. Cerrar la ventana deja la cuenta pendiente.
  La venta sale del tablero de Caja al completar tanto el cobro como la
  entrega de todas sus comandas. Si se cobra primero, Cocina puede seguir
  preparando los productos y el mesero puede confirmar la entrega en Pedidos.
- Los grupos pendientes aparecen como «Por iniciar». Pedidos, Cocina, Caja,
  comprobantes y reportes identifican la estadía por su hora de inicio.
- `Cancelar registro` elimina el borrador y sus pedidos. No debe crear cobro,
  estadía activa ni datos operativos visibles; puede quedar una auditoría técnica.
- Una estadía `FINALIZADA` conserva su tiempo para cobro e historial. Una
  `CANCELADA` no puede cobrarse.
- La salida de integrantes y la finalización del grupo se registran al cobrar en
  Caja. No hay rutas separadas para checkout, cierre, extensión ni cancelación de
  estadías activas. Se conserva el estado `CANCELADA` para el historial existente.

## Cortesías, adicionales y agrandados

- Cada producto puede aparecer en una o varias secciones del menú: Cortesía,
  Adicional y Yapa. La sección desde la que se agrega determina si usa el cupo
  de cortesía, el cupo de Yapa o se cobra.
- Cada integrante activo de una estadía de sala gana una Yapa por cada umbral
  de tiempo real alcanzado desde su ingreso. Los umbrales del tarifario se
  guardan al iniciar la estadía. La Yapita se pide de a una unidad a Bs 0 y se
  vincula automáticamente al integrante y al umbral que consume. Se prioriza
  el primer tramo pendiente y a quien lo alcanzó antes. Quitarla del borrador
  libera ese cupo. Al enviar la comanda se conserva el canje en el historial.
  Caja y Pedidos muestran avisos de Yapa según los integrantes que siguen
  activos en la estadía. Al entregar la unidad se retira el aviso de entrega
  pendiente. Pedidos agrupa las yapitas iguales de cada comanda y muestra
  «Todas las yapitas pedidas» cuando se ha reservado todo el cupo disponible.
- Cada producto tiene una categoría. Dentro de cada sección, el menú agrupa
  los productos por categoría. Los grupos aparecen según la posición de su
  primer producto visible y cada grupo respeta el orden de sus productos.
- El administrador puede crear y renombrar categorías. Los nombres son únicos
  sin distinguir mayúsculas ni espacios repetidos. Renombrar una categoría
  conserva sus productos y el orden guardado en cada sección.
- El administrador puede archivar o restaurar categorías. Para archivar una
  categoría con productos, debe trasladarlos a otra activa en la misma
  operación. El traslado conserva sus precios, disponibilidad, destinos y
  posiciones guardadas. El borrado definitivo se reserva a categorías creadas
  desde que se registran las asignaciones y que nunca tuvieron productos.
- Configuración guarda el orden de cada sección por separado. Dentro de una
  sección se pueden mover categorías completas y productos dentro de su
  categoría. La disponibilidad se guarda al pulsar el botón del producto.
  Apagar un producto lo oculta del menú y conserva su posición.
  El administrador confirma la edición de un producto o el orden con su botón de guardado.
  La edición del producto se cierra al guardarlo correctamente.
  Al salir de la pantalla o pestaña se descartan los cambios sin guardar.
- El administrador puede elegir, arrastrar, reemplazar o quitar la foto de un
  producto. La foto se guarda al confirmar el producto y se conserva la anterior
  si se cancela la edición o falla el guardado.
- El menú público de visitantes muestra únicamente los productos activos de la
  sección Adicional, agrupados por categoría. Es de consulta: no crea pedidos,
  no requiere inicio de sesión y no expone información operativa.
- El sistema permite como máximo una bebida de cortesía por persona del grupo.
  Al agregar o aumentar una cortesía se cuentan las unidades de todos los pedidos
  de la estadía, incluidos los enviados a Cocina. Reducir la cantidad de un
  borrador libera cupo. En borradores antiguos con exceso se puede mantener o
  reducir la cantidad para corregirlos.
- Solo se pueden agrandar las bebidas elegibles pedidas como cortesía. Los
  adicionales y la Yapa quedan fuera de esta opción. La bebida de cortesía
  base no se cobra; el agrandado se cobra con el precio guardado en el ítem. Al añadir el primer agrandado se toma el precio
  del tarifario activo; cambios posteriores del tarifario no alteran ese pedido.
- Los adicionales se cobran por cantidad con el precio unitario guardado al
  pedirlos. Es válido pagar una parte y dejar el resto pendiente. Cambiar el
  precio del catálogo se aplica a las próximas unidades añadidas al pedido.
- Para evitar dobles cobros, cada ítem registra cantidades originales y pagadas
  de producto y de agrandado. Los detalles de pago son la fuente histórica de
  cada cobro parcial.
- Cuando se liquida a todos los integrantes pendientes de un grupo, todos los
  adicionales y agrandados pendientes se incluyen obligatoriamente.
- Al pulsar «Cobrar», el servidor fija los minutos y la tarifa de los
  integrantes seleccionados para esa ventana de pago. Para cobrar por separado
  se eligen los integrantes antes de abrir cada cobro.
- Cerrar, cancelar o recargar descarta el corte. El siguiente cobro toma la hora
  actual. Si cambian los consumos durante la confirmación, Caja puede actualizar
  el detalle en la ventana con el mismo corte. El pago confirmado conserva la
  hora del corte y la hora real del pago.

## Pedidos y cocina

- Los pedidos pasan por `PENDIENTE`, `EN_PREPARACION`, `LISTO` y `ENTREGADO`.
- Cocina solo prepara ítems enviados. Las cantidades preparadas y entregadas no
  pueden superar las solicitadas.
- Cada ítem conserva el destino del producto al momento de agregarlo. Al
  enviar la comanda, los ítems de Cocina pasan a preparación y los de Entrega
  directa quedan listos para que el mesero confirme la entrega. Una comanda
  puede combinar ambos destinos y se completa cuando se entregan todos los ítems.
- Un pedido entregado debe mostrarse con el estado visual verde del sistema.

## Caja, movimientos y auditoría

- Solo un administrador puede solicitar un respaldo manual desde Configuración.
  El sistema guarda la copia en la computadora que ejecuta el backend, muestra
  el último respaldo completado y audita los intentos de generación.

- Solo puede existir un turno de caja abierto a la vez.
- Los historiales de cobros y movimientos filtran por el tipo de turno elegido
  al abrir caja. El cajero consulta los registros del día civil vigente en
  Bolivia. Administración también puede consultar fechas anteriores.
- Efectivo y QR tienen saldos separados. Los movimientos mixtos guardan cuánto
  corresponde a cada medio. Cada parte del egreso debe cubrirse con su saldo.
- Mientras el turno esté abierto, se puede corregir el medio de ingresos,
  egresos y cobros. El importe total registrado se conserva. Si el medio es
  mixto, los importes por Efectivo y QR deben sumar el total original. La
  validación toma en cuenta el registro anterior al evaluar cada saldo.
- En movimientos se conserva el tipo y el concepto. En cobros se conserva
  el detalle histórico de lo liquidado. Caja y los reportes usan lo recaudado.
- Toda corrección conserva el movimiento y genera auditoría con valores anterior
  y nuevo.
- El fondo declarado al cerrar un turno se sugiere como saldo inicial del turno
  siguiente.

## Tarifarios, reportes e historial

- Administración puede guardar una versión inactiva o activarla inmediatamente.
  La activación cierra la vigencia anterior y registra la nueva vigencia y su
  auditoría en una transacción. Repetir la activación de la versión vigente
  conserva su fecha de inicio.

- Los cobros guardan una fotografía del tarifario y de sus detalles. Cambiar un
  tarifario no altera pagos pasados.
- Los reportes de turno se calculan desde detalles de pago para respetar cobros
  parciales y separar ingresos de estadía, productos y TV.
- Antes de cerrar un turno se debe validar el arqueo, la diferencia y la
  observación requerida ante faltantes o sobrantes.
