import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { E2E_ADMIN_PASSWORD, prepareAdminForE2E } from './helpers/e2e-admin.js';

describe('Stays Module (e2e)', () => {
  let app: INestApplication;
  let adminToken: string;
  let createdStayId: string;
  let restoreAdmin: (() => Promise<void>) | undefined;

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

    // Desbloquear admin y usar una contraseña conocida solo durante la prueba.
    restoreAdmin = await prepareAdminForE2E(app);

    // Login as admin
    const loginRes = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ username: 'admin', password: E2E_ADMIN_PASSWORD })
      .expect(201);

    adminToken = loginRes.body.access_token;

    // Limpiar estadías activas previas para asegurar estado limpio
    const prisma = app.get(PrismaService);
    await prisma.stay.updateMany({
      where: { status: 'ACTIVA' },
      data: { status: 'FINALIZADA', endTime: new Date() },
    });
  });

  afterAll(async () => {
    if (restoreAdmin) await restoreAdmin();
    await app.close();
  });

  describe('POST /stays (Check-in de Grupo)', () => {
    it('debe registrar una nueva estadía de grupo con horas solicitadas', async () => {
      const res = await request(app.getHttpServer())
        .post('/stays')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          clientName: 'Grupo Amigos E2E',
          peopleCount: 3,
          requestedHours: 1,
          notes: 'Grupo en sala de juegos',
        })
        .expect(201);

      expect(res.body).toHaveProperty('id');
      expect(res.body.clientName).toBe('Grupo Amigos E2E');
      expect(res.body.peopleCount).toBe(3);
      expect(res.body.requestedHours).toBe(1);
      expect(res.body.status).toBe('ACTIVA');
      expect(res.body.pricing).toBeDefined();
      // 3 personas x 6 Bs = 18 Bs
      expect(res.body.pricing.baseRatePerPerson).toBe(6);
      expect(res.body.pricing.totalCost).toBe(18);

      createdStayId = res.body.id;
    });

    it('debe rechazar registro con datos inválidos', async () => {
      await request(app.getHttpServer())
        .post('/stays')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          clientName: '',
          peopleCount: 0,
        })
        .expect(400);
    });
  });

  describe('PATCH /stays/:id/extend-time', () => {
    it('debe extender el tiempo solicitado y recalcular el costo', async () => {
      const res = await request(app.getHttpServer())
        .patch(`/stays/${createdStayId}/extend-time`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ additionalHours: 1 })
        .expect(200);

      expect(res.body.requestedHours).toBe(2);
      // 2 horas = 11 Bs por persona -> 3 x 11 = 33 Bs
      expect(res.body.pricing.baseRatePerPerson).toBe(11);
      expect(res.body.pricing.totalCost).toBe(33);
    });
  });

  describe('GET /stays/active', () => {
    it('debe listar todas las estadías activas con desglose de tiempo y cálculo tarifario', async () => {
      const res = await request(app.getHttpServer())
        .get('/stays/active')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(Array.isArray(res.body)).toBe(true);
      const stay = res.body.find((s: any) => s.id === createdStayId);
      expect(stay).toBeDefined();
      expect(stay.status).toBe('ACTIVA');
      expect(typeof stay.elapsedMinutes).toBe('number');
      expect(stay.pricing).toBeDefined();
      expect(typeof stay.estimatedCost).toBe('number');
    });
  });

  describe('POST /stays/:id/close (Check-out)', () => {
    it('debe finalizar la estadía y calcular minutos y costo final', async () => {
      const res = await request(app.getHttpServer())
        .post(`/stays/${createdStayId}/close`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(201);

      expect(res.body.status).toBe('FINALIZADA');
      expect(res.body.endTime).toBeDefined();
      expect(typeof res.body.totalMinutes).toBe('number');
      expect(typeof res.body.timeCost).toBe('number');
      expect(res.body.timeCost).toBeGreaterThan(0);
    });
  });

  describe('GET /stays/history', () => {
    it('debe incluir la estadía finalizada en el historial', async () => {
      const res = await request(app.getHttpServer())
        .get('/stays/history')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('items');
      const found = res.body.items.find((s: any) => s.id === createdStayId);
      expect(found).toBeDefined();
      expect(found.status).toBe('FINALIZADA');
    });

    it('debe filtrar el historial con date=today', async () => {
      const res = await request(app.getHttpServer())
        .get('/stays/history?date=today')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('items');
      const found = res.body.items.find((s: any) => s.id === createdStayId);
      expect(found).toBeDefined();
    });
  });
});
