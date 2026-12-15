import { ApiBearerAuth, ApiQuery, ApiTags } from '@nestjs/swagger';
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
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';

@Controller('stays')
@ApiTags('Estadías')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
export class StaysController {
  constructor(private readonly staysService: StaysService) {}

  @Get('active')
  @Roles('ADMINISTRADOR', 'CAJERO', 'MESERO')
  getActiveStays() {
    return this.staysService.getActiveStays();
  }

  @Get('history')
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  @ApiQuery({ name: 'date', required: false, type: String })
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

  @Post(':id/tv')
  @Roles('ADMINISTRADOR', 'CAJERO')
  addTvFee(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('sub') currentUserId: string,
  ) {
    return this.staysService.addTvFee(id, currentUserId);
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

  @Delete(':id')
  @Roles('ADMINISTRADOR')
  deleteStay(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('sub') currentUserId: string,
  ) {
    return this.staysService.deleteStay(id, currentUserId);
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


}
