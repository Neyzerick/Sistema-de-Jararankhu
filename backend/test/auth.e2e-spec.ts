import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('Auth & Users Module (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adminToken: string;
  let adminUserId: string;
  let createdUserId: string;
  let testEmail: string;
  let testUsername: string;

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

    // Asegurar que admin esté desbloqueado y con 0 intentos fallidos
    await prisma.user.update({
      where: { username: 'admin' },
      data: { failedLoginAttempts: 0, lockedUntil: null, accessStatus: 'ACTIVE' },
    });
  });

  afterAll(async () => {
    await app.close();
  });

  describe('POST /auth/login', () => {
    it('debe rechazar credenciales incorrectas con 401', async () => {
      await request(app.getHttpServer())
        .post('/auth/login')
        .send({ username: 'non_existent_user', password: 'wrongpassword' })
        .expect(401);
    });

    it('debe autenticar al admin y retornar access_token con roles y accessStatus', async () => {
      const res = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ username: 'admin', password: 'admin123' })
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

  describe('Flujo de Creación y Activación de Usuarios', () => {
    const timestamp = Date.now();
    testUsername = `mesero_${timestamp}`;
    testEmail = `mesero_${timestamp}@jararankhu.local`;

    it('el administrador debe crear un usuario sin establecer contraseña', async () => {
      const res = await request(app.getHttpServer())
        .post('/users')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          username: testUsername,
          email: testEmail,
          roles: ['MESERO', 'CAJERO'],
        })
        .expect(201);

      expect(res.body.username).toBe(testUsername);
      expect(res.body.email).toBe(testEmail);
      expect(res.body.roles).toContain('MESERO');
      expect(res.body.roles).toContain('CAJERO');
      expect(res.body.accessStatus).toBe('PENDING_ACTIVATION');
      expect(res.body.passwordHash).toBeUndefined();

      createdUserId = res.body.id;
    });

    it('debe rechazar el login de una cuenta en estado PENDING_ACTIVATION', async () => {
      const res = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ username: testUsername, password: 'anypassword' })
        .expect(401);

      expect(res.body.message).toContain('pendiente de activación');
    });

    it('el usuario debe activar su cuenta estableciendo su propia contraseña', async () => {
      // Obtenemos el token de activación generado en la base de datos
      const tokenRecord = await prisma.activationToken.findFirst({
        where: { userId: createdUserId, usedAt: null },
      });
      expect(tokenRecord).toBeDefined();

      // En el flujo real, el usuario recibe el enlace con el rawToken.
      // Para simular la activación en el test, actualizamos con un token conocido
      const crypto = await import('crypto');
      const testRawToken = 'test-activation-token-' + timestamp;
      const testTokenHash = crypto
        .createHash('sha256')
        .update(testRawToken)
        .digest('hex');

      await prisma.activationToken.update({
        where: { id: tokenRecord!.id },
        data: { tokenHash: testTokenHash },
      });

      const res = await request(app.getHttpServer())
        .post('/auth/activate')
        .send({
          token: testRawToken,
          password: 'mi_nueva_clave_123',
        })
        .expect(201);

      expect(res.body.message).toContain('activada exitosamente');

      // Verificar en BD que el estado cambió a ACTIVE
      const userInDb = await prisma.user.findUnique({ where: { id: createdUserId } });
      expect(userInDb?.accessStatus).toBe('ACTIVE');
      expect(userInDb?.passwordHash).toBeDefined();
    });

    it('el usuario recién activado debe poder iniciar sesión con su contraseña', async () => {
      const res = await request(app.getHttpServer())
        .post('/auth/login')
        .send({
          username: testUsername,
          password: 'mi_nueva_clave_123',
        })
        .expect(201);

      expect(res.body).toHaveProperty('access_token');
      expect(res.body.user.accessStatus).toBe('ACTIVE');
    });

    it('el usuario autenticado debe poder cambiar su propia contraseña', async () => {
      const loginRes = await request(app.getHttpServer())
        .post('/auth/login')
        .send({
          username: testUsername,
          password: 'mi_nueva_clave_123',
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
          currentPassword: 'mi_nueva_clave_123',
          newPassword: 'otra_clave_segura_456',
        })
        .expect(201);

      // Verificar que ahora inicia sesión con la nueva
      await request(app.getHttpServer())
        .post('/auth/login')
        .send({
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
        .send({ username: testUsername, password: 'otra_clave_segura_456' })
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
        .post(`/users/${createdUserId}/reset-access`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(201);

      expect(res.body.message).toContain('instrucciones de restablecimiento');
    });

    it('recuperación de contraseña debe prevenir la enumeración de emails', async () => {
      const resExisting = await request(app.getHttpServer())
        .post('/auth/forgot-password')
        .send({ email: testEmail })
        .expect(201);

      const resNonExisting = await request(app.getHttpServer())
        .post('/auth/forgot-password')
        .send({ email: 'no_existe_este_correo_123@gmail.com' })
        .expect(201);

      // La respuesta debe ser idéntica para ambos casos
      expect(resExisting.body.message).toBe(resNonExisting.body.message);
    });

    it('debe actualizar los roles del usuario', async () => {
      const res = await request(app.getHttpServer())
        .patch(`/users/${createdUserId}/roles`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ roles: ['COCINERO'] })
        .expect(200);

      expect(res.body.roles).toEqual(['COCINERO']);
    });
  });

  describe('Protección contra Fuerza Bruta y Bloqueo de Cuenta', () => {
    const lockUsername = `lock_user_${Date.now()}`;
    const lockEmail = `${lockUsername}@jararankhu.local`;
    const lockPassword = 'passwordSeguro123!';
    let lockUserId: string;

    beforeAll(async () => {
      // Crear y activar un usuario dedicado para probar el bloqueo
      const createRes = await request(app.getHttpServer())
        .post('/users')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          username: lockUsername,
          email: lockEmail,
          roles: ['MESERO'],
        })
        .expect(201);

      lockUserId = createRes.body.id;

      const tokenRecord = await prisma.activationToken.findFirst({
        where: { userId: lockUserId, usedAt: null },
      });

      const crypto = await import('crypto');
      const rawToken = `token-${Date.now()}`;
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

      await prisma.activationToken.update({
        where: { id: tokenRecord!.id },
        data: { tokenHash },
      });

      await request(app.getHttpServer())
        .post('/auth/activate')
        .send({ token: rawToken, password: lockPassword })
        .expect(201);
    });

    it('debe incrementar intentos fallidos y bloquear la cuenta al alcanzar el límite (3 intentos)', async () => {
      // Intento 1 con clave incorrecta: avisa que quedan 2 intentos
      const firstRes = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ username: lockUsername, password: 'passwordIncorrecto' })
        .expect(401);

      expect(firstRes.body.message).toContain('Credenciales inválidas');
      expect(firstRes.body.message).toContain('2 intentos');

      // Intento 2 con clave incorrecta: avisa que queda 1 intento
      const secondRes = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ username: lockUsername, password: 'passwordIncorrecto' })
        .expect(401);

      expect(secondRes.body.message).toContain('Credenciales inválidas');
      expect(secondRes.body.message).toContain('1 intento');

      // 3er intento: debe bloquear la cuenta automáticamente
      const thirdRes = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ username: lockUsername, password: 'passwordIncorrecto' })
        .expect(401);

      expect(thirdRes.body.message).toContain('bloqueada temporalmente');

      // 4to intento (incluso con la contraseña correcta): debe ser rechazado por cuenta bloqueada
      const fourthRes = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ username: lockUsername, password: lockPassword })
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
        .send({ username: lockUsername, password: lockPassword })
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

    it('debe rechazar contraseñas débiles en la activación de cuenta', async () => {
      // Crear un usuario para activar
      const uName = `pwd_weak_${Date.now()}`;
      const createRes = await request(app.getHttpServer())
        .post('/users')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          username: uName,
          email: `${uName}@test.local`,
          roles: ['CAJERO'],
        })
        .expect(201);

      const tokenRecord = await prisma.activationToken.findFirst({
        where: { userId: createRes.body.id, usedAt: null },
      });

      const crypto = await import('crypto');
      const rawToken = `token-weak-${Date.now()}`;
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

      await prisma.activationToken.update({
        where: { id: tokenRecord!.id },
        data: { tokenHash },
      });

      // Intentar activar con contraseña débil (solo números)
      const badRes = await request(app.getHttpServer())
        .post('/auth/activate')
        .send({ token: rawToken, password: '123456789' })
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
      const cashierPass = 'ClaveSegura2026!';

      const createRes = await request(app.getHttpServer())
        .post('/users')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          username: cashierName,
          email: cashierEmail,
          roles: ['CAJERO'],
        })
        .expect(201);

      const cashierId = createRes.body.id;

      // Activamos al cajero
      const crypto = await import('crypto');
      const rawToken = `token-cashier-${Date.now()}`;
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

      const tokenRecord = await prisma.activationToken.findFirst({
        where: { userId: cashierId },
      });
      await prisma.activationToken.update({
        where: { id: tokenRecord!.id },
        data: { tokenHash },
      });

      await request(app.getHttpServer())
        .post('/auth/activate')
        .send({ token: rawToken, password: cashierPass })
        .expect(201);

      // Login del cajero
      const loginRes = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ username: cashierName, password: cashierPass })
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

