import 'dotenv/config';
import { MenuCategory, MenuSubcategory, PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

const connectionString =
  process.env.DATABASE_URL ||
  'postgresql://postgres:postgres@localhost:5432/jararanco?schema=public';
const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

// ─── Mapeo de imágenes para el menú de adicionales ────────────────────────────
// 500ml → adicionales | Las que no tienen 500ml usan imagen específica
const IMG = (file: string) => `/img/menu/${file}`;

export const adicionales = [
  // ── 1. Cócteles sin alcohol ──
  {
    name: 'JACH\'A JARARANKHU',
    description: 'Cóctel sin alcohol 500ml',
    category: 'COCTEL_SIN_ALCOHOL',
    subcategory: 'COCTEL',
    price: 10,
    imageUrl: IMG('jararankhu_500ml.jpeg'),
    displayOrder: 100,
  },
  {
    name: 'JACH\'A JAILONCITO (Yungueñito)',
    description: 'Cóctel sin alcohol 500ml',
    category: 'COCTEL_SIN_ALCOHOL',
    subcategory: 'COCTEL',
    price: 10,
    imageUrl: IMG('jailoncito_500ml.jpeg'),
    displayOrder: 101,
  },
  {
    name: 'JACH\'A CHIFLADO (Chuflay)',
    description: 'Cóctel sin alcohol 500ml',
    category: 'COCTEL_SIN_ALCOHOL',
    subcategory: 'COCTEL',
    price: 10,
    imageUrl: IMG('chiflado_500ml.jpeg'),
    displayOrder: 102,
  },
  {
    name: 'SEQUITO (Mojito)',
    description: 'Mojito sin alcohol con hierbabuena, granadina y vodka de frambuesa, 500ml',
    category: 'COCTEL_SIN_ALCOHOL',
    subcategory: 'COCTEL',
    price: 12,
    imageUrl: IMG('sequito_500ml.jpeg'),
    displayOrder: 103,
  },

  // ── 2. Frappés 200ml ──
  {
    name: 'Frappé - Fresa',
    description: 'Frappé sabor Fresa 200ml',
    category: 'FRAPPE',
    subcategory: 'FRAPPE_PEQUENO',
    price: 5,
    imageUrl: IMG('frappes_200ml.jpeg'),
    displayOrder: 200,
  },
  {
    name: 'Frappé - Piña',
    description: 'Frappé sabor Piña 200ml',
    category: 'FRAPPE',
    subcategory: 'FRAPPE_PEQUENO',
    price: 5,
    imageUrl: IMG('frappes_200ml.jpeg'),
    displayOrder: 201,
  },
  {
    name: 'Frappé - Durazno',
    description: 'Frappé sabor Durazno 200ml',
    category: 'FRAPPE',
    subcategory: 'FRAPPE_PEQUENO',
    price: 5,
    imageUrl: IMG('frappes_200ml.jpeg'),
    displayOrder: 202,
  },
  {
    name: 'Frappé - Capuchino',
    description: 'Frappé sabor Capuchino 200ml',
    category: 'FRAPPE',
    subcategory: 'FRAPPE_PEQUENO',
    price: 5,
    imageUrl: IMG('frappes_200ml.jpeg'),
    displayOrder: 203,
  },
  {
    name: 'Frappé - Chocolate',
    description: 'Frappé sabor Chocolate 200ml',
    category: 'FRAPPE',
    subcategory: 'FRAPPE_PEQUENO',
    price: 5,
    imageUrl: IMG('frappes_200ml.jpeg'),
    displayOrder: 204,
  },

  // ── 2. Frappés JACH'A 500ml ──
  {
    name: 'Frappé JACH\'A - Fresa',
    description: 'Frappé grande sabor Fresa 500ml',
    category: 'FRAPPE',
    subcategory: 'FRAPPE_GRANDE',
    price: 10,
    imageUrl: IMG('frappes_500ml.jpeg'),
    displayOrder: 210,
  },
  {
    name: 'Frappé JACH\'A - Durazno',
    description: 'Frappé grande sabor Durazno 500ml',
    category: 'FRAPPE',
    subcategory: 'FRAPPE_GRANDE',
    price: 10,
    imageUrl: IMG('frappes_500ml.jpeg'),
    displayOrder: 211,
  },
  {
    name: 'Frappé JACH\'A - Piña',
    description: 'Frappé grande sabor Piña 500ml',
    category: 'FRAPPE',
    subcategory: 'FRAPPE_GRANDE',
    price: 10,
    imageUrl: IMG('frappes_500ml.jpeg'),
    displayOrder: 212,
  },
  {
    name: 'Frappé JACH\'A - Sandía',
    description: 'Frappé grande sabor Sandía 500ml',
    category: 'FRAPPE',
    subcategory: 'FRAPPE_GRANDE',
    price: 10,
    imageUrl: IMG('frappes_500ml.jpeg'),
    displayOrder: 213,
  },
  {
    name: 'Frappé JACH\'A - Capuchino',
    description: 'Frappé grande sabor Capuchino 500ml',
    category: 'FRAPPE',
    subcategory: 'FRAPPE_GRANDE',
    price: 10,
    imageUrl: IMG('frappes_500ml.jpeg'),
    displayOrder: 214,
  },
  {
    name: 'Frappé JACH\'A - Chocolate',
    description: 'Frappé grande sabor Chocolate 500ml',
    category: 'FRAPPE',
    subcategory: 'FRAPPE_GRANDE',
    price: 10,
    imageUrl: IMG('frappes_500ml.jpeg'),
    displayOrder: 215,
  },

  // ── 3. Licuados 200ml ──
  {
    name: 'Licuado - Fresa',
    description: 'Licuado de Fresa 200ml',
    category: 'LICUADO',
    subcategory: 'LICUADO_PEQUENO',
    price: 6,
    imageUrl: IMG('licuados_200ml.jpeg'),
    displayOrder: 300,
  },
  {
    name: 'Licuado - Piña',
    description: 'Licuado de Piña 200ml',
    category: 'LICUADO',
    subcategory: 'LICUADO_PEQUENO',
    price: 6,
    imageUrl: IMG('licuados_200ml.jpeg'),
    displayOrder: 301,
  },
  {
    name: 'Licuado - Banana',
    description: 'Licuado de Banana 200ml',
    category: 'LICUADO',
    subcategory: 'LICUADO_PEQUENO',
    price: 6,
    imageUrl: IMG('licuados_200ml.jpeg'),
    displayOrder: 302,
  },
  {
    name: 'Licuado - Durazno',
    description: 'Licuado de Durazno 200ml',
    category: 'LICUADO',
    subcategory: 'LICUADO_PEQUENO',
    price: 6,
    imageUrl: IMG('licuados_200ml.jpeg'),
    displayOrder: 303,
  },

  // ── 3. Licuados 500ml ──
  {
    name: 'Licuado JACH\'A - Fresa',
    description: 'Licuado de Fresa 500ml',
    category: 'LICUADO',
    subcategory: 'LICUADO_GRANDE',
    price: 12,
    imageUrl: IMG('licuados_500ml.jpeg'),
    displayOrder: 310,
  },
  {
    name: 'Licuado JACH\'A - Piña',
    description: 'Licuado de Piña 500ml',
    category: 'LICUADO',
    subcategory: 'LICUADO_GRANDE',
    price: 12,
    imageUrl: IMG('licuados_500ml.jpeg'),
    displayOrder: 311,
  },
  {
    name: 'Licuado JACH\'A - Banana',
    description: 'Licuado de Banana 500ml',
    category: 'LICUADO',
    subcategory: 'LICUADO_GRANDE',
    price: 12,
    imageUrl: IMG('licuados_500ml.jpeg'),
    displayOrder: 312,
  },
  {
    name: 'Licuado JACH\'A - Durazno',
    description: 'Licuado de Durazno 500ml',
    category: 'LICUADO',
    subcategory: 'LICUADO_GRANDE',
    price: 12,
    imageUrl: IMG('licuados_500ml.jpeg'),
    displayOrder: 313,
  },

  // ── 4. Bebidas calientes ──
  {
    name: 'Té (Canela y Clavo)',
    description: 'Té caliente con canela y clavo de olor',
    category: 'BEBIDA_CALIENTE_ADICIONAL',
    subcategory: 'TE',
    price: 3,
    imageUrl: IMG('te.jpeg'),
    displayOrder: 400,
  },
  {
    name: 'Mate - Jamaica',
    description: 'Infusión de Jamaica',
    category: 'BEBIDA_CALIENTE_ADICIONAL',
    subcategory: 'MATE',
    price: 3,
    imageUrl: IMG('mate.jpeg'),
    displayOrder: 401,
  },
  {
    name: 'Mate - Manzanilla',
    description: 'Infusión de Manzanilla',
    category: 'BEBIDA_CALIENTE_ADICIONAL',
    subcategory: 'MATE',
    price: 3,
    imageUrl: IMG('mate.jpeg'),
    displayOrder: 402,
  },
  {
    name: 'Mate - Coca',
    description: 'Infusión de Hoja de Coca',
    category: 'BEBIDA_CALIENTE_ADICIONAL',
    subcategory: 'MATE',
    price: 3,
    imageUrl: IMG('mate.jpeg'),
    displayOrder: 403,
  },
  {
    name: 'Mate - Anís',
    description: 'Infusión de Anís',
    category: 'BEBIDA_CALIENTE_ADICIONAL',
    subcategory: 'MATE',
    price: 3,
    imageUrl: IMG('mate.jpeg'),
    displayOrder: 404,
  },
  {
    name: 'Mate - Trimate',
    description: 'Infusión Trimate (mezcla de hierbas)',
    category: 'BEBIDA_CALIENTE_ADICIONAL',
    subcategory: 'MATE',
    price: 3,
    imageUrl: IMG('mate.jpeg'),
    displayOrder: 405,
  },
  {
    name: 'Café',
    description: 'Café caliente, con o sin limón',
    category: 'BEBIDA_CALIENTE_ADICIONAL',
    subcategory: 'CAFE',
    price: 5,
    imageUrl: IMG('cafe.jpeg'),
    displayOrder: 410,
  },
  {
    name: 'Café Nube',
    description: 'Café batido y cremoso, con una textura suave y reconfortante',
    category: 'BEBIDA_CALIENTE_ADICIONAL',
    subcategory: 'CAFE',
    price: 6,
    imageUrl: IMG('cafe_nube.jpeg'),
    displayOrder: 411,
  },
  {
    name: 'Capuchino',
    description: 'Café con leche, de textura suave y cremosa',
    category: 'BEBIDA_CALIENTE_ADICIONAL',
    subcategory: 'CAFE',
    price: 7,
    imageUrl: IMG('capuchino.jpeg'),
    displayOrder: 412,
  },

  // ── 5. Bebidas embotelladas ──
  {
    name: 'Gaseosa 300ml',
    description: 'Gaseosa 300ml',
    category: 'BEBIDA_EMBOTELLADA',
    subcategory: 'GASEOSA',
    price: 3.5,
    imageUrl: IMG('gaseosas_300ml.jpeg'),
    displayOrder: 500,
  },
  {
    name: 'Gaseosa 500ml',
    description: 'Gaseosa 500ml',
    category: 'BEBIDA_EMBOTELLADA',
    subcategory: 'GASEOSA',
    price: 6,
    imageUrl: IMG('gaseosas_500ml.jpeg'),
    displayOrder: 501,
  },
  {
    name: 'Fanta Misterio',
    description: 'Fanta Misterio',
    category: 'BEBIDA_EMBOTELLADA',
    subcategory: 'GASEOSA',
    price: 6,
    imageUrl: IMG('fanta_misterio.jpeg'),
    displayOrder: 502,
  },
  {
    name: 'Agua Vital 600ml',
    description: 'Agua mineral Vital 600ml',
    category: 'BEBIDA_EMBOTELLADA',
    subcategory: 'AGUA',
    price: 4.5,
    imageUrl: IMG('agua_vital_600ml.jpeg'),
    displayOrder: 503,
  },
  {
    name: 'Cascaditas - Piña',
    description: 'Cascaditas sabor Piña 330ml',
    category: 'BEBIDA_EMBOTELLADA',
    subcategory: 'CASCADITA',
    price: 3.5,
    imageUrl: IMG('cascaditas_330ml.jpeg'),
    displayOrder: 510,
  },
  {
    name: 'Cascaditas - Mandarina',
    description: 'Cascaditas sabor Mandarina 330ml',
    category: 'BEBIDA_EMBOTELLADA',
    subcategory: 'CASCADITA',
    price: 3.5,
    imageUrl: IMG('cascaditas_330ml.jpeg'),
    displayOrder: 511,
  },
  {
    name: 'Cascaditas - Pomelo',
    description: 'Cascaditas sabor Pomelo 330ml',
    category: 'BEBIDA_EMBOTELLADA',
    subcategory: 'CASCADITA',
    price: 3.5,
    imageUrl: IMG('cascaditas_330ml.jpeg'),
    displayOrder: 512,
  },
  {
    name: 'Cascaditas - Durazno',
    description: 'Cascaditas sabor Durazno 330ml',
    category: 'BEBIDA_EMBOTELLADA',
    subcategory: 'CASCADITA',
    price: 3.5,
    imageUrl: IMG('cascaditas_330ml.jpeg'),
    displayOrder: 513,
  },
  {
    name: 'Cascada - Fresa (2L + hielera)',
    description: 'Cascada sabor Fresa 2 litros, incluye hielera',
    category: 'BEBIDA_EMBOTELLADA',
    subcategory: 'CASCADA',
    price: 12,
    imageUrl: IMG('cascada_2lt.jpeg'),
    displayOrder: 520,
  },
  {
    name: 'Cascada - Pomelo (2L + hielera)',
    description: 'Cascada sabor Pomelo 2 litros, incluye hielera',
    category: 'BEBIDA_EMBOTELLADA',
    subcategory: 'CASCADA',
    price: 12,
    imageUrl: IMG('cascada_2lt.jpeg'),
    displayOrder: 521,
  },
  {
    name: 'Cascada - Piña (2L + hielera)',
    description: 'Cascada sabor Piña 2 litros, incluye hielera',
    category: 'BEBIDA_EMBOTELLADA',
    subcategory: 'CASCADA',
    price: 12,
    imageUrl: IMG('cascada_2lt.jpeg'),
    displayOrder: 522,
  },
  {
    name: 'Monster',
    description: 'Bebida energizante Monster',
    category: 'BEBIDA_EMBOTELLADA',
    subcategory: 'ENERGIZANTE',
    price: 21,
    imageUrl: IMG('monster.jpeg'),
    displayOrder: 530,
  },

  // ── 6. Sándwiches ──
  {
    name: 'Sándwich Napolitano',
    description: 'Sándwich con el sabor de la pizza napolitana',
    category: 'SANDWICH',
    subcategory: 'SANDWICH',
    price: 6,
    imageUrl: null, // TODO: agregar imagen de sándwich napolitano
    displayOrder: 600,
  },
  {
    name: 'Sándwich Porky',
    description: 'Sándwich crujiente sabor costillas de cerdo con salsa barbacoa y papas fritas',
    category: 'SANDWICH',
    subcategory: 'SANDWICH',
    price: 6,
    imageUrl: null, // TODO: agregar imagen de sándwich porky
    displayOrder: 601,
  },
  {
    name: 'Sándwich Hawaiano',
    description: 'Sándwich hawaiano con sabores dulces y tropicales',
    category: 'SANDWICH',
    subcategory: 'SANDWICH',
    price: 6,
    imageUrl: null, // TODO: agregar imagen de sándwich hawaiano
    displayOrder: 602,
  },
  {
    name: 'Combo Sándwich TRIO',
    description: 'Tres sándwiches: 1 napolitano + 1 porky + 1 hawaiano',
    category: 'SANDWICH',
    subcategory: 'COMBO',
    price: 15,
    imageUrl: IMG('combo_sandwich_trio.jpeg'),
    displayOrder: 610,
  },

  // ── 7. Comida rápida ──
  {
    name: 'Máximo Ramen',
    description: 'Ramen Máximo',
    category: 'COMIDA_RAPIDA',
    subcategory: 'RAMEN',
    price: 13,
    imageUrl: IMG('maximo_ramen.jpeg'),
    displayOrder: 700,
  },
  {
    name: 'Cup Noodles - Carne de res',
    description: 'Cup Noodles sabor Carne de res',
    category: 'COMIDA_RAPIDA',
    subcategory: 'NOODLES',
    price: 15,
    imageUrl: IMG('cup_noodles.jpeg'),
    displayOrder: 701,
  },
  {
    name: 'Cup Noodles - Boloñesa',
    description: 'Cup Noodles sabor Boloñesa',
    category: 'COMIDA_RAPIDA',
    subcategory: 'NOODLES',
    price: 15,
    imageUrl: IMG('cup_noodles.jpeg'),
    displayOrder: 702,
  },
  {
    name: 'Cup Noodles - Cheddar',
    description: 'Cup Noodles sabor Cheddar',
    category: 'COMIDA_RAPIDA',
    subcategory: 'NOODLES',
    price: 15,
    imageUrl: IMG('cup_noodles.jpeg'),
    displayOrder: 703,
  },
  {
    name: 'Cup Noodles - Verduras',
    description: 'Cup Noodles sabor Verduras',
    category: 'COMIDA_RAPIDA',
    subcategory: 'NOODLES',
    price: 15,
    imageUrl: IMG('cup_noodles.jpeg'),
    displayOrder: 704,
  },
  {
    name: 'Maruchan',
    description: 'Maruchan',
    category: 'COMIDA_RAPIDA',
    subcategory: 'NOODLES',
    price: 18,
    imageUrl: IMG('maruchan.jpeg'),
    displayOrder: 710,
  },

  // ── 8. Snacks ──
  {
    name: 'Selección Dr. Picks',
    description: 'Conitos de tocino, conitos de queso nacho, Pickesos (palitos) y Pizza Nacho',
    category: 'SNACK',
    subcategory: 'SNACK_SALADO',
    price: 23,
    imageUrl: IMG('dr_picks.jpeg'),
    displayOrder: 800,
  },
  {
    name: 'Bandeja de galletas',
    description: 'Surtido de galletas en bandeja',
    category: 'SNACK',
    subcategory: 'SNACK_DULCE',
    price: 12,
    imageUrl: IMG('bandeja_galletas.jpeg'),
    displayOrder: 801,
  },
  {
    name: 'PiPoCas Chocolate (Palomitas)',
    description: 'Palomitas PiPoCas sabor Chocolate',
    category: 'SNACK',
    subcategory: 'SNACK_DULCE',
    price: 2.5,
    imageUrl: IMG('pipocas_chocolate.jpeg'),
    displayOrder: 802,
  },
  {
    name: 'PiPoSal Chocolate',
    description: 'PiPoSal sabor Chocolate',
    category: 'SNACK',
    subcategory: 'SNACK_DULCE',
    price: 2,
    imageUrl: IMG('piposal_chocolate.jpeg'),
    displayOrder: 803,
  },
  {
    name: 'Piposal',
    description: 'Piposal',
    category: 'SNACK',
    subcategory: 'SNACK_SALADO',
    price: 1.5,
    imageUrl: null, // TODO: agregar imagen de piposal
    displayOrder: 804,
  },
  {
    name: 'Kilate',
    description: 'Kilate',
    category: 'SNACK',
    subcategory: 'SNACK_DULCE',
    price: 2,
    imageUrl: IMG('kilate.jpeg'),
    displayOrder: 805,
  },
  {
    name: 'Oreo',
    description: 'Galletas Oreo',
    category: 'SNACK',
    subcategory: 'SNACK_DULCE',
    price: 3.5,
    imageUrl: IMG('oreo.jpeg'),
    displayOrder: 806,
  },
  {
    name: 'Chips Ahoy!',
    description: 'Galletas Chips Ahoy!',
    category: 'SNACK',
    subcategory: 'SNACK_DULCE',
    price: 5,
    imageUrl: IMG('chips_ahoy.jpeg'),
    displayOrder: 807,
  },
  {
    name: 'Bacon',
    description: 'Snack de Bacon',
    category: 'SNACK',
    subcategory: 'SNACK_SALADO',
    price: 2.5,
    imageUrl: IMG('bacon.jpeg'),
    displayOrder: 808,
  },
  {
    name: 'Cremita Chocolike',
    description: 'Cremita Chocolike',
    category: 'SNACK',
    subcategory: 'SNACK_DULCE',
    price: 2,
    imageUrl: IMG('cremita_chocolike.jpeg'),
    displayOrder: 809,
  },

  // ── 9. Snacks líquidos ──
  {
    name: 'Yeli - Piña',
    description: 'Yeli sabor Piña',
    category: 'SNACK_LIQUIDO',
    subcategory: 'YELI',
    price: 2,
    imageUrl: IMG('yeli.jpeg'),
    displayOrder: 900,
  },
  {
    name: 'Yeli - Cereza',
    description: 'Yeli sabor Cereza',
    category: 'SNACK_LIQUIDO',
    subcategory: 'YELI',
    price: 2,
    imageUrl: IMG('yeli.jpeg'),
    displayOrder: 901,
  },
  {
    name: 'Yeli - Frutilla',
    description: 'Yeli sabor Frutilla',
    category: 'SNACK_LIQUIDO',
    subcategory: 'YELI',
    price: 2,
    imageUrl: IMG('yeli.jpeg'),
    displayOrder: 902,
  },
  {
    name: 'Yeli - Frambuesa',
    description: 'Yeli sabor Frambuesa',
    category: 'SNACK_LIQUIDO',
    subcategory: 'YELI',
    price: 2,
    imageUrl: IMG('yeli.jpeg'),
    displayOrder: 903,
  },
  {
    name: 'Batido de Yogur',
    description: 'Batido de yogur',
    category: 'SNACK_LIQUIDO',
    subcategory: 'YOGUR',
    price: 2.5,
    imageUrl: IMG('batido_de_yogur.jpeg'),
    displayOrder: 910,
  },
  {
    name: 'Yogur Griego - Durazno',
    description: 'Yogur griego sabor Durazno',
    category: 'SNACK_LIQUIDO',
    subcategory: 'YOGUR',
    price: 6.5,
    imageUrl: IMG('yogurt_griego.jpeg'),
    displayOrder: 911,
  },
  {
    name: 'Yogur Griego - Frutilla',
    description: 'Yogur griego sabor Frutilla',
    category: 'SNACK_LIQUIDO',
    subcategory: 'YOGUR',
    price: 6.5,
    imageUrl: IMG('yogurt_griego.jpeg'),
    displayOrder: 912,
  },
];

export async function seedAdicionales(client: PrismaClient = prisma) {
  console.log('Seeding adicionales menu items...');

  let count = 0;
  for (const item of adicionales) {
    const existing = await client.menuItem.findFirst({
      where: { name: item.name, isComplimentary: false },
    });
    if (!existing) {
      await client.menuItem.create({
        data: {
          name: item.name,
          description: item.description,
          category: item.category as MenuCategory,
          subcategory: item.subcategory as MenuSubcategory,
          price: item.price,
          imageUrl: item.imageUrl,
          isComplimentary: false,
          isAvailable: true,
          displayOrder: item.displayOrder,
        },
      });
      count++;
    } else {
      // Actualizar precio e imagen si ya existe pero no tiene precio
      if (!existing.price) {
        await client.menuItem.update({
          where: { id: existing.id },
          data: { price: item.price, imageUrl: item.imageUrl, isComplimentary: false },
        });
        console.log(`Updated existing item: ${item.name}`);
      }
    }
  }

  console.log(`Seeded ${count} new adicionales items.`);
}

const isDirectExecution = process.argv[1]?.replace(/\\/g, '/').endsWith('/seed-adicionales.ts');

if (isDirectExecution) {
  seedAdicionales()
    .then(async () => {
      await prisma.$disconnect();
    })
    .catch(async (e) => {
      console.error(e);
      await prisma.$disconnect();
      process.exit(1);
    });
}
