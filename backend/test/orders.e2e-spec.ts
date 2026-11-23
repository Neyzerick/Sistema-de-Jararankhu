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
  let additionalId: number;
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
      const complimentary = res.body.filter((item: { isComplimentary: boolean }) => item.isComplimentary);
      menuItemId1 = complimentary[0].id;
      menuItemId2 = complimentary[1].id;
      additionalId = res.body.find((item: { isAdditional: boolean }) => item.isAdditional).id;
    });
  });

  it('guarda secciones y orden independientes y entrega una comanda mixta al precio registrado', async () => {
    const headers = { Authorization: `Bearer ${adminToken}` };
    const admin = await prisma.user.findUniqueOrThrow({ where: { username: 'admin' } });
    const stay = await prisma.stay.create({
      data: { clientName: 'Grupo destinos E2E', peopleCount: 2, requestedHours: 1, userId: admin.id, status: 'ACTIVA' },
    });
    const products: number[] = [];
    try {
      const direct = await request(app.getHttpServer()).post('/settings/catalog').set(headers).send({
        name: 'Botella E2E', category: 'BEBIDA_EMBOTELLADA', price: 10, destination: 'ENTREGA_DIRECTA',
        isComplimentary: true, isAdditional: true, isYapa: true,
      }).expect(201);
      products.push(direct.body.id);
      const kitchen = await request(app.getHttpServer()).post('/settings/catalog').set(headers).send({
        name: 'Sándwich E2E', category: 'SANDWICH', price: 15,
        isComplimentary: false, isAdditional: true, isYapa: true,
      }).expect(201);
      products.push(kitchen.body.id);
      const existingYapa = await prisma.menuItem.findMany({
        where: { isYapa: true, isArchived: false }, orderBy: [{ yapaOrder: 'asc' }, { id: 'asc' }],
      });
      expect(existingYapa.map(({ id }) => id)).toEqual(products);
      const reversed = [...products].reverse();
      const reorder = { section: 'YAPA', previousIds: products, ids: reversed };
      await request(app.getHttpServer()).patch('/settings/catalog/order').set(headers).send(reorder).expect(200);
      await request(app.getHttpServer()).patch('/settings/catalog/order').set(headers).send(reorder).expect(409);
      const ordered = await request(app.getHttpServer()).get('/orders/menu').set(headers).expect(200);
      expect(ordered.body.filter((item: { isYapa: boolean }) => item.isYapa)
        .sort((a: { yapaOrder: number }, b: { yapaOrder: number }) => a.yapaOrder - b.yapaOrder)
        .map((item: { id: number }) => item.id)).toEqual(reversed);
      expect(ordered.body.find((item: { id: number }) => item.id === direct.body.id)).toMatchObject({
        isComplimentary: true, isAdditional: true, isYapa: true,
        complimentaryOrder: direct.body.complimentaryOrder, additionalOrder: direct.body.additionalOrder,
      });

      const order = await request(app.getHttpServer()).post(`/orders/stay/${stay.id}`).set(headers).expect(201);
      const itemsPath = `/orders/${order.body.id}/items`;
      await request(app.getHttpServer()).post(itemsPath).set(headers).send({
        menuItemId: direct.body.id, quantity: 2,
      }).expect(201);
      await request(app.getHttpServer()).post(itemsPath).set(headers).send({
        menuItemId: kitchen.body.id, quantity: 1,
      }).expect(201);
      await request(app.getHttpServer()).patch(`/settings/catalog/${direct.body.id}`).set(headers).send({
        price: 12, destination: 'COCINA', isAvailable: false,
      }).expect(200);

      const sent = await request(app.getHttpServer()).post(`/orders/${order.body.id}/send-to-kitchen`).set(headers).expect(201);
      expect(sent.body.status).toBe('EN_PREPARACION');
      const directItem = sent.body.items.find((item: { menuItemId: number }) => item.menuItemId === direct.body.id);
      expect(directItem).toMatchObject({ destination: 'ENTREGA_DIRECTA', status: 'LISTO', preparedRegularQuantity: 2, deliveredRegularQuantity: 0 });
      expect(Number(directItem.unitPrice)).toBe(10);
      const board = await request(app.getHttpServer()).get('/orders/kitchen').set(headers).expect(200);
      expect(board.body.find((item: { id: string }) => item.id === order.body.id).items)
        .toEqual([expect.objectContaining({ menuItemId: kitchen.body.id, status: 'EN_PREPARACION' })]);
      const delivered = await request(app.getHttpServer()).patch(`${itemsPath}/${directItem.id}/fulfillment`).set(headers).send({
        preparedRegularQuantity: 2, preparedUpsizeQuantity: 0, deliveredRegularQuantity: 2, deliveredUpsizeQuantity: 0,
      }).expect(200);
      expect(delivered.body.status).toBe('EN_PREPARACION');
      expect(delivered.body.items.find((item: { id: string }) => item.id === directItem.id).status).toBe('ENTREGADO');
    } finally {
      await prisma.stay.delete({ where: { id: stay.id } });
      await prisma.menuItem.deleteMany({ where: { id: { in: products } } });
    }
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
          menuItemId: additionalId,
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
    it('permite anotar y reducir un exceso heredado, y rechaza aumentarlo', async () => {
      const admin = await prisma.user.findUniqueOrThrow({ where: { username: 'admin' } });
      const grupo = await prisma.stay.create({
        data: { clientName: 'Cupo heredado', peopleCount: 1, requestedHours: 1, userId: admin.id },
      });
      try {
        const pedido = await prisma.order.create({
          data: {
            stayId: grupo.id, userId: admin.id,
            items: { create: { menuItemId: menuItemId1, quantity: 3, isComplimentary: true } },
          },
          include: { items: true },
        });
        const itemId = pedido.items[0].id;
        const editar = () => request(app.getHttpServer())
          .patch(`/orders/${pedido.id}/items/${itemId}`).set('Authorization', `Bearer ${adminToken}`);
        await editar().send({ notes: 'Con hielo' }).expect(200);
        await editar().send({ quantity: 2 }).expect(200);
        await editar().send({ quantity: 3 }).expect(400);
        expect(await prisma.orderItem.findUniqueOrThrow({ where: { id: itemId } }))
          .toMatchObject({ quantity: 2, notes: 'Con hielo' });
      } finally {
        await prisma.stay.delete({ where: { id: grupo.id } });
      }
    });

    it('cuenta las comandas enviadas y concede la última cortesía a una sola edición', async () => {
      const admin = await prisma.user.findUniqueOrThrow({ where: { username: 'admin' } });
      const grupo = await prisma.stay.create({
        data: { clientName: 'Cupo al editar', peopleCount: 4, requestedHours: 1, userId: admin.id },
      });
      try {
        await prisma.order.create({ data: {
          stayId: grupo.id, userId: admin.id, status: 'ENTREGADO', sentAt: new Date(),
          items: { create: { menuItemId: menuItemId1, quantity: 1, isComplimentary: true, status: 'ENTREGADO' } },
        } });
        const borrador = await prisma.order.create({
          data: {
            stayId: grupo.id, userId: admin.id, batchNumber: 2,
            items: { create: [menuItemId1, menuItemId2].map(menuItemId => ({
              menuItemId, quantity: 1, isComplimentary: true,
            })) },
          },
          include: { items: true },
        });
        const editar = (id: string, quantity: number) => request(app.getHttpServer())
          .patch(`/orders/${borrador.id}/items/${id}`)
          .set('Authorization', `Bearer ${adminToken}`).send({ quantity });
        const respuestas = await Promise.all(borrador.items.map(item => editar(item.id, 2)));
        expect(respuestas.map(res => res.status).sort()).toEqual([200, 400]);
        const denegado = respuestas.findIndex(res => res.status === 400);
        expect(respuestas[denegado].body.message).toContain('Solo se permiten 4 bebidas de cortesía');
        const sinCambios = borrador.items[denegado].id;
        const actualizado = borrador.items[1 - denegado].id;
        expect(await prisma.orderItem.findUniqueOrThrow({ where: { id: sinCambios } })).toMatchObject({ quantity: 1 });
        expect(await prisma.auditLog.count({
          where: { entityId: sinCambios, action: 'ORDER_ITEM_UPDATED' },
        })).toBe(0);
        const auditoria = await prisma.auditLog.findFirstOrThrow({
          where: { entityId: actualizado, action: 'ORDER_ITEM_UPDATED' },
        });
        expect(auditoria.userId).toBe(admin.id);
        expect(auditoria.details).toMatchObject({ previous: { quantity: 1 }, current: { quantity: 2 } });
        await editar(actualizado, 1).expect(200);
        await editar(sinCambios, 2).expect(200);
      } finally {
        await prisma.stay.delete({ where: { id: grupo.id } });
      }
    });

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
      const registro = await prisma.auditLog.findFirstOrThrow({
        where: { action: 'ORDER_ITEM_UPDATED', entityId: createdItemId },
      });
      expect(registro.userId).toBe(res.body.user.id);
      expect(registro.details).toMatchObject({
        orderId,
        previous: { quantity: 2 },
        current: { quantity: 3, notes: updated.notes },
      });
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
      const registro = await prisma.auditLog.findFirstOrThrow({
        where: { action: 'ORDER_SENT_TO_KITCHEN', entityId: orderId },
      });
      expect(registro.userId).toBe(res.body.user.id);
      expect(registro.details).toMatchObject({ stayId, batchNumber: res.body.batchNumber, itemCount: 2 });
    });

    it('no vuelve a enviar el mismo pedido ni crea otro borrador', async () => {
      await request(app.getHttpServer())
        .post(`/orders/${orderId}/send-to-kitchen`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(400);
      expect(await prisma.order.count({ where: { stayId, status: 'PENDIENTE', sentAt: null } })).toBe(1);
    });

    it('Cocina confirma una línea, Pedidos ve su avance y la entrega la retira de Cocina', async () => {
      const cocina = async () => {
        const respuesta = await request(app.getHttpServer()).get('/orders/kitchen')
          .set('Authorization', `Bearer ${adminToken}`).expect(200);
        return respuesta.body.filter((pedido: { stayId: string }) => pedido.stayId === stayId);
      };
      const cola = await cocina();
      expect(cola).toHaveLength(1);
      expect(cola[0].id).toBe(orderId);
      const item = cola[0].items[0];
      const cantidades = {
        preparedRegularQuantity: item.quantity - item.upsizeQuantity, preparedUpsizeQuantity: item.upsizeQuantity,
        deliveredRegularQuantity: 0, deliveredUpsizeQuantity: 0,
      };
      const confirmar = () => request(app.getHttpServer()).patch(`/orders/${orderId}/items/${item.id}/fulfillment`)
        .set('Authorization', `Bearer ${adminToken}`);
      await confirmar().send(cantidades).expect(200);
      const grupos = await request(app.getHttpServer()).get('/orders/active-groups')
        .set('Authorization', `Bearer ${adminToken}`).expect(200);
      const grupo = grupos.body.find((g: { id: string }) => g.id === stayId);
      expect(grupo.orders).toEqual(expect.arrayContaining([expect.objectContaining({
        id: orderId, status: 'EN_PREPARACION', items: expect.arrayContaining([
          expect.objectContaining({ id: item.id, status: 'LISTO', ...cantidades }),
        ]),
      })]));
      const registro = await prisma.auditLog.findFirstOrThrow({
        where: { entityId: item.id, action: 'ORDER_ITEM_FULFILLMENT_UPDATED' },
      });
      expect(registro.userId).toBe(cola[0].user.id);
      expect(registro.details).toMatchObject({ orderId, ...cantidades });
      await confirmar().send({ ...cantidades, deliveredRegularQuantity: cantidades.preparedRegularQuantity,
        deliveredUpsizeQuantity: cantidades.preparedUpsizeQuantity }).expect(200);
      const [pendiente] = await cocina();
      expect(pendiente.items.map((producto: { id: string }) => producto.id)).toEqual(
        cola[0].items.slice(1).map((producto: { id: string }) => producto.id),
      );
    });
  });
});
