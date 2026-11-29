import { expect, test, type Page } from '@playwright/test';
import type { DatosTurnoActual } from '../components/caja/tipos-turno';
import type { PagoTurno } from '../components/caja/tipos-cobro';

test.use({ timezoneId: 'Asia/Tokyo' });

const fecha = '2026-11-18T13:00:00.000Z';
const detalle = {
  id: 'detalle-1', paymentId: 'pago-1', type: 'PRODUCTO' as const,
  description: 'Café de prueba', quantity: 1, unitPrice: 10, subtotal: 10,
};
const venta = {
  id: 'venta-1', clientName: '13:27', peopleCount: 1, requestedHours: 0, isExternalSale: true,
  startTime: '2026-11-18T17:42:00.000Z',
  additionalOrders: [{ id: 'item-1', menuItemId: 1, name: detalle.description, quantity: 1, unitPrice: 10 }],
};
const grupo = {
  id: 'grupo-1', clientName: 'Mesa de prueba', peopleCount: 1, status: 'ACTIVA', startTime: fecha,
  members: [{
    id: 'persona-1', name: 'Ana', startTime: fecha, status: 'ACTIVO', paymentStatus: 'PENDIENTE',
    yapaPending: [{ ordinal: 1, availableAt: fecha }, { ordinal: 2, availableAt: '2099-01-01T00:00:00Z' }],
  }],
};
const adicionalConAgrandado = {
  id: 'bebida', menuItemId: 5, name: 'Café especial', quantity: 1, unitPrice: 8,
  isComplimentary: false, upsizeQuantity: 1, upsizeUnitPrice: 4,
};
const turno: DatosTurnoActual = {
  id: 'turno-1', shiftType: 'MANANA', status: 'ABIERTO', openedAt: fecha, initialCash: 20,
  expectedCash: 20, qrBalance: 0, canEditInitialCash: false, actualCash: null, difference: null,
  totalSales: 0, totalCashSales: 0, totalQrSales: 0, totalCashIn: 0, totalCashOut: 0,
  totalQrIn: 0, totalQrOut: 0, payments: [], movements: [],
};

