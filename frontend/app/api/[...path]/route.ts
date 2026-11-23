import { NextRequest, NextResponse } from 'next/server';

const BACKEND_URL = process.env.BACKEND_URL || 'http://127.0.0.1:3001';

/**
 * En la LAN el navegador llega por HTTP, por lo que una cookie `Secure` no se
 * conservaría. Cloudflare, en cambio, termina TLS y comunica el protocolo
 * original mediante `x-forwarded-proto`. La decisión se toma por solicitud,
 * así ambos accesos pueden coexistir en el mismo servidor.
 */
function isSecureRequest(request: NextRequest): boolean {
  if (request.nextUrl.protocol === 'https:') return true;

  return request.headers.get('x-forwarded-proto')?.toLowerCase() === 'https';
}

/**
 * La cookie no define su propio reloj: toma la duración directamente del `exp`
 * firmado por el backend. Así no puede quedar desalineada del JWT.
 */
function getTokenMaxAge(accessToken: string): number | null {
  try {
    const payload = accessToken.split('.')[1];
    if (!payload) return null;

    const { exp } = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8'),
    ) as { exp?: unknown };

    if (typeof exp !== 'number') return null;
    const remainingSeconds = Math.floor(exp - Date.now() / 1000);
    return remainingSeconds > 0 ? remainingSeconds : null;
  } catch {
    return null;
  }
}

function setSessionCookie(
  response: NextResponse,
  accessToken: string,
  secure: boolean,
) {
  const maxAge = getTokenMaxAge(accessToken);
  if (!maxAge) {
    throw new Error('El backend devolvió un token de sesión sin vencimiento válido');
  }

  response.cookies.set('session_token', accessToken, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge,
    secure,
  });
}

function clearSessionCookie(response: NextResponse, secure: boolean) {
  response.cookies.set('session_token', '', {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
    secure,
  });
}

/**
 * BFF Proxy: Intercepta todas las peticiones /api/* del frontend,
 * lee la cookie HttpOnly `session_token` y reenvía al backend NestJS
 * con Authorization: Bearer. El token JWT nunca llega al JavaScript del navegador.
 */
