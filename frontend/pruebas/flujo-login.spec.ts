import { expect, test } from '@playwright/test';

const imagenCaptcha = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aOk0AAAAASUVORK5CYII=';
const descripcionCaptcha = 'Código de verificación para iniciar sesión';

test('distingue el rechazo del código y de las credenciales antes de iniciar sesión', async ({ page }) => {
  const user = { id: 'empleado', username: 'empleado', roles: ['MESERO'], mustChangePassword: true };
  let autenticado = false;
  await page.route('**/api/auth/profile', route => autenticado
    ? route.fulfill({ json: user })
    : route.fulfill({ status: 401, json: {} }));
  await page.route('**/api/auth/session-activity', route => route.fulfill({ json: {} }));
  let reto = 0;
  const reemplazos: (string | null)[] = [];
  await page.route('**/api/auth/login-captcha*', route => {
    reemplazos.push(new URL(route.request().url()).searchParams.get('replace'));
    return route.fulfill({ json: { id: `reto-${++reto}`, image: imagenCaptcha } });
  });
  const envios: unknown[] = [];
  await page.route('**/api/auth/login', route => {
    envios.push(route.request().postDataJSON());
    if (envios.length === 1) {
      return route.fulfill({ status: 400, json: { code: 'LOGIN_CAPTCHA_INVALID', message: 'El código de verificación es incorrecto.' } });
    }
    if (envios.length === 2) {
      return route.fulfill({ status: 401, json: { message: 'Credenciales inválidas' } });
    }
    autenticado = true;
    return route.fulfill({ json: { user } });
  });

  await page.goto('/login');
  await page.getByLabel('Usuario', { exact: true }).fill('empleado');
  await page.getByLabel('Contraseña', { exact: true }).fill('clave-de-prueba');
  const imagen = page.getByRole('img', { name: descripcionCaptcha });
  await expect(imagen).toHaveJSProperty('naturalWidth', 1);
  const ingresar = page.getByRole('button', { name: 'Ingresar al sistema' });
  const codigo = page.getByLabel('Escribe el código de la imagen');
  await expect(ingresar).toBeDisabled();
  await codigo.fill('AB2C');
  await ingresar.click();
  await expect(page.getByRole('alert').filter({ hasText: 'El código de verificación es incorrecto o venció.' })).toBeVisible();
  await expect(imagen).toBeVisible();
  await expect(page.getByLabel('Contraseña', { exact: true })).toHaveValue('clave-de-prueba');
  await expect(codigo).toHaveValue('');
  await codigo.fill('MC2M');
  await page.getByRole('button', { name: 'Cambiar código' }).click();
  await expect(codigo).toHaveValue('');
  await expect(ingresar).toBeDisabled();
  await codigo.fill('w8tp');
  await ingresar.evaluate(boton => {
    const formulario = (boton as HTMLButtonElement).form!;
    formulario.requestSubmit();
    formulario.requestSubmit();
  });
  await expect(page.getByRole('alert').filter({ hasText: 'Código de verificación aceptado. Revisa tu usuario o contraseña' })).toBeVisible();
  expect(envios).toHaveLength(2);
  await expect(codigo).toHaveValue('');
  await expect(page.getByLabel('Usuario', { exact: true })).toHaveValue('empleado');
  await page.getByLabel('Contraseña', { exact: true }).fill('clave-corregida');
  await codigo.fill('j7k2');
  await ingresar.click();
  await expect(page).toHaveURL(/\/change-password$/);
  expect(envios).toEqual([
    { username: 'empleado', password: 'clave-de-prueba', captchaToken: 'reto-1.AB2C' },
    { username: 'empleado', password: 'clave-de-prueba', captchaToken: 'reto-3.W8TP' },
    { username: 'empleado', password: 'clave-corregida', captchaToken: 'reto-4.J7K2' },
  ]);
  expect(reemplazos).toEqual([null, null, 'reto-2', null]);
});

test('muestra los intentos restantes y actualiza el tiempo de bloqueo', async ({ page }) => {
  await page.clock.install();
  await page.route('**/api/auth/profile', route => route.fulfill({ status: 401, json: {} }));
  let reto = 0;
  await page.route('**/api/auth/login-captcha', route => route.fulfill({
    json: { id: `reto-${++reto}`, image: imagenCaptcha },
  }));
  const respuestas = [
    { code: 'LOGIN_ATTEMPTS_REMAINING', message: 'Credenciales inválidas. Te quedan 2 intentos.' },
    { code: 'LOGIN_ATTEMPTS_REMAINING', message: 'Credenciales inválidas. Te queda 1 intento.' },
    { code: 'LOGIN_ACCOUNT_LOCKED', message: 'Cuenta bloqueada temporalmente.', retryAfterMs: 300_000 },
  ];
  let intento = 0;
  await page.route('**/api/auth/login', route => route.fulfill({ status: 401, json: respuestas[intento++] }));

  await page.goto('/login');
  await page.getByLabel('Usuario', { exact: true }).fill('empleado');
  await page.getByLabel('Contraseña', { exact: true }).fill('clave-incorrecta');
  const codigo = page.getByLabel('Escribe el código de la imagen');
  const ingresar = page.getByRole('button', { name: 'Ingresar al sistema' });
  const enviar = async () => {
    await codigo.fill('AB2C');
    await ingresar.click();
  };
  await enviar();
  await expect(page.getByText('Te quedan 2 intentos', { exact: false })).toBeVisible();
  await enviar();
  await expect(page.getByText('Te queda 1 intento', { exact: false })).toBeVisible();
  await enviar();
  const reloj = page.getByRole('timer');
  await expect(reloj).toHaveText('5:00');
  await page.clock.fastForward(1_000);
  await expect(reloj).toHaveText('4:59');
  await page.clock.fastForward(299_000);
  await expect(page.getByText('Ya puedes volver a intentar iniciar sesión.')).toBeVisible();
});

test('permite reintentar si falla la carga del código', async ({ page }) => {
  await page.route('**/api/auth/profile', route => route.fulfill({ status: 401, json: {} }));
  let descargas = 0;
  await page.route('**/api/auth/login-captcha', route => ++descargas === 1
    ? route.fulfill({ status: 503, json: {} })
    : route.fulfill({ json: { id: 'reto-2', image: imagenCaptcha } }));
  await page.goto('/login');
  await page.getByLabel('Usuario', { exact: true }).fill('empleado');
  await page.getByRole('button', { name: 'Reintentar verificación' }).click();
  await expect(page.getByRole('img', { name: descripcionCaptcha })).toHaveJSProperty('naturalWidth', 1);
  await expect(page.getByLabel('Usuario', { exact: true })).toHaveValue('empleado');
});
