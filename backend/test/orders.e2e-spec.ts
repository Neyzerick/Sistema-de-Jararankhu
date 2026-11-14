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
      const responses = await Promise.all(Array.from({ length: 5 }, () =>
        request(app.getHttpServer())
          .post(`/orders/stay/${stayId}`)
          .set('Authorization', `Bearer ${adminToken}`)
          .expect(201),
      ));

      orderId = responses[0].body.id;
      expect(responses.every((res) => res.body.id === orderId)).toBe(true);
      expect(responses[0].body.stayId).toBe(stayId);
      expect(responses[0].body.status).toBe('PENDIENTE');
      expect(await prisma.order.count({ where: { stayId, status: 'PENDIENTE', sentAt: null } })).toBe(1);
    });

    it('debe retornar el pedido existente si ya fue creado', async () => {
      const res = await request(app.getHttpServer())
        .post(`/orders/stay/${stayId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(201);

      expect(res.body.id).toBe(orderId);
    });

    it('recupera el borrador con cortesías si existe uno vacío heredado', async () => {
      const admin = await prisma.user.findUniqueOrThrow({ where: { username: 'admin' } });
      const legacyStay = await prisma.stay.create({
        data: { clientName: 'Borradores E2E', peopleCount: 1, requestedHours: 1, userId: admin.id },
      });
      try {
        await prisma.order.create({
          data: { stayId: legacyStay.id, userId: admin.id, status: 'PENDIENTE' },
        });
        const filled = await prisma.order.create({
          data: {
            stayId: legacyStay.id,
            userId: admin.id,
            status: 'PENDIENTE',
            items: { create: { menuItemId: menuItemId1, quantity: 1, isComplimentary: true } },
          },
        });

        const groups = await request(app.getHttpServer())
          .get('/orders/active-groups')
          .set('Authorization', `Bearer ${adminToken}`)
          .expect(200);
        expect(groups.body.find((group: { id: string }) => group.id === legacyStay.id).order.id).toBe(filled.id);

        const opened = await request(app.getHttpServer())
          .post(`/orders/stay/${legacyStay.id}`)
          .set('Authorization', `Bearer ${adminToken}`)
          .expect(201);
        expect(opened.body.id).toBe(filled.id);
        expect(opened.body.items).toHaveLength(1);
      } finally {
        await prisma.stay.delete({ where: { id: legacyStay.id } });
      }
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
          notes: 'con hielo',
        })
        .expect(201);

      expect(res.body.items.length).toBe(1);
      expect(res.body.items[0].isComplimentary).toBe(true);
      expect(res.body.items[0].notes).toBe('con hielo');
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
      createdItemId = res.body.items.find((item: { isComplimentary: boolean }) => !item.isComplimentary).id;
    });

    it('no duplica cortesías cuando llegan dos solicitudes al mismo tiempo', async () => {
      const admin = await prisma.user.findUniqueOrThrow({ where: { username: 'admin' } });
      const stay = await prisma.stay.create({
        data: { clientName: 'Cortesías simultáneas E2E', peopleCount: 1, requestedHours: 1, userId: admin.id },
      });
      try {
        const order = await prisma.order.create({ data: { stayId: stay.id, userId: admin.id } });
        const responses = await Promise.all(Array.from({ length: 2 }, () =>
          request(app.getHttpServer())
            .post(`/orders/${order.id}/items`)
            .set('Authorization', `Bearer ${adminToken}`)
            .send({ menuItemId: menuItemId1, quantity: 1, isComplimentary: true }),
        ));
        expect(responses.map((res) => res.status).sort()).toEqual([201, 400]);
        expect(await prisma.orderItem.count({ where: { orderId: order.id, isComplimentary: true } })).toBe(1);
      } finally {
        await prisma.stay.delete({ where: { id: stay.id } });
      }
    });
  });

  describe('PATCH /orders/:orderId/items/:itemId (Update Item)', () => {
    it('debe actualizar la cantidad y nota del ítem', async () => {
      const res = await request(app.getHttpServer())
        .patch(`/orders/${orderId}/items/${createdItemId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          quantity: 3,
          notes: 'Cliente alérgico al limón',
        })
        .expect(200);

      const updated = res.body.items.find((i: any) => i.id === createdItemId);
      expect(updated.quantity).toBe(3);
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

    it('no vuelve a enviar el mismo pedido ni crea otro borrador', async () => {
      await request(app.getHttpServer())
        .post(`/orders/${orderId}/send-to-kitchen`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(400);
      expect(await prisma.order.count({ where: { stayId, status: 'PENDIENTE', sentAt: null } })).toBe(1);
    });
  });
});
