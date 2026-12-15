import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { UpdateItemFulfillmentDto } from './dto/update-item-fulfillment.dto.js';
import { isExternalSale, paidExternalSaleAwaitingDelivery } from '../stays/external-sale.js';

@Injectable()
export class OrderFulfillmentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async getKitchenOrders(statusFilter?: string) {
    // Cocina sigue viendo las ventas externas cobradas mientras quede algo por entregar.
    // La fecha de envío mantiene los borradores fuera del tablero.
    const where: Prisma.OrderWhereInput = {
      stay: { OR: [{ status: 'ACTIVA' }, paidExternalSaleAwaitingDelivery] },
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
          where: { destination: 'COCINA', status: { notIn: ['ENTREGADO', 'CANCELADO'] } },
          include: { menuItem: true },
          orderBy: { createdAt: 'asc' },
        },
      },
      orderBy: { sentAt: 'asc' },
    });

    return orders.filter((order) => order.items.length > 0);
  }


  async updateItemFulfillment(
    orderId: string,
    itemId: string,
    dto: UpdateItemFulfillmentDto,
    userId: string,
    roles: string[],
  ) {
    return this.prisma.$transaction(async (tx) => {
      // El bloqueo del pedido ordena las confirmaciones de sus distintos ítems.
      // Así el estado global se recalcula con el avance de la confirmación anterior.
      await tx.$queryRaw`SELECT id FROM "pedidos" WHERE id = ${orderId} FOR UPDATE`;
      const item = await tx.orderItem.findUnique({
        where: { id: itemId },
        include: { order: { select: { stay: { select: { notes: true, requestedHours: true } } } } },
      });
      if (!item || item.orderId !== orderId) throw new NotFoundException('Ítem no encontrado en este pedido');
      if (item.status === 'PENDIENTE' || item.status === 'CANCELADO') {
        throw new BadRequestException('Solo se puede actualizar un ítem enviado');
      }
      const delivering = dto.deliveredRegularQuantity > item.deliveredRegularQuantity || dto.deliveredUpsizeQuantity > item.deliveredUpsizeQuantity;
      if ((item.destination === 'ENTREGA_DIRECTA' || (delivering && isExternalSale(item.order.stay))) &&
        !roles.some((role) => role === 'ADMINISTRADOR' || role === 'MESERO')) {
        throw new ForbiddenException('La entrega se confirma desde Pedidos por el mesero');
      }

      // Las cantidades son acumuladas y se validan por tamaño. Solo se puede
      // entregar lo preparado, y una pantalla atrasada no puede deshacer avances.
      const regularTotal = item.quantity - item.upsizeQuantity;
      if (
        dto.preparedRegularQuantity > regularTotal ||
        dto.preparedUpsizeQuantity > item.upsizeQuantity ||
        dto.deliveredRegularQuantity > dto.preparedRegularQuantity ||
        dto.deliveredUpsizeQuantity > dto.preparedUpsizeQuantity
      ) throw new BadRequestException('Las cantidades entregadas deben estar preparadas y no superar lo solicitado');
      if (
        dto.preparedRegularQuantity < item.preparedRegularQuantity ||
        dto.preparedUpsizeQuantity < item.preparedUpsizeQuantity ||
        dto.deliveredRegularQuantity < item.deliveredRegularQuantity ||
        dto.deliveredUpsizeQuantity < item.deliveredUpsizeQuantity
      ) throw new ConflictException('El avance del pedido cambió. Actualiza la comanda e inténtalo de nuevo');

      const allPrepared = dto.preparedRegularQuantity === regularTotal && dto.preparedUpsizeQuantity === item.upsizeQuantity;
      const allDelivered = dto.deliveredRegularQuantity === regularTotal && dto.deliveredUpsizeQuantity === item.upsizeQuantity;
      await tx.orderItem.update({
        where: { id: itemId },
        data: { ...dto, status: allDelivered ? 'ENTREGADO' : allPrepared ? 'LISTO' : 'EN_PREPARACION' },
      });
      await this.syncOrderStatus(tx, orderId);
      await this.auditService.log({
        action: 'ORDER_ITEM_FULFILLMENT_UPDATED', entity: 'OrderItem', entityId: itemId, userId,
        details: { orderId, ...dto },
      }, tx);
      return this.getOrder(tx, orderId);
    });
  }

  private async syncOrderStatus(tx: Prisma.TransactionClient, orderId: string) {
    const items = await tx.orderItem.findMany({ where: { orderId } });
    const activeItems = items.filter((item) => item.status !== 'CANCELADO');
    if (activeItems.length === 0) return;
    const isPrepared = (item: typeof activeItems[number]) =>
      item.preparedRegularQuantity === item.quantity - item.upsizeQuantity && item.preparedUpsizeQuantity === item.upsizeQuantity;
    const isDelivered = (item: typeof activeItems[number]) =>
      item.deliveredRegularQuantity === item.quantity - item.upsizeQuantity && item.deliveredUpsizeQuantity === item.upsizeQuantity;
    // La comanda se entrega cuando se completa el último producto vigente.
    // Mientras quede alguno por entregar, puede estar lista o todavía en preparación.
    const status = activeItems.every(isDelivered) ? 'ENTREGADO' : activeItems.every(isPrepared) ? 'LISTO' : 'EN_PREPARACION';
    await tx.order.update({ where: { id: orderId }, data: { status } });
  }

  private async getOrder(tx: Prisma.TransactionClient, orderId: string) {
    return tx.order.findUniqueOrThrow({
      where: { id: orderId },
      include: {
        stay: { select: { id: true, clientName: true, peopleCount: true, requestedHours: true, startTime: true, status: true, user: { select: { id: true, username: true } } } },
        user: { select: { id: true, username: true } },
        items: { include: { menuItem: true }, orderBy: { createdAt: 'asc' } },
      },
    });
  }
}
