import { Module } from '@nestjs/common';
import { OrdersService } from './orders.service.js';
import { OrderFulfillmentService } from './order-fulfillment.service.js';
import { OrdersController } from './orders.controller.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { AuditModule } from '../audit/audit.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { SettingsModule } from '../settings/settings.module.js';

@Module({
  imports: [PrismaModule, AuditModule, AuthModule, SettingsModule],
  controllers: [OrdersController],
  providers: [OrdersService, OrderFulfillmentService],
  exports: [OrdersService],
})
export class OrdersModule {}

