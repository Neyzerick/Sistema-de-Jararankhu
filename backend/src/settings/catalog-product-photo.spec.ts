import { BadRequestException } from '@nestjs/common';
import sharp from 'sharp';
import { prepareProductPhoto } from './catalog-product-photo.js';

describe('Fotos del catálogo', () => {
  it('optimiza imágenes válidas y conserva la proporción', async () => {
    const buffer = await sharp({
      create: { width: 1600, height: 800, channels: 3, background: '#7030b0' },
    }).png().toBuffer();

    const photo = await prepareProductPhoto({ buffer });
    expect(photo?.url).toBe(`/api/public/menu/images/${photo?.id}`);
    const metadata = await sharp(photo!.content).metadata();
    expect(metadata).toMatchObject({ format: 'webp', width: 1200, height: 600 });
  });

  it('rechaza contenido inválido y formatos que no se admiten', async () => {
    const gif = await sharp({
      create: { width: 2, height: 2, channels: 3, background: '#7030b0' },
    }).gif().toBuffer();

    await expect(prepareProductPhoto({ buffer: Buffer.from('texto') })).rejects.toBeInstanceOf(BadRequestException);
    await expect(prepareProductPhoto({ buffer: gif })).rejects.toBeInstanceOf(BadRequestException);
  });
});
