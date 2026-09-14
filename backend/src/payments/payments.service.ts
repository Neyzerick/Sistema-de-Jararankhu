import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { CreatePaymentDto, PaymentMethodEnum } from './dto/create-payment.dto.js';

@Injectable()
export class PaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async processPayment(dto: CreatePaymentDto, userId: string) {
    const activeShift = await this.prisma.cashShift.findFirst({
      where: { status: 'ABIERTO' },
    });

    if (!activeShift) {
      throw new BadRequestException(
        'Debe existir un turno de caja abierto para registrar un cobro',
      );
    }

    let stay: any = null;
    if (dto.stayId) {
      stay = await this.prisma.stay.findUnique({
        where: { id: dto.stayId },
        include: { table: true },
      });

      if (!stay) {
        throw new NotFoundException('La estadía indicada no existe');
      }

      if (stay.paymentStatus === 'PAGADO') {
        throw new BadRequestException('Esta estadía ya ha sido pagada');
      }
    }

    let change = 0;
    let amountReceived = dto.amount;

    if (dto.method === PaymentMethodEnum.EFECTIVO) {
      if (dto.amountReceived === undefined || dto.amountReceived === null) {
        throw new BadRequestException(
          'Para pagos en efectivo se debe indicar el monto recibido',
        );
      }
      if (dto.amountReceived < dto.amount) {
        throw new BadRequestException(
          'El monto recibido en efectivo no puede ser menor al monto a pagar',
        );
      }
      amountReceived = dto.amountReceived;
      change = Number((amountReceived - dto.amount).toFixed(2));
    } else {
      amountReceived = dto.amount;
      change = 0;
    }

    const payment = await this.prisma.$transaction(async (tx) => {
      const createdPayment = await tx.payment.create({
        data: {
          stayId: dto.stayId || null,
          cashShiftId: activeShift.id,
          userId,
          method: dto.method,
          amount: dto.amount,
          amountReceived,
          change,
          status: 'COMPLETADO',
          notes: dto.notes,
        },
        include: {
          stay: {
            include: {
              table: true,
            },
          },
          user: {
            select: {
              id: true,
              username: true,
              firstName: true,
              lastName: true,
            },
          },
        },
      });

      if (dto.stayId) {
        await tx.stay.update({
          where: { id: dto.stayId },
          data: { paymentStatus: 'PAGADO' },
        });
      }

      return createdPayment;
    });

    await this.auditService.log({
      action: 'PAYMENT_PROCESSED',
      entity: 'Payment',
      entityId: payment.id,
      userId,
      details: {
        method: dto.method,
        amount: dto.amount,
        amountReceived,
        change,
        stayId: dto.stayId,
        cashShiftId: activeShift.id,
      },
    });

    return {
      ...payment,
      amount: Number(payment.amount),
      amountReceived: payment.amountReceived ? Number(payment.amountReceived) : null,
      change: payment.change ? Number(payment.change) : null,
      stay: payment.stay
        ? {
            ...payment.stay,
            pricePerHour: Number(payment.stay.pricePerHour),
            timeCost: payment.stay.timeCost ? Number(payment.stay.timeCost) : null,
          }
        : null,
    };
  }

  async getPendingStays() {
    const stays = await this.prisma.stay.findMany({
      where: {
        status: 'FINALIZADA',
        paymentStatus: 'PENDIENTE',
      },
      orderBy: { endTime: 'desc' },
      include: {
        table: true,
        user: {
          select: {
            id: true,
            username: true,
            firstName: true,
            lastName: true,
          },
        },
      },
    });

    return stays.map((s) => ({
      ...s,
      pricePerHour: Number(s.pricePerHour),
      timeCost: s.timeCost ? Number(s.timeCost) : null,
    }));
  }

  async getPaymentsHistory(limit = 50, offset = 0) {
    const [payments, total] = await Promise.all([
      this.prisma.payment.findMany({
        take: limit,
        skip: offset,
        orderBy: { createdAt: 'desc' },
        include: {
          user: {
            select: {
              id: true,
              username: true,
              firstName: true,
              lastName: true,
            },
          },
          stay: {
            include: {
              table: true,
            },
          },
        },
      }),
      this.prisma.payment.count(),
    ]);

    return {
      total,
      limit,
      offset,
      payments: payments.map((p) => ({
        ...p,
        amount: Number(p.amount),
        amountReceived: p.amountReceived ? Number(p.amountReceived) : null,
        change: p.change ? Number(p.change) : null,
        stay: p.stay
          ? {
              ...p.stay,
              pricePerHour: Number(p.stay.pricePerHour),
              timeCost: p.stay.timeCost ? Number(p.stay.timeCost) : null,
            }
          : null,
      })),
    };
  }
}
