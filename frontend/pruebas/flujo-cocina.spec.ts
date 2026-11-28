import { expect, test, type Page, type Route } from '@playwright/test';
import type { ComandaCocina, ProductoCocina } from '../components/cocina/tipos-cocina';

test.use({ timezoneId: 'Asia/Tokyo' });

const hora = '2026-11-19T14:05:00Z';
const cocinero = { id: 'usuario-cocina', username: 'cocinero' };

function producto(id: number, nombre: string, cantidad: number, agrandados = 0): ProductoCocina {
  return {
    id: 'item-' + id, orderId: 'pedido', menuItemId: id, quantity: cantidad, upsizeQuantity: agrandados,
    preparedRegularQuantity: 0, preparedUpsizeQuantity: 0, deliveredRegularQuantity: 0, deliveredUpsizeQuantity: 0,
    notes: id === 1 ? 'Sin azúcar' : '', status: 'EN_PREPARACION', isComplimentary: id === 1,
    menuItem: { id, name: nombre, category: 'BEBIDA_FRIA', isComplimentary: id === 1 },
  };
}

function comanda(): ComandaCocina {
  return {
    id: 'pedido', stayId: 'mesa', batchNumber: 1, sentAt: hora, status: 'EN_PREPARACION',
    createdAt: hora, updatedAt: hora, user: cocinero,
    stay: { id: 'mesa', clientName: 'Mesa del patio', peopleCount: 3, requestedHours: 1, startTime: '2026-11-19T14:00:00Z', status: 'ACTIVA' },
    items: [producto(1, 'Limonada', 3, 1), producto(2, 'Té frío', 1)],
  };
}

async function abrir(page: Page, cola: ComandaCocina[], confirmar?: (route: Route, id: string) => Promise<void>) {
  await page.route('**/api/**', async route => {
    const req = route.request();
    const ruta = new URL(req.url()).pathname;
    if (ruta === '/api/auth/profile') return route.fulfill({ json: { ...cocinero, roles: ['COCINERO'] } });
    if (ruta === '/api/auth/session-activity') return route.fulfill({ json: { ok: true } });
    if (req.method() === 'GET' && ruta === '/api/orders/kitchen') return route.fulfill({ json: cola });
    const item = ruta.match(/^\/api\/orders\/pedido\/items\/(item-\d+)\/fulfillment$/);
    if (req.method() === 'PATCH' && item && confirmar) return confirmar(route, item[1]);
    throw new Error('Petición inesperada: ' + req.method() + ' ' + ruta);
  });
  await page.goto('/dashboard/kitchen');
  await expect(page.getByRole('button', { name: 'Actualizar' })).toBeEnabled();
}

function preparar(comanda: ComandaCocina, id: string, route: Route) {
  const item = comanda.items.find(producto => producto.id === id)!;
  Object.assign(item, route.request().postDataJSON());
  if (item.preparedRegularQuantity + item.preparedUpsizeQuantity === item.quantity) item.status = 'LISTO';
  if (comanda.items.every(producto => producto.status === 'LISTO')) comanda.status = 'LISTO';
  return route.fulfill({ json: comanda });
}

test('permite llegar a la última comanda sin desplazar el dashboard', async ({ page }) => {
  const cola = Array.from({ length: 16 }, (_, indice) => ({
    ...comanda(), id: `pedido-${indice + 1}`, batchNumber: indice + 1,
  }));

  await abrir(page, cola);
  const ultimaComanda = page.getByText('Pedido #16', { exact: true });
  await expect(ultimaComanda).not.toBeInViewport();
  await ultimaComanda.scrollIntoViewIfNeeded();
  await expect(ultimaComanda).toBeInViewport();
  await expect(page.getByRole('button', { name: 'Salir' })).toBeInViewport();
  expect(await page.evaluate(() => ({
    posicion: window.scrollY,
    recorrido: document.documentElement.scrollHeight - document.documentElement.clientHeight,
  }))).toEqual({ posicion: 0, recorrido: 0 });
});

