import { crearModuloConCaptchaDePrueba, captchaToken } from './helpers/captcha.js';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { PricingService } from '../src/settings/pricing.service.js';
import { E2E_ADMIN_PASSWORD, prepareAdminForE2E } from './helpers/e2e-admin.js';

describe('Cash & Payments Module (e2e)', () => {
  let app: INestApplication;
  let adminToken: string;
  let activeShiftId: string;
  let stayId: string;
  let memberIds: string[];
  let stayAmount: number;
  let receiptId: string;
  let restoreAdmin: (() => Promise<void>) | undefined;

  function abrirCorte(idEstadia: string, integrantes: string[]) {
    return request(app.getHttpServer())
      .post('/payments/checkouts')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ stayId: idEstadia, stayMemberIds: integrantes });
  }

  beforeAll(async () => {
    const moduleFixture = await crearModuloConCaptchaDePrueba();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
      }),
    );
    await app.init();

    // Limpiar turnos previos y estadías activas
    const prisma = app.get(PrismaService);
    restoreAdmin = await prepareAdminForE2E(app);

    // Login as admin
    const loginRes = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ captchaToken, username: 'admin', password: E2E_ADMIN_PASSWORD })
      .expect(201);

    adminToken = loginRes.body.access_token;

    await prisma.cashShift.updateMany({
      where: { status: 'ABIERTO' },
      data: { status: 'CERRADO', closedAt: new Date() },
    });
    await prisma.stay.updateMany({
      where: { status: 'ACTIVA' },
      data: { status: 'FINALIZADA', endTime: new Date() },
    });
  });

  afterAll(async () => {
    if (restoreAdmin) await restoreAdmin();
    await app.close();
  });

  describe('Flujo de Caja y Turnos', () => {
    it('debe cerrar cualquier turno previo que haya quedado abierto si existiera', async () => {
      const currentRes = await request(app.getHttpServer())
        .get('/cash/current')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      if (currentRes.body && currentRes.body.id) {
        await request(app.getHttpServer())
          .post(`/cash/${currentRes.body.id}/close`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({
            actualCash: currentRes.body.expectedCash || 0,
            notes: 'Cierre de limpieza previa de tests',
          })
          .expect(201);
      }
    });

    it('debe rechazar cobros si no hay un turno de caja abierto', async () => {
      const res = await request(app.getHttpServer())
        .post('/payments')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          method: 'EFECTIVO',
          amount: 25.0,
          amountReceived: 30.0,
        })
        .expect(400);

      expect(res.body.message).toContain('turno de caja');
    });

    it('debe abrir un nuevo turno de caja con fondo inicial', async () => {
      const res = await request(app.getHttpServer())
        .post('/cash/open')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          initialCash: 100.0,
          notes: 'Turno Mañana Apertura Test',
        })
        .expect(201);

      expect(res.body).toHaveProperty('id');
      expect(res.body.status).toBe('ABIERTO');
      expect(res.body.initialCash).toBe(100.0);
      expect(res.body.expectedCash).toBe(100.0);
      activeShiftId = res.body.id;
    });

    it('debe rechazar abrir un segundo turno si ya hay uno abierto', async () => {
      const res = await request(app.getHttpServer())
        .post('/cash/open')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          initialCash: 50.0,
        })
        .expect(400);

      expect(res.body.message).toContain('Ya existe un turno de caja abierto');
    });

    it('debe registrar un ingreso de caja chica', async () => {
      const res = await request(app.getHttpServer())
        .post(`/cash/${activeShiftId}/movements`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          type: 'INGRESO',
          amount: 50.0,
          reason: 'Aporte cambio monedas',
        })
        .expect(201);

      expect(res.body.type).toBe('INGRESO');
      expect(res.body.amount).toBe(50.0);
      expect(res.body.reason).toBe('Aporte cambio monedas');
    });

    it('debe registrar un egreso de caja chica', async () => {
      const res = await request(app.getHttpServer())
        .post(`/cash/${activeShiftId}/movements`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          type: 'EGRESO',
          amount: 20.0,
          reason: 'Compra insumos de limpieza urgente',
        })
        .expect(201);

      expect(res.body.type).toBe('EGRESO');
      expect(res.body.amount).toBe(20.0);
    });

    it('debe reflejar los movimientos en el balance en tiempo real del turno', async () => {
      const res = await request(app.getHttpServer())
        .get('/cash/current')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body.initialCash).toBe(100.0);
      expect(res.body.totalCashIn).toBe(50.0);
      expect(res.body.totalCashOut).toBe(20.0);
      // expectedCash = 100 + 50 - 20 = 130
      expect(res.body.expectedCash).toBe(130.0);
    });
  });

  describe('Cobro de Estadías y Pagos', () => {
    it('debe registrar e iniciar una estadía para cobrarla desde Caja', async () => {
      // Registrar primero; el tiempo comienza al iniciar desde Pedidos.
      const stayRes = await request(app.getHttpServer())
        .post('/stays')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          clientName: 'Cliente Prueba Pago',
          peopleCount: 2,
        })
        .expect(201);

      stayId = stayRes.body.id;
      expect(stayRes.body.paymentStatus).toBe('PENDIENTE');

      expect(stayRes.body.status).toBe('PENDIENTE');
      const startRes = await request(app.getHttpServer())
        .post(`/stays/${stayId}/start`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(201);

      const pricing = app.get(PricingService);
      const scheme = await pricing.getActivePricingScheme();
      stayAmount = pricing.getPriceForMinutes(1, scheme) * 2;
      expect(startRes.body.stay.status).toBe('ACTIVA');
      memberIds = startRes.body.stay.members.map(({ id }: { id: string }) => id);
      expect(startRes.body.stay.paymentStatus).toBe('PENDIENTE');
    });

    it('debe listar la estadía en GET /payments/pending', async () => {
      const res = await request(app.getHttpServer())
        .get('/payments/pending')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      const found = res.body.find((s: any) => s.id === stayId);
      expect(found).toBeDefined();
      expect(found.paymentStatus).toBe('PENDIENTE');
    });

    it('debe rechazar pago en efectivo si el monto recibido es menor al total', async () => {
      const corte = await abrirCorte(stayId, memberIds).expect(201);
      const res = await request(app.getHttpServer())
        .post('/payments')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          stayId,
          method: 'EFECTIVO',
          amount: stayAmount,
          amountReceived: stayAmount - 5,
          stayMemberIds: memberIds,
          checkoutToken: corte.body.checkoutToken,
        })
        .expect(400);

      expect(JSON.stringify(res.body.message)).toContain('no puede ser menor a la porción en efectivo');
    });

    it('debe procesar el pago en efectivo y calcular el cambio correctamente', async () => {
      const corte = await abrirCorte(stayId, memberIds).expect(201);
      const amountReceived = stayAmount + 20; // Paga con 20 Bs más
      const res = await request(app.getHttpServer())
        .post('/payments')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          stayId,
          method: 'EFECTIVO',
          amount: stayAmount,
          amountReceived,
          notes: 'Pago en efectivo test',
          stayMemberIds: memberIds,
          checkoutToken: corte.body.checkoutToken,
        })
        .expect(201);

      expect(res.body.amount).toBe(stayAmount);
      expect(res.body.amountReceived).toBe(amountReceived);
      expect(res.body.change).toBe(20.0);
      expect(res.body.status).toBe('COMPLETADO');
      receiptId = res.body.id;

      // El cobro, no una ruta de cierre separada, finaliza el tiempo del grupo.
      const paidStay = await app.get(PrismaService).stay.findUniqueOrThrow({ where: { id: stayId } });
      expect(paidStay.status).toBe('FINALIZADA');
      expect(paidStay.endTime).not.toBeNull();
    });

    it('debe rechazar cobrar nuevamente una estadía ya pagada', async () => {
      const res = await abrirCorte(stayId, memberIds).expect(404);
      expect(res.body.message).toContain('ya no está disponible para cobrar');
    });

    it('debe permitir cobro digital con QR sin requerir cálculo de cambio', async () => {
      const res = await request(app.getHttpServer())
        .post('/payments')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          method: 'QR',
          amount: 30.0,
          notes: 'Cobro adicional vía QR',
        })
        .expect(201);

      expect(res.body.method).toBe('QR');
      expect(res.body.amount).toBe(30.0);
      expect(res.body.change === null || res.body.change === 0).toBe(true);
    });
  });

  describe('Cierre de Turno y Arqueo de Caja', () => {
    it('conserva los detalles del comprobante al corregir el medio y registra la auditoría', async () => {
      const historial = async () => {
        const { body } = await request(app.getHttpServer())
          .get('/payments/history?shiftType=MANANA')
          .set('Authorization', `Bearer ${adminToken}`)
          .expect(200);
        return body.payments.find((payment: { id: string }) => payment.id === receiptId);
      };
      const original = await historial();
      expect(original.amount).toBe(stayAmount);
      expect(original.details.filter((item: { type: string }) => item.type === 'ESTADIA')).toHaveLength(2);

      await request(app.getHttpServer())
        .patch(`/payments/${receiptId}/method`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ method: 'QR' })
        .expect(200);

      expect(await historial()).toMatchObject({
        id: receiptId, paymentNumber: original.paymentNumber, amount: original.amount,
        details: original.details, method: 'QR', amountQr: stayAmount,
      });
      const audit = await app.get(PrismaService).auditLog.findFirstOrThrow({
        where: { entityId: receiptId, action: 'PAYMENT_METHOD_CORRECTED' },
      });
      expect(audit.userId).toBe(original.user.id);
      expect(audit.details).toMatchObject({
        previousMethod: 'EFECTIVO', correctedMethod: 'QR', cashShiftId: activeShiftId, amount: stayAmount,
      });
    });

    it('debe cerrar el turno calculando el arqueo físico y diferencias', async () => {
      // Obtener el balance esperado antes del cierre
      const currentRes = await request(app.getHttpServer())
        .get('/cash/current')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      const expectedCash = currentRes.body.expectedCash;
      // Simulamos que el cajero cuenta físicamente exactamente lo esperado
      const actualCash = expectedCash;

      const closeRes = await request(app.getHttpServer())
        .post(`/cash/${activeShiftId}/close`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          actualCash,
          cashCarryover: 25,
          notes: 'Cuadre perfecto de turno',
        })
        .expect(201);

      expect(closeRes.body.status).toBe('CERRADO');
      expect(closeRes.body.actualCash).toBe(actualCash);
      expect(closeRes.body.difference).toBe(0);
      expect(closeRes.body.closedAt).toBeDefined();
      const suggestion = await request(app.getHttpServer())
        .get('/cash/opening-suggestion')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(suggestion.body.cashCarryover).toBe(25);
      await request(app.getHttpServer())
        .patch(`/payments/${receiptId}/method`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ method: 'EFECTIVO' })
        .expect(400);
    });

    it('debe listar los turnos en el historial de arqueos', async () => {
      const res = await request(app.getHttpServer())
        .get('/cash/history')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('shifts');
      expect(res.body.shifts.length).toBeGreaterThanOrEqual(1);
      const shift = res.body.shifts.find((s: any) => s.id === activeShiftId);
      expect(shift).toBeDefined();
      expect(shift.status).toBe('CERRADO');
    });
  });

  describe('Sprint 3: División de Cuentas y Arqueo Detallado de Cortes', () => {
    let secondShiftId: string;
    let splitStayId: string;
    let precioPersona: number;

    it('debe abrir turno Tarde (T) especificando shiftType y Saldo Anterior', async () => {
      const openRes = await request(app.getHttpServer())
        .post('/cash/open')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          initialCash: 200.0,
          shiftType: 'TARDE',
          notes: 'Turno Tarde - Apertura',
        })
        .expect(201);

      expect(openRes.body.shiftType).toBe('TARDE');
      expect(openRes.body.initialCash).toBe(200.0);
      secondShiftId = openRes.body.id;
    });

    it('debe permitir dividir una cuenta y registrar pagos parciales hasta completarla (HU-M04-06 y HU-M04-07)', async () => {
      // 1. Crear e iniciar estadía para 2 personas.
      const stayRes = await request(app.getHttpServer())
        .post('/stays')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          clientName: 'Grupo Amigos Dividir Cuenta',
          peopleCount: 2,
        })
        .expect(201);

      splitStayId = stayRes.body.id;

      // Iniciar el tiempo; los pagos finalizan la estadía.
      await request(app.getHttpServer())
        .post(`/stays/${splitStayId}/start`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(201);

      const pendientes = await request(app.getHttpServer())
        .get('/payments/pending')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      const grupo = pendientes.body.find((item: { id: string }) => item.id === splitStayId);
      expect(grupo.members).toHaveLength(2);
      const [primera, segunda] = grupo.members;
      precioPersona = stayAmount / 2;

      // Cada persona abre su propio corte, igual que en la ventana de Caja.
      const cortePrimera = await abrirCorte(splitStayId, [primera.id]).expect(201);
      const pay1 = await request(app.getHttpServer())
        .post('/payments')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          stayId: splitStayId,
          method: 'EFECTIVO',
          stayMemberIds: [primera.id],
          checkoutToken: cortePrimera.body.checkoutToken,
          amount: precioPersona,
          amountCash: precioPersona,
          amountQr: 0,
          notes: 'Pago 1/2 persona 1',
        })
        .expect(201);

      expect(pay1.body.amount).toBe(precioPersona);
      expect(pay1.body.stay.paidAmount).toBe(precioPersona);
      expect(pay1.body.stay.paymentStatus).toBe('PENDIENTE');

      // Solo queda pendiente la segunda persona.
      const pendingRes = await request(app.getHttpServer())
        .get('/payments/pending')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      const pendingStay = pendingRes.body.find((s: any) => s.id === splitStayId);
      expect(pendingStay).toBeDefined();
      expect(pendingStay.paidAmount).toBe(precioPersona);
      expect(pendingStay.remainingBalance).toBe(precioPersona);
      expect(pendingStay.members).toEqual(expect.arrayContaining([
        expect.objectContaining({ id: primera.id, status: 'FINALIZADO', paymentStatus: 'PAGADO' }),
        expect.objectContaining({ id: segunda.id, status: 'ACTIVO', paymentStatus: 'PENDIENTE' }),
      ]));

      // La segunda persona paga por QR y liquida el grupo.
      const corteSegunda = await abrirCorte(splitStayId, [segunda.id]).expect(201);
      const pay2 = await request(app.getHttpServer())
        .post('/payments')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          stayId: splitStayId,
          method: 'QR',
          stayMemberIds: [segunda.id],
          checkoutToken: corteSegunda.body.checkoutToken,
          amount: precioPersona,
          amountCash: 0,
          amountQr: precioPersona,
          notes: 'Pago 2/2 persona 2 por QR',
        })
        .expect(201);

      expect(pay2.body.amount).toBe(precioPersona);
      expect(pay2.body.stay.paidAmount).toBe(2 * precioPersona);
      expect(pay2.body.stay.paymentStatus).toBe('PAGADO');

      // 5. Verificar que ya no aparece en pendientes
      const pendingAfter = await request(app.getHttpServer())
        .get('/payments/pending')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      const pendingStayAfter = pendingAfter.body.find((s: any) => s.id === splitStayId);
      expect(pendingStayAfter).toBeUndefined();
    });

    it('debe registrar arqueo detallado con cortes de billetes y monedas (HU-M04-11, 12, 13)', async () => {
      // Fondo de 200 más la porción en efectivo del grupo con la tarifa del seed.
      const efectivoContado = 200 + precioPersona;
      const cashCountDetails = {
        '200': 1,
        '100': 0,
        '50': 0,
        '20': 0,
        '10': 0,
        '5': 0,
        '2': 0,
        '1': Math.floor(precioPersona),
        '0.5': 0,
        '0.2': 0,
        '0.1': Math.round((precioPersona % 1) * 10),
      };

      const closeRes = await request(app.getHttpServer())
        .post(`/cash/${secondShiftId}/close`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          actualCash: efectivoContado,
          cashCountDetails,
          notes: 'Arqueo detallado de cortes exacto',
        })
        .expect(201);

      expect(closeRes.body.status).toBe('CERRADO');
      expect(closeRes.body.actualCash).toBe(efectivoContado);
      expect(closeRes.body.expectedCash).toBe(efectivoContado);
      expect(closeRes.body.difference).toBe(0);
      expect(closeRes.body.cashCountDetails).toEqual(cashCountDetails);

      const report = await request(app.getHttpServer())
        .get(`/cash/${secondShiftId}/report/data`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(report.body.summary).toMatchObject({
        groups: 1, people: 2, stayIncome: 2 * precioPersona,
        totalCash: precioPersona, totalQr: precioPersona, totalIncome: 2 * precioPersona,
      });
    });
  });
});

