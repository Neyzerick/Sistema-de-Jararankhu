import type { DatosProductoPedido } from './tipos-pedido';

export function agruparYapitas(elementos: DatosProductoPedido[]) {
  const grupos = new Map<string, {
    unidad: DatosProductoPedido;
    cantidad: number;
    preparadas: number;
    entregadas: number;
  }>();
  for (const elemento of elementos) {
    if (!elemento.yapaMemberId) continue;
    const clave = JSON.stringify([elemento.menuItemId, elemento.destination, elemento.notes || '', elemento.status]);
    const grupo = grupos.get(clave);
    grupos.set(clave, {
      unidad: elemento,
      cantidad: (grupo?.cantidad ?? 0) + elemento.quantity,
      preparadas: (grupo?.preparadas ?? 0) + elemento.preparedRegularQuantity,
      entregadas: (grupo?.entregadas ?? 0) + elemento.deliveredRegularQuantity,
    });
  }
  return grupos;
}