test('selecciona normales y agrandados, confirma por tandas y retira las comandas entregadas', async ({ page }) => {
  const pedido = comanda();
  pedido.stay.notes = '[VENTA_EXTERNA]';
  pedido.stay.clientName = '09:55';
  const borrador = { ...pedido, sentAt: '', batchNumber: 2, id: 'borrador' };
  const cola = [pedido, borrador];
  await page.clock.install({ time: new Date('2026-11-19T14:05:30Z') });
  const envios: unknown[] = [];
  await abrir(page, cola, async (route, id) => {
    envios.push({ id, ...route.request().postDataJSON() });
    return preparar(pedido, id, route);
  });
  const boton = (nombre: string | RegExp) => page.getByRole('button', { name: nombre, exact: typeof nombre === 'string' });
  await expect(page.getByText('Pedido #2')).toHaveCount(0);
  await expect(page.getByText('10:00', { exact: true })).toBeVisible();
  await expect(page.getByText('Venta externa', { exact: true })).toBeVisible();
  await expect(page.getByText(/Desde envío · 00:\d{2}/)).toBeVisible();
  await expect(page.getByText(/Sin azúcar/)).toBeVisible();
  await boton('Plegar todos').click();
  await expect(page.getByText('Limonada')).toHaveCount(0);
  await boton('Desplegar todos').click();
  await boton('Sumar normales a enviar seleccionados').click();
  await boton('Sumar agrandados a enviar seleccionados').click();
  expect(envios).toEqual([]);
  await boton('Enviar seleccionados (2)').click();
  await expect(page.getByText('2/4 unidades preparadas')).toBeVisible();
  await boton(/^Listos \/ Por Recoger/).click();
  await expect(page.getByText('10:00', { exact: true })).toHaveCount(0);
  await boton(/^Por Preparar/).click();
  await boton('Seleccionar todo').click();
  await boton('Deseleccionar todo').click();
  await expect(boton('Enviar seleccionados')).toBeDisabled();
  await boton('Seleccionar todo').click();
  await boton('Enviar seleccionados (2)').click();
  await boton(/^Listos \/ Por Recoger/).click();
  await expect(page.getByText(/¡Pedido preparado!/)).toBeVisible();
  const cantidades = (id: string, normales: number, agrandados: number) => ({
    id, preparedRegularQuantity: normales, preparedUpsizeQuantity: agrandados,
    deliveredRegularQuantity: 0, deliveredUpsizeQuantity: 0,
  });
  expect(envios).toEqual([cantidades('item-1', 1, 1), cantidades('item-1', 2, 1), cantidades('item-2', 1, 0)]);
  // La siguiente lectura ya refleja la entrega registrada desde Pedidos.
  cola.splice(0, 1);
  await boton('Actualizar').click();
  await expect(page.getByText('¡Todo al día!')).toBeVisible();
});

test('si una confirmación falla, reintenta solo el producto pendiente', async ({ page }) => {
  const pedido = comanda();
  const intentos: string[] = [];
  await abrir(page, [pedido], async (route, id) => {
    intentos.push(id);
    if (intentos.length === 2) return route.fulfill({ status: 503, json: { message: 'Servicio temporalmente ocupado' } });
    return preparar(pedido, id, route);
  });
  await page.getByRole('button', { name: 'Seleccionar todo' }).click();
  await page.getByRole('button', { name: 'Enviar seleccionados (4)' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Servicio temporalmente ocupado' })).toBeVisible();
  await expect(page.getByText('3/4 unidades preparadas')).toBeVisible();
  await page.getByRole('button', { name: 'Enviar seleccionados (1)' }).click();
  await expect(page.getByText(/¡Pedido preparado!/)).toBeVisible();
  expect(intentos).toEqual(['item-1', 'item-2', 'item-2']);
});

test('reconcilia una confirmación guardada si se pierde su respuesta', async ({ page }) => {
  const pedido = comanda();
  let envios = 0;
  await abrir(page, [pedido], async (route, id) => {
    envios++;
    expect(id).toBe('item-1');
    Object.assign(pedido.items[0], route.request().postDataJSON());
    return route.abort('failed');
  });
  await page.getByRole('button', { name: 'Sumar normales a enviar seleccionados' }).click();
  await page.getByRole('button', { name: 'Enviar seleccionados (1)' }).click();
  await expect(page.getByText('1/4 unidades preparadas')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Enviar seleccionados', exact: true })).toBeDisabled();
  expect(envios).toBe(1);
});

test('el refresco reconoce una comanda nueva aunque salga otra, y respeta el silencio', async ({ page }) => {
  const cola = [comanda()];
  await page.clock.install();
  await page.addInitScript(() => {
    HTMLMediaElement.prototype.play = async function () {
      const body = document.body;
      body.dataset.avisos = String(Number(body.dataset.avisos ?? 0) + 1);
    };
  });
  await abrir(page, cola);
  const audio = await page.request.get('/sounds/aviso-cocina.wav');
  expect(audio.ok()).toBeTruthy();
  expect((await audio.body()).toString('ascii', 0, 4)).toBe('RIFF');
  cola[0] = { ...cola[0], id: 'reemplazo', batchNumber: 2 };
  await page.clock.fastForward(10_000);
  await expect(page.getByText('Pedido #2')).toBeVisible();
  await expect(page.locator('body')).toHaveAttribute('data-avisos', '1');
  const recarga = page.waitForResponse('**/api/orders/kitchen');
  await page.getByTitle('Silenciar notificaciones').click();
  await recarga;
  cola[0] = { ...cola[0], id: 'siguiente', batchNumber: 3 };
  await page.clock.fastForward(10_000);
  await expect(page.getByText('Pedido #3')).toBeVisible();
  await expect(page.locator('body')).toHaveAttribute('data-avisos', '1');
});
