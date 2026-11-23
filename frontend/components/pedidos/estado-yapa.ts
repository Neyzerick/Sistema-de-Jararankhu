import type { ActiveGroupData, OrderItemData } from './tipos-pedido';

export function estadoYapa(group: ActiveGroupData | null, now: number) {
  const itemsBySlot = new Map<string, { item: OrderItemData; sent: boolean }>();
  for (const order of group?.orders ?? []) {
    for (const item of order.items) {
      if (item.yapaMemberId) itemsBySlot.set(`${item.yapaMemberId}:${item.yapaAfterMinutes}`, { item, sent: !!order.sentAt });
    }
  }

  let toOrder = 0;
  let toDeliver = 0;
  let nextAt = Infinity;
  for (const member of group?.yapaMembers ?? []) {
    for (const slot of member.slots) {
      const reserved = itemsBySlot.get(`${member.id}:${slot.afterMinutes}`);
      if (reserved) {
        if (reserved.sent && reserved.item.status !== 'ENTREGADO' && reserved.item.status !== 'CANCELADO' &&
          reserved.item.deliveredRegularQuantity < reserved.item.quantity) toDeliver += 1;
      } else {
        const availableAt = Date.parse(slot.availableAt);
        if (availableAt <= now) toOrder += 1;
        else nextAt = Math.min(nextAt, availableAt);
      }
    }
  }
  return { toOrder, toDeliver, nextAt };
}
