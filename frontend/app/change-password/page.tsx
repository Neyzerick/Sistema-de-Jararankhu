'use client';

import Image from 'next/image';
import Link from 'next/link';
import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, ArrowRight, ShieldCheck, LogOut } from 'lucide-react';
import { useSesion } from '@/components/proveedor-sesion';
import { obtenerRutaInicial } from '@/lib/permisos-sesion';
import { MedidorFortalezaClave } from '@/components/medidor-fortaleza-clave';
import { evaluarFortalezaClave } from '@/lib/validador-clave';
import { consultarApi } from '@/lib/cliente-api';
import logo1 from '../../public/img/logo-jararankhu-transparente.png';

function IconoCandado() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="h-5 w-5">
      <rect x="4.75" y="10" width="14.5" height="10" rx="2" stroke="currentColor" strokeWidth="1.8" />
      <path d="M8 10V7.5a4 4 0 018 0V10M12 14v2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function IconoAlerta() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0">
      <path d="M12 3.5L21 20H3L12 3.5z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M12 9v4.5M12 16.8v.1" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export default function PaginaCambioClave() {
  const navegador = useRouter();
  const { usuario, cerrarSesion, actualizarUsuario } = useSesion();

  const [nuevaClave, establecerNuevoClave] = useState('');
  const [confirmarClave, establecerConfirmarClave] = useState('');

  const [mostrarNuevo, establecerMostrarNuevo] = useState(false);
  const [mostrarConfirmacion, establecerMostrarConfirmacion] = useState(false);

  const [enviandoFormulario, establecerEnviandoFormulario] = useState(false);
  const [error, establecerError] = useState<string | null>(null);
  const [exito, establecerExito] = useState(false);

  const resultadoClave = evaluarFortalezaClave(nuevaClave);

  const confirmarFormulario = async (e: React.FormEvent) => {
    e.preventDefault();
    establecerError(null);

    if (nuevaClave !== confirmarClave) {
      establecerError('Las contraseñas no coinciden. Verifica e intenta nuevamente.');
      return;
    }

    if (!resultadoClave.esValida) {
      establecerError('La nueva contraseña es demasiado débil. Debe ser al menos nivel Intermedio (mínimo 8 caracteres combinando al menos 2 tipos).');
      return;
    }

    establecerEnviandoFormulario(true);
    try {
      await consultarApi('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ newPassword: nuevaClave }),
      });

      establecerExito(true);
      actualizarUsuario({ mustChangePassword: false });

      setTimeout(() => {
        navegador.push(obtenerRutaInicial(usuario));
      }, 1600);
    } catch (errorCapturado: unknown) {
      establecerError(errorCapturado instanceof Error ? errorCapturado.message : 'Error al actualizar la contraseña');
    } finally {
      establecerEnviandoFormulario(false);
    }
  };

  return (
    <main className="relative grid min-h-screen w-full overflow-hidden bg-[#0d1528] lg:grid-cols-[1fr_1fr]">
      {/* Luces decorativas */}
      <div aria-hidden="true" className="pointer-events-none absolute -left-32 -top-32 h-96 w-96 rounded-full bg-[#7c5cff]/15 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-32 -right-24 h-96 w-96 rounded-full bg-[#C659A2]/15 blur-3xl" />

      {/* Lado izquierdo (Logo grande centrado, visible en pantallas grandes) */}
      <section className="relative hidden min-h-screen items-center justify-center px-12 py-12 lg:flex xl:px-20">
        <Image
          src={logo1}
          alt="Jararankhu Anticafé"
          priority
          className="h-auto w-full max-w-[35rem] drop-shadow-[0_18px_28px_rgba(0,0,0,.5)]"
        />
      </section>

      {/* Lado derecho (Formulario centrado y responsivo) */}
      <section className="relative flex min-h-screen items-center justify-center px-5 py-8 sm:px-10 lg:px-14">
        <div className="w-full max-w-md">
          <div className="jar-enter rounded-[2rem] border border-white/10 bg-[#121a2e]/95 p-6 shadow-[0_30px_80px_rgba(0,0,0,.5)] backdrop-blur-xl sm:p-10">
            {/* Encabezado y logo en móvil */}
            <div className="mb-6 text-center">
              <Image
                src={logo1}
                alt="Jararankhu Anticafé"
                priority
                className="mx-auto mb-5 h-auto w-full max-w-[11rem] lg:hidden"
              />

              <div className="mx-auto mb-3 h-1.5 w-16 rounded-full bg-gradient-to-r from-[#C659A2] via-[#FA924B] to-[#FDD263]" />
              <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#7dd3fc]">
                Seguridad de la cuenta
              </p>
              <h1 className="mt-1.5 bg-gradient-to-r from-white to-[#d8b4fe] bg-clip-text text-2xl font-extrabold tracking-[-0.04em] text-transparent sm:text-3xl">
                Establecer Contraseña
              </h1>

            </div>

            {error && (
              <div role="alert" className="mb-5 flex items-start gap-3 rounded-xl border border-[#fb7185]/35 bg-[#F86A7B]/10 p-3.5 text-xs leading-5 text-[#fda4af]">
                <IconoAlerta />
                <span>{error}</span>
              </div>
            )}

            {exito ? (
              <div className="space-y-5 text-center py-4">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#058148]/20 text-[#6ee7b7]">
                  <ShieldCheck className="h-8 w-8" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">¡Contraseña establecida exitosamente!</h3>
                  <p className="mt-1 text-xs text-slate-400">Ingresando a tu panel de trabajo...</p>
                </div>
                <div className="mx-auto h-1 w-20 overflow-hidden rounded-full bg-white/10">
                  <div className="h-full w-full animate-pulse bg-gradient-to-r from-[#7c5cff] to-[#C659A2]" />
                </div>
              </div>
            ) : !usuario ? (
              <div className="space-y-4 text-center py-3">
                <p className="text-xs text-slate-300 leading-relaxed">
                  Para establecer tu contraseña personal, primero debes iniciar sesión con tu usuario y la clave temporal proporcionada por el administrador.
                </p>
                <Link
                  href="/login"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#C659A2] via-[#F86A7B] to-[#7c5cff] px-4 py-3 text-sm font-bold text-white shadow-lg transition hover:brightness-110"
                >
                  Ir al Login con Clave Temporal
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            ) : (
              <form onSubmit={confirmarFormulario} className="space-y-4">
                {/* Nueva contraseña */}
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-300">
                    Nueva Contraseña Personal
                  </label>
                  <div className="flex items-center rounded-xl border border-white/10 bg-[#0b1220] text-slate-400 transition focus-within:border-[#7c5cff] focus-within:ring-2 focus-within:ring-[#7c5cff]/25">
                    <span className="px-3.5">
                      <IconoCandado />
                    </span>
                    <input
                      type={mostrarNuevo ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={nuevaClave}
                      onChange={(e) => establecerNuevoClave(e.target.value)}
                      placeholder="Mínimo 8 caracteres"
                      className="min-w-0 flex-1 bg-transparent py-2.5 text-sm text-white outline-none placeholder:text-slate-500"
                    />
                    <button
                      type="button"
                      onClick={() => establecerMostrarNuevo(!mostrarNuevo)}
                      className="px-3 py-2.5 text-slate-400 transition hover:text-[#7dd3fc]"
                      aria-label={mostrarNuevo ? 'Ocultar' : 'Mostrar'}
                    >
                      {mostrarNuevo ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>

                  {nuevaClave && (
                    <div className="mt-2.5">
                      <MedidorFortalezaClave resultado={resultadoClave} clave={nuevaClave} />
                    </div>
                  )}
                </div>

                {/* Confirmar contraseña */}
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-300">
                    Confirmar Nueva Contraseña
                  </label>
                  <div className={`flex items-center rounded-xl border bg-[#0b1220] text-slate-400 transition focus-within:ring-2 ${confirmarClave && confirmarClave !== nuevaClave
                      ? 'border-[#fb7185]/50 focus-within:border-[#fb7185] focus-within:ring-[#fb7185]/20'
                      : 'border-white/10 focus-within:border-[#7c5cff] focus-within:ring-[#7c5cff]/25'
                    }`}>
                    <span className="px-3.5">
                      <IconoCandado />
                    </span>
                    <input
                      type={mostrarConfirmacion ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={confirmarClave}
                      onChange={(e) => establecerConfirmarClave(e.target.value)}
                      placeholder="Repite tu nueva contraseña"
                      className="min-w-0 flex-1 bg-transparent py-2.5 text-sm text-white outline-none placeholder:text-slate-500"
                    />
                    <button
                      type="button"
                      onClick={() => establecerMostrarConfirmacion(!mostrarConfirmacion)}
                      className="px-3 py-2.5 text-slate-400 transition hover:text-[#7dd3fc]"
                      aria-label={mostrarConfirmacion ? 'Ocultar' : 'Mostrar'}
                    >
                      {mostrarConfirmacion ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  {confirmarClave && confirmarClave !== nuevaClave && (
                    <p className="mt-1 text-[11px] text-[#fda4af]">Las contraseñas no coinciden.</p>
                  )}
                </div>

                <div className="pt-2 space-y-3">
                  <button
                    type="submit"
                    disabled={enviandoFormulario}
                    className="group flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#C659A2] via-[#F86A7B] to-[#7c5cff] px-4 py-3 text-sm font-bold text-white shadow-lg shadow-[#C659A2]/25 transition hover:brightness-110 focus:outline-none focus:ring-4 focus:ring-[#7c5cff]/40 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {enviandoFormulario ? (
                      <>
                        <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/45 border-t-white" />
                        Guardando contraseña...
                      </>
                    ) : (
                      <>
                        Establecer y entrar al sistema <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </button>

                  <div className="flex items-center justify-center gap-2 pt-1 text-center">
                    <button
                      type="button"
                      onClick={cerrarSesion}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-white transition"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Cerrar sesión y volver al login
                    </button>
                  </div>
                </div>
              </form>
            )}

            <div className="mt-6 flex items-center gap-3">
              <span className="h-px flex-1 bg-white/10" />
              <span className="h-2 w-2 rounded-full bg-[#EBB744]" />
              <span className="h-px flex-1 bg-white/10" />
            </div>
            <p className="mt-3 text-center text-[11px] text-slate-500">
              Jararankhu Anticafé · Sistema de Gestión
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
