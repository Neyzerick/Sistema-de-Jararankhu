import { crearModuloConCaptchaDePrueba, captchaToken } from './helpers/captcha.js';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { E2E_ADMIN_PASSWORD, prepareAdminForE2E } from './helpers/e2e-admin.js';

describe('Auth & Users Module (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adminToken: string;
  let adminUserId: string;
  let createdUserId: string;
  let testEmail: string;
  let testUsername: string;
  let restoreAdmin: (() => Promise<void>) | undefined;

  beforeAll(async () => {
    const moduleFixture = await crearModuloConCaptchaDePrueba();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
      }),
    );
    await app.init();
    prisma = app.get(PrismaService);

    // Desbloquear admin y usar una contraseña conocida solo durante la prueba.
    restoreAdmin = await prepareAdminForE2E(app);
  });

  afterAll(async () => {
    if (restoreAdmin) await restoreAdmin();
    await app.close();
  });

  describe('POST /auth/login', () => {
    it('debe rechazar credenciales incorrectas con 401', async () => {
      await request(app.getHttpServer())
        .post('/auth/login')
        .send({ captchaToken, username: 'non_existent_user', password: 'wrongpassword' })
        .expect(401);
    });

    it('debe autenticar al admin y retornar access_token con roles y accessStatus', async () => {
      const res = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ captchaToken, username: 'admin', password: E2E_ADMIN_PASSWORD })
        .expect(201);

      expect(res.body).toHaveProperty('access_token');
      expect(res.body.user).toBeDefined();
      expect(res.body.user.username).toBe('admin');
      expect(res.body.user.accessStatus).toBe('ACTIVE');
      expect(res.body.user.roles).toContain('ADMINISTRADOR');

      adminToken = res.body.access_token;
      adminUserId = res.body.user.id;
    });
  });

  it('registra el ingreso y la salida que muestra Gestión de Usuarios', async () => {
    const browser = `AuditoriaE2E/${Date.now()}`;
    const server = request(app.getHttpServer());
    const login = await server.post('/auth/login').set('User-Agent', browser)
      .send({ captchaToken, username: 'admin', password: E2E_ADMIN_PASSWORD }).expect(201);
    const authorization = `Bearer ${login.body.access_token}`;
    await server.post('/auth/logout').set('Authorization', authorization).set('User-Agent', browser).expect(201);

    const { body } = await server.get('/users/access-logs').set('Authorization', authorization).expect(200);
    const entries = body.entries.filter((entry: { browser: string }) => entry.browser === browser);
    expect(entries.map((entry: { action: string }) => entry.action)).toEqual(['LOGOUT', 'LOGIN']);
    for (const entry of entries) {
      expect(entry).toEqual({
        id: expect.any(String), action: expect.any(String), username: 'admin',
        clientIp: '127.0.0.1', browser, createdAt: expect.any(String),
      });
      expect(Number.isNaN(Date.parse(entry.createdAt))).toBe(false);
    }
  });

  describe('GET /auth/profile', () => {
    it('debe rechazar peticion sin token con 401', async () => {
      await request(app.getHttpServer())
        .get('/auth/profile')
        .expect(401);
    });

    it('debe retornar el perfil del usuario autenticado sin contraseñas', async () => {
      const res = await request(app.getHttpServer())
        .get('/auth/profile')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body.username).toBe('admin');
      expect(res.body.email).toBeDefined();
      expect(res.body.accessStatus).toBe('ACTIVE');
      expect(res.body.roles).toContain('ADMINISTRADOR');
      expect(res.body.passwordHash).toBeUndefined();
    });
  });

  describe('POST /auth/refresh', () => {
    it('debe renovar un token válido sin cambiar el usuario autenticado', async () => {
      const refreshRes = await request(app.getHttpServer())
        .post('/auth/refresh')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(201);

      expect(refreshRes.body.access_token).toBeDefined();
      expect(typeof refreshRes.body.access_token).toBe('string');

      const profileRes = await request(app.getHttpServer())
        .get('/auth/profile')
        .set('Authorization', `Bearer ${refreshRes.body.access_token}`)
        .expect(200);

      expect(profileRes.body.username).toBe('admin');
    });

    it('permite renovar una sesión activa aunque comenzó hace más de 12 horas', async () => {
      const jwtService = app.get(JwtService);
      const oldSessionToken = jwtService.sign({
        sub: adminUserId,
        sessionStartedAt: Date.now() - 13 * 60 * 60 * 1000,
      });
      const res = await request(app.getHttpServer())
        .post('/auth/refresh')
        .set('Authorization', `Bearer ${oldSessionToken}`)
        .expect(201);

      const refreshed = jwtService.verify<{ sub: string; iat: number; exp: number }>(res.body.access_token);
      expect(refreshed.sub).toBe(adminUserId);
      expect(refreshed.exp - refreshed.iat).toBe(60 * 60);
    });

    it('rechaza renovar un token que ya venció por inactividad', async () => {
      const jwtService = app.get(JwtService);
      const expiredToken = jwtService.sign({ sub: adminUserId }, { expiresIn: -1 });
      await request(app.getHttpServer())
        .post('/auth/refresh')
        .set('Authorization', `Bearer ${expiredToken}`)
        .expect(401);
    });
  });

  describe('Flujo de Creación y Primer Acceso de Usuarios', () => {
    const timestamp = Date.now();
    testUsername = `mesero_${timestamp}`;
    testEmail = `mesero_${timestamp}@jararankhu.local`;
    let tempPassword = '';

    it('el administrador debe crear un usuario con contraseña temporal', async () => {
      const res = await request(app.getHttpServer())
        .post('/users')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          firstName: 'Mesero',
          lastName: 'Prueba',
          username: testUsername,
          email: testEmail,
          roles: ['MESERO', 'CAJERO'],
        })
        .expect(201);

      expect(res.body.username).toBe(testUsername);
      expect(res.body.email).toBe(testEmail);
      expect(res.body.roles).toContain('MESERO');
      expect(res.body.roles).toContain('CAJERO');
      expect(res.body.accessStatus).toBe('ACTIVE');
      expect(res.body.mustChangePassword).toBe(true);
      expect(typeof res.body.temporaryPassword).toBe('string');
      expect(res.body.temporaryPassword.length).toBeGreaterThanOrEqual(8);
      expect(res.body.passwordHash).toBeUndefined();

      tempPassword = res.body.temporaryPassword;
      createdUserId = res.body.id;
    });

    it('debe rechazar el login de una cuenta desactivada', async () => {
      await prisma.user.update({
        where: { id: createdUserId },
        data: { accessStatus: 'INACTIVE' },
      });

      const res = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ captchaToken, username: testUsername, password: tempPassword })
        .expect(401);

      expect(res.body.message).toContain('desactivada');

      await prisma.user.update({
        where: { id: createdUserId },
        data: { accessStatus: 'ACTIVE' },
      });
    });

    it('el usuario debe poder iniciar sesión con la contraseña temporal', async () => {
      const res = await request(app.getHttpServer())
        .post('/auth/login')
        .send({
          captchaToken,
          username: testUsername,
          password: tempPassword,
        })
        .expect(201);

      expect(res.body).toHaveProperty('access_token');
      expect(res.body.user.accessStatus).toBe('ACTIVE');
      expect(res.body.user.mustChangePassword).toBe(true);
    });

    it('el usuario autenticado debe poder cambiar su propia contraseña', async () => {
      const loginRes = await request(app.getHttpServer())
        .post('/auth/login')
        .send({
          captchaToken,
          username: testUsername,
          password: tempPassword,
        });
      const userToken = loginRes.body.access_token;

      // Rechazar con contraseña actual incorrecta
      await request(app.getHttpServer())
        .post('/auth/change-password')
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          currentPassword: 'clave_incorrecta',
          newPassword: 'otra_clave_segura_456',
        })
        .expect(400);

      // Cambiar exitosamente
      await request(app.getHttpServer())
        .post('/auth/change-password')
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          currentPassword: tempPassword,
          newPassword: 'otra_clave_segura_456',
        })
        .expect(201);

      // Verificar que ahora inicia sesión con la nueva
      await request(app.getHttpServer())
        .post('/auth/login')
        .send({
          captchaToken,
          username: testUsername,
          password: 'otra_clave_segura_456',
        })
        .expect(201);
    });
  });

  describe('Protecciones Administrativas y Gestión', () => {
    it('un administrador no puede desactivar su propia cuenta', async () => {
      const adminProfile = await request(app.getHttpServer())
        .get('/auth/profile')
        .set('Authorization', `Bearer ${adminToken}`);

      const res = await request(app.getHttpServer())
        .patch(`/users/${adminProfile.body.id}/toggle-active`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(400);

      expect(res.body.message).toContain('No puedes desactivar tu propia cuenta');
    });

    it('debe desactivar y activar a otro usuario cambiando su estado de acceso', async () => {
      // Desactivar
      const resDeactivate = await request(app.getHttpServer())
        .patch(`/users/${createdUserId}/toggle-active`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(resDeactivate.body.accessStatus).toBe('INACTIVE');

      // Intentar login debe ser rechazado
      await request(app.getHttpServer())
        .post('/auth/login')
        .send({ captchaToken, username: testUsername, password: 'otra_clave_segura_456' })
        .expect(401);

      // Reactivar
      const resActivate = await request(app.getHttpServer())
        .patch(`/users/${createdUserId}/toggle-active`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(resActivate.body.accessStatus).toBe('ACTIVE');
    });

    it('debe permitir al administrador iniciar el restablecimiento de acceso sin conocer la clave', async () => {
      const res = await request(app.getHttpServer())
        .post(`/users/${createdUserId}/reset-password`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(201);

      expect(res.body.message).toContain('Contraseña restablecida');
      expect(typeof res.body.temporaryPassword).toBe('string');
    });

    it('las rutas públicas de recuperación retiradas deben responder 404', async () => {
      await request(app.getHttpServer())
        .post('/auth/forgot-password')
        .send({ email: testEmail })
        .expect(404);

      await request(app.getHttpServer())
        .post('/auth/reset-password')
        .send({ token: 'token-retirado', password: 'ClaveNueva123!' })
        .expect(404);
    });

    it('debe actualizar los roles desde la edición del usuario', async () => {
      const res = await request(app.getHttpServer())
        .patch(`/users/${createdUserId}/profile`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ roles: ['COCINERO'] })
        .expect(200);

      expect(res.body.roles).toEqual(['COCINERO']);
    });
  });

  describe('Protección contra Fuerza Bruta y Bloqueo de Cuenta', () => {
    const lockUsername = `lock_user_${Date.now()}`;
    const lockEmail = `${lockUsername}@jararankhu.local`;
    let lockPassword = '';
    let lockUserId: string;

    beforeAll(async () => {
      // Crear un usuario dedicado para probar el bloqueo
      const createRes = await request(app.getHttpServer())
        .post('/users')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          firstName: 'Lock',
          lastName: 'Prueba',
          username: lockUsername,
          email: lockEmail,
          roles: ['MESERO'],
        })
        .expect(201);

      lockUserId = createRes.body.id;
      lockPassword = createRes.body.temporaryPassword;
    });

    it('debe incrementar intentos fallidos y bloquear la cuenta al alcanzar el límite (3 intentos)', async () => {
      // Intento 1 con clave incorrecta: avisa que quedan 2 intentos
      const firstRes = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ captchaToken, username: lockUsername, password: 'passwordIncorrecto' })
        .expect(401);

      expect(firstRes.body.message).toContain('Credenciales inválidas');
      expect(firstRes.body.message).toContain('2 intentos');

      // Intento 2 con clave incorrecta: avisa que queda 1 intento
      const secondRes = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ captchaToken, username: lockUsername, password: 'passwordIncorrecto' })
        .expect(401);

      expect(secondRes.body.message).toContain('Credenciales inválidas');
      expect(secondRes.body.message).toContain('1 intento');

      // 3er intento: debe bloquear la cuenta automáticamente
      const thirdRes = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ captchaToken, username: lockUsername, password: 'passwordIncorrecto' })
        .expect(401);

      expect(thirdRes.body.message).toContain('bloqueada temporalmente');

      // 4to intento (incluso con la contraseña correcta): debe ser rechazado por cuenta bloqueada
      const fourthRes = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ captchaToken, username: lockUsername, password: lockPassword })
        .expect(401);

      expect(fourthRes.body.message).toContain('bloqueada temporalmente');

      // Verificar en BD que lockedUntil está presente y contador en 3
      const lockedUser = await prisma.user.findUnique({ where: { id: lockUserId } });
      expect(lockedUser?.failedLoginAttempts).toBe(3);
      expect(lockedUser?.lockedUntil).toBeDefined();
      expect(lockedUser?.lockedUntil!.getTime()).toBeGreaterThan(Date.now());
    });

    it('debe permitir el acceso y reiniciar el contador tras expirar el bloqueo', async () => {
      // Simulamos que el tiempo de bloqueo ya expiró actualizando lockedUntil al pasado
      await prisma.user.update({
        where: { id: lockUserId },
        data: { lockedUntil: new Date(Date.now() - 1000) },
      });

      // Ahora el login con la contraseña correcta debe tener éxito
      const res = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ captchaToken, username: lockUsername, password: lockPassword })
        .expect(201);

      expect(res.body).toHaveProperty('access_token');
      expect(res.body.user.username).toBe(lockUsername);

      // Verificar que el contador y lockedUntil se limpiaron en BD
      const restoredUser = await prisma.user.findUnique({ where: { id: lockUserId } });
      expect(restoredUser?.failedLoginAttempts).toBe(0);
      expect(restoredUser?.lockedUntil).toBeNull();
    });
  });

  describe('Clasificación y Validación de Contraseñas (NIST / OWASP)', () => {
    it('debe clasificar contraseñas como débil, intermedio o fuerte según criterios estrictos', async () => {
      // 1. Débil: Menos de 8 caracteres o solo 1 tipo de carácter
      const resDebil1 = await request(app.getHttpServer())
        .post('/auth/evaluate-password')
        .send({ password: 'abc' })
        .expect(201);
      expect(resDebil1.body.level).toBe('débil');
      expect(resDebil1.body.isValid).toBe(false);

      const resDebil2 = await request(app.getHttpServer())
        .post('/auth/evaluate-password')
        .send({ password: 'solominusculas' })
        .expect(201);
      expect(resDebil2.body.level).toBe('débil');
      expect(resDebil2.body.isValid).toBe(false);

      const resDebil3 = await request(app.getHttpServer())
        .post('/auth/evaluate-password')
        .send({ password: '1234567890' })
        .expect(201);
      expect(resDebil3.body.level).toBe('débil');
      expect(resDebil3.body.isValid).toBe(false);

      // 2. Intermedio: 8 a 11 caracteres combinando al menos 2 tipos
      const resIntermedio = await request(app.getHttpServer())
        .post('/auth/evaluate-password')
        .send({ password: 'Jararankhu1' })
        .expect(201);
      expect(resIntermedio.body.level).toBe('intermedio');
      expect(resIntermedio.body.isValid).toBe(true);

      // 3. Fuerte: 12 o más caracteres con los 4 tipos (mayús, minús, núm, símb) y sin secuencias obvias
      const resFuerte = await request(app.getHttpServer())
        .post('/auth/evaluate-password')
        .send({ password: 'J@rar4nkhu.2026!' })
        .expect(201);
      expect(resFuerte.body.level).toBe('fuerte');
      expect(resFuerte.body.isValid).toBe(true);
      expect(resFuerte.body.score).toBe(3);

      // 4. Si tiene 12+ caracteres pero contiene secuencias obvias o le falta algún tipo, debe ser intermedio
      const resSecuencia = await request(app.getHttpServer())
        .post('/auth/evaluate-password')
        .send({ password: 'MiClaveSegura1234!' })
        .expect(201);
      expect(resSecuencia.body.level).toBe('intermedio');
    });

    it('debe rechazar contraseñas débiles al cambiar la contraseña', async () => {
      // Crear un usuario con contraseña temporal
      const uName = `pwd_weak_${Date.now()}`;
      const createRes = await request(app.getHttpServer())
        .post('/users')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          firstName: 'Clave',
          lastName: 'Debil',
          username: uName,
          email: `${uName}@test.local`,
          roles: ['CAJERO'],
        })
        .expect(201);

      const loginRes = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ captchaToken, username: uName, password: createRes.body.temporaryPassword })
        .expect(201);

      // Intentar cambiar a una contraseña débil (solo números)
      const badRes = await request(app.getHttpServer())
        .post('/auth/change-password')
        .set('Authorization', `Bearer ${loginRes.body.access_token}`)
        .send({ newPassword: '123456789' })
        .expect(400);

      expect(badRes.body.message).toContain('demasiado débil');
    });
  });

  describe('Eliminación de Usuarios y Protección de Integridad Contable', () => {
    it('debe permitir eliminar un usuario sin transacciones vinculadas', async () => {
      const uName = `del_user_${Date.now()}`;
      const createRes = await request(app.getHttpServer())
        .post('/users')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          firstName: 'Eliminar',
          lastName: 'Usuario',
          username: uName,
          email: `${uName}@test.local`,
          roles: ['MESERO'],
        })
        .expect(201);

      const userId = createRes.body.id;

      // El admin elimina al usuario
      const deleteRes = await request(app.getHttpServer())
        .delete(`/users/${userId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(deleteRes.body.message).toContain('eliminado exitosamente');

      // Verificar que ya no existe en BD
      const check = await prisma.user.findUnique({ where: { id: userId } });
      expect(check).toBeNull();
    });

    it('no debe permitir que un usuario administrador se elimine a sí mismo', async () => {
      const deleteSelfRes = await request(app.getHttpServer())
        .delete(`/users/${adminUserId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(400);

      expect(deleteSelfRes.body.message).toContain('No puedes eliminar tu propia cuenta');
    });

    it('debe impedir eliminar físicamente a un usuario con registros históricos (turnos de caja / estadías)', async () => {
      // Creamos un usuario que abrirá un turno de caja
      const cashierName = `cashier_del_${Date.now()}`;
      const cashierEmail = `${cashierName}@test.local`;

      const createRes = await request(app.getHttpServer())
        .post('/users')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          firstName: 'Cajero',
          lastName: 'Historial',
          username: cashierName,
          email: cashierEmail,
          roles: ['CAJERO'],
        })
        .expect(201);

      const cashierId = createRes.body.id;
      const cashierPass = createRes.body.temporaryPassword;

      // Login del cajero
      const loginRes = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ captchaToken, username: cashierName, password: cashierPass })
        .expect(201);

      const cashierToken = loginRes.body.access_token;

      // Asegurar que no hay turnos abiertos previos
      await prisma.cashShift.updateMany({
        where: { status: 'ABIERTO' },
        data: { status: 'CERRADO', closedAt: new Date() },
      });

      // El cajero abre un turno de caja
      const shiftRes = await request(app.getHttpServer())
        .post('/cash/open')
        .set('Authorization', `Bearer ${cashierToken}`)
        .send({ initialCash: 100, shiftType: 'MANANA' })
        .expect(201);

      // Ahora el admin intenta eliminar físicamente a este cajero
      const conflictRes = await request(app.getHttpServer())
        .delete(`/users/${cashierId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(409);

      expect(conflictRes.body.message).toContain('registros históricos');
      expect(conflictRes.body.message).toContain('INACTIVO');

      // Cerramos el turno para dejar limpia la caja
      await request(app.getHttpServer())
        .post(`/cash/${shiftRes.body.id}/close`)
        .set('Authorization', `Bearer ${cashierToken}`)
        .send({ actualCash: 100 })
        .expect(201);
    });
  });
});

