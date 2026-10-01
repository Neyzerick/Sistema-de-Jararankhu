import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { CreateStayDto } from './dto/create-stay.dto.js';
import { ChangeTableDto } from './dto/change-table.dto.js';
import { UpdateRateConfigDto } from './dto/update-rate-config.dto.js';
import { calculateStayPricing } from './utils/stay-pricing.js';

@Injectable()
export class StaysService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async getActiveStays() {
    const stays = await this.prisma.stay.findMany({
      where: { status: 'ACTIVA' },
      include: {
        table: true,
        user: {
          select: {
            id: true,
            username: true,
            email: true,
          },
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
      const requestedHours = s.requestedHours || 1;
      const pricing = calculateStayPricing(
        elapsedMinutes,
        s.peopleCount,
        requestedHours,
      );

      return {
        ...s,
        requestedHours,
        pricePerHour: Number(s.pricePerHour),
        timeCost: s.timeCost ? Number(s.timeCost) : null,
        elapsedMinutes,
        estimatedCost: pricing.totalCost,
        pricing,
      };
    });
  }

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
          table: true,
          user: {
            select: {
              id: true,
              username: true,
              email: true,
            },
          },
          payments: {
            select: {
              id: true,
              amount: true,
              method: true,
              status: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: limit,
        skip: offset,
      }),
      this.prisma.stay.count({
        where: whereClause,
      }),
    ]);

    return {
      total,
      limit,
      offset,
      items: stays.map((s) => ({
        ...s,
        requestedHours: s.requestedHours || 1,
        pricePerHour: Number(s.pricePerHour),
        timeCost: s.timeCost ? Number(s.timeCost) : null,
        paidAmount: Number(s.paidAmount || 0),
      })),
    };
  }

  async findOne(id: string) {
    const stay = await this.prisma.stay.findUnique({
      where: { id },
      include: {
        table: true,
        user: {
          select: {
            id: true,
            username: true,
            email: true,
          },
        },
      },
    });

    if (!stay) {
      throw new NotFoundException('Estadía no encontrada');
    }

    const elapsedMinutes = stay.totalMinutes ?? Math.max(
      0,
      Math.floor((new Date().getTime() - new Date(stay.startTime).getTime()) / 60000),
    );

    return {
      ...stay,
      pricePerHour: Number(stay.pricePerHour),
      timeCost: stay.timeCost ? Number(stay.timeCost) : null,
      elapsedMinutes,
    };
  }

  async openStay(createStayDto: CreateStayDto, currentUserId: string) {
    let table = null;
    if (createStayDto.tableId) {
      table = await this.prisma.table.findUnique({
        where: { id: createStayDto.tableId },
        include: { stays: { where: { status: 'ACTIVA' } } },
      });

      if (!table) {
        throw new NotFoundException('Mesa no encontrada');
      }

      if (!table.isAvailable || table.stays.length > 0) {
        throw new ConflictException(`La mesa "${table.name}" ya se encuentra ocupada`);
      }
    }

    const requestedHours = createStayDto.requestedHours || 1;
    const pricing = calculateStayPricing(0, createStayDto.peopleCount, requestedHours);

    const stay = await this.prisma.$transaction(async (tx) => {
      const createdStay = await tx.stay.create({
        data: {
          clientName: createStayDto.clientName,
          peopleCount: createStayDto.peopleCount,
          requestedHours,
          tableId: createStayDto.tableId || null,
          userId: currentUserId,
          startTime: new Date(),
          pricePerHour: pricing.baseRatePerPerson,
          notes: createStayDto.notes,
        },
        include: {
          table: true,
          user: {
            select: {
              id: true,
              username: true,
              email: true,
            },
          },
        },
      });

      if (createStayDto.tableId) {
        await tx.table.update({
          where: { id: createStayDto.tableId },
          data: { isAvailable: false },
        });
      }

      return createdStay;
    });

    await this.auditService.log({
      action: 'STAY_OPENED',
      entity: 'Stay',
      entityId: stay.id,
      userId: currentUserId,
      details: {
        tableNumber: table?.number,
        tableName: table?.name,
        clientName: stay.clientName,
        peopleCount: stay.peopleCount,
        requestedHours,
        baseRate: pricing.baseRatePerPerson,
      },
    });

    return {
      ...stay,
      requestedHours,
      pricePerHour: Number(stay.pricePerHour),
      timeCost: null,
      elapsedMinutes: 0,
      estimatedCost: pricing.totalCost,
      pricing,
    };
  }

  async changeTable(stayId: string, changeTableDto: ChangeTableDto, currentUserId: string) {
    const stay = await this.prisma.stay.findUnique({
      where: { id: stayId },
      include: { table: true },
    });

    if (!stay) {
      throw new NotFoundException('Estadía no encontrada');
    }

    if (stay.status !== 'ACTIVA') {
      throw new BadRequestException('Solo se puede cambiar de mesa en una estadía activa');
    }

    if (stay.tableId === changeTableDto.newTableId) {
      return stay;
    }

    const newTable = await this.prisma.table.findUnique({
      where: { id: changeTableDto.newTableId },
      include: { stays: { where: { status: 'ACTIVA' } } },
    });

    if (!newTable) {
      throw new NotFoundException('La nueva mesa seleccionada no existe');
    }

    if (!newTable.isAvailable || newTable.stays.length > 0) {
      throw new ConflictException(`La mesa "${newTable.name}" no está disponible`);
    }

    const oldTableId = stay.tableId;
    const oldTableName = stay.table?.name || 'Sin mesa';

    const updatedStay = await this.prisma.$transaction(async (tx) => {
      // Liberar mesa vieja si existía
      if (oldTableId) {
        await tx.table.update({
          where: { id: oldTableId },
          data: { isAvailable: true },
        });
      }

      // Ocupar nueva mesa
      await tx.table.update({
        where: { id: newTable.id },
        data: { isAvailable: false },
      });

      // Actualizar estadía
      return tx.stay.update({
        where: { id: stayId },
        data: { tableId: newTable.id },
        include: {
          table: true,
          user: {
            select: {
              id: true,
              username: true,
              email: true,
            },
          },
        },
      });
    });

    await this.auditService.log({
      action: 'STAY_TABLE_CHANGED',
      entity: 'Stay',
      entityId: stay.id,
      userId: currentUserId,
      details: {
        fromTable: oldTableName,
        toTable: newTable.name,
        clientName: stay.clientName,
      },
    });

    return {
      ...updatedStay,
      pricePerHour: Number(updatedStay.pricePerHour),
      timeCost: updatedStay.timeCost ? Number(updatedStay.timeCost) : null,
    };
  }

  async toggleComplimentaryDrink(stayId: string, currentUserId: string) {
    const stay = await this.prisma.stay.findUnique({ where: { id: stayId } });
    if (!stay) {
      throw new NotFoundException('Estadía no encontrada');
    }

    if (stay.status !== 'ACTIVA') {
      throw new BadRequestException('Solo se puede modificar en estadías activas');
    }

    const updated = await this.prisma.stay.update({
      where: { id: stayId },
      data: { complimentaryDrinkClaimed: !stay.complimentaryDrinkClaimed },
      include: { table: true },
    });

    await this.auditService.log({
      action: 'STAY_COMPLIMENTARY_DRINK_TOGGLED',
      entity: 'Stay',
      entityId: stayId,
      userId: currentUserId,
      details: {
        complimentaryDrinkClaimed: updated.complimentaryDrinkClaimed,
      },
    });

    return {
      ...updated,
      pricePerHour: Number(updated.pricePerHour),
      timeCost: updated.timeCost ? Number(updated.timeCost) : null,
    };
  }

  async closeStay(stayId: string, currentUserId: string) {
    const stay = await this.prisma.stay.findUnique({
      where: { id: stayId },
      include: { table: true },
    });

    if (!stay) {
      throw new NotFoundException('Estadía no encontrada');
    }

    if (stay.status !== 'ACTIVA') {
      throw new BadRequestException('Esta estadía ya fue cerrada o cancelada');
    }

    const endTime = new Date();
    const elapsedMinutes = Math.max(
      1,
      Math.ceil((endTime.getTime() - new Date(stay.startTime).getTime()) / 60000),
    );

    const requestedHours = stay.requestedHours || 1;
    const pricing = calculateStayPricing(
      elapsedMinutes,
      stay.peopleCount,
      requestedHours,
    );

    const closedStay = await this.prisma.$transaction(async (tx) => {
      // Liberar mesa si la tenía asignada
      if (stay.tableId) {
        await tx.table.update({
          where: { id: stay.tableId },
          data: { isAvailable: true },
        });
      }

      // Finalizar estadía con tiempo y costo
      return tx.stay.update({
        where: { id: stayId },
        data: {
          endTime,
          totalMinutes: elapsedMinutes,
          timeCost: pricing.totalCost,
          status: 'FINALIZADA',
        },
        include: {
          table: true,
          user: {
            select: {
              id: true,
              username: true,
              email: true,
            },
          },
        },
      });
    });

    await this.auditService.log({
      action: 'STAY_CLOSED',
      entity: 'Stay',
      entityId: stayId,
      userId: currentUserId,
      details: {
        clientName: stay.clientName,
        tableName: stay.table?.name,
        totalMinutes: elapsedMinutes,
        timeCost: pricing.totalCost,
        peopleCount: stay.peopleCount,
        requestedHours,
        pricing,
      },
    });

    return {
      ...closedStay,
      pricePerHour: Number(closedStay.pricePerHour),
      timeCost: Number(closedStay.timeCost),
      pricing,
    };
  }

  async extendTime(stayId: string, additionalHours: number, currentUserId: string) {
    const stay = await this.prisma.stay.findUnique({
      where: { id: stayId },
      include: { table: true },
    });

    if (!stay) {
      throw new NotFoundException('Estadía no encontrada');
    }

    if (stay.status !== 'ACTIVA') {
      throw new BadRequestException('Solo se puede extender el tiempo de estadías activas');
    }

    const currentHours = stay.requestedHours || 1;
    const newRequestedHours = Math.min(12, currentHours + Math.max(1, additionalHours));

    const updated = await this.prisma.stay.update({
      where: { id: stayId },
      data: { requestedHours: newRequestedHours },
      include: {
        table: true,
        user: { select: { id: true, username: true, email: true } },
      },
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
    const pricing = calculateStayPricing(
      elapsedMinutes,
      stay.peopleCount,
      newRequestedHours,
    );

    return {
      ...updated,
      pricePerHour: Number(updated.pricePerHour),
      timeCost: updated.timeCost ? Number(updated.timeCost) : null,
      elapsedMinutes,
      estimatedCost: pricing.totalCost,
      pricing,
    };
  }

  async cancelStay(stayId: string, reason = 'Cancelado por personal', currentUserId: string) {
    const stay = await this.prisma.stay.findUnique({
      where: { id: stayId },
      include: { table: true },
    });

    if (!stay) {
      throw new NotFoundException('Estadía no encontrada');
    }

    if (stay.status !== 'ACTIVA') {
      throw new BadRequestException('Solo se pueden cancelar estadías activas');
    }

    const cancelledStay = await this.prisma.$transaction(async (tx) => {
      if (stay.tableId) {
        await tx.table.update({
          where: { id: stay.tableId },
          data: { isAvailable: true },
        });
      }

      return tx.stay.update({
        where: { id: stayId },
        data: {
          status: 'CANCELADA',
          endTime: new Date(),
          notes: stay.notes ? `${stay.notes} | Cancelación: ${reason}` : `Cancelación: ${reason}`,
        },
        include: { table: true },
      });
    });

    await this.auditService.log({
      action: 'STAY_CANCELLED',
      entity: 'Stay',
      entityId: stayId,
      userId: currentUserId,
      details: {
        clientName: stay.clientName,
        tableName: stay.table?.name || 'Sin mesa',
        reason,
      },
    });

    return {
      ...cancelledStay,
      pricePerHour: Number(cancelledStay.pricePerHour),
      timeCost: null,
    };
  }

  async getRateConfig() {
    let config = await this.prisma.timeRateConfig.findFirst({
      where: { isActive: true },
    });

    if (!config) {
      config = await this.prisma.timeRateConfig.create({
        data: {
          pricePerHour: 15.00,
          minimumMinutes: 30,
          gracePeriodMinutes: 5,
          isActive: true,
        },
      });
    }

    return {
      id: config.id,
      pricePerHour: Number(config.pricePerHour),
      minimumMinutes: config.minimumMinutes,
      gracePeriodMinutes: config.gracePeriodMinutes,
      isActive: config.isActive,
      updatedAt: config.updatedAt,
    };
  }

  async updateRateConfig(dto: UpdateRateConfigDto, currentUserId: string) {
    const existing = await this.prisma.timeRateConfig.findFirst({
      where: { isActive: true },
    });

    let updated;
    if (existing) {
      updated = await this.prisma.timeRateConfig.update({
        where: { id: existing.id },
        data: {
          pricePerHour: dto.pricePerHour,
          minimumMinutes: dto.minimumMinutes,
          gracePeriodMinutes: dto.gracePeriodMinutes,
        },
      });
    } else {
      updated = await this.prisma.timeRateConfig.create({
        data: {
          pricePerHour: dto.pricePerHour,
          minimumMinutes: dto.minimumMinutes,
          gracePeriodMinutes: dto.gracePeriodMinutes,
          isActive: true,
        },
      });
    }

    await this.auditService.log({
      action: 'TIME_RATE_CONFIG_UPDATED',
      entity: 'TimeRateConfig',
      entityId: updated.id,
      userId: currentUserId,
      details: dto,
    });

    return {
      id: updated.id,
      pricePerHour: Number(updated.pricePerHour),
      minimumMinutes: updated.minimumMinutes,
      gracePeriodMinutes: updated.gracePeriodMinutes,
      isActive: updated.isActive,
      updatedAt: updated.updatedAt,
    };
  }

  /**
   * Fórmula de cálculo de costo por tiempo:
   * Si minutos <= margen de gracia (ej. 5 min), costo = 0 (por ejemplo si entraron y salieron de inmediato).
   * Si supera el margen de gracia, se cobra al menos el tiempo mínimo (ej. 30 min).
   * Costo = (minutos_a_cobrar / 60) * precio_por_hora * personas
   */
  private calculateCost(
    elapsedMinutes: number,
    pricePerHour: number,
    peopleCount: number,
    minimumMinutes: number,
    gracePeriodMinutes: number,
  ): number {
    if (elapsedMinutes <= gracePeriodMinutes) {
      return 0;
    }

    const billableMinutes = Math.max(elapsedMinutes, minimumMinutes);
    const rawCost = (billableMinutes / 60) * pricePerHour * peopleCount;
    return Math.round(rawCost * 100) / 100;
  }
}
