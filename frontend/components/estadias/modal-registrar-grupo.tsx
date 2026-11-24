'use client';

import React from 'react';
import {
  ArrowRight,
  Clock3,
  FileText,
  Minus,
  Plus,
  Tv,
  UserRound,
  Users,
  X,
} from 'lucide-react';

export type FormularioRegistroGrupo = {
  cantidadPersonas: number;
  usaTv: boolean;
  notas: string;
};

// El modal edita los datos del registro. La pantalla de Caja envía el formulario y el grupo queda pendiente.
export function ModalRegistrarGrupo({
  abierto,
  formulario,
  nombreUsuario,
  enviando,
  alCambiar,
  alCerrar,
  alConfirmar,
}: {
  abierto: boolean;
  formulario: FormularioRegistroGrupo;
  nombreUsuario?: string;
  enviando?: boolean;
  alCambiar: (siguiente: FormularioRegistroGrupo) => void;
  alCerrar: () => void;
  alConfirmar: (e: React.FormEvent) => void;
}) {
  if (!abierto) return null;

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
              <Clock3 className="h-6 w-6" />
            </span>
            <div>
              <h3 id="register-group-title" className="bg-gradient-to-r from-white to-[#d8b4fe] bg-clip-text text-2xl font-extrabold tracking-tight text-transparent">
                Registrar grupo
              </h3>
              <p className="mt-0.5 text-sm text-slate-400">El grupo se identificará por la hora en que inicie la estadía.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={alCerrar}
            className="rounded-xl p-2 text-slate-400 transition hover:bg-white/8 hover:text-white"
            aria-label="Cerrar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={alConfirmar} className="relative space-y-5">
          <div className="grid grid-cols-1 gap-4">
            {/* Cantidad de Personas */}
            <div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => alCambiar({ ...formulario, cantidadPersonas: Math.max(1, formulario.cantidadPersonas - 1) })}
                  className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/10 bg-[#0b1220] text-slate-300 transition hover:bg-white/5 active:scale-95"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <div className="flex flex-1 items-center justify-center rounded-2xl border border-white/10 bg-[#0b1220] py-3 text-center font-black text-white">
                  <span className="text-xl">{formulario.cantidadPersonas}</span>
                  <span className="ml-1 text-xs text-slate-400">personas</span>
                </div>
                <button
                  type="button"
                  onClick={() => alCambiar({ ...formulario, cantidadPersonas: formulario.cantidadPersonas + 1 })}
                  className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/10 bg-[#0b1220] text-slate-300 transition hover:bg-white/5 active:scale-95"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>


          <button
            type="button"
            aria-pressed={formulario.usaTv}
            onClick={() => alCambiar({ ...formulario, usaTv: !formulario.usaTv })}
            className={`flex w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left text-sm font-bold transition ${formulario.usaTv
              ? 'border-emerald-400/60 bg-emerald-400/10 text-emerald-200'
              : 'border-white/10 bg-[#0b1220] text-slate-200 hover:bg-white/5'
            }`}
          >
            <span className="flex items-center gap-2">
              <Tv className="h-5 w-5 shrink-0" />
              Añadir TV
            </span>
            <span className="text-right text-xs">{formulario.usaTv ? 'Añadida · ' : ''}Bs 15, cargo único</span>
          </button>

          <div>
            <label className="mb-2 flex items-center gap-2 text-xs font-bold text-slate-300">
              <FileText className="h-3.5 w-3.5 text-slate-400" />
              Observaciones / Notas (Opcional)
            </label>
            <textarea
              rows={2}
              placeholder="Ej: Cumpleaños, juegos de mesa, requerimiento especial..."
              value={formulario.notas}
              onChange={(e) => alCambiar({ ...formulario, notas: e.target.value })}
              className="w-full resize-y rounded-2xl border border-white/10 bg-[#0b1220] px-4 py-3 text-sm text-slate-200 outline-none placeholder:text-slate-500 focus:border-[#7c5cff] focus:ring-2 focus:ring-[#7c5cff]/25"
            />
          </div>

          <p className="flex items-center gap-2 text-xs text-slate-500">
            <UserRound className="h-3.5 w-3.5" />
            Atendido por: <span className="font-bold text-slate-200">@{nombreUsuario}</span>
          </p>

          <div className="flex flex-col gap-3 pt-1 sm:flex-row">
            <button
              type="button"
              onClick={alCerrar}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl border border-white/12 bg-transparent py-3 text-sm font-bold text-slate-300 transition hover:bg-white/5"
            >
              <X className="h-4 w-4" />
              Cancelar
            </button>
            <button
              type="submit"
              disabled={enviando}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#C659A2] via-[#7c5cff] to-[#0387C0] py-3 text-sm font-extrabold text-white shadow-[0_12px_28px_rgba(124,92,255,.35)] transition hover:brightness-110 disabled:opacity-50"
            >
              <Users className="h-4 w-4" />
              {enviando ? 'Registrando...' : 'Siguiente'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
