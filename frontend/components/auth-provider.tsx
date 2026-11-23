'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { User, getDefaultRouteForUser, isRouteAllowedForUser } from '../lib/auth';
import { ApiError, apiFetch } from '../lib/api';

const IDLE_TIMEOUT_MS = 60 * 60 * 1000;
const RENEW_INTERVAL_MS = 5 * 60 * 1000;
const ACTIVITY_WRITE_INTERVAL_MS = 15 * 1000;
const ACTIVITY_KEY = (userId: string) => `jararankhu:last-activity:${userId}`;

function readSharedActivity(userId: string): number {
  try {
    const value = Number(window.localStorage.getItem(ACTIVITY_KEY(userId)));
    return Number.isFinite(value) && value > 0 && value <= Date.now() ? value : 0;
  } catch {
    return 0;
  }
}

function writeSharedActivity(userId: string, at: number) {
  try { window.localStorage.setItem(ACTIVITY_KEY(userId), String(at)); } catch { /* Almacenamiento bloqueado */ }
}

function clearSharedActivity(userId: string) {
  try { window.localStorage.removeItem(ACTIVITY_KEY(userId)); } catch { /* Almacenamiento bloqueado */ }
}

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
  hasRole: (role: string) => boolean;
  updateUser: (partial: Partial<User>) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [profileError, setProfileError] = useState(false);
  const [profileRetry, setProfileRetry] = useState(0);
  const lastUserActivityRef = useRef(0);
  const lastRenewalRef = useRef(0);
  const lastStoredActivityRef = useRef(0);
  const lastActivityCheckRef = useRef(0);
  const lastPointerMoveRef = useRef(0);
  const renewalInFlightRef = useRef(false);
  const router = useRouter();
  const pathname = usePathname();
  const isPublicMenu = pathname === '/menu' || pathname.startsWith('/menu/');

  // El menú de visitantes no requiere ni consulta una sesión. El resto de
  // páginas conserva la verificación de perfil habitual.
  useEffect(() => {
    if (isPublicMenu) {
      setProfileError(false);
      setIsLoading(false);
      return;
    }

    let isMounted = true;
    setIsLoading(true);

    apiFetch<User>('/auth/profile')
      .then((profile) => {
        if (isMounted) {
          const now = Date.now();
          const previousActivity = readSharedActivity(profile.id);
          if (previousActivity && now - previousActivity >= IDLE_TIMEOUT_MS) {
            clearSharedActivity(profile.id);
            apiFetch('/auth/logout', { method: 'POST' }).catch(() => { });
            setUser(null);
          } else {
            const visible = document.visibilityState === 'visible';
            lastUserActivityRef.current = visible ? now : (previousActivity || now);
            lastStoredActivityRef.current = previousActivity;
            lastRenewalRef.current = 0; // Renovar al volver a abrir la aplicación.
            if (visible) {
              writeSharedActivity(profile.id, now);
              lastStoredActivityRef.current = now;
            }
            setUser(profile);
          }
          setProfileError(false);
        }
      })
      .catch((error: unknown) => {
        if (isMounted) {
          if (error instanceof ApiError && error.status === 401) {
            setUser(null);
            setProfileError(false);
          } else {
            // Un backend temporalmente desconectado no equivale a cerrar sesión.
            setProfileError(true);
          }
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
  }, [isPublicMenu, pathname, profileRetry]);

  // La actividad se comparte entre pestañas. Los sondeos automáticos de
  // Pedidos/Cocina no actualizan este reloj ni renuevan el JWT.
  useEffect(() => {
    if (!user) return;
    let active = true;
    const renewalController = new AbortController();

    const expireSession = () => {
      clearSharedActivity(user.id);
      apiFetch('/auth/logout', { method: 'POST' }).catch(() => { });
      setUser(null);
      router.replace('/login');
    };

    const renewSession = (force = false) => {
      if (renewalInFlightRef.current ||
          (!force && Date.now() - lastRenewalRef.current < RENEW_INTERVAL_MS)) return;
      renewalInFlightRef.current = true;
      apiFetch('/auth/session-activity', { method: 'POST', signal: renewalController.signal })
        .then(() => { if (active) lastRenewalRef.current = Date.now(); })
        .catch((error: unknown) => {
          if (!active) return;
          if (error instanceof ApiError && error.status === 401) {
            // Otra pestaña pudo renovar la cookie mientras esta petición usaba
            // un token viejo. Comprobar la cookie actual antes de cerrarla.
            apiFetch('/auth/profile')
              .then(() => { if (active) lastRenewalRef.current = Date.now(); })
              .catch((profileError: unknown) => {
                if (active && profileError instanceof ApiError && profileError.status === 401) expireSession();
              });
          }
          // Un fallo de red se reintenta con la siguiente actividad.
        })
        .finally(() => { renewalInFlightRef.current = false; });
    };

    const markUserActivity = (persistImmediately = false) => {
      const now = Date.now();
      if (now - lastActivityCheckRef.current < 1000) {
        lastUserActivityRef.current = now;
        return;
      }
      lastActivityCheckRef.current = now;
      const lastActivity = Math.max(readSharedActivity(user.id), lastUserActivityRef.current);
      if (lastActivity && now - lastActivity >= IDLE_TIMEOUT_MS) {
        expireSession();
        return;
      }
      lastUserActivityRef.current = now;
      if (now - lastStoredActivityRef.current >= (persistImmediately ? 1000 : ACTIVITY_WRITE_INTERVAL_MS)) {
        writeSharedActivity(user.id, now);
        lastStoredActivityRef.current = now;
      }
      renewSession();
    };
    const onDirectActivity = () => markUserActivity(true);
    const onScroll = () => markUserActivity();

    const onPointerMove = () => {
      const now = Date.now();
      if (now - lastPointerMoveRef.current < ACTIVITY_WRITE_INTERVAL_MS) return;
      lastPointerMoveRef.current = now;
      markUserActivity();
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') onDirectActivity();
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === ACTIVITY_KEY(user.id) && event.newValue === null) {
        setUser(null);
        router.replace('/login');
      }
    };
    const events: (keyof WindowEventMap)[] = ['pointerdown', 'keydown', 'touchstart', 'focus'];
    events.forEach((event) => window.addEventListener(event, onDirectActivity, { passive: true, capture: true }));
    window.addEventListener('scroll', onScroll, { passive: true, capture: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('storage', onStorage);
    document.addEventListener('visibilitychange', onVisibilityChange);

    // Un refresco periódico local detecta una hora de inactividad. La última
    // interacción también se comunica al servidor al terminar la actividad.
    const heartbeat = window.setInterval(() => {
      const now = Date.now();
      const lastActivity = Math.max(readSharedActivity(user.id), lastUserActivityRef.current);
      if (lastActivity && now - lastActivity >= IDLE_TIMEOUT_MS) {
        expireSession();
      } else if (document.visibilityState === 'visible' &&
                 lastUserActivityRef.current > lastRenewalRef.current &&
                 now - lastUserActivityRef.current >= 60 * 1000) {
        renewSession(true);
      }
    }, 30 * 1000);
    if (document.visibilityState === 'visible') renewSession();

    return () => {
      active = false;
      renewalController.abort();
      renewalInFlightRef.current = false;
      events.forEach((event) => window.removeEventListener(event, onDirectActivity, true));
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('storage', onStorage);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.clearInterval(heartbeat);
    };
  }, [router, user]);

  // Guardia de rutas:
  // 1. Si no hay usuario y está en /dashboard, redirige a /login
  // 2. Si el usuario debe cambiar su contraseña obligatoriamente (mustChangePassword), lo redirige a /change-password
  // 3. Si el usuario no tiene permisos para la ruta actual dentro de /dashboard, lo redirige a su módulo por defecto
  useEffect(() => {
    if (isLoading || profileError) return;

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
  }, [isLoading, profileError, user, pathname, router]);

  const login = useCallback(async (username: string, password: string) => {
    const res = await apiFetch<{ user: User }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });

    lastUserActivityRef.current = Date.now();
    lastRenewalRef.current = Date.now();
    lastStoredActivityRef.current = Date.now();
    writeSharedActivity(res.user.id, lastStoredActivityRef.current);
    setProfileError(false);
    setUser(res.user);

    if (res.user.mustChangePassword) {
      router.push('/change-password');
    } else {
      router.push(getDefaultRouteForUser(res.user));
    }
  }, [router]);

  const logout = useCallback(() => {
    apiFetch('/auth/logout', { method: 'POST' }).catch(() => { });
    if (user) clearSharedActivity(user.id);
    setUser(null);
    router.push('/login');
  }, [router, user]);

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
    () => ({ user, isLoading, login, logout, hasRole, updateUser }),
    [user, isLoading, login, logout, hasRole, updateUser],
  );

  if (profileError && (pathname.startsWith('/dashboard') || pathname === '/change-password')) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#0b1220] p-6 text-center text-slate-100">
        <p>No se pudo verificar la sesión con el servidor. Reintenta la conexión.</p>
        <button
          type="button"
          onClick={() => { setIsLoading(true); setProfileRetry((value) => value + 1); }}
          className="rounded-lg bg-[#086CA2] px-4 py-2 font-semibold text-white"
        >
          Reintentar conexión
        </button>
      </div>
    );
  }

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
