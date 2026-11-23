import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { OpenShiftDto } from './dto/open-shift.dto.js';
import { CloseShiftDto } from './dto/close-shift.dto.js';
import { CreateMovementDto } from './dto/create-movement.dto.js';
import { UpdateMovementDto } from './dto/update-movement.dto.js';
import { calculateBalances, getMovementTender, resolveTender, validateBalanceReduction } from './cash-balances.js';

@Injectable()
export class CashService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  private readonly cashDenominations = new Set(['200', '100', '50', '20', '10', '5', '2', '1', '0.5', '0.2', '0.1']);

  private assertCurrencyAmount(amount: number, label: string) {
    if (!Number.isFinite(amount) || Number(amount.toFixed(2)) !== amount) {
      throw new BadRequestException(`${label} debe ser un monto válido con máximo dos decimales`);
    }
  }

  private validateCashCount(actualCash: number, details?: Record<string, number>) {
    this.assertCurrencyAmount(actualCash, 'El efectivo contado');
    if (!details) return;

    let calculatedCash = 0;
    for (const [denomination, count] of Object.entries(details)) {
      if (!this.cashDenominations.has(denomination)) {
        throw new BadRequestException(`La denominación ${denomination} no es válida para el arqueo`);
      }
      if (!Number.isInteger(count) || count < 0 || count > 10000) {
        throw new BadRequestException(`El desglose de efectivo contiene un valor inválido para la denominación ${denomination}`);
      }
      calculatedCash += Number(denomination) * count;
    }
    calculatedCash = Number(calculatedCash.toFixed(2));
    if (calculatedCash !== actualCash) {
      throw new BadRequestException('El efectivo declarado debe coincidir exactamente con el desglose de billetes y monedas');
    }
  }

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
                notes: true,
                requestedHours: true,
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

    const balances = calculateBalances(initialCash, shift.payments, shift.movements);

    return {
      ...shift,
      initialCash,
      canEditInitialCash: shift.payments.length === 0,
      actualCash: shift.actualCash ? Number(shift.actualCash) : null,
      difference: shift.difference ? Number(shift.difference) : null,
      ...balances,
      movements: shift.movements.map((m) => ({
        ...m,
        amount: Number(m.amount),
        ...getMovementTender(m),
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

  async getOpeningSuggestion() {
    const lastClosedShift = await this.prisma.cashShift.findFirst({
      where: { status: 'CERRADO' },
      orderBy: { closedAt: 'desc' },
      select: { cashCarryover: true, closedAt: true },
    });

    return {
      cashCarryover: Number(lastClosedShift?.cashCarryover || 0),
      closedAt: lastClosedShift?.closedAt || null,
    };
  }

  async openShift(dto: OpenShiftDto, userId: string) {
    this.assertCurrencyAmount(dto.initialCash, 'El fondo inicial');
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

  async updateInitialCash(shiftId: string, initialCash: number, userId: string) {
    this.assertCurrencyAmount(initialCash, 'El saldo anterior');
    // La condición se ejecuta en la misma actualización: no basta con ocultar
    // el botón en frontend, porque un cliente podría intentar llamar la API.
    const updated = await this.prisma.cashShift.updateMany({
      where: {
        id: shiftId,
        status: 'ABIERTO',
        payments: { none: { status: 'COMPLETADO' } },
      },
      data: { initialCash },
    });

    if (updated.count === 0) {
      const shift = await this.prisma.cashShift.findUnique({
        where: { id: shiftId },
        include: { _count: { select: { payments: { where: { status: 'COMPLETADO' } } } } },
      });

      if (!shift) throw new NotFoundException('Turno de caja no encontrado');
      if (shift.status !== 'ABIERTO') {
        throw new BadRequestException('No se puede modificar el saldo de un turno cerrado');
      }
      if (shift._count.payments > 0) {
        throw new BadRequestException('El saldo anterior no puede modificarse después del primer cobro');
      }
      throw new BadRequestException('No se pudo modificar el saldo anterior');
    }

    await this.auditService.log({
      action: 'CASH_INITIAL_BALANCE_UPDATED',
      entity: 'CashShift',
      entityId: shiftId,
      userId,
      details: { initialCash },
    });

    return this.getCurrentShift();
  }


  async closeShift(shiftId: string, dto: CloseShiftDto, userId: string) {
    const { closedShift, initialCash, actualCash, difference, cashCarryover, balances } = await this.prisma.$transaction(async (tx) => {
      const shift = await tx.cashShift.findUnique({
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

      const initialCash = Number(shift.initialCash);
      this.validateCashCount(dto.actualCash, dto.cashCountDetails);
      const cashCarryover = Number((dto.cashCarryover || 0).toFixed(2));
      this.assertCurrencyAmount(cashCarryover, 'El fondo para siguiente turno');
      if (cashCarryover > dto.actualCash) {
        throw new BadRequestException('El fondo para siguiente turno no puede ser mayor al efectivo físico contado');
      }
      const balances = calculateBalances(initialCash, shift.payments, shift.movements);
      const actualCash = Number(dto.actualCash.toFixed(2));
      const difference = Number((actualCash - balances.expectedCash).toFixed(2));
      if (difference !== 0 && (!dto.notes || dto.notes.trim().length < 10)) {
        throw new BadRequestException('Debes registrar una observación de al menos 10 caracteres cuando exista faltante o sobrante de efectivo');
      }

      const updatedNotes = dto.notes
        ? shift.notes
          ? `${shift.notes} | Cierre: ${dto.notes}`
          : dto.notes
        : shift.notes;

      const closedShift = await tx.cashShift.update({
        where: { id: shiftId },
        data: {
          status: 'CERRADO',
          closedByUserId: userId,
          closedAt: new Date(),
          expectedCash: balances.expectedCash,
          actualCash,
          difference,
          subtotalCash: balances.totalCashSales,
          subtotalQr: balances.totalQrSales,
          totalQr: balances.qrBalance,
          totalSales: balances.totalSales,
          cashCarryover,
          cashCountDetails: dto.cashCountDetails ?? undefined,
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
      return { closedShift, initialCash, actualCash, difference, cashCarryover, balances };
    }, { isolationLevel: 'Serializable' });

    await this.auditService.log({
      action: 'CASH_SHIFT_CLOSED',
      entity: 'CashShift',
      entityId: shiftId,
      userId,
      details: {
        initialCash,
        expectedCash: balances.expectedCash,
        actualCash,
        difference,
        totalSales: balances.totalSales,
        totalCashSales: balances.totalCashSales,
        totalQrSales: balances.totalQrSales,
        totalCashIn: balances.totalCashIn,
        totalCashOut: balances.totalCashOut,
        totalQrIn: balances.totalQrIn,
        totalQrOut: balances.totalQrOut,
        qrBalance: balances.qrBalance,
        cashCarryover,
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
      totalQr: closedShift.totalQr ? Number(closedShift.totalQr) : null,
      totalSales: closedShift.totalSales ? Number(closedShift.totalSales) : null,
      cashCarryover: closedShift.cashCarryover ? Number(closedShift.cashCarryover) : 0,
    };
  }

  async createMovement(shiftId: string, dto: CreateMovementDto, userId: string) {
    const method = dto.method ?? 'EFECTIVO';
    const split = resolveTender(method, dto.amount, dto);
    this.assertCurrencyAmount(dto.amount, 'El monto del movimiento');
    if (!dto.reason?.trim()) {
      throw new BadRequestException('El concepto o motivo del movimiento es obligatorio');
    }

    // La validación y la inserción comparten transacción para que dos egresos
    // concurrentes no puedan dejar un saldo de efectivo o QR negativo.
    const movement = await this.prisma.$transaction(async (tx) => {
      const shift = await tx.cashShift.findUnique({
        where: { id: shiftId },
        include: {
          payments: { where: { status: 'COMPLETADO' } },
          movements: true,
        },
      });

      if (!shift) throw new NotFoundException('Turno de caja no encontrado');
      if (shift.status !== 'ABIERTO') {
        throw new BadRequestException('No se pueden registrar movimientos en un turno de caja cerrado');
      }

      const balances = calculateBalances(Number(shift.initialCash), shift.payments, shift.movements);
      if (dto.type === 'EGRESO') {
        validateBalanceReduction(balances, { amountCash: -split.amountCash, amountQr: -split.amountQr });
      }

      const created = await tx.cashMovement.create({
        data: {
          cashShiftId: shiftId,
          userId,
          type: dto.type,
          method,
          amount: dto.amount,
          amountCash: method === 'MIXTO' ? split.amountCash : null,
          amountQr: method === 'MIXTO' ? split.amountQr : null,
          reason: dto.reason.trim(),
        },
        include: {
          user: {
            select: { id: true, username: true, email: true },
          },
        },
      });
      await this.auditService.log({
        action: 'CASH_MOVEMENT_CREATED', entity: 'CashMovement', entityId: created.id, userId,
        details: { shiftId, type: dto.type, method, amount: dto.amount, ...split, reason: dto.reason.trim() },
      }, tx);
      return created;
    }, { isolationLevel: 'Serializable' });

    return { ...movement, amount: Number(movement.amount), ...split };
  }

  async updateMovement(shiftId: string, movementId: string, dto: UpdateMovementDto, userId: string) {
    this.assertCurrencyAmount(dto.amount, 'El monto del movimiento');
    const updatedMovement = await this.prisma.$transaction(async (tx) => {
      const shift = await tx.cashShift.findUnique({
        where: { id: shiftId },
        include: {
          payments: { where: { status: 'COMPLETADO' } },
          movements: true,
        },
      });

      if (!shift) throw new NotFoundException('Turno de caja no encontrado');
      if (shift.status !== 'ABIERTO') {
        throw new BadRequestException('Solo se pueden corregir movimientos en un turno de caja abierto');
      }

      const movement = shift.movements.find((item) => item.id === movementId);
      if (!movement) {
        throw new NotFoundException('El movimiento indicado no pertenece a este turno');
      }
      const amount = Number(movement.amount);
      if (dto.amount !== amount) {
        throw new BadRequestException('El total de la corrección debe coincidir con el monto registrado');
      }
      const split = resolveTender(dto.method, amount, dto);
      const original = getMovementTender(movement);
      if (movement.method === dto.method && original.amountCash === split.amountCash && original.amountQr === split.amountQr) {
        throw new BadRequestException('El movimiento ya tiene ese monto y distribución');
      }
      const balances = calculateBalances(Number(shift.initialCash), shift.payments, shift.movements);
      const direction = movement.type === 'EGRESO' ? -1 : 1;
      validateBalanceReduction(balances, {
        amountCash: direction * (split.amountCash - original.amountCash),
        amountQr: direction * (split.amountQr - original.amountQr),
      });

      const current = await tx.cashMovement.update({
        where: { id: movementId },
        data: {
          method: dto.method,
          amountCash: dto.method === 'MIXTO' ? split.amountCash : null,
          amountQr: dto.method === 'MIXTO' ? split.amountQr : null,
        },
        include: { user: { select: { id: true, username: true, email: true } } },
      });
      await this.auditService.log({
        action: 'CASH_MOVEMENT_CORRECTED', entity: 'CashMovement', entityId: movementId, userId,
        details: {
          shiftId, type: movement.type, reason: movement.reason,
          previous: { amount: Number(movement.amount), method: movement.method, ...original },
          current: { amount, method: dto.method, ...split },
        },
      }, tx);
      return { ...current, amount, ...split };
    }, { isolationLevel: 'Serializable' });

    return updatedMovement;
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
          payments: {
            where: { status: 'COMPLETADO' },
            select: {
              stayId: true,
              stay: { select: { peopleCount: true } },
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
      shifts: shifts.map(({ payments, ...shift }) => {
        // Un grupo puede tener varios pagos (por ejemplo, un adicional pagado
        // después). Se cuenta una sola vez para no duplicar a las personas.
        const groups = new Map<string, number>();
        for (const payment of payments) {
          if (payment.stayId && payment.stay) {
            groups.set(payment.stayId, payment.stay.peopleCount);
          }
        }

        return {
          ...shift,
          attendedPeople: Array.from(groups.values()).reduce((total, people) => total + people, 0),
          initialCash: Number(shift.initialCash),
          expectedCash: shift.expectedCash ? Number(shift.expectedCash) : null,
          actualCash: shift.actualCash ? Number(shift.actualCash) : null,
          difference: shift.difference ? Number(shift.difference) : null,
          totalQr: shift.totalQr ? Number(shift.totalQr) : null,
          totalSales: shift.totalSales ? Number(shift.totalSales) : null,
          cashCarryover: shift.cashCarryover ? Number(shift.cashCarryover) : 0,
        };
      }),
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
      ...getMovementTender(m),
    }));
  }

  async getMovementsHistory(
    limit = 50,
    offset = 0,
    filters: { date?: string; shiftType?: string } = {},
    isAdmin = true,
  ) {
    const todayBolivia = new Intl.DateTimeFormat('sv-SE', {
      timeZone: 'America/La_Paz',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());

    // Los cajeros solo tienen visibilidad de los movimientos del mismo día civil (Bolivia UTC-4) y sin filtrar por turnos externos
    const effectiveDate = isAdmin ? (filters.date || undefined) : todayBolivia;
    const effectiveShiftType = isAdmin ? filters.shiftType : undefined;

    const safeLimit = Number.isFinite(limit) ? Math.min(Math.max(Math.trunc(limit), 1), 100) : 50;
    const safeOffset = Number.isFinite(offset) ? Math.max(Math.trunc(offset), 0) : 0;
    const where: Prisma.CashMovementWhereInput = {};

    if (effectiveDate) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(effectiveDate)) {
        throw new BadRequestException('La fecha debe tener el formato AAAA-MM-DD');
      }
      const [year, month, day] = effectiveDate.split('-').map(Number);
      const validationDate = new Date(Date.UTC(year, month - 1, day));
      if (
        validationDate.getUTCFullYear() !== year ||
        validationDate.getUTCMonth() !== month - 1 ||
        validationDate.getUTCDate() !== day
      ) {
        throw new BadRequestException('La fecha indicada no es válida');
      }
      const start = new Date(`${effectiveDate}T00:00:00.000-04:00`);
      const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
      where.createdAt = { gte: start, lt: end };
    }

    if (effectiveShiftType) {
      if (!['MANANA', 'TARDE'].includes(effectiveShiftType)) {
        throw new BadRequestException('El turno debe ser MANANA o TARDE');
      }
      where.cashShift = { is: { shiftType: effectiveShiftType as 'MANANA' | 'TARDE' } };
    }

    const [movements, total] = await Promise.all([
      this.prisma.cashMovement.findMany({
        where,
        take: safeLimit,
        skip: safeOffset,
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
          cashShift: {
            select: {
              id: true,
              shiftType: true,
              status: true,
              openedAt: true,
              closedAt: true,
            },
          },
        },
      }),
      this.prisma.cashMovement.count({ where }),
    ]);

    return {
      total,
      limit: safeLimit,
      offset: safeOffset,
      movements: movements.map((m) => ({
        id: m.id,
        cashShiftId: m.cashShiftId,
        type: m.type,
        method: m.method,
        amount: Number(m.amount),
        ...getMovementTender(m),
        reason: m.reason,
        createdAt: m.createdAt,
        shiftType: m.cashShift?.shiftType,
        user: {
          id: m.user.id,
          username: m.user.username,
          name: `${m.user.firstName || ''} ${m.user.lastName || ''}`.trim() || m.user.username,
        },
      })),
    };
  }
}
