import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { CreateStayDto } from './dto/create-stay.dto.js';
import { calculateStayPricing, calculatePersonPricing } from './utils/stay-pricing.js';

const STAY_USER_SELECT = {
  select: { id: true, username: true, email: true },
} as const;

@Injectable()
export class StaysService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  // ─── GRUPOS ACTIVOS ───────────────────────────────────────────────────────

  async getActiveStays() {
    const stays = await this.prisma.stay.findMany({
      where: { status: 'ACTIVA' },
      include: {
        user: STAY_USER_SELECT,
        members: {
          orderBy: { createdAt: 'asc' },
        },
      },
      orderBy: { startTime: 'asc' },
    });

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

      return {
        ...s,
        requestedHours: s.requestedHours || 1,
        timeCost: s.timeCost ? Number(s.timeCost) : null,
        paidAmount: Number(s.paidAmount || 0),
        elapsedMinutes,
        activeMembersCount: members.length > 0 ? activeMembersCount : s.peopleCount,
        members,
      };
    });
  }

  // ─── HISTORIAL ────────────────────────────────────────────────────────────

  async getHistory(date?: string, limit = 100, offset = 0) {
    const whereClause: any = {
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
        take: limit,
        skip: offset,
      }),
      this.prisma.stay.count({ where: whereClause }),
    ]);

    return {
      total,
      limit,
      offset,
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

    // Preparar miembros
    const membersData = [];
    for (let i = 0; i < count; i++) {
      const name =
        createStayDto.memberNames && createStayDto.memberNames[i]
          ? createStayDto.memberNames[i]
          : `Persona ${i + 1}`;

      membersData.push({
        name,
        startTime: new Date(),
        status: 'ACTIVO' as const,
        paymentStatus: 'PENDIENTE' as const,
      });
    }

    const stay = await this.prisma.stay.create({
      data: {
        clientName: createStayDto.clientName,
        peopleCount: count,
        requestedHours,
        userId: currentUserId,
        startTime: new Date(),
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

    return {
      ...stay,
      requestedHours,
      timeCost: null,
      paidAmount: 0,
      elapsedMinutes: 0,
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

  async addMember(stayId: string, name: string | undefined, currentUserId: string) {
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

    const updated = await this.prisma.stayMember.update({
      where: { id: memberId },
      data: { name: name.trim() },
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
            status: 'FINALIZADO',
            paymentStatus: 'PENDIENTE',
          },
        });
      } else {
        if ((m.totalMinutes || 0) > maxMinutes) maxMinutes = m.totalMinutes || 1;
        return Promise.resolve(m);
      }
    });

    await Promise.all(updateMemberPromises);

    const stayMinutes = Math.max(
      maxMinutes,
      Math.ceil((endTime.getTime() - new Date(stay.startTime).getTime()) / 60000),
    );

    const closedStay = await this.prisma.stay.update({
      where: { id: stayId },
      data: {
        endTime,
        totalMinutes: stayMinutes,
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
      timeCost: closedStay.timeCost ? Number(closedStay.timeCost) : null,
      paidAmount: Number(closedStay.paidAmount || 0),
    };
  }

  // ─── EXTENDER TIEMPO ─────────────────────────────────────────────────────

  async extendTime(stayId: string, additionalHours: number, currentUserId: string) {
    const stay = await this.prisma.stay.findUnique({ where: { id: stayId } });

    if (!stay) throw new NotFoundException('Estadía no encontrada');
    if (stay.status !== 'ACTIVA') {
      throw new BadRequestException('Solo se puede extender el tiempo de estadías activas');
    }

    const currentHours = stay.requestedHours || 1;
    const newRequestedHours = Math.min(12, currentHours + Math.max(1, additionalHours));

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
        additionalHours,
      },
    });

    const elapsedMinutes = Math.max(
      0,
      Math.floor((Date.now() - new Date(stay.startTime).getTime()) / 60000),
    );
    const pricing = calculateStayPricing(elapsedMinutes, stay.peopleCount, newRequestedHours);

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

  async cancelStay(stayId: string, reason = 'Cancelado por personal', currentUserId: string) {
    const stay = await this.prisma.stay.findUnique({ where: { id: stayId } });

    if (!stay) throw new NotFoundException('Estadía no encontrada');
    if (stay.status !== 'ACTIVA') {
      throw new BadRequestException('Solo se pueden cancelar estadías activas');
    }

    const cancelledStay = await this.prisma.stay.update({
      where: { id: stayId },
      data: {
        status: 'CANCELADA',
        endTime: new Date(),
        notes: stay.notes ? `${stay.notes} | Cancelación: ${reason}` : `Cancelación: ${reason}`,
      },
      include: { user: STAY_USER_SELECT },
    });

    await this.auditService.log({
      action: 'STAY_CANCELLED',
      entity: 'Stay',
      entityId: stayId,
      userId: currentUserId,
      details: { clientName: stay.clientName, reason },
    });

    return {
      ...cancelledStay,
      timeCost: null,
      paidAmount: 0,
    };
  }
}
