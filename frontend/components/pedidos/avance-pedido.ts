import type { DatosProductoPedido } from './tipos-pedido';

export function obtenerAvanceProducto(elemento: DatosProductoPedido) {
  // El mesero puede entregar juntas las unidades normales y agrandadas ya preparadas.
  const preparado = elemento.preparedRegularQuantity + elemento.preparedUpsizeQuantity;
  const entregado = elemento.deliveredRegularQuantity + elemento.deliveredUpsizeQuantity;
  const listoParaEntregar = Math.max(0, preparado - entregado);
  const total = elemento.quantity;
  return {
    prepared: preparado,
    delivered: entregado,
    readyToDeliver: listoParaEntregar,
    total,
    isFullyDelivered: entregado === total,
  };
}
