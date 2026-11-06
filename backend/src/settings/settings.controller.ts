import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  Query,
  ParseIntPipe,
  UseGuards,
} from '@nestjs/common';
import { SettingsService } from './settings.service.js';
import { CreateMenuItemDto, UpdateMenuItemDto } from './dto/catalog.dto.js';
import { CreatePricingSchemeDto } from './dto/pricing.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { MenuCategory } from '@prisma/client';

@Controller('settings')
@UseGuards(JwtAuthGuard, RolesGuard)
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  // ─── CATÁLOGO ─────────────────────────────────────────────────────────────

  @Get('catalog')
  @Roles('ADMINISTRADOR')
  getCatalog(
    @Query('search') search?: string,
    @Query('category') category?: MenuCategory,
    @Query('type') type?: 'all' | 'complimentary' | 'additional',
    @Query('includeArchived') includeArchived?: string,
  ) {
    return this.settingsService.getCatalog({
      search,
      category,
      type,
      includeArchived: includeArchived === 'true' || includeArchived === '1',
    });
  }

  @Get('catalog/categories')
  @Roles('ADMINISTRADOR')
  getCatalogCategories() {
    return this.settingsService.getCatalogCategories();
  }

  @Post('catalog')
  @Roles('ADMINISTRADOR')
  createMenuItem(
    @Body() dto: CreateMenuItemDto,
    @CurrentUser('sub') userId: string,
  ) {
    return this.settingsService.createMenuItem(dto, userId);
  }

  @Patch('catalog/:id')
  @Roles('ADMINISTRADOR')
  updateMenuItem(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateMenuItemDto,
    @CurrentUser('sub') userId: string,
  ) {
    return this.settingsService.updateMenuItem(id, dto, userId);
  }

  @Patch('catalog/:id/toggle-active')
  @Roles('ADMINISTRADOR')
  toggleActiveMenuItem(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser('sub') userId: string,
  ) {
    return this.settingsService.toggleActiveMenuItem(id, userId);
  }

  @Patch('catalog/:id/archive')
  @Roles('ADMINISTRADOR')
  archiveMenuItem(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser('sub') userId: string,
  ) {
    return this.settingsService.archiveMenuItem(id, userId);
  }

  @Patch('catalog/:id/unarchive')
  @Roles('ADMINISTRADOR')
  unarchiveMenuItem(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser('sub') userId: string,
  ) {
    return this.settingsService.unarchiveMenuItem(id, userId);
  }

  @Delete('catalog/:id')
  @Roles('ADMINISTRADOR')
  deleteMenuItem(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser('sub') userId: string,
  ) {
    return this.settingsService.deleteMenuItem(id, userId);
  }

  // ─── TARIFARIOS ───────────────────────────────────────────────────────────

  @Get('pricing')
  @Roles('ADMINISTRADOR')
  getPricingSchemes() {
    return this.settingsService.getPricingSchemes();
  }

  @Get('pricing/active')
  @Roles('ADMINISTRADOR', 'CAJERO', 'MESERO')
  getActivePricingScheme() {
    return this.settingsService.getActivePricingScheme();
  }

  @Post('pricing')
  @Roles('ADMINISTRADOR')
  createPricingScheme(
    @Body() dto: CreatePricingSchemeDto,
    @CurrentUser('sub') userId: string,
  ) {
    return this.settingsService.createPricingScheme(dto, userId);
  }

  @Post('pricing/:id/activate')
  @Roles('ADMINISTRADOR')
  activatePricingScheme(
    @Param('id') id: string,
    @CurrentUser('sub') userId: string,
  ) {
    return this.settingsService.activatePricingScheme(id, userId);
  }

  @Delete('pricing/:id')
  @Roles('ADMINISTRADOR')
  deletePricingScheme(
    @Param('id') id: string,
    @CurrentUser('sub') userId: string,
  ) {
    return this.settingsService.deletePricingScheme(id, userId);
  }
}
