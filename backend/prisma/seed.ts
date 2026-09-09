import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import bcrypt from 'bcryptjs';

const connectionString = process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/jararanco?schema=public';
const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log('Seeding database...');

  // Create roles
  const adminRole = await prisma.role.upsert({
    where: { name: 'ADMINISTRADOR' },
    update: {},
    create: { name: 'ADMINISTRADOR', description: 'Acceso total al sistema' },
  });

  await prisma.role.upsert({
    where: { name: 'CAJERO' },
    update: {},
    create: { name: 'CAJERO', description: 'Gestión de caja y pagos' },
  });

  await prisma.role.upsert({
    where: { name: 'MESERO' },
    update: {},
    create: { name: 'MESERO', description: 'Atención de mesas y pedidos' },
  });

  await prisma.role.upsert({
    where: { name: 'COCINERO' },
    update: {},
    create: { name: 'COCINERO', description: 'Preparación de pedidos' },
  });

  console.log('Roles created.');

  // Create admin user
  const hashedPassword = await bcrypt.hash('admin123', 10);

  const admin = await prisma.user.upsert({
    where: { username: 'admin' },
    update: {},
    create: {
      username: 'admin',
      password: hashedPassword,
      firstName: 'Administrador',
      lastName: 'Sistema',
    },
  });

  // Assign admin role
  await prisma.userRole.upsert({
    where: {
      userId_roleId: {
        userId: admin.id,
        roleId: adminRole.id,
      },
    },
    update: {},
    create: {
      userId: admin.id,
      roleId: adminRole.id,
    },
  });

  console.log('Admin user created (username: admin, password: admin123)');
  console.log('Seed completed.');
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
