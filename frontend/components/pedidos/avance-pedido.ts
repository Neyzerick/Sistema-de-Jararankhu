import type { OrderItemData } from './tipos-pedido';

export function getItemFulfillment(item: OrderItemData) {
  const requestedRegular = item.quantity - item.upsizeQuantity;
  const prepared = item.preparedRegularQuantity + item.preparedUpsizeQuantity;
  const delivered = item.deliveredRegularQuantity + item.deliveredUpsizeQuantity;
  const readyToDeliver = Math.max(0, prepared - delivered);
  const total = item.quantity;
  return {
    requestedRegular,
    prepared,
    delivered,
    readyToDeliver,
    total,
    isFullyPrepared: prepared === total,
    isFullyDelivered: delivered === total,
  };
}