async function proxyRequest(request: NextRequest, params: { path: string[] }) {
  const pathSegments = params.path;
  const pathString = pathSegments.join('/');
  const backendPath = `/api/${pathString}`;
  const search = request.nextUrl.search || '';
  const backendUrl = `${BACKEND_URL}${backendPath}${search}`;
  const secureCookie = isSecureRequest(request);

  // Este endpoint solo es de uso interno del BFF. Exponer su respuesta al
  // navegador entregaría el JWT a JavaScript y anularía el uso de HttpOnly.
  if (pathString === 'auth/refresh') {
    return NextResponse.json({ message: 'No encontrado' }, { status: 404 });
  }

  // Leer token desde cookie HttpOnly
  const sessionToken = request.cookies.get('session_token')?.value;
  const uploadType = request.headers.get('content-type') ?? '';
  const isCatalogUpload = uploadType.startsWith('multipart/form-data;') && (
    (pathString === 'settings/catalog' && request.method === 'POST') ||
    (/^settings\/catalog\/\d+$/.test(pathString) && request.method === 'PATCH')
  );

  if (isCatalogUpload && !sessionToken) {
    return NextResponse.json({ message: 'No autenticado' }, { status: 401 });
  }

  // El cliente llama a esta ruta únicamente tras actividad humana detectada
  // (clic, teclado, toque o desplazamiento). No se reenvía el JWT al navegador.
  // Así, los sondeos automáticos de pantallas operativas no alargan una sesión
  // abandonada.
  if (pathString === 'auth/session-activity' && request.method === 'POST') {
    if (!sessionToken) {
      return NextResponse.json({ message: 'No autenticado' }, { status: 401 });
    }

    try {
      const refreshResponse = await fetch(`${BACKEND_URL}/api/auth/refresh`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionToken}`,
        },
      });
      const refreshData = await refreshResponse.json().catch(() => null);

      if (!refreshResponse.ok || !refreshData?.access_token) {
        return NextResponse.json(refreshData, { status: refreshResponse.status });
      }

      const response = NextResponse.json({ message: 'Sesión renovada' });
      setSessionCookie(response, refreshData.access_token, secureCookie);
      return response;
    } catch {
      return NextResponse.json(
        { message: 'No se pudo renovar la sesión' },
        { status: 503 },
      );
    }
  }

  // Optimización: Si se solicita el perfil sin cookie de sesión, sabemos que no hay usuario activo.
  // Retornamos 401 directo para evitar peticiones de red innecesarias y ruidos de consola.
  if (pathString === 'auth/profile' && !sessionToken) {
    return NextResponse.json(
      { message: 'No autenticado' },
      { status: 401 },
    );
  }

  // Preparar headers para reenviar al backend
  const headers: Record<string, string> = {
    'Content-Type': isCatalogUpload ? uploadType : 'application/json',
  };

  if (sessionToken) {
    headers['Authorization'] = `Bearer ${sessionToken}`;
  }

  // Construir opciones de fetch hacia el backend
  const fetchOptions: RequestInit & { duplex?: 'half' } = {
    method: request.method,
    headers,
    // Los estados de pedidos/cocina son operativos y no deben reutilizar una
    // respuesta anterior: un borrador nunca puede verse como enviado.
    cache: 'no-store',
  };

  // Incluir body para métodos que lo soportan
  if (isCatalogUpload) {
    fetchOptions.body = request.body;
    fetchOptions.duplex = 'half';
  } else if (['POST', 'PUT', 'PATCH'].includes(request.method)) {
    try {
      const body = await request.text();
      if (body) {
        fetchOptions.body = body;
      }
    } catch {
      // Sin body
    }
  }

  // Reenviar al backend con captura robusta de errores de red (ej. backend apagado)
  let backendResponse: Response;
  try {
    backendResponse = await fetch(backendUrl, fetchOptions);
  } catch (error: unknown) {
    if (pathString === 'auth/logout' && request.method === 'POST') {
      const response = NextResponse.json({ message: 'Sesión cerrada exitosamente' });
      clearSessionCookie(response, secureCookie);
      return response;
    }
    const errorObj = error as { cause?: { code?: string }; message?: string };
    const isConnRefused =
      errorObj?.cause?.code === 'ECONNREFUSED' ||
      errorObj?.message?.includes('fetch failed');

    if (isConnRefused) {
      return NextResponse.json(
        {
          message:
            'No se pudo conectar con el servidor backend (puerto 3001). Asegúrate de que el backend esté ejecutándose.',
        },
        { status: 503 },
      );
    }

    return NextResponse.json(
      { message: errorObj?.message || 'Error de comunicación con el backend' },
      { status: 502 },
    );
  }

  const contentType = backendResponse.headers.get('content-type') || '';
  if (pathString.startsWith('public/menu/images/') && contentType === 'image/webp') {
    return new NextResponse(backendResponse.body, {
      status: backendResponse.status,
      headers: {
        'Content-Type': contentType,
        'Cache-Control': backendResponse.headers.get('cache-control') ?? 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }
  const isBinary = contentType.includes('application/pdf') ||
    contentType.includes('application/vnd.openxmlformats-officedocument');

  if (isBinary) {
    const response = new NextResponse(await backendResponse.arrayBuffer(), {
      status: backendResponse.status,
      headers: {
        'Content-Type': contentType,
        'Content-Disposition': backendResponse.headers.get('content-disposition') || 'attachment',
      },
    });
    return response;
  }

  const data = await backendResponse.json().catch(() => null);

  // ─── Caso especial: Login exitoso ───
  if (
    pathString === 'auth/login' &&
    request.method === 'POST' &&
    backendResponse.ok &&
    data?.access_token
  ) {
    // Extraer el token del body, NO enviarlo al navegador
    const { access_token, ...safeData } = data;

    const response = NextResponse.json(safeData, { status: backendResponse.status });

    // Establecer cookie HttpOnly con la misma vigencia que el JWT firmado.
    try {
      setSessionCookie(response, access_token, secureCookie);
    } catch {
      return NextResponse.json(
        { message: 'No se pudo establecer una sesión válida' },
        { status: 502 },
      );
    }

    return response;
  }

  // ─── Caso especial: Logout ───
  if (
    pathString === 'auth/logout' &&
    request.method === 'POST'
  ) {
    const response = NextResponse.json(data ?? { message: 'Sesión cerrada exitosamente' });
    clearSessionCookie(response, secureCookie);
    return response;
  }

  // ─── Caso general: Reenviar respuesta tal cual ───
  const response = NextResponse.json(data, { status: backendResponse.status });

  return response;
}


export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
) {
  return proxyRequest(request, await params);
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
) {
  return proxyRequest(request, await params);
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
) {
  return proxyRequest(request, await params);
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
) {
  return proxyRequest(request, await params);
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
) {
  return proxyRequest(request, await params);
}
