import { Module } from '@nestjs/common';
import { SettingsService } from './settings.service.js';
import { PricingService } from './pricing.service.js';
import { SettingsController } from './settings.controller.js';
import { MenuCategoriesController } from './menu-categories.controller.js';
import { PublicMenuController } from './public-menu.controller.js';
import { MenuCategoriesService } from './menu-categories.service.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { AuditModule } from '../audit/audit.module.js';
import { AuthModule } from '../auth/auth.module.js';

@Module({
  imports: [PrismaModule, AuditModule, AuthModule],
  controllers: [SettingsController, MenuCategoriesController, PublicMenuController],
  providers: [SettingsService, PricingService, MenuCategoriesService],
  exports: [SettingsService, PricingService],
})
export class SettingsModule {}
