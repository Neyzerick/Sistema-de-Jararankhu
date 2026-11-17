import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Delete,
  Param,
  UseGuards,
  ParseUUIDPipe,
} from '@nestjs/common';
import { UsersService } from './users.service.js';
import { CreateUserDto } from './dto/create-user.dto.js';
import { AssignRolesDto } from './dto/assign-roles.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';

@Controller('users')
@UseGuards(JwtAuthGuard, RolesGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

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


  @Get(':id')
  @Roles('ADMINISTRADOR')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.usersService.findOne(id);
  }


  @Patch(':id/toggle-active')
  @Roles('ADMINISTRADOR')
  toggleActive(
    @Param('id') id: string,
    @CurrentUser('sub') currentUserId: string,
  ) {
    return this.usersService.toggleActive(id, currentUserId);
  }

  @Patch(':id/roles')
  @Roles('ADMINISTRADOR')
  assignRoles(
    @Param('id') id: string,
    @Body() assignRolesDto: AssignRolesDto,
    @CurrentUser('sub') currentUserId: string,
  ) {
    return this.usersService.assignRoles(id, assignRolesDto, currentUserId);
  }

  /** Restablecer contraseña por admin: genera temporal + activa mustChangePassword */
  @Post(':id/reset-password')
  @Roles('ADMINISTRADOR')
  resetPassword(
    @Param('id') id: string,
    @CurrentUser('sub') currentUserId: string,
  ) {
    return this.usersService.resetAccessByAdmin(id, currentUserId);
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
