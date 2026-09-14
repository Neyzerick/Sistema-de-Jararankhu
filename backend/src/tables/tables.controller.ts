import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  UseGuards,
} from '@nestjs/common';
import { TablesService } from './tables.service.js';
import { CreateTableDto } from './dto/create-table.dto.js';
import { UpdateTableDto } from './dto/update-table.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';

@Controller('tables')
@UseGuards(JwtAuthGuard, RolesGuard)
export class TablesController {
  constructor(private readonly tablesService: TablesService) {}

  @Get()
  @Roles('ADMINISTRADOR', 'CAJERO', 'MESERO')
  findAll() {
    return this.tablesService.findAll();
  }

  @Get(':id')
  @Roles('ADMINISTRADOR', 'CAJERO', 'MESERO')
  findOne(@Param('id') id: string) {
    return this.tablesService.findOne(id);
  }

  @Post()
  @Roles('ADMINISTRADOR')
  create(
    @Body() createTableDto: CreateTableDto,
    @CurrentUser('sub') currentUserId: string,
  ) {
    return this.tablesService.create(createTableDto, currentUserId);
  }

  @Patch(':id')
  @Roles('ADMINISTRADOR')
  update(
    @Param('id') id: string,
    @Body() updateTableDto: UpdateTableDto,
    @CurrentUser('sub') currentUserId: string,
  ) {
    return this.tablesService.update(id, updateTableDto, currentUserId);
  }

  @Delete(':id')
  @Roles('ADMINISTRADOR')
  remove(
    @Param('id') id: string,
    @CurrentUser('sub') currentUserId: string,
  ) {
    return this.tablesService.remove(id, currentUserId);
  }
}
