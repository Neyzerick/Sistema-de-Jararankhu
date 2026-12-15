import { Test } from '@nestjs/testing';
import { INestApplication, UnauthorizedException, type ExecutionContext } from '@nestjs/common';
import request from 'supertest';
import { StaysController } from './stays/stays.controller.js';
import { StaysService } from './stays/stays.service.js';
import { OrdersController } from './orders/orders.controller.js';
import { OrdersService } from './orders/orders.service.js';
import { OrderFulfillmentService } from './orders/order-fulfillment.service.js';
import { UsersController } from './users/users.controller.js';
import { UsersService } from './users/users.service.js';
import { SettingsController } from './settings/settings.controller.js';
import { SettingsService } from './settings/settings.service.js';
import { MenuCategoriesController } from './settings/menu-categories.controller.js';
import { MenuCategoriesService } from './settings/menu-categories.service.js';
import { JwtAuthGuard } from './auth/guards/jwt-auth.guard.js';
import { AuditService } from './audit/audit.service.js';

// Contrato HTTP de la limpieza. Sin Prisma ni conexión a base de datos.
// Las reglas de negocio se verifican además en las pruebas de cada servicio.
describe('Limpieza de rutas sin consumidores de la interfaz', () => {
  let app: INestApplication;
  const id = 'a36a2026-a435-4320-88df-c06ab6cbd458';
  const memberId = 'b36a2026-a435-4320-88df-c06ab6cbd458';
  const stubs = (names: string[]) => Object.fromEntries(names.map((name) => [
    name, vi.fn(async () => ({ handledBy: name })),
  ]));
  const stays = stubs(['registerStay', 'startStay', 'cancelPendingStay', 'renameMember', 'getActiveStays', 'getHistory', 'findOne']);
  const orders = stubs(['getMenuItems', 'getActiveGroupsWithOrders', 'getOrCreateOrder', 'getOrderById', 'addItem', 'updateItem', 'removeItem', 'sendToKitchen']);
  const fulfillment = stubs(['getKitchenOrders', 'updateItemFulfillment']);
  const users = stubs(['create', 'findAll', 'findOne', 'toggleActive', 'update', 'restablecerAccesoPorAdmin', 'remove']);
  const audit = stubs(['consultarRegistroDeAccesos']);
  const settings = stubs(['consultarCatalogo', 'crearProducto', 'editarProducto', 'reorderMenu', 'archivarProducto', 'desarchivarProducto', 'deleteMenuItem', 'getPricingSchemes', 'getActivePricingScheme', 'createPricingScheme', 'activatePricingScheme', 'deletePricingScheme']);
  const categories = stubs(['list', 'save', 'archive', 'restore', 'remove']);

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [StaysController, OrdersController, UsersController, SettingsController, MenuCategoriesController],
      providers: [
        { provide: StaysService, useValue: stays },
        { provide: OrdersService, useValue: orders },
        { provide: OrderFulfillmentService, useValue: fulfillment },
        { provide: UsersService, useValue: users },
        { provide: AuditService, useValue: audit },
        { provide: SettingsService, useValue: settings },
        { provide: MenuCategoriesService, useValue: categories },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate(context: ExecutionContext) {
          const req = context.switchToHttp().getRequest();
          const role = req.headers['x-test-role'];
          if (!role) throw new UnauthorizedException();
          req.user = { sub: id, roles: [role] };
          return true;
        },
      })
      .compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
  });

  afterAll(async () => { await app.close(); });
  beforeEach(() => { vi.clearAllMocks(); });

  it('reserva el registro de accesos para administradores y valida el cursor', async () => {
    const url = '/api/users/access-logs';
    const server = request(app.getHttpServer());
    await server.get(url).expect(401);
    await server.get(url).set('x-test-role', 'MESERO').expect(403);
    await server.get(url).set('x-test-role', 'ADMINISTRADOR').query({ cursor: 'inválido' }).expect(400);
    expect(audit.consultarRegistroDeAccesos).not.toHaveBeenCalled();

    await server.get(url).set('x-test-role', 'ADMINISTRADOR').query({ cursor: id })
      .expect('Cache-Control', 'no-store').expect(200, { handledBy: 'consultarRegistroDeAccesos' });
    expect(audit.consultarRegistroDeAccesos).toHaveBeenCalledWith(id);
  });

  it('recibe el archivo y los datos del catálogo en la misma solicitud de administrador', async () => {
    const bytes = Buffer.from('imagen de prueba');
    const product = { name: 'Café', category: 'BEBIDA_CALIENTE', isAdditional: true, price: 10 };
    await request(app.getHttpServer()).post('/api/settings/catalog')
      .set('x-test-role', 'ADMINISTRADOR')
      .field('product', JSON.stringify(product))
      .attach('image', bytes, { filename: 'foto.png', contentType: 'image/png' })
      .expect(201);
    expect(settings.crearProducto).toHaveBeenCalledWith(product, id, expect.objectContaining({ buffer: bytes }));

    await request(app.getHttpServer()).patch('/api/settings/catalog/1')
      .set('x-test-role', 'MESERO')
      .field('product', '{}')
      .attach('image', bytes, 'foto.png')
      .expect(403);
    expect(settings.editarProducto).not.toHaveBeenCalled();
  });

  const retired = [
    ['post', `/stays/${id}/close`, 404],
    ['post', `/stays/${id}/members/${memberId}/checkout`, 404],
    ['patch', `/stays/${id}/extend-time`, 404],
    ['post', `/stays/${id}/cancel`, 404],
    ['patch', `/orders/${id}/items/batch-ready`, 400],
    ['patch', `/orders/${id}/notes`, 404],
    ['patch', `/users/${id}`, 404],
    ['patch', `/users/${id}/roles`, 404],
    ['get', '/users/roles', 400],
    ['get', '/settings/catalog/categories', 404],
    ['patch', '/settings/catalog/1/toggle-active', 404],
    ['post', `/users/${id}/reset-access`, 404],
  ] as const;

  it.each(retired)('retira %s %s sin ejecutar operaciones de negocio', async (method, path, status) => {
    // Dos rutas antiguas coinciden con patrones dinámicos; sus UUID inválidos
    // se rechazan con 400 antes de acceder a cualquier servicio.
    await request(app.getHttpServer())[method](`/api${path}`)
      .set('x-test-role', 'ADMINISTRADOR')
      .expect(status);
    for (const service of [stays, orders, fulfillment, users, settings]) {
      for (const spy of Object.values(service)) expect(spy).not.toHaveBeenCalled();
    }
  });

  const current = [
    ['post', '/stays', 'registerStay'],
    ['post', `/stays/${id}/start`, 'startStay'],
    ['delete', `/stays/${id}/registration`, 'cancelPendingStay'],
    ['patch', `/stays/${id}/members/${memberId}`, 'renameMember'],
    ['get', '/stays/active', 'getActiveStays'],
    ['get', '/orders/menu', 'getMenuItems'],
    ['get', '/orders/active-groups', 'getActiveGroupsWithOrders'],
    ['get', '/orders/kitchen', 'getKitchenOrders'],
    ['post', `/orders/stay/${id}`, 'getOrCreateOrder'],
    ['post', `/orders/${id}/items`, 'addItem'],
    ['patch', `/orders/${id}/items/${memberId}`, 'updateItem'],
    ['delete', `/orders/${id}/items/${memberId}`, 'removeItem'],
    ['patch', `/orders/${id}/items/${memberId}/fulfillment`, 'updateItemFulfillment'],
    ['post', `/orders/${id}/send-to-kitchen`, 'sendToKitchen'],
    ['post', '/users', 'create'],
    ['patch', `/users/${id}/profile`, 'update'],
    ['patch', `/users/${id}/toggle-active`, 'toggleActive'],
    ['post', `/users/${id}/reset-password`, 'restablecerAccesoPorAdmin'],
    ['get', '/settings/catalog', 'consultarCatalogo'],
    ['patch', '/settings/catalog/order', 'reorderMenu'],
    ['patch', '/settings/catalog/1', 'editarProducto'],
    ['patch', '/settings/catalog/1/archive', 'archivarProducto'],
    ['get', '/settings/pricing/active', 'getActivePricingScheme'],
  ] as const;

  it.each(current)('conserva %s %s', async (method, path, handler) => {
    const res = await request(app.getHttpServer())[method](`/api${path}`)
      .set('x-test-role', 'ADMINISTRADOR')
      .send({});
    expect(res.status).toBe(method === 'post' ? 201 : 200);
    expect(res.body).toEqual({ handledBy: handler });
  });

  it('conserva el permiso del cocinero para preparar por cantidades', async () => {
    await request(app.getHttpServer())
      .patch(`/api/orders/${id}/items/${memberId}/fulfillment`)
      .set('x-test-role', 'COCINERO')
      .send({})
      .expect(200);
    expect(fulfillment.updateItemFulfillment).toHaveBeenCalled();
  });

  it('conserva la restricción administrativa del restablecimiento y catálogo', async () => {
    await request(app.getHttpServer())
      .post(`/api/users/${id}/reset-password`)
      .set('x-test-role', 'MESERO')
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/settings/catalog')
      .set('x-test-role', 'CAJERO')
      .expect(403);
    await request(app.getHttpServer())
      .patch('/api/settings/catalog/order')
      .set('x-test-role', 'MESERO')
      .expect(403);
    expect(users.restablecerAccesoPorAdmin).not.toHaveBeenCalled();
    expect(settings.consultarCatalogo).not.toHaveBeenCalled();
    expect(settings.reorderMenu).not.toHaveBeenCalled();
  });

  it('mantiene protegidas las rutas actuales sin sesión', async () => {
    await request(app.getHttpServer()).post('/api/stays').send({}).expect(401);
    expect(stays.registerStay).not.toHaveBeenCalled();
  });

  it('permite gestionar categorías solo al administrador', async () => {
    const server = request(app.getHttpServer());
    const path = '/api/settings/categories';
    await server.get(path).set('x-test-role', 'MESERO').expect(403);
    await server.post(path).set('x-test-role', 'CAJERO').send({ name: 'Temporada' }).expect(403);
    await server.patch(`${path}/BEBIDA_FRIA`).set('x-test-role', 'MESERO').send({ name: 'Refrescos' }).expect(403);
    expect(categories.list).not.toHaveBeenCalled();
    expect(categories.save).not.toHaveBeenCalled();

    await server.get(path).set('x-test-role', 'ADMINISTRADOR').expect(200);
    await server.post(path).set('x-test-role', 'ADMINISTRADOR').send({ name: 'Temporada' }).expect(201);
    await server.patch(`${path}/BEBIDA_FRIA`).set('x-test-role', 'ADMINISTRADOR').send({ name: 'Refrescos' }).expect(200);
    expect(categories.list).toHaveBeenCalledOnce();
    expect(categories.save).toHaveBeenNthCalledWith(1, 'Temporada', id);
    expect(categories.save).toHaveBeenNthCalledWith(2, 'Refrescos', id, 'BEBIDA_FRIA');
  });

  it('restringe el traslado, archivo, restauración y borrado de categorías al administrador', async () => {
    const server = request(app.getHttpServer());
    const path = '/api/settings/categories/BEBIDA_FRIA';
    const payload = { destinationId: 'BEBIDA_CALIENTE', expectedProductCount: 2 };
    await server.patch(`${path}/archive`).set('x-test-role', 'MESERO').send(payload).expect(403);
    await server.patch(`${path}/restore`).set('x-test-role', 'CAJERO').expect(403);
    await server.delete(path).set('x-test-role', 'CAJERO').expect(403);
    expect(categories.archive).not.toHaveBeenCalled();
    expect(categories.restore).not.toHaveBeenCalled();
    expect(categories.remove).not.toHaveBeenCalled();

    await server.patch(`${path}/archive`).set('x-test-role', 'ADMINISTRADOR').send(payload).expect(200);
    await server.patch(`${path}/restore`).set('x-test-role', 'ADMINISTRADOR').expect(200);
    await server.delete(path).set('x-test-role', 'ADMINISTRADOR').expect(200);
    expect(categories.archive).toHaveBeenCalledWith('BEBIDA_FRIA', payload, id);
    expect(categories.restore).toHaveBeenCalledWith('BEBIDA_FRIA', id);
    expect(categories.remove).toHaveBeenCalledWith('BEBIDA_FRIA', id);
  });
});
