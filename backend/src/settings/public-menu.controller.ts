import { Controller, Get, Param, ParseUUIDPipe, Res, StreamableFile } from '@nestjs/common';
import type { Response } from 'express';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SettingsService } from './settings.service.js';

/**
 * Catálogo de consulta para visitantes. No comparte las rutas de configuración
 * porque estas requieren credenciales y contienen campos operativos.
 */
@ApiTags('Menú público')
@Controller('public/menu')
export class PublicMenuController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get()
  @ApiOperation({ summary: 'Consultar los productos disponibles por categoría' })
  @ApiOkResponse({ description: 'Menú visible para visitantes.', example: {
    categories: [{ name: 'Bebidas', products: [{ name: 'Limonada', description: null, imageUrl: null, price: 12 }] }],
  } })
  getMenu() {
    return this.settingsService.getPublicMenu();
  }

  @Get('images/:id')
  @ApiOperation({ summary: 'Ver la foto de un producto' })
  @ApiOkResponse({ content: { 'image/webp': { schema: { type: 'string', format: 'binary' } } } })
  async getImage(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Res({ passthrough: true }) response: Response,
  ) {
    const content = await this.settingsService.getProductPhoto(id);
    response.setHeader('Cache-Control', 'public, max-age=86400, immutable');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    return new StreamableFile(content, { type: 'image/webp', length: content.byteLength });
  }
}
