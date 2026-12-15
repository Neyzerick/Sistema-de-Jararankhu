import { BadRequestException, HttpStatus, Injectable } from '@nestjs/common';
import { randomInt, randomUUID } from 'node:crypto';
import sharp from 'sharp';

const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ';
const CAPTCHA_TTL_MS = 5 * 60_000;
const MAX_PENDING_CHALLENGES = 4096;

@Injectable()
export class LoginCaptchaService {
  private readonly pending = new Map<string, { code: string; expiresAt: number }>();

  async create(replace?: string) {
    if (replace) this.pending.delete(replace);
    const digitPosition = randomInt(4);
    const code = Array.from({ length: 4 }, (_, position) =>
      position === digitPosition ? String(randomInt(2, 10)) : LETTERS[randomInt(LETTERS.length)],
    ).join('');
    const image = await this.renderImage(code);

    const now = Date.now();
    for (const [id, challenge] of this.pending) {
      if (challenge.expiresAt > now && this.pending.size < MAX_PENDING_CHALLENGES) break;
      this.pending.delete(id);
    }

    const id = randomUUID();
    this.pending.set(id, { code, expiresAt: now + CAPTCHA_TTL_MS });
    return { id, image };
  }

  private async renderImage(code: string) {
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

  verify(token: string) {
    const [id, answer, extra] = typeof token === 'string' ? token.split('.', 3) : [];
    const challenge = this.pending.get(id);
    this.pending.delete(id);

    if (!challenge || challenge.expiresAt <= Date.now() || extra !== undefined ||
      answer?.trim().toUpperCase() !== challenge.code) {
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        error: 'Bad Request',
        code: 'LOGIN_CAPTCHA_INVALID',
        message: 'El código de verificación es incorrecto o venció. Intenta nuevamente.',
      });
    }
  }
}
