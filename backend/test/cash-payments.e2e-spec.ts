import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('Cash & Payments Module (e2e)', () => {
  let app: INestApplication;
  let adminToken: string;
  let tableId: string;
  let activeShiftId: string;
  let stayId: string;
  let stayAmount: number;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
      }),
    );
    await app.init();

    // Login as admin
    const loginRes = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ username: 'admin', password: 'admin123' })
      .expect(201);

    adminToken = loginRes.body.access_token;

    // Limpiar turnos previos y estadías activas
    const prisma = app.get(PrismaService);
    await prisma.cashShift.updateMany({
      where: { status: 'ABIERTO' },
      data: { status: 'CERRADO', closedAt: new Date() },
    });
    await prisma.stay.updateMany({
      where: { status: 'ACTIVA' },
      data: { status: 'FINALIZADA', endTime: new Date() },
    });
    await prisma.table.updateMany({
      data: { isAvailable: true },
    });

    // Obtener una mesa libre
    const tablesRes = await request(app.getHttpServer())
      .get('/tables')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    const availableTable = tablesRes.body.find((t: any) => t.isAvailable);
    tableId = availableTable ? availableTable.id : tablesRes.body[0].id;
  });

  afterAll(async () => {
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

      expect(res.body.message).toContain('Debe existir un turno de caja abierto');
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
    it('debe crear y finalizar una estadía para que quede pendiente de pago', async () => {
      // Iniciar estadía
      const stayRes = await request(app.getHttpServer())
        .post('/stays')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          clientName: 'Cliente Prueba Pago',
          peopleCount: 2,
          tableId,
        })
        .expect(201);

      stayId = stayRes.body.id;
      expect(stayRes.body.paymentStatus).toBe('PENDIENTE');

      // Finalizar estadía (close)
      const checkoutRes = await request(app.getHttpServer())
        .post(`/stays/${stayId}/close`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(201);

      stayAmount = Number(checkoutRes.body.timeCost) > 0 ? Number(checkoutRes.body.timeCost) : 15.0;
      expect(checkoutRes.body.status).toBe('FINALIZADA');
      expect(checkoutRes.body.paymentStatus).toBe('PENDIENTE');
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
      const res = await request(app.getHttpServer())
        .post('/payments')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          stayId,
          method: 'EFECTIVO',
          amount: stayAmount,
          amountReceived: stayAmount - 5,
        })
        .expect(400);

      expect(JSON.stringify(res.body.message)).toContain('no puede ser menor al monto a pagar');
    });

    it('debe procesar el pago en efectivo y calcular el cambio correctamente', async () => {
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
        })
        .expect(201);

      expect(res.body.amount).toBe(stayAmount);
      expect(res.body.amountReceived).toBe(amountReceived);
      expect(res.body.change).toBe(20.0);
      expect(res.body.status).toBe('COMPLETADO');
    });

    it('debe rechazar cobrar nuevamente una estadía ya pagada', async () => {
      const res = await request(app.getHttpServer())
        .post('/payments')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          stayId,
          method: 'EFECTIVO',
          amount: stayAmount,
          amountReceived: stayAmount,
        })
        .expect(400);

      expect(JSON.stringify(res.body.message)).toContain('ya ha sido pagada');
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
      expect(res.body.change).toBe(0);
    });
  });

  describe('Cierre de Turno y Arqueo de Caja', () => {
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
          notes: 'Cuadre perfecto de turno',
        })
        .expect(201);

      expect(closeRes.body.status).toBe('CERRADO');
      expect(closeRes.body.actualCash).toBe(actualCash);
      expect(closeRes.body.difference).toBe(0);
      expect(closeRes.body.closedAt).toBeDefined();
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
});
