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
import { PricingService } from '../settings/pricing.service.js';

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

const canManagePendingOrder = (stayStatus: string) =>
  stayStatus === 'PENDIENTE' || stayStatus === 'ACTIVA';

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly pricingService: PricingService,
  ) { }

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
      where: { status: { in: ['PENDIENTE', 'ACTIVA'] } },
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
      orderBy: { startTime: 'desc' },
    });

    return activeStays.map((stay) => {
      const allItems = stay.orders.flatMap((o) => o.items);
      const complimentaryCount = allItems
        .filter((i) => i.isComplimentary)
        .reduce((s, i) => s + i.quantity, 0);

      // Batch PENDIENTE actual (no enviado)
      const pendingBatches = stay.orders.filter((o) => o.status === 'PENDIENTE' && !o.sentAt);
      // Datos antiguos pueden contener dos borradores creados a la vez.
      // Mostrar primero el que tiene ítems evita ocultar una comanda real.
      const currentBatch = pendingBatches.find((o) => o.items.length > 0) ?? pendingBatches[0] ?? null;

      return {
        id: stay.id,
        clientName: stay.clientName,
        peopleCount: stay.peopleCount,
        requestedHours: stay.requestedHours,
        startTime: stay.startTime,
        status: stay.status,
        notes: stay.notes,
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
    const { order, stay, created } = await this.prisma.$transaction(async (tx) => {
      // Serializa las solicitudes del mismo grupo (por ejemplo dos pestañas o
      // el refresco automático) antes de buscar o crear su borrador.
      await tx.$queryRaw`SELECT id FROM "estadias" WHERE id = ${stayId} FOR UPDATE`;
      const stay = await tx.stay.findUnique({ where: { id: stayId } });
      if (!stay) throw new NotFoundException('Estadía no encontrada');
      if (stay.status !== 'PENDIENTE' && stay.status !== 'ACTIVA') {
        throw new BadRequestException('Solo se pueden tomar pedidos de grupos pendientes o estadías activas');
      }

      const pendingWhere = { stayId, status: 'PENDIENTE' as const, sentAt: null };
      const existing = await tx.order.findFirst({
        where: { ...pendingWhere, items: { some: {} } },
        include: ORDER_INCLUDE,
        orderBy: { createdAt: 'asc' },
      }) ?? await tx.order.findFirst({
        where: pendingWhere,
        include: ORDER_INCLUDE,
        orderBy: { createdAt: 'asc' },
      });
      if (existing) return { order: existing, stay, created: false };

      const order = await tx.order.create({
        data: { stayId, userId: currentUserId, status: 'PENDIENTE', batchNumber: 1 },
        include: ORDER_INCLUDE,
      });
      return { order, stay, created: true };
    }, { timeout: 10000 });

    if (created) {
      await this.auditService.log({
        action: 'ORDER_CREATED',
        entity: 'Order',
        entityId: order.id,
        userId: currentUserId,
        details: { stayId, clientName: stay.clientName, peopleCount: stay.peopleCount },
      });
    }

    return order;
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
    if (!canManagePendingOrder(order.stay.status)) {
      throw new BadRequestException('El grupo ya fue cerrado o cancelado');
    }
    if (order.status !== 'PENDIENTE' || order.sentAt) {
      throw new BadRequestException('Solo se pueden agregar ítems a un pedido sin enviar');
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
    const upsizeQuantity = dto.upsizeQuantity ?? 0;
    const isComplimentary = dto.isComplimentary ?? false;

    if (upsizeQuantity > quantity) {
      throw new BadRequestException('Los agrandados no pueden superar la cantidad pedida');
    }

    const canUpsize = ['FRAPPE', 'BEBIDA_FRIA'].includes(menuItem.category);
    if (upsizeQuantity > 0 && !canUpsize) {
      throw new BadRequestException('Solo los frappés y bebidas frías pueden agrandarse');
    }

    const activePricing = upsizeQuantity > 0
      ? await this.pricingService.getActivePricingScheme()
      : null;
    const upsizeUnitPrice = activePricing ? Number(activePricing.upsizePrice) : 0;

    const item = await this.prisma.$transaction(async (tx) => {
      // El mismo bloqueo que usa enviar a Cocina impide agregar una bebida a
      // un batch que acaba de enviarse y serializa el límite de cortesías.
      await tx.$queryRaw`SELECT id FROM "estadias" WHERE id = ${order.stayId} FOR UPDATE`;
      const currentOrder = await tx.order.findUnique({
        where: { id: orderId }, include: { stay: true },
      });
      if (!currentOrder || !canManagePendingOrder(currentOrder.stay.status) ||
        currentOrder.status !== 'PENDIENTE' || currentOrder.sentAt) {
        throw new BadRequestException('Solo se pueden agregar ítems a un pedido sin enviar');
      }

      // Máximo una cortesía por persona, contando todos los batches del grupo.
      if (isComplimentary) {
        const totalComplimentary = await tx.orderItem.aggregate({
          _sum: { quantity: true },
          where: { order: { stayId: order.stayId }, isComplimentary: true },
        });
        const currentComplimentary = totalComplimentary._sum.quantity ?? 0;
        const maxComplimentary = currentOrder.stay.peopleCount;
        if (currentComplimentary + quantity > maxComplimentary) {
          throw new BadRequestException(
            `Solo se permiten ${maxComplimentary} bebidas de cortesía para este grupo (${currentOrder.stay.peopleCount} personas)`,
          );
        }
      }

      // Una línea pendiente representa un producto homogéneo.
      const existingItem = await tx.orderItem.findFirst({
        where: {
          orderId,
          menuItemId: dto.menuItemId,
          isComplimentary,
          notes: dto.notes ?? null,
          status: 'PENDIENTE',
        },
      });
      if (existingItem && existingItem.quantity + quantity > 20) {
        throw new BadRequestException('La cantidad máxima por producto es 20');
      }
      return existingItem
        ? tx.orderItem.update({
          where: { id: existingItem.id },
          data: {
            quantity: existingItem.quantity + quantity,
            upsizeQuantity: existingItem.upsizeQuantity + upsizeQuantity,
            // Si el ítem se creó regular y luego se agregan agrandados,
            // conserva la primera tarifa aplicable como fotografía histórica.
            upsizeUnitPrice: Number(existingItem.upsizeUnitPrice || 0) > 0
              ? existingItem.upsizeUnitPrice
              : upsizeUnitPrice,
          },
          include: { menuItem: true },
        })
        : tx.orderItem.create({
          data: {
            orderId,
            menuItemId: dto.menuItemId,
            quantity,
            upsizeQuantity,
            upsizeUnitPrice,
            notes: dto.notes,
            isComplimentary,
            status: 'PENDIENTE',
          },
          include: { menuItem: true },
        });
    }, { timeout: 10000 });

    await this.auditService.log({
      action: 'ORDER_ITEM_ADDED',
      entity: 'OrderItem',
      entityId: item.id,
      userId: currentUserId,
      details: {
        orderId,
        menuItemName: menuItem.name,
        quantity,
        upsizeQuantity,
        upsizeUnitPrice: Number(item.upsizeUnitPrice || 0),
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
      include: { order: { include: { stay: true } }, menuItem: true },
    });

    if (!item || item.orderId !== orderId) {
      throw new NotFoundException('Ítem no encontrado en este pedido');
    }

    if (!canManagePendingOrder(item.order.stay.status)) {
      throw new BadRequestException('El grupo ya fue cerrado');
    }
    if (item.order.status !== 'PENDIENTE' || item.order.sentAt) {
      throw new BadRequestException('Solo se pueden editar ítems de un pedido sin enviar');
    }

    if (item.status !== 'PENDIENTE') {
      throw new BadRequestException('Solo se pueden editar ítems en estado PENDIENTE');
    }

    const nextQuantity = dto.quantity ?? item.quantity;
    const nextUpsizeQuantity = dto.upsizeQuantity ?? item.upsizeQuantity;
    if (nextUpsizeQuantity > nextQuantity) {
      throw new BadRequestException('Los agrandados no pueden superar la cantidad pedida');
    }
    if (nextUpsizeQuantity > 0 && !['FRAPPE', 'BEBIDA_FRIA'].includes(item.menuItem.category)) {
      throw new BadRequestException('Solo los frappés y bebidas frías pueden agrandarse');
    }

    const nextUpsizeUnitPrice = nextUpsizeQuantity > 0 && Number(item.upsizeUnitPrice || 0) <= 0
      ? Number((await this.pricingService.getActivePricingScheme()).upsizePrice)
      : Number(item.upsizeUnitPrice || 0);

    await this.prisma.orderItem.update({
      where: { id: itemId },
      data: {
        quantity: nextQuantity,
        upsizeQuantity: nextUpsizeQuantity,
        upsizeUnitPrice: nextUpsizeUnitPrice,
        notes: dto.notes !== undefined ? dto.notes : item.notes,
      },
    });

    await this.auditService.log({
      action: 'ORDER_ITEM_UPDATED',
      entity: 'OrderItem',
      entityId: itemId,
      userId: currentUserId,
      details: {
        orderId,
        menuItemName: item.menuItem.name,
        previous: {
          quantity: item.quantity,
          upsizeQuantity: item.upsizeQuantity,
          upsizeUnitPrice: Number(item.upsizeUnitPrice || 0),
        },
        current: {
          quantity: nextQuantity,
          upsizeQuantity: nextUpsizeQuantity,
          upsizeUnitPrice: nextUpsizeUnitPrice,
          notes: dto.notes !== undefined ? dto.notes : item.notes,
        },
      },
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

    if (!canManagePendingOrder(item.order.stay.status)) {
      throw new BadRequestException('El grupo ya fue cerrado');
    }
    if (item.order.status !== 'PENDIENTE' || item.order.sentAt || item.status !== 'PENDIENTE') {
      throw new BadRequestException('Solo se pueden eliminar ítems de un pedido sin enviar');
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
    const initialOrder = await this.prisma.order.findUnique({
      where: { id: orderId }, select: { stayId: true },
    });
    if (!initialOrder) throw new NotFoundException('Pedido no encontrado');

    const { stayId, itemCount, batchNumber } = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "estadias" WHERE id = ${initialOrder.stayId} FOR UPDATE`;
      const order = await tx.order.findUnique({
        where: { id: orderId },
        include: { stay: true, items: true },
      });
      if (!order) throw new NotFoundException('Pedido no encontrado');
      if (order.stay.status !== 'ACTIVA') {
        throw new BadRequestException('La estadía ya fue cerrada');
      }
      if (order.status !== 'PENDIENTE' || order.sentAt) {
        throw new BadRequestException('Este pedido ya fue enviado a cocina');
      }
      if (order.items.length === 0) {
        throw new BadRequestException('El pedido no tiene ítems para enviar');
      }

      const sentBatchCount = await tx.order.count({
        where: { stayId: order.stayId, sentAt: { not: null } },
      });
      const batchNumber = sentBatchCount + 1;
      await tx.order.update({
        where: { id: orderId },
        data: { status: 'EN_PREPARACION', sentAt: new Date(), batchNumber },
      });
      await tx.orderItem.updateMany({
        where: { orderId, status: 'PENDIENTE' },
        data: { status: 'EN_PREPARACION' },
      });

      const nextDraft = await tx.order.findFirst({
        where: { stayId: order.stayId, status: 'PENDIENTE', sentAt: null },
      });
      if (!nextDraft) {
        await tx.order.create({
          data: {
            stayId: order.stayId,
            userId: currentUserId,
            status: 'PENDIENTE',
            batchNumber: batchNumber + 1,
          },
        });
      }
      return { stayId: order.stayId, itemCount: order.items.length, batchNumber };
    }, { timeout: 10000 });

    await this.auditService.log({
      action: 'ORDER_SENT_TO_KITCHEN',
      entity: 'Order',
      entityId: orderId,
      userId: currentUserId,
      details: { stayId, itemCount, batchNumber },
    });

    return this.getOrderById(orderId);
  }
}
