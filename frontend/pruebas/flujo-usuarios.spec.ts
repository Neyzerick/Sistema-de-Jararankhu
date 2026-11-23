import { expect, test, type Page } from '@playwright/test';
import type { Usuario } from '../components/usuarios/tipos-usuario';

function empleado(indice: number): Usuario {
  return {
    id: String(indice), firstName: 'Persona', lastName: String(indice), username: 'empleado.' + indice,
    accessStatus: 'ACTIVE', roles: ['MESERO'], createdAt: '2026-11-20T10:00:00Z',
  };
}

async function abrirDirectorio(page: Page, rol = 'ADMINISTRADOR') {
  const admin = { ...empleado(0), username: 'principal', roles: [rol] };
  const usuarios = [admin, ...Array.from({ length: 9 }, (_, i) => empleado(i + 1))];
  const operaciones: string[] = [];
  let consultas = 0;
  await page.route('**/api/**', async route => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (path === '/api/auth/profile') return route.fulfill({ json: admin });
    if (path === '/api/auth/session-activity') return route.fulfill({ json: { ok: true } });
    if (path === '/api/orders/kitchen') return route.fulfill({ json: [] });
    if (path === '/api/users' && req.method() === 'GET') {
      consultas++;
      return route.fulfill({ json: usuarios });
    }
    operaciones.push(req.method() + ' ' + path);
    if (path === '/api/users' && req.method() === 'POST') {
      const datos = req.postDataJSON();
      const cuenta = { ...empleado(10), ...datos, mustChangePassword: true };
      usuarios.unshift(cuenta);
      return route.fulfill({ json: { ...cuenta, temporaryPassword: 'alta-simulada' } });
    }
    const usuario = usuarios.find(u => u.id === path.split('/')[3]);
    if (!usuario) throw new Error('Ruta inesperada: ' + path);
    if (req.method() === 'PATCH' && path.endsWith('/roles')) usuario.roles = req.postDataJSON().roles;
    else if (req.method() === 'PATCH' && path.endsWith('/toggle-active')) {
      usuario.accessStatus = usuario.accessStatus === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    } else if (req.method() === 'POST' && path.endsWith('/reset-password')) {
      usuario.mustChangePassword = true;
      return route.fulfill({ json: { temporaryPassword: 'recuperacion-simulada' } });
    } else if (req.method() === 'DELETE') {
      if (usuario.id === '1') return route.fulfill({ status: 409, json: { message: 'El usuario tiene historial de caja.' } });
      usuarios.splice(usuarios.indexOf(usuario), 1);
      return route.fulfill({ json: { message: 'Usuario eliminado.' } });
    } else throw new Error('Operación inesperada: ' + path);
    return route.fulfill({ json: usuario });
  });
  await page.goto('/dashboard/users');
  return { operaciones, consultas: () => consultas };
}

test('registra al empleado, ajusta sus roles, restablece la clave y elimina su cuenta de prueba', async ({ page }) => {
  const { operaciones } = await abrirDirectorio(page);
  const boton = (name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
  const modal = page.getByRole('dialog');
  await boton('Agregar nuevo usuario').click();
  await modal.getByPlaceholder('ej. Carlos', { exact: true }).fill('María');
  await modal.getByPlaceholder('ej. Pérez').fill('León');
  await boton('Sugerir').click();
  await expect(modal.getByPlaceholder(/ej. carlos.perez/)).toHaveValue('maria.leon');
  await boton('Crear usuario').click();
  await expect(modal.getByRole('alert')).toContainText('al menos un rol');
  await boton('Mesero').click();
  await boton('Crear usuario').click();
  await expect(modal.getByText('alta-simulada')).toBeVisible();
  // Comprobar el resultado de copiar sin tocar el portapapeles del sistema.
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', {
    configurable: true, value: { writeText: async (texto: string) => {
      if (texto !== 'alta-simulada') throw new Error('Valor inesperado');
    } },
  }));
  await boton('Copiar').click();
  await expect(boton('¡Copiado!')).toBeVisible();
  await boton('Entendido, ya la copié').click();
  const buscar = page.getByPlaceholder(/Buscar por nombre/);
  await buscar.fill('maria.leon');
  await boton('Cambiar roles').click();
  await boton('Mesero').click();
  await expect(boton('Guardar cambios')).toBeDisabled();
  await boton('Cajero').click();
  await boton('Guardar cambios').click();
  await expect(page.getByText('Cajero', { exact: true }).filter({ visible: true }).last()).toBeVisible();
  await boton(/^Desactivar/).click();
  await page.getByLabel('Filtrar por estado').selectOption('INACTIVE');
  await boton(/^Activar/).click();
  await expect(page.getByText('No se encontraron usuarios con esos filtros.')).toBeVisible();
  await page.getByLabel('Filtrar por estado').selectOption('ALL');
  await boton(/^Restablecer contraseña/).click();
  await boton('Generar nueva contraseña').click();
  await expect(modal.getByText('recuperacion-simulada')).toBeVisible();
  await boton('Entendido, ya la copié').click();
  await expect(page.getByText('recuperacion-simulada')).toHaveCount(0);
  await boton('Eliminar usuario').click();
  await boton('Cancelar').click();
  await boton('Eliminar usuario').click();
  await boton('Sí, eliminar usuario').click();
  await expect(page.getByText('No se encontraron usuarios con esos filtros.')).toBeVisible();
  expect(operaciones).toEqual(['POST /api/users', 'PATCH /api/users/10/roles',
    'PATCH /api/users/10/toggle-active', 'PATCH /api/users/10/toggle-active',
    'POST /api/users/10/reset-password', 'DELETE /api/users/10']);
});

test('pagina, filtra y protege la cuenta propia y las cuentas con historial', async ({ page }) => {
  const { operaciones } = await abrirDirectorio(page);
  const buscar = page.getByPlaceholder(/Buscar por nombre/);
  await page.getByRole('button', { name: 'Página siguiente' }).click();
  await expect(page.getByText('Mostrando 9 - 10 de 10 usuarios')).toBeVisible();
  await page.getByLabel('Filtrar por rol').selectOption('ADMINISTRADOR');
  await expect(page.getByText('Mostrando 1 - 1 de 1 usuarios')).toBeVisible();
  for (const name of [/^Desactivar/, /^Restablecer contraseña/, /^Eliminar usuario$/]) {
    await expect(page.getByRole('button', { name })).toBeDisabled();
  }
  await page.getByLabel('Filtrar por rol').selectOption('ALL');
  await buscar.fill('empleado.1');
  await page.getByRole('button', { name: 'Eliminar usuario' }).click();
  await page.getByRole('button', { name: 'Sí, eliminar usuario' }).click();
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('historial de caja');
  await page.getByRole('button', { name: 'Cancelar' }).click();
  await expect(page.getByText('@empleado.1', { exact: true }).filter({ visible: true })).toBeVisible();
  expect(operaciones).toEqual(['DELETE /api/users/1']);
});

test('un cocinero que abre Usuarios vuelve a Cocina sin consultar el directorio', async ({ page }) => {
  const api = await abrirDirectorio(page, 'COCINERO');
  await expect(page).toHaveURL(/\/dashboard\/kitchen$/);
  expect(api.consultas()).toBe(0);
  expect(api.operaciones).toEqual([]);
});
