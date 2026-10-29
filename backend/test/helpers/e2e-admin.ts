import bcrypt from 'bcryptjs';
import { INestApplication } from '@nestjs/common';
import { PrismaService } from '../../src/prisma/prisma.service.js';

/**
 * Contraseña conocida usada únicamente durante las pruebas e2e.
 * El hash real del administrador se restaura en el `afterAll`.
 */
export const E2E_ADMIN_PASSWORD = 'E2eAdmin123!';

/**
 * Prepara la cuenta `admin` para las pruebas:
 * - Desbloquea la cuenta y reinicia intentos fallidos.
 * - Reemplaza temporalmente el hash por uno conocido.
 *
 * Devuelve una función para restaurar el hash original.
 */
export async function prepareAdminForE2E(app: INestApplication): Promise<() => Promise<void>> {
  const prisma = app.get(PrismaService);
  const admin = await prisma.user.findUnique({ where: { username: 'admin' } });

  if (!admin) {
    throw new Error(
      'No existe el usuario "admin". Ejecuta `npx prisma db seed` antes de las pruebas e2e.',
    );
  }

  const originalHash = admin.passwordHash;
  const testHash = await bcrypt.hash(E2E_ADMIN_PASSWORD, 4);

  await prisma.user.update({
    where: { id: admin.id },
    data: {
      passwordHash: testHash,
      failedLoginAttempts: 0,
      lockedUntil: null,
      accessStatus: 'ACTIVE',
      mustChangePassword: false,
    },
  });

  return async () => {
    await prisma.user.update({
      where: { id: admin.id },
      data: { passwordHash: originalHash },
    });
  };
}
