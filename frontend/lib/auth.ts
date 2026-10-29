export interface User {
  id: string;
  username: string;
  firstName: string;
  lastName: string;
  email?: string | null;
  accessStatus: 'PENDING_ACTIVATION' | 'ACTIVE' | 'INACTIVE';
  mustChangePassword: boolean;
  roles: string[];
}

export interface LoginResponse {
  access_token?: string;
  user: User;
}

// Las cookies HttpOnly gestionan la sesión automáticamente a través del proxy BFF.
// Se conservan estas funciones como no-op seguras para retrocompatibilidad.
export function saveToken(token: string) {
  // No-op: el token ahora se almacena en cookie HttpOnly gestionada por el servidor
  void token;
}

export function getToken(): string | null {
  // No-op: el token no es accesible por JavaScript en el cliente
  return null;
}

export function removeToken() {
  // No-op: la cookie se limpia en el endpoint /api/auth/logout
}
