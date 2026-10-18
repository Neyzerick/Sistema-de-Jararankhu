'use client';

import React from 'react';
import {
  ArrowRight,
  Clock3,
  Coffee,
  FileText,
  Minus,
  Plus,
  Shield,
  UserRound,
  Users,
  X,
} from 'lucide-react';

export type CheckInForm = {
  clientName: string;
  peopleCount: number;
  requestedHours: number;
  notes: string;
};

export function RegisterGroupModal({
  open,
  form,
  username,
  submitting,
  onChange,
  onClose,
  onSubmit,
}: {
  open: boolean;
  form: CheckInForm;
  username?: string;
  submitting?: boolean;
  onChange: (next: CheckInForm) => void;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-start justify-center overflow-y-auto bg-[#0b1220]/75 p-4 pt-10 pb-10 backdrop-blur-md sm:p-6 sm:pt-10 sm:pb-10">
      <div
        className="jar-fade-scale relative w-full max-w-[42rem] overflow-hidden rounded-[1.75rem] border border-white/10 bg-[#10192e] p-6 shadow-[0_30px_80px_rgba(0,0,0,.55)] sm:p-8"
        role="dialog"
        aria-modal="true"
        aria-labelledby="register-group-title"
      >
        <div className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-[#C659A2]/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-16 left-10 h-32 w-32 rounded-full bg-[#0387C0]/15 blur-3xl" />

        <div className="relative mb-6 flex items-start justify-between gap-4 border-b border-white/10 pb-5">
          <div className="flex items-start gap-3">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#7c5cff] to-[#C659A2] text-white shadow-[0_10px_24px_rgba(124,92,255,.4)]">
              <Users className="h-5 w-5" />
            </span>
            <div>
              <h3 id="register-group-title" className="bg-gradient-to-r from-white to-[#d8b4fe] bg-clip-text text-2xl font-extrabold tracking-tight text-transparent">
                Registrar Grupo
              </h3>
              <p className="mt-0.5 text-sm text-slate-400">Inicia la estadía de un nuevo grupo de personas</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-slate-400 transition hover:bg-white/8 hover:text-white"
            aria-label="Cerrar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={onSubmit} className="relative space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-2 block text-xs font-bold text-slate-300">
                Nombre o Identificador del Grupo *
              </label>
              <input
                type="text"
                required
                placeholder="Ej: Grupo Amigos, Familia Pérez, Mesa 1..."
                value={form.clientName}
                onChange={(e) => onChange({ ...form, clientName: e.target.value })}
                className="w-full rounded-2xl border border-white/10 bg-[#0b1220] px-4 py-3 text-sm font-semibold text-slate-200 outline-none placeholder:text-slate-500 focus:border-[#7c5cff] focus:ring-2 focus:ring-[#7c5cff]/25"
              />
            </div>

            <div>
              <label className="mb-2 block text-xs font-bold text-slate-300">
                Cantidad de Personas *
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onChange({ ...form, peopleCount: Math.max(1, form.peopleCount - 1) })}
                  className="flex h-11 w-11 items-center justify-center rounded-2xl border border-white/10 bg-[#0b1220] text-slate-300 transition hover:bg-white/5 active:scale-95"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <div className="flex flex-1 items-center justify-center rounded-2xl border border-white/10 bg-[#0b1220] py-2.5 text-center font-black text-white">
                  <span className="text-lg">{form.peopleCount}</span>
                  <span className="ml-1 text-xs text-slate-400">pers.</span>
                </div>
                <button
                  type="button"
                  onClick={() => onChange({ ...form, peopleCount: form.peopleCount + 1 })}
                  className="flex h-11 w-11 items-center justify-center rounded-2xl border border-white/10 bg-[#0b1220] text-slate-300 transition hover:bg-white/5 active:scale-95"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Banner Cronómetro Abierto */}
          <div className="rounded-2xl border border-white/10 bg-gradient-to-br from-[#10192e] to-[#0b1220] p-4">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#0387C0] to-[#7c5cff] text-white shadow-md">
                <Clock3 className="h-5 w-5 animate-pulse" />
              </span>
              <div>
                <h4 className="text-sm font-extrabold text-white">Cronómetro Abierto · Control de Tiempo</h4>
                <p className="text-xs text-slate-400">
                  El cronómetro inicia inmediatamente. Puedes finalizar el tiempo a cada persona individualmente cuando se retire, y se cobrará en Caja.
                </p>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-white/5 pt-3">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#C659A2]/25 px-2.5 py-0.5 text-[11px] font-bold text-[#f0abfc]">
                <Coffee className="h-3.5 w-3.5" />
                Incluye 1 bebida de cortesía por persona
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0387C0]/20 px-2.5 py-0.5 text-[11px] font-bold text-[#7dd3fc]">
                <Users className="h-3.5 w-3.5" />
                Salidas individuales o grupales
              </span>
            </div>
          </div>

          <div>
            <label className="mb-2 flex items-center gap-2 text-xs font-bold text-slate-300">
              <FileText className="h-3.5 w-3.5 text-slate-400" />
              Observaciones / Notas (Opcional)
            </label>
            <textarea
              rows={2}
              placeholder="Ej: Cumpleaños, juegos de mesa, requerimiento especial..."
              value={form.notes}
              onChange={(e) => onChange({ ...form, notes: e.target.value })}
              className="w-full resize-y rounded-2xl border border-white/10 bg-[#0b1220] px-4 py-3 text-sm text-slate-200 outline-none placeholder:text-slate-500 focus:border-[#7c5cff] focus:ring-2 focus:ring-[#7c5cff]/25"
            />
          </div>

          <p className="flex items-center gap-2 text-xs text-slate-500">
            <UserRound className="h-3.5 w-3.5" />
            Atendido por: <span className="font-bold text-slate-200">@{username}</span>
          </p>

          <div className="flex flex-col gap-3 pt-1 sm:flex-row">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl border border-white/12 bg-transparent py-3 text-sm font-bold text-slate-300 transition hover:bg-white/5"
            >
              <X className="h-4 w-4" />
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#C659A2] via-[#7c5cff] to-[#0387C0] py-3 text-sm font-extrabold text-white shadow-[0_12px_28px_rgba(124,92,255,.35)] transition hover:brightness-110 disabled:opacity-50"
            >
              <Users className="h-4 w-4" />
              {submitting ? 'Registrando...' : 'Iniciar Estadía'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
