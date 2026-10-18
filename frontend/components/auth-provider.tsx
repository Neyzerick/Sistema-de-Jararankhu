'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { User } from '../lib/auth';
import { apiFetch } from '../lib/api';

interface AuthContextType {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
  hasRole: (role: string) => boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const router = useRouter();
  const pathname = usePathname();

  // Carga el perfil UNA sola vez al montar (no en cada navegación)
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

  // Guardia de rutas sin red: solo actúa si ya terminó de cargar y no hay usuario
  useEffect(() => {
    if (!isLoading && !user && pathname.startsWith('/dashboard')) {
      router.replace('/login');
    }
  }, [isLoading, user, pathname, router]);

  const login = async (username: string, password: string) => {
    const res = await apiFetch<{ user: User }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });

    setUser(res.user);
    router.push('/dashboard');
  };

  const logout = () => {
    // Invocamos el endpoint de logout para limpiar la cookie HttpOnly y registrar auditoría
    apiFetch('/auth/logout', { method: 'POST' }).catch(() => { });
    setUser(null);
    router.push('/login');
  };

  const hasRole = (role: string) => {
    return user?.roles.includes(role) ?? false;
  };

  return (
    <AuthContext.Provider value={{ user, token, isLoading, login, logout, hasRole }}>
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
