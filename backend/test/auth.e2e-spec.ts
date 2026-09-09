import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';

describe('Auth & Users Module (e2e)', () => {
  let app: INestApplication;
  let adminToken: string;
  let createdUserId: string;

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
  });

  afterAll(async () => {
    await app.close();
  });

  describe('POST /auth/login', () => {
    it('debe rechazar credenciales incorrectas con 401', async () => {
      await request(app.getHttpServer())
        .post('/auth/login')
        .send({ username: 'admin', password: 'wrongpassword' })
        .expect(401);
    });

    it('debe autenticar al admin y retornar access_token con roles', async () => {
      const res = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ username: 'admin', password: 'admin123' })
        .expect(201);

      expect(res.body).toHaveProperty('access_token');
      expect(res.body.user).toBeDefined();
      expect(res.body.user.username).toBe('admin');
      expect(res.body.user.roles).toContain('ADMINISTRADOR');

      adminToken = res.body.access_token;
    });
  });

  describe('GET /auth/profile', () => {
    it('debe rechazar peticion sin token con 401', async () => {
      await request(app.getHttpServer())
        .get('/auth/profile')
        .expect(401);
    });

    it('debe retornar el perfil del usuario autenticado', async () => {
      const res = await request(app.getHttpServer())
        .get('/auth/profile')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body.username).toBe('admin');
      expect(res.body.roles).toContain('ADMINISTRADOR');
    });
  });

  describe('CRUD /users', () => {
    const testUsername = `mesero_test_${Date.now()}`;

    it('debe crear un nuevo usuario con roles multiples', async () => {
      const res = await request(app.getHttpServer())
        .post('/users')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          username: testUsername,
          password: 'password123',
          firstName: 'Juan',
          lastName: 'Pérez',
          roles: ['MESERO', 'CAJERO'],
        })
        .expect(201);

      expect(res.body.username).toBe(testUsername);
      expect(res.body.roles).toContain('MESERO');
      expect(res.body.roles).toContain('CAJERO');
      expect(res.body.isActive).toBe(true);

      createdUserId = res.body.id;
    });

    it('debe listar todos los usuarios incluyendo el creado', async () => {
      const res = await request(app.getHttpServer())
        .get('/users')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(Array.isArray(res.body)).toBe(true);
      const found = res.body.find((u: any) => u.id === createdUserId);
      expect(found).toBeDefined();
    });

    it('debe desactivar al usuario', async () => {
      const res = await request(app.getHttpServer())
        .patch(`/users/${createdUserId}/toggle-active`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body.isActive).toBe(false);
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
});
