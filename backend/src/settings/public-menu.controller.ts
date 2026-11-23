import { Controller, Get, Param, ParseUUIDPipe, Res, StreamableFile } from '@nestjs/common';
import type { Response } from 'express';
import { SettingsService } from './settings.service.js';

/**
 * Catálogo de consulta para visitantes. No comparte las rutas de configuración
 * porque estas requieren credenciales y contienen campos operativos.
 */
@Controller('public/menu')
export class PublicMenuController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get()
  getMenu() {
    return this.settingsService.getPublicMenu();
  }

  @Get('images/:id')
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
