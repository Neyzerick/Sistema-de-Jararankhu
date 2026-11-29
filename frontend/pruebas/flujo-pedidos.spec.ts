import { expect, test, type Page, type Route } from '@playwright/test';
import type { GrupoActivo, DatosProductoMenu, DatosPedido, DatosProductoPedido } from '../components/pedidos/tipos-pedido';

test.use({ timezoneId: 'Asia/Tokyo' });

const mesero = { id: 'usuario-1', username: 'Ana' };
const fecha = '2026-11-18T13:00:00.000Z';
const cortesia: DatosProductoMenu = {
  id: 1, name: 'Limonada', category: 'BEBIDA_FRIA', menuCategory: { name: 'Bebidas Frías' },
  isAvailable: true, isComplimentary: true, isAdditional: false, isYapa: false,
  destination: 'COCINA', complimentaryOrder: 1, additionalOrder: 1, yapaOrder: 1,
};
const adicional: DatosProductoMenu = {
  ...cortesia, id: 2, name: 'Frappé de prueba', category: 'FRAPPE', menuCategory: { name: 'Frappés' },
  isComplimentary: false, isAdditional: true, price: 12,
};

function crearBorrador(numero = 1): DatosPedido {
  return { id: 'pedido-' + numero, stayId: 'mesa-1', batchNumber: numero, status: 'PENDIENTE', user: mesero, items: [] };
}

function crearItem(pedido: DatosPedido, producto: DatosProductoMenu): DatosProductoPedido {
  return {
    id: 'item-' + producto.id, orderId: pedido.id, menuItemId: producto.id, menuItem: producto,
    quantity: 1, upsizeQuantity: 0, upsizeUnitPrice: 4, unitPrice: Number(producto.price ?? 0), destination: producto.destination, notes: '', isComplimentary: producto.isComplimentary,
    deliveredRegularQuantity: 0, deliveredUpsizeQuantity: 0, preparedRegularQuantity: 0,
    preparedUpsizeQuantity: 0, status: 'PENDIENTE',
  };
}

function crearGrupo(borrador: DatosPedido, externo = false): GrupoActivo {
  return {
    id: borrador.stayId, clientName: 'Mesa de Ana', peopleCount: 1, requestedHours: externo ? 0 : 1,
    startTime: fecha, status: 'PENDIENTE', attendedBy: mesero, pendingComplimentary: true,
    order: borrador, orders: [borrador],
  };
}

async function abrirPedidos(page: Page, grupo: GrupoActivo, mutar: (route: Route, ruta: string) => Promise<void>, menu = [cortesia, adicional]) {
  await page.route('**/api/**', async route => {
    const request = route.request();
    const ruta = new URL(request.url()).pathname.slice(4);
    if (ruta === '/auth/session-activity') return route.fulfill({ json: { ok: true } });
    if (request.method() !== 'GET') return mutar(route, request.method() + ' ' + ruta);
    switch (ruta) {
      case '/auth/profile': return route.fulfill({ json: { ...mesero, roles: ['CAJERO'] } });
      case '/orders/menu': return route.fulfill({ json: menu });
      case '/orders/active-groups': return route.fulfill({ json: [grupo] });
      case '/cash/opening-suggestion':
      case '/cash/current':
      case '/settings/pricing/active': return route.fulfill({ body: 'null', contentType: 'application/json' });
      case '/stays/active':
      case '/payments/pending': return route.fulfill({ json: [] });
      default: throw new Error('Consulta inesperada: ' + ruta);
    }
  });
  await page.goto('/dashboard/orders?stayId=' + grupo.id);
}

async function mostrarPanel(page: Page, panel: 'grupos' | 'menu') {
  const boton = page.getByRole('button', { name: panel === 'grupos' ? /^Grupos y Pedidos/ : /^Menú de Bebidas$/ });
  if (await boton.isVisible()) await boton.click();
}

function enviarPedido(grupo: GrupoActivo, pedido: DatosPedido) {
  pedido.status = 'EN_PREPARACION';
  pedido.sentAt = fecha;
  grupo.status = 'ACTIVA';
  grupo.order = crearBorrador(pedido.batchNumber + 1);
  grupo.orders.push(grupo.order);
}

