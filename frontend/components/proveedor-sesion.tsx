'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { UsuarioSesion, obtenerRutaInicial, permiteAccesoRuta } from '../lib/permisos-sesion';
import { ErrorApi, consultarApi } from '../lib/cliente-api';

const LIMITE_INACTIVIDAD_MS = 60 * 60 * 1000;
const INTERVALO_RENOVACION_MS = 5 * 60 * 1000;
const INTERVALO_GUARDADO_ACTIVIDAD_MS = 15 * 1000;
const CLAVE_ACTIVIDAD = (idUsuario: string) => `jararankhu:last-activity:${idUsuario}`;

function leerActividadCompartida(idUsuario: string): number {
  try {
    const valor = Number(window.localStorage.getItem(CLAVE_ACTIVIDAD(idUsuario)));
    return Number.isFinite(valor) && valor > 0 && valor <= Date.now() ? valor : 0;
  } catch {
    return 0;
  }
}

function guardarActividadCompartida(idUsuario: string, instante: number) {
  try { window.localStorage.setItem(CLAVE_ACTIVIDAD(idUsuario), String(instante)); } catch { /* Almacenamiento bloqueado */ }
}

function borrarActividadCompartida(idUsuario: string) {
  try { window.localStorage.removeItem(CLAVE_ACTIVIDAD(idUsuario)); } catch { /* Almacenamiento bloqueado */ }
}

interface DatosContextoSesion {
  usuario: UsuarioSesion | null;
  cargando: boolean;
  iniciarSesion: (nombreUsuario: string, clave: string, captchaToken: string) => Promise<void>;
  cerrarSesion: () => void;
  tieneRol: (rol: string) => boolean;
  actualizarUsuario: (cambiosParciales: Partial<UsuarioSesion>) => void;
}

const ContextoSesion = createContext<DatosContextoSesion | undefined>(undefined);

