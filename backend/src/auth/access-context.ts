import { BadRequestException } from '@nestjs/common';
import { isIP } from 'node:net';
import type { Request } from 'express';

export function obtenerContextoDeAcceso(peticion: Request) {
  let ip = peticion.socket.remoteAddress;
  // Una llamada directa usa su conexión TCP. Solo el BFF autenticado puede
  // transmitir una IP anterior al salto entre Next.js y NestJS.
  if (peticion.headers['x-jararankhu-ip'] !== undefined) {
    const secretoDelProxy = process.env.AUDIT_PROXY_SECRET;
    if (secretoDelProxy && peticion.headers['x-jararankhu-proxy'] !== secretoDelProxy) {
      throw new BadRequestException('Origen del registro de acceso inválido');
    }
    ip = secretoDelProxy ? peticion.get('x-jararankhu-ip') : undefined;
  }
  ip = ip?.replace(/^::ffff:(?=\d+\.)/, '');
  return {
    clientIp: ip && isIP(ip) ? ip : null,
    browser: peticion.get('user-agent')?.trim().slice(0, 1024) || null,
  };
}
