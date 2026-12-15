import { ApiBearerAuth, ApiQuery, ApiTags } from '@nestjs/swagger';
import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  BadRequestException,
  Param,
  Query,
  UseGuards,
  DefaultValuePipe,
  ParseIntPipe,
  ParseUUIDPipe,
} from '@nestjs/common';
import { PaymentsService } from './payments.service.js';
import { CreatePaymentDto } from './dto/create-payment.dto.js';
import { CreateCheckoutDto, RefreshCheckoutDto } from './dto/create-checkout.dto.js';
import { UpdatePaymentMethodDto } from './dto/update-payment-method.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';

@Controller('payments')
@ApiTags('Pagos')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Post()
  @Roles('ADMINISTRADOR', 'CAJERO')
  processPayment(
    @Body() dto: CreatePaymentDto,
    @CurrentUser('sub') currentUserId: string,
  ) {
    if (!dto.checkoutToken && (dto.stayId || dto.stayMemberId || dto.stayMemberIds?.length || dto.orderItems?.length || dto.orderItemIds?.length)) {
      throw new BadRequestException('Abre el cobro desde Caja para fijar el importe antes de confirmar');
    }
    return this.paymentsService.processPayment(dto, currentUserId);
  }

  @Post('checkouts')
  @Roles('ADMINISTRADOR', 'CAJERO')
  openCheckout(@Body() dto: CreateCheckoutDto, @CurrentUser('sub') userId: string) {
    return this.paymentsService.openCheckout(dto, userId);
  }

  @Post('checkouts/refresh')
  @Roles('ADMINISTRADOR', 'CAJERO')
  refreshCheckout(@Body() dto: RefreshCheckoutDto, @CurrentUser('sub') userId: string) {
    return this.paymentsService.refreshCheckout(dto.checkoutToken, userId);
  }

  @Get('pending')
  @Roles('ADMINISTRADOR', 'CAJERO', 'MESERO')
  getPendingStays() {
    return this.paymentsService.getPendingStays();
  }

  @Get('history')
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  @ApiQuery({ name: 'date', required: false, type: String })
  @ApiQuery({ name: 'shiftType', required: false, type: String })
  @Roles('ADMINISTRADOR', 'CAJERO')
  getPaymentsHistory(
    @Query('limit', new DefaultValuePipe(50), ParseIntPipe) limit?: number,
    @Query('offset', new DefaultValuePipe(0), ParseIntPipe) offset?: number,
    @Query('date') date?: string,
    @Query('shiftType') shiftType?: string,
    @CurrentUser('roles') roles: string[] = [],
  ) {
    const isAdmin = Array.isArray(roles) && roles.includes('ADMINISTRADOR');
    return this.paymentsService.getPaymentsHistory(limit, offset, { date, shiftType }, isAdmin);
  }

  @Patch(':id/method')
  @Roles('ADMINISTRADOR', 'CAJERO')
  updatePaymentMethod(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePaymentMethodDto,
    @CurrentUser('sub') currentUserId: string,
  ) {
    return this.paymentsService.updatePaymentMethod(id, dto, currentUserId);
  }
}
