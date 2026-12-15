import { isIP } from 'node:net';
import { TLSSocket } from 'node:tls';
import type { NextApiRequest, NextApiResponse } from 'next';
import { NextRequest } from 'next/server';
import { reenviarSolicitud } from './proxy-api';

export function rutaAcceso(accion: 'login' | 'logout') {
  return async (req: NextApiRequest, res: NextApiResponse) => {
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      return res.status(405).end();
    }
    // Las rutas Node permiten identificar al interlocutor TCP tanto en LAN como
    // detrás del túnel. Solo el conector configurado puede declarar otra IP.
    const par = req.socket.remoteAddress?.replace(/^::ffff:(?=\d+\.)/, '');
    const desdeTunel = !!par && par === process.env.AUDIT_CLOUDFLARE_PEER;
    const origen = desdeTunel ? req.headers['cf-connecting-ip'] : par;
    const ip = typeof origen === 'string' && isIP(origen) ? origen : undefined;
    const headers = new Headers();
    for (const nombre of ['cookie', 'content-type', 'user-agent', 'x-forwarded-proto']) {
      const valor = req.headers[nombre];
      if (typeof valor === 'string') headers.set(nombre, valor);
    }
    const protocolo = req.socket instanceof TLSSocket && req.socket.encrypted ? 'https' : 'http';
    const solicitud = new NextRequest(`${protocolo}://localhost/api/auth/${accion}`, {
      method: 'POST', headers,
      body: typeof req.body === 'string' ? req.body : JSON.stringify(req.body),
    });
    // El mismo proxy conserva la cookie HttpOnly y retira el JWT de la respuesta.
    const respuesta = await reenviarSolicitud(solicitud, { path: ['auth', accion] }, ip);
    respuesta.headers.forEach((valor, nombre) => res.setHeader(nombre, valor));
    res.status(respuesta.status).send(await respuesta.text());
  };
}
