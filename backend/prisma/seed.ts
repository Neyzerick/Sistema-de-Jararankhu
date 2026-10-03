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

  // 5. Menú - Bebidas de Cortesía (Sprint 3)
  const menuItems = [
    // ── Bebidas Frías: Cocteles ──
    { name: 'Jararankhu', description: 'Coctel a base de Jugo de Naranja (Cítrico y dulce)', category: 'BEBIDA_FRIA', subcategory: 'COCTEL', displayOrder: 1 },
    { name: 'Jailoncito', description: 'Coctel a base de jugo de naranja (Cítrico y dulce)', category: 'BEBIDA_FRIA', subcategory: 'COCTEL', displayOrder: 2 },
    { name: 'Chiflado', description: 'Coctel a base de soda de Limón (Ácido y dulce)', category: 'BEBIDA_FRIA', subcategory: 'COCTEL', displayOrder: 3 },
    { name: 'Collita', description: 'Coctel combinado de jugos Cítricos y Jugo de Frutas Rojas', category: 'BEBIDA_FRIA', subcategory: 'COCTEL', displayOrder: 4 },
    { name: 'Cambita', description: 'Coctel a base de Chicha cambia con toque de Jugos Cítricos', category: 'BEBIDA_FRIA', subcategory: 'COCTEL', displayOrder: 5 },
    { name: 'Walaycho', description: 'Sangría de sabores dulces: manzana, cereza con toques de canela y claves de olor', category: 'BEBIDA_FRIA', subcategory: 'COCTEL', displayOrder: 6 },
    { name: 'Coladito', description: 'Coctel a base de Jugo de piña con toque de mora azul o multifrutas', category: 'BEBIDA_FRIA', subcategory: 'COCTEL', displayOrder: 7 },
    // ── Bebidas Frías: Sodas Personales ──
    { name: 'Soda Personal - Fresa', description: 'Soda personal sabor Fresa', category: 'BEBIDA_FRIA', subcategory: 'SODA', displayOrder: 10 },
    { name: 'Soda Personal - Durazno', description: 'Soda personal sabor Durazno', category: 'BEBIDA_FRIA', subcategory: 'SODA', displayOrder: 11 },
    { name: 'Soda Personal - Papaya', description: 'Soda personal sabor Papaya', category: 'BEBIDA_FRIA', subcategory: 'SODA', displayOrder: 12 },
    { name: 'Soda Personal - Piña', description: 'Soda personal sabor Piña', category: 'BEBIDA_FRIA', subcategory: 'SODA', displayOrder: 13 },
    { name: 'Soda Personal - Cola', description: 'Soda personal sabor Cola', category: 'BEBIDA_FRIA', subcategory: 'SODA', displayOrder: 14 },
    // ── Bebidas Frías: Frappes ──
    { name: 'Frappe - Capuchino', description: 'Frappe sabor Capuchino', category: 'BEBIDA_FRIA', subcategory: 'FRAPPE', displayOrder: 20 },
    { name: 'Frappe - Fresa', description: 'Frappe sabor Fresa', category: 'BEBIDA_FRIA', subcategory: 'FRAPPE', displayOrder: 21 },
    { name: 'Frappe - Cocoa', description: 'Frappe sabor Cocoa', category: 'BEBIDA_FRIA', subcategory: 'FRAPPE', displayOrder: 22 },
    { name: 'Frappe - Durazno', description: 'Frappe sabor Durazno', category: 'BEBIDA_FRIA', subcategory: 'FRAPPE', displayOrder: 23 },
    { name: 'Frappe - Piña', description: 'Frappe sabor Piña', category: 'BEBIDA_FRIA', subcategory: 'FRAPPE', displayOrder: 24 },
    { name: 'Frappe - Sandía', description: 'Frappe sabor Sandía', category: 'BEBIDA_FRIA', subcategory: 'FRAPPE', displayOrder: 25 },
    // ── Bebidas Calientes ──
    { name: 'Café', description: 'Café caliente (con o sin limón)', category: 'BEBIDA_CALIENTE', subcategory: 'CAFE', displayOrder: 30 },
    { name: 'Té', description: 'Té caliente con canela y clavo de olor', category: 'BEBIDA_CALIENTE', subcategory: 'TE', displayOrder: 31 },
    { name: 'Infusión - Jamaica', description: 'Infusión de Jamaica', category: 'BEBIDA_CALIENTE', subcategory: 'INFUSION', displayOrder: 40 },
    { name: 'Infusión - Manzanilla', description: 'Infusión de Manzanilla', category: 'BEBIDA_CALIENTE', subcategory: 'INFUSION', displayOrder: 41 },
    { name: 'Infusión - Coca', description: 'Infusión de Hoja de Coca', category: 'BEBIDA_CALIENTE', subcategory: 'INFUSION', displayOrder: 42 },
    { name: 'Infusión - Anís', description: 'Infusión de Anís', category: 'BEBIDA_CALIENTE', subcategory: 'INFUSION', displayOrder: 43 },
    { name: 'Infusión - Trimate', description: 'Infusión Trimate (mezcla de hierbas)', category: 'BEBIDA_CALIENTE', subcategory: 'INFUSION', displayOrder: 44 },
  ];

  let menuCreated = 0;
  for (const item of menuItems) {
    const existing = await prisma.menuItem.findFirst({ where: { name: item.name } });
    if (!existing) {
      await prisma.menuItem.create({
        data: {
          name: item.name,
          description: item.description,
          category: item.category,
          subcategory: item.subcategory,
          isComplimentary: true,
          isAvailable: true,
          displayOrder: item.displayOrder,
        },
      });
      menuCreated++;
    }
  }
  console.log(`Menu items seeded: ${menuCreated} created (${menuItems.length} total in catalog).`);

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