async function prepararCaja(page: Page, rol: 'CAJERO' | 'ADMINISTRADOR', cobroIndividual = false) {
  const caja = structuredClone(turno);
  const balances = () => {
    const cash = (row: { method?: string; amount: number; amountCash?: number | null }) =>
      row.method === 'MIXTO' ? Number(row.amountCash) : row.method === 'QR' ? 0 : row.amount;
    const qr = (row: { method?: string; amount: number; amountQr?: number | null }) =>
      row.method === 'MIXTO' ? Number(row.amountQr) : row.method === 'QR' ? row.amount : 0;
    const incoming = caja.movements.filter(movement => movement.type === 'INGRESO');
    const outgoing = caja.movements.filter(movement => movement.type === 'EGRESO');
    caja.totalCashSales = caja.payments.reduce((sum, row) => sum + cash(row), 0);
    caja.totalQrSales = caja.payments.reduce((sum, row) => sum + qr(row), 0);
    caja.totalSales = caja.totalCashSales + caja.totalQrSales;
    caja.totalCashIn = incoming.reduce((sum, row) => sum + cash(row), 0);
    caja.totalQrIn = incoming.reduce((sum, row) => sum + qr(row), 0);
    caja.totalCashOut = outgoing.reduce((sum, row) => sum + cash(row), 0);
    caja.totalQrOut = outgoing.reduce((sum, row) => sum + qr(row), 0);
    caja.expectedCash = caja.initialCash + caja.totalCashSales + caja.totalCashIn - caja.totalCashOut;
    caja.qrBalance = caja.totalQrSales + caja.totalQrIn - caja.totalQrOut;
  };
  const antiguo: PagoTurno = {
    id: 'antiguo', paymentNumber: 7, createdAt: fecha, method: 'QR', amount: 18,
    notes: 'Comprobante anterior sin desglose',
    stay: grupo, startTime: '2026-11-18T13:12:00.000Z', endTime: '2026-11-18T14:00:00.000Z',
  };
  let abierto = rol === 'ADMINISTRADOR';
  let fondo = 20;
  let usaTv = cobroIndividual;
  let numeroDeCortes = 0;
  const obtenerPendientes = () => {
    if (!usaTv) return caja.payments.length ? [grupo] : [grupo, venta];
    const grupoConTv = {
      ...grupo,
      peopleCount: cobroIndividual ? 2 : 1,
      members: [
        ...grupo.members.map(member => ({ ...member, timeCost: 6 })),
        ...(cobroIndividual ? [{ ...grupo.members[0], id: 'persona-2', name: 'Luis', timeCost: 6 }] : []),
      ],
      pendingTvFee: 15,
      additionalOrders: cobroIndividual ? [
        { ...adicionalConAgrandado, quantity: 1, upsizeQuantity: 0 },
        { ...adicionalConAgrandado, id: 'bebida-segunda-comanda', quantity: 1, upsizeQuantity: 0 },
        ...['cortesia', 'cortesia-segunda-comanda'].map(id => ({
          ...adicionalConAgrandado, id, name: 'Limonada', quantity: 0, totalQuantity: 1,
          isComplimentary: true, upsizeQuantity: 1, unitPrice: 0,
        })),
      ] : [adicionalConAgrandado],
    };
    return caja.payments.length ? [venta] : [grupoConTv, venta];
  };
  const escrituras: Array<{ ruta: string; cuerpo: Record<string, unknown> }> = [];
  const filtros: string[] = [];
  await page.route('**/api/**', async route => {
    const request = route.request();
    const url = new URL(request.url());
    const ruta = url.pathname.slice(4);
    const responder = (datos: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(datos) });
    if (ruta === '/auth/session-activity' && request.method() === 'POST') return responder({ ok: true });
    if (request.method() === 'GET') {
      switch (ruta) {
        case '/auth/profile': return responder({ id: 'usuario-1', username: 'prueba', firstName: 'Ana', roles: [rol] });
        case '/cash/current': return responder(abierto ? caja : null);
        case '/cash/opening-suggestion': return responder({ cashCarryover: fondo, closedAt: fecha });
        case '/settings/pricing/active': return responder(null);
        case '/stays/active': return responder([grupo]);
        case '/orders/active-groups':
        case '/orders/menu': return responder([]);
        case '/payments/pending': return responder(obtenerPendientes());
        case '/cash/history': return responder({ shifts: [] });
        case '/cash/movements/history': return responder({ movements: caja.movements });
        case '/payments/history':
          filtros.push(url.search);
          return responder({ payments: rol === 'ADMINISTRADOR' ? [antiguo] : caja.payments });
      }
    } else {
      const cuerpo = request.postDataJSON();
      escrituras.push({ ruta: request.method() + ' ' + ruta, cuerpo });
      switch (request.method() + ' ' + ruta) {
        case 'POST /cash/open':
          abierto = true;
          return responder(caja);
        case 'POST /stays':
          return responder({ id: grupo.id });
        case 'POST /stays/grupo-1/tv':
          usaTv = true;
          return responder({ pendingTvFee: 15, tvFeePaid: false });
        case 'POST /payments/checkouts': {
          const estadia = obtenerPendientes().find(({ id }) => id === cuerpo.stayId)!;
          const primerCorte = ++numeroDeCortes === 1;
          const seleccionado = new Set(cuerpo.stayMemberIds);
          return responder({ stay: estadia, checkoutToken: `corte-${numeroDeCortes}`,
            members: 'members' in estadia ? estadia.members.filter(({ id }) => seleccionado.has(id)).map(({ id, name }) => ({
              id, name, totalMinutes: primerCorte ? 64 : 68, timeCost: primerCorte ? 6 : 7,
            })) : [],
          });
        }
        case 'POST /payments':
          caja.payments.push({
            id: 'pago-1', paymentNumber: 8, amount: cuerpo.amount, method: cuerpo.method,
            details: usaTv && cuerpo.stayId === grupo.id
              ? [
                { ...detalle, description: 'Café especial', unitPrice: 8, subtotal: 8 },
                { ...detalle, id: 'agrandado', description: 'Café especial — Agrandado', unitPrice: 4, subtotal: 4 },
                { ...detalle, id: 'tv', type: 'OTRO', description: 'Uso de TV', unitPrice: 15, subtotal: 15 },
              ]
              : [detalle],
            createdAt: cuerpo.stayId === venta.id ? '2026-11-18T18:00:00.000Z' : fecha,
            ...(cuerpo.stayId === venta.id ? { stay: venta, startTime: venta.startTime } : {}),
          });
          balances();
          return responder(caja.payments[0]);
        case 'PATCH /payments/pago-1/method':
          Object.assign(caja.payments[0], cuerpo);
          balances();
          return responder(caja.payments[0]);
        case 'POST /cash/turno-1/movements':
          caja.movements.push({ ...cuerpo, id: 'mov-' + (caja.movements.length + 1), createdAt: new Date().toISOString() });
          balances();
          return responder(caja.movements.at(-1));
        case 'PATCH /cash/turno-1/movements/mov-1':
        case 'PATCH /cash/turno-1/movements/mov-2': {
          const movimiento = caja.movements.find((item) => ruta.endsWith('/' + item.id));
          if (!movimiento) throw new Error('Movimiento inexistente en la prueba: ' + ruta);
          Object.assign(movimiento, cuerpo);
          balances();
          return responder(movimiento);
        }
        case 'POST /cash/turno-1/close':
          abierto = false;
          fondo = cuerpo.cashCarryover;
          return responder({ id: caja.id, status: 'CERRADO' });
      }
    }
    throw new Error('Petición inesperada en la prueba: ' + request.method() + ' ' + ruta);
  });
  await page.goto('/dashboard/cash');
  return { escrituras, filtros };
}

