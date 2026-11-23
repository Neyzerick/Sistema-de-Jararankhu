/**
 * Base URL del proxy BFF (same-origin).
 * Las peticiones van a /api/... que el Route Handler de Next.js
 * reenvía al backend con la cookie HttpOnly `session_token`.
 */
const API_BASE_URL = '/api';

export class ApiError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
    this.name = 'ApiError';
  }
}

export async function apiFetch<T = unknown>(
  endpoint: string,
  options: RequestInit = {},
): Promise<T> {
  const headers: Record<string, string> = {
    ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
    ...(options.headers as Record<string, string>),
  };

  const url = endpoint.startsWith('http') ? endpoint : `${API_BASE_URL}${endpoint}`;

  const response = await fetch(url, {
    ...options,
    headers,
    credentials: 'include', // Enviar cookies HttpOnly automáticamente
  });

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const errorMsg =
      data?.message ||
      (Array.isArray(data?.message) ? data.message.join(', ') : 'Error en la petición');
    throw new ApiError(String(errorMsg), response.status);
  }

  return data as T;
}
