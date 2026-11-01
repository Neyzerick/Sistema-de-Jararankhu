'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { User, getDefaultRouteForUser, isRouteAllowedForUser } from '../lib/auth';
import { apiFetch } from '../lib/api';

interface AuthContextType {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
  hasRole: (role: string) => boolean;
  updateUser: (partial: Partial<User>) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  // El token se gestiona en una cookie HttpOnly; el cliente no lo manipula.
  const token: string | null = null;
  const [isLoading, setIsLoading] = useState(true);
  const router = useRouter();
  const pathname = usePathname();

  // Carga el perfil UNA sola vez al montar
  useEffect(() => {
    let isMounted = true;

    apiFetch<User>('/auth/profile')
      .then((profile) => {
        if (isMounted) {
          setUser(profile);
        }
      })
      .catch(() => {
        if (isMounted) {
          setUser(null);
        }
      })
      .finally(() => {
        if (isMounted) {
          setIsLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, []);

  // Guardia de rutas:
  // 1. Si no hay usuario y está en /dashboard, redirige a /login
  // 2. Si el usuario debe cambiar su contraseña obligatoriamente (mustChangePassword), lo redirige a /change-password
  // 3. Si el usuario no tiene permisos para la ruta actual dentro de /dashboard, lo redirige a su módulo por defecto
  useEffect(() => {
    if (isLoading) return;

    if (!user && pathname.startsWith('/dashboard')) {
      router.replace('/login');
      return;
    }

    if (user?.mustChangePassword && pathname.startsWith('/dashboard')) {
      router.replace('/change-password');
      return;
    }

    if (user && pathname.startsWith('/dashboard')) {
      if (!isRouteAllowedForUser(pathname, user)) {
        router.replace(getDefaultRouteForUser(user));
      }
    }
  }, [isLoading, user, pathname, router]);

  const login = useCallback(async (username: string, password: string) => {
    const res = await apiFetch<{ user: User }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });

    setUser(res.user);

    if (res.user.mustChangePassword) {
      router.push('/change-password');
    } else {
      router.push(getDefaultRouteForUser(res.user));
    }
  }, [router]);

  const logout = useCallback(() => {
    apiFetch('/auth/logout', { method: 'POST' }).catch(() => { });
    setUser(null);
    router.push('/login');
  }, [router]);

  const hasRole = useCallback(
    (role: string) => {
      return user?.roles.includes(role) ?? false;
    },
    [user],
  );

  const updateUser = useCallback((partial: Partial<User>) => {
    setUser((prev) => (prev ? { ...prev, ...partial } : prev));
  }, []);

  const contextValue = useMemo(
    () => ({ user, token, isLoading, login, logout, hasRole, updateUser }),
    [user, token, isLoading, login, logout, hasRole, updateUser],
  );

  return (
    <AuthContext.Provider value={contextValue}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
