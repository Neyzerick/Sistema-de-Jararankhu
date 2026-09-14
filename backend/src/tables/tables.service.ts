import {
  Injectable,
  ConflictException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { CreateTableDto } from './dto/create-table.dto.js';
import { UpdateTableDto } from './dto/update-table.dto.js';

@Injectable()
export class TablesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async findAll() {
    const tables = await this.prisma.table.findMany({
      orderBy: { number: 'asc' },
      include: {
        stays: {
          where: { status: 'ACTIVA' },
          take: 1,
          include: {
            user: {
              select: {
                id: true,
                username: true,
                firstName: true,
                lastName: true,
              },
            },
          },
        },
      },
    });

    const now = new Date();
    return tables.map((t) => {
      const activeStay = t.stays[0] || null;
      let elapsedMinutes = 0;
      if (activeStay) {
        elapsedMinutes = Math.max(
          0,
          Math.floor((now.getTime() - new Date(activeStay.startTime).getTime()) / 60000),
        );
      }

      return {
        id: t.id,
        number: t.number,
        name: t.name,
        capacity: t.capacity,
        isAvailable: t.isAvailable,
        createdAt: t.createdAt,
        updatedAt: t.updatedAt,
        activeStay: activeStay
          ? {
              id: activeStay.id,
              clientName: activeStay.clientName,
              peopleCount: activeStay.peopleCount,
              startTime: activeStay.startTime,
              complimentaryDrinkClaimed: activeStay.complimentaryDrinkClaimed,
              pricePerHour: Number(activeStay.pricePerHour),
              notes: activeStay.notes,
              elapsedMinutes,
              user: activeStay.user,
            }
          : null,
      };
    });
  }

  async findOne(id: string) {
    const table = await this.prisma.table.findUnique({
      where: { id },
      include: {
        stays: {
          where: { status: 'ACTIVA' },
          take: 1,
        },
      },
    });

    if (!table) {
      throw new NotFoundException('Mesa no encontrada');
    }

    return table;
  }

  async create(createTableDto: CreateTableDto, currentUserId?: string) {
    const existing = await this.prisma.table.findUnique({
      where: { number: createTableDto.number },
    });

    if (existing) {
      throw new ConflictException(`Ya existe una mesa con el número ${createTableDto.number}`);
    }

    const table = await this.prisma.table.create({
      data: {
        number: createTableDto.number,
        name: createTableDto.name,
        capacity: createTableDto.capacity,
        isAvailable: true,
      },
    });

    await this.auditService.log({
      action: 'TABLE_CREATED',
      entity: 'Table',
      entityId: table.id,
      userId: currentUserId,
      details: {
        number: table.number,
        name: table.name,
        capacity: table.capacity,
      },
    });

    return table;
  }

  async update(id: string, updateTableDto: UpdateTableDto, currentUserId?: string) {
    const table = await this.prisma.table.findUnique({ where: { id } });
    if (!table) {
      throw new NotFoundException('Mesa no encontrada');
    }

    if (updateTableDto.number && updateTableDto.number !== table.number) {
      const existing = await this.prisma.table.findUnique({
        where: { number: updateTableDto.number },
      });
      if (existing) {
        throw new ConflictException(`Ya existe una mesa con el número ${updateTableDto.number}`);
      }
    }

    const updated = await this.prisma.table.update({
      where: { id },
      data: updateTableDto,
    });

    await this.auditService.log({
      action: 'TABLE_UPDATED',
      entity: 'Table',
      entityId: updated.id,
      userId: currentUserId,
      details: updateTableDto,
    });

    return updated;
  }

  async remove(id: string, currentUserId?: string) {
    const table = await this.prisma.table.findUnique({
      where: { id },
      include: { stays: { where: { status: 'ACTIVA' } } },
    });

    if (!table) {
      throw new NotFoundException('Mesa no encontrada');
    }

    if (table.stays.length > 0) {
      throw new BadRequestException('No se puede eliminar una mesa que tiene una estadía activa');
    }

    await this.prisma.table.delete({ where: { id } });

    await this.auditService.log({
      action: 'TABLE_DELETED',
      entity: 'Table',
      entityId: id,
      userId: currentUserId,
      details: { number: table.number, name: table.name },
    });

    return { message: 'Mesa eliminada correctamente' };
  }
}
