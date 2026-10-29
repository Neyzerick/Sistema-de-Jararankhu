import {
  Controller,
  Get,
  Post,
  Body,
  Query,
  UseGuards,
  DefaultValuePipe,
  ParseIntPipe,
} from '@nestjs/common';
import { PaymentsService } from './payments.service.js';
import { CreatePaymentDto } from './dto/create-payment.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';

@Controller('payments')
@UseGuards(JwtAuthGuard, RolesGuard)
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Post()
  @Roles('ADMINISTRADOR', 'CAJERO')
  processPayment(
    @Body() dto: CreatePaymentDto,
    @CurrentUser('sub') currentUserId: string,
  ) {
    return this.paymentsService.processPayment(dto, currentUserId);
  }

  @Get('pending')
  @Roles('ADMINISTRADOR', 'CAJERO', 'MESERO')
  getPendingStays() {
    return this.paymentsService.getPendingStays();
  }

  @Get('history')
  @Roles('ADMINISTRADOR', 'CAJERO')
  getPaymentsHistory(
    @Query('limit', new DefaultValuePipe(50), ParseIntPipe) limit?: number,
    @Query('offset', new DefaultValuePipe(0), ParseIntPipe) offset?: number,
  ) {
    return this.paymentsService.getPaymentsHistory(limit, offset);
  }
}
