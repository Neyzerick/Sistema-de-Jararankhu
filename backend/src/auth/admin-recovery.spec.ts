import { Test } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { LoginCaptchaService } from './login-captcha.service.js';
import { JwtAuthGuard } from './guards/jwt-auth.guard.js';
import { UsersService } from '../users/users.service.js';

describe('Recuperación exclusiva mediante administrador', () => {
  it('las rutas públicas retiradas responden 404 sin acceder a la base de datos', async () => {
    const module = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [{ provide: AuthService, useValue: {} }, LoginCaptchaService],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .compile();
    const app = module.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
    try {
      await request(app.getHttpServer())
        .post('/api/auth/forgot-password')
        .send({ email: 'empleado@example.com' })
        .expect(404);
      await request(app.getHttpServer())
        .post('/api/auth/reset-password')
        .send({ token: 'antiguo', password: 'ClaveNueva123!' })
        .expect(404);
    } finally {
      await app.close();
    }
  });

  it('conserva clave temporal, hash, desbloqueo, cambio obligatorio y auditoría', async () => {
    const previousPassword = 'Anterior!4826';
    const user = {
      id: 'empleado', username: 'empleado', email: null,
      passwordHash: await bcrypt.hash(previousPassword, 4),
      accessStatus: 'ACTIVE', mustChangePassword: false,
      failedLoginAttempts: 3, lockedUntil: new Date(Date.now() + 60000),
      userRoles: [{ role: { name: 'MESERO' } }],
    };
    const prisma = {
      user: {
        findUnique: vi.fn(async () => user),
        findFirst: vi.fn(async () => user),
        update: vi.fn(async ({ data }: { data: Partial<typeof user> }) => {
          Object.assign(user, data);
          return user;
        }),
      },
    };
    const audit = { log: vi.fn(async () => undefined) };
    const users = new UsersService(prisma as never, audit as never);
    const auth = new AuthService(
      prisma as never, { sign: () => 'sesion-prueba' } as never, audit as never,
    );

    const result = await users.restablecerAccesoPorAdmin(user.id, 'administrador');
    expect(await bcrypt.compare(result.temporaryPassword, user.passwordHash)).toBe(true);
    expect(user.passwordHash).not.toBe(result.temporaryPassword);
    expect(user.mustChangePassword).toBe(true);
    expect(user.failedLoginAttempts).toBe(0);
    expect(user.lockedUntil).toBeNull();
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({
      action: 'PASSWORD_RESET_BY_ADMIN', userId: 'administrador', entityId: user.id,
    }));
    await expect(auth.iniciarSesion({ username: user.username, password: previousPassword }))
      .rejects.toThrow('Credenciales inválidas');
    const origen = { clientIp: '192.0.2.8', browser: 'Firefox' };
    const session = await auth.iniciarSesion({ username: user.username, password: result.temporaryPassword }, origen);
    expect(session.user.mustChangePassword).toBe(true);
    await auth.cerrarSesion(user.id, user.username, origen);
    for (const action of ['LOGIN', 'LOGOUT']) {
      expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({
        action, userId: user.id, details: { username: user.username }, ...origen,
      }));
    }

    await expect(auth.cambiarContrasena(user.id, { newPassword: 'abc' }))
      .rejects.toThrow('demasiado débil');
    const newPassword = 'Bosque!5824Luna';
    await auth.cambiarContrasena(user.id, { newPassword });
    expect(user.mustChangePassword).toBe(false);
    expect(await bcrypt.compare(newPassword, user.passwordHash)).toBe(true);
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({
      action: 'PASSWORD_CHANGED', userId: user.id,
    }));
    await expect(auth.iniciarSesion({ username: user.username, password: result.temporaryPassword }))
      .rejects.toThrow('Credenciales inválidas');
    const finalSession = await auth.iniciarSesion({ username: user.username, password: newPassword });
    expect(finalSession.user.mustChangePassword).toBe(false);
  });

  it('conserva la prohibición de restablecer la propia clave desde administración', async () => {
    const update = vi.fn();
    const users = new UsersService({
      user: { findUnique: async () => ({ id: 'admin' }), update },
    } as never, { log: vi.fn() } as never);
    await expect(users.restablecerAccesoPorAdmin('admin', 'admin')).rejects.toBeInstanceOf(BadRequestException);
    expect(update).not.toHaveBeenCalled();
  });
});
