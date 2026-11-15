import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { MenuItem, OrderItem, Prisma, Stay, StayMember } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { PricingService } from '../settings/pricing.service.js';
import { CreatePaymentDto } from './dto/create-payment.dto.js';
import { presentPayment } from './payment-presenter.js';

type ChargeableMember = StayMember;
type ChargeableOrderItem = OrderItem & { menuItem: MenuItem };
type OrderItemCharge = ChargeableOrderItem & {
  chargeQuantity: number;
  chargeUpsizeQuantity: number;
};

@Injectable()
export class PaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly pricingService: PricingService,
  ) {}

  async processPayment(dto: CreatePaymentDto, userId: string) {
    if (!['EFECTIVO', 'QR', 'MIXTO'].includes(dto.method)) {
      throw new BadRequestException('Solo se aceptan cobros en EFECTIVO, QR o una combinación de ambos');
    }
    // 0. Validar que exista tarifario activo en la base de datos
    const activePricingScheme = await this.pricingService.getActivePricingScheme();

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
    const originalStayId = dto.stayId;
    let stay: Stay | null = null;
    let stayMember: (StayMember & { stay: Stay }) | null = null;
    let selectedMembers: ChargeableMember[] = [];
    let selectedOrderItems: OrderItemCharge[] = [];

    const requestedMemberIds = dto.stayMemberIds
      ? Array.from(new Set(dto.stayMemberIds))
      : [];

    if (requestedMemberIds.length > 0) {
      const selectedMembersWithStay = await this.prisma.stayMember.findMany({
        where: { id: { in: requestedMemberIds } },
        include: { stay: true },
      });

      if (selectedMembersWithStay.length !== requestedMemberIds.length) {
        throw new NotFoundException('Uno o más integrantes especificados no fueron encontrados');
      }

      const stayIds = new Set(selectedMembersWithStay.map((m) => m.stayId));
      if (stayIds.size > 1) {
        throw new BadRequestException(
          'Todos los integrantes seleccionados deben pertenecer a la misma estadía',
        );
      }

      if (originalStayId && originalStayId !== selectedMembersWithStay[0].stayId) {
        throw new BadRequestException(
          'La estadía indicada no coincide con los integrantes seleccionados',
        );
      }

      const alreadyPaid = selectedMembersWithStay.filter((m) => m.paymentStatus === 'PAGADO');
      if (alreadyPaid.length > 0) {
        throw new BadRequestException(
          `Uno o varios de los integrantes seleccionados ya están pagados: ${alreadyPaid.map((m) => m.name).join(', ')}`,
        );
      }

      stay = selectedMembersWithStay[0].stay;
      dto.stayId = stay.id;
      selectedMembers = selectedMembersWithStay;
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
      if (originalStayId && originalStayId !== stayMember.stayId) {
        throw new BadRequestException(
          'La estadía indicada no coincide con el integrante seleccionado',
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
    }

    // No se puede cobrar una estadía cancelada
    if (stay && stay.status === 'CANCELADA') {
      throw new BadRequestException('No se puede cobrar una estadía cancelada');
    }

    // Cuando se liquida a todos los integrantes que quedaban pendientes, los
    // adicionales pendientes también deben cerrarse en el mismo cobro. Esta
    // regla se aplica en servidor, no solo en la interfaz.
    let mustChargeAllPendingAdditional = false;
    if (stay && selectedMembers.length > 0) {
      const unpaidMembers = await this.prisma.stayMember.findMany({
        where: { stayId: stay.id, paymentStatus: { not: 'PAGADO' } },
        select: { id: true },
      });
      const selectedMemberIds = new Set(selectedMembers.map((member) => member.id));
      mustChargeAllPendingAdditional =
        unpaidMembers.length > 0 && unpaidMembers.every((member) => selectedMemberIds.has(member.id));
    }

    // Validar ítems de pedido: pertenencia, estado y cantidad aún pendiente.
    // orderItemIds se mantiene por compatibilidad: cobra todo lo que quede
    // pendiente de cada ítem. Los clientes actuales usan orderItems.
    let requestedOrderItems: Array<{ orderItemId: string; quantity?: number; upsizeQuantity?: number }> = dto.orderItems?.length
      ? dto.orderItems
      : (dto.orderItemIds || []).map((orderItemId) => ({ orderItemId, quantity: undefined }));

    if (mustChargeAllPendingAdditional && stay) {
      const pendingChargeableItems = await this.prisma.orderItem.findMany({
        where: {
          order: { stayId: stay.id },
        },
        select: {
          id: true,
          isPaid: true,
          isComplimentary: true,
          upsizeQuantity: true,
          paidUpsizeQuantity: true,
        },
      });
      // Las cortesías no cobran su bebida base, pero sí el agrandado pendiente.
      // `undefined` significa cobrar toda la cantidad pendiente de ese concepto.
      requestedOrderItems = pendingChargeableItems
        .filter((item) =>
          item.isComplimentary
            ? item.upsizeQuantity > item.paidUpsizeQuantity
            : !item.isPaid,
        )
        .map((item) => ({
        orderItemId: item.id,
        quantity: undefined,
        upsizeQuantity: undefined,
        }));
    }
    const hasSelectedOrderItems = requestedOrderItems.length > 0;

    if (hasSelectedOrderItems) {
      const requestedById = new Map<string, { quantity?: number; upsizeQuantity?: number }>();
      for (const requested of requestedOrderItems) {
        if (requestedById.has(requested.orderItemId)) {
          throw new BadRequestException('Un ítem de pedido no puede repetirse en el mismo cobro');
        }
        requestedById.set(requested.orderItemId, {
          quantity: requested.quantity,
          upsizeQuantity: requested.upsizeQuantity,
        });
      }
      const uniqueItemIds = Array.from(requestedById.keys());
      const foundOrderItems = await this.prisma.orderItem.findMany({
        where: { id: { in: uniqueItemIds } },
        include: { menuItem: true, order: true },
      });

      if (foundOrderItems.length !== uniqueItemIds.length) {
        throw new NotFoundException('Uno o más ítems de pedido no fueron encontrados');
      }

      if (!stay) {
        throw new BadRequestException(
          'Debe indicar la estadía o el integrante al que pertenecen los ítems de pedido',
        );
      }

      if (foundOrderItems.some((item) => item.order.stayId !== stay!.id)) {
        throw new BadRequestException('Uno o más ítems de pedido no pertenecen a la estadía seleccionada');
      }
      if (foundOrderItems.some((item) => item.isPaid)) {
        throw new BadRequestException('Uno o más ítems seleccionados ya fueron cobrados');
      }

      selectedOrderItems = foundOrderItems.map((item) => {
        // La bebida de cortesía nunca se cobra como producto. Solo su agrandado
        // es un concepto pagable y queda en un detalle de pago independiente.
        const remainingQuantity = item.isComplimentary ? 0 : item.quantity - item.paidQuantity;
        const requested = requestedById.get(item.id);
        const requestedQuantity = requested?.quantity ?? remainingQuantity;
        if (!Number.isInteger(requestedQuantity) || requestedQuantity < 0 || requestedQuantity > remainingQuantity) {
          throw new BadRequestException(
            `La cantidad a cobrar de ${item.menuItem.name} debe estar entre 0 y ${remainingQuantity}`,
          );
        }

        const remainingUpsizes = item.upsizeQuantity - item.paidUpsizeQuantity;
        const requestedUpsizeQuantity = requested?.upsizeQuantity ?? (
          item.isComplimentary
            ? remainingUpsizes
            : Math.min(remainingUpsizes, requestedQuantity)
        );
        if (
          !Number.isInteger(requestedUpsizeQuantity) ||
          requestedUpsizeQuantity < 0 ||
          requestedUpsizeQuantity > remainingUpsizes
        ) {
          throw new BadRequestException(
            `La cantidad de agrandados de ${item.menuItem.name} debe estar entre 0 y ${remainingUpsizes}`,
          );
        }
        if (requestedQuantity === 0 && requestedUpsizeQuantity === 0) {
          throw new BadRequestException(`Selecciona una bebida o un agrandado de ${item.menuItem.name} para cobrar`);
        }
        if (
          !item.isComplimentary &&
          item.paidUpsizeQuantity + requestedUpsizeQuantity > item.paidQuantity + requestedQuantity
        ) {
          throw new BadRequestException(
            `No se pueden cobrar más agrandados que bebidas de ${item.menuItem.name}`,
          );
        }
        return {
          ...item,
          chargeQuantity: requestedQuantity,
          chargeUpsizeQuantity: requestedUpsizeQuantity,
        };
      });
    }

    // 3. Validar montos y división de pago Efectivo y QR
    let method: 'EFECTIVO' | 'QR' | 'MIXTO' = dto.method;
    const amountCash = dto.amountCash !== undefined && dto.amountCash !== null ? Number(dto.amountCash) : 0;
    const amountQr = dto.amountQr !== undefined && dto.amountQr !== null ? Number(dto.amountQr) : 0;

    if (dto.amountCash !== undefined || dto.amountQr !== undefined) {
      const splitSum = Number((amountCash + amountQr).toFixed(2));
      const expectedTotal = Number(dto.amount.toFixed(2));
      if (Math.abs(splitSum - expectedTotal) > 0.01) {
        throw new BadRequestException(
          `La suma de Efectivo (${amountCash} Bs) y QR (${amountQr} Bs) es ${splitSum} Bs, pero debe coincidir exactamente con el total a cobrar (${expectedTotal} Bs)`,
        );
      }

      if (amountCash > 0 && amountQr > 0) {
        method = 'MIXTO';
      } else if (amountCash > 0) {
        method = 'EFECTIVO';
      } else if (amountQr > 0) {
        method = 'QR';
      }
    }

    // Validar montos y calcular cambio para la porción en efectivo
    let change: number | null = null;
    let amountReceived: number | null = null;
    const cashPortion = method === 'MIXTO' ? amountCash : (method === 'EFECTIVO' ? dto.amount : 0);

    if (cashPortion > 0 && dto.amountReceived !== undefined && dto.amountReceived !== null) {
      const received = dto.amountReceived;
      if (received < cashPortion) {
        throw new BadRequestException(
          `El efectivo recibido (${received} Bs) no puede ser menor a la porción en efectivo a cobrar (${cashPortion} Bs)`,
        );
      }
      amountReceived = received;
      change = Number((received - cashPortion).toFixed(2));
    }

    // 3.5 Validar que el monto no exceda el saldo pendiente calculado
    const now = new Date();
    const isExternalSale = Boolean(stay?.notes?.includes('VENTA_EXTERNA') || stay?.requestedHours === 0);

    const minutesForMember = (m: ChargeableMember) =>
      m.status === 'FINALIZADO' && m.totalMinutes
        ? m.totalMinutes
        : Math.max(1, Math.ceil((now.getTime() - new Date(m.startTime).getTime()) / 60000));

    const membersForPricing =
      selectedMembers.length > 0
        ? selectedMembers
        : stay
          ? await this.prisma.stayMember.findMany({
              where: { stayId: stay.id, paymentStatus: { not: 'PAGADO' } },
            })
          : [];

    const priceForMember = (m: ChargeableMember): number => {
      if (isExternalSale) return 0;
      const stored = m.timeCost !== null && m.timeCost !== undefined ? Number(m.timeCost) : null;
      return stored ?? this.pricingService.getPriceForMinutes(minutesForMember(m), activePricingScheme);
    };

    let expectedPending = 0;

    if (isExternalSale) {
      expectedPending = 0;
    } else if (selectedMembers.length > 0) {
      for (const m of selectedMembers) {
        expectedPending += priceForMember(m);
      }
    } else if (stay) {
      // Si la estadía ya tiene un costo de tiempo persistido (p. ej. al cerrarla),
      // se usa ese valor menos lo ya abonado. Si no, se estima por integrante.
      const storedStayCost = stay.timeCost !== null && stay.timeCost !== undefined ? Number(stay.timeCost) : null;
      if (storedStayCost !== null) {
        expectedPending += Math.max(0, storedStayCost - Number(stay.paidAmount || 0));
      } else {
        for (const m of membersForPricing) {
          expectedPending += priceForMember(m);
        }
      }
    }

    if (selectedOrderItems.length > 0) {
      for (const item of selectedOrderItems) {
        if (!item.isComplimentary && item.chargeQuantity > 0) {
          expectedPending += Number(item.menuItem.price || 0) * item.chargeQuantity;
        }
        expectedPending += Number(item.upsizeUnitPrice || 0) * item.chargeUpsizeQuantity;
      }
    } else if (stay && (selectedMembers.length === 0 || isExternalSale)) {
      const unpaidItems = await this.prisma.orderItem.findMany({
        where: {
          order: { stayId: stay.id },
          isPaid: false,
        },
        include: { menuItem: true },
      });

      for (const item of unpaidItems) {
        if (!item.isComplimentary) {
          expectedPending += Number(item.menuItem.price || 0) * (item.quantity - item.paidQuantity);
        }
        expectedPending += Number(item.upsizeUnitPrice || 0) * (item.upsizeQuantity - item.paidUpsizeQuantity);
      }
    }

    expectedPending = Number(expectedPending.toFixed(2));
    const MAX_OVERPAY_TOLERANCE = 0.5;
    const hasAuthorizedModification = Boolean(
      (dto.modificationReason && dto.modificationReason.trim().length > 0) || dto.isAmountModified,
    );

    if (!hasAuthorizedModification && expectedPending > 0 && dto.amount > expectedPending + MAX_OVERPAY_TOLERANCE) {
      throw new BadRequestException(
        `El monto a cobrar (${dto.amount.toFixed(2)} Bs) excede el saldo pendiente calculado (${expectedPending.toFixed(2)} Bs)`,
      );
    }

    // Un pago al grupo sin seleccionar integrantes/ítems puede ser parcial
    // (división de cuenta): en ese caso no se liquidan integrantes ni consumos.
    // Si cuenta con justificación / modificación autorizada, NO es pago parcial, es liquidación autorizada con descuento.
    const isPartialGroupPayment =
      !hasAuthorizedModification &&
      selectedMembers.length === 0 &&
      !hasSelectedOrderItems &&
      Boolean(stay) &&
      dto.amount < expectedPending - MAX_OVERPAY_TOLERANCE;

    // 4. Transacción: Crear pago, finalizar tiempo y actualizar estadía / miembros / pedidos
    const payment = await this.prisma.$transaction(async (tx) => {
      const targetMemberIds = selectedMembers.map((m) => m.id);
      const now = new Date();

      // 1. Obtener siguiente número correlativo de cobro (#001, #002, etc.)
      const lastPayment = await tx.payment.findFirst({
        orderBy: { paymentNumber: 'desc' },
        select: { paymentNumber: true },
      });
      const paymentNumber = (lastPayment?.paymentNumber ?? 0) + 1;

      // 2. Determinar miembros a cobrar
      let membersToCharge: ChargeableMember[] = [];
      if (targetMemberIds.length > 0) {
        membersToCharge = selectedMembers;
      } else if (stay && !isPartialGroupPayment && (!hasSelectedOrderItems || isExternalSale)) {
        membersToCharge = await tx.stayMember.findMany({
          where: {
            stayId: stay.id,
            paymentStatus: { not: 'PAGADO' },
          },
        });
      }

      // 3. Determinar consumos adicionales a cobrar
      let orderItemsToCharge: OrderItemCharge[] = [];
      if (hasSelectedOrderItems) {
        orderItemsToCharge = selectedOrderItems;
      } else if (targetMemberIds.length === 0 && stay && !isPartialGroupPayment) {
        const unpaidItems = await tx.orderItem.findMany({
          where: { order: { stayId: stay.id }, isPaid: false },
          include: { menuItem: true },
        });
        orderItemsToCharge = unpaidItems.map((item) => ({
          ...item,
          chargeQuantity: item.isComplimentary ? 0 : item.quantity - item.paidQuantity,
          chargeUpsizeQuantity: item.upsizeQuantity - item.paidUpsizeQuantity,
        }));
      }

      // 4. Calcular métricas del cobro (personas, hora inicio, hora final, minutos)
      const chargedPeopleCount = isExternalSale ? 1 : (membersToCharge.length > 0 ? membersToCharge.length : (stay?.peopleCount || 1));
      let paymentStartTime: Date | null = null;
      let paymentTotalMinutes: number | null = null;

      if (stay && isExternalSale) {
        paymentStartTime = new Date(stay.startTime);
        paymentTotalMinutes =
          stay.totalMinutes ??
          Math.max(1, Math.ceil((now.getTime() - new Date(stay.startTime).getTime()) / 60000));
      } else if (membersToCharge.length > 0) {
        paymentStartTime = new Date(membersToCharge[0].startTime);
        const minsList = membersToCharge.map((m) => {
          const mEnd = m.status === 'FINALIZADO' && m.endTime ? m.endTime : now;
          return m.status === 'FINALIZADO' && m.totalMinutes
            ? m.totalMinutes
            : Math.max(1, Math.ceil((mEnd.getTime() - new Date(m.startTime).getTime()) / 60000));
        });
        paymentTotalMinutes = Math.max(...minsList);
      } else if (stay) {
        paymentStartTime = new Date(stay.startTime);
        paymentTotalMinutes =
          stay.totalMinutes ??
          Math.max(1, Math.ceil((now.getTime() - new Date(stay.startTime).getTime()) / 60000));
      }

      // Determinar notas automáticas si no se colocaron manuales
      const autoNotes = isExternalSale
        ? `Venta Externa - ${stay?.clientName || 'Cafetería'}`
        : membersToCharge.length > 1
        ? `Cobro (${membersToCharge.length} personas): ${membersToCharge.map((m) => m.name).join(', ')}`
        : membersToCharge.length === 1
        ? `Cobro individual: ${membersToCharge[0].name}`
        : `Cobro grupo completo: ${stay?.clientName || ''}`;

      // 5. Crear el pago principal con fotografía histórica del tarifario aplicado
      const createdPayment = await tx.payment.create({
        data: {
          paymentNumber,
          stayId: dto.stayId || null,
          stayMemberId: targetMemberIds.length === 1 ? targetMemberIds[0] : null,
          cashShiftId: activeShift.id,
          pricingSchemeId: activePricingScheme.id,
          pricingVersionName: activePricingScheme.name,
          userId,
          peopleCount: chargedPeopleCount,
          startTime: paymentStartTime,
          endTime: now,
          totalMinutes: paymentTotalMinutes,
          method,
          amount: dto.amount,
          amountCash: amountCash > 0 ? amountCash : (method === 'EFECTIVO' ? dto.amount : null),
          amountQr: amountQr > 0 ? amountQr : (method === 'QR' ? dto.amount : null),
          amountReceived,
          change,
          status: 'COMPLETADO',
          isAmountModified: Boolean(dto.isAmountModified || hasAuthorizedModification),
          originalAmount: dto.originalAmount
            ? new Prisma.Decimal(dto.originalAmount)
            : (hasAuthorizedModification ? new Prisma.Decimal(expectedPending) : null),
          modificationReason: dto.modificationReason ? dto.modificationReason.trim() : null,
          notes: dto.notes ? dto.notes.trim() : autoNotes,
        },
      });

      // 6. Crear detalles de pago para cada integrante liquidado (ESTADIA) con fotografía de tarifa y tiempo
      for (const m of membersToCharge) {
        const memberEnd = m.status === 'FINALIZADO' && m.endTime ? m.endTime : now;
        const memberMinutes =
          m.status === 'FINALIZADO' && m.totalMinutes
            ? m.totalMinutes
            : Math.max(1, Math.ceil((memberEnd.getTime() - new Date(m.startTime).getTime()) / 60000));
        const memberPrice = priceForMember(m);

        if (!isExternalSale && memberPrice > 0) {
          await tx.paymentDetail.create({
            data: {
              paymentId: createdPayment.id,
              type: 'ESTADIA',
              description: `Estadía de ${m.name} (${memberMinutes} min · ${activePricingScheme.name})`,
              quantity: 1,
              unitPrice: memberPrice,
              subtotal: memberPrice,
              startTime: m.startTime,
              endTime: memberEnd,
              totalMinutes: memberMinutes,
              stayMemberId: m.id,
            },
          });
        }

        await tx.stayMember.update({
          where: { id: m.id },
          data: {
            status: 'FINALIZADO',
            paymentStatus: 'PAGADO',
            endTime: memberEnd,
            totalMinutes: memberMinutes,
            timeCost: isExternalSale ? 0 : memberPrice,
            paidAmount: isExternalSale ? 0 : memberPrice,
          },
        });
      }

      // 7. Crear detalles de pago para cada ítem de cafetería liquidado (PRODUCTO)
      for (const item of orderItemsToCharge) {
        if (!item.isComplimentary && item.chargeQuantity > 0) {
          const unitPrice = Number(item.menuItem?.price || 0);
          const subtotal = Number((unitPrice * item.chargeQuantity).toFixed(2));
          const prodDesc = item.menuItem?.name || 'Producto de cafetería';

          await tx.paymentDetail.create({
            data: {
              paymentId: createdPayment.id,
              type: 'PRODUCTO',
              description: prodDesc,
              quantity: item.chargeQuantity,
              unitPrice,
              subtotal,
              orderItemId: item.id,
            },
          });
        }

        if (item.chargeUpsizeQuantity > 0) {
          const upsizeUnitPrice = Number(item.upsizeUnitPrice || 0);
          const subtotal = Number((upsizeUnitPrice * item.chargeUpsizeQuantity).toFixed(2));
          await tx.paymentDetail.create({
            data: {
              paymentId: createdPayment.id,
              type: 'PRODUCTO',
              description: `${item.menuItem?.name || 'Bebida'} — Agrandado`,
              quantity: item.chargeUpsizeQuantity,
              unitPrice: upsizeUnitPrice,
              subtotal,
              orderItemId: item.id,
            },
          });
        }

        const paidQuantity = item.paidQuantity + item.chargeQuantity;
        const paidUpsizeQuantity = item.paidUpsizeQuantity + item.chargeUpsizeQuantity;
        const isFullyPaid = item.isComplimentary
          ? paidUpsizeQuantity >= item.upsizeQuantity
          : paidQuantity >= item.quantity && paidUpsizeQuantity >= item.upsizeQuantity;

        await tx.orderItem.update({
          where: { id: item.id },
          data: {
            paidQuantity,
            paidUpsizeQuantity,
            isPaid: isFullyPaid,
            paidAt: isFullyPaid ? now : null,
            // Cada parte pagada queda vinculada al pago mediante PaymentDetail.
            paymentId: isFullyPaid ? createdPayment.id : null,
          },
        });
      }

      // 8. Actualizar estadía general
      if (stay) {
        const currentPaid = Number(stay.paidAmount || 0);
        const newPaid = Number((currentPaid + dto.amount).toFixed(2));

        // Verificar si quedan miembros con pago pendiente en la estadía
        const chargedMemberIds = membersToCharge.map((m) => m.id);
        const remainingUnpaidMembers = await tx.stayMember.count({
          where: {
            stayId: stay.id,
            id: chargedMemberIds.length > 0 ? { notIn: chargedMemberIds } : undefined,
            paymentStatus: { not: 'PAGADO' },
          },
        });

        // Verificar si quedan consumos adicionales con pago pendiente en la estadía
        const chargedItemIds = orderItemsToCharge.map((i) => i.id);
        const remainingItems = await tx.orderItem.findMany({
          where: {
            order: { stayId: stay.id },
            id: chargedItemIds.length > 0 ? { notIn: chargedItemIds } : undefined,
          },
          select: {
            isPaid: true,
            isComplimentary: true,
            upsizeQuantity: true,
            paidUpsizeQuantity: true,
          },
        });
        const remainingUnpaidItems = remainingItems.filter((item) =>
          item.isComplimentary
            ? item.upsizeQuantity > item.paidUpsizeQuantity
            : !item.isPaid,
        ).length;

        const isAmountSufficient =
          hasAuthorizedModification ||
          expectedPending - dto.amount <= MAX_OVERPAY_TOLERANCE;

        const allSettled =
          remainingUnpaidMembers === 0 &&
          remainingUnpaidItems === 0 &&
          !isPartialGroupPayment &&
          isAmountSufficient;

        const newPaymentStatus = allSettled ? 'PAGADO' : 'PENDIENTE';

        await tx.stay.update({
          where: { id: stay.id },
          data: {
            paidAmount: newPaid,
            paymentStatus: newPaymentStatus,
            ...(allSettled && stay.status === 'ACTIVA' ? { status: 'FINALIZADA', endTime: now } : {}),
            ...(allSettled && isExternalSale ? { timeCost: 0 } : (!stay.timeCost && allSettled ? { timeCost: newPaid } : {})),
          },
        });
      }

      return tx.payment.findUniqueOrThrow({
        where: { id: createdPayment.id },
        include: {
          stay: true,
          stayMember: true,
          details: {
            orderBy: { createdAt: 'asc' },
          },
          user: {
            select: {
              id: true,
              username: true,
              email: true,
              firstName: true,
              lastName: true,
            },
          },
        },
      });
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
        orderItems: selectedOrderItems.map((item) => ({
          id: item.id,
          name: item.menuItem.name,
          regular: {
            quantity: item.chargeQuantity,
            unitPrice: Number(item.menuItem.price || 0),
            subtotal: Number((Number(item.menuItem.price || 0) * item.chargeQuantity).toFixed(2)),
          },
          upsize: {
            quantity: item.chargeUpsizeQuantity,
            unitPrice: Number(item.upsizeUnitPrice || 0),
            subtotal: Number((Number(item.upsizeUnitPrice || 0) * item.chargeUpsizeQuantity).toFixed(2)),
          },
        })),
        cashShiftId: activeShift.id,
      },
    });

    return presentPayment(payment);
  }

  async getPendingStays() {
    const activePricingScheme = await this.pricingService.getActivePricingScheme();

    // Buscamos todas las estadías activas o finalizadas que tienen pagos pendientes
    const stays = await this.prisma.stay.findMany({
      where: {
        status: { in: ['ACTIVA', 'FINALIZADA'] },
        paymentStatus: { not: 'PAGADO' },
      },
      include: {
        members: {
          orderBy: { createdAt: 'asc' },
        },
        orders: {
          include: {
            items: {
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
      const additionalOrders = (s.orders || [])
        .flatMap((o) => o.items)
        .filter((item) => !item.isComplimentary || item.upsizeQuantity > item.paidUpsizeQuantity)
        .map((item) => ({
        id: item.id,
        menuItemId: item.menuItemId,
        name: item.menuItem.name,
        // El modal recibe únicamente las unidades que aún faltan cobrar,
        // manteniendo también el total original para mostrar el avance.
        quantity: item.isComplimentary ? 0 : Math.max(0, item.quantity - item.paidQuantity),
        totalQuantity: item.quantity,
        paidQuantity: item.paidQuantity,
        upsizeQuantity: Math.max(0, item.upsizeQuantity - item.paidUpsizeQuantity),
        totalUpsizeQuantity: item.upsizeQuantity,
        paidUpsizeQuantity: item.paidUpsizeQuantity,
        upsizeUnitPrice: Number(item.upsizeUnitPrice || 0),
        notes: item.notes,
        isComplimentary: item.isComplimentary,
        isPaid: item.isComplimentary
          ? item.paidUpsizeQuantity >= item.upsizeQuantity
          : item.isPaid,
        paidAt: item.paidAt,
        // =========================================================================
        // TODO: PRECIOS DE MENÚ
        // Cuando definas los precios fijos del menú, puedes agregarlos aquí:
        // unitPrice: item.menuItem.price || 0.00,
        // =========================================================================
        unitPrice: item.menuItem.price ? Number(item.menuItem.price) : 0,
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

      const unpaidItemsTotal = additionalOrders
        .filter((item) => !item.isPaid)
        .reduce((sum, item) => sum + item.unitPrice * item.quantity + item.upsizeUnitPrice * item.upsizeQuantity, 0);

      // El estado de cada integrante indica exactamente qué tiempo falta cobrar.
      // Para ventas externas no hay costo de tiempo de sala, solo consumos.
      const isExternalSale = Boolean(s.notes?.includes('VENTA_EXTERNA') || s.requestedHours === 0);
      const pendingTimeCost = isExternalSale
        ? 0
        : members.reduce((sum, m) => {
            if (m.paymentStatus === 'PAGADO') return sum;
            return sum + (m.timeCost ?? this.pricingService.getPriceForMinutes(m.elapsedMinutes, activePricingScheme));
          }, 0);

      const remainingBalance = Math.max(
        0,
        Number(
          (pendingTimeCost + unpaidItemsTotal).toFixed(2),
        ),
      );

      return {
        id: s.id,
        stayId: s.id,
        clientName: s.clientName,
        peopleCount: s.peopleCount,
        requestedHours: s.requestedHours,
        startTime: s.startTime,
        endTime: s.endTime,
        status: s.status,
        paymentStatus: s.paymentStatus,
        totalMinutes: stayElapsedMinutes,
        timeCost: s.timeCost ? Number(s.timeCost) : null,
        paidAmount: Number(s.paidAmount || 0),
        remainingBalance,
        user: s.user,
        members,
        finalizedUnpaidCount: finalizedUnpaidMembers.length,
        activeMembersCount: activeMembers.length,
        paidMembersCount: paidMembers.length,
        additionalOrders,
        isExternalSale,
        notes: s.notes,
        createdAt: s.createdAt,
      };
    });

    // Filtrar estadías saldadas y auto-sanar en BD si quedaron con estado activo/pendiente
    const pendingResult: typeof result = [];
    for (const s of result) {
      if (s.paymentStatus === 'PAGADO') continue;

      const unpaidMembersCount = (s.members || []).filter((m) => m.paymentStatus !== 'PAGADO').length;
      const unpaidOrdersCount = (s.additionalOrders || []).filter((o) => !o.isPaid).length;

      // Si no quedan integrantes por cobrar, no quedan consumos por cobrar y el saldo restante es 0
      if (unpaidMembersCount === 0 && unpaidOrdersCount === 0 && s.remainingBalance <= 0) {
        if (s.status === 'ACTIVA' || s.paymentStatus === 'PENDIENTE') {
          try {
            await this.prisma.stay.update({
              where: { id: s.id },
              data: {
                status: 'FINALIZADA',
                paymentStatus: 'PAGADO',
                endTime: s.endTime || now,
              },
            });
          } catch {}
        }
        continue;
      }

      pendingResult.push(s);
    }

    // Ordenar: primero los grupos que tienen miembros finalizados listos para cobrar
    return pendingResult.sort((a, b) => {
      if (a.finalizedUnpaidCount > 0 && b.finalizedUnpaidCount === 0) return -1;
      if (a.finalizedUnpaidCount === 0 && b.finalizedUnpaidCount > 0) return 1;
      return new Date(b.startTime).getTime() - new Date(a.startTime).getTime();
    });
  }

  async updatePaymentMethod(
    paymentId: string,
    method: 'EFECTIVO' | 'QR',
    userId: string,
  ) {
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: { cashShift: true },
    });

    if (!payment) {
      throw new NotFoundException('El cobro indicado no existe');
    }
    if (payment.status !== 'COMPLETADO') {
      throw new BadRequestException('Solo se puede corregir un cobro completado');
    }
    if (payment.method === 'MIXTO') {
      throw new BadRequestException('Los cobros mixtos no se pueden corregir desde esta acción');
    }
    if (!payment.cashShift || payment.cashShift.status !== 'ABIERTO') {
      throw new BadRequestException('Solo se puede corregir el método mientras el turno de caja esté abierto');
    }
    if (payment.method === method) {
      throw new BadRequestException('El cobro ya está registrado con ese método de pago');
    }

    const updated = await this.prisma.payment.update({
      where: { id: paymentId },
      data: {
        method,
        amountCash: method === 'EFECTIVO' ? payment.amount : null,
        amountQr: method === 'QR' ? payment.amount : null,
        // No se inventa efectivo recibido ni cambio al convertir desde/hacia QR.
        amountReceived: null,
        change: null,
      },
    });

    await this.auditService.log({
      action: 'PAYMENT_METHOD_CORRECTED',
      entity: 'Payment',
      entityId: paymentId,
      userId,
      details: {
        previousMethod: payment.method,
        correctedMethod: method,
        amount: Number(payment.amount),
        cashShiftId: payment.cashShiftId,
      },
    });

    return {
      ...updated,
      amount: Number(updated.amount),
      amountCash: updated.amountCash ? Number(updated.amountCash) : null,
      amountQr: updated.amountQr ? Number(updated.amountQr) : null,
      amountReceived: updated.amountReceived ? Number(updated.amountReceived) : null,
      change: updated.change ? Number(updated.change) : null,
    };
  }

  async getPaymentsHistory(
    limit = 50,
    offset = 0,
    filters: { date?: string; shiftType?: string } = {},
  ) {
    const safeLimit = Number.isFinite(limit) ? Math.min(Math.max(Math.trunc(limit), 1), 100) : 50;
    const safeOffset = Number.isFinite(offset) ? Math.max(Math.trunc(offset), 0) : 0;
    const where: Prisma.PaymentWhereInput = {};

    if (filters.date) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(filters.date)) {
        throw new BadRequestException('La fecha debe tener el formato AAAA-MM-DD');
      }
      const [year, month, day] = filters.date.split('-').map(Number);
      const validationDate = new Date(Date.UTC(year, month - 1, day));
      if (
        validationDate.getUTCFullYear() !== year ||
        validationDate.getUTCMonth() !== month - 1 ||
        validationDate.getUTCDate() !== day
      ) {
        throw new BadRequestException('La fecha indicada no es válida');
      }
      // Jornada civil de Bolivia (UTC-4), independiente de la zona del servidor.
      const start = new Date(`${filters.date}T00:00:00.000-04:00`);
      const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
      where.createdAt = { gte: start, lt: end };
    }

    if (filters.shiftType) {
      if (!['MANANA', 'TARDE'].includes(filters.shiftType)) {
        throw new BadRequestException('El turno debe ser MANANA o TARDE');
      }
      where.cashShift = { is: { shiftType: filters.shiftType as 'MANANA' | 'TARDE' } };
    }

    const [payments, total] = await Promise.all([
      this.prisma.payment.findMany({
        where,
        take: safeLimit,
        skip: safeOffset,
        orderBy: { createdAt: 'desc' },
        include: {
          user: {
            select: {
              id: true,
              username: true,
              email: true,
              firstName: true,
              lastName: true,
            },
          },
          stay: true,
          details: {
            orderBy: { createdAt: 'asc' },
          },
        },
      }),
      this.prisma.payment.count({ where }),
    ]);

    return {
      total,
      limit: safeLimit,
      offset: safeOffset,
      payments: payments.map(presentPayment),
    };
  }
}
