import { NextRequest, NextResponse } from 'next/server';

const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:3001';

/**
 * BFF Proxy: Intercepta todas las peticiones /api/* del frontend,
 * lee la cookie HttpOnly `session_token` y reenvía al backend NestJS
 * con Authorization: Bearer. El token JWT nunca llega al JavaScript del navegador.
 */
async function proxyRequest(request: NextRequest, params: { path: string[] }) {
  const pathSegments = params.path;
  const backendPath = `/api/${pathSegments.join('/')}`;
  const backendUrl = `${BACKEND_URL}${backendPath}`;

  // Leer token desde cookie HttpOnly
  const sessionToken = request.cookies.get('session_token')?.value;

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

  // Reenviar al backend
  const backendResponse = await fetch(backendUrl, fetchOptions);
  const data = await backendResponse.json().catch(() => null);

  // ─── Caso especial: Login exitoso ───
  if (
    pathSegments.join('/') === 'auth/login' &&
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
      secure: process.env.NODE_ENV === 'production',
    });

    return response;
  }

  // ─── Caso especial: Logout ───
  if (
    pathSegments.join('/') === 'auth/logout' &&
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
      secure: process.env.NODE_ENV === 'production',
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
