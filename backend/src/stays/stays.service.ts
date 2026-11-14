import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { PricingService } from '../settings/pricing.service.js';
import { CreateStayDto } from './dto/create-stay.dto.js';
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
      stay.totalMinutes ??
      Math.max(0, Math.floor((now.getTime() - new Date(stay.startTime).getTime()) / 60000));

    const members = (stay.members || []).map((m) => {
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

    return {
      ...stay,
      timeCost: stay.timeCost ? Number(stay.timeCost) : null,
      paidAmount: Number(stay.paidAmount || 0),
      elapsedMinutes,
      members,
    };
  }

  // ─── ABRIR ESTADÍA (CREAR GRUPO CON MIEMBROS) ─────────────────────────────

  async openStay(createStayDto: CreateStayDto, currentUserId: string) {
    const requestedHours = createStayDto.requestedHours || 1;
    const count = Math.max(1, createStayDto.peopleCount);

    let startDateTime = new Date();
    if (createStayDto.startTime) {
      if (/^\d{2}:\d{2}$/.test(createStayDto.startTime)) {
        const [h, m] = createStayDto.startTime.split(':').map(Number);
        const now = new Date();
        // Si la hora y minuto coinciden con el momento actual, usar la fecha y hora exacta actual (con sus segundos independientes)
        if (h === now.getHours() && m === now.getMinutes()) {
          startDateTime = now;
        } else {
          startDateTime = new Date();
          startDateTime.setHours(h, m, 0, 0);
        }
      } else {
        const parsed = new Date(createStayDto.startTime);
        if (!isNaN(parsed.getTime())) startDateTime = parsed;
      }
    }

    const hours = startDateTime.getHours().toString().padStart(2, '0');
    const minutes = startDateTime.getMinutes().toString().padStart(2, '0');
    const time24h = `${hours}:${minutes}`;

    const clientName = createStayDto.clientName?.trim() || time24h;

    // Preparar miembros
    const membersData = [];
    for (let i = 0; i < count; i++) {
      const name =
        createStayDto.memberNames && createStayDto.memberNames[i]
          ? createStayDto.memberNames[i]
          : `Persona ${i + 1}`;

      membersData.push({
        name,
        startTime: startDateTime,
        status: 'ACTIVO' as const,
        paymentStatus: 'PENDIENTE' as const,
      });
    }

    const stay = await this.prisma.stay.create({
      data: {
        clientName,
        peopleCount: count,
        requestedHours,
        userId: currentUserId,
        startTime: startDateTime,
        notes: createStayDto.notes,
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
      action: 'STAY_OPENED',
      entity: 'Stay',
      entityId: stay.id,
      userId: currentUserId,
      details: {
        clientName: stay.clientName,
        peopleCount: stay.peopleCount,
        membersCount: membersData.length,
      },
    });

    const members = stay.members.map((m) => ({
      ...m,
      timeCost: null,
      paidAmount: 0,
      elapsedMinutes: 0,
    }));

    const activeScheme = await this.pricingService.getActivePricingScheme();
    const pricing = this.pricingService.calculateStayPricing(requestedHours * 60, count, activeScheme, requestedHours);

    return {
      ...stay,
      requestedHours,
      timeCost: null,
      paidAmount: 0,
      elapsedMinutes: 0,
      estimatedCost: pricing.totalCost,
      pricing,
      members,
    };
  }

  // ─── FINALIZAR TIEMPO DE UN MIEMBRO INDIVIDUAL ───────────────────────────

  async checkoutMember(stayId: string, memberId: string, currentUserId: string) {
    const member = await this.prisma.stayMember.findFirst({
      where: { id: memberId, stayId },
      include: { stay: true },
    });

    if (!member) throw new NotFoundException('Miembro no encontrado en esta estadía');
    if (member.status !== 'ACTIVO') {
      throw new BadRequestException('Este miembro ya tiene registrada su salida');
    }

    const endTime = new Date();
    const totalMinutes = Math.max(
      1,
      Math.ceil((endTime.getTime() - new Date(member.startTime).getTime()) / 60000),
    );

    // Nota: El monto a cobrar no se calcula aquí, lo asigna manualmente el cajero en Caja
    const updatedMember = await this.prisma.stayMember.update({
      where: { id: memberId },
      data: {
        endTime,
        totalMinutes,
        status: 'FINALIZADO',
        paymentStatus: 'PENDIENTE',
      },
    });

    // Si ya no quedan miembros activos en la estadía, finalizarla automáticamente
    const activeRemaining = await this.prisma.stayMember.count({
      where: {
        stayId,
        status: 'ACTIVO',
      },
    });

    if (activeRemaining === 0) {
      const stayElapsed = Math.max(
        1,
        Math.ceil((endTime.getTime() - new Date(member.stay.startTime).getTime()) / 60000),
      );
      await this.prisma.stay.update({
        where: { id: stayId },
        data: {
          endTime,
          totalMinutes: stayElapsed,
          status: 'FINALIZADA',
        },
      });
    }

    await this.auditService.log({
      action: 'STAY_MEMBER_CHECKOUT',
      entity: 'StayMember',
      entityId: memberId,
      userId: currentUserId,
      details: {
        stayId,
        memberName: member.name,
        totalMinutes,
      },
    });

    return {
      ...updatedMember,
      totalMinutes,
      timeCost: updatedMember.timeCost ? Number(updatedMember.timeCost) : null,
      paidAmount: Number(updatedMember.paidAmount || 0),
    };
  }

  // ─── AGREGAR MIEMBRO (DESHABILITADO POR REGLA DE NEGOCIO) ─────────────────

  async addMember(_stayId: string, _name: string | undefined, _currentUserId: string) {
    throw new BadRequestException(
      'No está permitido agregar personas a un grupo en curso. Registre un nuevo grupo para personas adicionales.',
    );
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

  // ─── CERRAR ESTADÍA COMPLETA (FINALIZAR GRUPO) ────────────────────────────

  async closeStay(stayId: string, currentUserId: string) {
    const stay = await this.prisma.stay.findUnique({
      where: { id: stayId },
      include: { members: true },
    });

    if (!stay) throw new NotFoundException('Estadía no encontrada');
    if (stay.status !== 'ACTIVA') {
      throw new BadRequestException('Esta estadía ya fue cerrada o cancelada');
    }

    const endTime = new Date();
    const activeScheme = await this.pricingService.getActivePricingScheme();
    let maxMinutes = 1;

    // Finalizar todos los miembros que sigan activos
    const updateMemberPromises = (stay.members || []).map((m) => {
      if (m.status === 'ACTIVO') {
        const mMinutes = Math.max(
          1,
          Math.ceil((endTime.getTime() - new Date(m.startTime).getTime()) / 60000),
        );
        if (mMinutes > maxMinutes) maxMinutes = mMinutes;

        return this.prisma.stayMember.update({
          where: { id: m.id },
          data: {
            endTime,
            totalMinutes: mMinutes,
            timeCost: this.pricingService.getPriceForMinutes(mMinutes, activeScheme),
            status: 'FINALIZADO',
            paymentStatus: 'PENDIENTE',
          },
        });
      } else {
        const mMinutes = Math.max(1, m.totalMinutes || 1);
        if (mMinutes > maxMinutes) maxMinutes = mMinutes;
        return this.prisma.stayMember.update({
          where: { id: m.id },
          data: {
            totalMinutes: mMinutes,
            timeCost: m.timeCost ?? this.pricingService.getPriceForMinutes(mMinutes, activeScheme),
          },
        });
      }
    });

    await Promise.all(updateMemberPromises);

    const stayMinutes = Math.max(
      maxMinutes,
      Math.ceil((endTime.getTime() - new Date(stay.startTime).getTime()) / 60000),
    );

    const pricing = this.pricingService.calculateStayPricing(stayMinutes, stay.peopleCount, activeScheme, stay.requestedHours || 1);

    const closedStay = await this.prisma.stay.update({
      where: { id: stayId },
      data: {
        endTime,
        totalMinutes: stayMinutes,
        timeCost: pricing.totalCost,
        status: 'FINALIZADA',
      },
      include: {
        user: STAY_USER_SELECT,
        members: true,
      },
    });

    await this.auditService.log({
      action: 'STAY_CLOSED',
      entity: 'Stay',
      entityId: stayId,
      userId: currentUserId,
      details: {
        clientName: stay.clientName,
        totalMinutes: stayMinutes,
        peopleCount: stay.peopleCount,
      },
    });

    return {
      ...closedStay,
      timeCost: closedStay.timeCost ? Number(closedStay.timeCost) : pricing.totalCost,
      paidAmount: Number(closedStay.paidAmount || 0),
      estimatedCost: pricing.totalCost,
      pricing,
      members: closedStay.members.map((m) => ({
        ...m,
        timeCost: m.timeCost ? Number(m.timeCost) : pricing.costPerPerson,
        paidAmount: Number(m.paidAmount || 0),
      })),
    };
  }

  // ─── EXTENDER TIEMPO ─────────────────────────────────────────────────────

  async extendTime(stayId: string, additionalHours: number, currentUserId: string) {
    const stay = await this.prisma.stay.findUnique({ where: { id: stayId } });

    if (!stay) throw new NotFoundException('Estadía no encontrada');
    if (stay.status !== 'ACTIVA') {
      throw new BadRequestException('Solo se puede extender el tiempo de estadías activas');
    }

    const safeAdditionalHours = Number.isFinite(additionalHours)
      ? Math.min(Math.max(Math.trunc(additionalHours), 1), 12)
      : 1;

    const currentHours = stay.requestedHours || 1;
    if (currentHours >= 12) {
      throw new BadRequestException('La estadía ya alcanzó el máximo de 12 horas permitidas');
    }

    const newRequestedHours = Math.min(12, currentHours + safeAdditionalHours);

    const updated = await this.prisma.stay.update({
      where: { id: stayId },
      data: { requestedHours: newRequestedHours },
      include: { user: STAY_USER_SELECT },
    });

    await this.auditService.log({
      action: 'STAY_TIME_EXTENDED',
      entity: 'Stay',
      entityId: stayId,
      userId: currentUserId,
      details: {
        clientName: stay.clientName,
        previousHours: currentHours,
        newRequestedHours,
        additionalHours: safeAdditionalHours,
      },
    });

    const elapsedMinutes = Math.max(
      0,
      Math.floor((Date.now() - new Date(stay.startTime).getTime()) / 60000),
    );
    const activeScheme = await this.pricingService.getActivePricingScheme();
    // La estimación considera el tiempo solicitado: si el grupo reservó 2 h,
    // el costo estimado se calcula sobre 120 min aunque acabe de ingresar.
    const pricingMinutes = Math.max(elapsedMinutes, newRequestedHours * 60);
    const pricing = this.pricingService.calculateStayPricing(pricingMinutes, stay.peopleCount, activeScheme, newRequestedHours);

    return {
      ...updated,
      timeCost: updated.timeCost ? Number(updated.timeCost) : null,
      paidAmount: Number(updated.paidAmount || 0),
      elapsedMinutes,
      estimatedCost: pricing.totalCost,
      pricing,
    };
  }

  // ─── CANCELAR ESTADÍA ─────────────────────────────────────────────────────

  async cancelStay(stayId: string, reason: string | undefined, currentUserId: string) {
    const stay = await this.prisma.stay.findUnique({ where: { id: stayId } });

    if (!stay) throw new NotFoundException('Estadía no encontrada');
    if (stay.status !== 'ACTIVA') {
      throw new BadRequestException('Solo se pueden cancelar estadías activas');
    }

    const cancellationReason = reason?.trim() || 'Cancelado por personal';

    const cancelledStay = await this.prisma.stay.update({
      where: { id: stayId },
      data: {
        status: 'CANCELADA',
        endTime: new Date(),
        notes: stay.notes
          ? `${stay.notes} | Cancelación: ${cancellationReason}`
          : `Cancelación: ${cancellationReason}`,
      },
      include: { user: STAY_USER_SELECT },
    });

    await this.auditService.log({
      action: 'STAY_CANCELLED',
      entity: 'Stay',
      entityId: stayId,
      userId: currentUserId,
      details: { clientName: stay.clientName, reason: cancellationReason },
    });

    return {
      ...cancelledStay,
      timeCost: null,
      paidAmount: 0,
    };
  }
}
