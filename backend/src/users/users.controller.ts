import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import {
  Controller,
  Get,
  Post,
  Body,
  Header,
  Patch,
  Delete,
  Param,
  Query,
  UseGuards,
  ParseUUIDPipe,
} from '@nestjs/common';
import { UsersService } from './users.service.js';
import { CreateUserDto } from './dto/create-user.dto.js';
import { UpdateUserDto } from './dto/update-user.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { AuditService } from '../audit/audit.service.js';

@Controller('users')
@ApiTags('Usuarios')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
export class UsersController {
  constructor(
    private readonly usersService: UsersService,
    private readonly auditService: AuditService,
  ) {}

  @Post()
  @Roles('ADMINISTRADOR')
  create(
    @Body() createUserDto: CreateUserDto,
    @CurrentUser('sub') currentUserId: string,
  ) {
    return this.usersService.create(createUserDto, currentUserId);
  }

  @Get()
  @Roles('ADMINISTRADOR')
  findAll() {
    return this.usersService.findAll();
  }

  @Get('access-logs')
  @Roles('ADMINISTRADOR')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Consultar ingresos y cierres de sesión' })
  @ApiQuery({ name: 'cursor', required: false, description: 'Cursor de la página anterior' })
  findAccessLogs(@Query('cursor', new ParseUUIDPipe({ optional: true })) cursor?: string) {
    return this.auditService.consultarRegistroDeAccesos(cursor);
  }

  @Get(':id')
  @Roles('ADMINISTRADOR')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.usersService.findOne(id);
  }


  @Patch(':id/profile')
  @Roles('ADMINISTRADOR')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() updateUserDto: UpdateUserDto,
    @CurrentUser('sub') currentUserId: string,
  ) {
    return this.usersService.update(id, updateUserDto, currentUserId);
  }

  @Patch(':id/toggle-active')
  @Roles('ADMINISTRADOR')
  toggleActive(
    @Param('id') id: string,
    @CurrentUser('sub') currentUserId: string,
  ) {
    return this.usersService.toggleActive(id, currentUserId);
  }

  /** Restablecer contraseña por admin: genera temporal + activa mustChangePassword */
  @Post(':id/reset-password')
  @Roles('ADMINISTRADOR')
  resetPassword(
    @Param('id') id: string,
    @CurrentUser('sub') currentUserId: string,
  ) {
    return this.usersService.restablecerAccesoPorAdmin(id, currentUserId);
  }


  @Delete(':id')
  @Roles('ADMINISTRADOR')
  remove(
    @Param('id') id: string,
    @CurrentUser('sub') currentUserId: string,
  ) {
    return this.usersService.remove(id, currentUserId);
  }
}
