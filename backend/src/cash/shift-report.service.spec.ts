import { describe, expect, it, vi } from 'vitest';
import { ShiftReportService } from './shift-report.service.js';

describe('ShiftReportService - Desglose de ingresos en Efectivo y QR', () => {
  const makeService = (shiftData: Record<string, unknown>) => {
    const prisma = {
      cashShift: {
        findUnique: vi.fn(async () => shiftData),
      },
      orderItem: {
        findMany: vi.fn(async () => []),
      },
    };
    return new ShiftReportService(prisma as never);
  };

  it('calcula correctamente el desglose de estadía y productos entre Efectivo, QR y Mixto', async () => {
    const shiftMock = {
      id: 'shift-1',
      shiftType: 'MANANA',
      status: 'ABIERTO',
      openedAt: new Date('2026-11-22T08:00:00Z'),
      closedAt: null,
      openedBy: { username: 'cajero1' },
      closedBy: null,
      payments: [
        // Pago 1: 100% Efectivo (Estadía 20 Bs, Producto 10 Bs)
        {
          id: 'pay-1',
          paymentNumber: 1,
          method: 'EFECTIVO',
          amount: 30,
          amountCash: 30,
          amountQr: null,
          stayId: 'stay-1',
          stay: { id: 'stay-1', clientName: 'Grupo 1', peopleCount: 2, startTime: new Date('2026-11-22T08:15:00Z'), requestedHours: 2, notes: '' },
          details: [
            { type: 'ESTADIA', description: 'Estadia Juan', subtotal: 20, stayMemberId: 'm-1', quantity: 1 },
            { type: 'PRODUCTO', description: 'Cafe americano', subtotal: 10, quantity: 1 },
          ],
        },
        // Pago 2: 100% QR (Estadía 15 Bs, Producto 15 Bs)
        {
          id: 'pay-2',
          paymentNumber: 2,
          method: 'QR',
          amount: 30,
          amountCash: null,
          amountQr: 30,
          stayId: 'stay-2',
          stay: { id: 'stay-2', clientName: 'Grupo 2', peopleCount: 1, startTime: new Date('2026-11-22T08:30:00Z'), requestedHours: 1, notes: '' },
          details: [
            { type: 'ESTADIA', description: 'Estadia Pedro', subtotal: 15, stayMemberId: 'm-2', quantity: 1 },
            { type: 'PRODUCTO', description: 'Capuchino', subtotal: 15, quantity: 1 },
          ],
        },
        // Pago 3: Mixto (Total 40 Bs: 20 Bs Efectivo y 20 Bs QR; Detalles: Estadía 20 Bs, Producto 20 Bs -> 50% split)
        {
          id: 'pay-3',
          paymentNumber: 3,
          method: 'MIXTO',
          amount: 40,
          amountCash: 20,
          amountQr: 20,
          stayId: 'stay-3',
          stay: { id: 'stay-3', clientName: 'Grupo 3', peopleCount: 1, startTime: new Date('2026-11-22T09:00:00Z'), requestedHours: 1, notes: '' },
          details: [
            { type: 'ESTADIA', description: 'Estadia Maria', subtotal: 20, stayMemberId: 'm-3', quantity: 1 },
            { type: 'PRODUCTO', description: 'Te helado', subtotal: 20, quantity: 2 },
          ],
        },
      ],
    };

    const service = makeService(shiftMock);
    const report = await service.build('shift-1');

    // Estadía:
    // Pago 1: 20 Ef, 0 QR
    // Pago 2: 0 Ef, 15 QR
    // Pago 3: 10 Ef, 10 QR
    // Total Estadía: 55 Bs -> Efectivo: 30 Bs, QR: 25 Bs
    expect(report.summary.stayIncome).toBe(55);
    expect(report.summary.stayIncomeCash).toBe(30);
    expect(report.summary.stayIncomeQr).toBe(25);

    // Productos:
    // Pago 1: 10 Ef, 0 QR
    // Pago 2: 0 Ef, 15 QR
    // Pago 3: 10 Ef, 10 QR
    // Total Productos: 45 Bs -> Efectivo: 20 Bs, QR: 25 Bs
    expect(report.summary.productIncome).toBe(45);
    expect(report.summary.productIncomeCash).toBe(20);
    expect(report.summary.productIncomeQr).toBe(25);

    // Totales:
    expect(report.summary.totalCash).toBe(50);
    expect(report.summary.totalQr).toBe(50);
    expect(report.summary.totalIncome).toBe(100);
  });

  it('incluye el monto corregido en el total y mantiene el detalle histórico', async () => {
    const details = [
      { type: 'ESTADIA', description: 'Tiempo', quantity: 1, subtotal: 10 },
      { type: 'PRODUCTO', description: 'Café', quantity: 1, subtotal: 10 },
      { type: 'OTRO', description: 'Uso de TV', quantity: 1, subtotal: 15 },
    ];
    const service = makeService({
      id: 'shift-1', openedBy: { username: 'Caja' },
      payments: [{ method: 'MIXTO', amount: 29, amountCash: 9, amountQr: 20, details }],
    });

    const report = await service.build('shift-1');
    expect(report.summary).toMatchObject({
      totalCash: 9, totalQr: 20, totalIncome: 29, stayIncome: 7, productIncome: 7, tvIncome: 15,
    });
    expect(details.map(detail => detail.subtotal)).toEqual([10, 10, 15]);
  });

  it('exporta a Excel generando el archivo con el desglose de Efectivo y QR', async () => {
    const shiftMock = {
      id: 'shift-1',
      shiftType: 'MANANA',
      status: 'CERRADO',
      openedAt: new Date('2026-11-22T08:00:00Z'),
      closedAt: new Date('2026-11-22T14:00:00Z'),
      openedBy: { username: 'cajero1' },
      closedBy: { username: 'admin' },
      payments: [
        {
          id: 'pay-1',
          method: 'EFECTIVO',
          amount: 25,
          amountCash: 25,
          amountQr: null,
          stayId: null,
          stay: null,
          details: [
            { type: 'ESTADIA', description: 'Estadía', subtotal: 15, quantity: 1 },
            { type: 'PRODUCTO', description: 'Mocochinchi', subtotal: 10, quantity: 1 },
          ],
        },
      ],
    };

    const service = makeService(shiftMock);
    const result = await service.export('shift-1', 'xlsx');

    expect(result.contentType).toBe('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    expect(result.filename).toMatch(/reporte-turno-.*\.xlsx/);
    expect(result.buffer.length).toBeGreaterThan(0);
  });

  it('exporta a PDF generando el archivo con el desglose de Efectivo y QR', async () => {
    const shiftMock = {
      id: 'shift-1',
      shiftType: 'TARDE',
      status: 'ABIERTO',
      openedAt: new Date('2026-11-22T14:00:00Z'),
      closedAt: null,
      openedBy: { username: 'cajero2' },
      closedBy: null,
      payments: [
        {
          id: 'pay-1',
          method: 'QR',
          amount: 50,
          amountCash: null,
          amountQr: 50,
          stayId: null,
          stay: null,
          details: [
            { type: 'ESTADIA', description: 'Estadía', subtotal: 30, quantity: 1 },
            { type: 'PRODUCTO', description: 'Brownie', subtotal: 20, quantity: 2 },
          ],
        },
      ],
    };

    const service = makeService(shiftMock);
    const result = await service.export('shift-1', 'pdf');

    expect(result.contentType).toBe('application/pdf');
    expect(result.filename).toMatch(/reporte-turno-.*\.pdf/);
    expect(result.buffer.length).toBeGreaterThan(0);
  });
});
