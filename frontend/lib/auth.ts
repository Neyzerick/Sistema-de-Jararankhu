export interface User {
  id: string;
  username: string;
  firstName: string;
  lastName: string;
  isActive?: boolean;
  roles: string[];
}

export interface LoginResponse {
  access_token: string;
  user: User;
}

export function saveToken(token: string) {
  if (typeof window !== 'undefined') {
    localStorage.setItem('token', token);
  }
}

export function getToken(): string | null {
  if (typeof window !== 'undefined') {
    return localStorage.getItem('token');
  }
  return null;
}

export function removeToken() {
  if (typeof window !== 'undefined') {
    localStorage.removeItem('token');
  }
}
