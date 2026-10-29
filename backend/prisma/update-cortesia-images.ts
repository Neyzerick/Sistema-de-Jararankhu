import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

const connectionString =
  process.env.DATABASE_URL ||
  'postgresql://postgres:postgres@localhost:5432/jararanco?schema=public';
const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

const IMG = (file: string) => `/img/menu/${file}`;

const cortesiaImages: Record<string, string> = {
  'Jararankhu': IMG('jararankhu_200ml.jpeg'),
  'Jailoncito': IMG('jailoncito_200ml.jpeg'),
  'Chiflado': IMG('chiflado_200ml.jpeg'),
  'Collita': IMG('collita_200ml.jpeg'),
  'Cambita': IMG('cambita_200ml.jpeg'),
  'Walaycho': IMG('walaycho_200ml.jpeg'),
  'Coladito': IMG('coladito_multifrutas_200ml.jpeg'),
  'Frappe - Capuchino': IMG('frappes_200ml.jpeg'),
  'Frappe - Fresa': IMG('frappes_200ml.jpeg'),
  'Frappe - Cocoa': IMG('frappes_200ml.jpeg'),
  'Frappe - Durazno': IMG('frappes_200ml.jpeg'),
  'Frappe - Piña': IMG('frappes_200ml.jpeg'),
  'Frappe - Sandía': IMG('frappes_200ml.jpeg'),
  'Café': IMG('cafe.jpeg'),
  'Té': IMG('te.jpeg'),
  'Infusión - Jamaica': IMG('mate.jpeg'),
  'Infusión - Manzanilla': IMG('mate.jpeg'),
  'Infusión - Coca': IMG('mate.jpeg'),
  'Infusión - Anís': IMG('mate.jpeg'),
  'Infusión - Trimate': IMG('mate.jpeg'),
};

async function main() {
  console.log('Actualizando imágenes de cortesía...');
  for (const [name, imageUrl] of Object.entries(cortesiaImages)) {
    const item = await prisma.menuItem.findFirst({ where: { name, isComplimentary: true } });
    if (item) {
      await prisma.menuItem.update({
        where: { id: item.id },
        data: { imageUrl },
      });
      console.log(`Updated image for ${name} -> ${imageUrl}`);
    }
  }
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
