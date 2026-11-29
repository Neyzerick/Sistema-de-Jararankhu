import type { GrupoActivo, DatosProductoPedido } from './tipos-pedido';

export function estadoYapa(grupo: GrupoActivo | null, ahora: number) {
  const elementosPorPosicion = new Map<string, { item: DatosProductoPedido; sent: boolean }>();
  for (const pedido of grupo?.orders ?? []) {
    for (const elemento of pedido.items) {
      if (elemento.yapaMemberId) elementosPorPosicion.set(`${elemento.yapaMemberId}:${elemento.yapaAfterMinutes}`, { item: elemento, sent: !!pedido.sentAt });
    }
  }

  let porPedir = 0;
  let pedidas = 0;
  let porEntregar = 0;
  let siguienteInstante = Infinity;
  for (const integrante of grupo?.yapaMembers ?? []) {
    for (const posicion of integrante.slots) {
      const reservado = elementosPorPosicion.get(`${integrante.id}:${posicion.afterMinutes}`);
      if (reservado) {
        pedidas += 1;
        if (reservado.sent && reservado.item.status !== 'ENTREGADO' && reservado.item.status !== 'CANCELADO' &&
          reservado.item.deliveredRegularQuantity < reservado.item.quantity) porEntregar += 1;
      } else {
        const instanteDisponible = Date.parse(posicion.availableAt);
        if (instanteDisponible <= ahora) porPedir += 1;
        else siguienteInstante = Math.min(siguienteInstante, instanteDisponible);
      }
    }
  }
  return { porPedir, pedidas, porEntregar, siguienteInstante };
}