test('el acceso desde Pedidos abre un solo cobro y la venta cobrada espera la entrega', async ({ page }) => {
  const { escrituras } = await prepararCaja(page, 'ADMINISTRADOR');
  await page.goto('/dashboard/cash?cobrar=' + venta.id);
  const confirmar = page.getByRole('button', { name: /Cobrar Bs\. 10\.00/ });
  await expect(confirmar).toBeVisible();
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard\/cash$/);
  await expect(confirmar).toHaveCount(0);
  expect(escrituras.filter(({ ruta }) => ruta === 'POST /payments')).toHaveLength(0);
  await page.getByRole('button', { name: /Cobrar Venta Externa/ }).click();
  let entregada = false;
  await page.route('**/api/payments/pending', route => route.fulfill({ json: entregada ? [grupo] : [
    grupo, { ...venta, paymentStatus: 'PAGADO', additionalOrders: venta.additionalOrders.map(item =>
      ({ ...item, isPaid: true, totalQuantity: 1, quantity: 0 })) },
  ] }));
  await confirmar.click();
  await expect(page.getByText('Cobrada · Pendiente de entrega')).toBeVisible();
  await expect(page.getByRole('button', { name: /Cobrar Venta Externa/ })).toHaveCount(0);
  entregada = true;
  await expect(page.getByRole('heading', { name: '13:42' })).toHaveCount(0, { timeout: 15000 });
  expect(escrituras.filter(({ ruta }) => ruta === 'POST /payments')).toHaveLength(1);
});

