import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { MenuItem, OrderItem, Prisma, Stay, StayMember } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { PricingService } from '../settings/pricing.service.js';
import { CreatePaymentDto } from './dto/create-payment.dto.js';
import { STAY_TV_FEE_DESCRIPTION } from '../stays/stay-tv-fee.js';
import { formatStayStartTime } from '../stays/stay-start-time.js';
import { calculateBalances, getTenderAmounts, resolveTender, validateBalanceReduction } from '../cash/cash-balances.js';
import { UpdatePaymentMethodDto } from './dto/update-payment-method.dto.js';
import { presentPayment } from './payment-presenter.js';
import { yapaSlots } from '../orders/yapa.js';
import { isExternalSale as isExternalStay, paidExternalSaleAwaitingDelivery } from '../stays/external-sale.js';
import { CreateCheckoutDto } from './dto/create-checkout.dto.js';
import { checkoutRevision, checkoutStayInclude, type CheckoutStay, type PaymentQuote } from './payment-checkout.js';
import { createHmac, randomUUID } from 'node:crypto';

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
    private readonly config: ConfigService,
    private readonly jwt: JwtService,
  ) {}

  private async lockStay(tx: Prisma.TransactionClient, stayId: string) {
    await tx.$queryRaw`SELECT id FROM estadias WHERE id = ${stayId} FOR NO KEY UPDATE`;
  }

  private quoteSecret() {
    return createHmac('sha256', this.config.getOrThrow<string>('JWT_SECRET')).update('jararankhu:payment-quote').digest();
  }

  private readQuote(token: string, userId: string): PaymentQuote {
    try {
      const { quote } = this.jwt.verify<{ quote: PaymentQuote }>(token, {
        secret: this.quoteSecret(), algorithms: ['HS256'], audience: 'payment-quote',
      });
      if (quote?.userId === userId) return quote;
    } catch {
      // La ventana de pago se puede abrir de nuevo si su corte dejó de ser válido.
    }
    throw new BadRequestException('Vuelve a abrir el cobro desde Caja para tomar la hora actual.');
  }

  private async loadPayableStay(stayId: string) {
    const stay = await this.prisma.stay.findUnique({ where: { id: stayId }, include: checkoutStayInclude });
    if (!stay || !['ACTIVA', 'FINALIZADA'].includes(stay.status) || stay.paymentStatus === 'PAGADO') {
      throw new NotFoundException('La estadía ya no está disponible para cobrar');
    }
    if (isExternalStay(stay) && stay.orders.some(order => !order.sentAt && order.status === 'PENDIENTE' && order.items.length)) {
      throw new BadRequestException('Envía el pedido pendiente antes de cobrar la venta externa');
    }
    return stay;
  }

  private describeQuote(stay: CheckoutStay, quote: PaymentQuote, pricing: Awaited<ReturnType<PricingService['getActivePricingScheme']>>) {
    const selectedById = new Map(quote.members.map((member) => [member.id, member]));
    const pending = stay.members.filter((member) => member.paymentStatus !== 'PAGADO');
    const selected = pending.filter((member) => selectedById.has(member.id));
    if (selected.length !== quote.members.length || (!selected.length && pending.length > 0)) {
      throw new ConflictException('La selección cambió. Vuelve a elegir los integrantes en Caja.');
    }
    return {
      stay: this.describePendingStay(stay, new Date(), pricing),
      members: selected.map(({ id, name }) => {
        const { totalMinutes, timeCost } = selectedById.get(id)!;
        return { id, name, totalMinutes, timeCost };
      }),
      checkoutToken: this.jwt.sign({ quote }, { secret: this.quoteSecret(), algorithm: 'HS256', audience: 'payment-quote' }),
    };
  }

  async openCheckout(dto: CreateCheckoutDto, userId: string) {
    const cutoffAt = new Date();
    const stay = await this.loadPayableStay(dto.stayId);
    if (!await this.prisma.cashShift.findFirst({ where: { status: 'ABIERTO' }, select: { id: true } })) {
      throw new BadRequestException('Abre un turno de caja antes de cobrar');
    }
    const memberIds = new Set(dto.stayMemberIds);
    const selected = stay.members.filter((member) => memberIds.has(member.id) && member.paymentStatus !== 'PAGADO');
    if (selected.length !== memberIds.size) {
      throw new ConflictException('La selección cambió. Vuelve a elegir los integrantes en Caja.');
    }
    const pricing = await this.pricingService.getActivePricingScheme();
    const external = isExternalStay(stay);
    const members = selected.map((member) => {
      const end = member.status === 'FINALIZADO' && member.endTime ? member.endTime : cutoffAt;
      const totalMinutes = external ? 0 : member.status === 'FINALIZADO' && member.totalMinutes != null
        ? member.totalMinutes
        : Math.max(1, Math.ceil((end.getTime() - member.startTime.getTime()) / 60000));
      const timeCost = external ? 0 : Number(member.timeCost ?? this.pricingService.getPriceForMinutes(totalMinutes, pricing));
      return { id: member.id, endTime: end.toISOString(), totalMinutes, timeCost };
    });
    return this.describeQuote(stay, {
      attemptId: randomUUID(), stayId: stay.id, userId, cutoffAt: cutoffAt.toISOString(),
      pricingSchemeId: pricing.id, pricingVersionName: pricing.name, revision: checkoutRevision(stay), members,
    }, pricing);
  }

  async refreshCheckout(token: string, userId: string) {
    const quote = this.readQuote(token, userId);
    const stay = await this.loadPayableStay(quote.stayId);
    const pricing = await this.pricingService.getActivePricingScheme();
    return this.describeQuote(stay, { ...quote, revision: checkoutRevision(stay) }, pricing);
  }

  async processPayment(dto: CreatePaymentDto, userId: string) {
    if (!dto.checkoutToken) return this.processPaymentWithCheckout(dto, userId);
    const quote = this.readQuote(dto.checkoutToken, userId);
    const memberIds = new Set(dto.stayMemberIds?.length ? dto.stayMemberIds : dto.stayMemberId ? [dto.stayMemberId] : []);
    if (dto.stayId !== quote.stayId || memberIds.size !== quote.members.length ||
      quote.members.some(({ id }) => !memberIds.has(id))) {
      throw new BadRequestException('El cobro debe corresponder a los integrantes elegidos al abrirlo.');
    }
    try {
      return await this.prisma.$transaction(async (tx) => {
        await this.lockStay(tx, quote.stayId);
        const existing = await tx.payment.findUnique({ where: { checkoutAttemptId: quote.attemptId }, include: { stay: true, details: true } });
        if (existing) {
          if (existing.stayId !== quote.stayId || existing.userId !== userId) throw new ConflictException('El intento de cobro ya está registrado');
          return presentPayment(existing);
        }
        const stay = await tx.stay.findUnique({ where: { id: quote.stayId }, include: checkoutStayInclude });
        if (!stay || checkoutRevision(stay) !== quote.revision) {
          throw new ConflictException('La cuenta cambió. Revisa los consumos actualizados antes de volver a cobrar.');
        }
        return this.processPaymentWithCheckout(dto, userId, tx, quote);
      }, { isolationLevel: 'Serializable' });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') {
        throw new ConflictException('La cuenta cambió mientras se confirmaba el cobro. Revisa el detalle y vuelve a confirmar.');
      }
      throw error;
    }
  }

  private async processPaymentWithCheckout(dto: CreatePaymentDto, userId: string, transaction?: Prisma.TransactionClient, checkout?: PaymentQuote) {
    if (!['EFECTIVO', 'QR', 'MIXTO'].includes(dto.method)) {
      throw new BadRequestException('Solo se aceptan cobros en EFECTIVO, QR o una combinación de ambos');
    }
    // 0. Validar que exista tarifario activo en la base de datos
    const db = transaction ?? this.prisma;
    const activePricingScheme = checkout ? null : await this.pricingService.getActivePricingScheme();
    const pricingId = checkout?.pricingSchemeId ?? activePricingScheme!.id;
    const pricingName = checkout?.pricingVersionName ?? activePricingScheme!.name;
    const frozenMembers = new Map(checkout?.members.map((member) => [member.id, member]));

    // 1. Validar que exista turno de caja ABIERTO
    const activeShift = await db.cashShift.findFirst({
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
      const selectedMembersWithStay = await db.stayMember.findMany({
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
      stayMember = await db.stayMember.findUnique({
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
      stay = await db.stay.findUnique({
        where: { id: dto.stayId },
      });

      if (!stay) {
        throw new NotFoundException('Estadía no encontrada');
      }

      if (stay.paymentStatus === 'PAGADO') {
        throw new BadRequestException('Esta estadía ya se encuentra completamente pagada');
      }
    }

    if (stay?.status === 'PENDIENTE') {
      throw new BadRequestException('Debes iniciar la estadía antes de cobrarla');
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
      const unpaidMembers = await db.stayMember.findMany({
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
      const pendingChargeableItems = await db.orderItem.findMany({
        where: {
          order: { stayId: stay.id },
          status: { not: 'CANCELADO' },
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
          upsizeQuantity: item.upsizeQuantity - item.paidUpsizeQuantity,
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
      const foundOrderItems = await db.orderItem.findMany({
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
      if (foundOrderItems.some((item) => item.status === 'CANCELADO')) {
        throw new BadRequestException('No se pueden cobrar productos cancelados');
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
            : Math.min(remainingUpsizes, Math.max(0, item.paidQuantity + requestedQuantity - item.paidUpsizeQuantity))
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
    const cutoffAt = checkout ? new Date(checkout.cutoffAt) : now;
    const isExternalSale = Boolean(stay?.notes?.includes('VENTA_EXTERNA') || stay?.requestedHours === 0);

    const minutesForMember = (member: ChargeableMember) => {
      const frozen = frozenMembers.get(member.id);
      if (frozen) return frozen.totalMinutes;
      if (member.status === 'FINALIZADO' && member.totalMinutes != null) return member.totalMinutes;
      const end = member.status === 'FINALIZADO' && member.endTime ? member.endTime : cutoffAt;
      return Math.max(1, Math.ceil((end.getTime() - member.startTime.getTime()) / 60000));
    };

    const membersForPricing =
      selectedMembers.length > 0
        ? selectedMembers
        : stay
          ? await db.stayMember.findMany({
              where: { stayId: stay.id, paymentStatus: { not: 'PAGADO' } },
            })
          : [];

    const priceForMember = (m: ChargeableMember): number => {
      if (isExternalSale) return 0;
      const frozen = frozenMembers.get(m.id);
      if (frozen) return frozen.timeCost;
      const stored = m.timeCost !== null && m.timeCost !== undefined ? Number(m.timeCost) : null;
      if (!activePricingScheme) throw new ConflictException('Un integrante no tiene un corte vigente');
      return stored ?? this.pricingService.getPriceForMinutes(minutesForMember(m), activePricingScheme);
    };

    const pendingTvFee = stay && !stay.tvFeePaid ? Number(stay.tvFee || 0) : 0;
    const settlesGroup = mustChargeAllPendingAdditional ||
      (selectedMembers.length === 0 && (!hasSelectedOrderItems || membersForPricing.length === 0));
    if (dto.includeTvFee && pendingTvFee === 0) {
      throw new BadRequestException('El grupo no tiene un cargo de TV pendiente. Actualiza Caja.');
    }
    const tvFeeForPayment = settlesGroup || dto.includeTvFee ? pendingTvFee : 0;
    let expectedPending = tvFeeForPayment;

    if (isExternalSale) {
      expectedPending = 0;
    } else if (selectedMembers.length > 0) {
      for (const m of selectedMembers) {
        expectedPending += priceForMember(m);
      }
    } else if (stay && !hasSelectedOrderItems && !checkout) {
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
          expectedPending += Number(item.unitPrice) * item.chargeQuantity;
        }
        expectedPending += Number(item.upsizeUnitPrice || 0) * item.chargeUpsizeQuantity;
      }
    } else if (stay && (selectedMembers.length === 0 || isExternalSale)) {
      const unpaidItems = await db.orderItem.findMany({
        where: {
          order: { stayId: stay.id },
          isPaid: false,
          status: { not: 'CANCELADO' },
        },
        include: { menuItem: true },
      });

      for (const item of unpaidItems) {
        if (!item.isComplimentary) {
          expectedPending += Number(item.unitPrice) * (item.quantity - item.paidQuantity);
        }
        expectedPending += Number(item.upsizeUnitPrice || 0) * (item.upsizeQuantity - item.paidUpsizeQuantity);
      }
    }

    expectedPending = Number(expectedPending.toFixed(2));
    const unpaidAmount = Number((expectedPending - dto.amount).toFixed(2));
    const MAX_OVERPAY_TOLERANCE = 0.5;
    const hasAuthorizedModification = Boolean(
      dto.modificationReason?.trim() || (!checkout && dto.isAmountModified),
    );
    if (checkout && !hasAuthorizedModification && unpaidAmount !== 0) {
      throw new BadRequestException(`El monto debe coincidir con el total del cobro (${expectedPending.toFixed(2)} Bs)`);
    }

    if (!hasAuthorizedModification && expectedPending > 0 && dto.amount > expectedPending + MAX_OVERPAY_TOLERANCE) {
      throw new BadRequestException(
        `El monto a cobrar (${dto.amount.toFixed(2)} Bs) excede el saldo pendiente calculado (${expectedPending.toFixed(2)} Bs)`,
      );
    }

    if (!hasAuthorizedModification && tvFeeForPayment === 0 &&
      hasSelectedOrderItems && unpaidAmount > 0) {
      throw new BadRequestException('El monto debe incluir todos los adicionales y agrandados seleccionados');
    }

    // Un pago al grupo sin seleccionar integrantes/ítems puede ser parcial
    // (división de cuenta): en ese caso no se liquidan integrantes ni consumos.
    // Si cuenta con justificación / modificación autorizada, NO es pago parcial, es liquidación autorizada con descuento.
    const isPartialGroupPayment =
      !hasAuthorizedModification &&
      selectedMembers.length === 0 &&
      !hasSelectedOrderItems &&
      !dto.includeTvFee &&
      Boolean(stay) &&
      unpaidAmount > (tvFeeForPayment > 0 ? 0 : MAX_OVERPAY_TOLERANCE);

    const chargedTvFee = isPartialGroupPayment ? 0 : tvFeeForPayment;
    if (chargedTvFee > 0 && (
      dto.amount < chargedTvFee ||
      (!dto.modificationReason?.trim() && unpaidAmount > 0)
    )) {
      throw new BadRequestException('El cobro debe incluir el cargo completo por uso de TV');
    }

    // 4. Transacción: Crear pago, finalizar tiempo y actualizar estadía / miembros / pedidos
    const savePayment = async (tx: Prisma.TransactionClient) => {
      const currentShift = await tx.cashShift.findFirst({ where: { id: activeShift.id, status: 'ABIERTO' }, select: { id: true } });
      if (!currentShift) throw new BadRequestException('El turno de caja se cerró antes de registrar el cobro');
      if (stay && isExternalSale && await tx.orderItem.count({
        where: { order: { stayId: stay.id, sentAt: null, status: 'PENDIENTE' } },
      })) {
        throw new BadRequestException('Envía el pedido pendiente antes de cobrar la venta externa');
      }
      if (stay?.tvFee) {
        // Si cambió el saldo desde la validación, el cajero debe recalcular toda la cuenta.
        const claim = await tx.stay.updateMany({
          where: {
            id: stay.id,
            paymentStatus: stay.paymentStatus,
            paidAmount: stay.paidAmount,
            tvFeePaid: stay.tvFeePaid,
          },
          data: {
            paidAmount: { increment: dto.amount },
            tvFeePaid: stay.tvFeePaid || chargedTvFee > 0,
          },
        });
        if (claim.count === 0) {
          throw new BadRequestException('La cuenta cambió durante el cobro. Actualiza Caja e inténtalo nuevamente.');
        }
      }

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
          where: { order: { stayId: stay.id }, isPaid: false, status: { not: 'CANCELADO' } },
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
        paymentTotalMinutes = checkout ? 0 :
          stay.totalMinutes ??
          Math.max(1, Math.ceil((now.getTime() - new Date(stay.startTime).getTime()) / 60000));
      } else if (membersToCharge.length > 0) {
        paymentStartTime = new Date(membersToCharge[0].startTime);
        const minsList = membersToCharge.map(minutesForMember);
        paymentTotalMinutes = Math.max(...minsList);
      } else if (stay) {
        paymentStartTime = new Date(stay.startTime);
        paymentTotalMinutes =
          stay.totalMinutes ??
          Math.max(1, Math.ceil((cutoffAt.getTime() - new Date(stay.startTime).getTime()) / 60000));
      }

      // Determinar notas automáticas si no se colocaron manuales
      const autoNotes = stay && isExternalSale
        ? `Venta Externa - ${formatStayStartTime(stay.startTime)}`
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
          ...(checkout ? { checkoutAttemptId: checkout.attemptId } : {}),
          cashShiftId: activeShift.id,
          pricingSchemeId: pricingId,
          pricingVersionName: pricingName,
          userId,
          peopleCount: chargedPeopleCount,
          startTime: paymentStartTime,
          endTime: checkout ? cutoffAt : now,
          totalMinutes: paymentTotalMinutes,
          method,
          amount: dto.amount,
          amountCash: amountCash > 0 ? amountCash : (method === 'EFECTIVO' ? dto.amount : null),
          amountQr: amountQr > 0 ? amountQr : (method === 'QR' ? dto.amount : null),
          amountReceived,
          change,
          status: 'COMPLETADO',
          isAmountModified: Boolean(dto.isAmountModified || hasAuthorizedModification),
          originalAmount: checkout ? (hasAuthorizedModification ? expectedPending : null) : dto.originalAmount
            ? new Prisma.Decimal(dto.originalAmount)
            : (hasAuthorizedModification ? new Prisma.Decimal(expectedPending) : null),
          modificationReason: dto.modificationReason ? dto.modificationReason.trim() : null,
          notes: dto.notes ? dto.notes.trim() : autoNotes,
        },
      });

      if (chargedTvFee > 0) {
        await tx.paymentDetail.create({
          data: {
            paymentId: createdPayment.id,
            type: 'OTRO',
            description: STAY_TV_FEE_DESCRIPTION,
            quantity: 1,
            unitPrice: chargedTvFee,
            subtotal: chargedTvFee,
          },
        });
      }

      // 6. Crear detalles de pago para cada integrante liquidado (ESTADIA) con fotografía de tarifa y tiempo
      for (const m of membersToCharge) {
        const frozen = frozenMembers.get(m.id);
        const memberEnd = frozen ? new Date(frozen.endTime) : m.status === 'FINALIZADO' && m.endTime ? m.endTime : now;
        const memberMinutes = minutesForMember(m);
        const memberPrice = priceForMember(m);

        if (!isExternalSale && memberPrice > 0) {
          await tx.paymentDetail.create({
            data: {
              paymentId: createdPayment.id,
              type: 'ESTADIA',
              description: `Estadía de ${m.name} (${memberMinutes} min · ${pricingName})`,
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
          const unitPrice = Number(item.unitPrice);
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
            status: { not: 'CANCELADO' },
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

        const hasPartiallyChargedItems = orderItemsToCharge.some((item) =>
          (!item.isComplimentary && item.paidQuantity + item.chargeQuantity < item.quantity) ||
          item.paidUpsizeQuantity + item.chargeUpsizeQuantity < item.upsizeQuantity,
        );
        const allSettled =
          remainingUnpaidMembers === 0 &&
          remainingUnpaidItems === 0 &&
          !hasPartiallyChargedItems &&
          pendingTvFee === chargedTvFee &&
          !isPartialGroupPayment &&
          isAmountSufficient;

        const newPaymentStatus = allSettled ? 'PAGADO' : 'PENDIENTE';

        await tx.stay.update({
          where: { id: stay.id },
          data: {
            ...(!stay.tvFee ? { paidAmount: { increment: dto.amount } } : {}),
            paymentStatus: newPaymentStatus,
            ...(allSettled && stay.status === 'ACTIVA' ? { status: 'FINALIZADA', endTime: checkout ? cutoffAt : now } : {}),
            ...(allSettled && isExternalSale ? { timeCost: 0 } : (!stay.timeCost && allSettled ? { timeCost: newPaid - Number(stay.tvFee || 0) } : {})),
          },
        });
      }

      const savedPayment = await tx.payment.findUniqueOrThrow({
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
      return { payment: savedPayment, chargedOrderItems: orderItemsToCharge };
    };
    const { payment, chargedOrderItems } = transaction ? await savePayment(transaction)
      : await this.prisma.$transaction(savePayment, { isolationLevel: 'Serializable' });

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
        ...(checkout ? { checkoutAttemptId: checkout.attemptId, cutoffAt: cutoffAt.toISOString() } : {}),
        ...(chargedTvFee > 0 ? { tvFee: chargedTvFee } : {}),
        orderItems: chargedOrderItems.map((item) => ({
          id: item.id,
          name: item.menuItem.name,
          regular: {
            quantity: item.chargeQuantity,
            unitPrice: Number(item.unitPrice),
            subtotal: Number((Number(item.unitPrice) * item.chargeQuantity).toFixed(2)),
          },
          upsize: {
            quantity: item.chargeUpsizeQuantity,
            unitPrice: Number(item.upsizeUnitPrice || 0),
            subtotal: Number((Number(item.upsizeUnitPrice || 0) * item.chargeUpsizeQuantity).toFixed(2)),
          },
        })),
        cashShiftId: activeShift.id,
      },
    }, ...(transaction ? [transaction] as const : []));

    return presentPayment(payment);
  }

  private describePendingStay(s: CheckoutStay, now: Date, activePricingScheme: Awaited<ReturnType<PricingService['getActivePricingScheme']>>) {
    const orderItems = (s.orders || []).flatMap((o) => o.items);
    const closedYapas = new Set<string>();
    for (const item of orderItems) {
      if (item.yapaMemberId && (item.status === 'CANCELADO' || item.status === 'ENTREGADO' ||
        item.deliveredRegularQuantity >= item.quantity)) {
        closedYapas.add(`${item.yapaMemberId}:${item.yapaAfterMinutes}`);
      }
    }
    const additionalOrders = orderItems
      .filter((item) => item.status !== 'CANCELADO' &&
        (!item.isComplimentary || item.upsizeQuantity > item.paidUpsizeQuantity))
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
      // =========================================================================
      unitPrice: Number(item.unitPrice),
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
        yapaPending: s.status === 'ACTIVA' && m.status === 'ACTIVO' && m.paymentStatus !== 'PAGADO' && !isExternalStay(s)
          ? yapaSlots(s.yapaThresholds ?? [], s.startTime, m.startTime)
            .filter(({ afterMinutes }) => !closedYapas.has(`${m.id}:${afterMinutes}`))
            .map(({ ordinal, availableAt }) => ({ ordinal, availableAt }))
          : [],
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

    const pendingTvFee = s.tvFeePaid ? 0 : Number(s.tvFee || 0);
    const remainingBalance = Math.max(
      0,
      Number(
        (pendingTimeCost + unpaidItemsTotal + pendingTvFee).toFixed(2),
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
      pendingTvFee,
      tvFeePaid: s.tvFeePaid,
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
  }

  async getPendingStays() {
    const activePricingScheme = await this.pricingService.getActivePricingScheme();

    const stays = await this.prisma.stay.findMany({
      where: {
        OR: [
          { status: { in: ['ACTIVA', 'FINALIZADA'] }, paymentStatus: { not: 'PAGADO' } },
          paidExternalSaleAwaitingDelivery,
        ],
      },
      include: checkoutStayInclude,
      orderBy: { startTime: 'desc' },
    });
    const now = new Date();
    const result = stays.map((stay) => this.describePendingStay(stay, now, activePricingScheme));

    // Filtrar estadías saldadas y auto-sanar en BD si quedaron con estado activo/pendiente
    const pendingResult: typeof result = [];
    for (const s of result) {
      if (s.paymentStatus === 'PAGADO') {
        pendingResult.push(s);
        continue;
      }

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

  async updatePaymentMethod(paymentId: string, dto: UpdatePaymentMethodDto, userId: string) {
    const updated = await this.prisma.$transaction(async (tx) => {
      const payment = await tx.payment.findUnique({
        where: { id: paymentId },
        include: {
          cashShift: { include: { movements: true, payments: { where: { status: 'COMPLETADO' } } } },
        },
      });
      if (!payment) throw new NotFoundException('El cobro indicado no existe');
      if (payment.status !== 'COMPLETADO') {
        throw new BadRequestException('Solo se puede corregir un cobro completado');
      }
      const shift = payment.cashShift;
      if (!shift || shift.status !== 'ABIERTO') {
        throw new BadRequestException('Solo se puede corregir un cobro mientras el turno de caja esté abierto');
      }

      const amount = Number(payment.amount);
      if (dto.amount != null && dto.amount !== amount) {
        throw new BadRequestException('El total de la corrección debe coincidir con el monto registrado');
      }
      const split = resolveTender(dto.method, amount, dto);
      const original = getTenderAmounts(payment);
      if (payment.method === dto.method &&
        original.amountCash === split.amountCash && original.amountQr === split.amountQr) {
        throw new BadRequestException('El cobro ya tiene ese monto y distribución');
      }
      const balances = calculateBalances(Number(shift.initialCash), shift.payments, shift.movements);
      validateBalanceReduction(balances, {
        amountCash: split.amountCash - original.amountCash,
        amountQr: split.amountQr - original.amountQr,
      });

      const current = await tx.payment.update({
        where: { id: paymentId },
        data: {
          method: dto.method,
          amountCash: split.amountCash || null,
          amountQr: split.amountQr || null,
          ...(split.amountCash !== original.amountCash ? { amountReceived: null, change: null } : {}),
        },
      });
      await this.auditService.log({
        action: 'PAYMENT_METHOD_CORRECTED',
        entity: 'Payment',
        entityId: paymentId,
        userId,
        details: {
          previousMethod: payment.method,
          correctedMethod: dto.method,
          amount,
          cashShiftId: shift.id,
          previous: { method: payment.method, amount, ...original,
            amountReceived: payment.amountReceived == null ? null : Number(payment.amountReceived),
            change: payment.change == null ? null : Number(payment.change) },
          current: { method: dto.method, amount, ...split,
            amountReceived: current.amountReceived == null ? null : Number(current.amountReceived),
            change: current.change == null ? null : Number(current.change) },
        },
      }, tx);
      return current;
    }, { isolationLevel: 'Serializable' });

    return {
      ...updated,
      amount: Number(updated.amount),
      originalAmount: updated.originalAmount == null ? null : Number(updated.originalAmount),
      amountCash: updated.amountCash == null ? null : Number(updated.amountCash),
      amountQr: updated.amountQr == null ? null : Number(updated.amountQr),
      amountReceived: updated.amountReceived == null ? null : Number(updated.amountReceived),
      change: updated.change == null ? null : Number(updated.change),
    };
  }

  async getPaymentsHistory(
    limit = 50,
    offset = 0,
    filters: { date?: string; shiftType?: string } = {},
    isAdmin = true,
  ) {
    const todayBolivia = new Intl.DateTimeFormat('sv-SE', {
      timeZone: 'America/La_Paz',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());

    // Para el cajero, el día civil de Bolivia prevalece sobre la fecha solicitada.
    const effectiveDate = isAdmin ? (filters.date || undefined) : todayBolivia;
    const effectiveShiftType = filters.shiftType;

    const safeLimit = Number.isFinite(limit) ? Math.min(Math.max(Math.trunc(limit), 1), 100) : 50;
    const safeOffset = Number.isFinite(offset) ? Math.max(Math.trunc(offset), 0) : 0;
    const where: Prisma.PaymentWhereInput = {};

    if (effectiveDate) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(effectiveDate)) {
        throw new BadRequestException('La fecha debe tener el formato AAAA-MM-DD');
      }
      const [year, month, day] = effectiveDate.split('-').map(Number);
      const validationDate = new Date(Date.UTC(year, month - 1, day));
      if (
        validationDate.getUTCFullYear() !== year ||
        validationDate.getUTCMonth() !== month - 1 ||
        validationDate.getUTCDate() !== day
      ) {
        throw new BadRequestException('La fecha indicada no es válida');
      }
      // Jornada civil de Bolivia (UTC-4), independiente de la zona del servidor.
      const start = new Date(`${effectiveDate}T00:00:00.000-04:00`);
      const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
      where.createdAt = { gte: start, lt: end };
    }

    if (effectiveShiftType) {
      if (!['MANANA', 'TARDE'].includes(effectiveShiftType)) {
        throw new BadRequestException('El turno debe ser MANANA o TARDE');
      }
      where.cashShift = { is: { shiftType: effectiveShiftType as 'MANANA' | 'TARDE' } };
    }

    const [payments, total] = await Promise.all([
      this.prisma.payment.findMany({
        where,
        take: safeLimit,
        skip: safeOffset,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        include: {
          cashShift: { select: { shiftType: true } },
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
      payments: payments.map(({ cashShift, ...payment }) => ({
        ...presentPayment(payment),
        shiftType: cashShift?.shiftType ?? null,
      })),
    };
  }
}
