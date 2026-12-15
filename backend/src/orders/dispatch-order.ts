import { OrderItem, Prisma } from '@prisma/client';

/** Envía una tanda dentro de la transacción que inicia la estadía o confirma su pedido. */
export async function dispatchOrder(
  tx: Prisma.TransactionClient,
  order: { id: string; items: OrderItem[] },
  sentAt: Date,
  batchNumber: number,
) {
  // Solo se despachan unidades pendientes. Un producto de cocina basta para que
  // la comanda completa figure en preparación, aunque tenga otros listos para entregar.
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
  // En entrega directa se registra el total preparado por tamaño. El mesero
  // confirmará después cuántas unidades llegaron efectivamente al cliente.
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
