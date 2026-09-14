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
            firstName: true,
            lastName: true,
          },
        },
      },
      orderBy: { startTime: 'asc' },
    });

    const now = new Date();
    const rateConfig = await this.getRateConfig();

    return stays.map((s) => {
      const elapsedMinutes = Math.max(
        0,
        Math.floor((now.getTime() - new Date(s.startTime).getTime()) / 60000),
      );
      const estimatedCost = this.calculateCost(
        elapsedMinutes,
        Number(s.pricePerHour),
        s.peopleCount,
        rateConfig.minimumMinutes,
        rateConfig.gracePeriodMinutes,
      );

      return {
        ...s,
        pricePerHour: Number(s.pricePerHour),
        timeCost: s.timeCost ? Number(s.timeCost) : null,
        elapsedMinutes,
        estimatedCost,
      };
    });
  }

  async getHistory(limit = 50, offset = 0) {
    const [stays, total] = await Promise.all([
      this.prisma.stay.findMany({
        where: {
          status: { in: ['FINALIZADA', 'CANCELADA'] },
        },
        include: {
          table: true,
          user: {
            select: {
              id: true,
              username: true,
              firstName: true,
              lastName: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: limit,
        skip: offset,
      }),
      this.prisma.stay.count({
        where: { status: { in: ['FINALIZADA', 'CANCELADA'] } },
      }),
    ]);

    return {
      total,
      limit,
      offset,
      items: stays.map((s) => ({
        ...s,
        pricePerHour: Number(s.pricePerHour),
        timeCost: s.timeCost ? Number(s.timeCost) : null,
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
            firstName: true,
            lastName: true,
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
    const table = await this.prisma.table.findUnique({
      where: { id: createStayDto.tableId },
      include: { stays: { where: { status: 'ACTIVA' } } },
    });

    if (!table) {
      throw new NotFoundException('Mesa no encontrada');
    }

    if (!table.isAvailable || table.stays.length > 0) {
      throw new ConflictException(`La mesa "${table.name}" ya se encuentra ocupada`);
    }

    const rateConfig = await this.getRateConfig();

    const stay = await this.prisma.$transaction(async (tx) => {
      const createdStay = await tx.stay.create({
        data: {
          clientName: createStayDto.clientName,
          peopleCount: createStayDto.peopleCount,
          tableId: createStayDto.tableId,
          userId: currentUserId,
          startTime: new Date(),
          pricePerHour: rateConfig.pricePerHour,
          notes: createStayDto.notes,
        },
        include: {
          table: true,
          user: {
            select: {
              id: true,
              username: true,
              firstName: true,
              lastName: true,
            },
          },
        },
      });

      await tx.table.update({
        where: { id: createStayDto.tableId },
        data: { isAvailable: false },
      });

      return createdStay;
    });

    await this.auditService.log({
      action: 'STAY_OPENED',
      entity: 'Stay',
      entityId: stay.id,
      userId: currentUserId,
      details: {
        tableNumber: table.number,
        tableName: table.name,
        clientName: stay.clientName,
        peopleCount: stay.peopleCount,
      },
    });

    return {
      ...stay,
      pricePerHour: Number(stay.pricePerHour),
      timeCost: null,
      elapsedMinutes: 0,
      estimatedCost: 0,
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
    const oldTableName = stay.table.name;

    const updatedStay = await this.prisma.$transaction(async (tx) => {
      // Liberar mesa vieja
      await tx.table.update({
        where: { id: oldTableId },
        data: { isAvailable: true },
      });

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
              firstName: true,
              lastName: true,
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

    const rateConfig = await this.getRateConfig();
    const finalCost = this.calculateCost(
      elapsedMinutes,
      Number(stay.pricePerHour),
      stay.peopleCount,
      rateConfig.minimumMinutes,
      rateConfig.gracePeriodMinutes,
    );

    const closedStay = await this.prisma.$transaction(async (tx) => {
      // Liberar mesa
      await tx.table.update({
        where: { id: stay.tableId },
        data: { isAvailable: true },
      });

      // Finalizar estadía con tiempo y costo
      return tx.stay.update({
        where: { id: stayId },
        data: {
          endTime,
          totalMinutes: elapsedMinutes,
          timeCost: finalCost,
          status: 'FINALIZADA',
        },
        include: {
          table: true,
          user: {
            select: {
              id: true,
              username: true,
              firstName: true,
              lastName: true,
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
        tableName: stay.table.name,
        totalMinutes: elapsedMinutes,
        timeCost: finalCost,
        peopleCount: stay.peopleCount,
      },
    });

    return {
      ...closedStay,
      pricePerHour: Number(closedStay.pricePerHour),
      timeCost: Number(closedStay.timeCost),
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
      await tx.table.update({
        where: { id: stay.tableId },
        data: { isAvailable: true },
      });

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
        tableName: stay.table.name,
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
