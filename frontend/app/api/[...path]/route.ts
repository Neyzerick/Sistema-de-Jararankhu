import { NextRequest, NextResponse } from 'next/server';

const BACKEND_URL = process.env.BACKEND_URL || 'http://127.0.0.1:3001';

// En LAN se accede por HTTP y la cookie no puede llevar el atributo Secure.
// En producción HTTPS (por ejemplo, mediante Cloudflare) sigue siendo segura
// por defecto. COOKIE_SECURE=false solo debe usarse dentro de la red local.
const COOKIE_SECURE =
  process.env.COOKIE_SECURE === 'true' ||
  (process.env.COOKIE_SECURE !== 'false' && process.env.NODE_ENV === 'production');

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

  // Leer token desde cookie HttpOnly
  const sessionToken = request.cookies.get('session_token')?.value;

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
    'Content-Type': 'application/json',
  };

  if (sessionToken) {
    headers['Authorization'] = `Bearer ${sessionToken}`;
  }

  // Construir opciones de fetch hacia el backend
  const fetchOptions: RequestInit = {
    method: request.method,
    headers,
  };

  // Incluir body para métodos que lo soportan
  if (['POST', 'PUT', 'PATCH'].includes(request.method)) {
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

    // Establecer cookie HttpOnly segura
    response.cookies.set('session_token', access_token, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 7200, // 2 horas (alineado con JWT_EXPIRATION)
      secure: COOKIE_SECURE,
    });

    return response;
  }

  // ─── Caso especial: Logout ───
  if (
    pathString === 'auth/logout' &&
    request.method === 'POST'
  ) {
    const response = NextResponse.json(
      data ?? { message: 'Sesión cerrada exitosamente' },
      { status: backendResponse.status },
    );

    // Limpiar la cookie
    response.cookies.set('session_token', '', {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 0,
      secure: COOKIE_SECURE,
    });

    return response;
  }

  // ─── Caso general: Reenviar respuesta tal cual ───
  return NextResponse.json(data, { status: backendResponse.status });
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
