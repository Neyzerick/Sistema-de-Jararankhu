import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { OpenShiftDto } from './dto/open-shift.dto.js';
import { CloseShiftDto } from './dto/close-shift.dto.js';
import { CreateMovementDto } from './dto/create-movement.dto.js';

@Injectable()
export class CashService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async getCurrentShift() {
    const shift = await this.prisma.cashShift.findFirst({
      where: { status: 'ABIERTO' },
      orderBy: { openedAt: 'desc' },
      include: {
        openedBy: {
          select: {
            id: true,
            username: true,
            email: true,
          },
        },
        movements: {
          orderBy: { createdAt: 'desc' },
          include: {
            user: {
              select: {
                id: true,
                username: true,
                email: true,
              },
            },
          },
        },
        payments: {
          where: { status: 'COMPLETADO' },
          orderBy: { createdAt: 'desc' },
          include: {
            user: {
              select: {
                id: true,
                username: true,
                email: true,
                firstName: true,
                lastName: true,
              },
            },
            stay: {
              select: {
                id: true,
                clientName: true,
                startTime: true,
                endTime: true,
                peopleCount: true,
                totalMinutes: true,
                timeCost: true,
                paidAmount: true,
              },
            },
            details: {
              orderBy: { createdAt: 'asc' },
            },
          },
        },
      },
    });

    if (!shift) {
      return null;
    }

    const initialCash = Number(shift.initialCash);

    let totalCashSales = 0;
    let totalQrSales = 0;
    let totalCardSales = 0;

    for (const payment of shift.payments) {
      const amount = Number(payment.amount);
      if (payment.method === 'MIXTO') {
        totalCashSales += Number(payment.amountCash || 0);
        totalQrSales += Number(payment.amountQr || 0);
      } else if (payment.method === 'EFECTIVO') {
        totalCashSales += amount;
      } else if (payment.method === 'QR' || payment.method === 'TRANSFERENCIA') {
        totalQrSales += amount;
      } else if (payment.method === 'TARJETA') {
        totalCardSales += amount;
      }
    }

    const totalSales = Number((totalCashSales + totalQrSales + totalCardSales).toFixed(2));

    let totalCashIn = 0;
    let totalCashOut = 0;
    let totalQrIn = 0;
    let totalQrOut = 0;

    for (const movement of shift.movements) {
      const amount = Number(movement.amount);
      const isQr = movement.method === 'QR';
      if (movement.type === 'INGRESO') {
        if (isQr) totalQrIn += amount;
        else totalCashIn += amount;
      } else if (movement.type === 'EGRESO') {
        if (isQr) totalQrOut += amount;
        else totalCashOut += amount;
      }
    }

    const totalIngresos = Number((totalSales + totalCashIn + totalQrIn).toFixed(2));
    const totalGastos = Number((totalCashOut + totalQrOut).toFixed(2));

    // Fórmula oficial Jararankhu:
    // SALDO CIERRE = SALDO ANTERIOR + TOTAL INGRESOS EFECTIVO - TOTAL GASTOS EFECTIVO
    const expectedCash = Number(
      (initialCash + totalCashSales + totalCashIn - totalCashOut).toFixed(2),
    );

