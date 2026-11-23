import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { Prisma } from '@prisma/client';

export interface AuditLogParams {
  action: string;
  entity: string;
  entityId?: string;
  userId?: string;
  details?: Prisma.InputJsonObject;
}

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async log(params: AuditLogParams, tx?: Prisma.TransactionClient) {
    const data = { ...params, details: params.details ?? {} };
    if (tx) return tx.auditLog.create({ data });

    try {
      return await this.prisma.auditLog.create({ data });
    } catch (error) {
      // Non-blocking log failure to prevent breaking main business transactions
      console.error('Failed to write audit log:', error);
      return null;
    }
  }

  async findAll(limit = 100) {
    return this.prisma.auditLog.findMany({
      take: limit,
      orderBy: { createdAt: 'desc' },
      include: {
        user: {
          select: {
            id: true,
            username: true,
            email: true,
          },
        },
      },
    });
  }
}