export function ProveedorSesion({ children: contenido }: { children: React.ReactNode }) {
  const [usuario, establecerUsuario] = useState<UsuarioSesion | null>(null);
  const [cargando, establecerCargando] = useState(true);
  const [errorPerfil, establecerErrorPerfil] = useState(false);
  const [reintentoPerfil, establecerReintentoPerfil] = useState(0);
  const ultimaActividadUsuario = useRef(0);
  const ultimaRenovacion = useRef(0);
  const ultimaActividadGuardada = useRef(0);
  const ultimaConsultaActividad = useRef(0);
  const ultimoMovimientoPuntero = useRef(0);
  const renovacionEnCurso = useRef(false);
  const navegador = useRouter();
  const rutaActual = usePathname() ?? '';
  const esMenuPublico = rutaActual === '/menu' || rutaActual.startsWith('/menu/');

  // El menú de visitantes no requiere ni consulta una sesión. El resto de
  // páginas conserva la verificación de perfil habitual.
  useEffect(() => {
    if (esMenuPublico) {
      establecerErrorPerfil(false);
      establecerCargando(false);
      return;
    }

    let componenteMontado = true;
    establecerCargando(true);

    consultarApi<UsuarioSesion>('/auth/profile')
      .then((perfil) => {
        if (componenteMontado) {
          const ahora = Date.now();
          const actividadAnterior = leerActividadCompartida(perfil.id);
          if (actividadAnterior && ahora - actividadAnterior >= LIMITE_INACTIVIDAD_MS) {
            borrarActividadCompartida(perfil.id);
            consultarApi('/auth/logout', { method: 'POST' }).catch(() => { });
            establecerUsuario(null);
          } else {
            const visible = document.visibilityState === 'visible';
            ultimaActividadUsuario.current = visible ? ahora : (actividadAnterior || ahora);
            ultimaActividadGuardada.current = actividadAnterior;
            ultimaRenovacion.current = 0; // Renovar al volver a abrir la aplicación.
            if (visible) {
              guardarActividadCompartida(perfil.id, ahora);
              ultimaActividadGuardada.current = ahora;
            }
            establecerUsuario(perfil);
          }
          establecerErrorPerfil(false);
        }
      })
      .catch((error: unknown) => {
        if (componenteMontado) {
          if (error instanceof ErrorApi && error.status === 401) {
            establecerUsuario(null);
            establecerErrorPerfil(false);
          } else {
            // Un backend temporalmente desconectado no equivale a cerrar sesión.
            establecerErrorPerfil(true);
          }
        }
      })
      .finally(() => {
        if (componenteMontado) {
          establecerCargando(false);
        }
      });

    return () => {
      componenteMontado = false;
    };
  }, [esMenuPublico, rutaActual, reintentoPerfil]);

  // La actividad se comparte entre pestañas. Los sondeos automáticos de
  // Pedidos/Cocina no actualizan este reloj ni renuevan el JWT.
  useEffect(() => {
    if (!usuario) return;
    let activo = true;
    const controladorRenovacion = new AbortController();

    const vencerSesion = () => {
      borrarActividadCompartida(usuario.id);
      consultarApi('/auth/logout', { method: 'POST' }).catch(() => { });
      establecerUsuario(null);
      navegador.replace('/login');
    };

    const renovarSesion = (forzar = false) => {
      if (renovacionEnCurso.current ||
          (!forzar && Date.now() - ultimaRenovacion.current < INTERVALO_RENOVACION_MS)) return;
      renovacionEnCurso.current = true;
      consultarApi('/auth/session-activity', { method: 'POST', signal: controladorRenovacion.signal })
        .then(() => { if (activo) ultimaRenovacion.current = Date.now(); })
        .catch((error: unknown) => {
          if (!activo) return;
          if (error instanceof ErrorApi && error.status === 401) {
            // Otra pestaña pudo renovar la cookie mientras esta petición usaba
            // un token viejo. Comprobar la cookie actual antes de cerrarla.
            consultarApi('/auth/profile')
              .then(() => { if (activo) ultimaRenovacion.current = Date.now(); })
              .catch((errorPerfil: unknown) => {
                if (activo && errorPerfil instanceof ErrorApi && errorPerfil.status === 401) vencerSesion();
              });
          }
          // Un fallo de red se reintenta con la siguiente actividad.
        })
        .finally(() => { renovacionEnCurso.current = false; });
    };

    const registrarActividadUsuario = (guardarDeInmediato = false) => {
      const ahora = Date.now();
      if (ahora - ultimaConsultaActividad.current < 1000) {
        ultimaActividadUsuario.current = ahora;
        return;
      }
      ultimaConsultaActividad.current = ahora;
      const actividadMasReciente = Math.max(leerActividadCompartida(usuario.id), ultimaActividadUsuario.current);
      if (actividadMasReciente && ahora - actividadMasReciente >= LIMITE_INACTIVIDAD_MS) {
        vencerSesion();
        return;
      }
      ultimaActividadUsuario.current = ahora;
      if (ahora - ultimaActividadGuardada.current >= (guardarDeInmediato ? 1000 : INTERVALO_GUARDADO_ACTIVIDAD_MS)) {
        guardarActividadCompartida(usuario.id, ahora);
        ultimaActividadGuardada.current = ahora;
      }
      renovarSesion();
    };
    const alDetectarActividad = () => registrarActividadUsuario(true);
    const alDesplazamiento = () => registrarActividadUsuario();

    const alMoverPuntero = () => {
      const ahora = Date.now();
      if (ahora - ultimoMovimientoPuntero.current < INTERVALO_GUARDADO_ACTIVIDAD_MS) return;
      ultimoMovimientoPuntero.current = ahora;
      registrarActividadUsuario();
    };
    const alCambiarVisibilidad = () => {
      if (document.visibilityState === 'visible') alDetectarActividad();
    };
    const alCambiarAlmacenamiento = (evento: StorageEvent) => {
      if (evento.key === CLAVE_ACTIVIDAD(usuario.id) && evento.newValue === null) {
        establecerUsuario(null);
        navegador.replace('/login');
      }
    };
    const eventos: (keyof WindowEventMap)[] = ['pointerdown', 'keydown', 'touchstart', 'focus'];
    eventos.forEach((evento) => window.addEventListener(evento, alDetectarActividad, { passive: true, capture: true }));
    window.addEventListener('scroll', alDesplazamiento, { passive: true, capture: true });
    window.addEventListener('pointermove', alMoverPuntero, { passive: true });
    window.addEventListener('storage', alCambiarAlmacenamiento);
    document.addEventListener('visibilitychange', alCambiarVisibilidad);

    // Un refresco periódico local detecta una hora de inactividad. La última
    // interacción también se comunica al servidor al terminar la actividad.
    const pulso = window.setInterval(() => {
      const ahora = Date.now();
      const actividadMasReciente = Math.max(leerActividadCompartida(usuario.id), ultimaActividadUsuario.current);
      if (actividadMasReciente && ahora - actividadMasReciente >= LIMITE_INACTIVIDAD_MS) {
        vencerSesion();
      } else if (document.visibilityState === 'visible' &&
                 ultimaActividadUsuario.current > ultimaRenovacion.current &&
                 ahora - ultimaActividadUsuario.current >= 60 * 1000) {
        renovarSesion(true);
      }
    }, 30 * 1000);
    if (document.visibilityState === 'visible') renovarSesion();

    return () => {
      activo = false;
      controladorRenovacion.abort();
      renovacionEnCurso.current = false;
      eventos.forEach((evento) => window.removeEventListener(evento, alDetectarActividad, true));
      window.removeEventListener('scroll', alDesplazamiento, true);
      window.removeEventListener('pointermove', alMoverPuntero);
      window.removeEventListener('storage', alCambiarAlmacenamiento);
      document.removeEventListener('visibilitychange', alCambiarVisibilidad);
      window.clearInterval(pulso);
    };
  }, [navegador, usuario]);

  // Guardia de rutas:
  // 1. Si no hay usuario y está en /dashboard, redirige a /login
  // 2. Si el usuario debe cambiar su contraseña obligatoriamente (mustChangePassword), lo redirige a /change-password
  // 3. Si el usuario no tiene permisos para la ruta actual dentro de /dashboard, lo redirige a su módulo por defecto
  useEffect(() => {
    if (cargando || errorPerfil) return;

    if (!usuario && rutaActual.startsWith('/dashboard')) {
      navegador.replace('/login');
      return;
    }

    if (usuario?.mustChangePassword && rutaActual.startsWith('/dashboard')) {
      navegador.replace('/change-password');
      return;
    }

    if (usuario && rutaActual.startsWith('/dashboard')) {
      if (!permiteAccesoRuta(rutaActual, usuario)) {
        navegador.replace(obtenerRutaInicial(usuario));
      }
    }
  }, [cargando, errorPerfil, usuario, rutaActual, navegador]);

  const iniciarSesion = useCallback(async (nombreUsuario: string, clave: string, captchaToken: string) => {
    const respuesta = await consultarApi<{ user: UsuarioSesion }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username: nombreUsuario, password: clave, captchaToken }),
    });

    ultimaActividadUsuario.current = Date.now();
    ultimaRenovacion.current = Date.now();
    ultimaActividadGuardada.current = Date.now();
    guardarActividadCompartida(respuesta.user.id, ultimaActividadGuardada.current);
    establecerErrorPerfil(false);
    establecerUsuario(respuesta.user);

    if (respuesta.user.mustChangePassword) {
      navegador.push('/change-password');
    } else {
      navegador.push(obtenerRutaInicial(respuesta.user));
    }
  }, [navegador]);

  const cerrarSesion = useCallback(() => {
    consultarApi('/auth/logout', { method: 'POST' }).catch(() => { });
    if (usuario) borrarActividadCompartida(usuario.id);
    establecerUsuario(null);
    navegador.push('/login');
  }, [navegador, usuario]);

  const tieneRol = useCallback(
    (rol: string) => {
      return usuario?.roles.includes(rol) ?? false;
    },
    [usuario],
  );

  const actualizarUsuario = useCallback((cambiosParciales: Partial<UsuarioSesion>) => {
    establecerUsuario((anterior) => (anterior ? { ...anterior, ...cambiosParciales } : anterior));
  }, []);

  const valorContexto = useMemo(
    () => ({ usuario, cargando, iniciarSesion, cerrarSesion, tieneRol, actualizarUsuario }),
    [usuario, cargando, iniciarSesion, cerrarSesion, tieneRol, actualizarUsuario],
  );

  if (errorPerfil && (rutaActual.startsWith('/dashboard') || rutaActual === '/change-password')) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#0b1220] p-6 text-center text-slate-100">
        <p>No se pudo verificar la sesión con el servidor. Reintenta la conexión.</p>
        <button
          type="button"
          onClick={() => { establecerCargando(true); establecerReintentoPerfil((valor) => valor + 1); }}
          className="rounded-lg bg-[#086CA2] px-4 py-2 font-semibold text-white"
        >
          Reintentar conexión
        </button>
      </div>
    );
  }

  return (
    <ContextoSesion.Provider value={valorContexto}>
      {contenido}
    </ContextoSesion.Provider>
  );
}

export function useSesion() {
  const contexto = useContext(ContextoSesion);
  if (!contexto) {
    throw new Error('useSesion requiere un ProveedorSesion');
  }
  return contexto;
}
