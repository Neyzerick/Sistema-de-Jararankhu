# Reglas de negocio de Jararankhu

Este documento describe reglas funcionales que ya orientan el sistema. Debe
actualizarse cuando una decisión de negocio cambie.

## Roles

- `ADMINISTRADOR`: configuración, catálogos, tarifarios, reportes, usuarios e
  historial completo.
- `CAJERO`: caja, arqueo, cobros y correcciones permitidas durante el turno.
- `MESERO`: grupos, estadías y pedidos.
- `COCINERO`: preparación y entrega de pedidos.

## Recuperación de acceso

- La recuperación se realiza exclusivamente mediante un administrador, quien
  verifica la identidad del empleado antes de entregarle una clave temporal.
- Desde Usuarios se genera una nueva clave temporal, se guarda su hash bcrypt y
  se exige cambiarla al ingresar. La operación conserva su registro de auditoría.
- No hay recuperación pública por correo ni por enlace con token. El login
  conserva la ayuda que indica contactar al administrador.

## Grupos y estadías

- Al registrar un grupo se crea primero una estadía `PENDIENTE`: no corre tiempo
  ni se cobra todavía.
- Un grupo pendiente se trabaja desde Consumos y Pedidos. Puede preparar y
  editar su primer pedido, pero Cocina no lo recibe todavía.
- `Iniciar estadía` convierte el grupo a `ACTIVA`, fija la hora real de inicio y
  envía el primer pedido con ítems a Cocina en la misma operación.
- `Cancelar registro` elimina el borrador y sus pedidos. No debe crear cobro,
  estadía activa ni datos operativos visibles; puede quedar una auditoría técnica.
- Una estadía `FINALIZADA` conserva su tiempo para cobro e historial. Una
  `CANCELADA` no puede cobrarse.
- La salida de integrantes y la finalización del grupo se registran al cobrar en
  Caja. No hay rutas separadas para checkout, cierre, extensión ni cancelación de
  estadías activas. Se conserva el estado `CANCELADA` para el historial existente.

## Cortesías, adicionales y agrandados

- El sistema permite como máximo una bebida de cortesía por persona del grupo.
- La bebida de cortesía base no se cobra. El agrandado sí se cobra con el precio
  guardado en el ítem del pedido. Al añadir el primer agrandado se toma el precio
  del tarifario activo; cambios posteriores del tarifario no alteran ese pedido.
- Los adicionales se cobran por cantidad. Es válido pagar una parte y dejar el
  resto pendiente.
- Para evitar dobles cobros, cada ítem registra cantidades originales y pagadas
  de producto y de agrandado. Los detalles de pago son la fuente histórica de
  cada cobro parcial.
- Cuando se liquida a todos los integrantes pendientes de un grupo, todos los
  adicionales y agrandados pendientes se incluyen obligatoriamente.

## Pedidos y cocina

- Los pedidos pasan por `PENDIENTE`, `EN_PREPARACION`, `LISTO` y `ENTREGADO`.
- Cocina solo prepara ítems enviados. Las cantidades preparadas y entregadas no
  pueden superar las solicitadas.
- Un pedido entregado debe mostrarse con el estado visual verde del sistema.

## Caja, movimientos y auditoría

- Solo puede existir un turno de caja abierto a la vez.
- Efectivo y QR son libros separados. Un egreso no puede superar el saldo
  disponible de su propio medio.
- Ingresos y egresos manuales se pueden corregir solo con el turno abierto;
  se puede cambiar monto y medio, no tipo ni concepto.
- Toda corrección conserva el movimiento y genera auditoría con valores anterior
  y nuevo.
- El fondo declarado al cerrar un turno se sugiere como saldo inicial del turno
  siguiente.

## Tarifarios, reportes e historial

- Los cobros guardan una fotografía del tarifario y de sus detalles. Cambiar un
  tarifario no altera pagos pasados.
- Los reportes de turno se calculan desde detalles de pago para respetar cobros
  parciales y separar ingresos de estadía y productos.
- Antes de cerrar un turno se debe validar el arqueo, la diferencia y la
  observación requerida ante faltantes o sobrantes.
