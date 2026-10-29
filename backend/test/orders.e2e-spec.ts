import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { E2E_ADMIN_PASSWORD, prepareAdminForE2E } from './helpers/e2e-admin.js';

describe('Orders Module (e2e)', () => {
  let app: INestApplication;
  let adminToken: string;
  let prisma: PrismaService;
  let stayId: string;
  let orderId: string;
  let menuItemId1: number;
  let menuItemId2: number;
  let createdItemId: string;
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

    prisma = app.get(PrismaService);
    restoreAdmin = await prepareAdminForE2E(app);

    // Login as admin
    const loginRes = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ username: 'admin', password: E2E_ADMIN_PASSWORD })
      .expect(201);

    adminToken = loginRes.body.access_token;

    // Crear una estadía activa de prueba con 2 personas
    const adminUser = await prisma.user.findUnique({ where: { username: 'admin' } });
    const stay = await prisma.stay.create({
      data: {
        clientName: 'Grupo Amigos E2E',
        peopleCount: 2,
        requestedHours: 2,
        userId: adminUser!.id,
        status: 'ACTIVA',
      },
    });
    stayId = stay.id;
  });

  afterAll(async () => {
    // Limpieza
    if (orderId && prisma) {
      await prisma.order.deleteMany({ where: { id: orderId } });
    }
    if (stayId && prisma) {
      await prisma.stay.deleteMany({ where: { id: stayId } });
    }
    if (restoreAdmin) await restoreAdmin();
    if (app) {
      await app.close();
    }
  });

  describe('GET /orders/menu', () => {
    it('debe obtener la lista de ítems del menú disponibles', async () => {
      const res = await request(app.getHttpServer())
        .get('/orders/menu')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body.length).toBeGreaterThan(0);
      menuItemId1 = res.body[0].id;
      menuItemId2 = res.body[1].id;
    });
  });

  describe('GET /orders/active-groups', () => {
    it('debe listar los grupos activos con su estado de pedido', async () => {
      const res = await request(app.getHttpServer())
        .get('/orders/active-groups')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(Array.isArray(res.body)).toBe(true);
      const found = res.body.find((g: any) => g.id === stayId);
      expect(found).toBeDefined();
      expect(found.clientName).toBe('Grupo Amigos E2E');
      expect(found.peopleCount).toBe(2);
    });
  });

  describe('POST /orders/stay/:stayId (Get or Create Order)', () => {
    it('debe crear un pedido para la estadía activa', async () => {
      const res = await request(app.getHttpServer())
        .post(`/orders/stay/${stayId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(201);

      expect(res.body).toHaveProperty('id');
      expect(res.body.stayId).toBe(stayId);
      expect(res.body.status).toBe('PENDIENTE');
      orderId = res.body.id;
    });

    it('debe retornar el pedido existente si ya fue creado', async () => {
      const res = await request(app.getHttpServer())
        .post(`/orders/stay/${stayId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(201);

      expect(res.body.id).toBe(orderId);
    });
  });

  describe('POST /orders/:orderId/items (Add Item)', () => {
    it('debe agregar una bebida de cortesía al pedido', async () => {
      const res = await request(app.getHttpServer())
        .post(`/orders/${orderId}/items`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          menuItemId: menuItemId1,
          quantity: 1,
          isComplimentary: true,
          variant: 'con hielo',
        })
        .expect(201);

      expect(res.body.items.length).toBe(1);
      expect(res.body.items[0].isComplimentary).toBe(true);
      expect(res.body.items[0].variant).toBe('con hielo');
      createdItemId = res.body.items[0].id;
    });

    it('debe agregar la segunda cortesía permitida (límite 2 personas)', async () => {
      const res = await request(app.getHttpServer())
        .post(`/orders/${orderId}/items`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          menuItemId: menuItemId2,
          quantity: 1,
          isComplimentary: true,
        })
        .expect(201);

      expect(res.body.items.length).toBe(2);
    });

    it('debe rechazar una 3ra cortesía si el grupo solo tiene 2 personas', async () => {
      const res = await request(app.getHttpServer())
        .post(`/orders/${orderId}/items`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          menuItemId: menuItemId1,
          quantity: 1,
          isComplimentary: true,
        })
        .expect(400);

      expect(res.body.message).toContain('Solo se permiten 2 bebidas de cortesía');
    });

    it('debe permitir agregar pedidos adicionales sin límite de cortesía', async () => {
      const res = await request(app.getHttpServer())
        .post(`/orders/${orderId}/items`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          menuItemId: menuItemId1,
          quantity: 2,
          isComplimentary: false,
          notes: 'Para llevar luego',
        })
        .expect(201);

      expect(res.body.items.length).toBe(3);
    });
  });

  describe('PATCH /orders/:orderId/items/:itemId (Update Item)', () => {
    it('debe actualizar la cantidad y nota del ítem', async () => {
      const res = await request(app.getHttpServer())
        .patch(`/orders/${orderId}/items/${createdItemId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          variant: 'sin azúcar y bien frío',
          notes: 'Cliente alérgico al limón',
        })
        .expect(200);

      const updated = res.body.items.find((i: any) => i.id === createdItemId);
      expect(updated.variant).toBe('sin azúcar y bien frío');
      expect(updated.notes).toBe('Cliente alérgico al limón');
    });
  });

  describe('DELETE /orders/:orderId/items/:itemId (Remove Item)', () => {
    it('debe eliminar un ítem del pedido', async () => {
      const res = await request(app.getHttpServer())
        .delete(`/orders/${orderId}/items/${createdItemId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      const found = res.body.items.find((i: any) => i.id === createdItemId);
      expect(found).toBeUndefined();
    });
  });

  describe('POST /orders/:orderId/send-to-kitchen', () => {
    it('debe enviar el pedido a cocina cambiando su estado a EN_PREPARACION', async () => {
      const res = await request(app.getHttpServer())
        .post(`/orders/${orderId}/send-to-kitchen`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(201);

      expect(res.body.status).toBe('EN_PREPARACION');
      expect(res.body.items.every((i: any) => i.status === 'EN_PREPARACION')).toBe(true);
    });
  });
});
