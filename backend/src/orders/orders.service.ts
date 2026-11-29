import { isExternalSale, paidExternalSaleAwaitingDelivery } from '../stays/external-sale.js';
import { dispatchOrder } from './dispatch-order.js';
import type { Prisma } from '@prisma/client';
import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { AddOrderItemDto } from './dto/add-order-item.dto.js';
import { UpdateOrderItemDto } from './dto/update-order-item.dto.js';
import { PricingService } from '../settings/pricing.service.js';
import { selectYapa, yapaSlots } from './yapa.js';

const ORDER_ITEM_INCLUDE = {
  menuItem: true,
} as const;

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
    include: ORDER_ITEM_INCLUDE,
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
      where: { isAvailable: true, isArchived: false },
      include: { menuCategory: { select: { name: true } } },
      orderBy: [{ complimentaryOrder: 'asc' }, { additionalOrder: 'asc' }, { id: 'asc' }],
    });
  }

  // ─── PEDIDOS ──────────────────────────────────────────────────────────────

  /**
   * Lista las estadías activas con el estado de sus pedidos (si existen).
   * Esta es la vista principal del mesero.
   */
  async getActiveGroupsWithOrders() {
    const activeStays = await this.prisma.stay.findMany({
      where: { OR: [{ status: { in: ['PENDIENTE', 'ACTIVA'] }, paymentStatus: { not: 'PAGADO' } }, paidExternalSaleAwaitingDelivery] },
      include: {
        user: { select: { id: true, username: true } },
        members: {
          where: { status: 'ACTIVO', paymentStatus: { not: 'PAGADO' } },
          select: { id: true, startTime: true },
          orderBy: { createdAt: 'asc' },
        },
        orders: {
          include: {
            user: { select: { id: true, username: true } },
            items: {
              include: ORDER_ITEM_INCLUDE,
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
        .filter((i) => i.isComplimentary && !i.yapaMemberId)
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
        paymentStatus: stay.paymentStatus,
        notes: stay.notes,
        attendedBy: stay.user,
        orders: stay.orders,
        // Para compatibilidad: expone el batch activo como 'order'
        order: currentBatch,
        yapaMembers: stay.status === 'ACTIVA' && !isExternalSale(stay) && stay.yapaThresholds.length > 0
          ? stay.members.map(({ id, startTime }) => ({
            id, slots: yapaSlots(stay.yapaThresholds, stay.startTime, startTime),
          }))
          : [],
        pendingComplimentary: !isExternalSale(stay) && complimentaryCount < stay.peopleCount,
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

  private async validarCupoCortesias(
    tx: Prisma.TransactionClient,
    estadia: { id: string; peopleCount: number; requestedHours?: number; notes?: string | null },
    unidadesNuevas: number,
  ) {
    if (isExternalSale(estadia)) {
      throw new BadRequestException('Las ventas externas solo admiten productos de la sección Adicional');
    }
    const total = await tx.orderItem.aggregate({
      where: { order: { stayId: estadia.id }, isComplimentary: true, yapaMemberId: null },
      _sum: { quantity: true },
    });
    if ((total._sum.quantity ?? 0) + unidadesNuevas > estadia.peopleCount) {
      throw new BadRequestException(
        `Solo se permiten ${estadia.peopleCount} bebidas de cortesía para este grupo (${estadia.peopleCount} personas)`,
      );
    }
  }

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
    if (dto.yapa) return this.addYapa(orderId, order.stayId, dto, currentUserId);

    // Verificar que el ítem del menú existe
    const menuItem = await this.prisma.menuItem.findUnique({
      where: { id: dto.menuItemId },
    });

    if (!menuItem) throw new NotFoundException('Ítem del menú no encontrado');
    if (!menuItem.isAvailable || menuItem.isArchived) {
      throw new BadRequestException(`"${menuItem.name}" no está disponible actualmente`);
    }

    const quantity = dto.quantity ?? 1;
    const upsizeQuantity = dto.upsizeQuantity ?? 0;
    const isComplimentary = dto.isComplimentary ?? false;
    if (isComplimentary ? !menuItem.isComplimentary : !menuItem.isAdditional) {
      throw new BadRequestException('El producto no está habilitado en esa sección');
    }
    const unitPrice = isComplimentary ? 0 : menuItem.price ?? 0;

    if (upsizeQuantity > quantity) {
      throw new BadRequestException('Los agrandados no pueden superar la cantidad pedida');
    }

    if (upsizeQuantity > 0 && !isComplimentary) {
      throw new BadRequestException('Solo se pueden agrandar bebidas pedidas como cortesía');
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
        await this.validarCupoCortesias(tx, currentOrder.stay, quantity);
      }

      // Una línea pendiente representa un producto homogéneo.
      const existingItem = await tx.orderItem.findFirst({
        where: {
          orderId,
          menuItemId: dto.menuItemId,
          isComplimentary,
          yapaMemberId: null,
          unitPrice,
          destination: menuItem.destination,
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
            unitPrice,
            destination: menuItem.destination,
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
        unitPrice: Number(item.unitPrice),
        destination: item.destination,
        isComplimentary,
      },
    });

    return this.getOrderById(orderId);
  }

  private async addYapa(orderId: string, stayId: string, dto: AddOrderItemDto, userId: string) {
    if ((dto.quantity ?? 1) !== 1 || dto.upsizeQuantity || dto.isComplimentary) {
      throw new BadRequestException('Cada Yapita se pide como una unidad sin agrandar');
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "estadias" WHERE id = ${stayId} FOR UPDATE`;
      const order = await tx.order.findUnique({ where: { id: orderId }, include: { stay: true } });
      if (!order || order.status !== 'PENDIENTE' || order.sentAt ||
        order.stay.status !== 'ACTIVA' || isExternalSale(order.stay)) {
        throw new BadRequestException('La Yapita está disponible en pedidos sin enviar de estadías activas en sala');
      }
      const members = await tx.stayMember.findMany({
        where: { stayId, status: 'ACTIVO', paymentStatus: { not: 'PAGADO' } },
        select: { id: true, startTime: true },
      });

      await tx.$queryRaw`SELECT id FROM "items_menu" WHERE id = ${dto.menuItemId} FOR SHARE`;
      const product = await tx.menuItem.findUnique({ where: { id: dto.menuItemId } });
      if (!product?.isYapa || !product.isAvailable || product.isArchived) {
        throw new BadRequestException('El producto no está disponible en Yapa');
      }
      const redeemed = await tx.orderItem.findMany({
        where: { yapaMemberId: { in: members.map(({ id }) => id) } },
        select: { yapaMemberId: true, yapaAfterMinutes: true },
      });
      const slot = selectYapa(order.stay.yapaThresholds, order.stay.startTime, members, redeemed, new Date());
      if (!slot) throw new BadRequestException('Este grupo todavía no tiene una Yapita disponible');
      const memberId = slot.memberId;

      const item = await tx.orderItem.create({
        data: {
          orderId, menuItemId: product.id, destination: product.destination, isComplimentary: true,
          yapaMemberId: memberId, yapaAfterMinutes: slot.afterMinutes, notes: dto.notes,
        },
      });
      await this.auditService.log({
        action: 'YAPA_RESERVADA', entity: 'OrderItem', entityId: item.id, userId,
        details: { orderId, stayId, memberId, afterMinutes: slot.afterMinutes, menuItemId: product.id, unitPrice: 0 },
      }, tx);
    }, { timeout: 10000 });
    return this.getOrderById(orderId);
  }

  async updateItem(
    orderId: string,
    itemId: string,
    dto: UpdateOrderItemDto,
    currentUserId: string,
  ) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId }, select: { stayId: true },
    });
    if (!order) throw new NotFoundException('Ítem no encontrado en este pedido');

    await this.prisma.$transaction(async (tx) => {
      // Altas, ediciones y envío a cocina comparten el bloqueo por estadía.
      await tx.$queryRaw`SELECT id FROM "estadias" WHERE id = ${order.stayId} FOR UPDATE`;
      const item = await tx.orderItem.findUnique({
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
      if (item.yapaMemberId && (nextQuantity !== 1 || nextUpsizeQuantity !== 0)) {
        throw new BadRequestException('Cada Yapita se pide como una unidad sin agrandar');
      }
      if (nextUpsizeQuantity > nextQuantity) {
        throw new BadRequestException('Los agrandados no pueden superar la cantidad pedida');
      }
      if (!item.isComplimentary && nextUpsizeQuantity > item.upsizeQuantity) {
        throw new BadRequestException('Solo se pueden agrandar bebidas pedidas como cortesía');
      }
      if (nextUpsizeQuantity > 0 && !['FRAPPE', 'BEBIDA_FRIA'].includes(item.menuItem.category)) {
        throw new BadRequestException('Solo los frappés y bebidas frías pueden agrandarse');
      }

      if (item.isComplimentary && nextQuantity > item.quantity) {
        await this.validarCupoCortesias(tx, item.order.stay, nextQuantity - item.quantity);
      }

      const nextUpsizeUnitPrice = nextUpsizeQuantity > 0 && Number(item.upsizeUnitPrice || 0) <= 0
        ? Number((await this.pricingService.getActivePricingScheme(tx)).upsizePrice)
        : Number(item.upsizeUnitPrice || 0);

      await tx.orderItem.update({
        where: { id: itemId },
        data: {
          quantity: nextQuantity,
          upsizeQuantity: nextUpsizeQuantity,
          upsizeUnitPrice: nextUpsizeUnitPrice,
          notes: dto.notes !== undefined ? dto.notes : item.notes,
        },
      });

      await tx.auditLog.create({
        data: {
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
        },
      });
    }, { timeout: 10000 });

    return this.getOrderById(orderId);
  }

  async removeItem(orderId: string, itemId: string, currentUserId: string) {
    const order = await this.prisma.order.findUnique({ where: { id: orderId }, select: { stayId: true } });
    if (!order) throw new NotFoundException('Ítem no encontrado en este pedido');

    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "estadias" WHERE id = ${order.stayId} FOR UPDATE`;
      const item = await tx.orderItem.findUnique({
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

      await tx.orderItem.delete({ where: { id: itemId } });
      await this.auditService.log({
        action: item.yapaMemberId ? 'YAPA_LIBERADA' : 'ORDER_ITEM_REMOVED',
        entity: 'OrderItem',
        entityId: itemId,
        userId: currentUserId,
        details: {
          orderId, menuItemName: item.menuItem.name,
          ...(item.yapaMemberId && { memberId: item.yapaMemberId, afterMinutes: item.yapaAfterMinutes }),
        },
      }, tx);
    }, { timeout: 10000 });

    return this.getOrderById(orderId);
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
      await dispatchOrder(tx, order, new Date(), batchNumber);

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
