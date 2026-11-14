'use client';

import Image from 'next/image';
import React, { useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import logo1 from '../../public/img/logo-jararankhu-transparente.png';
import { KeyRound, X } from 'lucide-react';

function UserIcon() {
  return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="h-5 w-5"><circle cx="12" cy="8" r="3.25" stroke="currentColor" strokeWidth="1.8" /><path d="M4.5 20c.8-3.6 3.3-5.5 7.5-5.5s6.7 1.9 7.5 5.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>;
}

function LockIcon() {
  return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="h-5 w-5"><rect x="4.75" y="10" width="14.5" height="10" rx="2" stroke="currentColor" strokeWidth="1.8" /><path d="M8 10V7.5a4 4 0 018 0V10M12 14v2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>;
}

function ArrowRightIcon() {
  return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="h-4 w-4"><path d="M4 12h15m0 0l-5.5-5.5M19 12l-5.5 5.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

function EyeIcon({ hidden }: { hidden: boolean }) {
  return hidden ? <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="h-5 w-5"><path d="M3 3l18 18M10.6 10.7a2 2 0 002.7 2.7M9.9 5.1A10.7 10.7 0 0112 5c5.2 0 8.7 5.1 9.5 7-.3.8-1.1 2.1-2.3 3.4M6.1 6.2C4.1 7.6 2.8 10.1 2.5 12c.8 1.9 4.3 7 9.5 7 .8 0 1.6-.1 2.3-.3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg> : <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="h-5 w-5"><path d="M2.5 12S6 5 12 5s9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /><circle cx="12" cy="12" r="2.6" stroke="currentColor" strokeWidth="1.8" /></svg>;
}

function AlertIcon() {
  return <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0"><path d="M12 3.5L21 20H3L12 3.5z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /><path d="M12 9v4.5M12 16.8v.1" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>;
}

export default function LoginPage() {
  const { login } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showForgotModal, setShowForgotModal] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!username.trim() || !password) {
      setError('Completa tu usuario y contraseña para continuar.');
      return;
    }
    setIsSubmitting(true);
    try {
      await login(username.trim(), password);
    } catch (err: unknown) {
      const errorMessage = err instanceof Error ? err.message : '';

      // Verificamos si el error indica demasiados intentos (por código 429 o texto)
      if (errorMessage.includes('429') || errorMessage.toLowerCase().includes('too many requests')) {
        setError('Demasiados intentos fallidos. Por seguridad, espera unos minutos y vuelve a intentarlo.');
      } else if (errorMessage.includes('401') || errorMessage.toLowerCase().includes('unauthorized')) {
        setError('Usuario o contraseña incorrectos. Verifica tus datos.');
      } else {
        setError(errorMessage || 'No pudimos iniciar sesión. Revisa tus datos e intenta nuevamente.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="relative grid min-h-screen w-full overflow-hidden bg-[#0d1528] lg:grid-cols-[1fr_1fr]">
      <div aria-hidden="true" className="pointer-events-none absolute -left-32 -top-32 h-96 w-96 rounded-full bg-[#7c5cff]/15 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-32 -right-24 h-96 w-96 rounded-full bg-[#C659A2]/15 blur-3xl" />

      <section className="relative hidden min-h-screen items-center justify-center px-12 py-12 lg:flex xl:px-20">
        <Image src={logo1} alt="Jararankhu Anticafé" priority className="h-auto w-full max-w-[35rem] drop-shadow-[0_18px_28px_rgba(0,0,0,.5)]" />
      </section>

      <section className="relative flex min-h-screen items-center justify-center px-5 py-10 sm:px-10 lg:px-14">
        <div className="w-full max-w-md">
          <div className="jar-enter rounded-[2rem] border border-white/10 bg-[#121a2e]/95 p-10 shadow-[0_30px_80px_rgba(0,0,0,.5)] backdrop-blur-xl sm:p-10">
            <div className="mb-4 text-center">
              <Image src={logo1} alt="Jararankhu Anticafé" priority className="mx-auto mb-6 h-auto w-full max-w-[12rem] lg:hidden" />

              <div className="mx-auto mb-4 h-1.5 w-16 rounded-full bg-gradient-to-r from-[#C659A2] via-[#FA924B] to-[#FDD263]" />

              <h1 className="mt-2 bg-gradient-to-r from-white to-[#d8b4fe] bg-clip-text text-3xl font-extrabold tracking-[-0.04em] text-transparent">Iniciar sesión</h1>
              <p className="mt-2 text-sm text-slate-400">Ingresa tus credenciales para continuar</p>
            </div>

            {error && <div role="alert" className="mb-6 flex items-start gap-3 rounded-xl border border-[#fb7185]/35 bg-[#F86A7B]/10 p-4 text-sm leading-5 text-[#fda4af]"><AlertIcon />
              <span>{error}</span></div>}

            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label htmlFor="username" className="mb-2 block text-sm font-semibold text-slate-300">Usuario</label>
                <div className="flex items-center rounded-xl border border-white/10 bg-[#16213a] text-slate-400 transition focus-within:border-[#7c5cff] focus-within:ring-2 focus-within:ring-[#7c5cff]/25">
                  <span className="px-4">
                    <UserIcon />
                  </span>

                  <input id="username" type="text" value={username} onChange={(event) => setUsername(event.target.value)}
                    autoComplete="username" autoFocus required placeholder="Ingresa tu usuario"
                    className="min-w-0 flex-1 bg-transparent py-3 pr-4 text-sm text-white !outline-none !ring-0 placeholder:text-slate-500 focus:outline-none focus:ring-0 " />
                </div>
              </div>
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <label htmlFor="password" className="block text-sm font-semibold text-slate-300">Contraseña</label>
                  <button
                    type="button"
                    onClick={() => setShowForgotModal(true)}
                    className="text-xs font-semibold text-[#f0abfc] hover:text-[#7dd3fc] hover:underline"
                  >
                    ¿Olvidaste tu contraseña?
                  </button>
                </div>
                <div className="flex items-center rounded-xl border border-white/10 bg-[#16213a] text-slate-400 transition focus-within:border-[#7c5cff] focus-within:ring-2 focus-within:ring-[#7c5cff]/25">
                  <span className="px-4">
                    <LockIcon />
                  </span>

                  <input id="password" type={showPassword ? 'text' : 'password'} value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" required placeholder="Ingresa tu contraseña"
                    className="min-w-0 flex-1 bg-transparent py-3 text-sm text-white !outline-none !ring-0  placeholder:text-slate-500 focus:outline-none focus:ring-0" />
                  <button type="button" onClick={() => setShowPassword(!showPassword)} className="px-4 py-3 text-slate-400 transition hover:text-[#7dd3fc]" aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}><EyeIcon hidden={showPassword} />
                  </button>
                </div>
              </div>
              <div className="mt-4 mb-4 flex items-center gap-2">
                <span className="h-px flex-1 bg-white/10" />
                <span className="h-2 w-2 rounded-full bg-[#EBB744]" />
                <span className="h-px flex-1 bg-white/10" />
              </div>
              <button type="submit" disabled={isSubmitting} className="group flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#C659A2] via-[#F86A7B] to-[#7c5cff] px-4 py-3.5 text-sm font-bold text-white shadow-lg shadow-[#C659A2]/25 transition hover:brightness-110 focus:outline-none focus:ring-4 focus:ring-[#7c5cff]/40 disabled:cursor-not-allowed disabled:opacity-60">{isSubmitting ? <><span className="h-4 w-4 animate-spin rounded-full border-2 border-white/45 border-t-white" />Iniciando sesión...</> : <>Ingresar al sistema <ArrowRightIcon /></>}</button>
            </form>
          </div>
        </div>
      </section>

      {/* Modal Ayuda Recuperación de Contraseña */}
      {showForgotModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-5 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-3xl border border-white/10 bg-[#121a2e] p-6 text-slate-100 shadow-2xl space-y-4">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2.5">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#7c5cff] to-[#C659A2] text-white">
                  <KeyRound className="h-5 w-5" />
                </span>
                <h3 className="font-extrabold text-base text-white">¿Olvidaste tu contraseña?</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowForgotModal(false)}
                className="text-slate-400 hover:text-white"
                aria-label="Cerrar"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="text-xs leading-relaxed text-slate-300">
              Pana, no te preocupes: para restablecer tu contraseña, <strong>solicítalo directamente al Administrador del sistema</strong>.
            </p>
            <div className="rounded-xl border border-white/10 bg-[#0b1220] p-3 text-xs space-y-1.5 text-slate-400">
              <p className="font-semibold text-slate-200">El proceso es muy rápido:</p>
              <p>1. El administrador generará una contraseña temporal en su panel.</p>
              <p>2. Te entregará esa clave temporal.</p>
              <p>3. Al iniciar sesión, el sistema te pedirá cambiarla inmediatamente por la tuya.</p>
            </div>
            <button
              type="button"
              onClick={() => setShowForgotModal(false)}
              className="w-full rounded-xl bg-gradient-to-r from-[#C659A2] to-[#7c5cff] py-2.5 text-xs font-bold text-white hover:brightness-110"
            >
              Entendido
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
