import { BadRequestException } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StaysService } from './stays.service.js';

describe('StaysService - registro previo e inicio de estadía', () => {
  afterEach(() => vi.useRealTimers());

  const makeService = () => {
    const stay = {
      id: 'stay-1', clientName: 'Por iniciar', status: 'PENDIENTE', peopleCount: 2,
      paymentStatus: 'PENDIENTE', tvFee: null as number | null, tvFeePaid: false, notes: null as string | null,
      startTime: new Date('2026-11-18T19:00:00Z'),
      user: { id: 'user-1', username: 'cajero', email: 'cajero@test.local' },
      members: [],
    };
    const startTransaction = {
      $queryRaw: vi.fn(),
      stay: {
        findUnique: vi.fn(async () => stay),
        update: vi.fn(async ({ data }) => Object.assign(stay, data)),
        updateMany: vi.fn(async ({ data }) => {
          Object.assign(stay, data);
          return { count: 1 };
        }),
        findUniqueOrThrow: vi.fn(async () => stay),
        delete: vi.fn(async () => ({})),
      },
      stayMember: {
        updateMany: vi.fn(async () => ({ count: 2 })),
        deleteMany: vi.fn(async () => ({ count: 2 })),
      },
      order: {
        findFirst: vi.fn(async () => null),
        count: vi.fn(async () => 0),
        update: vi.fn(async () => ({})),
        create: vi.fn(async () => ({})),
      },
      orderItem: { updateMany: vi.fn(async () => ({ count: 0 })) },
    };
    const prisma = {
      stay: {
        create: vi.fn(async ({ data }) => ({
          id: 'stay-1',
          ...data,
          user: { id: 'user-1', username: 'cajero', email: 'cajero@test.local' },
          members: data.members.create.map((member: object, index: number) => ({ id: `member-${index + 1}`, ...member })),
        })),
      },
      $transaction: vi.fn(async (callback) => callback(startTransaction)),
    };
    const audit = { log: vi.fn(async () => undefined) };
    const pricing = {
      getActivePricingScheme: vi.fn(async () => null),
      getYapaThresholds: vi.fn(async () => [156, 306]),
      calculateStayPricing: vi.fn(() => ({ totalCost: 0 })),
    };
    return { service: new StaysService(prisma as never, audit as never, pricing as never), prisma, audit, startTransaction, stay };
  };

  it('registra un grupo como PENDIENTE sin iniciar el reloj', async () => {
    const { service, prisma, audit } = makeService();

    await service.registerStay({ clientName: 'Grupo 12:30', peopleCount: 2 }, 'user-1');

    expect(prisma.stay.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: 'PENDIENTE', clientName: 'Por iniciar' }),
    }));
    expect(prisma.stay.create.mock.calls[0][0].data).not.toHaveProperty('tvFee');
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'STAY_REGISTERED' }));
  });

  it('añade la TV una sola vez y guarda el cargo con su auditoría', async () => {
    const { service, audit, startTransaction, stay } = makeService();
    stay.status = 'ACTIVA';

    await expect(service.addTvFee(stay.id, 'user-1')).resolves.toEqual({ pendingTvFee: 15, tvFeePaid: false });
    await expect(service.addTvFee(stay.id, 'user-1')).resolves.toEqual({ pendingTvFee: 15, tvFeePaid: false });
    stay.tvFeePaid = true;
    await expect(service.addTvFee(stay.id, 'user-1')).resolves.toEqual({ pendingTvFee: 0, tvFeePaid: true });

    expect(startTransaction.stay.update).toHaveBeenCalledExactlyOnceWith({ where: { id: stay.id }, data: { tvFee: 15 } });
    expect(audit.log).toHaveBeenCalledExactlyOnceWith({
      action: 'STAY_TV_FEE_ADDED', entity: 'Stay', entityId: stay.id, userId: 'user-1', details: { tvFee: 15 },
    }, startTransaction);
  });

  it.each([
    { status: 'PENDIENTE' },
    { status: 'FINALIZADA' },
    { notes: '[VENTA_EXTERNA]' },
    { paymentStatus: 'PAGADO' },
  ])('rechaza añadir la TV a una estadía con %j', async (restriccion) => {
    const { service, startTransaction, stay } = makeService();
    Object.assign(stay, { status: 'ACTIVA' }, restriccion);

    await expect(service.addTvFee(stay.id, 'user-1')).rejects.toBeInstanceOf(BadRequestException);
    expect(startTransaction.stay.update).not.toHaveBeenCalled();
  });

  it('inicia una estadía pendiente y reinicia el tiempo de sus miembros', async () => {
    const { service, audit, startTransaction } = makeService();

    vi.useFakeTimers();
    const startedAt = new Date('2026-11-18T19:12:00Z');
    vi.setSystemTime(startedAt);

    const result = await service.startStay('stay-1', 'user-1');

    expect(result.stay).toMatchObject({ status: 'ACTIVA', clientName: '15:12', startTime: startedAt });
    expect(result.sentOrder).toBeNull();
    expect(startTransaction.stayMember.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { stayId: 'stay-1', status: 'ACTIVO' },
      data: { startTime: startedAt },
    }));
    expect(startTransaction.stay.updateMany).toHaveBeenCalledWith({
      where: { id: 'stay-1', status: 'PENDIENTE' },
      data: { status: 'ACTIVA', startTime: startedAt, clientName: '15:12', yapaThresholds: [156, 306] },
    });
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({
      action: 'STAY_STARTED',
      details: expect.objectContaining({ clientName: '15:12', startedAt }),
    }));
  });

  it.each(['', 'Mostrador'])('confirma una venta externa con referencia %j usando la hora del servidor', async (clientName) => {
    const { service, startTransaction } = makeService();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-18T17:27:00Z'));
    const registered = await service.registerStay({ requestedHours: 0, peopleCount: 1, clientName }, 'user-1');
    expect(registered).toMatchObject({ clientName, notes: '[VENTA_EXTERNA]', timeCost: 0, status: 'PENDIENTE' });
    // La fila se lee de nuevo al confirmar, después de cargar el borrador.
    Object.assign(await startTransaction.stay.findUnique(), registered);
    startTransaction.order.findFirst.mockResolvedValueOnce({
      id: 'first-order', items: [{ id: 'drink', status: 'PENDIENTE', destination: 'COCINA' }],
    });
    const startedAt = new Date('2026-11-18T17:42:00Z');
    vi.setSystemTime(startedAt);

    const result = await service.startStay('stay-1', 'user-1');
    expect(result.stay).toMatchObject({
      status: 'ACTIVA', startTime: startedAt, clientName: clientName || '13:42', timeCost: 0,
    });
    expect(startTransaction.order.update).toHaveBeenCalledWith({
      where: { id: 'first-order' },
      data: { status: 'EN_PREPARACION', sentAt: startedAt, batchNumber: 1 },
    });
  });

  it('envía a cocina el pedido provisional al iniciar la estadía', async () => {
    const { service, startTransaction, audit } = makeService();
    startTransaction.order.findFirst.mockResolvedValueOnce({
      id: 'order-1',
      items: [
        { id: 'item-1', status: 'PENDIENTE', destination: 'COCINA' },
        { id: 'item-2', status: 'PENDIENTE', destination: 'COCINA' },
      ],
    });

    const result = await service.startStay('stay-1', 'user-1');

    expect(startTransaction.order.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'order-1' },
      data: expect.objectContaining({ status: 'EN_PREPARACION', batchNumber: 1, sentAt: result.stay.startTime }),
    }));
    expect(startTransaction.orderItem.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ['item-1', 'item-2'] } },
      data: { status: 'EN_PREPARACION' },
    });
    expect(result.sentOrder).toEqual(expect.objectContaining({ id: 'order-1', itemCount: 2 }));
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'ORDER_SENT_TO_KITCHEN' }));
  });

  it('impide iniciar dos veces la misma estadía', async () => {
    const { service, prisma } = makeService();
    prisma.$transaction.mockImplementationOnce(async (callback: (tx: unknown) => unknown) => callback({
      stay: { findUnique: vi.fn(async () => ({ id: 'stay-1', status: 'ACTIVA' })) },
    }));

    await expect(service.startStay('stay-1', 'user-1')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('detiene un inicio concurrente antes de tocar miembros o pedidos', async () => {
    const { service, startTransaction, audit } = makeService();
    startTransaction.stay.updateMany.mockResolvedValueOnce({ count: 0 });

    await expect(service.startStay('stay-1', 'user-1')).rejects.toBeInstanceOf(BadRequestException);

    expect(startTransaction.stayMember.updateMany).not.toHaveBeenCalled();
    expect(startTransaction.order.findFirst).not.toHaveBeenCalled();
    expect(audit.log).not.toHaveBeenCalled();
  });

  it('elimina un registro provisional y sus miembros al cancelarlo', async () => {
    const { service, startTransaction, audit } = makeService();

    await service.cancelPendingStay('stay-1', 'user-1');

    expect(startTransaction.stayMember.deleteMany).toHaveBeenCalledWith({ where: { stayId: 'stay-1' } });
    expect(startTransaction.stay.delete).toHaveBeenCalledWith({ where: { id: 'stay-1' } });
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'STAY_REGISTRATION_CANCELLED' }));
  });

  it('elimina los pedidos que pueden contener Yapas antes de los integrantes y registra auditoría', async () => {
    const { service, startTransaction, audit } = makeService();
    startTransaction.stay.findUnique.mockResolvedValueOnce({
      id: 'stay-active',
      clientName: 'Mesa 1',
      peopleCount: 3,
      startTime: new Date('2026-11-22T10:00:00Z'),
      paidAmount: 0,
      payments: [],
      members: [{ id: 'm-1', paymentStatus: 'PENDIENTE' }],
    });
    startTransaction.order.deleteMany = vi.fn(async () => ({ count: 1 }));

    const res = await service.deleteStay('stay-active', 'admin-1');

    expect(res).toEqual({ id: 'stay-active', deleted: true, message: 'Estadía eliminada correctamente' });
    expect(startTransaction.stayMember.deleteMany).toHaveBeenCalledWith({ where: { stayId: 'stay-active' } });
    expect(startTransaction.order.deleteMany).toHaveBeenCalledWith({ where: { stayId: 'stay-active' } });
    expect(startTransaction.order.deleteMany).toHaveBeenCalledBefore(startTransaction.stayMember.deleteMany);
    expect(startTransaction.stay.delete).toHaveBeenCalledWith({ where: { id: 'stay-active' } });
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({
      action: 'STAY_DELETED',
      entity: 'Stay',
      entityId: 'stay-active',
      userId: 'admin-1',
    }));
  });

  it('rechaza eliminar una estadía que ya tiene cobros registrados', async () => {
    const { service, startTransaction } = makeService();
    startTransaction.stay.findUnique.mockResolvedValueOnce({
      id: 'stay-paid',
      clientName: 'Mesa 2',
      peopleCount: 2,
      paidAmount: 20,
      payments: [{ id: 'pay-1', status: 'COMPLETADO' }],
      members: [],
    });

    await expect(service.deleteStay('stay-paid', 'admin-1')).rejects.toThrow(BadRequestException);
  });
});
