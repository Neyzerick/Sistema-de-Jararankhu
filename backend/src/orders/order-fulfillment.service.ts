import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { UpdateItemFulfillmentDto } from './dto/update-item-fulfillment.dto.js';

@Injectable()
export class OrderFulfillmentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async getKitchenOrders(statusFilter?: string) {
    const where: Prisma.OrderWhereInput = {
      stay: { status: 'ACTIVA' as const },
      sentAt: { not: null },
    };
    if (statusFilter && statusFilter !== 'ALL') {
      where.status = statusFilter as Prisma.OrderWhereInput['status'];
    } else if (!statusFilter) {
      where.status = { in: ['EN_PREPARACION', 'LISTO'] };
    }

    const orders = await this.prisma.order.findMany({
      where,
      include: {
        stay: {
          select: {
            id: true, clientName: true, peopleCount: true, requestedHours: true,
            startTime: true, status: true, notes: true,
            user: { select: { id: true, username: true } },
          },
        },
        user: { select: { id: true, username: true } },
        items: {
          where: { status: { notIn: ['ENTREGADO', 'CANCELADO'] } },
          include: { menuItem: true },
          orderBy: { createdAt: 'asc' },
        },
      },
      orderBy: { sentAt: 'asc' },
    });

    return orders.filter((order) => order.items.length > 0);
  }

  async markItemsBatchReady(orderId: string, itemIds: string[], userId: string) {
    const order = await this.prisma.order.findUnique({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Pedido no encontrado');
    if (itemIds.length === 0) throw new BadRequestException('Debes seleccionar al menos un ítem para confirmar');

    const items = await this.prisma.orderItem.findMany({ where: { id: { in: itemIds }, orderId } });
    if (items.length !== itemIds.length) throw new BadRequestException('Uno o más ítems no pertenecen a este pedido');

    await this.prisma.$transaction(items.map((item) => this.prisma.orderItem.update({
      where: { id: item.id },
      data: {
        status: 'LISTO',
        preparedRegularQuantity: item.quantity - item.upsizeQuantity,
        preparedUpsizeQuantity: item.upsizeQuantity,
      },
    })));
    await this.syncOrderStatus(orderId);
    await this.auditService.log({
      action: 'ORDER_ITEMS_BATCH_READY', entity: 'Order', entityId: orderId, userId,
      details: { itemIds, count: itemIds.length },
    });
    return this.getOrder(orderId);
  }

  async updateItemFulfillment(orderId: string, itemId: string, dto: UpdateItemFulfillmentDto, userId: string) {
    const item = await this.prisma.orderItem.findUnique({ where: { id: itemId } });
    if (!item || item.orderId !== orderId) throw new NotFoundException('Ítem no encontrado en este pedido');

    const regularTotal = item.quantity - item.upsizeQuantity;
    if (
      dto.preparedRegularQuantity > regularTotal ||
      dto.preparedUpsizeQuantity > item.upsizeQuantity ||
      dto.deliveredRegularQuantity > dto.preparedRegularQuantity ||
      dto.deliveredUpsizeQuantity > dto.preparedUpsizeQuantity
    ) throw new BadRequestException('Las cantidades entregadas deben estar preparadas y no superar lo solicitado');

    const allPrepared = dto.preparedRegularQuantity === regularTotal && dto.preparedUpsizeQuantity === item.upsizeQuantity;
    const allDelivered = dto.deliveredRegularQuantity === regularTotal && dto.deliveredUpsizeQuantity === item.upsizeQuantity;
    await this.prisma.orderItem.update({
      where: { id: itemId },
      data: { ...dto, status: allDelivered ? 'ENTREGADO' : allPrepared ? 'LISTO' : 'EN_PREPARACION' },
    });
    await this.syncOrderStatus(orderId);
    await this.auditService.log({
      action: 'ORDER_ITEM_FULFILLMENT_UPDATED', entity: 'OrderItem', entityId: itemId, userId,
      details: { orderId, ...dto },
    });
    return this.getOrder(orderId);
  }

  private async syncOrderStatus(orderId: string) {
    const items = await this.prisma.orderItem.findMany({ where: { orderId } });
    const activeItems = items.filter((item) => item.status !== 'CANCELADO');
    if (activeItems.length === 0) return;
    const isPrepared = (item: typeof activeItems[number]) =>
      item.preparedRegularQuantity === item.quantity - item.upsizeQuantity && item.preparedUpsizeQuantity === item.upsizeQuantity;
    const isDelivered = (item: typeof activeItems[number]) =>
      item.deliveredRegularQuantity === item.quantity - item.upsizeQuantity && item.deliveredUpsizeQuantity === item.upsizeQuantity;
    const status = activeItems.every(isDelivered) ? 'ENTREGADO' : activeItems.every(isPrepared) ? 'LISTO' : 'EN_PREPARACION';
    await this.prisma.order.update({ where: { id: orderId }, data: { status } });
  }

  private async getOrder(orderId: string) {
    return this.prisma.order.findUniqueOrThrow({
      where: { id: orderId },
      include: {
        stay: { select: { id: true, clientName: true, peopleCount: true, requestedHours: true, startTime: true, status: true, user: { select: { id: true, username: true } } } },
        user: { select: { id: true, username: true } },
        items: { include: { menuItem: true }, orderBy: { createdAt: 'asc' } },
      },
    });
  }
}