test('permite llegar al último pedido sin desplazar el dashboard', async ({ page }) => {
  const borrador = crearBorrador(17);
  const grupo = crearGrupo(borrador);
  grupo.status = 'ACTIVA';
  grupo.orders = Array.from({ length: 16 }, (_, indice): DatosPedido => {
    const pedido = crearBorrador(indice + 1);
    const item = crearItem(pedido, adicional);
    return {
      ...pedido, sentAt: fecha, status: 'EN_PREPARACION',
      items: [{ ...item, id: `${pedido.id}-${item.id}`, status: 'EN_PREPARACION' }],
    };
  }).concat(borrador);

  await abrirPedidos(page, grupo, route => route.abort());
  await expect(page.getByText('Grupos y Pedidos (09:00)', { exact: true })).toBeAttached();
  await mostrarPanel(page, 'grupos');
  const ultimoPedido = page.getByText('Pedido #16', { exact: true });
  await expect(ultimoPedido).not.toBeInViewport();
  await ultimoPedido.scrollIntoViewIfNeeded();
  await expect(ultimoPedido).toBeInViewport();
  await expect(page.getByRole('button', { name: 'Salir' })).toBeInViewport();
  expect(await page.evaluate(() => ({
    posicion: window.scrollY,
    recorrido: document.documentElement.scrollHeight - document.documentElement.clientHeight,
  }))).toEqual({ posicion: 0, recorrido: 0 });
});

test('habilita la Yapita por tiempo y conserva el cupo de Cortesía', async ({ page }) => {
  const pedido = crearBorrador();
  const grupo = crearGrupo(pedido);
  const yapa = { ...adicional, id: 3, name: 'Snack Yapita', isYapa: true, destination: 'ENTREGA_DIRECTA' as const };
  grupo.status = 'ACTIVA';
  grupo.peopleCount = 2;
  grupo.yapaMembers = [
    { id: 'member-1', slots: [{ afterMinutes: 156, availableAt: '2026-11-18T13:01:00Z' }] },
    { id: 'member-2', slots: [{ afterMinutes: 156, availableAt: '2026-11-18T13:20:00Z' }] },
  ];
  await page.clock.install({ time: new Date(fecha) });
  await abrirPedidos(page, grupo, async (route, action) => {
    if (action.startsWith('DELETE')) {
      expect(action).toBe('DELETE /orders/pedido-1/items/item-3-2');
      pedido.items = pedido.items.filter(item => item.id !== 'item-3-2');
      return route.fulfill({ json: pedido });
    }
    if (action === 'POST /orders/pedido-1/send-to-kitchen') {
      enviarPedido(grupo, pedido);
      pedido.status = 'LISTO';
      for (const item of pedido.items) Object.assign(item, { status: 'LISTO', preparedRegularQuantity: 1 });
      return route.fulfill({ json: pedido });
    }
    if (action.endsWith('/fulfillment')) {
      const item = pedido.items.find(item => action === `PATCH /orders/pedido-1/items/${item.id}/fulfillment`);
      if (!item) throw new Error('Entrega inesperada: ' + action);
      Object.assign(item, { status: 'ENTREGADO', deliveredRegularQuantity: 1 });
      if (pedido.items.every(item => item.status === 'ENTREGADO')) pedido.status = 'ENTREGADO';
      return route.fulfill({ json: pedido });
    }
    expect(action).toBe('POST /orders/pedido-1/items');
    expect(route.request().postDataJSON()).toEqual({ menuItemId: 3, quantity: 1, isComplimentary: false, yapa: true });
    const numero = pedido.items.length + 1;
    pedido.items.push({
      ...crearItem(pedido, yapa), isComplimentary: true, unitPrice: 0, upsizeUnitPrice: 0,
      id: 'item-3-' + numero, yapaMemberId: 'member-' + numero, yapaAfterMinutes: 156,
    });
    return route.fulfill({ json: pedido });
  }, [cortesia, adicional, yapa]);
  await mostrarPanel(page, 'menu');
  await expect(page.getByText('Grupo · 09:00 (2 pers.)')).toBeVisible();
  await page.getByRole('button', { name: 'Yapa', exact: true }).click();
  const add = page.getByRole('button', { name: 'Agregar Yapita de Snack Yapita' });
  const todasPedidas = 'Todas las yapitas pedidas (2/2)';
  await expect(page.getByText(/Próxima Yapita en/)).toBeVisible();
  await expect(page.getByText(/Todas las yapitas pedidas/)).toHaveCount(0);
  await expect(add).toHaveCount(0);
  await page.clock.fastForward(61_000);
  const menu = page.getByRole('region', { name: 'Menú de pedidos' });
  await expect(menu.getByText('Falta Yapa', { exact: true })).toBeVisible();
  await expect(page.getByRole('combobox', { name: /Para quién es la Yapita/ })).toHaveCount(0);
  await add.click();
  await expect(add).toHaveCount(0);
  await expect(menu.getByText('Todas las yapitas pedidas (1/1)')).toBeVisible();
  await page.clock.fastForward(20 * 60_000);
  await expect(add).toBeEnabled();
  await expect(menu.getByText(/Todas las yapitas pedidas/)).toHaveCount(0);
  await add.click();
  await expect(menu.getByText(todasPedidas)).toBeVisible();
  await page.getByRole('button', { name: 'Cortesía', exact: true }).click();
  await expect(page.getByText('Tienes 2 de 2 cortesía(s) por pedir')).toBeVisible();
  await mostrarPanel(page, 'grupos');
  const filasYapita = page.getByText('Snack Yapita', { exact: true }).filter({ visible: true });
  await expect(filasYapita).toHaveCount(1);
  await expect(page.getByText(/^2\s*unidades$/)).toBeVisible();
  await page.getByRole('button', { name: 'Eliminar una unidad', exact: true }).click();
  await expect(page.getByText(/^1\s*unidad$/)).toBeVisible();
  await expect(page.getByText(todasPedidas)).toHaveCount(0);
  await mostrarPanel(page, 'menu');
  await page.getByRole('button', { name: 'Yapa', exact: true }).click();
  await expect(add).toBeEnabled();
  await add.click();
  await mostrarPanel(page, 'grupos');
  await page.getByRole('button', { name: /Enviar pedido/i }).click();
  const porEntregar = page.getByText('2 Yapitas por entregar', { exact: true });
  await expect(porEntregar.filter({ visible: true }).first()).toBeVisible();
  await expect(filasYapita).toHaveCount(1);
  await expect(page.getByText(/^2\s*unidades$/)).toBeVisible();
  await page.getByRole('button', { name: 'Entregar', exact: true }).click();
  await expect(porEntregar).toHaveCount(0);
  await expect(page.getByText(todasPedidas).filter({ visible: true }).first()).toBeVisible();
});

