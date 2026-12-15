import { expect, test, type Locator, type Page } from '@playwright/test';
import type { ProductoCatalogo } from '../components/configuracion/editor-producto';
import type { CategoriaMenu, SeccionMenu } from '../lib/catalogo';

test.use({ hasTouch: true });

function product(id: number, name = `Producto ${id}`): ProductoCatalogo {
  return {
    id, name, category: 'BEBIDA_FRIA', menuCategory: { name: 'Bebidas Frías' }, price: 10,
    isComplimentary: true, isAdditional: true, isYapa: false,
    isAvailable: true, isArchived: false, canDelete: true, usedCount: 0, destination: 'COCINA',
    complimentaryOrder: id, additionalOrder: id, yapaOrder: id,
  };
}

async function openCatalog(page: Page, products: ProductoCatalogo[]) {
  const edits: unknown[] = [];
  const ordenesGuardados: { section: SeccionMenu; ids: number[]; previousIds: number[] }[] = [];
  const categorias: CategoriaMenu[] = [
    { id: 'BEBIDA_FRIA', name: 'Bebidas Frías', isArchived: false, canDelete: false },
    { id: 'BEBIDA_CALIENTE', name: 'Bebidas Calientes', isArchived: false, canDelete: false },
  ];
  const labelProduct = (item: ProductoCatalogo) => ({
    ...item, menuCategory: { name: categorias.find(({ id }) => id === item.category)!.name },
  });
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    const method = route.request().method();
    if (path.startsWith('/api/settings/categories')) {
      if (method === 'GET') return route.fulfill({ json: categorias });
      if (method === 'POST') {
        const { name } = route.request().postDataJSON();
        const categoria = { id: 'temporada', name, isArchived: false, canDelete: true };
        categorias.push(categoria);
        return route.fulfill({ status: 201, json: categoria });
      }
      const [, , , , id, action] = path.split('/');
      const categoria = categorias.find((item) => item.id === id)!;
      if (method === 'DELETE') {
        categorias.splice(categorias.indexOf(categoria), 1);
        return route.fulfill({ json: { id } });
      }
      if (action === 'archive') {
        const { destinationId, expectedProductCount } = route.request().postDataJSON();
        const moved = products.filter((item) => item.category === id);
        expect(expectedProductCount).toBe(moved.length);
        const destination = categorias.find((item) => item.id === destinationId) ?? null;
        if (destination) {
          for (const item of moved) item.category = destination.id;
          destination.canDelete = false;
        }
        categoria.isArchived = true;
        return route.fulfill({ json: { category: categoria, destination, movedProductIds: moved.map((item) => item.id) } });
      }
      if (action === 'restore') categoria.isArchived = false;
      else categoria.name = route.request().postDataJSON().name;
      return route.fulfill({ json: categoria });
    }
    switch (path) {
      case '/api/auth/profile':
        return route.fulfill({ json: { id: 'admin', username: 'Admin', roles: ['ADMINISTRADOR'] } });
      case '/api/auth/session-activity':
        return route.fulfill({ json: { ok: true } });
      case '/api/settings/catalog':
        return route.fulfill({ json: products.map(labelProduct) });
      case '/api/settings/pricing':
      case '/api/orders/active-groups':
        return route.fulfill({ json: [] });
      case '/api/orders/menu':
        return route.fulfill({ json: products.filter((item) => item.isAvailable && !item.isArchived).map(labelProduct) });
      case '/api/settings/catalog/order': {
        const payload = route.request().postDataJSON();
        ordenesGuardados.push(payload);
        const field = { CORTESIA: 'complimentaryOrder', ADICIONAL: 'additionalOrder', YAPA: 'yapaOrder' } as const;
        payload.ids.forEach((id: number, index: number) => {
          products.find((item) => item.id === id)![field[payload.section as SeccionMenu]] = index + 1;
        });
        return route.fulfill({ json: { ids: payload.ids } });
      }
      default: {
        const item = products.find((item) => path === `/api/settings/catalog/${item.id}`);
        if (!item) return route.fulfill({ status: 404, json: { message: path } });
        const payload = route.request().postDataJSON();
        edits.push(payload);
        Object.assign(item, payload);
        return route.fulfill({ json: labelProduct(item) });
      }
    }
  });
  await page.goto('/dashboard/settings', { waitUntil: 'domcontentloaded' });
  return { edits, orders: ordenesGuardados };
}

test('Tarifarios confirma si la versión se guardó activa o inactiva', async ({ page }) => {
  await openCatalog(page, []);
  await page.route('**/api/settings/pricing', route => {
    if (route.request().method() === 'GET') return route.fulfill({ json: [] });
    const { name, isActive } = route.request().postDataJSON();
    return route.fulfill({ status: 201, json: { name, isActive } });
  });
  await page.getByRole('button', { name: 'Tarifarios y cortesías' }).click();
  for (const activar of [false, true]) {
    await page.getByRole('button', { name: 'Crear Tarifario' }).click();
    await page.getByPlaceholder(/Ej: Tarifario/).fill('Fin de semana');
    await page.getByLabel(/Activar inmediatamente/).setChecked(activar);
    await page.getByRole('button', { name: 'Crear y Guardar Versión' }).click();
    const estado = activar ? 'guardado y activado' : 'guardado como inactivo';
    await expect(page.getByText(`Tarifario "Fin de semana" ${estado}`, { exact: true })).toBeVisible();
  }
});

