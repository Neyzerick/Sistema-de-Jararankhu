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
      cashShift: { findUnique: vi.fn(async () => shift) },
      cashMovement: {
        create: vi.fn(async ({ data }) => ({ id: 'movement-1', ...data, user: { id: 'user-1', username: 'admin', email: null } })),
        update: vi.fn(async ({ data }) => ({ id: 'movement-1', ...data, user: { id: 'user-1', username: 'admin', email: null } })),
      },
    };
    const prisma = {
      $transaction: vi.fn(async (callback: (client: typeof tx) => unknown) => callback(tx)),
      cashShift: {
        findUnique: vi.fn(async () => shift),
        update: vi.fn(async ({ data }) => ({
          ...shift,
          ...data,
          openedBy: { id: 'user-1', username: 'admin', email: null },
          closedBy: { id: 'user-1', username: 'admin', email: null },
        })),
      },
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

  it('corrige monto y medio de un movimiento dejando la operación trazable', async () => {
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

    await service.updateMovement('shift-1', 'movement-1', {
      amount: 20,
      method: 'QR' as never,
    }, 'user-1');

    expect(tx.cashMovement.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'movement-1' },
      data: { amount: 20, method: 'QR' },
    }));
    expect(auditService.log).toHaveBeenCalledWith(expect.objectContaining({
      action: 'CASH_MOVEMENT_CORRECTED',
      details: expect.objectContaining({
        previous: { amount: 10, method: 'EFECTIVO' },
        current: { amount: 20, method: 'QR' },
      }),
    }));
  });

  it('rechaza corregir un egreso a un medio sin saldo suficiente', async () => {
    const { service, tx } = makeService(openShift({
      movements: [{ id: 'movement-1', type: 'EGRESO', method: 'EFECTIVO', amount: 10, reason: 'Insumo' }],
    }));

    await expect(service.updateMovement('shift-1', 'movement-1', {
      amount: 1,
      method: 'QR' as never,
    }, 'user-1')).rejects.toBeInstanceOf(BadRequestException);

    expect(tx.cashMovement.update).not.toHaveBeenCalled();
  });
});
