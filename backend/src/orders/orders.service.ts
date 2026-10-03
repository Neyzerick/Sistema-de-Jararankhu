import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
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
      complimentaryDrinkClaimed: true,
      table: { select: { id: true, name: true, number: true } },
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
   * Lista las estadías activas con el estado de su pedido (si existe).
   * Esta es la vista principal del mesero.
   */
  async getActiveGroupsWithOrders() {
    const activeStays = await this.prisma.stay.findMany({
      where: { status: 'ACTIVA' },
      include: {
        table: { select: { id: true, name: true, number: true } },
        user: { select: { id: true, username: true } },
        order: {
          include: {
            user: { select: { id: true, username: true } },
            items: {
              include: { menuItem: true },
              orderBy: { createdAt: 'asc' },
            },
          },
        },
      },
      orderBy: { startTime: 'asc' },
    });

    return activeStays.map((stay) => ({
      id: stay.id,
      clientName: stay.clientName,
      peopleCount: stay.peopleCount,
      requestedHours: stay.requestedHours,
      startTime: stay.startTime,
      status: stay.status,
      complimentaryDrinkClaimed: stay.complimentaryDrinkClaimed,
      table: stay.table,
      attendedBy: stay.user,
      order: stay.order,
      pendingComplimentary: stay.order
        ? stay.order.items.filter((i) => i.isComplimentary).length < stay.peopleCount
        : true,
    }));
  }

  /**
   * Obtiene el pedido de una estadía específica.
   * Si no existe, lo crea (auto-create).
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

    const existing = await this.prisma.order.findUnique({
      where: { stayId },
      include: ORDER_INCLUDE,
    });

    if (existing) return existing;

    // Crear nuevo pedido
    const created = await this.prisma.order.create({
      data: {
        stayId,
        userId: currentUserId,
        status: 'PENDIENTE',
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
      include: {
        stay: true,
        items: { where: { isComplimentary: true } },
      },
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

    // Validación de bebida de cortesía: máx. 1 por persona
    if (isComplimentary) {
      const currentComplimentary = order.items.reduce((sum, i) => sum + i.quantity, 0);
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

    return updated;
  }

  /**
   * Marca el pedido como "enviado a cocina" (EN_PREPARACION).
   * Actualiza todos los ítems PENDIENTE a EN_PREPARACION.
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

    await this.prisma.$transaction([
      this.prisma.order.update({
        where: { id: orderId },
        data: { status: 'EN_PREPARACION' },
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
      details: { stayId: order.stayId, itemCount: order.items.length },
    });

    return this.getOrderById(orderId);
  }
}
