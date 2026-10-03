import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  UseGuards,
} from '@nestjs/common';
import { OrdersService } from './orders.service.js';
import { AddOrderItemDto } from './dto/add-order-item.dto.js';
import { UpdateOrderItemDto } from './dto/update-order-item.dto.js';
import { UpdateOrderNotesDto } from './dto/update-order-notes.dto.js';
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

  // ─── PEDIDO DE UNA ESTADÍA ────────────────────────────────────────────────

  /**
   * GET o crea el pedido de la estadía indicada.
   * El mesero llama esto al abrir la pantalla de pedido de un grupo.
   */
  @Post('stay/:stayId')
  @Roles('ADMINISTRADOR', 'CAJERO', 'MESERO')
  getOrCreateOrder(
    @Param('stayId') stayId: string,
    @CurrentUser('sub') userId: string,
  ) {
    return this.ordersService.getOrCreateOrder(stayId, userId);
  }

  @Get(':orderId')
  @Roles('ADMINISTRADOR', 'CAJERO', 'MESERO', 'COCINERO')
  getOrder(@Param('orderId') orderId: string) {
    return this.ordersService.getOrderById(orderId);
  }

  // ─── ÍTEMS ────────────────────────────────────────────────────────────────

  @Post(':orderId/items')
  @Roles('ADMINISTRADOR', 'CAJERO', 'MESERO')
  addItem(
    @Param('orderId') orderId: string,
    @Body() dto: AddOrderItemDto,
    @CurrentUser('sub') userId: string,
  ) {
    return this.ordersService.addItem(orderId, dto, userId);
  }

  @Patch(':orderId/items/:itemId')
  @Roles('ADMINISTRADOR', 'CAJERO', 'MESERO')
  updateItem(
    @Param('orderId') orderId: string,
    @Param('itemId') itemId: string,
    @Body() dto: UpdateOrderItemDto,
    @CurrentUser('sub') userId: string,
  ) {
    return this.ordersService.updateItem(orderId, itemId, dto, userId);
  }

  @Delete(':orderId/items/:itemId')
  @Roles('ADMINISTRADOR', 'CAJERO', 'MESERO')
  removeItem(
    @Param('orderId') orderId: string,
    @Param('itemId') itemId: string,
    @CurrentUser('sub') userId: string,
  ) {
    return this.ordersService.removeItem(orderId, itemId, userId);
  }

  @Patch(':orderId/notes')
  @Roles('ADMINISTRADOR', 'CAJERO', 'MESERO')
  updateNotes(
    @Param('orderId') orderId: string,
    @Body() dto: UpdateOrderNotesDto,
    @CurrentUser('sub') userId: string,
  ) {
    return this.ordersService.updateNotes(orderId, dto, userId);
  }

  @Post(':orderId/send-to-kitchen')
  @Roles('ADMINISTRADOR', 'CAJERO', 'MESERO')
  sendToKitchen(
    @Param('orderId') orderId: string,
    @CurrentUser('sub') userId: string,
  ) {
    return this.ordersService.sendToKitchen(orderId, userId);
  }
}
