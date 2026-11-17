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
  let memberId: string;
  let restoreAdmin: (() => Promise<void>) | undefined;
  const ownStayIds: string[] = [];

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
    restoreAdmin = await prepareAdminForE2E(app);
    const login = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ username: 'admin', password: E2E_ADMIN_PASSWORD })
      .expect(201);
    adminToken = login.body.access_token;
  });

  afterAll(async () => {
    try {
      // Solo registros creados por esta suite; no cerrar estadías del negocio.
      const prisma = app.get(PrismaService);
      await prisma.$transaction(async (tx) => {
        await tx.stayMember.deleteMany({ where: { stayId: { in: ownStayIds } } });
        await tx.stay.deleteMany({ where: { id: { in: ownStayIds } } });
      });
    } finally {
      if (restoreAdmin) await restoreAdmin();
      await app.close();
    }
  });

  it('registra un grupo pendiente con integrantes y estimación, sin iniciar el reloj', async () => {
    const res = await request(app.getHttpServer())
      .post('/stays')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ clientName: 'Grupo Amigos E2E', peopleCount: 3, requestedHours: 1 })
      .expect(201);
    createdStayId = res.body.id;
    ownStayIds.push(createdStayId);
    memberId = res.body.members[0].id;
    expect(res.body.status).toBe('PENDIENTE');
    expect(res.body.members).toHaveLength(3);
    expect(res.body.elapsedMinutes).toBe(0);
    expect(res.body.pricing.totalCost).toBeGreaterThanOrEqual(0);
  });

  it('rechaza datos inválidos al registrar', async () => {
    await request(app.getHttpServer())
      .post('/stays')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ peopleCount: 0 })
      .expect(400);
  });

  it('inicia el grupo desde Pedidos y rechaza un segundo inicio', async () => {
    const res = await request(app.getHttpServer())
      .post(`/stays/${createdStayId}/start`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(201);
    expect(res.body.stay.status).toBe('ACTIVA');
    expect(res.body.stay.members).toHaveLength(3);
    await request(app.getHttpServer())
      .post(`/stays/${createdStayId}/start`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(400);
  });

  it('conserva la consulta de grupos activos con cálculo tarifario', async () => {
    const res = await request(app.getHttpServer())
      .get('/stays/active')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const stay = res.body.find((s: { id: string }) => s.id === createdStayId);
    expect(stay?.status).toBe('ACTIVA');
    expect(typeof stay.estimatedCost).toBe('number');
  });

  it('conserva el cambio de nombre de un integrante', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/stays/${createdStayId}/members/${memberId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Integrante E2E' })
      .expect(200);
    expect(res.body.name).toBe('Integrante E2E');
  });

  it('cancela solo registros pendientes y protege grupos ya iniciados', async () => {
    const pending = await request(app.getHttpServer())
      .post('/stays')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ peopleCount: 1 })
      .expect(201);
    ownStayIds.push(pending.body.id);
    await request(app.getHttpServer())
      .delete(`/stays/${pending.body.id}/registration`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    await request(app.getHttpServer())
      .delete(`/stays/${createdStayId}/registration`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(400);
  });

  it('conserva el historial y su validación de fechas', async () => {
    const res = await request(app.getHttpServer())
      .get('/stays/history?date=today')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(Array.isArray(res.body.items)).toBe(true);
    await request(app.getHttpServer())
      .get('/stays/history?date=invalida')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(400);
  });
});