test('el administrador crea un respaldo y vuelve a ver el archivo al abrir la pestaña', async ({ page }) => {
  await openCatalog(page, []);
  const archivo = { filename: 'jararankhu-prueba.dump', bytes: 4096, createdAt: '2026-11-27T21:00:00Z' };
  let ejecutando = false;
  let ultimo: typeof archivo | null = null;
  let solicitudes = 0;
  await page.route('**/api/settings/backups', async (route) => {
    if (route.request().method() === 'POST') {
      solicitudes += 1;
      ejecutando = true;
      return route.fulfill({ status: 202, json: { running: true } });
    }
    return route.fulfill({ json: { directory: 'C:/Jararankhu/Respaldos', running: ejecutando, latest: ultimo, lastError: null } });
  });

  const respaldos = page.getByRole('button', { name: 'Respaldos', exact: true });
  await respaldos.click();
  await expect(page.getByText('Aún no hay respaldos guardados.')).toBeVisible();
  const crear = page.getByRole('button', { name: 'Crear respaldo ahora' });
  await crear.click();
  await expect(page.getByText('Creando respaldo…')).toBeVisible();
  await expect(crear).toBeDisabled();
  ultimo = archivo;
  ejecutando = false;
  await expect(page.getByText(archivo.filename)).toBeVisible();
  await expect(page.getByText('C:/Jararankhu/Respaldos')).toBeVisible();
  await expect(crear).toBeEnabled();

  await page.getByRole('button', { name: 'Catálogo', exact: true }).click();
  await respaldos.click();
  await expect(page.getByText(archivo.filename)).toBeVisible();
  expect(solicitudes).toBe(1);
});

