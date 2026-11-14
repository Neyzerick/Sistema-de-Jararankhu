import { BadRequestException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { OrderFulfillmentService } from './order-fulfillment.service.js';

describe('OrderFulfillmentService - preparación y entrega parcial', () => {
  const makeService = () => {
    let persistedItem = {
      id: 'item-1',
      orderId: 'order-1',
      quantity: 5,
      upsizeQuantity: 3,
      preparedRegularQuantity: 0,
      preparedUpsizeQuantity: 0,
      deliveredRegularQuantity: 0,
      deliveredUpsizeQuantity: 0,
      status: 'EN_PREPARACION',
    };

    const prisma = {
      orderItem: {
        findUnique: vi.fn(async () => persistedItem),
        findMany: vi.fn(async () => [persistedItem]),
        update: vi.fn(async ({ data }: { data: Partial<typeof persistedItem> }) => {
          persistedItem = { ...persistedItem, ...data };
          return persistedItem;
        }),
      },
      order: {
        update: vi.fn(async () => ({})),
        findUnique: vi.fn(async () => ({ id: 'order-1', items: [persistedItem] })),
        findUniqueOrThrow: vi.fn(async () => ({ id: 'order-1', items: [persistedItem] })),
      },
    };
    const auditService = { log: vi.fn(async () => undefined) };
    const service = new OrderFulfillmentService(prisma as never, auditService as never);

    return { service, prisma, auditService };
  };

  it('conserva unidades normales y agrandadas por separado y permite entrega parcial', async () => {
    const { service, prisma } = makeService();

    await service.updateItemFulfillment('order-1', 'item-1', {
      preparedRegularQuantity: 2,
      preparedUpsizeQuantity: 2,
      deliveredRegularQuantity: 0,
      deliveredUpsizeQuantity: 0,
    }, 'chef-1');

    expect(prisma.orderItem.update).toHaveBeenLastCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        preparedRegularQuantity: 2,
        preparedUpsizeQuantity: 2,
        deliveredRegularQuantity: 0,
        deliveredUpsizeQuantity: 0,
        status: 'EN_PREPARACION',
      }),
    }));

    await service.updateItemFulfillment('order-1', 'item-1', {
      preparedRegularQuantity: 2,
      preparedUpsizeQuantity: 2,
      deliveredRegularQuantity: 2,
      deliveredUpsizeQuantity: 2,
    }, 'mesero-1');

    expect(prisma.orderItem.update).toHaveBeenLastCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        deliveredRegularQuantity: 2,
        deliveredUpsizeQuantity: 2,
        status: 'EN_PREPARACION',
      }),
    }));
    expect(prisma.order.update).toHaveBeenLastCalledWith(expect.objectContaining({
      data: { status: 'EN_PREPARACION' },
    }));
  });

  it('rechaza entregar una unidad que Cocina aún no confirmó', async () => {
    const { service, prisma } = makeService();

    await expect(service.updateItemFulfillment('order-1', 'item-1', {
      preparedRegularQuantity: 0,
      preparedUpsizeQuantity: 0,
      deliveredRegularQuantity: 1,
      deliveredUpsizeQuantity: 0,
    }, 'mesero-1')).rejects.toBeInstanceOf(BadRequestException);

    expect(prisma.orderItem.update).not.toHaveBeenCalled();
  });
});
