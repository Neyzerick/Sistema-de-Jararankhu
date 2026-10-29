'use client';

import Image from 'next/image';
import Link from 'next/link';
import React, { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { getErrorMessage } from '@/lib/errors';
import logo1 from '../../public/img/logo-jararankhu-transparente.png';
import logo2 from '../../public/img/logo-letras-negras.png';

function MailIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="h-5 w-5">
      <path
        d="M3 7a2 2 0 012-2h14a2 2 0 012 2v10a2 2 0 01-2 2H5a2 2 0 01-2-2V7z"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <path
        d="M3 7l9 6 9-6"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function AlertIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0">
      <path
        d="M12 3.5L21 20H3L12 3.5z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path d="M12 9v4.5M12 16.8v.1" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedMessage, setSubmittedMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!email.trim()) {
      setError('Por favor ingresa tu correo electrónico.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await apiFetch<{ message: string }>('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim() }),
      });
      setSubmittedMessage(
        res.message ||
          'Si existe una cuenta asociada a este correo, recibirás instrucciones para restablecer tu contraseña.'
      );
    } catch (err) {
      setError(getErrorMessage(err, 'Ocurrió un error al procesar tu solicitud.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="relative grid min-h-screen w-full overflow-hidden bg-[#0d1528] lg:grid-cols-[1fr_1fr]">
      <div aria-hidden="true" className="pointer-events-none absolute -left-32 -top-32 h-96 w-96 rounded-full bg-[#7c5cff]/15 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-32 -right-24 h-96 w-96 rounded-full bg-[#C659A2]/15 blur-3xl" />

      <section className="relative hidden min-h-screen items-center justify-center px-12 py-12 lg:flex xl:px-20">
        <Image
          src={logo1}
          alt="Jararankhu Anticafé"
          priority
          className="h-auto w-full max-w-[35rem] drop-shadow-[0_18px_28px_rgba(0,0,0,.5)]"
        />
      </section>

      <section className="relative flex min-h-screen items-center justify-center px-5 py-10 sm:px-10 lg:px-14">
        <div className="w-full max-w-md">
          <div className="jar-enter rounded-[2rem] border border-white/10 bg-[#121a2e]/95 p-6 shadow-[0_30px_80px_rgba(0,0,0,.5)] backdrop-blur-xl sm:p-10">
            <div className="mb-8 text-center">
              <Image
                src={logo2}
                alt="Jararankhu Anticafé"
                priority
                className="mx-auto mb-6 h-auto w-full max-w-[12rem] lg:hidden"
              />
              <div className="mx-auto mb-4 h-1.5 w-16 rounded-full bg-gradient-to-r from-[#C659A2] via-[#FA924B] to-[#FDD263]" />
              <p className="text-xs font-bold uppercase tracking-[0.22em] text-[#7dd3fc]">
                Recuperación de Cuenta
              </p>
              <h1 className="mt-2 bg-gradient-to-r from-white to-[#d8b4fe] bg-clip-text text-2xl font-extrabold tracking-[-0.04em] text-transparent sm:text-3xl">
                ¿Olvidaste tu contraseña?
              </h1>
              <p className="mt-2 text-xs text-slate-400 sm:text-sm">
                Ingresa tu correo para recibir el enlace de restablecimiento
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="mb-6 flex items-start gap-3 rounded-xl border border-[#fb7185]/35 bg-[#F86A7B]/10 p-4 text-sm leading-5 text-[#fda4af]"
              >
                <AlertIcon />
                <span>{error}</span>
              </div>
            )}

            {submittedMessage ? (
              <div className="space-y-6 text-center">
                <div className="rounded-2xl border border-[#34d399]/35 bg-[#058148]/15 p-5 text-sm leading-relaxed text-[#6ee7b7]">
                  <p className="mb-1 text-base font-bold">Solicitud recibida</p>
                  <p>{submittedMessage}</p>
                  <p className="mt-3 text-xs text-slate-400">
                    (En entorno de desarrollo, el enlace de restablecimiento se muestra en la consola del servidor backend).
                  </p>
                </div>

                <Link
                  href="/login"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#C659A2] to-[#7c5cff] px-4 py-3.5 text-sm font-bold text-white shadow-lg transition hover:brightness-110"
                >
                  Volver al inicio de sesión
                </Link>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5">
                <div>
                  <label htmlFor="email" className="mb-2 block text-sm font-semibold text-slate-300">
                    Correo Electrónico
                  </label>
                  <div className="flex items-center rounded-xl border border-white/10 bg-[#0b1220] text-slate-400 transition focus-within:border-[#7c5cff] focus-within:ring-2 focus-within:ring-[#7c5cff]/25">
                    <span className="px-4">
                      <MailIcon />
                    </span>
                    <input
                      id="email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      autoFocus
                      placeholder="tu.correo@ejemplo.com"
                      className="min-w-0 flex-1 bg-transparent py-3 pr-4 text-sm text-white outline-none placeholder:text-slate-500"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="group flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#C659A2] via-[#F86A7B] to-[#7c5cff] px-4 py-3.5 text-sm font-bold text-white shadow-lg shadow-[#C659A2]/25 transition hover:brightness-110 focus:outline-none focus:ring-4 focus:ring-[#7c5cff]/40 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isSubmitting ? (
                    <>
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/45 border-t-white" />
                      Enviando enlace...
                    </>
                  ) : (
                    <>
                      Enviar instrucciones de recuperación
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>

                <div className="pt-2 text-center">
                  <Link
                    href="/login"
                    className="text-xs font-semibold text-[#f0abfc] hover:text-[#7dd3fc] hover:underline"
                  >
                    ← Volver a Iniciar Sesión
                  </Link>
                </div>
              </form>
            )}

            <div className="mt-8 flex items-center gap-3">
              <span className="h-px flex-1 bg-white/10" />
              <span className="h-2 w-2 rounded-full bg-[#EBB744]" />
              <span className="h-px flex-1 bg-white/10" />
            </div>
            <p className="mt-4 text-center text-xs text-slate-500">
              Sistema de gestión · Jararankhu Anticafé
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
