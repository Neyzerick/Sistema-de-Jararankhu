import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import bcrypt from 'bcryptjs';

const connectionString = process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/jararanco?schema=public';
const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log('Seeding database...');

  // 1. Roles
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

  console.log('Roles created/verified.');

  // 2. Admin User
  const adminPassword = process.env.ADMIN_INITIAL_PASSWORD;
  if (!adminPassword) {
    throw new Error(
      'ADMIN_INITIAL_PASSWORD must be defined before running the database seed.',
    );
  }
  if (adminPassword.length < 8) {
    throw new Error(
      'ADMIN_INITIAL_PASSWORD must contain at least 8 characters.',
    );
  }
  const hashedPassword = await bcrypt.hash(adminPassword, 10);

  const admin = await prisma.user.upsert({
    where: { username: 'admin' },
    update: {},
    create: {
      username: 'admin',
      email: 'admin@jararankhu.local',
      passwordHash: hashedPassword,
      accessStatus: 'ACTIVE',
    },
  });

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

  console.log('Admin user verified (username: admin).');

  // 3. Mesas iniciales (Sprint 2)
  const initialTables = [
    { number: 1, name: 'Mesa 1 - Ventana', capacity: 4 },
    { number: 2, name: 'Mesa 2 - Principal', capacity: 4 },
    { number: 3, name: 'Mesa 3 - Principal', capacity: 4 },
    { number: 4, name: 'Mesa 4 - Rincón', capacity: 2 },
    { number: 5, name: 'Mesa 5 - Terraza', capacity: 4 },
    { number: 6, name: 'Mesa 6 - Terraza', capacity: 6 },
    { number: 7, name: 'Sala Lounge 1', capacity: 8 },
    { number: 8, name: 'Barra - Puesto 1', capacity: 1 },
  ];

  for (const t of initialTables) {
    await prisma.table.upsert({
      where: { number: t.number },
      update: {},
      create: {
        number: t.number,
        name: t.name,
        capacity: t.capacity,
        isAvailable: true,
      },
    });
  }
  console.log('Initial tables seeded (8 tables).');

  // 4. Tarifa de tiempo inicial (Sprint 2)
  const existingConfig = await prisma.timeRateConfig.findFirst({
    where: { isActive: true },
  });

  if (!existingConfig) {
    await prisma.timeRateConfig.create({
      data: {
        pricePerHour: 15.00,
        minimumMinutes: 30,
        gracePeriodMinutes: 5,
        isActive: true,
      },
    });
    console.log('Default TimeRateConfig created: 15.00/hour, 30 min minimum, 5 min grace period.');
  }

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
