'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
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
  const lastUserActivityRef = useRef(0);
  const lastRenewalRef = useRef(0);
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

  // Renovar solamente a partir de actividad humana. Esto distingue una sesión
  // usada de las peticiones automáticas de actualización de Pedidos/Cocina.
  useEffect(() => {
    if (!user) return;

    if (lastUserActivityRef.current === 0) {
      lastUserActivityRef.current = Date.now();
    }

    const markUserActivity = () => {
      lastUserActivityRef.current = Date.now();
    };
    const events: (keyof WindowEventMap)[] = [
      'pointerdown',
      'keydown',
      'touchstart',
      'scroll',
    ];
    events.forEach((event) => window.addEventListener(event, markUserActivity, { passive: true }));

    const heartbeat = window.setInterval(() => {
      const now = Date.now();
      const idleForMs = now - lastUserActivityRef.current;
      const oneHour = 60 * 60 * 1000;
      const renewalInterval = 5 * 60 * 1000;

      if (idleForMs >= oneHour) {
        // La cookie ya venció (o está por vencer); reflejarlo de inmediato en
        // la interfaz, sin esperar a que el usuario haga otra operación.
        apiFetch('/auth/logout', { method: 'POST' }).catch(() => { });
        setUser(null);
        router.replace('/login');
        return;
      }

      if (now - lastRenewalRef.current < renewalInterval) {
        return;
      }

      lastRenewalRef.current = now;
      apiFetch('/auth/session-activity', { method: 'POST' }).catch(() => {
        // No se fuerza logout ante un corte de red transitorio. La próxima
        // operación autenticada recibirá la respuesta real del servidor.
      });
    }, 60 * 1000);

    return () => {
      events.forEach((event) => window.removeEventListener(event, markUserActivity));
      window.clearInterval(heartbeat);
    };
  }, [router, user]);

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

    lastUserActivityRef.current = Date.now();
    lastRenewalRef.current = Date.now();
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
