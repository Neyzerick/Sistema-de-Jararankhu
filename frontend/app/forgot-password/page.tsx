'use client';

import Image from 'next/image';
import Link from 'next/link';
import React, { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { apiFetch } from '@/lib/api';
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
    } catch (err: any) {
      setError(err.message || 'Ocurrió un error al procesar tu solicitud.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="grid min-h-screen w-full bg-[#1C2627] lg:grid-cols-[1fr_1fr]">
      <section className="hidden min-h-screen items-center justify-center bg-[#1C2627] px-12 py-12 lg:flex xl:px-20">
        <Image
          src={logo1}
          alt="Jararankhu Anticafé"
          priority
          className="h-auto w-full max-w-[35rem] drop-shadow-[0_18px_28px_rgba(0,0,0,.35)]"
        />
      </section>

      <section className="flex min-h-screen items-center justify-center bg-[#1C2627] px-5 py-10 sm:px-10 lg:bg-white lg:px-14">
        <div className="w-full max-w-md">
          <div className="rounded-[2rem] bg-gradient-to-br from-[#086CA2] via-[#C659A2] via-55% to-[#FDD263] p-[2px] shadow-[0_20px_55px_rgba(138,69,89,.18)]">
            <div className="rounded-[calc(2rem-2px)] bg-white px-6 py-8 sm:px-10 sm:py-10">
              <div className="mb-8 text-center">
                <Image
                  src={logo2}
                  alt="Jararankhu Anticafé"
                  priority
                  className="mx-auto mb-6 h-auto w-full max-w-[12rem] lg:hidden"
                />
                <div className="mx-auto mb-4 h-1.5 w-16 rounded-full bg-gradient-to-r from-[#C659A2] via-[#FA924B] to-[#FDD263]" />
                <p className="text-xs font-bold uppercase tracking-[0.22em] text-[#AB3488]">
                  Recuperación de Cuenta
                </p>
                <h1 className="mt-2 text-2xl sm:text-3xl font-extrabold tracking-[-0.04em] text-[#1C2627]">
                  ¿Olvidaste tu contraseña?
                </h1>
                <p className="mt-2 text-xs sm:text-sm text-slate-500">
                  Ingresa tu correo para recibir el enlace de restablecimiento
                </p>
              </div>

              {error && (
                <div
                  role="alert"
                  className="mb-6 flex items-start gap-3 rounded-xl border border-[#F86A7B]/45 bg-[#F86A7B]/10 p-4 text-sm leading-5 text-[#8A4559]"
                >
                  <AlertIcon />
                  <span>{error}</span>
                </div>
              )}

              {submittedMessage ? (
                <div className="space-y-6 text-center">
                  <div className="rounded-2xl border border-[#058148]/25 bg-[#058148]/10 p-5 text-sm text-[#058148] leading-relaxed">
                    <p className="font-bold text-base mb-1">Solicitud recibida</p>
                    <p>{submittedMessage}</p>
                    <p className="mt-3 text-xs text-stone-600">
                      (En entorno de desarrollo, el enlace de restablecimiento se muestra en la consola del servidor backend).
                    </p>
                  </div>

                  <Link
                    href="/login"
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#086CA2] to-[#C659A2] px-4 py-3.5 text-sm font-bold text-white shadow-lg transition hover:brightness-105"
                  >
                    Volver al inicio de sesión
                  </Link>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-5">
                  <div>
                    <label htmlFor="email" className="mb-2 block text-sm font-semibold text-[#1C2627]">
                      Correo Electrónico
                    </label>
                    <div className="flex items-center rounded-xl border border-[#E388BB] bg-[#fffafb] text-[#AB3488] transition focus-within:border-[#086CA2] focus-within:ring-4 focus-within:ring-[#0387C0]/15">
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
                        className="min-w-0 flex-1 bg-transparent py-3 pr-4 text-sm text-[#1C2627] outline-none placeholder:text-[#8A4559]/60"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="group flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#C659A2] via-[#F86A7B] to-[#FA924B] px-4 py-3.5 text-sm font-bold text-white shadow-lg shadow-[#C659A2]/25 transition hover:brightness-105 focus:outline-none focus:ring-4 focus:ring-[#E388BB]/50 disabled:cursor-not-allowed disabled:opacity-60"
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

                  <div className="text-center pt-2">
                    <Link
                      href="/login"
                      className="text-xs font-semibold text-[#AB3488] hover:text-[#086CA2] hover:underline"
                    >
                      ← Volver a Iniciar Sesión
                    </Link>
                  </div>
                </form>
              )}

              <div className="mt-8 flex items-center gap-3">
                <span className="h-px flex-1 bg-[#E388BB]/45" />
                <span className="h-2 w-2 rounded-full bg-[#EBB744]" />
                <span className="h-px flex-1 bg-[#E388BB]/45" />
              </div>
              <p className="mt-4 text-center text-xs text-[#8A4559]">
                Sistema de gestión · Jararankhu Anticafé
              </p>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
