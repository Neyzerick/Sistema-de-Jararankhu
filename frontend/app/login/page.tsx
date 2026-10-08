'use client';

import Image from 'next/image';
import React, { useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import logo1 from '../../public/img/logo-jararankhu-transparente.png';
import logo2 from '../../public/img/logo-letras-negras.png';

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
      setError(err instanceof Error ? err.message : 'No pudimos iniciar sesión. Revisa tus datos e intenta nuevamente.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="grid min-h-screen w-full bg-[#1C2627] lg:grid-cols-[1fr_1fr]">
      <section className="hidden min-h-screen items-center justify-center bg-[#1C2627] px-12 py-12 lg:flex xl:px-20">
        <Image src={logo1} alt="Jararankhu Anticafé" priority className="h-auto w-full max-w-[35rem] drop-shadow-[0_18px_28px_rgba(0,0,0,.35)]" />
      </section>

      <section className="flex min-h-screen items-center justify-center bg-[#1C2627] px-5 py-10 sm:px-10 lg:bg-white lg:px-14">
        <div className="w-full max-w-md">
          <div className="rounded-[2rem] bg-gradient-to-br from-[#086CA2] via-[#C659A2] via-55% to-[#FDD263] p-[2px] shadow-[0_20px_55px_rgba(138,69,89,.18)]">
            <div className="rounded-[calc(2rem-2px)] bg-white px-6 py-8 sm:px-10 sm:py-10">
              <div className="mb-8 text-center">
                <Image src={logo2} alt="Jararankhu Anticafé" priority className="mx-auto mb-6 h-auto w-full max-w-[12rem] lg:hidden" />
                <div className="mx-auto mb-4 h-1.5 w-16 rounded-full bg-gradient-to-r from-[#C659A2] via-[#FA924B] to-[#FDD263]" />
                <p className="text-xs font-bold uppercase tracking-[0.22em] text-[#AB3488]">Jararankhu Anticafé</p>
                <h1 className="mt-2 text-3xl font-extrabold tracking-[-0.04em] text-[#1C2627]">Iniciar sesión</h1>
                <p className="mt-2 text-sm text-slate-500">Ingresa tus credenciales para continuar</p>
              </div>

              {error && <div role="alert" className="mb-6 flex items-start gap-3 rounded-xl border border-[#F86A7B]/45 bg-[#F86A7B]/10 p-4 text-sm leading-5 text-[#8A4559]"><AlertIcon />
                <span>{error}</span></div>}

              <form onSubmit={handleSubmit} className="space-y-5">
                <div>
                  <label htmlFor="username" className="mb-2 block text-sm font-semibold text-[#1C2627]">Usuario</label>
                  <div className="flex items-center rounded-xl border border-[#E388BB] bg-[#fffafb] text-[#AB3488] transition focus-within:border-[#086CA2] focus-within:ring-4 focus-within:ring-[#0387C0]/15"><span className="px-4"><UserIcon /></span><input id="username" type="text" value={username} onChange={(event) => setUsername(event.target.value)} autoComplete="username" autoFocus required placeholder="Ingresa tu usuario" className="min-w-0 flex-1 bg-transparent py-3 pr-4 text-sm text-[#1C2627] outline-none placeholder:text-[#8A4559]/60" /></div>
                </div>
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <label htmlFor="password" className="block text-sm font-semibold text-[#1C2627]">Contraseña</label>
                    <a href="/forgot-password" className="text-xs font-semibold text-[#AB3488] hover:text-[#086CA2] hover:underline">
                      ¿Olvidaste tu contraseña?
                    </a>
                  </div>
                  <div className="flex items-center rounded-xl border border-[#E388BB] bg-[#fffafb] text-[#AB3488] transition focus-within:border-[#086CA2] focus-within:ring-4 focus-within:ring-[#0387C0]/15"><span className="px-4"><LockIcon /></span><input id="password" type={showPassword ? 'text' : 'password'} value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" required placeholder="Ingresa tu contraseña" className="min-w-0 flex-1 bg-transparent py-3 text-sm text-[#1C2627] outline-none placeholder:text-[#8A4559]/60" /><button type="button" onClick={() => setShowPassword(!showPassword)} className="px-4 py-3 text-[#AB3488] transition hover:text-[#0387C0]" aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}><EyeIcon hidden={showPassword} /></button></div>
                </div>
                <button type="submit" disabled={isSubmitting} className="group flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#C659A2] via-[#F86A7B] to-[#FA924B] px-4 py-3.5 text-sm font-bold text-white shadow-lg shadow-[#C659A2]/25 transition hover:brightness-105 focus:outline-none focus:ring-4 focus:ring-[#E388BB]/50 disabled:cursor-not-allowed disabled:opacity-60">{isSubmitting ? <><span className="h-4 w-4 animate-spin rounded-full border-2 border-white/45 border-t-white" />Iniciando sesión...</> : <>Ingresar al sistema <ArrowRightIcon /></>}</button>
              </form>

              <div className="mt-8 flex items-center gap-3"><span className="h-px flex-1 bg-[#E388BB]/45" /><span className="h-2 w-2 rounded-full bg-[#EBB744]" /><span className="h-px flex-1 bg-[#E388BB]/45" /></div>
              <p className="mt-4 text-center text-xs text-[#8A4559]">Sistema de gestión · Jararankhu Anticafé</p>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
