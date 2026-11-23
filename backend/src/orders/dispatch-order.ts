import { OrderItem, Prisma } from '@prisma/client';

export async function dispatchOrder(
  tx: Prisma.TransactionClient,
  order: { id: string; items: OrderItem[] },
  sentAt: Date,
  batchNumber: number,
) {
  const pending = order.items.filter((item) => item.status === 'PENDIENTE');
  const kitchen = pending.filter((item) => item.destination === 'COCINA');
  await tx.order.update({
    where: { id: order.id },
    data: { status: kitchen.length ? 'EN_PREPARACION' : 'LISTO', sentAt, batchNumber },
  });
  if (kitchen.length) {
    await tx.orderItem.updateMany({
      where: { id: { in: kitchen.map((item) => item.id) } },
      data: { status: 'EN_PREPARACION' },
    });
  }
  for (const item of pending.filter((item) => item.destination === 'ENTREGA_DIRECTA')) {
    await tx.orderItem.update({
      where: { id: item.id },
      data: {
        status: 'LISTO',
        preparedRegularQuantity: item.quantity - item.upsizeQuantity,
        preparedUpsizeQuantity: item.upsizeQuantity,
      },
    });
  }
}
