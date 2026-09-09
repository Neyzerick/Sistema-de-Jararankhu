'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { User, getToken, saveToken, removeToken } from '../lib/auth';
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

  useEffect(() => {
    const storedToken = getToken();
    if (!storedToken) {
      setIsLoading(false);
      if (pathname.startsWith('/dashboard')) {
        router.replace('/login');
      }
      return;
    }

    setToken(storedToken);
    apiFetch<User>('/auth/profile')
      .then((profile) => {
        setUser(profile);
      })
      .catch(() => {
        removeToken();
        setToken(null);
        setUser(null);
        if (pathname.startsWith('/dashboard')) {
          router.replace('/login');
        }
      })
      .finally(() => {
        setIsLoading(false);
      });
  }, [pathname, router]);

  const login = async (username: string, password: string) => {
    const res = await apiFetch<{ access_token: string; user: User }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });

    saveToken(res.access_token);
    setToken(res.access_token);
    setUser(res.user);
    router.push('/dashboard');
  };

  const logout = () => {
    // Call backend logout endpoint (audit/stateless) and clean local state
    apiFetch('/auth/logout', { method: 'POST' }).catch(() => {});
    removeToken();
    setToken(null);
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
