import { ApiBearerAuth, ApiOkResponse, ApiQuery, ApiTags } from '@nestjs/swagger';
import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  Query,
  Res,
  UseGuards,
  DefaultValuePipe,
  ParseIntPipe,
  ParseUUIDPipe,
} from '@nestjs/common';
import type { Response } from 'express';
import { CashService } from './cash.service.js';
import { OpenShiftDto } from './dto/open-shift.dto.js';
import { CloseShiftDto } from './dto/close-shift.dto.js';
import { CreateMovementDto } from './dto/create-movement.dto.js';
import { UpdateMovementDto } from './dto/update-movement.dto.js';
import { UpdateInitialCashDto } from './dto/update-initial-cash.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { ShiftReportService } from './shift-report.service.js';

@Controller('cash')
@ApiTags('Caja')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
export class CashController {
  constructor(private readonly cashService: CashService, private readonly shiftReportService: ShiftReportService) {}

  @Get('analytics')
  @ApiQuery({ name: 'period', required: false, enum: ['day', 'week', 'month'] })
  @ApiQuery({ name: 'from', required: false, type: String })
  @ApiQuery({ name: 'to', required: false, type: String })
  @Roles('ADMINISTRADOR')
  getAnalytics(
    @Query('period') period?: 'day' | 'week' | 'month',
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.shiftReportService.calcularEstadisticas(period === 'week' || period === 'month' ? period : 'day', from, to);
  }

  @Get(':id/report/data')
  @Roles('ADMINISTRADOR')
  getShiftReportData(@Param('id', ParseUUIDPipe) id: string) {
    return this.shiftReportService.build(id);
  }

  @Get(':id/report')
  @ApiQuery({ name: 'format', required: false, enum: ['xlsx', 'pdf'] })
  @ApiOkResponse({ content: {
    'application/pdf': { schema: { type: 'string', format: 'binary' } },
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': { schema: { type: 'string', format: 'binary' } },
  } })
  @Roles('ADMINISTRADOR')
  async exportShiftReport(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('format') format: 'xlsx' | 'pdf' = 'xlsx',
    @Res() response: Response,
  ) {
    const safeFormat = format === 'pdf' ? 'pdf' : 'xlsx';
    const file = await this.shiftReportService.export(id, safeFormat);
    response.setHeader('Content-Type', file.contentType);
    response.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
    response.send(file.buffer);
  }

  @Get('current')
  @Roles('ADMINISTRADOR', 'CAJERO')
  getCurrentShift() {
    return this.cashService.getCurrentShift();
  }

  @Get('opening-suggestion')
  @Roles('ADMINISTRADOR', 'CAJERO')
  getOpeningSuggestion() {
    return this.cashService.getOpeningSuggestion();
  }

  @Post('open')
  @Roles('ADMINISTRADOR', 'CAJERO')
  openShift(
    @Body() dto: OpenShiftDto,
    @CurrentUser('sub') currentUserId: string,
  ) {
    return this.cashService.openShift(dto, currentUserId);
  }

  @Patch(':id/initial-cash')
  @Roles('ADMINISTRADOR', 'CAJERO')
  updateInitialCash(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateInitialCashDto,
    @CurrentUser('sub') currentUserId: string,
  ) {
    return this.cashService.updateInitialCash(id, dto.initialCash, currentUserId);
  }

  @Post(':id/close')
  @Roles('ADMINISTRADOR', 'CAJERO')
  closeShift(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CloseShiftDto,
    @CurrentUser('sub') currentUserId: string,
  ) {
    return this.cashService.closeShift(id, dto, currentUserId);
  }

  @Post(':id/movements')
  @Roles('ADMINISTRADOR', 'CAJERO')
  createMovement(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateMovementDto,
    @CurrentUser('sub') currentUserId: string,
  ) {
    return this.cashService.createMovement(id, dto, currentUserId);
  }

  @Patch(':id/movements/:movementId')
  @Roles('ADMINISTRADOR', 'CAJERO')
  updateMovement(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('movementId', ParseUUIDPipe) movementId: string,
    @Body() dto: UpdateMovementDto,
    @CurrentUser('sub') currentUserId: string,
  ) {
    return this.cashService.updateMovement(id, movementId, dto, currentUserId);
  }

  @Get('movements/history')
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  @ApiQuery({ name: 'date', required: false, type: String })
  @ApiQuery({ name: 'shiftType', required: false, type: String })
  @Roles('ADMINISTRADOR', 'CAJERO')
  getMovementsHistory(
    @Query('limit', new DefaultValuePipe(50), ParseIntPipe) limit?: number,
    @Query('offset', new DefaultValuePipe(0), ParseIntPipe) offset?: number,
    @Query('date') date?: string,
    @Query('shiftType') shiftType?: string,
    @CurrentUser('roles') roles: string[] = [],
  ) {
    const isAdmin = Array.isArray(roles) && roles.includes('ADMINISTRADOR');
    return this.cashService.getMovementsHistory(limit, offset, { date, shiftType }, isAdmin);
  }

  @Get(':id/movements')
  @Roles('ADMINISTRADOR', 'CAJERO')
  getShiftMovements(@Param('id', ParseUUIDPipe) id: string) {
    return this.cashService.getShiftMovements(id);
  }

  @Get('history')
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  @Roles('ADMINISTRADOR')
  getShiftsHistory(
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit?: number,
    @Query('offset', new DefaultValuePipe(0), ParseIntPipe) offset?: number,
  ) {
    return this.cashService.getShiftsHistory(limit, offset);
  }
}
