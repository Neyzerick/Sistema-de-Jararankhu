import { dispatchOrder } from '../orders/dispatch-order.js';
import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { PricingService } from '../settings/pricing.service.js';
import { CreateStayDto } from './dto/create-stay.dto.js';
import { STAY_TV_FEE } from './stay-tv-fee.js';
import { EXTERNAL_SALE_MARKER, isExternalSale } from './external-sale.js';
import { formatStayStartTime } from './stay-start-time.js';
import { Prisma } from '@prisma/client';

const STAY_USER_SELECT = {
  select: { id: true, username: true, email: true },
} as const;

@Injectable()
export class StaysService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly pricingService: PricingService,
  ) {}

  // ─── GRUPOS ACTIVOS ───────────────────────────────────────────────────────

  async getActiveStays() {
    const [stays, activeScheme] = await Promise.all([
      this.prisma.stay.findMany({
        where: { status: 'ACTIVA' },
        include: {
          user: STAY_USER_SELECT,
          members: {
            orderBy: { createdAt: 'asc' },
          },
        },
        orderBy: { startTime: 'asc' },
      }),
      this.pricingService.getActivePricingScheme(),
    ]);

    const now = new Date();

    return stays.map((s) => {
      const elapsedMinutes = Math.max(
        0,
        Math.floor((now.getTime() - new Date(s.startTime).getTime()) / 60000),
      );

      const members = (s.members || []).map((m) => {
        let mElapsed = m.totalMinutes || 0;
        if (m.status === 'ACTIVO') {
          mElapsed = Math.max(0, Math.floor((now.getTime() - new Date(m.startTime).getTime()) / 60000));
        }

        return {
          ...m,
          timeCost: m.timeCost ? Number(m.timeCost) : null,
          paidAmount: Number(m.paidAmount || 0),
          elapsedMinutes: mElapsed,
        };
      });

      const activeMembersCount = members.filter((m) => m.status === 'ACTIVO').length;
      const requestedHours = s.requestedHours || 1;
      const pricing = this.pricingService.calculateStayPricing(
        Math.max(elapsedMinutes, requestedHours * 60),
        s.peopleCount,
        activeScheme,
        requestedHours,
      );

      return {
        ...s,
        requestedHours,
        timeCost: s.timeCost ? Number(s.timeCost) : null,
        paidAmount: Number(s.paidAmount || 0),
        elapsedMinutes,
        estimatedCost: pricing.totalCost,
        pricing,
        activeMembersCount: members.length > 0 ? activeMembersCount : s.peopleCount,
        members,
      };
    });
  }

  // ─── HISTORIAL ────────────────────────────────────────────────────────────

  async getHistory(date?: string, limit = 100, offset = 0) {
    const safeLimit = Number.isFinite(limit) ? Math.min(Math.max(Math.trunc(limit), 1), 100) : 100;
    const safeOffset = Number.isFinite(offset) ? Math.max(Math.trunc(offset), 0) : 0;

    const whereClause: Prisma.StayWhereInput = {
      status: { in: ['FINALIZADA', 'CANCELADA'] },
    };

    if (date) {
      if (date === 'today') {
        const today = new Date();
        const startOfDay = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 0, 0, 0, 0);
        const endOfDay = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 23, 59, 59, 999);
        whereClause.createdAt = { gte: startOfDay, lte: endOfDay };
      } else {
        const parts = date.split('-');
        if (parts.length === 3) {
          const year = parseInt(parts[0], 10);
          const month = parseInt(parts[1], 10) - 1;
          const day = parseInt(parts[2], 10);
          const startOfDay = new Date(year, month, day, 0, 0, 0, 0);
          const endOfDay = new Date(year, month, day, 23, 59, 59, 999);
          whereClause.createdAt = { gte: startOfDay, lte: endOfDay };
        }
      }
    }

    const [stays, total] = await Promise.all([
      this.prisma.stay.findMany({
        where: whereClause,
        include: {
          user: STAY_USER_SELECT,
          members: { orderBy: { createdAt: 'asc' } },
          payments: {
            select: { id: true, amount: true, method: true, status: true, stayMemberId: true },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: safeLimit,
        skip: safeOffset,
      }),
      this.prisma.stay.count({ where: whereClause }),
    ]);

    return {
      total,
      limit: safeLimit,
      offset: safeOffset,
      items: stays.map((s) => ({
        ...s,
        requestedHours: s.requestedHours || 1,
        timeCost: s.timeCost ? Number(s.timeCost) : null,
        paidAmount: Number(s.paidAmount || 0),
        members: s.members.map((m) => ({
          ...m,
          timeCost: m.timeCost ? Number(m.timeCost) : null,
          paidAmount: Number(m.paidAmount || 0),
        })),
      })),
    };
  }

  // ─── DETALLE DE UNA ESTADÍA ───────────────────────────────────────────────

  async findOne(id: string) {
    const stay = await this.prisma.stay.findUnique({
      where: { id },
      include: {
        user: STAY_USER_SELECT,
        members: { orderBy: { createdAt: 'asc' } },
      },
    });

    if (!stay) {
      throw new NotFoundException('Estadía no encontrada');
    }

    const now = new Date();
    const elapsedMinutes =
      stay.status === 'PENDIENTE'
        ? 0
        : stay.totalMinutes ??
          Math.max(0, Math.floor((now.getTime() - new Date(stay.startTime).getTime()) / 60000));

    const members = (stay.members || []).map((m) => {
      let mElapsed = m.totalMinutes || 0;

      if (stay.status === 'PENDIENTE') {
        mElapsed = 0;
      } else if (m.status === 'ACTIVO') {
        mElapsed = Math.max(0, Math.floor((now.getTime() - new Date(m.startTime).getTime()) / 60000));
      }

      return {
        ...m,
        timeCost: m.timeCost ? Number(m.timeCost) : null,
        paidAmount: Number(m.paidAmount || 0),
        elapsedMinutes: mElapsed,
      };
    });

    return {
      ...stay,
      timeCost: stay.timeCost ? Number(stay.timeCost) : null,
      paidAmount: Number(stay.paidAmount || 0),
      elapsedMinutes,
      members,
    };
  }

  // ─── REGISTRAR GRUPO (AÚN SIN INICIAR EL TIEMPO) ──────────────────────────

  async registerStay(createStayDto: CreateStayDto, currentUserId: string) {
    const externalSale = isExternalSale(createStayDto);
    // Para respetar la restricción CHECK de PostgreSQL (requested_hours > 0) sin migraciones,
    // se guarda 1 hora técnica para ventas externas, las cuales quedan identificadas por [VENTA_EXTERNA]
    // y con costo de tiempo 0.
    const requestedHours = externalSale ? 1 : Math.max(1, createStayDto.requestedHours || 1);
    const count = externalSale ? 1 : Math.max(1, createStayDto.peopleCount);
    const registeredAt = new Date();
    const clientName = externalSale ? createStayDto.clientName?.trim() || '' : 'Por iniciar';
    const notes = externalSale && !createStayDto.notes?.includes('VENTA_EXTERNA')
      ? [EXTERNAL_SALE_MARKER, createStayDto.notes?.trim()].filter(Boolean).join(' ')
      : createStayDto.notes;

    // Cada persona tiene su propio registro para que Caja pueda calcular su
    // tiempo y cobrarle por separado. Si falta el nombre, se usa su posición.
    const membersData = [];
    for (let i = 0; i < count; i++) {
      const name =
        createStayDto.memberNames && createStayDto.memberNames[i]
          ? createStayDto.memberNames[i]
          : externalSale
            ? 'Venta Externa'
            : `Persona ${i + 1}`;

      membersData.push({
        name,
        // Se actualizará al momento de iniciar la estadía; por ahora conserva
        // la hora de registro solo como valor técnico requerido por la tabla.
        startTime: registeredAt,
        status: 'ACTIVO' as const,
        paymentStatus: 'PENDIENTE' as const,
        timeCost: externalSale ? 0 : null,
      });
    }

    const stay = await this.prisma.stay.create({
      data: {
        clientName,
        peopleCount: count,
        requestedHours,
        userId: currentUserId,
        startTime: registeredAt,
        status: 'PENDIENTE',
        timeCost: externalSale ? 0 : null,
        notes,
        members: {
          create: membersData,
        },
      },
      include: {
        user: STAY_USER_SELECT,
        members: true,
      },
    });

    await this.auditService.log({
      action: 'STAY_REGISTERED',
      entity: 'Stay',
      entityId: stay.id,
      userId: currentUserId,
      details: {
        clientName: stay.clientName,
        peopleCount: stay.peopleCount,
        membersCount: membersData.length,
        status: 'PENDIENTE',
        isExternalSale: externalSale,
      },
    });

    const members = stay.members.map((m) => ({
      ...m,
      timeCost: externalSale ? 0 : null,
      paidAmount: 0,
      elapsedMinutes: 0,
    }));

    // La pantalla recibe una estimación basada en las horas solicitadas.
    // En este punto el grupo sigue pendiente y lleva cero minutos de permanencia.
    const activeScheme = await this.pricingService.getActivePricingScheme();
    const pricing = externalSale
      ? { totalCost: 0, minutesCharged: 0, effectiveMinutes: 0, rateApplied: 0, breakdown: [] }
      : this.pricingService.calculateStayPricing(requestedHours * 60, count, activeScheme, requestedHours);

    return {
      ...stay,
      requestedHours,
      timeCost: externalSale ? 0 : null,
      paidAmount: 0,
      elapsedMinutes: 0,
      estimatedCost: pricing.totalCost,
      pricing,
      members,
    };
  }

  async addTvFee(stayId: string, currentUserId: string) {
    return this.prisma.$transaction(async (tx) => {
      // El cobro de Caja toma el mismo bloqueo antes de validar la cuenta.
      await tx.$queryRaw`SELECT id FROM estadias WHERE id = ${stayId} FOR NO KEY UPDATE`;
      const stay = await tx.stay.findUnique({ where: { id: stayId } });
      if (!stay) throw new NotFoundException('Estadía no encontrada');
      if (isExternalSale(stay) || stay.status !== 'ACTIVA' || stay.paymentStatus === 'PAGADO') {
        throw new BadRequestException('El uso de TV solo se puede añadir a una estadía activa de sala pendiente de cobro');
      }

      if (stay.tvFee === null && !stay.tvFeePaid) {
        await tx.stay.update({ where: { id: stayId }, data: { tvFee: STAY_TV_FEE } });
        await this.auditService.log({
          action: 'STAY_TV_FEE_ADDED',
          entity: 'Stay',
          entityId: stayId,
          userId: currentUserId,
          details: { tvFee: STAY_TV_FEE },
        }, tx);
      }

      return {
        pendingTvFee: stay.tvFeePaid ? 0 : Number(stay.tvFee ?? STAY_TV_FEE),
        tvFeePaid: stay.tvFeePaid,
      };
    });
  }

  async startStay(stayId: string, currentUserId: string) {
    const result = await this.prisma.$transaction(async (tx) => {
      const current = await tx.stay.findUnique({ where: { id: stayId } });
      if (!current) throw new NotFoundException('Grupo no encontrado');
      if (current.status !== 'PENDIENTE') {
        throw new BadRequestException('La estadía ya fue iniciada o no puede iniciarse');
      }

      const externalSale = isExternalSale(current);

      // El cambio condicional de estado permite que solo un empleado inicie el grupo.
      // Esa operación fija la hora y los umbrales de Yapa que regirán su estadía.
      const startedAt = new Date();
      const transition = await tx.stay.updateMany({
        where: { id: stayId, status: 'PENDIENTE' },
        data: {
          status: 'ACTIVA',
          startTime: startedAt,
          yapaThresholds: externalSale ? [] : await this.pricingService.getYapaThresholds(tx),
          clientName: externalSale && current.clientName ? current.clientName : formatStayStartTime(startedAt),
          ...(externalSale ? { timeCost: 0 } : {}),
        },
      });
      if (transition.count === 0) {
        throw new BadRequestException('La estadía ya fue iniciada o no puede iniciarse');
      }

      // Los integrantes presentes empiezan a contar desde el mismo instante
      // que el grupo. Así la espera entre registrar e iniciar queda fuera del cobro.
      await tx.stayMember.updateMany({
        where: { stayId, status: 'ACTIVO' },
        data: { startTime: startedAt, ...(externalSale ? { timeCost: 0 } : {}) },
      });
      const stay = await tx.stay.findUniqueOrThrow({
        where: { id: stayId },
        include: { user: STAY_USER_SELECT, members: true },
      });

      // Recuperamos el borrador más antiguo que contenga productos. Una mesa
      // puede iniciar vacía. Una venta externa necesita al menos un producto
      // y, si falta, la transacción revierte también el cambio a ACTIVA.
      const draft = await tx.order.findFirst({
        where: { stayId, status: 'PENDIENTE', sentAt: null, items: { some: {} } },
        include: { items: true },
        orderBy: { createdAt: 'asc' },
      });
      if (!draft || draft.items.length === 0) {
        if (externalSale) throw new BadRequestException('Agrega al menos un producto antes de enviar el pedido');
        return { stay, sentOrder: null };
      }

      const sentBatchCount = await tx.order.count({
        where: { stayId, sentAt: { not: null } },
      });
      const batchNumber = sentBatchCount + 1;
      await dispatchOrder(tx, draft, startedAt, batchNumber);
      await tx.order.create({
        data: { stayId, userId: currentUserId, status: 'PENDIENTE', batchNumber: batchNumber + 1 },
      });
      return { stay, sentOrder: { id: draft.id, itemCount: draft.items.length, batchNumber } };
    });

    await this.auditService.log({
      action: 'STAY_STARTED',
      entity: 'Stay',
      entityId: result.stay.id,
      userId: currentUserId,
      details: { clientName: result.stay.clientName, peopleCount: result.stay.peopleCount, startedAt: result.stay.startTime },
    });
    if (result.sentOrder) {
      await this.auditService.log({
        action: 'ORDER_SENT_TO_KITCHEN',
        entity: 'Order',
        entityId: result.sentOrder.id,
        userId: currentUserId,
        details: { stayId, itemCount: result.sentOrder.itemCount, batchNumber: result.sentOrder.batchNumber, startedWithStay: true },
      });
    }

    return result;
  }

  async cancelPendingStay(stayId: string, currentUserId: string) {
    const cancelled = await this.prisma.$transaction(async (tx) => {
      const stay = await tx.stay.findUnique({ where: { id: stayId } });
      if (!stay) throw new NotFoundException('Registro provisional no encontrado');
      const transition = await tx.stay.updateMany({
        where: { id: stayId, status: 'PENDIENTE' },
        data: { status: 'CANCELADA' },
      });
      if (transition.count === 0) {
        throw new BadRequestException('Solo se puede cancelar un registro provisional');
      }

      // StayMember usa onDelete: Restrict, por eso se elimina antes de la
      // estadía. Órdenes e ítems se eliminan por cascada con la estadía.
      await tx.stayMember.deleteMany({ where: { stayId } });
      await tx.stay.delete({ where: { id: stayId } });
      return stay;
    });

    await this.auditService.log({
      action: 'STAY_REGISTRATION_CANCELLED',
      entity: 'StayRegistration',
      entityId: stayId,
      userId: currentUserId,
      details: { clientName: cancelled.clientName, peopleCount: cancelled.peopleCount },
    });
    return { id: stayId, cancelled: true };
  }

  async deleteStay(stayId: string, currentUserId: string) {
    const deleted = await this.prisma.$transaction(async (tx) => {
      const stay = await tx.stay.findUnique({
        where: { id: stayId },
        include: {
          payments: { select: { id: true, status: true } },
          members: { select: { id: true, paymentStatus: true } },
        },
      });

      if (!stay) {
        throw new NotFoundException('Estadía no encontrada');
      }

      if (stay.payments.some((p) => p.status === 'COMPLETADO') || Number(stay.paidAmount) > 0) {
        throw new BadRequestException('No se puede eliminar una estadía que ya cuenta con cobros o pagos registrados');
      }

      if (stay.members.some((m) => m.paymentStatus === 'PAGADO')) {
        throw new BadRequestException('No se puede eliminar una estadía con integrantes ya liquidados');
      }

      // Las Yapas de los pedidos referencian a los integrantes de la estadía.
      await tx.order.deleteMany({ where: { stayId } });
      await tx.stayMember.deleteMany({ where: { stayId } });
      await tx.stay.delete({ where: { id: stayId } });

      return stay;
    });

    await this.auditService.log({
      action: 'STAY_DELETED',
      entity: 'Stay',
      entityId: stayId,
      userId: currentUserId,
      details: {
        clientName: deleted.clientName,
        peopleCount: deleted.peopleCount,
        startTime: deleted.startTime,
      },
    });

    return { id: stayId, deleted: true, message: 'Estadía eliminada correctamente' };
  }



  // ─── RENOMBRAR MIEMBRO ────────────────────────────────────────────────────

  async renameMember(stayId: string, memberId: string, name: string, currentUserId: string) {
    const member = await this.prisma.stayMember.findFirst({
      where: { id: memberId, stayId },
    });

    if (!member) throw new NotFoundException('Miembro no encontrado');

    const trimmedName = name.trim();
    if (!trimmedName) {
      throw new BadRequestException('El nombre del integrante no puede estar vacío');
    }

    const updated = await this.prisma.stayMember.update({
      where: { id: memberId },
      data: { name: trimmedName },
    });

    await this.auditService.log({
      action: 'STAY_MEMBER_RENAMED',
      entity: 'StayMember',
      entityId: memberId,
      userId: currentUserId,
      details: { stayId, previousName: member.name, newName: trimmedName },
    });

    return updated;
  }



}
