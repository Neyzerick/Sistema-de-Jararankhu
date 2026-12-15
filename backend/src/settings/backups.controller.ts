import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Controller, Get, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { BackupsService } from './backups.service.js';

@Controller('settings/backups')
@ApiTags('Respaldos')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMINISTRADOR')
export class BackupsController {
  constructor(private readonly backups: BackupsService) {}

  @Get()
  getStatus() {
    return this.backups.getStatus();
  }

  @Post()
  @HttpCode(HttpStatus.ACCEPTED)
  create(@CurrentUser('sub') userId: string) {
    return this.backups.create(userId);
  }
}
