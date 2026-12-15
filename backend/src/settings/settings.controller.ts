import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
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
  UploadedFile,
} from '@nestjs/common';
import { SettingsService } from './settings.service.js';
import { CreateMenuItemDto, ReorderCatalogDto, UpdateMenuItemDto } from './dto/catalog.dto.js';
import { CreatePricingSchemeDto } from './dto/pricing.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { CatalogPhotoUpload, type CatalogImageFile } from './catalog-product-photo.js';

@Controller('settings')
@ApiTags('Configuración')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  // ─── CATÁLOGO ─────────────────────────────────────────────────────────────

  @Get('catalog')
  @ApiQuery({ name: 'search', required: false, type: String })
  @ApiQuery({ name: 'category', required: false, type: String })
  @ApiQuery({ name: 'type', required: false, enum: ['all', 'complimentary', 'additional', 'yapa'] })
  @ApiQuery({ name: 'includeArchived', required: false, enum: ['true', 'false', '1', '0'] })
  @Roles('ADMINISTRADOR')
  getCatalog(
    @Query('search') search?: string,
    @Query('category') category?: string,
    @Query('type') type?: 'all' | 'complimentary' | 'additional' | 'yapa',
    @Query('includeArchived') includeArchived?: string,
  ) {
    return this.settingsService.consultarCatalogo({
      search,
      category,
      type,
      includeArchived: includeArchived === 'true' || includeArchived === '1',
    });
  }


  @Post('catalog')
  @ApiOperation({ summary: 'Crear un producto', description: 'Envía el producto como JSON. Para incluir una foto, usa multipart/form-data con el JSON en el campo product y el archivo en image.' })
  @Roles('ADMINISTRADOR')
  @CatalogPhotoUpload()
  createMenuItem(
    @Body() dto: CreateMenuItemDto,
    @CurrentUser('sub') userId: string,
    @UploadedFile() file?: CatalogImageFile,
  ) {
    return this.settingsService.crearProducto(dto, userId, file);
  }

  @Patch('catalog/order')
  @Roles('ADMINISTRADOR')
  reorderMenu(
    @Body() dto: ReorderCatalogDto,
    @CurrentUser('sub') userId: string,
  ) {
    return this.settingsService.reorderMenu(dto, userId);
  }

  @Patch('catalog/:id')
  @ApiOperation({ summary: 'Editar un producto', description: 'Envía los cambios como JSON. Para reemplazar la foto, usa multipart/form-data con el JSON en product y el archivo en image.' })
  @Roles('ADMINISTRADOR')
  @CatalogPhotoUpload()
  updateMenuItem(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateMenuItemDto,
    @CurrentUser('sub') userId: string,
    @UploadedFile() file?: CatalogImageFile,
  ) {
    return this.settingsService.editarProducto(id, dto, userId, file);
  }

  @Patch('catalog/:id/archive')
  @Roles('ADMINISTRADOR')
  archiveMenuItem(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser('sub') userId: string,
  ) {
    return this.settingsService.archivarProducto(id, userId);
  }

  @Patch('catalog/:id/unarchive')
  @Roles('ADMINISTRADOR')
  unarchiveMenuItem(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser('sub') userId: string,
  ) {
    return this.settingsService.desarchivarProducto(id, userId);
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