test('cajero abre turno, cobra, imprime, corrige el medio, registra un ingreso y cierra', async ({ page }) => {
  const { escrituras } = await prepararCaja(page, 'CAJERO');
  const boton = (nombre: string | RegExp) => page.getByRole('button', { name: nombre });
  await expect(page.getByPlaceholder('100.00')).toHaveValue('20.00');
  await boton('Abrir Turno de Caja').click();
  await expect(boton('Historial de cierres')).toHaveCount(0);
  await expect(page.getByText('1ra Yapa', { exact: true })).toBeVisible();
  await expect(page.getByText('2da Yapa', { exact: true })).toHaveCount(0);
  await boton('Seleccionar todos').click();
  await expect(boton('Cobrar (1 integrante)')).toBeEnabled();
  await expect(page.getByRole('heading', { name: '13:42', exact: true })).toBeVisible();
  await boton(/Cobrar Venta Externa/).click();
  await boton(/Cobrar Bs\. 10\.00/).click();
  await expect(boton(/Cobrar Venta Externa/)).toHaveCount(0);
  await boton(/Cobros Realizados/).click();
  await page.getByTitle('Ver Comprobante / Ticket').filter({ visible: true }).click();
  await expect(page.getByRole('heading', { name: 'Comprobante de Pago' })).toBeVisible();
  await expect(page.getByText(detalle.description, { exact: true })).toBeVisible();
  await expect(page.getByText('13:42 → 14:00', { exact: true })).toBeVisible();
  await page.evaluate(() => { window.print = () => { document.body.dataset.impreso = 'si'; }; });
  await boton('Imprimir Ticket').click();
  await expect(page.locator('body')).toHaveAttribute('data-impreso', 'si');
  await boton(/^Cerrar$/).click();
  await boton('Corregir cobro').click();
  const corregir = page.getByRole('dialog', { name: 'Corregir cobro' });
  await corregir.getByRole('button', { name: 'QR', exact: true }).click();
  await expect(corregir.getByLabel('Efectivo (Bs.)', { exact: true })).toHaveCount(0);
  const montoQR = corregir.getByLabel('Código QR (Bs.)', { exact: true });
  await expect(montoQR).toHaveValue('10.00');
  await expect(montoQR).not.toBeEditable();
  await corregir.getByRole('button', { name: 'Guardar corrección' }).click();
  await expect(corregir).toHaveCount(0);
  await boton(/^Ingresos y Egresos$/).first().click();
  await boton(/Ingreso Extra/).click();
  await page.getByPlaceholder('0.00', { exact: true }).fill('5');
  await page.getByPlaceholder(/Compra de azúcar/).fill('Cambio para caja');
  await boton(/^Registrar$/).click();
  await boton(/^Ingresos y Egresos.*1$/).click();
  await expect(page.getByText('Cambio para caja', { exact: true }).filter({ visible: true })).toBeVisible();
  await boton('Arqueo y Cierre').click();
  for (const corte of [20, 5]) {
    await page.getByRole('row').filter({ has: page.getByRole('cell', { name: 'Bs ' + corte, exact: true }) })
      .getByRole('spinbutton').fill('1');
  }
  await page.locator('form input[type=number]').filter({ visible: true }).last().fill('5');
  await boton('Confirmar y Cerrar Turno').click();
  await expect(page.getByPlaceholder('100.00')).toHaveValue('5.00');
  expect(escrituras).toMatchObject([
    { ruta: 'POST /cash/open', cuerpo: { initialCash: 20, shiftType: 'MANANA' } },
    { ruta: 'POST /payments/checkouts', cuerpo: { stayId: venta.id, stayMemberIds: [] } },
    { ruta: 'POST /payments', cuerpo: { stayId: venta.id, method: 'EFECTIVO', amount: 10, orderItems: [{ orderItemId: 'item-1', quantity: 1 }] } },
    { ruta: 'PATCH /payments/pago-1/method', cuerpo: { method: 'QR' } },
    { ruta: 'POST /cash/turno-1/movements', cuerpo: { type: 'INGRESO', amount: 5, reason: 'Cambio para caja' } },
    { ruta: 'POST /cash/turno-1/close', cuerpo: { actualCash: 25, cashCarryover: 5, cashCountDetails: { '20': 1, '5': 1 } } },
  ]);
});

