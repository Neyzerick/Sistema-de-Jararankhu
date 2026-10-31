import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { AddOrderItemDto } from './dto/add-order-item.dto.js';
import { UpdateOrderItemDto } from './dto/update-order-item.dto.js';
import { UpdateOrderNotesDto } from './dto/update-order-notes.dto.js';

// Incluye relaciones completas para respuesta al frontend
const ORDER_INCLUDE = {
  stay: {
    select: {
      id: true,
      clientName: true,
      peopleCount: true,
      requestedHours: true,
      startTime: true,
      status: true,
      user: { select: { id: true, username: true } },
    },
  },
  user: { select: { id: true, username: true } },
  items: {
    include: {
      menuItem: true,
    },
    orderBy: { createdAt: 'asc' as const },
  },
} as const;

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  // ─── MENÚ ─────────────────────────────────────────────────────────────────

  async getMenuItems() {
    return this.prisma.menuItem.findMany({
      where: { isAvailable: true },
      orderBy: [{ category: 'asc' }, { displayOrder: 'asc' }, { name: 'asc' }],
    });
  }

  // ─── PEDIDOS ──────────────────────────────────────────────────────────────

  /**
   * Lista las estadías activas con el estado de sus pedidos (si existen).
   * Esta es la vista principal del mesero.
   */
  async getActiveGroupsWithOrders() {
    const activeStays = await this.prisma.stay.findMany({
      where: { status: 'ACTIVA' },
      include: {
        user: { select: { id: true, username: true } },
        orders: {
          include: {
            user: { select: { id: true, username: true } },
            items: {
              include: { menuItem: true },
              orderBy: { createdAt: 'asc' },
            },
          },
          orderBy: { createdAt: 'asc' },
        },
      },
      orderBy: { startTime: 'asc' },
    });

    return activeStays.map((stay) => {
      const allItems = stay.orders.flatMap((o) => o.items);
      const complimentaryCount = allItems
        .filter((i) => i.isComplimentary)
        .reduce((s, i) => s + i.quantity, 0);

      // Batch PENDIENTE actual (no enviado)
      const currentBatch =
        stay.orders.find((o) => o.status === 'PENDIENTE' && !o.sentAt) ?? null;

      return {
        id: stay.id,
        clientName: stay.clientName,
        peopleCount: stay.peopleCount,
        requestedHours: stay.requestedHours,
        startTime: stay.startTime,
        status: stay.status,
        attendedBy: stay.user,
        orders: stay.orders,
        // Para compatibilidad: expone el batch activo como 'order'
        order: currentBatch,
        pendingComplimentary: complimentaryCount < stay.peopleCount,
      };
    });
  }

  /**
   * Obtiene o crea el batch PENDIENTE (no enviado) de una estadía.
   * Si ya existe uno PENDIENTE sin enviar, lo retorna.
   * Si no, crea uno nuevo.
   */
  async getOrCreateOrder(stayId: string, currentUserId: string) {
    const stay = await this.prisma.stay.findUnique({
      where: { id: stayId },
    });

    if (!stay) {
      throw new NotFoundException('Estadía no encontrada');
    }

    if (stay.status !== 'ACTIVA') {
      throw new BadRequestException('Solo se pueden tomar pedidos de estadías activas');
    }

    // Buscar batch existente sin enviar
    const existing = await this.prisma.order.findFirst({
      where: { stayId, status: 'PENDIENTE', sentAt: null },
      include: ORDER_INCLUDE,
    });

    if (existing) return existing;

    // Crear nuevo batch
    const created = await this.prisma.order.create({
      data: {
        stayId,
        userId: currentUserId,
        status: 'PENDIENTE',
        batchNumber: 1,
      },
      include: ORDER_INCLUDE,
    });

    await this.auditService.log({
      action: 'ORDER_CREATED',
      entity: 'Order',
      entityId: created.id,
      userId: currentUserId,
      details: { stayId, clientName: stay.clientName, peopleCount: stay.peopleCount },
    });

    return created;
  }

  /**
   * Obtiene el pedido completo por su ID.
   */
  async getOrderById(orderId: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: ORDER_INCLUDE,
    });

    if (!order) {
      throw new NotFoundException('Pedido no encontrado');
    }

    return order;
  }

  // ─── ÍTEMS DEL PEDIDO ─────────────────────────────────────────────────────

  async addItem(orderId: string, dto: AddOrderItemDto, currentUserId: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { stay: true },
    });

    if (!order) throw new NotFoundException('Pedido no encontrado');
    if (order.stay.status !== 'ACTIVA') {
      throw new BadRequestException('La estadía ya fue cerrada o cancelada');
    }

    // Verificar que el ítem del menú existe
    const menuItem = await this.prisma.menuItem.findUnique({
      where: { id: dto.menuItemId },
    });

    if (!menuItem) throw new NotFoundException('Ítem del menú no encontrado');
    if (!menuItem.isAvailable) {
      throw new BadRequestException(`"${menuItem.name}" no está disponible actualmente`);
    }

    const quantity = dto.quantity ?? 1;
    const isComplimentary = dto.isComplimentary ?? false;

    // Validación de bebida de cortesía: máx. 1 por persona (contando TODOS los batches)
    if (isComplimentary) {
      const totalComplimentary = await this.prisma.orderItem.aggregate({
        _sum: { quantity: true },
        where: {
          order: { stayId: order.stayId },
          isComplimentary: true,
        },
      });
      const currentComplimentary = totalComplimentary._sum.quantity ?? 0;
      const maxComplimentary = order.stay.peopleCount;
      if (currentComplimentary + quantity > maxComplimentary) {
        throw new BadRequestException(
          `Solo se permiten ${maxComplimentary} bebidas de cortesía para este grupo (${order.stay.peopleCount} personas)`,
        );
      }
    }

    const item = await this.prisma.orderItem.create({
      data: {
        orderId,
        menuItemId: dto.menuItemId,
        quantity,
        variant: dto.variant,
        notes: dto.notes,
        isComplimentary,
        status: 'PENDIENTE',
      },
      include: { menuItem: true },
    });

    await this.auditService.log({
      action: 'ORDER_ITEM_ADDED',
      entity: 'OrderItem',
      entityId: item.id,
      userId: currentUserId,
      details: {
        orderId,
        menuItemName: menuItem.name,
        quantity,
        variant: dto.variant,
        isComplimentary,
      },
    });

    return this.getOrderById(orderId);
  }

  async updateItem(
    orderId: string,
    itemId: string,
    dto: UpdateOrderItemDto,
    currentUserId: string,
  ) {
    const item = await this.prisma.orderItem.findUnique({
      where: { id: itemId },
      include: { order: { include: { stay: true } } },
    });

    if (!item || item.orderId !== orderId) {
      throw new NotFoundException('Ítem no encontrado en este pedido');
    }

    if (item.order.stay.status !== 'ACTIVA') {
      throw new BadRequestException('La estadía ya fue cerrada');
    }

    if (item.status !== 'PENDIENTE') {
      throw new BadRequestException('Solo se pueden editar ítems en estado PENDIENTE');
    }

    await this.prisma.orderItem.update({
      where: { id: itemId },
      data: {
        quantity: dto.quantity ?? item.quantity,
        variant: dto.variant !== undefined ? dto.variant : item.variant,
        notes: dto.notes !== undefined ? dto.notes : item.notes,
      },
    });

    await this.auditService.log({
      action: 'ORDER_ITEM_UPDATED',
      entity: 'OrderItem',
      entityId: itemId,
      userId: currentUserId,
      details: { orderId, changes: dto },
    });

    return this.getOrderById(orderId);
  }

  async removeItem(orderId: string, itemId: string, currentUserId: string) {
    const item = await this.prisma.orderItem.findUnique({
      where: { id: itemId },
      include: { order: { include: { stay: true } }, menuItem: true },
    });

    if (!item || item.orderId !== orderId) {
      throw new NotFoundException('Ítem no encontrado en este pedido');
    }

    if (item.order.stay.status !== 'ACTIVA') {
      throw new BadRequestException('La estadía ya fue cerrada');
    }

    await this.prisma.orderItem.delete({ where: { id: itemId } });

    await this.auditService.log({
      action: 'ORDER_ITEM_REMOVED',
      entity: 'OrderItem',
      entityId: itemId,
      userId: currentUserId,
      details: { orderId, menuItemName: item.menuItem.name },
    });

    return this.getOrderById(orderId);
  }

  async updateNotes(orderId: string, dto: UpdateOrderNotesDto, currentUserId: string) {
    const order = await this.prisma.order.findUnique({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Pedido no encontrado');

    const updated = await this.prisma.order.update({
      where: { id: orderId },
      data: { notes: dto.notes },
      include: ORDER_INCLUDE,
    });

    await this.auditService.log({
      action: 'ORDER_NOTES_UPDATED',
      entity: 'Order',
      entityId: orderId,
      userId: currentUserId,
      details: { stayId: order.stayId, notes: dto.notes ?? null },
    });

    return updated;
  }

  /**
   * Marca el envío como "enviado a cocina" (EN_PREPARACION).
   * Calcula el batchNumber correcto, registra sentAt, mueve ítems a EN_PREPARACION.
   * Crea un nuevo batch PENDIENTE vacío para el próximo envío del mismo grupo.
   */
  async sendToKitchen(orderId: string, currentUserId: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { stay: true, items: true },
    });

    if (!order) throw new NotFoundException('Pedido no encontrado');
    if (order.stay.status !== 'ACTIVA') {
      throw new BadRequestException('La estadía ya fue cerrada');
    }
    if (order.items.length === 0) {
      throw new BadRequestException('El pedido no tiene ítems para enviar');
    }

    // Calcular número de envío (cuántos ya han sido enviados + 1)
    const sentBatchCount = await this.prisma.order.count({
      where: { stayId: order.stayId, sentAt: { not: null } },
    });
    const batchNumber = sentBatchCount + 1;

    const now = new Date();

    await this.prisma.$transaction([
      this.prisma.order.update({
        where: { id: orderId },
        data: { status: 'EN_PREPARACION', sentAt: now, batchNumber },
      }),
      this.prisma.orderItem.updateMany({
        where: { orderId, status: 'PENDIENTE' },
        data: { status: 'EN_PREPARACION' },
      }),
    ]);

    await this.auditService.log({
      action: 'ORDER_SENT_TO_KITCHEN',
      entity: 'Order',
      entityId: orderId,
      userId: currentUserId,
      details: { stayId: order.stayId, itemCount: order.items.length, batchNumber },
    });

    // Crear nuevo batch vacío PENDIENTE para el próximo envío
    await this.prisma.order.create({
      data: {
        stayId: order.stayId,
        userId: currentUserId,
        status: 'PENDIENTE',
        batchNumber: batchNumber + 1,
      },
    });

    return this.getOrderById(orderId);
  }

  // ─── COCINA Y ESTADOS DE PREPARACIÓN / ENTREGA ───────────────────────────

  /**
   * Obtiene los envíos activos para la pantalla de cocina (chef).
   * Solo muestra batches enviados que tienen al menos 1 ítem NO en LISTO/ENTREGADO/CANCELADO.
   */
  async getKitchenOrders(statusFilter?: string) {
    const whereClause: any = {
      stay: { status: 'ACTIVA' },
      sentAt: { not: null },
    };

    if (statusFilter && statusFilter !== 'ALL') {
      whereClause.status = statusFilter;
    } else if (!statusFilter) {
      whereClause.status = { in: ['EN_PREPARACION', 'LISTO'] };
    }

    const orders = await this.prisma.order.findMany({
      where: whereClause,
      include: {
        stay: {
          select: {
            id: true,
            clientName: true,
            peopleCount: true,
            requestedHours: true,
            startTime: true,
            status: true,
            notes: true,
            user: { select: { id: true, username: true } },
          },
        },
        user: { select: { id: true, username: true } },
        items: {
          where: {
            status: { notIn: ['ENTREGADO', 'CANCELADO'] },
          },
          include: { menuItem: true },
          orderBy: { createdAt: 'asc' },
        },
      },
      orderBy: { sentAt: 'asc' },
    });

    // Filtrar batches que ya no tienen ningún ítem pendiente de preparar o listo (excluir completamente entregados)
    return orders.filter((o) => o.items.length > 0);
  }

  /**
   * El Chef confirma que los ítems seleccionados están listos (multi-select).
   * Solo los ítems cuyos IDs se pasen cambiarán a LISTO.
   */
  async markItemsBatchReady(orderId: string, itemIds: string[], currentUserId: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { stay: true },
    });

    if (!order) throw new NotFoundException('Pedido no encontrado');
    if (!itemIds || itemIds.length === 0) {
      throw new BadRequestException('Debes seleccionar al menos un ítem para confirmar');
    }

    // Actualizar solo los ítems seleccionados
    await this.prisma.orderItem.updateMany({
      where: { id: { in: itemIds }, orderId },
      data: { status: 'LISTO' },
    });

    // Sincronizar estado de la orden
    const allItems = await this.prisma.orderItem.findMany({ where: { orderId } });
    const allListo = allItems.length > 0 && allItems.every((i) => i.status === 'LISTO');
    const allDone =
      allItems.length > 0 &&
      allItems.every((i) => ['LISTO', 'ENTREGADO', 'CANCELADO'].includes(i.status));

    if (allListo || allDone) {
      await this.prisma.order.update({
        where: { id: orderId },
        data: { status: 'LISTO' },
      });
    }

    await this.auditService.log({
      action: 'ORDER_ITEMS_BATCH_READY',
      entity: 'Order',
      entityId: orderId,
      userId: currentUserId,
      details: { itemIds, count: itemIds.length },
    });

    return this.getOrderById(orderId);
  }

  /**
   * El Chef marca el pedido del grupo como Preparado / Listo (todos los ítems).
   */
  async markOrderReady(orderId: string, currentUserId: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { stay: true, items: true },
    });

    if (!order) throw new NotFoundException('Pedido no encontrado');

    await this.prisma.$transaction([
      this.prisma.order.update({
        where: { id: orderId },
        data: { status: 'LISTO' },
      }),
      this.prisma.orderItem.updateMany({
        where: { orderId, status: { in: ['PENDIENTE', 'EN_PREPARACION'] } },
        data: { status: 'LISTO' },
      }),
    ]);

    await this.auditService.log({
      action: 'ORDER_MARKED_READY',
      entity: 'Order',
      entityId: orderId,
      userId: currentUserId,
      details: { stayId: order.stayId, clientName: order.stay.clientName },
    });

    return this.getOrderById(orderId);
  }

  /**
   * El Mesero marca los ítems listos del pedido como Entregados a la mesa.
   * Solo los ítems en estado LISTO pasan a ENTREGADO; los que sigan en preparación o pendientes se mantienen.
   */
  async markOrderDelivered(orderId: string, currentUserId: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { stay: true, items: true },
    });

    if (!order) throw new NotFoundException('Pedido no encontrado');

    const readyItems = order.items.filter((i) => i.status === 'LISTO');
    if (readyItems.length === 0) {
      throw new BadRequestException('No hay ítems en estado LISTO para entregar en este pedido');
    }

    // Actualizar ÚNICAMENTE los ítems que están LISTO a ENTREGADO
    await this.prisma.orderItem.updateMany({
      where: { orderId, status: 'LISTO' },
      data: { status: 'ENTREGADO' },
    });

    // Recalcular estado de la orden
    const allItems = await this.prisma.orderItem.findMany({ where: { orderId } });
    const activeItems = allItems.filter((i) => i.status !== 'CANCELADO');
    const allDelivered = activeItems.length > 0 && activeItems.every((i) => i.status === 'ENTREGADO');
    const allReady = activeItems.length > 0 && activeItems.every((i) => i.status === 'LISTO');
    const hasCooking = activeItems.some((i) => i.status === 'EN_PREPARACION' || i.status === 'PENDIENTE');

    let newStatus = order.status;
    if (allDelivered) {
      newStatus = 'ENTREGADO';
    } else if (allReady) {
      newStatus = 'LISTO';
    } else if (hasCooking) {
      newStatus = 'EN_PREPARACION';
    }

    await this.prisma.order.update({
      where: { id: orderId },
      data: { status: newStatus },
    });

    await this.auditService.log({
      action: 'ORDER_DELIVERED',
      entity: 'Order',
      entityId: orderId,
      userId: currentUserId,
      details: {
        stayId: order.stayId,
        clientName: order.stay.clientName,
        deliveredCount: readyItems.length,
        remainingInPrep: allItems.filter((i) => i.status === 'EN_PREPARACION').length,
      },
    });

    return this.getOrderById(orderId);
  }

  /**
   * Actualizar el estado de un ítem individual.
   */
  async updateItemStatus(
    orderId: string,
    itemId: string,
    status: 'PENDIENTE' | 'EN_PREPARACION' | 'LISTO' | 'ENTREGADO' | 'CANCELADO',
    currentUserId: string,
  ) {
    const item = await this.prisma.orderItem.findUnique({
      where: { id: itemId },
      include: { order: true },
    });

    if (!item || item.orderId !== orderId) {
      throw new NotFoundException('Ítem no encontrado en este pedido');
    }

    await this.prisma.orderItem.update({
      where: { id: itemId },
      data: { status },
    });

    // Sincronizar estado global de la orden
    const allItems = await this.prisma.orderItem.findMany({
      where: { orderId },
    });

    const activeItems = allItems.filter((i) => i.status !== 'CANCELADO');
    const allDelivered = activeItems.length > 0 && activeItems.every((i) => i.status === 'ENTREGADO');
    const allReady = activeItems.length > 0 && activeItems.every((i) => i.status === 'LISTO');
    const hasCooking = activeItems.some((i) => i.status === 'EN_PREPARACION' || i.status === 'PENDIENTE');

    let newStatus = item.order.status;
    if (allDelivered) {
      newStatus = 'ENTREGADO';
    } else if (allReady) {
      newStatus = 'LISTO';
    } else if (hasCooking) {
      newStatus = 'EN_PREPARACION';
    }

    await this.prisma.order.update({
      where: { id: orderId },
      data: { status: newStatus },
    });

    await this.auditService.log({
      action: 'ORDER_ITEM_STATUS_UPDATED',
      entity: 'OrderItem',
      entityId: itemId,
      userId: currentUserId,
      details: { orderId, newStatus: status },
    });

    return this.getOrderById(orderId);
  }
}