    return {
      ...shift,
      initialCash,
      expectedCash,
      actualCash: shift.actualCash ? Number(shift.actualCash) : null,
      difference: shift.difference ? Number(shift.difference) : null,
      totalSales,
      totalCashSales: Number(totalCashSales.toFixed(2)),
      totalQrSales: Number(totalQrSales.toFixed(2)),
      totalCardSales: Number(totalCardSales.toFixed(2)),
      totalCashIn: Number(totalCashIn.toFixed(2)),
      totalCashOut: Number(totalCashOut.toFixed(2)),
      totalQrIn: Number(totalQrIn.toFixed(2)),
      totalQrOut: Number(totalQrOut.toFixed(2)),
      totalIngresos,
      totalGastos,
      movements: shift.movements.map((m) => ({
        ...m,
        amount: Number(m.amount),
      })),
      payments: shift.payments.map((p) => ({
        ...p,
        amount: Number(p.amount),
        amountCash: p.amountCash ? Number(p.amountCash) : null,
        amountQr: p.amountQr ? Number(p.amountQr) : null,
        amountReceived: p.amountReceived ? Number(p.amountReceived) : null,
        change: p.change ? Number(p.change) : null,
        originalAmount: p.originalAmount ? Number(p.originalAmount) : null,
        isAmountModified: Boolean(p.isAmountModified),
        modificationReason: p.modificationReason || null,
        stay: p.stay
          ? {
              ...p.stay,
              timeCost: p.stay.timeCost ? Number(p.stay.timeCost) : null,
              paidAmount: Number(p.stay.paidAmount || 0),
            }
          : null,
        details: (p.details || []).map((d) => ({
          ...d,
          unitPrice: Number(d.unitPrice),
          subtotal: Number(d.subtotal),
        })),
      })),
    };
  }

  async openShift(dto: OpenShiftDto, userId: string) {
    const activeShift = await this.prisma.cashShift.findFirst({
      where: { status: 'ABIERTO' },
    });

    if (activeShift) {
      throw new BadRequestException('Ya existe un turno de caja abierto en el sistema');
    }

    const shiftType = dto.shiftType || 'MANANA';

    const newShift = await this.prisma.cashShift.create({
      data: {
        userId,
        shiftType,
        initialCash: dto.initialCash,
        status: 'ABIERTO',
        notes: dto.notes,
      },
    });

    await this.auditService.log({
      action: 'CASH_SHIFT_OPENED',
      entity: 'CashShift',
      entityId: newShift.id,
      userId,
      details: {
        shiftType,
        initialCash: dto.initialCash,
        notes: dto.notes,
      },
    });

    return this.getCurrentShift();
  }


  async closeShift(shiftId: string, dto: CloseShiftDto, userId: string) {
    const shift = await this.prisma.cashShift.findUnique({
      where: { id: shiftId },
      include: {
        payments: { where: { status: 'COMPLETADO' } },
        movements: true,
      },
    });

    if (!shift) {
      throw new NotFoundException('Turno de caja no encontrado');
    }

    if (shift.status !== 'ABIERTO') {
      throw new BadRequestException('El turno de caja ya se encuentra cerrado');
    }

    // Validar el desglose de billetes/monedas (cantidades enteras no negativas)
    if (dto.cashCountDetails) {
      for (const [denomination, count] of Object.entries(dto.cashCountDetails)) {
        if (
          typeof count !== 'number' ||
          !Number.isFinite(count) ||
          !Number.isInteger(count) ||
          count < 0
        ) {
          throw new BadRequestException(
            `El desglose de efectivo contiene un valor inválido para la denominación ${denomination}`,
          );
        }
      }
    }

    const initialCash = Number(shift.initialCash);

    let totalCashSales = 0;
    let totalQrSales = 0;
    let totalCardSales = 0;

    for (const payment of shift.payments) {
      const amount = Number(payment.amount);
      if (payment.method === 'MIXTO') {
        totalCashSales += Number(payment.amountCash || 0);
        totalQrSales += Number(payment.amountQr || 0);
      } else if (payment.method === 'EFECTIVO') {
        totalCashSales += amount;
      } else if (payment.method === 'QR' || payment.method === 'TRANSFERENCIA') {
        totalQrSales += amount;
      } else if (payment.method === 'TARJETA') {
        totalCardSales += amount;
      }
    }

    const totalSales = Number((totalCashSales + totalQrSales + totalCardSales).toFixed(2));

    let totalCashIn = 0;
    let totalCashOut = 0;

    for (const movement of shift.movements) {
      const amount = Number(movement.amount);
      if (movement.type === 'INGRESO') {
        totalCashIn += amount;
      } else if (movement.type === 'EGRESO') {
        totalCashOut += amount;
      }
    }

    const expectedCash = Number(
      (initialCash + totalCashSales + totalCashIn - totalCashOut).toFixed(2),
    );
    const actualCash = Number(dto.actualCash.toFixed(2));
    const difference = Number((actualCash - expectedCash).toFixed(2));

    const updatedNotes = dto.notes
      ? shift.notes
        ? `${shift.notes} | Cierre: ${dto.notes}`
        : dto.notes
      : shift.notes;

    const closedShift = await this.prisma.cashShift.update({
      where: { id: shiftId },
      data: {
        status: 'CERRADO',
        closedByUserId: userId,
        closedAt: new Date(),
        expectedCash,
        actualCash,
        difference,
        subtotalCash: totalCashSales,
        subtotalQr: totalQrSales,
        totalCard: totalCardSales,
        totalQr: totalQrSales,
        totalSales,
        cashCountDetails: dto.cashCountDetails ? (dto.cashCountDetails as any) : undefined,
        notes: updatedNotes,

      },
      include: {
        openedBy: {
          select: {
            id: true,
            username: true,
            email: true,
          },
        },
        closedBy: {
          select: {
            id: true,
            username: true,
            email: true,
          },
        },
      },
    });

    await this.auditService.log({
      action: 'CASH_SHIFT_CLOSED',
      entity: 'CashShift',
      entityId: shiftId,
      userId,
      details: {
        initialCash,
        expectedCash,
        actualCash,
        difference,
        totalSales,
        totalCashSales,
        totalQrSales,
        totalCardSales,
        cashCountDetails: dto.cashCountDetails || null,
      },
    });

    return {
      ...closedShift,
      initialCash: Number(closedShift.initialCash),
      expectedCash: closedShift.expectedCash ? Number(closedShift.expectedCash) : null,
      actualCash: closedShift.actualCash ? Number(closedShift.actualCash) : null,
      difference: closedShift.difference ? Number(closedShift.difference) : null,
      subtotalCash: closedShift.subtotalCash ? Number(closedShift.subtotalCash) : null,
      subtotalQr: closedShift.subtotalQr ? Number(closedShift.subtotalQr) : null,
      totalCard: closedShift.totalCard ? Number(closedShift.totalCard) : null,
      totalQr: closedShift.totalQr ? Number(closedShift.totalQr) : null,
      totalSales: closedShift.totalSales ? Number(closedShift.totalSales) : null,
    };
  }

  async createMovement(shiftId: string, dto: CreateMovementDto, userId: string) {
    const shift = await this.prisma.cashShift.findUnique({
      where: { id: shiftId },
    });

    if (!shift) {
      throw new NotFoundException('Turno de caja no encontrado');
    }

    if (shift.status !== 'ABIERTO') {
      throw new BadRequestException('No se pueden registrar movimientos en un turno de caja cerrado');
    }

    const movementMethod = dto.method || 'EFECTIVO';

    const movement = await this.prisma.cashMovement.create({
      data: {
        cashShiftId: shiftId,
        userId,
        type: dto.type,
        method: movementMethod,
        amount: dto.amount,
        reason: dto.reason,
      },
      include: {
        user: {
          select: {
            id: true,
            username: true,
            email: true,
          },
        },
      },
    });

    await this.auditService.log({
      action: 'CASH_MOVEMENT_CREATED',
      entity: 'CashMovement',
      entityId: movement.id,
      userId,
      details: {
        shiftId,
        type: dto.type,
        method: movementMethod,
        amount: dto.amount,
        reason: dto.reason,
      },
    });


    return {
      ...movement,
      amount: Number(movement.amount),
    };
  }

  async getShiftsHistory(limit = 20, offset = 0) {
    const safeLimit = Number.isFinite(limit) ? Math.min(Math.max(Math.trunc(limit), 1), 100) : 20;
    const safeOffset = Number.isFinite(offset) ? Math.max(Math.trunc(offset), 0) : 0;

    const [shifts, total] = await Promise.all([
      this.prisma.cashShift.findMany({
        take: safeLimit,
        skip: safeOffset,
        orderBy: { openedAt: 'desc' },
        include: {
          openedBy: {
            select: {
              id: true,
              username: true,
              email: true,
            },
          },
          closedBy: {
            select: {
              id: true,
              username: true,
              email: true,
            },
          },
          _count: {
            select: {
              payments: true,
              movements: true,
            },
          },
        },
      }),
      this.prisma.cashShift.count(),
    ]);

    return {
      total,
      limit: safeLimit,
      offset: safeOffset,
      shifts: shifts.map((s) => ({
        ...s,
        initialCash: Number(s.initialCash),
        expectedCash: s.expectedCash ? Number(s.expectedCash) : null,
        actualCash: s.actualCash ? Number(s.actualCash) : null,
        difference: s.difference ? Number(s.difference) : null,
        totalCard: s.totalCard ? Number(s.totalCard) : null,
        totalQr: s.totalQr ? Number(s.totalQr) : null,
        totalSales: s.totalSales ? Number(s.totalSales) : null,
      })),
    };
  }

  async getShiftMovements(shiftId: string) {
    const movements = await this.prisma.cashMovement.findMany({
      where: { cashShiftId: shiftId },
      orderBy: { createdAt: 'desc' },
      include: {
        user: {
          select: {
            id: true,
            username: true,
            email: true,
          },
        },
      },
    });

    return movements.map((m) => ({
      ...m,
      amount: Number(m.amount),
    }));
  }
}
