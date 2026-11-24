import type { DatosProductoPedido } from './tipos-pedido';

export function obtenerAvanceProducto(elemento: DatosProductoPedido) {
  const cantidadNormalSolicitada = elemento.quantity - elemento.upsizeQuantity;
  const preparado = elemento.preparedRegularQuantity + elemento.preparedUpsizeQuantity;
  const entregado = elemento.deliveredRegularQuantity + elemento.deliveredUpsizeQuantity;
  const listoParaEntregar = Math.max(0, preparado - entregado);
  const total = elemento.quantity;
  return {
    requestedRegular: cantidadNormalSolicitada,
    prepared: preparado,
    delivered: entregado,
    readyToDeliver: listoParaEntregar,
    total,
    isFullyPrepared: preparado === total,
    isFullyDelivered: entregado === total,
  };
}