test('registra y corrige movimientos y cobros con efectivo y QR', async ({ page }) => {
  const { escrituras } = await prepararCaja(page, 'CAJERO');
  const boton = (name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
  const abrirMovimiento = () => boton('Ingresos y Egresos').first().click();
  const totalMixto = page.getByRole('status').filter({ hasText: 'Total ingresado' });
  const efectivo = page.getByLabel('Efectivo (Bs.)', { exact: true });
  const qr = page.getByLabel('Código QR (Bs.)', { exact: true });
  await boton('Abrir Turno de Caja').click();

  await abrirMovimiento();
  await boton(/Ingreso Extra/).click();
  await expect(page.getByLabel('Monto (Bs.) *', { exact: true })).toHaveCount(0);
  await expect(efectivo).toBeVisible();
  await expect(qr).toHaveCount(0);
  await boton('QR').click();
  await expect(qr).toBeVisible();
  await expect(efectivo).toHaveCount(0);
  await boton('Mixto').click();
  await expect(boton(/Todo efectivo|Todo QR/i)).toHaveCount(0);
  await expect(page.getByText('División de pago', { exact: true })).toHaveCount(0);
  await efectivo.fill('7');
  await expect(qr).toHaveValue('');
  await qr.fill('13');
  await expect(efectivo).toHaveValue('7');
  await expect(totalMixto).toContainText('Bs 20.00');
  await page.getByPlaceholder(/Compra de azúcar/).fill('Ingreso mixto de prueba');
  await boton('Registrar').click();
  await expect(efectivo).toHaveCount(0);

  await abrirMovimiento();
  await boton('Mixto').click();
  await page.getByPlaceholder(/Compra de azúcar/).fill('Gasto mixto de prueba');
  await efectivo.fill('28');
  await qr.fill('2');
  await boton('Registrar').click();
  await expect(page.getByText('La operación supera el saldo disponible en efectivo.')).toBeVisible();
  await efectivo.fill('3');
  await qr.fill('17');
  await boton('Registrar').click();
  await expect(page.getByText('La operación supera el saldo disponible en QR.')).toBeVisible();
  await efectivo.fill('8');
  await qr.fill('12');
  await expect(totalMixto).toContainText('Bs 20.00');
  await boton('Registrar').click();
  await expect(efectivo).toHaveCount(0);

  await boton(/^Ingresos y Egresos.*2$/).click();
  async function editarMovimiento(tipo: string, concepto: string) {
    const fila = page.getByRole('row').filter({ hasText: concepto });
    if (await fila.isVisible()) {
      await fila.getByRole('button', { name: 'Editar' }).click();
    } else {
      await boton('Editar ' + tipo + ' ' + concepto).click();
    }
  }

  await editarMovimiento('egreso', 'Gasto mixto de prueba');
  await expect(efectivo).toHaveValue('8.00');
  await expect(qr).toHaveValue('12.00');
  await qr.fill('10');
  await expect(efectivo).toHaveValue('8.00');
  await expect(totalMixto).toContainText('Bs 18.00');
  await boton('Guardar corrección').click();
  await expect(page.getByText('El total de la corrección debe ser Bs 20.00.', { exact: true })).toBeVisible();
  await efectivo.fill('10');
  await expect(totalMixto).toContainText('Bs 20.00');
  await boton('Guardar corrección').click();
  await expect(efectivo).toHaveCount(0);

  await editarMovimiento('ingreso', 'Ingreso mixto de prueba');
  await expect(efectivo).toHaveValue('7.00');
  await expect(qr).toHaveValue('13.00');
  await efectivo.fill('9');
  await expect(qr).toHaveValue('13.00');
  await expect(totalMixto).toContainText('Bs 22.00');
  await qr.fill('11');
  await expect(totalMixto).toContainText('Bs 20.00');
  await boton('Guardar corrección').click();
  await expect(efectivo).toHaveCount(0);

  await boton(/^Estadías en Curso y Cobros/).click();
  await boton(/Cobrar Venta Externa/).click();
  await boton(/Cobrar Bs\. 10\.00/).click();
  await boton(/Cobros Realizados/).click();
  await boton('Corregir cobro').click();
  const correccion = page.getByRole('dialog', { name: 'Corregir cobro' });
  await correccion.getByRole('button', { name: 'Mixto' }).click();
  await expect(correccion.getByLabel('Monto corregido (Bs.)')).toHaveCount(0);
  await expect(efectivo).toHaveValue('10.00');
  await expect(qr).toHaveValue('');
  await qr.fill('8');
  await expect(efectivo).toHaveValue('10.00');
  await efectivo.fill('4');
  await expect(qr).toHaveValue('8');
  await expect(totalMixto).toContainText('Bs 12.00');
  await correccion.getByRole('button', { name: 'Guardar corrección' }).click();
  await expect(correccion.getByText('El total de la corrección debe ser Bs 10.00.', { exact: true })).toBeVisible();
  await qr.fill('6');
  await expect(totalMixto).toContainText('Bs 10.00');
  await correccion.getByRole('button', { name: 'Guardar corrección' }).click();
  await expect(correccion).toHaveCount(0);

  expect(escrituras).toEqual(expect.arrayContaining([
    expect.objectContaining({ ruta: 'POST /cash/turno-1/movements', cuerpo: expect.objectContaining({ type: 'INGRESO', method: 'MIXTO', amount: 20, amountCash: 7, amountQr: 13 }) }),
    expect.objectContaining({ ruta: 'POST /cash/turno-1/movements', cuerpo: expect.objectContaining({ type: 'EGRESO', method: 'MIXTO', amount: 20, amountCash: 8, amountQr: 12 }) }),
    expect.objectContaining({ ruta: 'PATCH /cash/turno-1/movements/mov-1', cuerpo: { method: 'MIXTO', amount: 20, amountCash: 9, amountQr: 11 } }),
    expect.objectContaining({ ruta: 'PATCH /cash/turno-1/movements/mov-2', cuerpo: { method: 'MIXTO', amount: 20, amountCash: 10, amountQr: 10 } }),
    expect.objectContaining({ ruta: 'PATCH /payments/pago-1/method', cuerpo: { method: 'MIXTO', amount: 10, amountCash: 4, amountQr: 6 } }),
  ]));
});

test('Añadir TV registra el cargo único y Caja lo suma al adicional y al agrandado', async ({ page }) => {
  const { escrituras } = await prepararCaja(page, 'CAJERO');
  await page.getByRole('button', { name: 'Abrir Turno de Caja' }).click();
  await page.getByRole('button', { name: 'Registrar Grupo' }).click();
  const tv = page.getByRole('button', { name: 'Añadir TV', exact: true });
  await expect(page.getByRole('dialog', { name: 'Registrar grupo' }).getByRole('button', { name: 'Añadir TV', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await expect(page).toHaveURL(/dashboard\/orders\?stayId=grupo-1$/);
  await page.goto('/dashboard/cash');
  await expect(tv).toBeVisible();
  const seleccionParaCobrar = page.getByRole('button', { name: 'Seleccionar integrantes', exact: true });
  const cobrarIntegrante = page.getByRole('button', { name: 'Cobrar (1 integrante)', exact: true });
  const alturaDeCobro = await seleccionParaCobrar.evaluate((boton) => getComputedStyle(boton).height);
  expect(await tv.evaluate((boton) => getComputedStyle(boton).height)).toBe(alturaDeCobro);
  await page.getByRole('button', { name: 'Seleccionar integrante 1 para cobrar', exact: true }).click();
  await expect(tv).toHaveCount(0);
  expect(await cobrarIntegrante.evaluate((boton) => getComputedStyle(boton).height)).toBe(alturaDeCobro);
  await page.getByRole('button', { name: 'Deseleccionar integrante 1 para cobrar', exact: true }).click();
  await expect(tv).toBeVisible();
  await tv.click();
  await expect(page.getByText('TV', { exact: true })).toBeVisible();
  await expect(tv).toHaveCount(0);
  expect(await seleccionParaCobrar.evaluate((boton) => getComputedStyle(boton).height)).toBe(alturaDeCobro);
  await page.reload();
  await expect(page.getByText('TV', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Seleccionar todos', exact: true }).click();
  await cobrarIntegrante.click();
  await expect(page.getByText('Cargo único incluido en este cobro')).toBeVisible();
  await page.getByRole('button', { name: /^Cobrar Bs\. 33\.00/ }).click();
  await page.getByRole('button', { name: /Cobros Realizados/ }).click();
  await page.getByTitle('Ver Comprobante / Ticket').filter({ visible: true }).click();
  await expect(page.getByText('Uso de TV', { exact: true })).toBeVisible();
  await expect(page.getByText('Café especial — Agrandado', { exact: true })).toBeVisible();
  expect(escrituras).toEqual(expect.arrayContaining([
    expect.objectContaining({ ruta: 'POST /stays', cuerpo: { peopleCount: 1, requestedHours: 1 } }),
    expect.objectContaining({ ruta: 'POST /stays/grupo-1/tv' }),
    expect.objectContaining({
      ruta: 'POST /payments',
      cuerpo: expect.objectContaining({
        amount: 33,
        orderItems: [{ orderItemId: adicionalConAgrandado.id, quantity: 1, upsizeQuantity: 1 }],
      }),
    }),
  ]));
});

test('cobra la TV al seleccionar a una persona y ajusta cantidades sin casillas', async ({ page }) => {
  const { escrituras } = await prepararCaja(page, 'CAJERO', true);
  await page.getByRole('button', { name: 'Abrir Turno de Caja' }).click();
  await page.getByRole('button', { name: 'Seleccionar integrante 1 para cobrar' }).click();
  await page.getByRole('button', { name: 'Cobrar (1 integrante)' }).click();

  const section = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Adicionales y agrandados' }) });
  await expect(section.getByRole('checkbox')).toHaveCount(0);
  const agrandado = section.getByRole('button', { name: 'Agrandado · Limonada', exact: true }).locator('..');
  const adicional = section.getByRole('button', { name: 'Adicional · Café especial', exact: true }).locator('..');
  await expect(agrandado.getByText('Bs. 0.00', { exact: true })).toBeVisible();
  await expect(adicional.getByText('Bs. 0.00', { exact: true })).toBeVisible();
  const tv = section.getByRole('button', { name: 'Uso de TV' });
  await expect(tv).toHaveAttribute('aria-pressed', 'false');
  await tv.click();
  await expect(tv).toHaveAttribute('aria-pressed', 'true');
  const sumarAgrandado = section.getByRole('button', { name: 'Sumar una unidad · Agrandado · Limonada' });
  const quitarAgrandado = section.getByRole('button', { name: 'Quitar una unidad · Agrandado · Limonada' });
  await sumarAgrandado.click();
  await expect(agrandado.getByText('Bs. 4.00', { exact: true })).toBeVisible();
  await quitarAgrandado.click();
  await expect(agrandado.getByText('Bs. 0.00', { exact: true })).toBeVisible();
  await sumarAgrandado.click();
  await sumarAgrandado.click();
  await expect(section.getByText('Todos seleccionados')).toBeVisible();
  await expect(agrandado.getByText('Bs. 8.00', { exact: true })).toBeVisible();
  await quitarAgrandado.click();
  await section.getByRole('button', { name: 'Sumar una unidad · Adicional · Café especial' }).click();
  await expect(adicional.getByText('Bs. 8.00', { exact: true })).toBeVisible();
  await expect(section.getByText('1 pendiente', { exact: true })).toHaveCount(2);
  await section.getByRole('button', { name: 'Sumar una unidad · Adicional · Café especial' }).click();
  await expect(adicional.getByText('Bs. 16.00', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: /^Cobrar Bs\. 41\.00/ }).click();
  await expect.poll(() => escrituras.find(({ ruta }) => ruta === 'POST /payments')?.cuerpo).toMatchObject({
    includeTvFee: true, amount: 41, stayMemberIds: ['persona-1'],
    orderItems: [
      { orderItemId: adicionalConAgrandado.id, quantity: 1, upsizeQuantity: 0 },
      { orderItemId: 'bebida-segunda-comanda', quantity: 1, upsizeQuantity: 0 },
      { orderItemId: 'cortesia', quantity: 0, upsizeQuantity: 1 },
    ],
  });
});

test('fija la tarifa mientras el cobro está abierto y toma un nuevo corte al volver a abrirlo', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-18T14:04:00Z') });
  const { escrituras } = await prepararCaja(page, 'ADMINISTRADOR');
  const seleccionar = page.getByRole('button', { name: 'Seleccionar todos', exact: true });
  const abrir = page.getByRole('button', { name: 'Cobrar (1 integrante)', exact: true });
  await seleccionar.click();
  await abrir.click();
  const cobrarSeis = page.getByRole('button', { name: /^Cobrar Bs\. 6\.00/ });
  const cobrarSiete = page.getByRole('button', { name: /^Cobrar Bs\. 7\.00/ });
  await expect(cobrarSeis).toBeVisible();
  await page.clock.setSystemTime(new Date('2026-11-18T14:08:00Z'));
  await expect(cobrarSeis).toBeVisible();
  await page.getByRole('button', { name: 'Cerrar', exact: true }).click();
  await abrir.click();
  await expect(cobrarSiete).toBeVisible();
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await abrir.click();
  await expect(cobrarSiete).toBeVisible();
  await page.reload();
  await expect(seleccionar).toBeVisible();
  await expect(cobrarSiete).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Retomar cobro pendiente/ })).toHaveCount(0);
  await expect(page.getByText(/^En cobro/)).toHaveCount(0);
  expect(escrituras.filter(({ ruta }) => ruta === 'POST /payments')).toHaveLength(0);
  await seleccionar.click();
  await abrir.click();
  await cobrarSiete.click();
  await expect.poll(() => escrituras.find(({ ruta }) => ruta === 'POST /payments')?.cuerpo).toMatchObject({
    amount: 7, checkoutToken: 'corte-4',
  });
});

test('cobra juntos a los integrantes que ya se eligieron en Caja', async ({ page }) => {
  const { escrituras } = await prepararCaja(page, 'ADMINISTRADOR', true);
  await page.getByRole('button', { name: 'Seleccionar todos', exact: true }).click();
  await page.getByRole('button', { name: 'Cobrar (2 integrantes)', exact: true }).click();
  const confirmar = page.getByRole('button', { name: /^Cobrar Bs\. 51\.00/ });
  await expect(confirmar).toBeVisible();
  await expect(page.getByText('¿A quién cobras ahora?', { exact: true })).toHaveCount(0);
  await expect(page.getByText(/^Tarifa congelada a las/)).toHaveCount(0);
  await confirmar.click();
  await expect.poll(() => escrituras.find(({ ruta }) => ruta === 'POST /payments')?.cuerpo).toMatchObject({
    stayMemberIds: ['persona-1', 'persona-2'], amount: 51, checkoutToken: 'corte-1',
  });
});

test('cajero distingue ambos turnos en los historiales y cambia de día a medianoche de Bolivia', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-22T03:59:30Z') });
  await prepararCaja(page, 'CAJERO');
  const filtros: URLSearchParams[] = [];
  const cobros = [
    { id: 'am', shiftType: 'MANANA', createdAt: '2026-11-21T18:00:00Z', method: 'QR', amount: 12 },
    { id: 'pm', shiftType: 'TARDE', createdAt: '2026-11-21T15:40:00Z', method: 'QR', amount: 7 },
  ] satisfies PagoTurno[];
  const movimientos: DatosTurnoActual['movements'] = [
    { ...cobros[0], method: 'QR', type: 'INGRESO', reason: 'Fondo de mañana' },
    { ...cobros[1], method: 'QR', type: 'EGRESO', reason: 'Compra de tarde' },
  ];
  let diaNuevo = false;
  await page.route(/\/api\/(payments\/history|cash\/movements\/history)\?/, async (route) => {
    const url = new URL(route.request().url());
    filtros.push(url.searchParams);
    const filtrar = <T extends { shiftType?: string | null }>(registros: T[]) => diaNuevo ? [] : registros.filter(
      ({ shiftType }) => !url.searchParams.has('shiftType') || shiftType === url.searchParams.get('shiftType'),
    );
    const esCobro = url.pathname.includes('/payments/');
    const registros = esCobro ? filtrar(cobros) : filtrar(movimientos);
    await route.fulfill({ json: { [esCobro ? 'payments' : 'movements']: registros, total: registros.length } });
  });

  await page.getByRole('button', { name: 'Cobros Realizados' }).click();
  const filtro = page.getByRole('combobox', { name: 'Turno' });
  await expect(filtro).toHaveValue('TODOS');
  await expect(page.getByText('2 cobros registrados')).toBeVisible();
  await expect(page.locator('td, p').filter({ hasText: /^Mañana$/ }).filter({ visible: true })).toBeVisible();
  await expect(page.locator('td, p').filter({ hasText: /^Tarde$/ }).filter({ visible: true })).toBeVisible();
  await filtro.selectOption('TARDE');
  await expect(page.getByText('1 cobro registrado')).toBeVisible();
  await expect(page.getByText('Total Cobrado: Bs 7.00')).toBeVisible();

  await page.getByRole('button', { name: 'Ingresos y Egresos' }).click();
  await expect(page.getByText('Compra de tarde', { exact: true }).filter({ visible: true })).toBeVisible();
  await filtro.selectOption('MANANA');
  await expect(page.getByText('Fondo de mañana', { exact: true }).filter({ visible: true })).toBeVisible();
  await expect(page.getByText('Compra de tarde', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Nuevo Registro|Editar/ })).toHaveCount(0);

  diaNuevo = true;
  await page.clock.setSystemTime(new Date('2026-11-22T04:00:00Z'));
  await page.clock.runFor(1100);
  await expect(page.getByText('No hay ingresos ni egresos para los filtros seleccionados.')).toBeVisible();
  await page.getByRole('button', { name: 'Cobros Realizados' }).click();
  await expect(page.getByText('No hay cobros para los filtros seleccionados.')).toBeVisible();
  expect(filtros.some((consulta) => consulta.get('shiftType') === 'MANANA')).toBe(true);
  expect(filtros.some((consulta) => consulta.get('shiftType') === 'TARDE')).toBe(true);
  expect(filtros.every((consulta) => !consulta.has('date'))).toBe(true);
});

test('administración consulta cierres y filtra un comprobante histórico sin detalles', async ({ page }) => {
  const { filtros, escrituras } = await prepararCaja(page, 'ADMINISTRADOR');
  await page.getByRole('button', { name: 'Historial de cierres' }).click();
  await expect(page.getByText('Aún no hay turnos cerrados registrados.')).toBeVisible();
  await page.getByRole('button', { name: 'Cerrar histórico' }).click();
  await page.getByRole('button', { name: /Cobros Realizados/ }).click();
  await page.getByRole('combobox').selectOption('MANANA');
  await expect.poll(() => filtros.some(query => query.includes('shiftType=MANANA'))).toBe(true);
  await expect(page.getByRole('button', { name: /Corregir (medio|método de pago)/ })).toHaveCount(0);
  await page.getByTitle('Ver Comprobante / Ticket').filter({ visible: true }).click();
  await expect(page.getByText('Comprobante anterior sin desglose')).toBeVisible();
  await expect(page.getByText('09:00 → 10:00', { exact: true })).toBeVisible();
  await expect(page.getByText('Bs 18.00', { exact: true }).last()).toBeVisible();
  expect(escrituras).toEqual([]);
});
