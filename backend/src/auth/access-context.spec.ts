import type { Request } from 'express';
import { obtenerContextoDeAcceso } from './access-context.js';

function request(headers: Record<string, string>) {
  return { socket: { remoteAddress: '::ffff:192.0.2.8' }, headers,
    get: (name: string) => headers[name] } as unknown as Request;
}

describe('origen de los accesos', () => {
  afterEach(() => vi.unstubAllEnvs());
  it('usa el socket directo aunque el cliente envíe encabezados de proxy', () => {
    expect(obtenerContextoDeAcceso(request({ 'x-forwarded-for': '192.0.2.9', 'user-agent': 'Firefox' })))
      .toEqual({ clientIp: '192.0.2.8', browser: 'Firefox' });
  });
  it('solo acepta la IP anterior al salto cuando el BFF se autentica', () => {
    vi.stubEnv('AUDIT_PROXY_SECRET', 'secreto-de-prueba');
    const headers = { 'x-jararankhu-ip': '2001:db8::7' };
    expect(() => obtenerContextoDeAcceso(request(headers))).toThrow('Origen');
    expect(obtenerContextoDeAcceso(request({ ...headers, 'x-jararankhu-proxy': 'secreto-de-prueba' })))
      .toEqual({ clientIp: '2001:db8::7', browser: null });
  });
});
