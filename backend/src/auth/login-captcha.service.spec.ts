import { Test } from '@nestjs/testing';
import { UnauthorizedException } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import type { Request } from 'express';
import bcrypt from 'bcryptjs';
import sharp from 'sharp';
import request from 'supertest';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { JwtAuthGuard } from './guards/jwt-auth.guard.js';
import { LoginCaptchaService } from './login-captcha.service.js';

vi.mock(import('node:crypto'), async importOriginal => ({
  ...await importOriginal(),
  randomInt: (min: number, max?: number) => max === undefined ? 0 : min,
}));

describe('CAPTCHA del inicio de sesión', () => {
  let app: INestApplication;
  const login = vi.fn(() => ({ access_token: 'sesion-de-prueba' }));
  const credentials = { username: 'empleado', password: 'clave-de-prueba' };
  const code = '2AAA';

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [LoginCaptchaService, { provide: AuthService, useValue: { iniciarSesion: login } }],
    }).overrideGuard(JwtAuthGuard).useValue({ canActivate: () => true }).compile();
    app = module.createNestApplication();
    await app.init();
  });
  afterAll(() => app.close());
  beforeEach(() => login.mockClear());
  afterEach(() => vi.restoreAllMocks());

  async function getChallenge(): Promise<{ id: string; image: string }> {
    const { body } = await request(app.getHttpServer()).get('/auth/login-captcha')
      .expect('Cache-Control', 'no-store').expect(200);
    return body;
  }

  it('entrega un PNG con caracteres visibles y guarda la respuesta en el servidor', async () => {
    const result = await getChallenge();
    expect(Object.keys(result).sort()).toEqual(['id', 'image']);
    expect(result.image).toMatch(/^data:image\/png;base64,/);
    const png = sharp(Buffer.from(result.image.split(',')[1], 'base64'));
    expect(await png.metadata()).toMatchObject({ format: 'png', width: 340, height: 130 });
    const pixels = await png.flatten({ background: '#eef0ff' }).extractChannel('red').raw().toBuffer();
    expect(pixels.some(red => red < 65)).toBe(true);
  }, 45_000);

  it('acepta el código alfanumérico una vez y admite minúsculas', async () => {
    const { id } = await getChallenge();
    const body = { ...credentials, captchaToken: `${id}.${code.toLowerCase()}` };
    await request(app.getHttpServer()).post('/auth/login').send(body).expect(201);
    expect(login).toHaveBeenCalledWith(credentials, expect.objectContaining({ clientIp: expect.any(String) }));
    await request(app.getHttpServer()).post('/auth/login').send(body).expect(400);
    expect(login).toHaveBeenCalledTimes(1);
  });

  it('rechaza un código incorrecto o ausente y consume el reto incorrecto', async () => {
    const { id } = await getChallenge();
    for (const captchaToken of [undefined, `${id}.0000`, `${id}.${code}`]) {
      const { body } = await request(app.getHttpServer()).post('/auth/login')
        .send({ ...credentials, captchaToken }).expect(400);
      expect(body.code).toBe('LOGIN_CAPTCHA_INVALID');
    }
    expect(login).not.toHaveBeenCalled();
  });

  it('distingue las credenciales incorrectas cuando el código ya fue aceptado', async () => {
    login.mockImplementationOnce(() => { throw new UnauthorizedException('Credenciales inválidas'); });
    const { id } = await getChallenge();
    const { body } = await request(app.getHttpServer()).post('/auth/login')
      .send({ ...credentials, captchaToken: `${id}.${code}` }).expect(401);
    expect(body.message).toBe('Credenciales inválidas');
    expect(body.code).toBeUndefined();
    expect(login).toHaveBeenCalledOnce();
  });

  it('rechaza el código pasados cinco minutos', async () => {
    const { id } = await getChallenge();
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 5 * 60_000);
    await request(app.getHttpServer()).post('/auth/login')
      .send({ ...credentials, captchaToken: `${id}.${code}` }).expect(400);
    expect(login).not.toHaveBeenCalled();
  });

  it('invalida el reto anterior al cambiar la imagen', async () => {
    const { id } = await getChallenge();
    const { body: replacement } = await request(app.getHttpServer()).get('/auth/login-captcha')
      .query({ replace: id }).expect(200);
    expect(replacement.id).not.toBe(id);
    await request(app.getHttpServer()).post('/auth/login')
      .send({ ...credentials, captchaToken: `${id}.${code}` }).expect(400);
    await request(app.getHttpServer()).post('/auth/login')
      .send({ ...credentials, captchaToken: `${replacement.id}.${code}` }).expect(201);
  });

  it('solo bloquea la cuenta al tercer error de contraseña con CAPTCHA válido', async () => {
    const user = {
      id: 'prueba', username: 'empleado', passwordHash: await bcrypt.hash('correcta', 4),
      accessStatus: 'ACTIVE', userRoles: [], failedLoginAttempts: 0, lockedUntil: null as Date | null,
    };
    const prisma = { user: {
      findFirst: async () => user,
      update: async ({ data }: { data: Partial<typeof user> }) => Object.assign(user, data),
    } };
    const service = new AuthService(prisma as never, {} as never, { log: vi.fn() } as never);
    const captcha = new LoginCaptchaService();
    const controller = new AuthController(service, captcha);
    const req = { headers: {}, socket: {}, get: () => undefined } as unknown as Request;
    await expect(controller.login({ ...credentials, captchaToken: 'incorrecto' }, req)).rejects.toThrow('verificación');
    expect(user.failedLoginAttempts).toBe(0);

    for (let intento = 1; intento <= 3; intento++) {
      const { id } = await captcha.crearReto();
      const message = intento === 3 ? '5 minutos' : 'Credenciales inválidas';
      await expect(controller.login({ ...credentials, captchaToken: `${id}.${code}` }, req)).rejects.toThrow(message);
      expect(user.failedLoginAttempts).toBe(intento);
      if (intento < 3) expect(user.lockedUntil).toBeNull();
    }
    expect(user.lockedUntil).toBeInstanceOf(Date);
  });
});
