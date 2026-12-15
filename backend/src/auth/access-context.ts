import { BadRequestException } from '@nestjs/common';
import { isIP } from 'node:net';
import type { Request } from 'express';

export function accessContext(req: Request) {
  let ip = req.socket.remoteAddress;
  // Una llamada directa usa su conexión TCP. Solo el BFF autenticado puede
  // transmitir una IP anterior al salto entre Next.js y NestJS.
  if (req.headers['x-jararankhu-ip'] !== undefined) {
    const secret = process.env.AUDIT_PROXY_SECRET;
    if (secret && req.headers['x-jararankhu-proxy'] !== secret) {
      throw new BadRequestException('Origen del registro de acceso inválido');
    }
    ip = secret ? req.get('x-jararankhu-ip') : undefined;
  }
  ip = ip?.replace(/^::ffff:(?=\d+\.)/, '');
  return {
    clientIp: ip && isIP(ip) ? ip : null,
    browser: req.get('user-agent')?.trim().slice(0, 1024) || null,
  };
}
