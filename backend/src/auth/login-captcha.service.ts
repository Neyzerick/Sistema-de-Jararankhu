import { BadRequestException, HttpStatus, Injectable } from '@nestjs/common';
import { randomInt, randomUUID } from 'node:crypto';
import sharp from 'sharp';

const LETRAS = 'ABCDEFGHJKMNPQRSTUVWXYZ';
const VIGENCIA_CAPTCHA_MS = 5 * 60_000;
const MAXIMO_RETOS_PENDIENTES = 4096;

@Injectable()
export class LoginCaptchaService {
  private readonly retosPendientes = new Map<string, { code: string; expiresAt: number }>();

  async crearReto(reemplazar?: string) {
    if (reemplazar) this.retosPendientes.delete(reemplazar);
    const posicionDigito = randomInt(4);
    const codigo = Array.from({ length: 4 }, (_, position) =>
      position === posicionDigito ? String(randomInt(2, 10)) : LETRAS[randomInt(LETRAS.length)],
    ).join('');
    const imagen = await this.generarImagen(codigo);

    const ahora = Date.now();
    for (const [id, reto] of this.retosPendientes) {
      if (reto.expiresAt > ahora && this.retosPendientes.size < MAXIMO_RETOS_PENDIENTES) break;
      this.retosPendientes.delete(id);
    }

    const id = randomUUID();
    this.retosPendientes.set(id, { code: codigo, expiresAt: ahora + VIGENCIA_CAPTCHA_MS });
    return { id, image: imagen };
  }

  private async generarImagen(code: string) {
    const baselineOffsets = [5, -3, 3, -4];
    const letters = Array.from(code, (character, position) => {
      const x = 26 + position * 39;
      const y = 45 + baselineOffsets[position] + randomInt(-2, 3);
      const angle = randomInt(-12, 13);
      const skew = randomInt(-15, 16);
      const height = randomInt(90, 116) / 100;
      return `<text transform="translate(${x} ${y}) rotate(${angle}) skewX(${skew}) scale(1 ${height})">${character}</text>`;
    }).join('');
    const lineStart = randomInt(27, 33);
    const lineEnd = randomInt(15, 23);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="170" height="65" viewBox="0 0 170 65">
      <defs>
        <linearGradient id="paper" x2="0" y2="1">
          <stop stop-color="#edf0f4"/>
          <stop offset="1" stop-color="#dce1e8"/>
        </linearGradient>
        <filter id="shadow"><feGaussianBlur stdDeviation="1.2"/></filter>
      </defs>
      <rect width="170" height="65" rx="8" fill="url(#paper)"/>
      <g font-family="sans-serif" font-size="38" font-weight="800" text-anchor="middle">
        <g fill="#192132" opacity="0.26" transform="translate(0.8 1.4)" filter="url(#shadow)">${letters}</g>
        <g fill="#182033">${letters}</g>
      </g>
      <path d="M8 ${lineStart} C40 ${lineStart - 14} 87 34 162 ${lineEnd}"
        fill="none" stroke="#3563a3" stroke-opacity="0.72" stroke-width="1.8" stroke-linecap="round"/>
    </svg>`;
    const png = await sharp(Buffer.from(svg), { density: 144 }).png().toBuffer();
    return `data:image/png;base64,${png.toString('base64')}`;
  }

  verificarReto(token: string) {
    const [id, respuesta, datoAdicional] = typeof token === 'string' ? token.split('.', 3) : [];
    const reto = this.retosPendientes.get(id);
    this.retosPendientes.delete(id);

    if (!reto || reto.expiresAt <= Date.now() || datoAdicional !== undefined ||
      respuesta?.trim().toUpperCase() !== reto.code) {
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        error: 'Bad Request',
        code: 'LOGIN_CAPTCHA_INVALID',
        message: 'El código de verificación es incorrecto o venció. Intenta nuevamente.',
      });
    }
  }
}