test('gestiona categorías y combina filtros en el catálogo responsive', async ({ page }, testInfo) => {
  const mobile = testInfo.project.name === 'movil';
  const { orders } = await openCatalog(page, [
    { ...product(1, 'Limonada'), destination: 'ENTREGA_DIRECTA', price: 8, additionalOrder: 2 },
    { ...product(2, 'Batido'), price: 15, additionalOrder: 1 },
    { ...product(3, 'Té'), category: 'BEBIDA_CALIENTE', isArchived: true, isAvailable: false },
  ]);
  const categorias = page.getByRole('button', { name: 'Categorías', exact: true });
  const products = page.getByRole('button', { name: 'Productos', exact: true });
  const name = page.getByRole('textbox', { name: 'Nombre de la categoría' });
  const save = page.getByRole('button', { name: 'Guardar', exact: true });

  await categorias.click();
  await page.getByRole('button', { name: 'Nueva categoría' }).click();
  await name.fill('Borrador');
  await products.click();
  await categorias.click();
  await expect(page.getByText('Borrador')).toHaveCount(0);
  await page.getByRole('button', { name: 'Nueva categoría' }).click();
  await name.fill('Temporada');
  await save.click();
  await expect(page.getByText('Temporada', { exact: true })).toBeVisible();
  await expect(page.getByText('Sin productos', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Editar Bebidas Frías' }).click();
  await name.fill('Refrescos');
  await save.click();
  await expect(page.getByText('Refrescos', { exact: true })).toBeVisible();
  await expect(page.getByText('2 productos disponibles', { exact: true })).toBeVisible();

  await products.click();
  const catalog = page.getByRole('region', { name: 'Productos', exact: true });
  const itemRole = mobile ? 'article' : 'row';
  await catalog.getByRole('button', { name: 'Nuevo producto' }).click();
  const editor = catalog.getByRole('form', { name: 'Nuevo producto' });
  await editor.getByRole('combobox', { name: 'Categoría' }).selectOption({ label: 'Temporada' });
  await editor.getByRole('button', { name: 'Cancelar', exact: true }).click();
  const filterToggle = catalog.getByRole('button', { name: 'Filtros', exact: true });
  if (mobile) {
    await page.setViewportSize({ width: 320, height: 844 });
    await expect(filterToggle).toHaveAttribute('aria-expanded', 'false');
    await filterToggle.click();
  }
  const status = catalog.getByRole('group', { name: 'Filtrar por estado' });
  const clearFilters = catalog.getByRole('button', { name: 'Limpiar filtros' });
  await expect(clearFilters).toBeDisabled();
  await expect(catalog.getByRole('status')).toHaveText('3 productos');
  const filterGrid = status.locator('../..');
  await expect(filterGrid).toHaveCSS('grid-template-columns', mobile ? /^\d+(?:\.\d+)?px$/ : /px .+px$/);
  if (!mobile) {
    await page.setViewportSize({ width: 900, height: 900 });
    await expect(filterGrid).toHaveCSS('grid-template-columns', /^\S+px \S+px$/);
    await page.setViewportSize({ width: 1366, height: 900 });
  }
  expect(await filterGrid.evaluate((grid) => grid.scrollWidth)).toBeLessThanOrEqual(
    await filterGrid.evaluate((grid) => grid.clientWidth),
  );
  for (const name of ['Filtrar por tipo', 'Filtrar por destino', 'Filtrar por estado']) {
    const grupo = catalog.getByRole('group', { name });
    const rowEndGaps = await grupo.evaluate((element) => {
      const style = getComputedStyle(element);
      const rightEdge = element.getBoundingClientRect().right - parseFloat(style.paddingRight) - parseFloat(style.borderRightWidth);
      const rowEnds = new Map<number, number>();
      for (const button of element.querySelectorAll('button')) {
        const { top, right } = button.getBoundingClientRect();
        rowEnds.set(top, Math.max(rowEnds.get(top) ?? 0, right));
      }
      return [...rowEnds.values()].map((right) => Math.abs(rightEdge - right));
    });
    expect(rowEndGaps.length).toBeGreaterThan(0);
    expect(Math.max(...rowEndGaps)).toBeLessThan(1);
  }
  await expect(status.getByRole('button')).toHaveText(['Todos', 'Activos', 'Inactivos', 'Archivados']);
  await expect(status.getByRole('button', { name: 'Todos' })).toHaveAttribute('aria-pressed', 'true');
  await expect(catalog.getByRole(itemRole, { name: 'Té' })).toBeVisible();
  const inactive = status.getByRole('button', { name: 'Inactivos', exact: true });
  await inactive.click();
  await expect(inactive).toHaveCSS('color', 'oklch(0.81 0.117 11.638)');
  await status.getByRole('button', { name: 'Todos' }).click();
  await catalog.getByRole('combobox', { name: 'Filtrar por categoría' }).selectOption({ label: 'Refrescos' });
  const type = catalog.getByRole('group', { name: 'Filtrar por tipo' });
  await type.getByRole('button', { name: 'Adicional' }).click();
  await catalog.getByRole('group', { name: 'Filtrar por destino' }).getByRole('button', { name: 'Entrega directa' }).click();
  await status.getByRole('button', { name: 'Activos', exact: true }).click();
  await catalog.getByRole('spinbutton', { name: 'Precio mínimo (Bs)' }).fill('8');
  await catalog.getByRole('spinbutton', { name: 'Precio máximo (Bs)' }).fill('8');
  await expect(catalog.getByRole('status')).toHaveText('1 producto');
  await expect(catalog.getByRole(itemRole, { name: 'Limonada' })).toBeVisible();
  await expect(catalog.getByRole(itemRole, { name: 'Batido' })).toHaveCount(0);
  await expect(clearFilters).toBeEnabled();
  await clearFilters.click();
  await expect(clearFilters).toBeDisabled();
  await expect(catalog.getByRole('status')).toHaveText('3 productos');
  const sort = catalog.getByRole('combobox', { name: 'Ordenar por' });
  const sorted = catalog.getByRole(itemRole, { name: /^(Limonada|Batido)$/ });
  const firstProduct = () => sorted.first().getByText(/^(Limonada|Batido)$/);
  await expect(firstProduct()).toHaveText('Batido');
  await sort.selectOption('nombre-desc');
  await expect(firstProduct()).toHaveText('Limonada');
  await sort.selectOption('precio-desc');
  await expect(firstProduct()).toHaveText('Batido');
  await sort.selectOption('precio-asc');
  await expect(firstProduct()).toHaveText('Limonada');
  await sort.selectOption('menu');
  await expect(type.getByRole('button')).toHaveText(['Cortesía', 'Adicional', 'Yapa']);
  await expect(type.getByRole('button', { name: 'Cortesía' })).toHaveAttribute('aria-pressed', 'true');
  await expect(catalog.getByRole('combobox', { name: 'Sección para el orden' })).toHaveCount(0);
  await expect(firstProduct()).toHaveText('Limonada');
  await type.getByRole('button', { name: 'Adicional' }).click();
  await expect(firstProduct()).toHaveText('Batido');
  await sort.selectOption('nombre-asc');
  await expect(type.getByRole('button', { name: 'Todos' })).toBeVisible();
  await sort.selectOption('menu');
  await expect(type.getByRole('button', { name: 'Adicional' })).toHaveAttribute('aria-pressed', 'true');
  await status.getByRole('button', { name: 'Archivados', exact: true }).click();
  await expect(catalog.getByRole(itemRole, { name: 'Té' })).toBeVisible();

  await page.getByRole('button', { name: 'Orden del menú' }).click();
  if (mobile) await page.getByRole('button', { name: 'Vista previa', exact: true }).click();
  const preview = page.getByRole('region', { name: 'Vista previa del mesero' });
  await expect(preview.getByRole('region', { name: 'Refrescos' }).getByText(/^(Limonada|Batido)$/))
    .toHaveText(['Limonada', 'Batido']);
  expect(orders).toHaveLength(0);

  await navigateDashboard(page, 'Consumos y Pedidos');
  if (mobile) await page.getByRole('button', { name: 'Menú de Bebidas', exact: true }).click();
  const menu = page.getByRole('region', { name: 'Menú de pedidos' });
  await expect(menu.getByRole('region', { name: 'Refrescos' }).getByText(/^(Limonada|Batido)$/))
    .toHaveText(['Limonada', 'Batido']);
});

test('traslada y archiva sin perder productos, restaura y permite eliminar una categoría nueva', async ({ page }, testInfo) => {
  const mobile = testInfo.project.name === 'movil';
  const { orders, edits } = await openCatalog(page, [
    { ...product(1, 'Limonada'), destination: 'ENTREGA_DIRECTA', price: 8, usedCount: 2 },
    { ...product(2, 'Producto archivado'), isArchived: true, isAvailable: false },
    { ...product(3, 'Café'), category: 'BEBIDA_CALIENTE' },
  ]);
  await page.getByRole('button', { name: 'Categorías', exact: true }).click();
  const panel = page.getByRole('region', { name: 'Categorías del menú' });
  const search = panel.getByRole('searchbox', { name: 'Buscar categorías' });
  await search.fill('Frías');
  await expect(panel.getByText('Bebidas Calientes', { exact: true })).toHaveCount(0);
  await expect(panel.getByText('2 productos', { exact: true })).toBeVisible();
  await expect(panel.getByText('1 disponible', { exact: true })).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Eliminar Bebidas Frías' })).toHaveCount(0);

  await panel.getByRole('button', { name: 'Archivar Bebidas Frías' }).click();
  const confirmMove = panel.getByRole('button', { name: 'Mover productos y archivar', exact: true });
  await expect(confirmMove).toBeDisabled();
  await panel.getByRole('combobox', { name: 'Categoría de destino' }).selectOption('BEBIDA_CALIENTE');
  await confirmMove.click();
  await expect(panel.getByRole('status')).toContainText('Productos movidos a «Bebidas Calientes»');
  await expect(panel.getByRole('button', { name: 'Archivar Bebidas Frías' })).toHaveCount(0);
  await panel.getByRole('button', { name: 'Archivadas', exact: true }).click();
  await expect(panel.getByText('Sin productos', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Productos', exact: true }).click();
  const catalog = page.getByRole('region', { name: 'Productos', exact: true });
  if (mobile) await catalog.getByRole('button', { name: 'Filtros', exact: true }).click();
  await expect(catalog.getByRole('option', { name: 'Bebidas Frías' })).toHaveCount(0);
  const productRole = mobile ? 'article' : 'row';
  await expect(catalog.getByRole(productRole, { name: 'Limonada' })).toContainText('Bebidas Calientes');
  await expect(catalog.getByRole(productRole, { name: 'Limonada' })).toContainText('Bs 8.00');

  await page.getByRole('button', { name: 'Categorías', exact: true }).click();
  await panel.getByRole('button', { name: 'Archivadas', exact: true }).click();
  await panel.getByRole('button', { name: 'Restaurar Bebidas Frías' }).click();
  await panel.getByRole('button', { name: 'Restaurar categoría', exact: true }).click();
  await expect(panel.getByRole('status')).toContainText('se restauró');
  await panel.getByRole('button', { name: 'Nueva categoría' }).click();
  await panel.getByRole('textbox', { name: 'Nombre de la categoría' }).fill('Temporal');
  await panel.getByRole('button', { name: 'Guardar', exact: true }).click();
  await panel.getByRole('button', { name: 'Eliminar Temporal' }).click();
  await panel.getByRole('button', { name: 'Eliminar definitivamente', exact: true }).click();
  await expect(panel.getByRole('status')).toContainText('«Temporal» se eliminó');

  await navigateDashboard(page, 'Consumos y Pedidos');
  if (mobile) await page.getByRole('button', { name: 'Menú de Bebidas', exact: true }).click();
  const menu = page.getByRole('region', { name: 'Menú de pedidos' });
  await expect(menu.getByRole('region', { name: 'Bebidas Calientes' }).getByText(/^(Limonada|Café)$/))
    .toHaveText(['Limonada', 'Café']);
  await expect(menu.getByText('Producto archivado', { exact: true })).toHaveCount(0);
  expect(orders).toHaveLength(0);
  expect(edits).toHaveLength(0);
});

async function navigateDashboard(page: Page, name: string) {
  const menu = page.getByRole('button', { name: 'Abrir menú' });
  if (await menu.isVisible()) await menu.click();
  await page.getByRole('link', { name, exact: true }).click();
}

test('previsualiza, guarda y quita la imagen de un producto', async ({ page }, testInfo) => {
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/1ioAAAAASUVORK5CYII=';
  const bytes = Buffer.from(png, 'base64');
  const item = { ...product(1, 'Café'), imageUrl: '/foto-anterior.png' };
  const imageUrl = '/api/public/menu/images/b1da4192-454c-4a59-bb10-71e3702af309';
  const saves: unknown[] = [];
  await openCatalog(page, [item]);
  await page.route(`**${imageUrl}`, (route) => route.fulfill({ contentType: 'image/png', body: bytes }));
  await page.route('**/foto-anterior.png', (route) => route.fulfill({ contentType: 'image/png', body: bytes }));
  await page.route('**/api/settings/catalog/1', async (route) => {
    const request = route.request();
    const contentType = request.headers()['content-type'];
    if (contentType.startsWith('multipart/form-data')) {
      const form = await new Response(new Uint8Array(request.postDataBuffer()!), {
        headers: { 'content-type': contentType },
      }).formData();
      const file = form.get('image') as File;
      saves.push({ changes: JSON.parse(String(form.get('product'))), name: file.name, size: file.size });
      return route.fulfill({ json: { ...item, imageUrl } });
    }
    saves.push(request.postDataJSON());
    return route.fulfill({ json: { ...item, imageUrl: null } });
  });

  const mobile = testInfo.project.name === 'movil';
  const row = page.getByRole(mobile ? 'article' : 'row', { name: 'Café', exact: true });
  const editor = page.getByRole('form', { name: 'Editar Café' });
  async function edit() {
    await row.getByRole('button', { name: 'Editar producto' }).click();
    await editor.getByText('Detalles del producto').click();
  }

  await edit();
  const input = editor.getByLabel('Imagen del producto', { exact: true });
  const preview = editor.getByRole('img', { name: 'Vista previa de la imagen del producto' });
  await expect(preview).toHaveAttribute('src', '/foto-anterior.png');
  await input.setInputFiles({ name: 'foto.png', mimeType: 'image/png', buffer: bytes });
  await expect(preview).toHaveAttribute('src', /^blob:/);
  await editor.getByRole('button', { name: 'Cancelar' }).click();
  await expect(row.locator('img')).toHaveAttribute('src', '/foto-anterior.png');
  expect(saves).toHaveLength(0);

  await edit();
  if (mobile) {
    await input.setInputFiles({ name: 'cafe.png', mimeType: 'image/png', buffer: bytes });
  } else {
    const dataTransfer = await page.evaluateHandle((base64) => {
      const files = new DataTransfer();
      const data = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
      files.items.add(new File([data], 'cafe.png', { type: 'image/png' }));
      return files;
    }, png);
    await editor.getByText(/Arrastra una imagen/).dispatchEvent('drop', { dataTransfer });
    await dataTransfer.dispose();
  }
  await expect(preview).toHaveAttribute('src', /^blob:/);
  await editor.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(editor).toHaveCount(0);
  await expect(row.locator('img')).toHaveAttribute('src', imageUrl);
  expect(saves).toEqual([{ changes: {}, name: 'cafe.png', size: bytes.length }]);

  await edit();
  await editor.getByRole('button', { name: 'Quitar imagen' }).click();
  await editor.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(row.locator('img')).toHaveCount(0);
  expect(saves[1]).toEqual({ imageUrl: '' });
});

test('cambia la disponibilidad al instante, cierra al guardar y descarta borradores al navegar', async ({ page }, testInfo) => {
  if (testInfo.project.name === 'movil') {
    await page.setViewportSize({ width: 320, height: 800 });
    const title = 'Producto de temporada con un nombre largo';
    const initial = Array.from({ length: 17 }, (_, index) => product(index + 1));
    initial.unshift({ ...product(19, 'Producto con los tres tipos'), isYapa: true });
    initial.push({ ...product(18, title), usedCount: 1, description: 'Descripción completa del producto' });
    initial.push(...Array.from({ length: 6 }, (_, index) => product(index + 20, `Zumo ${index + 1}`)));
    const { edits } = await openCatalog(page, initial);
    const card = page.getByRole('article', { name: title, exact: true });
    const editor = page.getByRole('form', { name: `Editar ${title}`, exact: true });
    const price = card.getByRole('spinbutton', { name: 'Precio adicional (Bs)' });
    const save = editor.getByRole('button', { name: 'Guardar', exact: true });
    const power = card.getByRole('button', { name: 'Disponible en el menú' });
    await expect(card).toBeVisible();
    await expect(page.getByRole('table', { name: 'Catálogo de productos' })).toHaveCount(0);
    await expect(card.getByText('Bs 10.00')).toHaveCSS('font-size', '11px');
    const allTypes = page.getByRole('article', { name: 'Producto con los tres tipos' }).getByRole('group', { name: 'Tipo' });
    const positions = await allTypes.locator('[title]').evaluateAll((icons) => icons.map((icon) => icon.getBoundingClientRect().top));
    expect(positions).toHaveLength(3);
    expect(Math.max(...positions) - Math.min(...positions)).toBeLessThan(1);
    expect(await card.evaluate((element) => element.getBoundingClientRect().right)).toBeLessThanOrEqual(320);
    await expect(card.getByText('Descripción completa del producto')).toHaveCount(0);
    await expect(card.getByRole('button', { name: 'Eliminar producto' })).toBeVisible();
    await expect(card.getByRole('button', { name: 'Más opciones' })).toHaveCount(0);
    const typeSize = await allTypes.locator('[title]').first().evaluate((element) => element.getBoundingClientRect().width);
    for (const control of [power, card.getByRole('button', { name: 'Editar producto' }),
      card.getByRole('button', { name: 'Eliminar producto' }), card.getByTitle('Cocina')]) {
      await expect(control).toHaveCSS('width', `${typeSize}px`);
      await expect(control).toHaveCSS('height', `${typeSize}px`);
    }
    await power.scrollIntoViewIfNeeded();
    const top = async () => (await card.boundingBox())!.y;
    const beforeToggle = await top();
    await power.click();
    await expect(power).toHaveAttribute('aria-pressed', 'false');
    await expect(editor).toHaveCount(0);
    expect(Math.abs((await top()) - beforeToggle)).toBeLessThan(3);
    await card.getByRole('button', { name: 'Editar producto' }).click();
    await expect(editor).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await price.fill('15.555');
    await save.click();
    expect(edits).toEqual([{ isAvailable: false }]);
    expect(await price.evaluate((element: HTMLInputElement) => element.validity.stepMismatch)).toBe(true);
    await price.fill('15.50');
    await card.getByRole('button', { name: 'Yapa' }).click();
    await card.getByRole('button', { name: 'Entrega directa' }).click();
    await save.scrollIntoViewIfNeeded();
    const before = await top();
    await save.click();
    await expect(editor).toHaveCount(0);
    expect(Math.abs((await top()) - before)).toBeLessThan(3);
    await expect(card.getByText('Bs 15.50')).toBeVisible();
    await expect(card.getByTitle('Entrega directa')).toBeVisible();
    await expect(power).toHaveAttribute('aria-pressed', 'false');
    expect(edits).toEqual([{ isAvailable: false }, { price: 15.5, isYapa: true, destination: 'ENTREGA_DIRECTA' }]);
    await card.getByRole('button', { name: 'Editar producto' }).click();
    await price.fill('20');
    await editor.getByText('Detalles del producto').click();
    await expect(editor.getByText('1 pedido histórico')).toBeVisible();
    await expect(editor.getByLabel('Descripción')).toHaveValue('Descripción completa del producto');
    await expect(editor.getByLabel('Nombre')).toHaveValue(title);
    await editor.getByRole('button', { name: 'Cancelar', exact: true }).click();
    await expect(editor).toHaveCount(0);
    await card.getByRole('button', { name: 'Editar producto' }).click();
    await expect(price).toHaveValue('15.5');
    await price.fill('25');
    await page.goto('/dashboard/orders', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('button', { name: 'Abrir menú' })).toBeVisible();
    await navigateDashboard(page, 'Configuración');
    await card.getByRole('button', { name: 'Editar producto' }).click();
    await expect(price).toHaveValue('15.5');
    expect(edits).toHaveLength(2);
    return;
  }
  await page.setViewportSize({ width: 960, height: 900 });
  const initial = Array.from({ length: 30 }, (_, index) => product(index + 1));
  const { edits } = await openCatalog(page, initial);
  const table = page.getByRole('table', { name: 'Catálogo de productos' });
  const last = table.getByRole('row', { name: 'Producto 18', exact: true });
  const editor = table.getByRole('form', { name: 'Editar Producto 18', exact: true });
  const edit = last.getByRole('button', { name: 'Editar producto', exact: true });
  const price = last.getByRole('spinbutton', { name: 'Precio adicional (Bs)' });
  const save = editor.getByRole('button', { name: 'Guardar', exact: true });
  const types = last.getByRole('group', { name: 'Tipo' });
  const destination = last.getByRole('group', { name: 'Destino' });
  const yapa = types.getByRole('button', { name: 'Yapa' });
  const kitchen = destination.getByRole('button', { name: 'Cocina' });
  const direct = destination.getByRole('button', { name: 'Entrega directa' });
  const power = last.getByRole('button', { name: 'Disponible en el menú' });
  const complimentaryBadge = types.getByTitle('Cortesía', { exact: true });
  await expect(table.getByRole('columnheader', { name: 'Tipo', exact: true })).toBeVisible();
  await expect(table.getByRole('columnheader', { name: 'Orden', exact: true })).toHaveCount(0);
  await expect(table.getByRole('columnheader', { name: 'Estado', exact: true })).toHaveCount(0);
  if (testInfo.project.name === 'escritorio') {
    await expect(table.getByRole('columnheader')).toHaveText([
      'Producto', 'Tipo', 'Destino', 'Categoría', 'Precio', 'Acciones',
    ]);
    await expect(table.getByRole('columnheader', { name: 'Destino' })).toHaveCSS('text-align', 'center');
  }
  await expect(complimentaryBadge).toBeVisible();
  await expect(complimentaryBadge.locator('svg')).toBeVisible();
  const badgeStyle = await complimentaryBadge.evaluate((element) => {
    const { width, height, backgroundColor, borderTopColor } = getComputedStyle(element);
    return { width, height, backgroundColor, borderTopColor };
  });
  expect(badgeStyle.width).toBe(badgeStyle.height);
  await expect(last.getByText('Bs 10.00')).toHaveCSS('font-size', '11px');
  for (const control of [edit, power, last.getByRole('button', { name: 'Eliminar producto' })]) {
    await expect(control).toHaveCSS('width', badgeStyle.width);
    await expect(control).toHaveCSS('height', badgeStyle.height);
  }
  await expect(destination.getByTitle('Cocina', { exact: true })).toHaveCSS('height', badgeStyle.height);
  await expect(last.getByTitle('Adicional', { exact: true })).toBeVisible();
  await expect(last.getByTitle('Adicional', { exact: true })).not.toHaveCSS('border-top-color', badgeStyle.borderTopColor);
  await expect(power).toHaveAttribute('aria-pressed', 'true');
  await page.route('**/api/settings/catalog/18', async (route) => {
    await route.fulfill({ status: 409, json: { message: 'No se pudo cambiar la disponibilidad del producto' } });
  }, { times: 1 });
  await power.click();
  await expect(table.getByRole('alert')).toContainText('No se pudo cambiar la disponibilidad');
  await expect(power).toHaveAttribute('aria-pressed', 'true');
  await expect(editor).toHaveCount(0);
  expect(edits).toHaveLength(0);
  await power.click();
  await expect(power).toHaveAttribute('aria-pressed', 'false');
  await expect(editor).toHaveCount(0);
  await edit.click();
  await expect(last).toHaveCSS('outline-width', '2px');
  await expect(price).toBeVisible();
  await expect(editor.getByRole('spinbutton', { name: 'Precio adicional (Bs)' })).toHaveCount(0);
  await price.fill('15.555');
  await save.click();
  expect(edits).toEqual([{ isAvailable: false }]);
  expect(await price.evaluate((element: HTMLInputElement) => element.validity.stepMismatch)).toBe(true);
  await price.fill('15.50');
  await expect(power).toHaveAttribute('aria-pressed', 'false');
  await expect(editor.getByRole('switch', { name: 'Activo' })).toHaveCount(0);
  await expect(types.getByRole('button', { name: 'Cortesía', exact: true })).toBeVisible();
  await expect(complimentaryBadge).toHaveCSS('height', badgeStyle.height);
  await expect(complimentaryBadge).toHaveCSS('background-color', badgeStyle.backgroundColor);
  await expect(complimentaryBadge).toHaveCSS('border-top-color', badgeStyle.borderTopColor);
  await expect(kitchen).toHaveCSS('height', badgeStyle.height);
  await expect(direct).toHaveCSS('height', badgeStyle.height);
  await expect(kitchen).toHaveCSS('color', 'rgb(255, 255, 255)');
  await expect(direct).toHaveCSS('color', 'rgb(0, 0, 0)');
  if (testInfo.project.name === 'escritorio') {
    const positions = await types.getByRole('button').evaluateAll((buttons) => buttons.map((button) => button.getBoundingClientRect().y));
    expect(positions).toHaveLength(3);
    expect(Math.max(...positions) - Math.min(...positions)).toBeLessThan(1);
  }
  await expect(types.getByRole('button', { name: 'Cortesía' })).toHaveAttribute('aria-pressed', 'true');
  await expect(types.getByRole('button', { name: 'Adicional' })).toHaveAttribute('aria-pressed', 'true');
  await expect(yapa).toHaveAttribute('aria-pressed', 'false');
  const unselectedYapa = await yapa.evaluate((button) => getComputedStyle(button).backgroundColor);
  await yapa.click();
  await expect(yapa).toHaveAttribute('aria-pressed', 'true');
  await expect(yapa).not.toHaveCSS('background-color', unselectedYapa);
  await expect(kitchen).toHaveAttribute('aria-pressed', 'true');
  await direct.click();
  await expect(direct).toHaveAttribute('aria-pressed', 'true');
  await expect(kitchen).toHaveAttribute('aria-pressed', 'false');
  await save.scrollIntoViewIfNeeded();
  const top = async () => (await last.boundingBox())!.y;
  const before = await top();
  await save.click();
  await expect(editor).toHaveCount(0);
  expect(Math.abs((await top()) - before)).toBeLessThan(3);
  await expect(last.getByTitle('Yapa', { exact: true })).toBeVisible();
  expect(edits).toEqual([{ isAvailable: false }, { price: 15.5, isYapa: true, destination: 'ENTREGA_DIRECTA' }]);

  await edit.click();
  await price.fill('20');
  await navigateDashboard(page, 'Consumos y Pedidos');
  await expect(page).toHaveURL(/\/dashboard\/orders$/);
  await navigateDashboard(page, 'Configuración');
  await expect(editor).toHaveCount(0);
  await edit.click();
  await expect(price).toHaveValue('15.5');
  await expect(power).toHaveAttribute('aria-pressed', 'false');
  await expect(yapa).toHaveAttribute('aria-pressed', 'true');
  await expect(direct).toHaveAttribute('aria-pressed', 'true');
  expect(edits).toHaveLength(2);

  await price.fill('22');
  await yapa.click();
  await kitchen.click();
  await expect(power).toBeDisabled();
  await page.getByRole('button', { name: 'Orden del menú' }).click();
  await page.getByRole('button', { name: 'Productos', exact: true }).click();
  await edit.click();
  await expect(price).toHaveValue('15.5');
  await expect(yapa).toHaveAttribute('aria-pressed', 'true');
  await expect(direct).toHaveAttribute('aria-pressed', 'true');
  await expect(power).toHaveAttribute('aria-pressed', 'false');
});

async function dragMenuItem(page: Page, source: Locator, target: Locator, mobile: boolean, verifyHover?: () => Promise<void>) {
  await source.scrollIntoViewIfNeeded();
  const from = (await source.boundingBox())!;
  const to = (await target.boundingBox())!;
  const start = { x: from.x + from.width / 2, y: from.y + from.height / 2 };
  const end = { x: to.x + to.width / 3, y: to.y + to.height / 4 };
  if (mobile) {
    const session = await page.context().newCDPSession(page);
    try {
      await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
      await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [end] });
      await verifyHover?.();
    } finally {
      await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await session.detach();
    }
  } else {
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    try {
      await page.mouse.move(end.x, end.y, { steps: 6 });
      await verifyHover?.();
    } finally {
      await page.mouse.up();
    }
  }
}

test('arrastra productos y categorías, revisa la vista previa y guarda por sección', async ({ page }, testInfo) => {
  const mobile = testInfo.project.name === 'movil';
  const { orders } = await openCatalog(page, [
    product(1, 'Agua'), { ...product(2, 'Café'), category: 'BEBIDA_CALIENTE' },
    product(3, 'Limonada'), { ...product(4, 'Té de menta'), isAvailable: false },
  ]);
  await page.getByRole('button', { name: 'Orden del menú' }).click();
  const order = page.getByRole('region', { name: 'Orden de Cortesía' });
  const preview = page.getByRole('region', { name: 'Vista previa del mesero' });
  const previewNames = preview.getByText(/^(Agua|Limonada|Té de menta|Café)$/);
  const cold = order.getByRole('region', { name: 'Orden de Bebidas Frías' });
  const hot = order.getByRole('region', { name: 'Orden de Bebidas Calientes' });
  const handle = order.getByRole('button', { name: 'Arrastrar Limonada' });
  const first = cold.getByRole('listitem').first();
  const floating = page.locator('[data-menu-drag-preview]');
  await dragMenuItem(page, handle, hot.getByRole('listitem'), mobile, async () => {
    await expect(floating).toContainText('Limonada');
    await expect(order.locator('[data-drop-position]')).toHaveCount(0);
  });
  await expect(first).toContainText('Agua');
  if (!mobile) {
    await dragMenuItem(page, handle, first, mobile, async () => {
      await expect(first.locator('[data-drop-position="before"]')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(floating).toHaveCount(0);
    });
    await expect(first).toContainText('Agua');
  }
  await dragMenuItem(page, handle, first, mobile, async () => {
    await expect(floating).toContainText('Limonada');
    await expect(floating).toContainText('Bebidas Frías');
    await expect(first.locator('[data-drop-position="before"]')).toBeVisible();
  });
  await expect(first).toContainText('Limonada');
  await expect(cold.getByText('Inactivo')).toBeVisible();
  if (mobile) await order.getByRole('button', { name: 'Vista previa', exact: true }).click();
  await expect(previewNames).toHaveText(['Limonada', 'Agua', 'Café']);
  const coldCategory = preview.getByRole('region', { name: 'Bebidas Frías' });
  await expect(coldCategory.getByText(/^(Limonada|Agua|Café)$/)).toHaveText(['Limonada', 'Agua']);
  await expect(preview.getByRole('region', { name: 'Bebidas Calientes' }).getByText('Café', { exact: true })).toBeVisible();
  await expect(preview.getByText('Té de menta')).toHaveCount(0);
  await expect(preview.getByRole('button', { name: 'Agregar', exact: true }).first()).toBeDisabled();
  const coldGrid = coldCategory.locator('.grid');
  await expect(coldGrid).toHaveCSS('grid-template-columns', /^\S+ \S+$/);
  await preview.getByRole('button', { name: 'Computadora' }).click();
  await expect(coldGrid).toHaveCSS('grid-template-columns', /^\S+ \S+ \S+$/);
  if (mobile) await order.getByRole('button', { name: 'Ordenar', exact: true }).click();
  await expect(first).toContainText('Limonada');
  await dragMenuItem(page, hot.getByRole('button', { name: 'Arrastrar categoría Bebidas Calientes' }), cold, mobile, async () => {
    await expect(floating).toContainText('Bebidas Calientes');
    await expect(cold.locator('[data-drop-position="before"]')).toBeVisible();
  });
  await expect(order.getByRole('heading', { level: 4, name: /^Bebidas (Frías|Calientes)$/ }).first()).toHaveText('Bebidas Calientes');
  expect(orders).toHaveLength(0);

  await page.getByRole('button', { name: 'Productos', exact: true }).click();
  await page.getByRole('button', { name: 'Orden del menú' }).click();
  await expect(first).toContainText('Agua');
  expect(orders).toHaveLength(0);
  await order.getByRole('button', { name: 'Subir Limonada' }).click();
  await order.getByRole('button', { name: 'Subir categoría Bebidas Calientes' }).click();
  await order.getByRole('button', { name: 'Guardar orden' }).click();
  await expect(order.getByRole('status')).toHaveText('Orden guardado');
  expect(orders).toEqual([{ section: 'CORTESIA', ids: [2, 3, 1, 4], previousIds: [1, 2, 3, 4] }]);
  await page.getByRole('button', { name: 'Adicionales', exact: true }).click();
  const additional = page.getByRole('region', { name: 'Orden de Adicional' });
  await expect(additional.getByRole('listitem').first()).toContainText('Agua');
  if (mobile) await additional.getByRole('button', { name: 'Vista previa', exact: true }).click();
  await expect(previewNames).toHaveText(['Agua', 'Limonada', 'Café']);
  await expect(preview.getByText('Bs. 10.00').first()).toBeVisible();

  await page.getByRole('button', { name: 'Productos', exact: true }).click();
  const mint = page.getByRole(mobile ? 'article' : 'row', { name: 'Té de menta', exact: true });
  const power = mint.getByRole('button', { name: 'Disponible en el menú' });
  await power.click();
  await expect(power).toHaveAttribute('aria-pressed', 'true');
  const edit = page.getByRole('form', { name: 'Editar Té de menta' });
  await expect(edit).toHaveCount(0);
  await page.getByRole('button', { name: 'Orden del menú' }).click();
  await page.getByRole('button', { name: 'Cortesía', exact: true }).click();
  await expect(previewNames).toHaveText(['Café', 'Limonada', 'Agua', 'Té de menta']);
  expect(orders).toHaveLength(1);

  await navigateDashboard(page, 'Consumos y Pedidos');
  const mobileMenu = page.getByRole('button', { name: /^Menú de Bebidas$/ });
  await expect(page).toHaveURL(/\/dashboard\/orders$/);
  if (mobile) await mobileMenu.click();
  const menu = page.getByRole('region', { name: 'Menú de pedidos' });
  await expect(menu.getByText('Limonada', { exact: true })).toBeVisible();
  await expect(menu.getByText(/^(Agua|Limonada|Té de menta|Café)$/)).toHaveText(['Café', 'Limonada', 'Agua', 'Té de menta']);
  await expect(menu.getByRole('heading', { level: 4 })).toHaveText(['Bebidas Calientes', 'Bebidas Frías']);
  await menu.getByRole('combobox', { name: 'Categoría del menú' }).selectOption('BEBIDA_CALIENTE');
  await expect(menu.getByRole('heading', { level: 4 })).toHaveText(['Bebidas Calientes']);
  await expect(menu.getByText('Limonada', { exact: true })).toHaveCount(0);
});
