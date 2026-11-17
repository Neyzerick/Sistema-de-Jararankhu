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
import { JwtAuthGuard } from './auth/guards/jwt-auth.guard.js';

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
  const users = stubs(['create', 'findAll', 'findOne', 'toggleActive', 'assignRoles', 'resetAccessByAdmin', 'remove']);
  const settings = stubs(['getCatalog', 'createMenuItem', 'updateMenuItem', 'toggleActiveMenuItem', 'archiveMenuItem', 'unarchiveMenuItem', 'deleteMenuItem', 'getPricingSchemes', 'getActivePricingScheme', 'createPricingScheme', 'activatePricingScheme', 'deletePricingScheme']);

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [StaysController, OrdersController, UsersController, SettingsController],
      providers: [
        { provide: StaysService, useValue: stays },
        { provide: OrdersService, useValue: orders },
        { provide: OrderFulfillmentService, useValue: fulfillment },
        { provide: UsersService, useValue: users },
        { provide: SettingsService, useValue: settings },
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

  const retired = [
    ['post', `/stays/${id}/close`, 404],
    ['post', `/stays/${id}/members/${memberId}/checkout`, 404],
    ['patch', `/stays/${id}/extend-time`, 404],
    ['post', `/stays/${id}/cancel`, 404],
    ['patch', `/orders/${id}/items/batch-ready`, 400],
    ['patch', `/orders/${id}/notes`, 404],
    ['patch', `/users/${id}`, 404],
    ['get', '/users/roles', 400],
    ['get', '/settings/catalog/categories', 404],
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
    ['patch', `/users/${id}/roles`, 'assignRoles'],
    ['patch', `/users/${id}/toggle-active`, 'toggleActive'],
    ['post', `/users/${id}/reset-password`, 'resetAccessByAdmin'],
    ['get', '/settings/catalog', 'getCatalog'],
    ['patch', '/settings/catalog/1/archive', 'archiveMenuItem'],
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
    expect(users.resetAccessByAdmin).not.toHaveBeenCalled();
    expect(settings.getCatalog).not.toHaveBeenCalled();
  });

  it('mantiene protegidas las rutas actuales sin sesión', async () => {
    await request(app.getHttpServer()).post('/api/stays').send({}).expect(401);
    expect(stays.registerStay).not.toHaveBeenCalled();
  });
});
