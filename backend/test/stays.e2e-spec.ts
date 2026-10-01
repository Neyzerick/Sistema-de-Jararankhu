import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('Stays & Tables Module (e2e)', () => {
  let app: INestApplication;
  let adminToken: string;
  let table1Id: string;
  let table2Id: string;
  let createdStayId: string;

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

    // Limpiar estadías activas previas para asegurar estado limpio
    const prisma = app.get(PrismaService);
    await prisma.stay.updateMany({
      where: { status: 'ACTIVA' },
      data: { status: 'FINALIZADA', endTime: new Date() },
    });
    await prisma.table.updateMany({
      data: { isAvailable: true },
    });
  });

  afterAll(async () => {
    await app.close();
  });

  describe('GET /tables', () => {
    it('debe listar todas las mesas con estado de disponibilidad', async () => {
      const res = await request(app.getHttpServer())
        .get('/tables')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body.length).toBeGreaterThanOrEqual(2);

      table1Id = res.body[0].id;
      table2Id = res.body[1].id;
    });
  });

  describe('POST /stays (Check-in)', () => {
    it('debe iniciar una nueva estadía y ocupar la mesa', async () => {
      const res = await request(app.getHttpServer())
        .post('/stays')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          tableId: table1Id,
          clientName: 'Grupo Amigos E2E',
          peopleCount: 3,
          notes: 'Preferencias de mesa ventana',
        })
        .expect(201);

      expect(res.body).toHaveProperty('id');
      expect(res.body.clientName).toBe('Grupo Amigos E2E');
      expect(res.body.peopleCount).toBe(3);
      expect(res.body.status).toBe('ACTIVA');
      expect(res.body.complimentaryDrinkClaimed).toBe(false);

      createdStayId = res.body.id;

      // Verificar que la mesa 1 ahora está ocupada
      const tableRes = await request(app.getHttpServer())
        .get('/tables')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      const table1 = tableRes.body.find((t: any) => t.id === table1Id);
      expect(table1.isAvailable).toBe(false);
      expect(table1.activeStay).toBeDefined();
      expect(table1.activeStay.clientName).toBe('Grupo Amigos E2E');
    });

    it('debe rechazar abrir una estadía en una mesa ya ocupada con 409', async () => {
      await request(app.getHttpServer())
        .post('/stays')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          tableId: table1Id,
          clientName: 'Otro Cliente',
          peopleCount: 1,
        })
        .expect(409);
    });
  });

  describe('PATCH /stays/:id/complimentary-drink', () => {
    it('debe alternar el estado de bebida de cortesía', async () => {
      const res = await request(app.getHttpServer())
        .patch(`/stays/${createdStayId}/complimentary-drink`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body.complimentaryDrinkClaimed).toBe(true);
    });
  });

  describe('PATCH /stays/:id/table (Cambio de mesa)', () => {
    it('debe reubicar la estadía a la mesa 2, liberando la mesa 1', async () => {
      const res = await request(app.getHttpServer())
        .patch(`/stays/${createdStayId}/table`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ newTableId: table2Id })
        .expect(200);

      expect(res.body.tableId).toBe(table2Id);

      // Verificar estado de ambas mesas
      const tableRes = await request(app.getHttpServer())
        .get('/tables')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      const table1 = tableRes.body.find((t: any) => t.id === table1Id);
      const table2 = tableRes.body.find((t: any) => t.id === table2Id);

      expect(table1.isAvailable).toBe(true);
      expect(table2.isAvailable).toBe(false);
    });
  });

  describe('GET /stays/active', () => {
    it('debe listar todas las estadías activas con minutos y costo acumulado', async () => {
      const res = await request(app.getHttpServer())
        .get('/stays/active')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(Array.isArray(res.body)).toBe(true);
      const stay = res.body.find((s: any) => s.id === createdStayId);
      expect(stay).toBeDefined();
      expect(stay.status).toBe('ACTIVA');
      expect(typeof stay.elapsedMinutes).toBe('number');
      expect(typeof stay.estimatedCost).toBe('number');
    });
  });

  describe('POST /stays/:id/close (Check-out)', () => {
    it('debe finalizar la estadía, calcular minutos y costo, y liberar la mesa', async () => {
      const res = await request(app.getHttpServer())
        .post(`/stays/${createdStayId}/close`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(201);

      expect(res.body.status).toBe('FINALIZADA');
      expect(res.body.endTime).toBeDefined();
      expect(typeof res.body.totalMinutes).toBe('number');
      expect(typeof res.body.timeCost).toBe('number');

      // Verificar que mesa 2 fue liberada
      const tableRes = await request(app.getHttpServer())
        .get('/tables')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      const table2 = tableRes.body.find((t: any) => t.id === table2Id);
      expect(table2.isAvailable).toBe(true);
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
  });

  describe('Group Stays without table and Pricing calculation', () => {
    let groupStayId: string;

    it('debe registrar un grupo de personas sin mesa asignada con requestedHours', async () => {
      const res = await request(app.getHttpServer())
        .post('/stays')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          clientName: 'Grupo Amigos Sin Mesa',
          peopleCount: 4,
          requestedHours: 1,
          notes: 'Grupo en barra/sala general',
        })
        .expect(201);

      expect(res.body).toHaveProperty('id');
      expect(res.body.clientName).toBe('Grupo Amigos Sin Mesa');
      expect(res.body.peopleCount).toBe(4);
      expect(res.body.requestedHours).toBe(1);
      expect(res.body.tableId).toBeNull();
      // 4 personas x 6 Bs = 24 Bs
      expect(res.body.estimatedCost).toBe(24);
      expect(res.body.pricing.baseRatePerPerson).toBe(6);
      expect(res.body.pricing.totalCost).toBe(24);

      groupStayId = res.body.id;
    });

    it('debe permitir extender el tiempo solicitado a 2 horas y actualizar tarifa base', async () => {
      const res = await request(app.getHttpServer())
        .patch(`/stays/${groupStayId}/extend-time`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ additionalHours: 1 })
        .expect(200);

      expect(res.body.requestedHours).toBe(2);
      // 2 horas = 11 Bs por persona -> 4 x 11 = 44 Bs
      expect(res.body.pricing.baseRatePerPerson).toBe(11);
      expect(res.body.pricing.totalCost).toBe(44);
    });

    it('debe cerrar la estadía del grupo sin errores aunque no tenga mesa', async () => {
      const res = await request(app.getHttpServer())
        .post(`/stays/${groupStayId}/close`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(201);

      expect(res.body.status).toBe('FINALIZADA');
      expect(res.body.timeCost).toBeGreaterThan(0);
    });

    it('debe filtrar el historial con date=today', async () => {
      const res = await request(app.getHttpServer())
        .get('/stays/history?date=today')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('items');
      const found = res.body.items.find((s: any) => s.id === groupStayId);
      expect(found).toBeDefined();
    });
  });

  describe('GET & PATCH /stays/rate-config', () => {
    it('debe obtener y actualizar la tarifa de tiempo', async () => {
      const getRes = await request(app.getHttpServer())
        .get('/stays/rate-config')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(getRes.body).toHaveProperty('pricePerHour');

      const patchRes = await request(app.getHttpServer())
        .patch('/stays/rate-config')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          pricePerHour: 18.5,
          minimumMinutes: 30,
          gracePeriodMinutes: 5,
        })
        .expect(200);

      expect(patchRes.body.pricePerHour).toBe(18.5);
    });
  });
});
