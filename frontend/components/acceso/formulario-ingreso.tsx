'use client';

import Image from 'next/image';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useSesion } from '@/components/proveedor-sesion';
import { ErrorApi } from '@/lib/cliente-api';
import logo from '../../public/img/logo-jararankhu-transparente.png';
import { ModalAyudaAcceso } from './modal-ayuda-acceso';
import { CaptchaIngreso } from './captcha-ingreso';

function IconoUsuario() {
  return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="h-5 w-5">
    <circle cx="12" cy="8" r="3.25" stroke="currentColor" strokeWidth="1.8" />
    <path d="M4.5 20c.8-3.6 3.3-5.5 7.5-5.5s6.7 1.9 7.5 5.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
  </svg>;
}

function IconoCandado() {
  return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="h-5 w-5">
    <rect x="4.75" y="10" width="14.5" height="10" rx="2" stroke="currentColor" strokeWidth="1.8" />
    <path d="M8 10V7.5a4 4 0 018 0V10M12 14v2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
  </svg>;
}

function IconoFlechaDerecha() {
  return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="h-4 w-4"><path d="M4 12h15m0 0l-5.5-5.5M19 12l-5.5 5.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

function IconoOjo({ oculto }: { oculto: boolean }) {
  return oculto ? <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="h-5 w-5"><path d="M3 3l18 18M10.6 10.7a2 2 0 002.7 2.7M9.9 5.1A10.7 10.7 0 0112 5c5.2 0 8.7 5.1 9.5 7-.3.8-1.1 2.1-2.3 3.4M6.1 6.2C4.1 7.6 2.8 10.1 2.5 12c.8 1.9 4.3 7 9.5 7 .8 0 1.6-.1 2.3-.3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg> : <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="h-5 w-5"><path d="M2.5 12S6 5 12 5s9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /><circle cx="12" cy="12" r="2.6" stroke="currentColor" strokeWidth="1.8" /></svg>;
}

function IconoAlerta() {
  return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0"><path d="M12 3.5L21 20H3L12 3.5z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /><path d="M12 9v4.5M12 16.8v.1" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>;
}

function TiempoDeBloqueo({ hasta }: { hasta: number }) {
  const calcularSegundos = () => Math.max(0, Math.ceil((hasta - performance.now()) / 1000));
  const [segundos, establecerSegundos] = useState(calcularSegundos);

  useEffect(() => {
    const intervalo = window.setInterval(() => {
      const restantes = Math.max(0, Math.ceil((hasta - performance.now()) / 1000));
      establecerSegundos(restantes);
      if (restantes === 0) window.clearInterval(intervalo);
    }, 250);
    return () => window.clearInterval(intervalo);
  }, [hasta]);

  const minutos = Math.floor(segundos / 60);
  const resto = String(segundos % 60).padStart(2, '0');
  return segundos > 0
    ? <span>Cuenta bloqueada temporalmente. Vuelve a intentarlo en <span role="timer" aria-label="Tiempo restante" className="tabular-nums">{minutos}:{resto}</span>.</span>
    : <span>Ya puedes volver a intentar iniciar sesión.</span>;
}

export function FormularioIngreso() {
  const { iniciarSesion } = useSesion();
  const [nombreUsuario, establecerNombreUsuario] = useState('');
  const [clave, establecerClave] = useState('');
  const [mostrarClave, establecerMostrarClave] = useState(false);
  const [error, establecerError] = useState<string | null>(null);
  const [bloqueoHasta, establecerBloqueoHasta] = useState<number | null>(null);
  const [enviandoFormulario, establecerEnviandoFormulario] = useState(false);
  const [mostrarAyudaAcceso, establecerMostrarAyudaAcceso] = useState(false);
  const [captchaToken, establecerCaptchaToken] = useState('');
  const [captcha, establecerCaptcha] = useState<{ version: number; reemplazar?: string }>({ version: 0 });
  const ingresoEnCurso = useRef(false);

  // Se renueva el código para conservar el usuario y la contraseña.
  const renovarCaptcha = (reemplazar?: string) => {
    establecerCaptchaToken('');
    establecerCaptcha(anterior => ({ version: anterior.version + 1, reemplazar }));
  };

  // El formulario comprueba que los campos estén completos y delega la autenticación al proveedor de sesión.
  const confirmarFormulario = async (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault();
    if (!captchaToken || ingresoEnCurso.current) return;
    establecerError(null);
    if (!nombreUsuario.trim() || !clave) {
      establecerError('Completa tu usuario y contraseña para continuar.');
      return;
    }
    ingresoEnCurso.current = true;
    establecerEnviandoFormulario(true);
    try {
      await iniciarSesion(nombreUsuario.trim(), clave, captchaToken);
    } catch (errorCapturado: unknown) {
      renovarCaptcha();
      const respuesta = errorCapturado instanceof ErrorApi ? errorCapturado : null;
      if (respuesta?.code === 'LOGIN_CAPTCHA_INVALID') {
        establecerError('El código de verificación es incorrecto o venció. Escribe el nuevo código.');
      } else if (respuesta?.status === 429) {
        establecerError('Demasiados intentos fallidos. Por seguridad, espera unos minutos y vuelve a intentarlo.');
      } else if (respuesta?.code === 'LOGIN_ACCOUNT_LOCKED' && respuesta.retryAfterMs !== undefined) {
        establecerBloqueoHasta(performance.now() + respuesta.retryAfterMs);
      } else if (respuesta?.code === 'LOGIN_ATTEMPTS_REMAINING' || respuesta?.code === 'LOGIN_ACCOUNT_LOCKED') {
        establecerBloqueoHasta(null);
        establecerError(respuesta.message);
      } else if (respuesta?.status === 401) {
        establecerBloqueoHasta(null);
        establecerError('Código de verificación aceptado. Revisa tu usuario o contraseña y escribe el nuevo código.');
      } else {
        establecerError(respuesta?.status === 400 ? respuesta.message : 'No pudimos iniciar sesión. Intenta nuevamente.');
      }
    } finally {
      ingresoEnCurso.current = false;
      establecerEnviandoFormulario(false);
    }
  };

  return (
    <>
      <section className="relative flex min-h-screen items-center justify-center px-5 py-10 sm:px-10 lg:px-14">
        <div className="w-full max-w-md">
          <div className="jar-enter rounded-[2rem] border border-white/10 bg-[#121a2e]/95 p-5 shadow-[0_30px_80px_rgba(0,0,0,.5)] backdrop-blur-xl sm:p-10">
            <div className="mb-4 text-center">
              <Image src={logo} alt="Jararankhu Anticafé" priority className="mx-auto mb-6 h-auto w-full max-w-[12rem] lg:hidden" />

              <div className="mx-auto mb-4 h-1.5 w-16 rounded-full bg-gradient-to-r from-[#C659A2] via-[#FA924B] to-[#FDD263]" />

              <h1 className="mt-2 bg-gradient-to-r from-white to-[#d8b4fe] bg-clip-text text-3xl font-extrabold tracking-[-0.04em] text-transparent">Iniciar sesión</h1>
              <p className="mt-2 text-sm text-slate-400">Ingresa tus credenciales para continuar</p>
            </div>

            {(error || bloqueoHasta !== null) && (
              <div
                role="alert"
                className="mb-6 flex items-start gap-3 rounded-xl border border-[#fb7185]/35 bg-[#F86A7B]/10 p-4 text-sm leading-5 text-[#fda4af]"
              >
                <IconoAlerta />
                <div>
                  {error && <p>{error}</p>}
                  {bloqueoHasta !== null && <TiempoDeBloqueo key={bloqueoHasta} hasta={bloqueoHasta} />}
                </div>
              </div>
            )}

            <form onSubmit={confirmarFormulario} className="space-y-5">
              <div>
                <label htmlFor="username" className="mb-2 block text-sm font-semibold text-slate-300">Usuario</label>
                <div className="flex items-center rounded-xl border border-white/10 bg-[#16213a] text-slate-400 transition focus-within:border-[#7c5cff] focus-within:ring-2 focus-within:ring-[#7c5cff]/25">
                  <span className="px-4">
                    <IconoUsuario />
                  </span>

                  <input
                    id="username"
                    type="text"
                    value={nombreUsuario}
                    onChange={(evento) => {
                      establecerNombreUsuario(evento.target.value);
                      establecerError(null);
                      establecerBloqueoHasta(null);
                    }}
                    autoComplete="username"
                    autoFocus
                    disabled={enviandoFormulario}
                    required
                    placeholder="Ingresa tu usuario"
                    className="min-w-0 flex-1 bg-transparent py-3 pr-4 text-sm text-white !outline-none !ring-0 placeholder:text-slate-500 focus:outline-none focus:ring-0"
                  />
                </div>
              </div>
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <label htmlFor="password" className="block text-sm font-semibold text-slate-300">Contraseña</label>
                  <button
                    type="button"
                    onClick={() => establecerMostrarAyudaAcceso(true)}
                    className="text-xs font-semibold text-[#f0abfc] hover:text-[#7dd3fc] hover:underline"
                  >
                    ¿Olvidaste tu contraseña?
                  </button>
                </div>
                <div className="flex items-center rounded-xl border border-white/10 bg-[#16213a] text-slate-400 transition focus-within:border-[#7c5cff] focus-within:ring-2 focus-within:ring-[#7c5cff]/25">
                  <span className="px-4">
                    <IconoCandado />
                  </span>

                  <input
                    id="password"
                    type={mostrarClave ? 'text' : 'password'}
                    value={clave}
                    onChange={(evento) => establecerClave(evento.target.value)}
                    autoComplete="current-password"
                    required
                    placeholder="Ingresa tu contraseña"
                    className="min-w-0 flex-1 bg-transparent py-3 text-sm text-white !outline-none !ring-0 placeholder:text-slate-500 focus:outline-none focus:ring-0"
                  />
                  <button
                    type="button"
                    onClick={() => establecerMostrarClave(!mostrarClave)}
                    className="px-4 py-3 text-slate-400 transition hover:text-[#7dd3fc]"
                    aria-label={mostrarClave ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  >
                    <IconoOjo oculto={mostrarClave} />
                  </button>
                </div>
              </div>
              <CaptchaIngreso
                key={captcha.version}
                reemplazar={captcha.reemplazar}
                enviando={enviandoFormulario}
                alVerificar={establecerCaptchaToken}
                alReintentar={renovarCaptcha}
              />
              <button
                type="submit"
                disabled={enviandoFormulario || !captchaToken}
                className="group flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#C659A2] via-[#F86A7B] to-[#7c5cff] px-4 py-3.5 text-sm font-bold text-white shadow-lg shadow-[#C659A2]/25 transition hover:brightness-110 focus:outline-none focus:ring-4 focus:ring-[#7c5cff]/40 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {enviandoFormulario ? (
                  <>
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/45 border-t-white" />
                    Iniciando sesión...
                  </>
                ) : (
                  <>
                    Ingresar al sistema <IconoFlechaDerecha />
                  </>
                )}
              </button>
            </form>
          </div>
        </div>
      </section>

      {mostrarAyudaAcceso && <ModalAyudaAcceso alCerrar={() => establecerMostrarAyudaAcceso(false)} />}
    </>
  );
}
