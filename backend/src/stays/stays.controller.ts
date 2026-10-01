import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { StaysService } from './stays.service.js';
import { CreateStayDto } from './dto/create-stay.dto.js';
import { ChangeTableDto } from './dto/change-table.dto.js';
import { UpdateRateConfigDto } from './dto/update-rate-config.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';

@Controller('stays')
@UseGuards(JwtAuthGuard, RolesGuard)
export class StaysController {
  constructor(private readonly staysService: StaysService) {}

  @Get('active')
  @Roles('ADMINISTRADOR', 'CAJERO', 'MESERO')
  getActiveStays() {
    return this.staysService.getActiveStays();
  }

  @Get('history')
  @Roles('ADMINISTRADOR', 'CAJERO', 'MESERO')
  getHistory(
    @Query('date') date?: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    return this.staysService.getHistory(
      date,
      limit ? parseInt(limit, 10) : 100,
      offset ? parseInt(offset, 10) : 0,
    );
  }

  @Get('rate-config')
  @Roles('ADMINISTRADOR', 'CAJERO', 'MESERO')
  getRateConfig() {
    return this.staysService.getRateConfig();
  }

  @Patch('rate-config')
  @Roles('ADMINISTRADOR')
  updateRateConfig(
    @Body() dto: UpdateRateConfigDto,
    @CurrentUser('sub') currentUserId: string,
  ) {
    return this.staysService.updateRateConfig(dto, currentUserId);
  }

  @Get(':id')
  @Roles('ADMINISTRADOR', 'CAJERO', 'MESERO')
  findOne(@Param('id') id: string) {
    return this.staysService.findOne(id);
  }

  @Post()
  @Roles('ADMINISTRADOR', 'CAJERO', 'MESERO')
  openStay(
    @Body() createStayDto: CreateStayDto,
    @CurrentUser('sub') currentUserId: string,
  ) {
    return this.staysService.openStay(createStayDto, currentUserId);
  }

  @Patch(':id/table')
  @Roles('ADMINISTRADOR', 'CAJERO', 'MESERO')
  changeTable(
    @Param('id') id: string,
    @Body() changeTableDto: ChangeTableDto,
    @CurrentUser('sub') currentUserId: string,
  ) {
    return this.staysService.changeTable(id, changeTableDto, currentUserId);
  }

  @Patch(':id/complimentary-drink')
  @Roles('ADMINISTRADOR', 'CAJERO', 'MESERO')
  toggleComplimentaryDrink(
    @Param('id') id: string,
    @CurrentUser('sub') currentUserId: string,
  ) {
    return this.staysService.toggleComplimentaryDrink(id, currentUserId);
  }

  @Post(':id/close')
  @Roles('ADMINISTRADOR', 'CAJERO', 'MESERO')
  closeStay(
    @Param('id') id: string,
    @CurrentUser('sub') currentUserId: string,
  ) {
    return this.staysService.closeStay(id, currentUserId);
  }

  @Patch(':id/extend-time')
  @Roles('ADMINISTRADOR', 'CAJERO', 'MESERO')
  extendTime(
    @Param('id') id: string,
    @Body('additionalHours') additionalHours: number,
    @CurrentUser('sub') currentUserId: string,
  ) {
    return this.staysService.extendTime(id, additionalHours || 1, currentUserId);
  }

  @Post(':id/cancel')
  @Roles('ADMINISTRADOR', 'CAJERO')
  cancelStay(
    @Param('id') id: string,
    @Body('reason') reason: string,
    @CurrentUser('sub') currentUserId: string,
  ) {
    return this.staysService.cancelStay(id, reason, currentUserId);
  }
}
