import { BadRequestException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { CashService } from './cash.service.js';

const openShift = (overrides: Record<string, unknown> = {}) => ({
  id: 'shift-1',
  status: 'ABIERTO',
  initialCash: 100,
  payments: [],
  movements: [],
  ...overrides,
});

describe('CashService - ingresos, egresos y arqueo', () => {
  const makeService = (shift = openShift()) => {
    const tx = {
      cashShift: {
        findUnique: vi.fn(async () => shift),
        update: vi.fn(async ({ data }) => ({
          ...shift,
          ...data,
          openedBy: { id: 'user-1', username: 'admin', email: null },
          closedBy: { id: 'user-1', username: 'admin', email: null },
        })),
      },
      cashMovement: {
        create: vi.fn(async ({ data }) => ({ id: 'movement-1', ...data, user: { id: 'user-1', username: 'admin', email: null } })),
        update: vi.fn(async ({ data }) => ({ id: 'movement-1', ...data, user: { id: 'user-1', username: 'admin', email: null } })),
      },
    };
    const prisma = {
      $transaction: vi.fn(async (callback: (client: typeof tx) => unknown) => callback(tx)),
      cashShift: tx.cashShift,
    };
    const auditService = { log: vi.fn(async () => undefined) };
    return { service: new CashService(prisma as never, auditService as never), prisma, tx, auditService };
  };

  it('rechaza un egreso QR cuando no existe saldo QR', async () => {
    const { service, tx } = makeService();

    await expect(service.createMovement('shift-1', {
      type: 'EGRESO' as never,
      method: 'QR' as never,
      amount: 1,
      reason: 'Compra digital',
    }, 'user-1')).rejects.toBeInstanceOf(BadRequestException);

    expect(tx.cashMovement.create).not.toHaveBeenCalled();
  });

  it('acepta un egreso QR hasta el saldo QR exacto', async () => {
    const { service, tx } = makeService(openShift({
      payments: [{ method: 'QR', amount: 25 }],
    }));

    await service.createMovement('shift-1', {
      type: 'EGRESO' as never,
      method: 'QR' as never,
      amount: 25,
      reason: 'Pago de insumo digital',
    }, 'user-1');

    expect(tx.cashMovement.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ method: 'QR', amount: 25 }),
    }));
  });

  it('no descuenta un egreso QR del efectivo esperado al cerrar el turno', async () => {
    const { service, prisma } = makeService(openShift({
      payments: [{ method: 'QR', amount: 30 }],
      movements: [{ type: 'EGRESO', method: 'QR', amount: 10 }],
    }));

    await service.closeShift('shift-1', {
      actualCash: 100,
      cashCountDetails: { 100: 1 },
    }, 'user-1');

    expect(prisma.cashShift.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ expectedCash: 100, difference: 0, totalQr: 20 }),
    }));
  });

  it('rechaza un arqueo cuyo desglose no coincide con el efectivo declarado', async () => {
    const { service, prisma } = makeService();

    await expect(service.closeShift('shift-1', {
      actualCash: 100,
      cashCountDetails: { 50: 1 },
    }, 'user-1')).rejects.toBeInstanceOf(BadRequestException);

    expect(prisma.cashShift.update).not.toHaveBeenCalled();
  });

  it('rechaza dejar para el siguiente turno más efectivo del que fue contado', async () => {
    const { service, prisma } = makeService();

    await expect(service.closeShift('shift-1', {
      actualCash: 100,
      cashCountDetails: { 100: 1 },
      cashCarryover: 101,
    }, 'user-1')).rejects.toBeInstanceOf(BadRequestException);

    expect(prisma.cashShift.update).not.toHaveBeenCalled();
  });

  it('corrige el medio conservando el monto y la trazabilidad', async () => {
    const movement = {
      id: 'movement-1',
      type: 'EGRESO',
      method: 'EFECTIVO',
      amount: 10,
      reason: 'Compra de insumo',
    };
    const { service, tx, auditService } = makeService(openShift({
      payments: [{ method: 'QR', amount: 30 }],
      movements: [movement],
    }));

    await expect(service.updateMovement('shift-1', 'movement-1', {
      amount: 20,
      method: 'QR' as never,
    }, 'user-1')).rejects.toThrow('debe coincidir con el monto registrado');
    expect(tx.cashMovement.update).not.toHaveBeenCalled();

    await expect(service.updateMovement('shift-1', 'movement-1', {
      amount: 10,
      method: 'QR' as never,
    }, 'user-1')).resolves.toMatchObject({ amount: 10, method: 'QR' });

    expect(tx.cashMovement.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'movement-1' },
      data: { method: 'QR', amountCash: null, amountQr: null },
    }));
    expect(auditService.log).toHaveBeenCalledWith(expect.objectContaining({
      action: 'CASH_MOVEMENT_CORRECTED',
      details: expect.objectContaining({
        previous: { amount: 10, method: 'EFECTIVO', amountCash: 10, amountQr: 0 },
        current: { amount: 10, method: 'QR', amountCash: 0, amountQr: 10 },
      }),
    }), tx);
  });

  it('rechaza corregir un egreso a un medio sin saldo suficiente', async () => {
    const { service, tx } = makeService(openShift({
      movements: [{ id: 'movement-1', type: 'EGRESO', method: 'EFECTIVO', amount: 10, reason: 'Insumo' }],
    }));

    await expect(service.updateMovement('shift-1', 'movement-1', {
      amount: 10,
      method: 'QR' as never,
    }, 'user-1')).rejects.toThrow('saldo disponible en QR');

    expect(tx.cashMovement.update).not.toHaveBeenCalled();
  });

  it('valida ambas partes de un egreso mixto contra sus saldos', async () => {
    const { service, tx } = makeService(openShift({ initialCash: 10, payments: [{ method: 'QR', amount: 8 }] }));
    const dto = { type: 'EGRESO' as never, method: 'MIXTO' as never, reason: 'Insumos', amount: 12 };
    await expect(service.createMovement('shift-1', { ...dto, amountCash: 3, amountQr: 9 }, 'user-1'))
      .rejects.toThrow('saldo disponible en QR');
    await expect(service.createMovement('shift-1', { ...dto, amountCash: 11, amountQr: 1 }, 'user-1'))
      .rejects.toThrow('saldo disponible en efectivo');
    await expect(service.createMovement('shift-1', { ...dto, amountCash: 4, amountQr: 8 }, 'user-1'))
      .resolves.toMatchObject({ method: 'MIXTO', amount: 12, amountCash: 4, amountQr: 8 });
    expect(tx.cashMovement.create).toHaveBeenCalledTimes(1);
  });

  it('repone ambas partes del egreso original antes de evaluar la corrección', async () => {
    const movement = { id: 'egreso', type: 'EGRESO', method: 'MIXTO', amount: 10, amountCash: 5, amountQr: 5 };
    const { service } = makeService(openShift({ initialCash: 5, payments: [{ method: 'QR', amount: 10 }], movements: [movement] }));
    await expect(service.updateMovement('shift-1', 'egreso', {
      method: 'MIXTO' as never, amount: 10, amountCash: 4, amountQr: 6,
    }, 'user-1')).resolves.toMatchObject({ amount: 10, amountCash: 4, amountQr: 6 });
  });

  it('rechaza una corrección de ingreso si retira QR ya utilizado', async () => {
    const movements = [
      { id: 'income', type: 'INGRESO', method: 'QR', amount: 20 },
      { id: 'expense', type: 'EGRESO', method: 'QR', amount: 18 },
    ];
    const { service, tx } = makeService(openShift({ movements }));
    await expect(service.updateMovement('shift-1', 'income', {
      method: 'MIXTO' as never, amount: 20, amountCash: 4, amountQr: 16,
    }, 'user-1')).rejects.toThrow('saldo disponible en QR');
    expect(tx.cashMovement.update).not.toHaveBeenCalled();
  });

  it('permite al admin consultar historial de movimientos filtrado por turno y fecha', async () => {
    const { service, prisma } = makeService();
    (prisma as any).cashMovement = {
      findMany: vi.fn(async () => []),
      count: vi.fn(async () => 0),
    };

    await service.getMovementsHistory(50, 0, { date: '2026-11-21', shiftType: 'TARDE' }, true);

    expect((prisma as any).cashMovement.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          cashShift: { is: { shiftType: 'TARDE' } },
        }),
      }),
    );
  });

  it('filtra movimientos del cajero por el turno registrado y el día de Bolivia', async () => {
    const { service, prisma } = makeService();
    (prisma as any).cashMovement = {
      findMany: vi.fn(async () => []),
      count: vi.fn(async () => 0),
    };

    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2026-11-22T03:59:59.999Z'));
      await service.getMovementsHistory(50, 0, { date: '2026-10-01', shiftType: 'MANANA' }, false);

      const callArgs = (prisma as any).cashMovement.findMany.mock.calls[0][0];
      expect(callArgs.where).toEqual({
        cashShift: { is: { shiftType: 'MANANA' } },
        createdAt: { gte: new Date('2026-11-21T04:00:00Z'), lt: new Date('2026-11-22T04:00:00Z') },
      });
    } finally {
      vi.useRealTimers();
    }
  });
});