test('desde Caja completa el cupo de cortesías e inicia la estadía con su primera comanda', async ({ page }) => {
  const pedido = crearBorrador();
  const grupo = crearGrupo(pedido);
  const operaciones: string[] = [];
  await abrirPedidos(page, grupo, async (route, ruta) => {
    operaciones.push(ruta);
    if (ruta === 'POST /orders/pedido-1/items') {
      expect(route.request().postDataJSON()).toEqual({ menuItemId: 1, quantity: 1, isComplimentary: true });
      pedido.items.push(crearItem(pedido, cortesia));
      return route.fulfill({ json: pedido });
    }
    expect(ruta).toBe('POST /stays/mesa-1/start');
    enviarPedido(grupo, pedido);
    grupo.startTime = pedido.sentAt = '2026-11-18T13:12:00.000Z';
    return route.fulfill({ json: { sentOrder: { itemCount: 1, batchNumber: 1 } } });
  });
  await expect(page.getByText(/^Grupo · Por iniciar/)).toBeVisible();
  await page.getByRole('button', { name: 'Agregar (1)', exact: true }).click();
  await expect(page.getByRole('button', { name: /Iniciar y enviar pedido/ })).toBeVisible();
  await mostrarPanel(page, 'menu');
  await expect(page.getByRole('button', { name: 'Pedida', exact: true })).toBeDisabled();
  await mostrarPanel(page, 'grupos');
  await page.getByRole('button', { name: /Iniciar y enviar pedido/ }).click();
  await expect(page.getByText(/Estadía iniciada y pedido #1 enviado/)).toBeVisible();
  await expect(page.getByRole('heading', { name: '09:12', exact: true })).toBeVisible();
  expect(operaciones).toEqual(['POST /orders/pedido-1/items', 'POST /stays/mesa-1/start']);
});

test('el editor cuenta cortesías enviadas y permite corregir si otro mesero usa el último cupo', async ({ page }) => {
  const enviado = crearBorrador();
  const grupo = crearGrupo(enviado);
  const anterior = crearItem(enviado, cortesia);
  enviado.items.push(anterior);
  enviarPedido(grupo, enviado);
  grupo.peopleCount = 3;
  const borrador = grupo.order!;
  const item = crearItem(borrador, cortesia);
  borrador.items.push(item);
  let intentos = 0;
  await abrirPedidos(page, grupo, async (route, ruta) => {
    expect(ruta).toBe('PATCH /orders/pedido-2/items/item-1');
    const cambios = route.request().postDataJSON();
    if (++intentos === 1) {
      expect(cambios.quantity).toBe(2);
      borrador.items.push({ ...item, id: 'item-otro-mesero', notes: 'Sin hielo' });
      return route.fulfill({ status: 400, json: { message: 'Cupo de cortesías agotado' } });
    }
    expect(cambios).toMatchObject({ quantity: 1, upsizeQuantity: 1, notes: 'Con hielo' });
    Object.assign(item, cambios);
    return route.fulfill({ json: borrador });
  });
  await expect(page.getByRole('button', { name: /^Agregar(?: \(\d+\))?$/ })).toBeVisible();
  await mostrarPanel(page, 'grupos');
  await page.getByRole('button', { name: 'Editar', exact: true }).click();
  const sumar = page.getByRole('button', { name: 'Sumar uno' });
  const guardar = page.getByRole('button', { name: 'Guardar Cambios' });
  await sumar.click();
  await expect(sumar).toBeDisabled();
  await page.getByRole('button', { name: 'Sumar agrandado' }).click();
  await page.getByRole('button', { name: 'Sumar agrandado' }).click();
  const nota = page.getByPlaceholder('Instrucción especial para cocina...');
  await nota.fill('Con hielo');
  await guardar.click();
  await expect(page.getByRole('alert').filter({ hasText: 'Cupo de cortesías agotado' })).toBeVisible();
  await expect(guardar).toBeDisabled();
  await expect(nota).toHaveValue('Con hielo');
  await page.getByRole('button', { name: 'Restar uno' }).click();
  await expect(sumar).toBeDisabled();
  await guardar.click();
  await expect(nota).toHaveCount(0);
  expect(intentos).toBe(2);
});

test('en venta externa agrega y elimina un adicional y cancela el registro provisional', async ({ page }) => {
  const pedido = crearBorrador();
  const grupo = crearGrupo(pedido, true);
  const operaciones: string[] = [];
  await abrirPedidos(page, grupo, async (route, ruta) => {
    operaciones.push(ruta);
    switch (ruta) {
      case 'POST /orders/pedido-1/items':
        expect(route.request().postDataJSON()).toEqual({ menuItemId: 2, quantity: 1, isComplimentary: false });
        pedido.items.push(crearItem(pedido, adicional));
        return route.fulfill({ json: pedido });
      case 'DELETE /orders/pedido-1/items/item-2':
        pedido.items = [];
        return route.fulfill({ json: pedido });
      case 'DELETE /stays/mesa-1/registration': return route.fulfill({ json: { ok: true } });
      default: throw new Error(ruta);
    }
  });
  await expect(page.getByRole('searchbox', { name: 'Buscar en el menú' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cortesía', exact: true })).toHaveCount(0);
  await page.getByTitle('Agregar al pedido').click();
  await mostrarPanel(page, 'grupos');
  await expect(page.getByRole('heading', { name: 'Por confirmar', exact: true })).toBeVisible();
  await expect(page.getByText(/cortesía pendiente|falta cortesía|cortesías pedidas/i)).toHaveCount(0);
  await page.getByRole('button', { name: 'Eliminar', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Eliminar', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Cancelar registro' }).click();
  await expect(page).toHaveURL(/\/dashboard\/orders$/);
  await expect(page.getByRole('heading', { name: 'Por confirmar', exact: true })).toHaveCount(0);
  expect(operaciones).toEqual(['POST /orders/pedido-1/items', 'DELETE /orders/pedido-1/items/item-2', 'DELETE /stays/mesa-1/registration']);
});

test('venta externa muestra la hora de Bolivia al confirmar el primer pedido', async ({ page }) => {
  const pedido = crearBorrador();
  const grupo = crearGrupo(pedido, true);
  grupo.clientName = '13:27';
  pedido.items.push(crearItem(pedido, adicional));

  await abrirPedidos(page, grupo, async (route, ruta) => {
    expect(ruta).toBe('POST /stays/mesa-1/start');
    enviarPedido(grupo, pedido);
    grupo.startTime = pedido.sentAt = '2026-11-18T17:42:00.000Z';
    return route.fulfill({ json: { sentOrder: { itemCount: 1, batchNumber: 1 } } });
  });

  await expect(page.getByText(/^Venta externa · Por confirmar/i)).toBeVisible();
  await mostrarPanel(page, 'grupos');
  await page.getByRole('button', { name: 'Enviar pedido (1)' }).click();
  await expect(page.getByRole('heading', { name: '13:42', exact: true })).toBeVisible();
  await expect(page.getByText(/cortesía pendiente|falta cortesía|cortesías pedidas/i)).toHaveCount(0);
  await expect(page.getByText('13:27', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Cobrar pedido' })).toHaveAttribute('href', '/dashboard/cash?cobrar=mesa-1');
});

test('edita un borrador durante un refresco y entrega únicamente las unidades preparadas', async ({ page }) => {
  const pedido = crearBorrador();
  const grupo = crearGrupo(pedido);
  grupo.status = 'ACTIVA';
  const item = crearItem(pedido, adicional);
  item.upsizeQuantity = 1; // Un agrandado histórico sigue visible en preparación y entrega.
  pedido.items.push(item);
  const entregas: unknown[] = [];
  let ediciones = 0;
  await page.clock.install();
  await abrirPedidos(page, grupo, async (route, ruta) => {
    switch (ruta) {
      case 'PATCH /orders/pedido-1/items/item-2': {
        ediciones++;
        const cuerpo = route.request().postDataJSON();
        expect(cuerpo).toEqual({ quantity: 3, upsizeQuantity: 1, notes: 'Sin azúcar' });
        Object.assign(item, cuerpo);
        return route.fulfill({ json: pedido });
      }
      case 'POST /orders/pedido-1/send-to-kitchen':
        enviarPedido(grupo, pedido);
        return route.fulfill({ json: pedido });
      case 'PATCH /orders/pedido-1/items/item-2/fulfillment': {
        const cantidades = route.request().postDataJSON();
        entregas.push(cantidades);
        Object.assign(item, cantidades);
        if (item.deliveredRegularQuantity + item.deliveredUpsizeQuantity === item.quantity) {
          item.status = pedido.status = 'ENTREGADO';
        }
        return route.fulfill({ json: pedido });
      }
      default: throw new Error(ruta);
    }
  });
  await expect(page.getByRole('button', { name: /^Agregar(?: \(\d+\))?$/ })).toBeVisible();
  await mostrarPanel(page, 'grupos');
  const editar = page.getByRole('button', { name: 'Editar', exact: true });
  const nota = page.getByPlaceholder('Instrucción especial para cocina...');
  await editar.click();
  await nota.fill('Descartar esta nota');
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await editar.click();
  await expect(nota).toHaveValue('');
  expect(ediciones).toBe(0);

  // Retener el resultado antiguo de un refresco hasta después de guardar.
  let liberar!: () => void;
  const retenida = new Promise<void>(resolve => { liberar = resolve; });
  const consulta = page.waitForRequest('**/api/orders/active-groups');
  await page.route('**/api/orders/active-groups', async route => {
    const anterior = structuredClone(grupo);
    await retenida;
    await route.fulfill({ json: [anterior] });
  }, { times: 1 });
  await page.clock.fastForward(10_000);
  await consulta;
  await page.getByRole('button', { name: 'Sumar uno' }).click();
  await page.getByRole('button', { name: 'Sumar uno' }).click();
  await expect(page.getByRole('button', { name: 'Sumar agrandado' })).toHaveCount(0);
  await nota.fill('Sin azúcar');
  await page.getByRole('button', { name: 'Guardar Cambios' }).click();
  await expect(nota).toHaveCount(0);
  const refrescado = page.waitForEvent('requestfinished', req => req.url().endsWith('/orders/active-groups'));
  liberar();
  await refrescado;
  await editar.click();
  await expect(nota).toHaveValue('Sin azúcar');
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await page.getByRole('button', { name: /^Enviar pedido/ }).click();
  await expect(page.getByText('¡Pedido #1 enviado!')).toBeVisible();
  const entregar = page.getByTitle('Entregar únicamente los ítems preparados a la mesa');
  await expect(entregar).toHaveCount(0);
  item.preparedRegularQuantity = item.preparedUpsizeQuantity = 1;
  await page.getByRole('button', { name: 'Actualizar grupos' }).click();
  await entregar.click();
  await expect(entregar).toHaveCount(0);
  item.preparedRegularQuantity = 2;
  item.status = pedido.status = 'LISTO';
  await page.clock.fastForward(10_000);
  await expect(page.getByText('¡NUEVO PEDIDO PREPARADO!')).toBeVisible();
  await entregar.click();
  await expect(page.getByText(/1 pedido entregado/i)).toBeVisible();
  expect(ediciones).toBe(1);
  expect(entregas).toEqual([
    { preparedRegularQuantity: 1, preparedUpsizeQuantity: 1, deliveredRegularQuantity: 1, deliveredUpsizeQuantity: 1 },
    { preparedRegularQuantity: 2, preparedUpsizeQuantity: 1, deliveredRegularQuantity: 2, deliveredUpsizeQuantity: 1 },
  ]);
});
