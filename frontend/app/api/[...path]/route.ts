import { NextRequest, NextResponse } from 'next/server';

const URL_SERVIDOR = process.env.BACKEND_URL || 'http://127.0.0.1:3001';

/**
 * En la LAN el navegador llega por HTTP, por lo que una cookie `Secure` no se
 * conservaría. Cloudflare, en cambio, termina TLS y comunica el protocolo
 * original mediante `x-forwarded-proto`. La decisión se toma por solicitud,
 * así ambos accesos pueden coexistir en el mismo servidor.
 */
function esSolicitudSegura(solicitud: NextRequest): boolean {
  if (solicitud.nextUrl.protocol === 'https:') return true;

  return solicitud.headers.get('x-forwarded-proto')?.toLowerCase() === 'https';
}

/**
 * La cookie no define su propio reloj: toma la duración directamente del `exp`
 * firmado por el backend. Así no puede quedar desalineada del JWT.
 */
function obtenerVigenciaToken(tokenAcceso: string): number | null {
  try {
    const cuerpoSolicitud = tokenAcceso.split('.')[1];
    if (!cuerpoSolicitud) return null;

    const { exp } = JSON.parse(
      Buffer.from(cuerpoSolicitud, 'base64url').toString('utf8'),
    ) as { exp?: unknown };

    if (typeof exp !== 'number') return null;
    const segundosRestantes = Math.floor(exp - Date.now() / 1000);
    return segundosRestantes > 0 ? segundosRestantes : null;
  } catch {
    return null;
  }
}

function guardarCookieSesion(
  respuesta: NextResponse,
  tokenAcceso: string,
  segura: boolean,
) {
  const vigenciaMaxima = obtenerVigenciaToken(tokenAcceso);
  if (!vigenciaMaxima) {
    throw new Error('El backend devolvió un token de sesión sin vencimiento válido');
  }

  respuesta.cookies.set('session_token', tokenAcceso, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: vigenciaMaxima,
    secure: segura,
  });
}

function borrarCookieSesion(respuesta: NextResponse, segura: boolean) {
  respuesta.cookies.set('session_token', '', {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
    secure: segura,
  });
}

/**
 * BFF Proxy: Intercepta todas las peticiones /api/* del frontend,
 * lee la cookie HttpOnly `session_token` y reenvía al backend NestJS
 * con Authorization: Bearer. El token JWT nunca llega al JavaScript del navegador.
 */
