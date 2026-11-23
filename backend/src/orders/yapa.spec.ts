import { describe, expect, it, vi } from 'vitest';
import { OrdersService } from './orders.service.js';
import { selectYapa } from './yapa.js';

describe('Yapita', () => {
  it('redime desde el ingreso del integrante y acumula los tramos alcanzados', () => {
    const group = new Date('2026-11-23T14:00:00Z');
    const members = [{ id: 'a', startTime: new Date('2026-11-23T14:30:00Z') }];
    const used = [156, 306].map((yapaAfterMinutes) => ({ yapaMemberId: 'a', yapaAfterMinutes }));
    expect(selectYapa([156, 306], group, members, [], new Date('2026-11-23T17:05:59.999Z'))).toBeUndefined();
    expect(selectYapa([156, 306], group, members, [], new Date('2026-11-23T17:06:00Z'))?.afterMinutes).toBe(156);
    expect(selectYapa([156, 306], group, members, used.slice(0, 1), new Date('2026-11-23T19:36:00Z'))?.afterMinutes).toBe(306);
    expect(selectYapa([156, 306], group, members, used, new Date('2026-11-23T20:00:00Z'))).toBeUndefined();
  });

  it('asigna primero el primer tramo pendiente y prioriza a quien lo alcanzó antes', () => {
    const early = new Date('2026-11-23T12:00:00Z');
    const late = new Date('2026-11-23T13:00:00Z');
    const now = new Date('2026-11-23T19:00:00Z');
    const members = [{ id: 'late', startTime: late }, { id: 'early', startTime: early }];
    expect(selectYapa([156, 306], early, members, [], now)?.memberId).toBe('early');
    expect(selectYapa([156, 306], early, members, [
      { yapaMemberId: 'early', yapaAfterMinutes: 156 },
    ], now)).toMatchObject({ memberId: 'late', afterMinutes: 156 });
  });

  function setup() {
    const start = new Date(Date.now() - 200 * 60_000);
    const order = {
      stayId: 'grupo', status: 'PENDIENTE', sentAt: null,
      stay: { status: 'ACTIVA', startTime: start, requestedHours: 1, yapaThresholds: [156, 306] },
    };
    const product = { id: 1, isYapa: true, isAvailable: true, isArchived: false, destination: 'ENTREGA_DIRECTA' };
    const prisma = {
      $queryRaw: vi.fn(),
      $transaction: vi.fn(async (run) => run(prisma)),
      order: { findUnique: vi.fn(async () => order) },
      stayMember: { findMany: vi.fn(async () => [{ id: 'integrante', startTime: start }]) },
      menuItem: { findUnique: vi.fn(async () => product) },
      orderItem: {
        findMany: vi.fn<() => Promise<{ yapaMemberId: string; yapaAfterMinutes: number }[]>>(async () => []),
        create: vi.fn(async () => ({ id: 'yapa' })),
        aggregate: vi.fn(),
      },
    };
    const audit = { log: vi.fn() };
    return { prisma, order, product, service: new OrdersService(prisma as never, audit as never, {} as never) };
  }

  it('reserva el tramo sin cobrar ni ocupar el cupo de cortesía', async () => {
    const { prisma, service } = setup();
    await service.addItem('pedido', { menuItemId: 1, yapa: true }, 'mesero');
    expect(prisma.stayMember.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { stayId: 'grupo', status: 'ACTIVO', paymentStatus: { not: 'PAGADO' } },
    }));
    expect(prisma.orderItem.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        destination: 'ENTREGA_DIRECTA', isComplimentary: true,
        yapaMemberId: 'integrante', yapaAfterMinutes: 156,
      }),
    });
    expect(prisma.orderItem.aggregate).not.toHaveBeenCalled();
    prisma.orderItem.findMany.mockResolvedValue([{ yapaMemberId: 'integrante', yapaAfterMinutes: 156 }]);
    await expect(service.addItem('pedido', { menuItemId: 1, yapa: true }, 'mesero'))
      .rejects.toThrow('todavía no tiene una Yapita disponible');
    expect(prisma.orderItem.create).toHaveBeenCalledTimes(1);
  });

  it('rechaza cantidades o agrandados, ventas externas y productos fuera de Yapa', async () => {
    const { prisma, order, product, service } = setup();
    const dto = { menuItemId: 1, yapa: true };
    await expect(service.addItem('pedido', { ...dto, quantity: 2 }, 'mesero')).rejects.toThrow('una unidad');
    await expect(service.addItem('pedido', { ...dto, upsizeQuantity: 1 }, 'mesero')).rejects.toThrow('sin agrandar');
    order.stay.requestedHours = 0;
    await expect(service.addItem('pedido', dto, 'mesero')).rejects.toThrow('estadías activas en sala');
    order.stay.requestedHours = 1;
    product.isYapa = false;
    await expect(service.addItem('pedido', dto, 'mesero')).rejects.toThrow('no está disponible en Yapa');
    expect(prisma.orderItem.create).not.toHaveBeenCalled();
  });
});
