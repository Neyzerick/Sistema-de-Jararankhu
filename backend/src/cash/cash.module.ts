import { Module } from '@nestjs/common';
import { CashService } from './cash.service.js';
import { CashController } from './cash.controller.js';
import { AuditModule } from '../audit/audit.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { ShiftReportService } from './shift-report.service.js';

@Module({
  imports: [AuditModule, AuthModule],
  controllers: [CashController],
  providers: [CashService, ShiftReportService],
  exports: [CashService],
})
export class CashModule {}
