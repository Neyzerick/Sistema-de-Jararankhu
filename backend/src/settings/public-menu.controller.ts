import { Controller, Get } from '@nestjs/common';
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
}
