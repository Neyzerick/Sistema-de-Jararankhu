import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { Prisma } from '@prisma/client';

export interface AuditLogParams {
  action: string;
  entity: string;
  entityId?: string;
  userId?: string;
  clientIp?: string | null;
  browser?: string | null;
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

  async consultarRegistroDeAccesos(cursor?: string) {
    const pageSize = 20;
    const rows = await this.prisma.auditLog.findMany({
      where: { entity: 'User', action: { in: ['LOGIN', 'LOGOUT'] } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      take: pageSize + 1,
      select: {
        id: true,
        action: true,
        createdAt: true,
        clientIp: true,
        browser: true,
        details: true,
        user: { select: { username: true } },
      },
    });
    const page = rows.slice(0, pageSize);

    return {
      entries: page.map(({ details, user, ...entry }) => {
        const username = details && typeof details === 'object' && !Array.isArray(details)
          ? details.username
          : null;
        return { ...entry, username: typeof username === 'string' ? username : user?.username ?? null };
      }),
      nextCursor: rows.length > pageSize ? page[pageSize - 1].id : null,
    };
  }
}
