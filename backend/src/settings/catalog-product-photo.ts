import { randomUUID } from 'node:crypto';
import {
  applyDecorators,
  BadRequestException,
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import sharp from 'sharp';

const MAX_BYTES = 5 * 1024 * 1024;
const formats = new Set(['jpeg', 'png', 'webp']);

export interface CatalogImageFile {
  buffer: Buffer;
}

@Injectable()
class CatalogMultipartBody implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler) {
    const request = context.switchToHttp().getRequest<{
      is: (type: string) => string | false | null;
      body: unknown;
    }>();
    if (request.is('multipart/form-data')) {
      const { product } = (request.body ?? {}) as { product?: unknown };
      try {
        if (typeof product !== 'string') throw new Error();
        const data: unknown = JSON.parse(product);
        if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error();
        request.body = data;
      } catch {
        throw new BadRequestException('Los datos del producto no son válidos');
      }
    }
    return next.handle();
  }
}

export function CatalogPhotoUpload() {
  return applyDecorators(UseInterceptors(
    FileInterceptor('image', { limits: { files: 1, fileSize: MAX_BYTES, fields: 1, fieldSize: 64 * 1024 } }),
    CatalogMultipartBody,
  ));
}

export async function prepareProductPhoto(file?: CatalogImageFile) {
  if (!file) return undefined;

  let content: Buffer;
  try {
    const image = sharp(file.buffer, { limitInputPixels: 32_000_000 });
    const { format } = await image.metadata();
    if (!format || !formats.has(format)) throw new Error();
    content = await image.rotate().resize(1200, 1200, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 82 }).toBuffer();
  } catch {
    throw new BadRequestException('Elige una foto JPG, PNG o WebP válida de hasta 32 megapíxeles');
  }

  const id = randomUUID();
  return { id, content: new Uint8Array(content), url: `/api/public/menu/images/${id}` };
}
