import 'dotenv/config';
import { MenuCategory, MenuSubcategory, PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

const connectionString = process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/jararanco?schema=public';
const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log('Seeding menu items...');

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

  let count = 0;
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
      count++;
    }
  }

  console.log(`Seeded ${count} new menu items. Total registered: ${menuItems.length}.`);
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
