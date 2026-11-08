import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  ParseUUIDPipe,
} from '@nestjs/common';
import { OrdersService } from './orders.service.js';
import { AddOrderItemDto } from './dto/add-order-item.dto.js';
import { UpdateOrderItemDto } from './dto/update-order-item.dto.js';
import { UpdateOrderNotesDto } from './dto/update-order-notes.dto.js';
import { BatchReadyItemsDto } from './dto/batch-ready-items.dto.js';
import { UpdateItemStatusDto } from './dto/update-item-status.dto.js';
import { UpdateItemFulfillmentDto } from './dto/update-item-fulfillment.dto.js';
import { KitchenQueryDto } from './dto/kitchen-query.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';

@Controller('orders')
@UseGuards(JwtAuthGuard, RolesGuard)
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  // ─── MENÚ ─────────────────────────────────────────────────────────────────

  @Get('menu')
  @Roles('ADMINISTRADOR', 'CAJERO', 'MESERO', 'COCINERO')
  getMenu() {
    return this.ordersService.getMenuItems();
  }

  // ─── VISTA PRINCIPAL MESERO ───────────────────────────────────────────────

  @Get('active-groups')
  @Roles('ADMINISTRADOR', 'CAJERO', 'MESERO', 'COCINERO')
  getActiveGroups() {
    return this.ordersService.getActiveGroupsWithOrders();
  }

  // ─── VISTA COCINA (CHEF) ──────────────────────────────────────────────────

  @Get('kitchen')
  @Roles('ADMINISTRADOR', 'COCINERO', 'MESERO', 'CAJERO')
  getKitchenOrders(@Query() query: KitchenQueryDto) {
    return this.ordersService.getKitchenOrders(query.status);
  }

  // ─── PEDIDO DE UNA ESTADÍA ────────────────────────────────────────────────

  /**
   * Obtiene o crea el batch PENDIENTE (no enviado) de la estadía indicada.
   * El mesero llama esto al abrir la pantalla de pedido de un grupo.
   */
  @Post('stay/:stayId')
  @Roles('ADMINISTRADOR', 'CAJERO', 'MESERO')
  getOrCreateOrder(
    @Param('stayId', ParseUUIDPipe) stayId: string,
    @CurrentUser('sub') userId: string,
  ) {
    return this.ordersService.getOrCreateOrder(stayId, userId);
  }

  @Get(':orderId')
  @Roles('ADMINISTRADOR', 'CAJERO', 'MESERO', 'COCINERO')
  getOrder(@Param('orderId', ParseUUIDPipe) orderId: string) {
    return this.ordersService.getOrderById(orderId);
  }

  // ─── ÍTEMS ────────────────────────────────────────────────────────────────

  /**
   * El Chef confirma que los ítems seleccionados están listos (multi-select).
   * Body: { itemIds: string[] }
   * NOTA CRÍTICA: Esta ruta DEBE registrarse ANTES de ':orderId/items/:itemId'
   * para que ':itemId' no intercepte 'batch-ready'.
   */
  @Patch(':orderId/items/batch-ready')
  @Roles('ADMINISTRADOR', 'COCINERO', 'MESERO', 'CAJERO')
  markItemsBatchReady(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body() dto: BatchReadyItemsDto,
    @CurrentUser('sub') userId: string,
  ) {
    return this.ordersService.markItemsBatchReady(orderId, dto.itemIds, userId);
  }

  @Post(':orderId/items')
  @Roles('ADMINISTRADOR', 'CAJERO', 'MESERO')
  addItem(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body() dto: AddOrderItemDto,
    @CurrentUser('sub') userId: string,
  ) {
    return this.ordersService.addItem(orderId, dto, userId);
  }

  @Patch(':orderId/items/:itemId')
  @Roles('ADMINISTRADOR', 'CAJERO', 'MESERO')
  updateItem(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() dto: UpdateOrderItemDto,
    @CurrentUser('sub') userId: string,
  ) {
    return this.ordersService.updateItem(orderId, itemId, dto, userId);
  }

  @Patch(':orderId/items/:itemId/fulfillment')
  @Roles('ADMINISTRADOR', 'COCINERO', 'MESERO')
  updateItemFulfillment(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() dto: UpdateItemFulfillmentDto,
    @CurrentUser('sub') userId: string,
  ) {
    return this.ordersService.updateItemFulfillment(orderId, itemId, dto, userId);
  }

  @Delete(':orderId/items/:itemId')
  @Roles('ADMINISTRADOR', 'CAJERO', 'MESERO')
  removeItem(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @CurrentUser('sub') userId: string,
  ) {
    return this.ordersService.removeItem(orderId, itemId, userId);
  }

  @Patch(':orderId/notes')
  @Roles('ADMINISTRADOR', 'CAJERO', 'MESERO')
  updateNotes(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body() dto: UpdateOrderNotesDto,
    @CurrentUser('sub') userId: string,
  ) {
    return this.ordersService.updateNotes(orderId, dto, userId);
  }

  @Post(':orderId/send-to-kitchen')
  @Roles('ADMINISTRADOR', 'CAJERO', 'MESERO')
  sendToKitchen(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @CurrentUser('sub') userId: string,
  ) {
    return this.ordersService.sendToKitchen(orderId, userId);
  }

  // ─── ACCIONES DE PREPARACIÓN (CHEF) Y ENTREGA (MESERO) ────────────────────

  /**
   * El Chef marca todos los ítems del pedido como Preparado / Listo.
   */
  @Post(':orderId/ready')
  @Roles('ADMINISTRADOR', 'COCINERO', 'MESERO', 'CAJERO')
  markReady(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @CurrentUser('sub') userId: string,
  ) {
    return this.ordersService.markOrderReady(orderId, userId);
  }

  /**
   * El Mesero confirma la entrega del pedido a la mesa del grupo.
   */
  @Post(':orderId/deliver')
  @Roles('ADMINISTRADOR', 'MESERO', 'CAJERO', 'COCINERO')
  markDeliver(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @CurrentUser('sub') userId: string,
  ) {
    return this.ordersService.markOrderDelivered(orderId, userId);
  }

  /**
   * Actualizar el estado de un ítem particular del pedido.
   */
  @Patch(':orderId/items/:itemId/status')
  @Roles('ADMINISTRADOR', 'COCINERO', 'MESERO')
  updateItemStatus(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() dto: UpdateItemStatusDto,
    @CurrentUser('sub') userId: string,
  ) {
    return this.ordersService.updateItemStatus(orderId, itemId, dto.status, userId);
  }
}
