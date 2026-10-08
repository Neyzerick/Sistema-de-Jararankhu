import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { CreatePaymentDto } from './dto/create-payment.dto.js';

@Injectable()
export class PaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async processPayment(dto: CreatePaymentDto, userId: string) {
    // 1. Validar que exista turno de caja ABIERTO
    const activeShift = await this.prisma.cashShift.findFirst({
      where: { status: 'ABIERTO' },
    });

    if (!activeShift) {
      throw new BadRequestException(
        'No se pueden procesar cobros sin un turno de caja ABIERTO. Abra caja primero.',
      );
    }

    // 2. Si viene asociado a estadía, validar
    let stay = null;
    if (dto.stayId) {
      stay = await this.prisma.stay.findUnique({
        where: { id: dto.stayId },
      });

      if (!stay) {
        throw new NotFoundException('Estadía no encontrada');
      }

      if (stay.paymentStatus === 'PAGADO') {
        throw new BadRequestException('Esta estadía ya se encuentra completamente pagada');
      }
    }

    // 3. Validar montos y calcular cambio si es efectivo
    let change: number | null = null;
    let amountReceived: number | null = null;

    if (dto.method === 'EFECTIVO' && dto.amountReceived !== undefined && dto.amountReceived !== null) {
      const received = dto.amountReceived;
      if (received < dto.amount) {
        throw new BadRequestException(
          `El monto recibido (${received} Bs) no puede ser menor al monto a cobrar (${dto.amount} Bs)`,
        );
      }
      amountReceived = received;
      change = Number((received - dto.amount).toFixed(2));
    }

    // 4. Transacción: Crear pago y actualizar estadía si corresponde
    const payment = await this.prisma.$transaction(async (tx) => {
      // Si hay estadía, acumular pagado y revisar si queda saldo
      if (stay) {
        const currentPaid = Number(stay.paidAmount || 0);
        const newPaid = Number((currentPaid + dto.amount).toFixed(2));
        const totalCost = Number(stay.timeCost || 0);

        const newPaymentStatus = newPaid >= totalCost && totalCost > 0 ? 'PAGADO' : 'PENDIENTE';

        await tx.stay.update({
          where: { id: stay.id },
          data: {
            paidAmount: newPaid,
            paymentStatus: newPaymentStatus,
          },
        });
      }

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
          stay: true,
          user: {
            select: {
              id: true,
              username: true,
              email: true,
            },
          },
        },
      });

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
            timeCost: payment.stay.timeCost ? Number(payment.stay.timeCost) : null,
            paidAmount: Number(payment.stay.paidAmount || 0),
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
        payments: {
          where: { status: 'COMPLETADO' },
          select: { id: true, amount: true, method: true, createdAt: true },
        },
        user: {
          select: {
            id: true,
            username: true,
            email: true,
          },
        },
      },
    });

    return stays.map((s) => {
      const timeCost = s.timeCost ? Number(s.timeCost) : 0;
      const paidAmount = Number(s.paidAmount || 0);
      const remainingBalance = Number(Math.max(0, timeCost - paidAmount).toFixed(2));

      return {
        ...s,
        timeCost,
        paidAmount,
        remainingBalance,
        payments: s.payments.map((p) => ({
          ...p,
          amount: Number(p.amount),
        })),
      };
    });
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
              email: true,
            },
          },
          stay: true,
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
              timeCost: p.stay.timeCost ? Number(p.stay.timeCost) : null,
            }
          : null,
      })),
    };
  }
}
