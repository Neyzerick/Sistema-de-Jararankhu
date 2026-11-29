import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { OrderFulfillmentService } from './order-fulfillment.service.js';
import { OrdersService } from './orders.service.js';
import { dispatchOrder } from './dispatch-order.js';

it('rechaza una cortesía solicitada para un pedido de venta externa', async () => {
  const order = {
    stayId: 'sale-1', status: 'PENDIENTE', sentAt: null,
    stay: { id: 'sale-1', status: 'PENDIENTE', peopleCount: 1, notes: '[VENTA_EXTERNA]' },
  };
  const prisma = {
    order: { findUnique: vi.fn(async () => order) },
    menuItem: { findUnique: vi.fn(async () => ({ isAvailable: true, isComplimentary: true })) },
    orderItem: { aggregate: vi.fn() },
    $queryRaw: vi.fn(),
    $transaction: vi.fn(async (fn) => fn(prisma)),
  };
  const service = new OrdersService(prisma as never, {} as never, {} as never);
  await expect(service.addItem('order-1', { menuItemId: 1, isComplimentary: true }, 'user-1'))
    .rejects.toThrow('Las ventas externas solo admiten productos de la sección Adicional');
  expect(prisma.orderItem.aggregate).not.toHaveBeenCalled();
});

it('rechaza añadir o aumentar agrandados de un adicional y permite editar uno histórico sin aumentarlo', async () => {
  const order = { stayId: 'stay-1', status: 'PENDIENTE', sentAt: null, stay: { status: 'ACTIVA' } };
  const menuItem = { category: 'FRAPPE', isAvailable: true, isAdditional: true };
  const item = { order, orderId: 'order-1', menuItem, status: 'PENDIENTE', isComplimentary: false,
    quantity: 2, upsizeQuantity: 1, upsizeUnitPrice: 4 };
  const prisma = {
    order: { findUnique: vi.fn(async () => order) },
    menuItem: { findUnique: vi.fn(async () => menuItem) },
    orderItem: { findUnique: vi.fn(async () => item), update: vi.fn(async () => item) },
    auditLog: { create: vi.fn() },
    $queryRaw: vi.fn(),
    $transaction: vi.fn(async (fn) => fn(prisma)),
  };
  const service = new OrdersService(prisma as never, { log: vi.fn() } as never, {} as never);
  const onlyCourtesy = 'Solo se pueden agrandar bebidas pedidas como cortesía';
  await expect(service.addItem('order-1', { menuItemId: 1, upsizeQuantity: 1 }, 'user-1')).rejects.toThrow(onlyCourtesy);
  await expect(service.updateItem('order-1', 'item-1', { upsizeQuantity: 2 }, 'user-1')).rejects.toThrow(onlyCourtesy);
  expect(prisma.orderItem.update).not.toHaveBeenCalled();
  await service.updateItem('order-1', 'item-1', { notes: 'Para llevar' }, 'user-1');
  expect(prisma.orderItem.update).toHaveBeenCalledWith(expect.objectContaining({
    data: expect.objectContaining({ upsizeQuantity: 1, notes: 'Para llevar' }),
  }));
});

describe('OrderFulfillmentService - preparación y entrega parcial', () => {
  const makeService = (destination: 'COCINA' | 'ENTREGA_DIRECTA' = 'COCINA', requestedHours = 1) => {
    let persistedItem = {
      id: 'item-1',
      orderId: 'order-1',
      order: { stay: { requestedHours } },
      destination,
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
    Object.assign(prisma, { $queryRaw: vi.fn(), $transaction: (run: (tx: typeof prisma) => unknown) => run(prisma) });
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
    }, 'chef-1', ['COCINERO']);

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
    }, 'mesero-1', ['MESERO']);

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
    }, 'mesero-1', ['MESERO'])).rejects.toBeInstanceOf(BadRequestException);

    expect(prisma.orderItem.update).not.toHaveBeenCalled();
  });

  it.each([
    { destination: 'ENTREGA_DIRECTA' as const, requestedHours: 1 },
    { destination: 'COCINA' as const, requestedHours: 0 },
  ])('reserva la entrega para el mesero ($destination, $requestedHours horas)', async ({ destination, requestedHours }) => {
    const { service, prisma } = makeService(destination, requestedHours);
    const quantities = {
      preparedRegularQuantity: 2,
      preparedUpsizeQuantity: 3,
      deliveredRegularQuantity: 2,
      deliveredUpsizeQuantity: 3,
    };
    await expect(service.updateItemFulfillment('order-1', 'item-1', quantities, 'chef-1', ['COCINERO']))
      .rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.orderItem.update).not.toHaveBeenCalled();
    await service.updateItemFulfillment('order-1', 'item-1', quantities, 'mesero-1', ['MESERO']);
    expect(prisma.orderItem.update).toHaveBeenCalledWith({
      where: { id: 'item-1' },
      data: { ...quantities, status: 'ENTREGADO' },
    });
  });
});

describe('Envío de comandas por destino', () => {
  it.each([
    { kitchen: false, expected: 'LISTO' },
    { kitchen: true, expected: 'EN_PREPARACION' },
  ])('inicializa solo la entrega directa como lista (cocina: $kitchen)', async ({ kitchen, expected }) => {
    const tx = {
      order: { update: vi.fn() },
      orderItem: { update: vi.fn(), updateMany: vi.fn() },
    };
    const direct = { id: 'directa', status: 'PENDIENTE', destination: 'ENTREGA_DIRECTA', quantity: 3, upsizeQuantity: 1 };
    const prepare = { id: 'preparar', status: 'PENDIENTE', destination: 'COCINA', quantity: 1, upsizeQuantity: 0 };
    const sentAt = new Date();
    await dispatchOrder(tx as never, { id: 'pedido', items: (kitchen ? [direct, prepare] : [direct]) as never }, sentAt, 1);
    expect(tx.order.update).toHaveBeenCalledWith({
      where: { id: 'pedido' }, data: { status: expected, sentAt, batchNumber: 1 },
    });
    expect(tx.orderItem.update).toHaveBeenCalledWith({
      where: { id: 'directa' }, data: { status: 'LISTO', preparedRegularQuantity: 2, preparedUpsizeQuantity: 1 },
    });
    if (kitchen) {
      expect(tx.orderItem.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ['preparar'] } }, data: { status: 'EN_PREPARACION' },
      });
    } else {
      expect(tx.orderItem.updateMany).not.toHaveBeenCalled();
    }
  });
});
