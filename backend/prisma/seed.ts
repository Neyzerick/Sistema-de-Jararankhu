import 'dotenv/config';
import { MenuCategory, MenuSubcategory, PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import bcrypt from 'bcryptjs';
import { DEFAULT_PRICING_SCHEME } from './default-pricing.js';
import { seedAdicionales } from './seed-adicionales.js';
import { updateCourtesyImages } from './update-cortesia-images.js';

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
      firstName: 'Administrador',
      lastName: 'Sistema',
      email: 'admin@jararankhu.local',
      passwordHash: hashedPassword,
      accessStatus: 'ACTIVE',
      mustChangePassword: true,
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

  const usuariosPiloto = [
    {
      username: 'cajero',
      firstName: 'Cajero',
      lastName: 'Inicial',
      email: 'caja1@jararankhu.local',
      password: process.env.CASHIER_INITIAL_PASSWORD!,
      role: 'CAJERO' as const,
    },
    {
      username: 'mesero',
      firstName: 'Mesero',
      lastName: 'Inicial',
      email: 'mesero1@jararankhu.local',
      password: process.env.WAITER_INITIAL_PASSWORD!,
      role: 'MESERO' as const,
    },
  ];

  for (const data of usuariosPiloto) {
    if (!data.password || data.password.length < 8) {
      throw new Error(`Define una contraseña de al menos 8 caracteres para ${data.username}`);
    }

    const role = await prisma.role.findUniqueOrThrow({
      where: { name: data.role },
    });

    const passwordHash = await bcrypt.hash(data.password, 10);

    const user = await prisma.user.upsert({
      where: { username: data.username },
      update: {},
      create: {
        username: data.username,
        firstName: data.firstName,
        lastName: data.lastName,
        email: data.email,
        passwordHash,
        accessStatus: 'ACTIVE',
        mustChangePassword: true,
      },
    });

    await prisma.userRole.upsert({
      where: {
        userId_roleId: { userId: user.id, roleId: role.id },
      },
      update: {},
      create: { userId: user.id, roleId: role.id },
    });
  }

  // 3. Menú - Bebidas de Cortesía (Sprint 3)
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
    const existing = await prisma.menuItem.findFirst({
      where: { name: item.name, isComplimentary: true },
    });
    if (!existing) {
      await prisma.menuItem.create({
        data: {
          name: item.name,
          description: item.description,
          category: item.category as MenuCategory,
          subcategory: item.subcategory as MenuSubcategory,
          isComplimentary: true,
          isAvailable: true,
          displayOrder: item.displayOrder,
        },
      });
      menuCreated++;
    }
  }
  console.log(`Menu items seeded: ${menuCreated} created (${menuItems.length} total in catalog).`);
  await updateCourtesyImages(prisma);

  // 4. Menú - Adicionales
  await seedAdicionales(prisma);

  // 5. Tarifario inicial. Una base recién reseteada debe quedar lista antes
  // de que NestJS arranque, sin depender de hooks de inicio de la aplicación.
  const existingPricingScheme = await prisma.pricingScheme.findFirst({
    where: { name: DEFAULT_PRICING_SCHEME.name },
    select: { id: true },
  });

  if (!existingPricingScheme) {
    await prisma.pricingScheme.create({
      data: {
        name: DEFAULT_PRICING_SCHEME.name,
        description: DEFAULT_PRICING_SCHEME.description,
        isActive: true,
        allDayRate: DEFAULT_PRICING_SCHEME.allDayRate,
        drinksPerPerson: DEFAULT_PRICING_SCHEME.drinksPerPerson,
        tiers: {
          create: DEFAULT_PRICING_SCHEME.tiers.map((tier) => ({ ...tier })),
        },
        perks: {
          create: DEFAULT_PRICING_SCHEME.perks.map((perk) => ({ ...perk })),
        },
      },
    });
    console.log(`Pricing scheme seeded: ${DEFAULT_PRICING_SCHEME.name}.`);
  } else {
    console.log(`Pricing scheme already exists: ${DEFAULT_PRICING_SCHEME.name}.`);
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
