import { BadRequestException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { StaysService } from './stays.service.js';

describe('StaysService - registro previo e inicio de estadía', () => {
  const makeService = () => {
    const startTransaction = {
      stay: {
        findUnique: vi.fn(async () => ({ id: 'stay-1', status: 'PENDIENTE' })),
        update: vi.fn(async ({ data }) => ({
          id: 'stay-1', clientName: 'Grupo 12:30', peopleCount: 2, ...data,
          user: { id: 'user-1', username: 'cajero', email: 'cajero@test.local' },
          members: [],
        })),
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
      calculateStayPricing: vi.fn(() => ({ totalCost: 0 })),
    };
    return { service: new StaysService(prisma as never, audit as never, pricing as never), prisma, audit, startTransaction };
  };

  it('registra un grupo como PENDIENTE sin iniciar el reloj', async () => {
    const { service, prisma, audit } = makeService();

    await service.registerStay({ clientName: 'Grupo 12:30', peopleCount: 2 }, 'user-1');

    expect(prisma.stay.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: 'PENDIENTE' }),
    }));
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'STAY_REGISTERED' }));
  });

  it('inicia una estadía pendiente y reinicia el tiempo de sus miembros', async () => {
    const { service, audit, startTransaction } = makeService();

    await service.startStay('stay-1', 'user-1');

    expect(startTransaction.stayMember.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { stayId: 'stay-1', status: 'ACTIVO' },
      data: { startTime: expect.any(Date) },
    }));
    expect(startTransaction.stay.update).toHaveBeenCalledWith(expect.objectContaining({
      data: { status: 'ACTIVA', startTime: expect.any(Date) },
    }));
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'STAY_STARTED' }));
  });

  it('envía a cocina el pedido provisional al iniciar la estadía', async () => {
    const { service, startTransaction, audit } = makeService();
    startTransaction.order.findFirst.mockResolvedValueOnce({
      id: 'order-1',
      items: [{ id: 'item-1' }, { id: 'item-2' }],
    });

    const result = await service.startStay('stay-1', 'user-1');

    expect(startTransaction.order.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'order-1' },
      data: expect.objectContaining({ status: 'EN_PREPARACION', batchNumber: 1 }),
    }));
    expect(startTransaction.orderItem.updateMany).toHaveBeenCalledWith({
      where: { orderId: 'order-1', status: 'PENDIENTE' },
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

  it('elimina un registro provisional y sus miembros al cancelarlo', async () => {
    const { service, startTransaction, audit } = makeService();

    await service.cancelPendingStay('stay-1', 'user-1');

    expect(startTransaction.stayMember.deleteMany).toHaveBeenCalledWith({ where: { stayId: 'stay-1' } });
    expect(startTransaction.stay.delete).toHaveBeenCalledWith({ where: { id: 'stay-1' } });
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'STAY_REGISTRATION_CANCELLED' }));
  });
});
