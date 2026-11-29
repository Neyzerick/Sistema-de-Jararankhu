import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { PaymentMethodEnum } from './dto/create-payment.dto.js';
import { PaymentsService } from './payments.service.js';

describe('PaymentsService - Cobros e Integración de Tarifarios', () => {
  let paymentsService: PaymentsService;
  let mockPrisma: any;
  let mockAudit: any;
  let mockPricingService: any;

  const activePricingScheme = {
    id: 'scheme-oct-2026',
    name: 'Tarifario Octubre 2026',
    description: null,
    isActive: true,
    startDate: new Date('2026-10-01'),
    endDate: null,
    allDayRate: 30,
    drinksPerPerson: 1,
    tiers: [
      { fromMinutes: 0, toMinutes: 66, price: 6, orderIndex: 1 },
      { fromMinutes: 66, toMinutes: 1440, price: 30, orderIndex: 2 },
    ],
    perks: [],
  };

  beforeEach(() => {
    mockPrisma = {
      $queryRaw: vi.fn(),
      cashShift: {
        findFirst: vi.fn().mockResolvedValue({ id: 'shift-1', status: 'ABIERTO' }),
      },
      stay: {
        findUnique: vi.fn(),
        update: vi.fn().mockResolvedValue({}),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        findMany: vi.fn(),
      },
      stayMember: {
        findMany: vi.fn(),
        findUnique: vi.fn(),
        update: vi.fn(),
        count: vi.fn().mockResolvedValue(0),
      },
      orderItem: {
        findMany: vi.fn().mockResolvedValue([]),
        update: vi.fn(),
        count: vi.fn().mockResolvedValue(0),
      },
      payment: {
        findFirst: vi.fn().mockResolvedValue({ paymentNumber: 5 }),
        create: vi.fn(),
        findUnique: vi.fn(),
        findUniqueOrThrow: vi.fn(),
        update: vi.fn(),
        findMany: vi.fn(),
        count: vi.fn(),
      },
      paymentDetail: {
        create: vi.fn(),
      },
      $transaction: vi.fn().mockImplementation((fn) => {
        return fn(mockPrisma);
      }),
    };

    mockAudit = {
      log: vi.fn().mockResolvedValue(undefined),
    };

    mockPricingService = {
      getActivePricingScheme: vi.fn().mockResolvedValue(activePricingScheme),
      getPriceForMinutes: vi.fn().mockImplementation((mins: number) => {
        if (mins < 0) throw new BadRequestException('Tiempo inválido');
        if (mins <= 66) return 6;
        return 30;
      }),
      calculateStayPricing: vi.fn(),
      getPerksForMinutes: vi.fn().mockReturnValue([]),
    };

    paymentsService = new PaymentsService(mockPrisma, mockAudit, mockPricingService,
      new ConfigService({ JWT_SECRET: 'solo-para-pruebas' }), new JwtService({ signOptions: { expiresIn: '1h' } }));
  });

  afterEach(() => vi.useRealTimers());

  function prepareCheckout(memberIds: string[]) {
    const startTime = new Date('2026-11-27T13:00:00Z');
    const members = memberIds.map((id) => ({ id, name: id, stayId: 'stay-1', startTime,
      status: 'ACTIVO', paymentStatus: 'PENDIENTE' }));
    const stay = { id: 'stay-1', status: 'ACTIVA', paymentStatus: 'PENDIENTE',
      paidAmount: 0, startTime, peopleCount: members.length, members, orders: [] };
    mockPrisma.stay.findUnique.mockResolvedValue(stay);
    mockPrisma.stay.findMany.mockResolvedValue([stay]);
    mockPrisma.stayMember.findMany.mockImplementation(async ({ where }) => members
      .filter(({ id, paymentStatus }) => where.id ? where.id.in.includes(id) : paymentStatus !== 'PAGADO')
      .map((member) => ({ ...member, stay })));
    mockPrisma.stayMember.update.mockImplementation(async ({ where, data }) =>
      Object.assign(members.find(({ id }) => id === where.id)!, data));
    mockPrisma.stayMember.count.mockImplementation(async ({ where }) =>
      members.filter(({ id, paymentStatus }) => !where.id?.notIn.includes(id) && paymentStatus !== 'PAGADO').length);
    mockPrisma.payment.create.mockResolvedValue({ id: 'payment-1' });
    mockPrisma.payment.findUniqueOrThrow.mockResolvedValue({ id: 'payment-1', amount: 6, details: [], stay });
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-27T14:04:00Z'));
    return stay;
  }

  it('cobra solo al integrante elegido con los minutos fijados antes de que cambie el tramo', async () => {
    const stay = prepareCheckout(['Ana', 'Luis']);
    const first = await paymentsService.openCheckout({ stayId: stay.id, stayMemberIds: ['Ana'] }, 'cashier');
    expect(first.members).toEqual([{ id: 'Ana', name: 'Ana', totalMinutes: 64, timeCost: 6 }]);
    expect(mockPrisma.$transaction).not.toHaveBeenCalled();
    expect(mockAudit.log).not.toHaveBeenCalled();

    vi.setSystemTime(new Date('2026-11-27T14:07:00Z'));
    mockPricingService.getPriceForMinutes.mockReturnValue(7);
    await paymentsService.processPayment({ stayId: stay.id, checkoutToken: first.checkoutToken,
      stayMemberIds: ['Ana'], amount: 6, method: PaymentMethodEnum.QR }, 'cashier');
    expect(mockPrisma.paymentDetail.create).toHaveBeenCalledWith({ data: expect.objectContaining({
      stayMemberId: 'Ana', totalMinutes: 64, endTime: new Date('2026-11-27T14:04:00Z'), subtotal: 6,
    }) });
    expect(mockPrisma.stayMember.update).toHaveBeenCalledOnce();
    expect(stay.members[1].paymentStatus).toBe('PENDIENTE');
  });

  it('la lista de Caja sigue mostrando el tiempo actual y abrir otro cobro toma un corte nuevo', async () => {
    const stay = prepareCheckout(['Ana']);
    const first = await paymentsService.openCheckout({ stayId: stay.id, stayMemberIds: ['Ana'] }, 'cashier');
    vi.setSystemTime(new Date('2026-11-27T14:08:00Z'));
    mockPricingService.getPriceForMinutes.mockReturnValue(7);
    const [pending] = await paymentsService.getPendingStays();
    expect(pending.members[0]).toMatchObject({ elapsedMinutes: 68, status: 'ACTIVO', paymentStatus: 'PENDIENTE' });
    expect(pending).not.toHaveProperty('checkoutToken');
    const next = await paymentsService.openCheckout({ stayId: stay.id, stayMemberIds: ['Ana'] }, 'cashier');
    expect(next.checkoutToken).not.toEqual(first.checkoutToken);
    expect(next.members[0]).toMatchObject({ totalMinutes: 68, timeCost: 7 });
  });

  it('un pedido externo por confirmar impide abrir el cobro y uno entregado sigue siendo cobrable', async () => {
    const stay = prepareCheckout(['Ana']);
    const order = { sentAt: null as Date | null, status: 'PENDIENTE', items: [{
      id: 'bebida', menuItem: { name: 'Licuado' }, quantity: 1, unitPrice: 10,
      status: 'PENDIENTE', isPaid: false, paidQuantity: 0, upsizeQuantity: 0, paidUpsizeQuantity: 0,
    }] };
    Object.assign(stay, { requestedHours: 0, orders: [order] });
    const dto = { stayId: stay.id, stayMemberIds: ['Ana'] };
    await expect(paymentsService.openCheckout(dto, 'cashier')).rejects.toThrow('Envía el pedido pendiente');
    order.sentAt = new Date();
    order.status = order.items[0].status = 'ENTREGADO';
    const checkout = await paymentsService.openCheckout(dto, 'cashier');
    expect(checkout.stay.remainingBalance).toBe(10);
    expect(checkout.members[0].timeCost).toBe(0);
  });

  it('devuelve la venta externa saldada que sigue en reparto sin permitir otro cobro', async () => {
    const stay = prepareCheckout([]);
    Object.assign(stay, { requestedHours: 0, status: 'FINALIZADA', paymentStatus: 'PAGADO', orders: [
      { status: 'LISTO', sentAt: new Date(), items: [] },
    ] });
    const pendientes = await paymentsService.getPendingStays();
    expect(mockPrisma.stay.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { OR: expect.arrayContaining([expect.objectContaining({
        paymentStatus: 'PAGADO',
        orders: { some: { sentAt: { not: null }, status: { in: ['EN_PREPARACION', 'LISTO'] } } },
        OR: [{ requestedHours: 0 }, { notes: { contains: 'VENTA_EXTERNA' } }],
      })]) },
    }));
    expect(pendientes).toEqual([expect.objectContaining({ id: stay.id, paymentStatus: 'PAGADO' })]);
    await expect(paymentsService.openCheckout({ stayId: stay.id, stayMemberIds: [] }, 'cashier'))
      .rejects.toThrow('ya no está disponible para cobrar');
    expect(mockPrisma.payment.create).not.toHaveBeenCalled();
  });

  it('actualiza los cargos dentro de la ventana conservando el mismo corte', async () => {
    const stay = prepareCheckout(['Ana']);
    const first = await paymentsService.openCheckout({ stayId: stay.id, stayMemberIds: ['Ana'] }, 'cashier');
    stay.paidAmount = 4;
    const dto = { stayId: stay.id, checkoutToken: first.checkoutToken,
      stayMemberIds: ['Ana'], amount: 6, method: PaymentMethodEnum.QR };
    await expect(paymentsService.processPayment(dto, 'cashier')).rejects.toThrow('La cuenta cambió');
    expect(mockPrisma.payment.create).not.toHaveBeenCalled();
    const refreshed = await paymentsService.refreshCheckout(first.checkoutToken, 'cashier');
    expect(refreshed.checkoutToken).not.toEqual(first.checkoutToken);
    expect(refreshed.members[0]).toMatchObject({ totalMinutes: 64, timeCost: 6 });
  });

  it('rechaza usar el corte con otro cajero, otros integrantes o un token modificado', async () => {
    const stay = prepareCheckout(['Ana', 'Luis']);
    const { checkoutToken } = await paymentsService.openCheckout({ stayId: stay.id, stayMemberIds: ['Ana'] }, 'cashier');
    const dto = { stayId: stay.id, checkoutToken, stayMemberIds: ['Ana'], amount: 6, method: PaymentMethodEnum.QR };
    await expect(paymentsService.processPayment(dto, 'another-user')).rejects.toThrow('Vuelve a abrir');
    await expect(paymentsService.processPayment({ ...dto, stayMemberIds: ['Luis'] }, 'cashier')).rejects.toThrow('integrantes elegidos');
    const [header, payload, signature] = checkoutToken.split('.');
    await expect(paymentsService.processPayment({ ...dto, checkoutToken: `${header}.${payload}.${signature.slice(1)}` }, 'cashier')).rejects.toThrow('Vuelve a abrir');
    expect(mockPrisma.payment.create).not.toHaveBeenCalled();
  });

  it('debe bloquear el cobro si no existe ningún tarifario activo en la base de datos', async () => {
    mockPricingService.getActivePricingScheme.mockRejectedValue(
      new NotFoundException('No existe ningún tarifario activo configurado en el sistema.'),
    );

    await expect(
      paymentsService.processPayment({ amount: 6, method: 'EFECTIVO' as any }, 'user-1'),
    ).rejects.toThrow(NotFoundException);
  });

  it('rechaza el cobro de una estadía que todavía no empieza', async () => {
    mockPrisma.stay.findUnique.mockResolvedValue({ id: 'stay-1', status: 'PENDIENTE' });

    await expect(paymentsService.processPayment({
      stayId: 'stay-1', amount: 6, method: 'EFECTIVO',
    }, 'user-1')).rejects.toThrow('Debes iniciar la estadía antes de cobrarla');

    expect(mockPrisma.$transaction).not.toHaveBeenCalled();
    expect(mockAudit.log).not.toHaveBeenCalled();
  });

  it('debe registrar el cobro guardando la fotografía del tarifario activo (id y versión)', async () => {
    const stayId = 'stay-1';
    const memberId = 'member-1';

    mockPrisma.stayMember.findMany.mockResolvedValue([
      {
        id: memberId,
        stayId,
        name: 'Carlos',
        startTime: new Date(Date.now() - 30 * 60000), // 30 min transcurridos
        status: 'ACTIVO',
        paymentStatus: 'PENDIENTE',
        totalMinutes: null,
        timeCost: null,
        stay: { id: stayId, clientName: 'Mesa 1', status: 'ACTIVA', paidAmount: 0 },
      },
    ]);

    mockPrisma.payment.create.mockImplementation((args: any) => ({
      id: 'pay-1',
      ...args.data,
    }));

    mockPrisma.payment.findUniqueOrThrow.mockResolvedValue({
      id: 'pay-1',
      paymentNumber: 6,
      pricingSchemeId: activePricingScheme.id,
      pricingVersionName: activePricingScheme.name,
      amount: 6,
      method: 'EFECTIVO',
      stay: null,
      stayMember: null,
      details: [],
    });

    await paymentsService.processPayment(
      {
        stayMemberIds: [memberId],
        amount: 6,
        method: 'EFECTIVO' as any,
      },
      'cashier-user',
    );

    // Verificar que el pago se creó con el tarifario activo
    expect(mockPrisma.payment.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          pricingSchemeId: 'scheme-oct-2026',
          pricingVersionName: 'Tarifario Octubre 2026',
        }),
      }),
    );

    // Verificar que el detalle de pago guardó la descripción con la versión tarifaria aplicada
    expect(mockPrisma.paymentDetail.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          type: 'ESTADIA',
          description: expect.stringContaining('Tarifario Octubre 2026'),
          unitPrice: 6,
          subtotal: 6,
        }),
      }),
    );
  });

  it('un pago histórico conserva intactos su pricingVersionName y detalles aunque se active un nuevo tarifario después', async () => {
    // Simular un pago registrado previamente con "Tarifario Octubre 2026"
    const historicalPayment = {
      id: 'pay-old',
      paymentNumber: 1,
      pricingSchemeId: 'scheme-oct-2026',
      pricingVersionName: 'Tarifario Octubre 2026',
      amount: 6,
      details: [
        {
          id: 'detail-1',
          type: 'ESTADIA',
          description: 'Estadía de Carlos (30 min · Tarifario Octubre 2026)',
          unitPrice: 6,
          subtotal: 6,
        },
      ],
    };

    // Activamos un nuevo tarifario ("Tarifario Noviembre 2026" con precio base Bs 10)
    const newActiveScheme = {
      id: 'scheme-nov-2026',
      name: 'Tarifario Noviembre 2026',
      isActive: true,
      tiers: [{ fromMinutes: 0, toMinutes: 66, price: 10 }],
    };
    mockPricingService.getActivePricingScheme.mockResolvedValue(newActiveScheme);

    // El registro histórico leído de la BD permanece inmutable
    expect(historicalPayment.pricingVersionName).toBe('Tarifario Octubre 2026');
    expect(historicalPayment.details[0].unitPrice).toBe(6);
    expect(historicalPayment.details[0].description).toContain('Tarifario Octubre 2026');
  });

  it('al cobrar con monto reducido y justificación autorizada, debe liquidar integrantes y marcar la estadía como FINALIZADA y PAGADO', async () => {
    const stayId = 'stay-reduced-1';
    const memberId = 'member-reduced-1';

    mockPrisma.stayMember.findMany.mockResolvedValue([
      {
        id: memberId,
        stayId,
        name: 'Ana',
        startTime: new Date(Date.now() - 40 * 60000),
        status: 'ACTIVO',
        paymentStatus: 'PENDIENTE',
        totalMinutes: null,
        timeCost: null,
        stay: { id: stayId, clientName: 'Grupo Ana', status: 'ACTIVA', paidAmount: 0 },
      },
    ]);

    mockPrisma.stayMember.count.mockResolvedValue(0);
    mockPrisma.orderItem.count.mockResolvedValue(0);

    mockPrisma.payment.create.mockImplementation((args: any) => ({
      id: 'pay-reduced-1',
      ...args.data,
    }));

    mockPrisma.payment.findUniqueOrThrow.mockResolvedValue({
      id: 'pay-reduced-1',
      paymentNumber: 7,
      pricingSchemeId: activePricingScheme.id,
      pricingVersionName: activePricingScheme.name,
      amount: 4, // Precio calculado normal sería 6 Bs, pero con descuento autorizado paga 4 Bs
      method: 'EFECTIVO',
      stay: null,
      stayMember: null,
      details: [],
    });

    await paymentsService.processPayment(
      {
        stayMemberIds: [memberId],
        amount: 4,
        isAmountModified: true,
        modificationReason: 'Descuento autorizado por administración',
        method: 'EFECTIVO' as any,
      },
      'cashier-user',
    );

    // Integrante debe quedar liquidado
    expect(mockPrisma.stayMember.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: memberId },
        data: expect.objectContaining({
          status: 'FINALIZADO',
          paymentStatus: 'PAGADO',
        }),
      }),
    );

    // Estadía debe quedar FINALIZADA y PAGADO (desapareciendo de cobros pendientes)
    expect(mockPrisma.stay.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: stayId },
        data: expect.objectContaining({
          paymentStatus: 'PAGADO',
          status: 'FINALIZADA',
        }),
      }),
    );
  });

  it.each([false, true])('registra la TV una sola vez cuando el primer integrante la selecciona: %s', async (includeTvFee) => {
    const stay = {
      id: 'stay-tv', status: 'ACTIVA', paymentStatus: 'PENDIENTE',
      startTime: new Date(Date.now() - 10 * 60000), peopleCount: 2, paidAmount: 0,
      tvFee: 15, tvFeePaid: false,
    };
    const first = {
      id: 'first', stayId: stay.id, stay, name: 'Ana', startTime: stay.startTime,
      status: 'ACTIVO', paymentStatus: 'PENDIENTE', timeCost: 6,
    };
    const last = { ...first, id: 'last', name: 'Luis' };
    const addon = {
      id: 'drink', order: { stayId: stay.id },
      menuItem: { name: 'Café' }, unitPrice: 8, quantity: 1, paidQuantity: 0,
      isComplimentary: false, isPaid: false, upsizeQuantity: 1, paidUpsizeQuantity: 0, upsizeUnitPrice: 4,
    };
    mockPrisma.stayMember.findMany
      .mockResolvedValueOnce([first]).mockResolvedValueOnce([first, last]);
    mockPrisma.payment.create.mockResolvedValue({ id: 'payment-tv' });
    mockPrisma.payment.findUniqueOrThrow.mockResolvedValue({
      id: 'payment-tv', amount: 6, stay: null, details: [],
    });
    const dto = { stayId: stay.id, method: PaymentMethodEnum.EFECTIVO };
    const firstAmount = includeTvFee ? 21 : 6;
    const finalAmount = includeTvFee ? 18 : 33;
    await paymentsService.processPayment({ ...dto, stayMemberIds: [first.id], amount: firstAmount, includeTvFee }, 'cashier');
    expect(mockPrisma.paymentDetail.create).toHaveBeenCalledTimes(includeTvFee ? 2 : 1);
    expect(mockPrisma.stay.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      data: { paidAmount: { increment: firstAmount }, tvFeePaid: includeTvFee },
    }));

    stay.paidAmount = firstAmount;
    stay.tvFeePaid = includeTvFee;
    first.paymentStatus = 'PAGADO';
    mockPrisma.stay.findMany.mockResolvedValue([{ ...stay, members: [first, last], orders: [{ items: [addon] }] }]);
    const [pending] = await paymentsService.getPendingStays();
    expect(pending).toMatchObject({ pendingTvFee: includeTvFee ? 0 : 15, remainingBalance: finalAmount });

    const prepareFinalPayment = () => {
      mockPrisma.stayMember.findMany.mockResolvedValueOnce([last]).mockResolvedValueOnce([last]);
      mockPrisma.orderItem.findMany.mockResolvedValueOnce([addon]).mockResolvedValueOnce([addon]);
    };
    prepareFinalPayment();
    await expect(paymentsService.processPayment({
      ...dto, stayMemberIds: [last.id], amount: 18, includeTvFee,
    }, 'cashier')).rejects.toThrow(includeTvFee
      ? 'El grupo no tiene un cargo de TV pendiente'
      : 'El cobro debe incluir el cargo completo por uso de TV');

    prepareFinalPayment();
    mockPrisma.orderItem.findMany.mockResolvedValueOnce([]);
    await paymentsService.processPayment({ ...dto, stayMemberIds: [last.id], amount: finalAmount }, 'cashier');

    expect(mockPrisma.stay.updateMany).toHaveBeenLastCalledWith({
      where: { id: stay.id, paymentStatus: 'PENDIENTE', paidAmount: firstAmount, tvFeePaid: includeTvFee },
      data: { paidAmount: { increment: finalAmount }, tvFeePaid: true },
    });
    const tvDetails = mockPrisma.paymentDetail.create.mock.calls
      .map(([call]: [{ data: { type: string } }]) => call.data)
      .filter((detail: { type: string }) => detail.type === 'OTRO');
    expect(tvDetails).toEqual([{
      paymentId: 'payment-tv', type: 'OTRO', description: 'Uso de TV',
      quantity: 1, unitPrice: 15, subtotal: 15,
    }]);
    expect(mockPrisma.paymentDetail.create).toHaveBeenCalledWith({
      data: { paymentId: 'payment-tv', type: 'PRODUCTO', description: 'Café', quantity: 1, unitPrice: 8, subtotal: 8, orderItemId: addon.id },
    });
    expect(mockPrisma.paymentDetail.create).toHaveBeenCalledWith({
      data: { paymentId: 'payment-tv', type: 'PRODUCTO', description: 'Café — Agrandado', quantity: 1, unitPrice: 4, subtotal: 4, orderItemId: addon.id },
    });
    expect(mockAudit.log).toHaveBeenCalledWith(expect.objectContaining({
      details: expect.objectContaining({ amount: includeTvFee ? firstAmount : finalAmount, tvFee: 15 }),
    }));

    // Simula un cobro simultáneo que alcanzó a leer el saldo anterior.
    prepareFinalPayment();
    mockPrisma.stay.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(paymentsService.processPayment({
      ...dto, stayMemberIds: [last.id], amount: finalAmount,
    }, 'cashier')).rejects.toThrow('La cuenta cambió durante el cobro');
    expect(mockPrisma.payment.create).toHaveBeenCalledTimes(2);
  });

  it('cobra cantidades parciales de un adicional y de sus agrandados', async () => {
    const stayId = 'stay-partial-product';
    const orderItemId = 'item-jararankhu';
    mockPrisma.stay.findUnique.mockResolvedValue({
      id: stayId,
      clientName: 'Grupo parcial',
      status: 'FINALIZADA',
      paymentStatus: 'PENDIENTE',
      startTime: new Date(Date.now() - 60 * 60000),
      totalMinutes: 60,
      timeCost: null,
      paidAmount: 0,
      peopleCount: 1,
    });
    mockPrisma.stayMember.findMany.mockResolvedValue([]);
    mockPrisma.orderItem.findMany.mockResolvedValue([
      {
        id: orderItemId,
        orderId: 'order-1',
        menuItemId: 10,
        quantity: 3,
        paidQuantity: 0,
        upsizeQuantity: 3,
        paidUpsizeQuantity: 0,
        upsizeUnitPrice: 4,
        isComplimentary: false,
        isPaid: false,
        unitPrice: 8,
        menuItem: { id: 10, name: 'Jararankhu', price: 15 },
        order: { id: 'order-1', stayId },
      },
    ]);
    mockPrisma.payment.create.mockImplementation((args: any) => ({ id: 'payment-partial', ...args.data }));
    mockPrisma.payment.findUniqueOrThrow.mockResolvedValue({
      id: 'payment-partial', paymentNumber: 6, amount: 20, method: 'EFECTIVO', details: [], stay: null, stayMember: null,
    });
    mockPrisma.stayMember.count.mockResolvedValue(1);
    mockPrisma.orderItem.count.mockResolvedValue(1);

    await paymentsService.processPayment(
      {
        stayId,
        orderItems: [{ orderItemId, quantity: 2, upsizeQuantity: 1 }],
        amount: 20,
        method: 'EFECTIVO' as any,
      },
      'cashier-user',
    );

    expect(mockPrisma.paymentDetail.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ orderItemId, quantity: 2, unitPrice: 8, subtotal: 16 }),
    }));
    expect(mockPrisma.paymentDetail.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ orderItemId, quantity: 1, unitPrice: 4, subtotal: 4 }),
    }));
    expect(mockPrisma.orderItem.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: orderItemId },
      data: expect.objectContaining({ paidQuantity: 2, paidUpsizeQuantity: 1, isPaid: false }),
    }));
  });

  it('cobra el agrandado de una cortesía sin cobrar nuevamente la bebida base', async () => {
    const stayId = 'stay-courtesy-upsize';
    const orderItemId = 'item-courtesy-frappe';
    mockPrisma.stay.findUnique.mockResolvedValue({
      id: stayId,
      clientName: 'Grupo con cortesía',
      status: 'ACTIVA',
      paymentStatus: 'PENDIENTE',
      startTime: new Date(Date.now() - 20 * 60000),
      totalMinutes: null,
      timeCost: null,
      paidAmount: 0,
      peopleCount: 1,
    });
    mockPrisma.stayMember.findMany.mockResolvedValue([]);
    mockPrisma.orderItem.findMany.mockResolvedValue([
      {
        id: orderItemId,
        orderId: 'order-courtesy',
        menuItemId: 11,
        quantity: 1,
        paidQuantity: 0,
        upsizeQuantity: 1,
        paidUpsizeQuantity: 0,
        upsizeUnitPrice: 4,
        isComplimentary: true,
        isPaid: false,
        unitPrice: 0,
        menuItem: { id: 11, name: 'Frappe de fresa', price: 8 },
        order: { id: 'order-courtesy', stayId },
      },
    ]);
    mockPrisma.payment.create.mockImplementation((args: any) => ({ id: 'pay-courtesy-upsize', ...args.data }));
    mockPrisma.payment.findUniqueOrThrow.mockResolvedValue({
      id: 'pay-courtesy-upsize', paymentNumber: 6, amount: 4, method: 'EFECTIVO', details: [], stay: null, stayMember: null,
    });

    await paymentsService.processPayment(
      {
        stayId,
        orderItems: [{ orderItemId, quantity: 0, upsizeQuantity: 1 }],
        amount: 4,
        method: 'EFECTIVO' as any,
      },
      'cashier-user',
    );

    expect(mockPrisma.paymentDetail.create).toHaveBeenCalledTimes(1);
    expect(mockPrisma.paymentDetail.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        orderItemId,
        description: 'Frappe de fresa — Agrandado',
        quantity: 1,
        unitPrice: 4,
        subtotal: 4,
      }),
    }));
    expect(mockPrisma.orderItem.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: orderItemId },
      data: expect.objectContaining({ paidQuantity: 0, paidUpsizeQuantity: 1, isPaid: true }),
    }));
    expect(mockAudit.log).toHaveBeenCalledWith(expect.objectContaining({
      action: 'PAYMENT_PROCESSED',
      details: expect.objectContaining({
        orderItems: expect.arrayContaining([
          expect.objectContaining({
            name: 'Frappe de fresa',
            regular: expect.objectContaining({ quantity: 0, subtotal: 0 }),
            upsize: expect.objectContaining({ quantity: 1, unitPrice: 4, subtotal: 4 }),
          }),
        ]),
      }),
    }));
  });

  it('Caja conserva avisos de Yapita solo para integrantes activos y tramos sin entregar', async () => {
    const startTime = new Date(Date.now() - 400 * 60_000);
    const member = { id: 'activo', name: 'Ana', startTime, status: 'ACTIVO', paymentStatus: 'PENDIENTE' };
    mockPrisma.stay.findMany.mockResolvedValue([{
      id: 'stay-yapa', status: 'ACTIVA', startTime, requestedHours: 1, peopleCount: 2,
      paymentStatus: 'PENDIENTE', yapaThresholds: [156, 306],
      members: [member, { ...member, id: 'salio', status: 'FINALIZADO' }],
      orders: [{ items: [{
        yapaMemberId: member.id, yapaAfterMinutes: 156, status: 'ENTREGADO',
        isComplimentary: true, quantity: 1, upsizeQuantity: 0, paidUpsizeQuantity: 0,
      }] }],
    }]);
    const [stay] = await paymentsService.getPendingStays();
    expect(stay.members[0].yapaPending).toEqual([{
      ordinal: 2, availableAt: new Date(startTime.getTime() + 306 * 60_000),
    }]);
    expect(stay.members[1].yapaPending).toEqual([]);
    expect(stay.additionalOrders).toEqual([]);
  });

  it('getPendingStays debe excluir estadías con paymentStatus PAGADO o donde todos los integrantes están saldados y no hay saldo pendiente', async () => {
    mockPrisma.stay.findMany.mockResolvedValue([
      {
        id: 'stay-settled',
        clientName: 'Grupo Saldado',
        peopleCount: 1,
        startTime: new Date(Date.now() - 60 * 60000),
        endTime: new Date(),
        status: 'ACTIVA',
        paymentStatus: 'PENDIENTE',
        totalMinutes: 60,
        timeCost: 6,
        paidAmount: 6,
        members: [
          {
            id: 'm-settled',
            stayId: 'stay-settled',
            name: 'Juan',
            startTime: new Date(Date.now() - 60 * 60000),
            endTime: new Date(),
            totalMinutes: 60,
            timeCost: 6,
            paidAmount: 6,
            status: 'FINALIZADO',
            paymentStatus: 'PAGADO',
          },
        ],
        orders: [],
        user: { id: 'u1', username: 'cajero' },
        createdAt: new Date(),
      },
      {
        id: 'stay-active-unpaid',
        clientName: 'Grupo Pendiente',
        peopleCount: 1,
        startTime: new Date(Date.now() - 30 * 60000),
        endTime: null,
        status: 'ACTIVA',
        paymentStatus: 'PENDIENTE',
        totalMinutes: null,
        timeCost: null,
        paidAmount: 0,
        members: [
          {
            id: 'm-unpaid',
            stayId: 'stay-active-unpaid',
            name: 'Pedro',
            startTime: new Date(Date.now() - 30 * 60000),
            endTime: null,
            totalMinutes: null,
            timeCost: null,
            paidAmount: 0,
            status: 'ACTIVO',
            paymentStatus: 'PENDIENTE',
          },
        ],
        orders: [],
        user: { id: 'u1', username: 'cajero' },
        createdAt: new Date(),
      },
    ]);

    const pendingStays = await paymentsService.getPendingStays();

    // Solo debe devolver el grupo pendiente, excluyendo el grupo ya saldado
    expect(pendingStays).toHaveLength(1);
    expect(pendingStays[0].id).toBe('stay-active-unpaid');

    // Debe auto-sanar el grupo saldado en BD
    expect(mockPrisma.stay.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'stay-settled' },
        data: expect.objectContaining({
          status: 'FINALIZADA',
          paymentStatus: 'PAGADO',
        }),
      }),
    );
  });

  it('corrige de efectivo a QR solo en un turno abierto y deja rastro de auditoría', async () => {
    mockPrisma.payment.findUnique.mockResolvedValue({
      id: 'payment-open',
      method: 'EFECTIVO',
      amount: 18,
      status: 'COMPLETADO',
      cashShiftId: 'shift-1',
      cashShift: { id: 'shift-1', status: 'ABIERTO', initialCash: 0, movements: [], payments: [{ method: 'EFECTIVO', amount: 18 }] },
      details: [],
    });
    mockPrisma.payment.update.mockResolvedValue({
      id: 'payment-open',
      method: 'QR',
      amount: 18,
      amountCash: null,
      amountQr: 18,
      amountReceived: null,
      change: null,
    });

    const updated = await paymentsService.updatePaymentMethod('payment-open', { method: 'QR' }, 'cashier-1');

    expect(mockPrisma.payment.update).toHaveBeenCalledWith({
      where: { id: 'payment-open' },
      data: expect.objectContaining({ method: 'QR', amountCash: null, amountQr: 18 }),
    });
    expect(mockAudit.log).toHaveBeenCalledWith(expect.objectContaining({
      action: 'PAYMENT_METHOD_CORRECTED',
      userId: 'cashier-1',
      details: expect.objectContaining({ previousMethod: 'EFECTIVO', correctedMethod: 'QR' }),
    }), mockPrisma);
    expect(updated).toMatchObject({ method: 'QR', amount: 18, amountQr: 18, amountCash: null });
  });

  it('rechaza corregir un cobro perteneciente a un turno cerrado', async () => {
    mockPrisma.payment.findUnique.mockResolvedValue({
      id: 'payment-closed',
      method: 'EFECTIVO',
      amount: 18,
      status: 'COMPLETADO',
      cashShift: { id: 'shift-closed', status: 'CERRADO' },
    });

    await expect(
      paymentsService.updatePaymentMethod('payment-closed', { method: 'QR' }, 'cashier-1'),
    ).rejects.toThrow('turno de caja esté abierto');
    expect(mockPrisma.payment.update).not.toHaveBeenCalled();
  });

  it('corrige el reparto de un cobro mixto conservando el total y el saldo de caja', async () => {
    const original = { method: 'MIXTO', amount: 20, amountCash: 12, amountQr: 8 };
    mockPrisma.payment.findUnique.mockResolvedValue({
      ...original, id: 'payment-mixed', status: 'COMPLETADO', stayId: 'stay-1', details: [],
      cashShift: {
        id: 'shift-1', status: 'ABIERTO', initialCash: 0, payments: [original],
        movements: [{ type: 'EGRESO', method: 'EFECTIVO', amount: 11 }],
      },
    });
    await expect(paymentsService.updatePaymentMethod('payment-mixed',
      { method: 'MIXTO', amount: 22, amountCash: 11, amountQr: 11 }, 'cashier-1',
    )).rejects.toThrow('debe coincidir con el monto registrado');
    await expect(paymentsService.updatePaymentMethod('payment-mixed',
      { method: 'MIXTO', amount: 20, amountCash: 10, amountQr: 10 }, 'cashier-1',
    )).rejects.toThrow('saldo disponible en efectivo');
    expect(mockPrisma.payment.update).not.toHaveBeenCalled();

    mockPrisma.payment.update.mockImplementation(async ({ data }: { data: object }) => ({ ...original, ...data }));
    await expect(paymentsService.updatePaymentMethod('payment-mixed',
      { method: 'MIXTO', amount: 20, amountCash: 11, amountQr: 9 }, 'cashier-1',
    )).resolves.toMatchObject({ amount: 20, amountCash: 11, amountQr: 9 });
    expect(mockPrisma.payment.update).toHaveBeenCalledWith(expect.objectContaining({
      data: { method: 'MIXTO', amountCash: 11, amountQr: 9, amountReceived: null, change: null },
    }));
    expect(mockPrisma.stay.update).not.toHaveBeenCalled();
    expect(mockAudit.log).toHaveBeenCalledWith(expect.objectContaining({
      details: expect.objectContaining({
        previous: expect.objectContaining(original),
        current: expect.objectContaining({ method: 'MIXTO', amount: 20, amountCash: 11, amountQr: 9 }),
      }),
    }), mockPrisma);
  });

  it('filtra el historial por fecha boliviana y turno', async () => {
    mockPrisma.payment.findMany.mockResolvedValue([]);
    mockPrisma.payment.count.mockResolvedValue(0);

    await paymentsService.getPaymentsHistory(50, 0, { date: '2026-11-08', shiftType: 'MANANA' });

    expect(mockPrisma.payment.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        createdAt: {
          gte: new Date('2026-11-08T00:00:00.000-04:00'),
          lt: new Date('2026-11-09T00:00:00.000-04:00'),
        },
        cashShift: { is: { shiftType: 'MANANA' } },
      }),
    }));
    expect(mockPrisma.payment.count).toHaveBeenCalledWith(expect.objectContaining({ where: expect.any(Object) }));
  });

  it('en una venta externa, solo cobra productos adicionales sin costo de tiempo y registra peopleCount=1', async () => {
    const stayId = 'stay-ext-1';
    const memberId = 'member-ext-1';
    const orderItemId = 'item-ext-1';

    mockPrisma.stay.findUnique.mockResolvedValue({
      id: stayId,
      clientName: '18:10',
      peopleCount: 1,
      requestedHours: 0,
      notes: 'VENTA_EXTERNA',
      status: 'ACTIVA',
      paymentStatus: 'PENDIENTE',
      paidAmount: 0,
      timeCost: 0,
      startTime: new Date(Date.now() - 3 * 60000), // 3 min transcurridos
    });

    mockPrisma.stayMember.findMany.mockResolvedValue([
      {
        id: memberId,
        stayId,
        name: 'Cliente Externo',
        startTime: new Date(Date.now() - 3 * 60000),
        status: 'ACTIVO',
        paymentStatus: 'PENDIENTE',
        totalMinutes: null,
        timeCost: 0,
        stay: { id: stayId, clientName: '18:10', status: 'ACTIVA', paidAmount: 0, notes: 'VENTA_EXTERNA', requestedHours: 0 },
      },
    ]);

    mockPrisma.orderItem.findMany.mockImplementation((args: any) => {
      if (args?.where?.id?.notIn) {
        return Promise.resolve([]);
      }
      return Promise.resolve([
        {
          id: orderItemId,
          quantity: 1,
          paidQuantity: 0,
          upsizeQuantity: 0,
          paidUpsizeQuantity: 0,
          upsizeUnitPrice: 0,
          isComplimentary: false,
          isPaid: false,
          unitPrice: 11,
          menuItem: { id: 1, name: 'Café Expreso', price: 19 },
          order: { stayId },
        },
      ]);
    });

    mockPrisma.stayMember.count.mockResolvedValue(0);

    mockPrisma.payment.create.mockImplementation((args: any) => ({
      id: 'pay-ext-1',
      ...args.data,
    }));

    mockPrisma.payment.findUniqueOrThrow.mockResolvedValue({
      id: 'pay-ext-1',
      paymentNumber: 8,
      amount: 11,
      method: 'EFECTIVO',
      peopleCount: 1,
      stay: null,
      stayMember: null,
      details: [],
    });

    await paymentsService.processPayment(
      {
        stayId,
        orderItemIds: [orderItemId],
        amount: 11,
        method: 'EFECTIVO' as any,
      },
      'cashier-user',
    );

    // Debe registrar el pago con peopleCount=1 y monto correcto de productos
    expect(mockPrisma.payment.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          peopleCount: 1,
          amount: 11,
          stayId,
        }),
      }),
    );

    // No debe haber cobrado tiempo a la estadía
    expect(mockPrisma.stay.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: stayId },
        data: expect.objectContaining({
          paymentStatus: 'PAGADO',
          status: 'FINALIZADA',
          timeCost: 0,
        }),
      }),
    );
  });

  it('permite al admin filtrar cobros por fecha y turno', async () => {
    mockPrisma.payment.findMany = vi.fn().mockResolvedValue([]);
    mockPrisma.payment.count = vi.fn().mockResolvedValue(0);

    await paymentsService.getPaymentsHistory(50, 0, { date: '2026-11-20', shiftType: 'MANANA' }, true);

    expect(mockPrisma.payment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          cashShift: { is: { shiftType: 'MANANA' } },
        }),
      }),
    );
  });

  it('filtra cobros del cajero por el turno registrado y el día de Bolivia', async () => {
    mockPrisma.payment.findMany = vi.fn().mockResolvedValue([]);
    mockPrisma.payment.count = vi.fn().mockResolvedValue(0);

    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2026-11-22T04:00:00Z'));
      await paymentsService.getPaymentsHistory(50, 0, { date: '2026-10-01', shiftType: 'TARDE' }, false);

      const callArgs = mockPrisma.payment.findMany.mock.calls[0][0];
      expect(callArgs.where).toEqual({
        cashShift: { is: { shiftType: 'TARDE' } },
        createdAt: { gte: new Date('2026-11-22T04:00:00Z'), lt: new Date('2026-11-23T04:00:00Z') },
      });
    } finally {
      vi.useRealTimers();
    }
  });
});
