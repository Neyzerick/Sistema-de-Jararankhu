import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  BadRequestException,
  DefaultValuePipe,
  ParseIntPipe,
  ParseUUIDPipe,
} from '@nestjs/common';
import { StaysService } from './stays.service.js';
import { CreateStayDto } from './dto/create-stay.dto.js';
import { RenameMemberDto } from './dto/rename-member.dto.js';
import { ExtendTimeDto } from './dto/extend-time.dto.js';
import { CancelStayDto } from './dto/cancel-stay.dto.js';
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
    @Query('limit', new DefaultValuePipe(100), ParseIntPipe) limit?: number,
    @Query('offset', new DefaultValuePipe(0), ParseIntPipe) offset?: number,
  ) {
    if (date && date !== 'today' && !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new BadRequestException(
        'Formato de fecha inválido. Use "today" o el formato YYYY-MM-DD',
      );
    }

    return this.staysService.getHistory(date, limit, offset);
  }

  @Get(':id')
  @Roles('ADMINISTRADOR', 'CAJERO', 'MESERO')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.staysService.findOne(id);
  }

  @Post()
  @Roles('ADMINISTRADOR', 'CAJERO', 'MESERO')
  registerStay(
    @Body() createStayDto: CreateStayDto,
    @CurrentUser('sub') currentUserId: string,
  ) {
    return this.staysService.registerStay(createStayDto, currentUserId);
  }

  @Post(':id/start')
  @Roles('ADMINISTRADOR', 'CAJERO', 'MESERO')
  startStay(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('sub') currentUserId: string,
  ) {
    return this.staysService.startStay(id, currentUserId);
  }

  @Delete(':id/registration')
  @Roles('ADMINISTRADOR', 'CAJERO', 'MESERO')
  cancelPendingRegistration(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('sub') currentUserId: string,
  ) {
    return this.staysService.cancelPendingStay(id, currentUserId);
  }

  @Post(':id/close')
  @Roles('ADMINISTRADOR', 'CAJERO', 'MESERO')
  closeStay(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('sub') currentUserId: string,
  ) {
    return this.staysService.closeStay(id, currentUserId);
  }

  @Post(':id/members/:memberId/checkout')
  @Roles('ADMINISTRADOR', 'CAJERO', 'MESERO')
  checkoutMember(
    @Param('id', ParseUUIDPipe) stayId: string,
    @Param('memberId', ParseUUIDPipe) memberId: string,
    @CurrentUser('sub') currentUserId: string,
  ) {
    return this.staysService.checkoutMember(stayId, memberId, currentUserId);
  }

  @Patch(':id/members/:memberId')
  @Roles('ADMINISTRADOR', 'CAJERO', 'MESERO')
  renameMember(
    @Param('id', ParseUUIDPipe) stayId: string,
    @Param('memberId', ParseUUIDPipe) memberId: string,
    @Body() dto: RenameMemberDto,
    @CurrentUser('sub') currentUserId: string,
  ) {
    return this.staysService.renameMember(stayId, memberId, dto.name, currentUserId);
  }

  @Patch(':id/extend-time')
  @Roles('ADMINISTRADOR', 'CAJERO', 'MESERO')
  extendTime(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ExtendTimeDto,
    @CurrentUser('sub') currentUserId: string,
  ) {
    return this.staysService.extendTime(id, dto.additionalHours, currentUserId);
  }

  @Post(':id/cancel')
  @Roles('ADMINISTRADOR', 'CAJERO')
  cancelStay(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelStayDto,
    @CurrentUser('sub') currentUserId: string,
  ) {
    return this.staysService.cancelStay(id, dto.reason, currentUserId);
  }
}
