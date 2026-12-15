/**
 * Base URL del proxy BFF (same-origin).
 * Las peticiones van a /api/... que el Route Handler de Next.js
 * reenvía al backend con la cookie HttpOnly `session_token`.
 */
const URL_BASE_API = '/api';

export class ErrorApi extends Error {
  constructor(
    mensaje: string,
    public readonly status: number,
    public readonly code?: string,
    public readonly retryAfterMs?: number,
  ) {
    super(mensaje);
    this.name = 'ApiError';
  }
}

export async function consultarApi<T = unknown>(
  rutaApi: string,
  opciones: RequestInit = {},
): Promise<T> {
  // Los formularios con archivos requieren que el navegador construya su encabezado multipart.
  const cabeceras: Record<string, string> = {
    ...(opciones.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
    ...(opciones.headers as Record<string, string>),
  };

  const url = rutaApi.startsWith('http') ? rutaApi : `${URL_BASE_API}${rutaApi}`;

  const respuesta = await fetch(url, {
    ...opciones,
    headers: cabeceras,
    credentials: 'include', // Enviar cookies HttpOnly automáticamente
  });

  // Centraliza la lectura de JSON y expone el código HTTP cuando la API responde con un error.
  const datos = await respuesta.json().catch(() => null);

  if (!respuesta.ok) {
    const mensajeError =
      datos?.message ||
      (Array.isArray(datos?.message) ? datos.message.join(', ') : 'Error en la petición');
    const codigo = typeof datos?.code === 'string' ? datos.code : undefined;
    const espera = datos?.retryAfterMs;
    const esperaValida = typeof espera === 'number' && Number.isFinite(espera) && espera >= 0;
    throw new ErrorApi(String(mensajeError), respuesta.status, codigo, esperaValida ? espera : undefined);
  }

  return datos as T;
}
