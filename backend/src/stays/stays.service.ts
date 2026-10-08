import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { CreateStayDto } from './dto/create-stay.dto.js';
import { calculateStayPricing } from './utils/stay-pricing.js';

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
      },
      orderBy: { startTime: 'asc' },
    });

    const now = new Date();

    return stays.map((s) => {
      const elapsedMinutes = Math.max(
        0,
        Math.floor((now.getTime() - new Date(s.startTime).getTime()) / 60000),
      );
      const requestedHours = s.requestedHours || 1;
      const pricing = calculateStayPricing(elapsedMinutes, s.peopleCount, requestedHours);

      return {
        ...s,
        requestedHours,
        timeCost: s.timeCost ? Number(s.timeCost) : null,
        paidAmount: Number(s.paidAmount || 0),
        elapsedMinutes,
        estimatedCost: pricing.totalCost,
        pricing,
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
          payments: {
            select: { id: true, amount: true, method: true, status: true },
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
      })),
    };
  }

  // ─── DETALLE DE UNA ESTADÍA ───────────────────────────────────────────────

  async findOne(id: string) {
    const stay = await this.prisma.stay.findUnique({
      where: { id },
      include: { user: STAY_USER_SELECT },
    });

    if (!stay) {
      throw new NotFoundException('Estadía no encontrada');
    }

    const elapsedMinutes =
      stay.totalMinutes ??
      Math.max(0, Math.floor((new Date().getTime() - new Date(stay.startTime).getTime()) / 60000));

    return {
      ...stay,
      timeCost: stay.timeCost ? Number(stay.timeCost) : null,
      paidAmount: Number(stay.paidAmount || 0),
      elapsedMinutes,
    };
  }

  // ─── ABRIR ESTADÍA ────────────────────────────────────────────────────────

  async openStay(createStayDto: CreateStayDto, currentUserId: string) {
    const requestedHours = createStayDto.requestedHours || 1;
    const pricing = calculateStayPricing(0, createStayDto.peopleCount, requestedHours);

    const stay = await this.prisma.stay.create({
      data: {
        clientName: createStayDto.clientName,
        peopleCount: createStayDto.peopleCount,
        requestedHours,
        userId: currentUserId,
        startTime: new Date(),
        notes: createStayDto.notes,
      },
      include: { user: STAY_USER_SELECT },
    });

    await this.auditService.log({
      action: 'STAY_OPENED',
      entity: 'Stay',
      entityId: stay.id,
      userId: currentUserId,
      details: {
        clientName: stay.clientName,
        peopleCount: stay.peopleCount,
        requestedHours,
        baseRate: pricing.baseRatePerPerson,
      },
    });

    return {
      ...stay,
      requestedHours,
      timeCost: null,
      paidAmount: 0,
      elapsedMinutes: 0,
      estimatedCost: pricing.totalCost,
      pricing,
    };
  }

  // ─── CERRAR ESTADÍA ───────────────────────────────────────────────────────

  async closeStay(stayId: string, currentUserId: string) {
    const stay = await this.prisma.stay.findUnique({ where: { id: stayId } });

    if (!stay) throw new NotFoundException('Estadía no encontrada');
    if (stay.status !== 'ACTIVA') {
      throw new BadRequestException('Esta estadía ya fue cerrada o cancelada');
    }

    const endTime = new Date();
    const elapsedMinutes = Math.max(
      1,
      Math.ceil((endTime.getTime() - new Date(stay.startTime).getTime()) / 60000),
    );

    const requestedHours = stay.requestedHours || 1;
    const pricing = calculateStayPricing(elapsedMinutes, stay.peopleCount, requestedHours);

    const closedStay = await this.prisma.stay.update({
      where: { id: stayId },
      data: {
        endTime,
        totalMinutes: elapsedMinutes,
        timeCost: pricing.totalCost,
        status: 'FINALIZADA',
      },
      include: { user: STAY_USER_SELECT },
    });

    await this.auditService.log({
      action: 'STAY_CLOSED',
      entity: 'Stay',
      entityId: stayId,
      userId: currentUserId,
      details: {
        clientName: stay.clientName,
        totalMinutes: elapsedMinutes,
        timeCost: pricing.totalCost,
        peopleCount: stay.peopleCount,
        requestedHours,
        pricing,
      },
    });

    return {
      ...closedStay,
      timeCost: Number(closedStay.timeCost),
      paidAmount: Number(closedStay.paidAmount || 0),
      pricing,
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