async function reenviarSolicitud(solicitud: NextRequest, parametros: { path: string[] }) {
  const segmentosRuta = parametros.path;
  const rutaTexto = segmentosRuta.join('/');
  const rutaServidor = `/api/${rutaTexto}`;
  const busqueda = solicitud.nextUrl.search || '';
  const urlServidor = `${URL_SERVIDOR}${rutaServidor}${busqueda}`;
  const cookieSegura = esSolicitudSegura(solicitud);

  // Este endpoint solo es de uso interno del BFF. Exponer su respuesta al
  // navegador entregaría el JWT a JavaScript y anularía el uso de HttpOnly.
  if (rutaTexto === 'auth/refresh') {
    return NextResponse.json({ message: 'No encontrado' }, { status: 404 });
  }

  // Leer token desde cookie HttpOnly
  const tokenSesion = solicitud.cookies.get('session_token')?.value;
  const tipoCarga = solicitud.headers.get('content-type') ?? '';
  const esCargaDeCatalogo = tipoCarga.startsWith('multipart/form-data;') && (
    (rutaTexto === 'settings/catalog' && solicitud.method === 'POST') ||
    (/^settings\/catalog\/\d+$/.test(rutaTexto) && solicitud.method === 'PATCH')
  );

  if (esCargaDeCatalogo && !tokenSesion) {
    return NextResponse.json({ message: 'No autenticado' }, { status: 401 });
  }

  // El cliente llama a esta ruta únicamente tras actividad humana detectada
  // (clic, teclado, toque o desplazamiento). No se reenvía el JWT al navegador.
  // Así, los sondeos automáticos de pantallas operativas no alargan una sesión
  // abandonada.
  if (rutaTexto === 'auth/session-activity' && solicitud.method === 'POST') {
    if (!tokenSesion) {
      return NextResponse.json({ message: 'No autenticado' }, { status: 401 });
    }

    try {
      const respuestaRenovacion = await fetch(`${URL_SERVIDOR}/api/auth/refresh`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenSesion}`,
        },
      });
      const datosRenovacion = await respuestaRenovacion.json().catch(() => null);

      if (!respuestaRenovacion.ok || !datosRenovacion?.access_token) {
        return NextResponse.json(datosRenovacion, { status: respuestaRenovacion.status });
      }

      const respuesta = NextResponse.json({ message: 'Sesión renovada' });
      guardarCookieSesion(respuesta, datosRenovacion.access_token, cookieSegura);
      return respuesta;
    } catch {
      return NextResponse.json(
        { message: 'No se pudo renovar la sesión' },
        { status: 503 },
      );
    }
  }

  // Optimización: Si se solicita el perfil sin cookie de sesión, sabemos que no hay usuario activo.
  // Retornamos 401 directo para evitar peticiones de red innecesarias y ruidos de consola.
  if (rutaTexto === 'auth/profile' && !tokenSesion) {
    return NextResponse.json(
      { message: 'No autenticado' },
      { status: 401 },
    );
  }

  // Preparar headers para reenviar al backend
  const cabeceras: Record<string, string> = {
    'Content-Type': esCargaDeCatalogo ? tipoCarga : 'application/json',
  };

  if (tokenSesion) {
    cabeceras['Authorization'] = `Bearer ${tokenSesion}`;
  }

  // Construir opciones de fetch hacia el backend
  const opcionesSolicitud: RequestInit & { duplex?: 'half' } = {
    method: solicitud.method,
    headers: cabeceras,
    // Los estados de pedidos/cocina son operativos y no deben reutilizar una
    // respuesta anterior: un borrador nunca puede verse como enviado.
    cache: 'no-store',
  };

  // Incluir body para métodos que lo soportan
  if (esCargaDeCatalogo) {
    opcionesSolicitud.body = solicitud.body;
    opcionesSolicitud.duplex = 'half';
  } else if (['POST', 'PUT', 'PATCH'].includes(solicitud.method)) {
    try {
      const cuerpo = await solicitud.text();
      if (cuerpo) {
        opcionesSolicitud.body = cuerpo;
      }
    } catch {
      // Sin body
    }
  }

  // Reenviar al backend con captura robusta de errores de red (ej. backend apagado)
  let respuestaServidor: Response;
  try {
    respuestaServidor = await fetch(urlServidor, opcionesSolicitud);
  } catch (error: unknown) {
    if (rutaTexto === 'auth/logout' && solicitud.method === 'POST') {
      const respuesta = NextResponse.json({ message: 'Sesión cerrada exitosamente' });
      borrarCookieSesion(respuesta, cookieSegura);
      return respuesta;
    }
    const detalleError = error as { cause?: { code?: string }; message?: string };
    const esConexionRechazada =
      detalleError?.cause?.code === 'ECONNREFUSED' ||
      detalleError?.message?.includes('fetch failed');

    if (esConexionRechazada) {
      return NextResponse.json(
        {
          message:
            'No se pudo conectar con el servidor backend (puerto 3001). Asegúrate de que el backend esté ejecutándose.',
        },
        { status: 503 },
      );
    }

    return NextResponse.json(
      { message: detalleError?.message || 'Error de comunicación con el backend' },
      { status: 502 },
    );
  }

  const tipoContenido = respuestaServidor.headers.get('content-type') || '';
  if (rutaTexto.startsWith('public/menu/images/') && tipoContenido === 'image/webp') {
    return new NextResponse(respuestaServidor.body, {
      status: respuestaServidor.status,
      headers: {
        'Content-Type': tipoContenido,
        'Cache-Control': respuestaServidor.headers.get('cache-control') ?? 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }
  const esBinario = tipoContenido.includes('application/pdf') ||
    tipoContenido.includes('application/vnd.openxmlformats-officedocument');

  if (esBinario) {
    const respuesta = new NextResponse(await respuestaServidor.arrayBuffer(), {
      status: respuestaServidor.status,
      headers: {
        'Content-Type': tipoContenido,
        'Content-Disposition': respuestaServidor.headers.get('content-disposition') || 'attachment',
      },
    });
    return respuesta;
  }

  const datos = await respuestaServidor.json().catch(() => null);

  // ─── Caso especial: Login exitoso ───
  if (
    rutaTexto === 'auth/login' &&
    solicitud.method === 'POST' &&
    respuestaServidor.ok &&
    datos?.access_token
  ) {
    // Extraer el token del body, NO enviarlo al navegador
    const { access_token, ...datosPublicos } = datos;

    const respuesta = NextResponse.json(datosPublicos, { status: respuestaServidor.status });

    // Establecer cookie HttpOnly con la misma vigencia que el JWT firmado.
    try {
      guardarCookieSesion(respuesta, access_token, cookieSegura);
    } catch {
      return NextResponse.json(
        { message: 'No se pudo establecer una sesión válida' },
        { status: 502 },
      );
    }

    return respuesta;
  }

  // ─── Caso especial: Logout ───
  if (
    rutaTexto === 'auth/logout' &&
    solicitud.method === 'POST'
  ) {
    const respuesta = NextResponse.json(datos ?? { message: 'Sesión cerrada exitosamente' });
    borrarCookieSesion(respuesta, cookieSegura);
    return respuesta;
  }

  // ─── Caso general: Reenviar respuesta tal cual ───
  const respuesta = NextResponse.json(datos, { status: respuestaServidor.status });

  return respuesta;
}


export async function GET(
  solicitud: NextRequest,
  { params: parametros }: { params: Promise<{ path: string[] }> },
) {
  return reenviarSolicitud(solicitud, await parametros);
}

export async function POST(
  solicitud: NextRequest,
  { params: parametros }: { params: Promise<{ path: string[] }> },
) {
  return reenviarSolicitud(solicitud, await parametros);
}

export async function PUT(
  solicitud: NextRequest,
  { params: parametros }: { params: Promise<{ path: string[] }> },
) {
  return reenviarSolicitud(solicitud, await parametros);
}

export async function PATCH(
  solicitud: NextRequest,
  { params: parametros }: { params: Promise<{ path: string[] }> },
) {
  return reenviarSolicitud(solicitud, await parametros);
}

export async function DELETE(
  solicitud: NextRequest,
  { params: parametros }: { params: Promise<{ path: string[] }> },
) {
  return reenviarSolicitud(solicitud, await parametros);
}
