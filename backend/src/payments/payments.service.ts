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

    // 2. Si viene asociado a miembros o estadía, validar
    let stay = null;
    let stayMember = null;
    let selectedMembers: any[] = [];

    if (dto.stayMemberIds && dto.stayMemberIds.length > 0) {
      selectedMembers = await this.prisma.stayMember.findMany({
        where: { id: { in: dto.stayMemberIds } },
        include: { stay: true },
      });

      if (selectedMembers.length === 0) {
        throw new NotFoundException('Ninguno de los integrantes especificados fue encontrado');
      }

      const alreadyPaid = selectedMembers.filter((m) => m.paymentStatus === 'PAGADO');
      if (alreadyPaid.length > 0) {
        throw new BadRequestException(
          `Uno o varios de los integrantes seleccionados ya están pagados: ${alreadyPaid.map((m) => m.name).join(', ')}`,
        );
      }

      const stillActive = selectedMembers.filter((m) => m.status === 'ACTIVO');
      if (stillActive.length > 0) {
        throw new BadRequestException(
          `No se puede cobrar a integrantes que siguen activos en sala: ${stillActive.map((m) => m.name).join(', ')}. Finalice su tiempo primero en Estadías.`,
        );
      }

      stay = selectedMembers[0].stay;
      dto.stayId = stay.id;
    } else if (dto.stayMemberId) {
      stayMember = await this.prisma.stayMember.findUnique({
        where: { id: dto.stayMemberId },
        include: { stay: true },
      });
      if (!stayMember) {
        throw new NotFoundException('Miembro de estadía no encontrado');
      }
      if (stayMember.paymentStatus === 'PAGADO') {
        throw new BadRequestException('Este miembro ya se encuentra completamente pagado');
      }
      if (stayMember.status === 'ACTIVO') {
        throw new BadRequestException(
          'No se puede cobrar a un integrante que sigue activo en sala. Finalice su tiempo primero en Estadías.',
        );
      }
      stay = stayMember.stay;
      dto.stayId = stayMember.stayId;
      selectedMembers = [stayMember];
    } else if (dto.stayId) {
      stay = await this.prisma.stay.findUnique({
        where: { id: dto.stayId },
      });

      if (!stay) {
        throw new NotFoundException('Estadía no encontrada');
      }

      if (stay.paymentStatus === 'PAGADO') {
        throw new BadRequestException('Esta estadía ya se encuentra completamente pagada');
      }

      // Validar que no haya integrantes activos en sala para cobrar el grupo completo
      const activeMembersCount = await this.prisma.stayMember.count({
        where: {
          stayId: stay.id,
          status: 'ACTIVO',
        },
      });
      if (activeMembersCount > 0) {
        throw new BadRequestException(
          `No se puede cobrar todo el grupo porque aún hay ${activeMembersCount} integrante(s) activo(s) en sala. Finalice su tiempo primero en Estadías.`,
        );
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

    // 4. Transacción: Crear pago y actualizar estadía / miembros según corresponda
    const payment = await this.prisma.$transaction(async (tx) => {
      const targetMemberIds = selectedMembers.map((m) => m.id);

      // A. Si se seleccionaron miembros específicos (uno o varios)
      if (targetMemberIds.length > 0) {
        for (const m of selectedMembers) {
          const memberEnd = m.endTime || new Date();
          const memberMinutes =
            m.totalMinutes ||
            Math.max(1, Math.ceil((memberEnd.getTime() - new Date(m.startTime).getTime()) / 60000));

          await tx.stayMember.update({
            where: { id: m.id },
            data: {
              status: 'FINALIZADO',
              paymentStatus: 'PAGADO',
              endTime: memberEnd,
              totalMinutes: memberMinutes,
            },
          });
        }
      } else if (stay) {
        // B. Si es cobro de todo el grupo completo: marcar todos los miembros pendientes como pagados
        await tx.stayMember.updateMany({
          where: {
            stayId: stay.id,
            paymentStatus: { not: 'PAGADO' },
          },
          data: {
            status: 'FINALIZADO',
            paymentStatus: 'PAGADO',
            endTime: new Date(),
          },
        });
      }

      // C. Actualizar estadía general
      if (stay) {
        const currentPaid = Number(stay.paidAmount || 0);
        const newPaid = Number((currentPaid + dto.amount).toFixed(2));

        // Verificar si quedan miembros con pago pendiente en la estadía
        const remainingUnpaidMembers = await tx.stayMember.count({
          where: {
            stayId: stay.id,
            id: targetMemberIds.length > 0 ? { notIn: targetMemberIds } : undefined,
            paymentStatus: { not: 'PAGADO' },
          },
        });

        const allSettled = targetMemberIds.length === 0 || remainingUnpaidMembers === 0;
        const newPaymentStatus = allSettled ? 'PAGADO' : 'PENDIENTE';

        await tx.stay.update({
          where: { id: stay.id },
          data: {
            paidAmount: newPaid,
            paymentStatus: newPaymentStatus,
            ...(allSettled && stay.status === 'ACTIVA' ? { status: 'FINALIZADA', endTime: new Date() } : {}),
          },
        });
      }

      // Determinar notas automáticas si no se colocaron manuales
      const autoNotes =
        selectedMembers.length > 1
          ? `Cobro conjunto (${selectedMembers.length} personas): ${selectedMembers.map((m) => m.name).join(', ')}`
          : selectedMembers.length === 1
          ? `Cobro individual: ${selectedMembers[0].name}`
          : `Cobro grupo completo: ${stay?.clientName || ''}`;

      const createdPayment = await tx.payment.create({
        data: {
          stayId: dto.stayId || null,
          stayMemberId: targetMemberIds.length === 1 ? targetMemberIds[0] : null,
          cashShiftId: activeShift.id,
          userId,
          method: dto.method,
          amount: dto.amount,
          amountReceived,
          change,
          status: 'COMPLETADO',
          notes: dto.notes ? dto.notes.trim() : autoNotes,
        },
        include: {
          stay: true,
          stayMember: true,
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
        stayMemberId: dto.stayMemberId,
        stayMemberIds: dto.stayMemberIds,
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
    // Buscamos todas las estadías activas o finalizadas que tienen pagos pendientes
    const stays = await this.prisma.stay.findMany({
      where: {
        OR: [
          // 1. Estadías activas
          { status: 'ACTIVA' },
          // 2. Estadías finalizadas pero con cobro pendiente
          { status: 'FINALIZADA', paymentStatus: 'PENDIENTE' },
        ],
      },
      include: {
        members: {
          orderBy: { createdAt: 'asc' },
        },
        order: {
          include: {
            items: {
              where: { isComplimentary: false },
              include: { menuItem: true },
            },
          },
        },
        user: { select: { id: true, username: true } },
      },
      orderBy: { startTime: 'desc' },
    });

    const now = new Date();

    const result = stays.map((s) => {
      const additionalOrders = (s.order?.items || []).map((item) => ({
        id: item.id,
        menuItemId: item.menuItemId,
        name: item.menuItem.name,
        quantity: item.quantity,
        variant: item.variant,
        notes: item.notes,
        isComplimentary: item.isComplimentary,
        // =========================================================================
        // TODO: PRECIOS DE MENÚ
        // Cuando definas los precios fijos del menú, puedes agregarlos aquí:
        // unitPrice: item.menuItem.price || 0.00,
        // =========================================================================
        unitPrice: null,
      }));

      const members = (s.members || []).map((m) => {
        let mElapsed = m.totalMinutes || 0;
        if (m.status === 'ACTIVO') {
          mElapsed = Math.max(0, Math.floor((now.getTime() - new Date(m.startTime).getTime()) / 60000));
        }

        return {
          id: m.id,
          stayId: m.stayId,
          name: m.name,
          startTime: m.startTime,
          endTime: m.endTime,
          totalMinutes: m.totalMinutes,
          timeCost: m.timeCost ? Number(m.timeCost) : null,
          paidAmount: Number(m.paidAmount || 0),
          status: m.status,
          paymentStatus: m.paymentStatus,
          elapsedMinutes: mElapsed,
        };
      });

      const finalizedUnpaidMembers = members.filter(
        (m) => m.status === 'FINALIZADO' && m.paymentStatus === 'PENDIENTE',
      );
      const activeMembers = members.filter((m) => m.status === 'ACTIVO');
      const paidMembers = members.filter((m) => m.paymentStatus === 'PAGADO');

      const stayElapsedMinutes =
        s.totalMinutes ??
        Math.max(0, Math.floor((now.getTime() - new Date(s.startTime).getTime()) / 60000));

      return {
        id: s.id,
        stayId: s.id,
        clientName: s.clientName,
        peopleCount: s.peopleCount,
        startTime: s.startTime,
        endTime: s.endTime,
        status: s.status,
        paymentStatus: s.paymentStatus,
        totalMinutes: stayElapsedMinutes,
        timeCost: s.timeCost ? Number(s.timeCost) : null,
        paidAmount: Number(s.paidAmount || 0),
        remainingBalance: null,
        user: s.user,
        members,
        finalizedUnpaidCount: finalizedUnpaidMembers.length,
        activeMembersCount: activeMembers.length,
        paidMembersCount: paidMembers.length,
        additionalOrders,
        createdAt: s.createdAt,
      };
    });

    // Ordenar: primero los grupos que tienen miembros finalizados listos para cobrar
    return result.sort((a, b) => {
      if (a.finalizedUnpaidCount > 0 && b.finalizedUnpaidCount === 0) return -1;
      if (a.finalizedUnpaidCount === 0 && b.finalizedUnpaidCount > 0) return 1;
      return new Date(b.startTime).getTime() - new Date(a.startTime).getTime();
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
