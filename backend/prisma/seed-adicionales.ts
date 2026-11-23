import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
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
  // ── 1. Cócteles ──
  {
    name: 'JACH\'A JARARANKHU',
    description: 'Cóctel sin alcohol 500ml',
    category: 'COCTEL_SIN_ALCOHOL',
    price: 10,
    imageUrl: IMG('jararankhu_500ml.jpeg'),
    additionalOrder: 100,
  },
  {
    name: 'JACH\'A JAILONCITO (Yungueñito)',
    description: 'Cóctel sin alcohol 500ml',
    category: 'COCTEL_SIN_ALCOHOL',
    price: 10,
    imageUrl: IMG('jailoncito_500ml.jpeg'),
    additionalOrder: 101,
  },
  {
    name: 'JACH\'A CHIFLADO (Chuflay)',
    description: 'Cóctel sin alcohol 500ml',
    category: 'COCTEL_SIN_ALCOHOL',
    price: 10,
    imageUrl: IMG('chiflado_500ml.jpeg'),
    additionalOrder: 102,
  },
  {
    name: 'SEQUITO (Mojito)',
    description: 'Mojito sin alcohol con hierbabuena, granadina y vodka de frambuesa, 500ml',
    category: 'COCTEL_SIN_ALCOHOL',
    price: 12,
    imageUrl: IMG('sequito_500ml.jpeg'),
    additionalOrder: 103,
  },

  // ── 2. Frappés 200ml ──
  {
    name: 'Frappé - Fresa',
    description: 'Frappé sabor Fresa 200ml',
    category: 'FRAPPE',
    price: 5,
    imageUrl: IMG('frappes_200ml.jpeg'),
    additionalOrder: 200,
  },
  {
    name: 'Frappé - Piña',
    description: 'Frappé sabor Piña 200ml',
    category: 'FRAPPE',
    price: 5,
    imageUrl: IMG('frappes_200ml.jpeg'),
    additionalOrder: 201,
  },
  {
    name: 'Frappé - Durazno',
    description: 'Frappé sabor Durazno 200ml',
    category: 'FRAPPE',
    price: 5,
    imageUrl: IMG('frappes_200ml.jpeg'),
    additionalOrder: 202,
  },
  {
    name: 'Frappé - Capuchino',
    description: 'Frappé sabor Capuchino 200ml',
    category: 'FRAPPE',
    price: 5,
    imageUrl: IMG('frappes_200ml.jpeg'),
    additionalOrder: 203,
  },
  {
    name: 'Frappé - Chocolate',
    description: 'Frappé sabor Chocolate 200ml',
    category: 'FRAPPE',
    price: 5,
    imageUrl: IMG('frappes_200ml.jpeg'),
    additionalOrder: 204,
  },

  // ── 2. Frappés JACH'A 500ml ──
  {
    name: 'Frappé JACH\'A - Fresa',
    description: 'Frappé grande sabor Fresa 500ml',
    category: 'FRAPPE',
    price: 10,
    imageUrl: IMG('frappes_500ml.jpeg'),
    additionalOrder: 210,
  },
  {
    name: 'Frappé JACH\'A - Durazno',
    description: 'Frappé grande sabor Durazno 500ml',
    category: 'FRAPPE',
    price: 10,
    imageUrl: IMG('frappes_500ml.jpeg'),
    additionalOrder: 211,
  },
  {
    name: 'Frappé JACH\'A - Piña',
    description: 'Frappé grande sabor Piña 500ml',
    category: 'FRAPPE',
    price: 10,
    imageUrl: IMG('frappes_500ml.jpeg'),
    additionalOrder: 212,
  },
  {
    name: 'Frappé JACH\'A - Sandía',
    description: 'Frappé grande sabor Sandía 500ml',
    category: 'FRAPPE',
    price: 10,
    imageUrl: IMG('frappes_500ml.jpeg'),
    additionalOrder: 213,
  },
  {
    name: 'Frappé JACH\'A - Capuchino',
    description: 'Frappé grande sabor Capuchino 500ml',
    category: 'FRAPPE',
    price: 10,
    imageUrl: IMG('frappes_500ml.jpeg'),
    additionalOrder: 214,
  },
  {
    name: 'Frappé JACH\'A - Chocolate',
    description: 'Frappé grande sabor Chocolate 500ml',
    category: 'FRAPPE',
    price: 10,
    imageUrl: IMG('frappes_500ml.jpeg'),
    additionalOrder: 215,
  },

  // ── 3. Licuados 200ml ──
  {
    name: 'Licuado - Fresa',
    description: 'Licuado de Fresa 200ml',
    category: 'LICUADO',
    price: 6,
    imageUrl: IMG('licuados_200ml.jpeg'),
    additionalOrder: 300,
  },
  {
    name: 'Licuado - Piña',
    description: 'Licuado de Piña 200ml',
    category: 'LICUADO',
    price: 6,
    imageUrl: IMG('licuados_200ml.jpeg'),
    additionalOrder: 301,
  },
  {
    name: 'Licuado - Banana',
    description: 'Licuado de Banana 200ml',
    category: 'LICUADO',
    price: 6,
    imageUrl: IMG('licuados_200ml.jpeg'),
    additionalOrder: 302,
  },
  {
    name: 'Licuado - Durazno',
    description: 'Licuado de Durazno 200ml',
    category: 'LICUADO',
    price: 6,
    imageUrl: IMG('licuados_200ml.jpeg'),
    additionalOrder: 303,
  },

  // ── 3. Licuados 500ml ──
  {
    name: 'Licuado JACH\'A - Fresa',
    description: 'Licuado de Fresa 500ml',
    category: 'LICUADO',
    price: 12,
    imageUrl: IMG('licuados_500ml.jpeg'),
    additionalOrder: 310,
  },
  {
    name: 'Licuado JACH\'A - Piña',
    description: 'Licuado de Piña 500ml',
    category: 'LICUADO',
    price: 12,
    imageUrl: IMG('licuados_500ml.jpeg'),
    additionalOrder: 311,
  },
  {
    name: 'Licuado JACH\'A - Banana',
    description: 'Licuado de Banana 500ml',
    category: 'LICUADO',
    price: 12,
    imageUrl: IMG('licuados_500ml.jpeg'),
    additionalOrder: 312,
  },
  {
    name: 'Licuado JACH\'A - Durazno',
    description: 'Licuado de Durazno 500ml',
    category: 'LICUADO',
    price: 12,
    imageUrl: IMG('licuados_500ml.jpeg'),
    additionalOrder: 313,
  },

  // ── 4. Bebidas calientes ──
  {
    name: 'Té (Canela y Clavo)',
    description: 'Té caliente con canela y clavo de olor',
    category: 'BEBIDA_CALIENTE_ADICIONAL',
    price: 3,
    imageUrl: IMG('te.jpeg'),
    additionalOrder: 400,
  },
  {
    name: 'Mate - Jamaica',
    description: 'Infusión de Jamaica',
    category: 'BEBIDA_CALIENTE_ADICIONAL',
    price: 3,
    imageUrl: IMG('mate.jpeg'),
    additionalOrder: 401,
  },
  {
    name: 'Mate - Manzanilla',
    description: 'Infusión de Manzanilla',
    category: 'BEBIDA_CALIENTE_ADICIONAL',
    price: 3,
    imageUrl: IMG('mate.jpeg'),
    additionalOrder: 402,
  },
  {
    name: 'Mate - Coca',
    description: 'Infusión de Hoja de Coca',
    category: 'BEBIDA_CALIENTE_ADICIONAL',
    price: 3,
    imageUrl: IMG('mate.jpeg'),
    additionalOrder: 403,
  },
  {
    name: 'Mate - Anís',
    description: 'Infusión de Anís',
    category: 'BEBIDA_CALIENTE_ADICIONAL',
    price: 3,
    imageUrl: IMG('mate.jpeg'),
    additionalOrder: 404,
  },
  {
    name: 'Mate - Trimate',
    description: 'Infusión Trimate (mezcla de hierbas)',
    category: 'BEBIDA_CALIENTE_ADICIONAL',
    price: 3,
    imageUrl: IMG('mate.jpeg'),
    additionalOrder: 405,
  },
  {
    name: 'Café',
    description: 'Café caliente, con o sin limón',
    category: 'BEBIDA_CALIENTE_ADICIONAL',
    price: 5,
    imageUrl: IMG('cafe.jpeg'),
    additionalOrder: 410,
  },
  {
    name: 'Café Nube',
    description: 'Café batido y cremoso, con una textura suave y reconfortante',
    category: 'BEBIDA_CALIENTE_ADICIONAL',
    price: 6,
    imageUrl: IMG('cafe_nube.jpeg'),
    additionalOrder: 411,
  },
  {
    name: 'Capuchino',
    description: 'Café con leche, de textura suave y cremosa',
    category: 'BEBIDA_CALIENTE_ADICIONAL',
    price: 7,
    imageUrl: IMG('capuchino.jpeg'),
    additionalOrder: 412,
  },

  // ── 5. Bebidas embotelladas ──
  {
    name: 'Gaseosa 300ml',
    description: 'Gaseosa 300ml',
    category: 'BEBIDA_EMBOTELLADA',
    price: 3.5,
    imageUrl: IMG('gaseosas_300ml.jpeg'),
    additionalOrder: 500,
  },
  {
    name: 'Gaseosa 500ml',
    description: 'Gaseosa 500ml',
    category: 'BEBIDA_EMBOTELLADA',
    price: 6,
    imageUrl: IMG('gaseosas_500ml.jpeg'),
    additionalOrder: 501,
  },
  {
    name: 'Fanta Misterio',
    description: 'Fanta Misterio',
    category: 'BEBIDA_EMBOTELLADA',
    price: 6,
    imageUrl: IMG('fanta_misterio.jpeg'),
    additionalOrder: 502,
  },
  {
    name: 'Agua Vital 600ml',
    description: 'Agua mineral Vital 600ml',
    category: 'BEBIDA_EMBOTELLADA',
    price: 4.5,
    imageUrl: IMG('agua_vital_600ml.jpeg'),
    additionalOrder: 503,
  },
  {
    name: 'Cascaditas - Piña',
    description: 'Cascaditas sabor Piña 330ml',
    category: 'BEBIDA_EMBOTELLADA',
    price: 3.5,
    imageUrl: IMG('cascaditas_330ml.jpeg'),
    additionalOrder: 510,
  },
  {
    name: 'Cascaditas - Mandarina',
    description: 'Cascaditas sabor Mandarina 330ml',
    category: 'BEBIDA_EMBOTELLADA',
    price: 3.5,
    imageUrl: IMG('cascaditas_330ml.jpeg'),
    additionalOrder: 511,
  },
  {
    name: 'Cascaditas - Pomelo',
    description: 'Cascaditas sabor Pomelo 330ml',
    category: 'BEBIDA_EMBOTELLADA',
    price: 3.5,
    imageUrl: IMG('cascaditas_330ml.jpeg'),
    additionalOrder: 512,
  },
  {
    name: 'Cascaditas - Durazno',
    description: 'Cascaditas sabor Durazno 330ml',
    category: 'BEBIDA_EMBOTELLADA',
    price: 3.5,
    imageUrl: IMG('cascaditas_330ml.jpeg'),
    additionalOrder: 513,
  },
  {
    name: 'Cascada - Fresa (2L + hielera)',
    description: 'Cascada sabor Fresa 2 litros, incluye hielera',
    category: 'BEBIDA_EMBOTELLADA',
    price: 12,
    imageUrl: IMG('cascada_2lt.jpeg'),
    additionalOrder: 520,
  },
  {
    name: 'Cascada - Pomelo (2L + hielera)',
    description: 'Cascada sabor Pomelo 2 litros, incluye hielera',
    category: 'BEBIDA_EMBOTELLADA',
    price: 12,
    imageUrl: IMG('cascada_2lt.jpeg'),
    additionalOrder: 521,
  },
  {
    name: 'Cascada - Piña (2L + hielera)',
    description: 'Cascada sabor Piña 2 litros, incluye hielera',
    category: 'BEBIDA_EMBOTELLADA',
    price: 12,
    imageUrl: IMG('cascada_2lt.jpeg'),
    additionalOrder: 522,
  },
  {
    name: 'Monster',
    description: 'Bebida energizante Monster',
    category: 'BEBIDA_EMBOTELLADA',
    price: 21,
    imageUrl: IMG('monster.jpeg'),
    additionalOrder: 530,
  },

  // ── 6. Sándwiches ──
  {
    name: 'Sándwich Napolitano',
    description: 'Sándwich con el sabor de la pizza napolitana',
    category: 'SANDWICH',
    price: 6,
    imageUrl: null, // TODO: agregar imagen de sándwich napolitano
    additionalOrder: 600,
  },
  {
    name: 'Sándwich Porky',
    description: 'Sándwich crujiente sabor costillas de cerdo con salsa barbacoa y papas fritas',
    category: 'SANDWICH',
    price: 6,
    imageUrl: null, // TODO: agregar imagen de sándwich porky
    additionalOrder: 601,
  },
  {
    name: 'Sándwich Hawaiano',
    description: 'Sándwich hawaiano con sabores dulces y tropicales',
    category: 'SANDWICH',
    price: 6,
    imageUrl: null, // TODO: agregar imagen de sándwich hawaiano
    additionalOrder: 602,
  },
  {
    name: 'Combo Sándwich TRIO',
    description: 'Tres sándwiches: 1 napolitano + 1 porky + 1 hawaiano',
    category: 'SANDWICH',
    price: 15,
    imageUrl: IMG('combo_sandwich_trio.jpeg'),
    additionalOrder: 610,
  },

  // ── 7. Comida rápida ──
  {
    name: 'Máximo Ramen',
    description: 'Ramen Máximo',
    category: 'COMIDA_RAPIDA',
    price: 13,
    imageUrl: IMG('maximo_ramen.jpeg'),
    additionalOrder: 700,
  },
  {
    name: 'Cup Noodles - Carne de res',
    description: 'Cup Noodles sabor Carne de res',
    category: 'COMIDA_RAPIDA',
    price: 15,
    imageUrl: IMG('cup_noodles.jpeg'),
    additionalOrder: 701,
  },
  {
    name: 'Cup Noodles - Boloñesa',
    description: 'Cup Noodles sabor Boloñesa',
    category: 'COMIDA_RAPIDA',
    price: 15,
    imageUrl: IMG('cup_noodles.jpeg'),
    additionalOrder: 702,
  },
  {
    name: 'Cup Noodles - Cheddar',
    description: 'Cup Noodles sabor Cheddar',
    category: 'COMIDA_RAPIDA',
    price: 15,
    imageUrl: IMG('cup_noodles.jpeg'),
    additionalOrder: 703,
  },
  {
    name: 'Cup Noodles - Verduras',
    description: 'Cup Noodles sabor Verduras',
    category: 'COMIDA_RAPIDA',
    price: 15,
    imageUrl: IMG('cup_noodles.jpeg'),
    additionalOrder: 704,
  },
  {
    name: 'Maruchan',
    description: 'Maruchan',
    category: 'COMIDA_RAPIDA',
    price: 18,
    imageUrl: IMG('maruchan.jpeg'),
    additionalOrder: 710,
  },

  // ── 8. Snacks ──
  {
    name: 'Selección Dr. Picks',
    description: 'Conitos de tocino, conitos de queso nacho, Pickesos (palitos) y Pizza Nacho',
    category: 'SNACK',
    price: 23,
    imageUrl: IMG('dr_picks.jpeg'),
    additionalOrder: 800,
  },
  {
    name: 'Bandeja de galletas',
    description: 'Surtido de galletas en bandeja',
    category: 'SNACK',
    price: 12,
    imageUrl: IMG('bandeja_galletas.jpeg'),
    additionalOrder: 801,
  },
  {
    name: 'PiPoCas Chocolate (Palomitas)',
    description: 'Palomitas PiPoCas sabor Chocolate',
    category: 'SNACK',
    price: 2.5,
    imageUrl: IMG('pipocas_chocolate.jpeg'),
    additionalOrder: 802,
  },
  {
    name: 'PiPoSal Chocolate',
    description: 'PiPoSal sabor Chocolate',
    category: 'SNACK',
    price: 2,
    imageUrl: IMG('piposal_chocolate.jpeg'),
    additionalOrder: 803,
  },
  {
    name: 'Piposal',
    description: 'Piposal',
    category: 'SNACK',
    price: 1.5,
    imageUrl: null, // TODO: agregar imagen de piposal
    additionalOrder: 804,
  },
  {
    name: 'Kilate',
    description: 'Kilate',
    category: 'SNACK',
    price: 2,
    imageUrl: IMG('kilate.jpeg'),
    additionalOrder: 805,
  },
  {
    name: 'Oreo',
    description: 'Galletas Oreo',
    category: 'SNACK',
    price: 3.5,
    imageUrl: IMG('oreo.jpeg'),
    additionalOrder: 806,
  },
  {
    name: 'Chips Ahoy!',
    description: 'Galletas Chips Ahoy!',
    category: 'SNACK',
    price: 5,
    imageUrl: IMG('chips_ahoy.jpeg'),
    additionalOrder: 807,
  },
  {
    name: 'Bacon',
    description: 'Snack de Bacon',
    category: 'SNACK',
    price: 2.5,
    imageUrl: IMG('bacon.jpeg'),
    additionalOrder: 808,
  },
  {
    name: 'Cremita Chocolike',
    description: 'Cremita Chocolike',
    category: 'SNACK',
    price: 2,
    imageUrl: IMG('cremita_chocolike.jpeg'),
    additionalOrder: 809,
  },

  // ── 9. Snacks líquidos ──
  {
    name: 'Yeli - Piña',
    description: 'Yeli sabor Piña',
    category: 'SNACK_LIQUIDO',
    price: 2,
    imageUrl: IMG('yeli.jpeg'),
    additionalOrder: 900,
  },
  {
    name: 'Yeli - Cereza',
    description: 'Yeli sabor Cereza',
    category: 'SNACK_LIQUIDO',
    price: 2,
    imageUrl: IMG('yeli.jpeg'),
    additionalOrder: 901,
  },
  {
    name: 'Yeli - Frutilla',
    description: 'Yeli sabor Frutilla',
    category: 'SNACK_LIQUIDO',
    price: 2,
    imageUrl: IMG('yeli.jpeg'),
    additionalOrder: 902,
  },
  {
    name: 'Yeli - Frambuesa',
    description: 'Yeli sabor Frambuesa',
    category: 'SNACK_LIQUIDO',
    price: 2,
    imageUrl: IMG('yeli.jpeg'),
    additionalOrder: 903,
  },
  {
    name: 'Batido de Yogur',
    description: 'Batido de yogur',
    category: 'SNACK_LIQUIDO',
    price: 2.5,
    imageUrl: IMG('batido_de_yogur.jpeg'),
    additionalOrder: 910,
  },
  {
    name: 'Yogur Griego - Durazno',
    description: 'Yogur griego sabor Durazno',
    category: 'SNACK_LIQUIDO',
    price: 6.5,
    imageUrl: IMG('yogurt_griego.jpeg'),
    additionalOrder: 911,
  },
  {
    name: 'Yogur Griego - Frutilla',
    description: 'Yogur griego sabor Frutilla',
    category: 'SNACK_LIQUIDO',
    price: 6.5,
    imageUrl: IMG('yogurt_griego.jpeg'),
    additionalOrder: 912,
  },
];

export async function seedAdicionales(client: PrismaClient = prisma) {
  console.log('Seeding adicionales menu items...');

  let count = 0;
  for (const item of adicionales) {
    const existing = await client.menuItem.findFirst({
      where: { name: item.name, isAdditional: true },
    });
    if (!existing) {
      await client.menuItem.create({
        data: {
          name: item.name,
          description: item.description,
          category: item.category,
          price: item.price,
          imageUrl: item.imageUrl,
          isComplimentary: false,
          isAdditional: true,
          isAvailable: true,
          additionalOrder: item.additionalOrder,
        },
      });
      count++;
    } else {
      // Actualizar precio e imagen si ya existe pero no tiene precio
      if (!existing.price) {
        await client.menuItem.update({
          where: { id: existing.id },
          data: { price: item.price, imageUrl: item.imageUrl },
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
