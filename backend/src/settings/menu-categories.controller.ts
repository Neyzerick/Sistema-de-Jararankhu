import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { ArchiveMenuCategoryDto, SaveMenuCategoryDto } from './dto/category.dto.js';
import { MenuCategoriesService } from './menu-categories.service.js';

@Controller('settings/categories')
@ApiTags('Categorías del menú')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMINISTRADOR')
export class MenuCategoriesController {
  constructor(private readonly categories: MenuCategoriesService) {}

  @Get()
  list() {
    return this.categories.list();
  }

  @Post()
  create(@Body() dto: SaveMenuCategoryDto, @CurrentUser('sub') userId: string) {
    return this.categories.save(dto.name, userId);
  }

  @Patch(':id')
  rename(@Param('id') id: string, @Body() dto: SaveMenuCategoryDto, @CurrentUser('sub') userId: string) {
    return this.categories.save(dto.name, userId, id);
  }

  @Patch(':id/archive')
  archive(@Param('id') id: string, @Body() dto: ArchiveMenuCategoryDto, @CurrentUser('sub') userId: string) {
    return this.categories.archive(id, dto, userId);
  }

  @Patch(':id/restore')
  restore(@Param('id') id: string, @CurrentUser('sub') userId: string) {
    return this.categories.restore(id, userId);
  }

  @Delete(':id')
  remove(@Param('id') id: string, @CurrentUser('sub') userId: string) {
    return this.categories.remove(id, userId);
  }
}
