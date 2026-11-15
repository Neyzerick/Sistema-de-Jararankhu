'use client';

import React from 'react';
import {
  ArrowRight,
  Clock3,
  FileText,
  ShoppingBag,
  User,
  UserRound,
  X,
} from 'lucide-react';

export type ExternalSaleForm = {
  clientName?: string;
  notes: string;
};

export function RegisterExternalSaleModal({
  open,
  form,
  username,
  submitting,
  onChange,
  onClose,
  onSubmit,
}: {
  open: boolean;
  form: ExternalSaleForm;
  username?: string;
  submitting?: boolean;
  onChange: (next: ExternalSaleForm) => void;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}) {
  if (!open) return null;

  const now = new Date();
  const current24hTime = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;

  return (
    <div className="fixed inset-0 z-[100] flex items-start justify-center overflow-y-auto bg-[#0b1220]/75 p-4 pt-10 pb-10 backdrop-blur-md sm:p-6 sm:pt-10 sm:pb-10">
      <div
        className="jar-fade-scale relative w-full max-w-[38rem] overflow-hidden rounded-[1.75rem] border border-emerald-500/20 bg-[#10192e] p-6 shadow-[0_30px_80px_rgba(0,0,0,.55)] sm:p-8"
        role="dialog"
        aria-modal="true"
        aria-labelledby="register-external-sale-title"
      >
        <div className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-emerald-500/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-16 left-10 h-32 w-32 rounded-full bg-[#0387C0]/15 blur-3xl" />

        <div className="relative mb-6 flex items-start justify-between gap-4 border-b border-white/10 pb-5">
          <div className="flex items-start gap-3">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#10b981] to-[#047857] text-white shadow-[0_10px_24px_rgba(16,185,129,.35)]">
              <ShoppingBag className="h-6 w-6" />
            </span>
            <div>
              <h3 id="register-external-sale-title" className="bg-gradient-to-r from-white to-[#a7f3d0] bg-clip-text text-2xl font-extrabold tracking-tight text-transparent">
                Nueva Venta Externa
              </h3>
              <p className="mt-0.5 text-sm text-slate-400">
                Venta directa de cafetería/productos sin permanencia ni costo de sala de juegos.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-slate-400 transition hover:bg-white/8 hover:text-white cursor-pointer"
            aria-label="Cerrar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={onSubmit} className="relative space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {/* Hora del pedido (24h) – Se toma automáticamente como identificador */}
            <div>
              <label className="mb-2 block text-xs font-bold text-slate-300 flex items-center justify-between">
                <span>Hora del Pedido</span>
                <span className="text-[10px] text-[#34d399] font-bold">✓ Auto-generada</span>
              </label>
              <div className="flex items-center gap-2 rounded-2xl border border-[#34d399]/30 bg-[#34d399]/5 px-4 py-3">
                <Clock3 className="h-5 w-5 text-[#34d399] shrink-0" />
                <span className="text-2xl font-black tracking-wider text-[#38bdf8]">
                  {current24hTime}
                </span>
              </div>
            </div>

            {/* Referencia o Nombre del Cliente */}
            <div>
              <label className="mb-2 block text-xs font-bold text-slate-300 flex items-center gap-1.5">
                <User className="h-3.5 w-3.5 text-slate-400" />
                Cliente / Referencia (Opcional)
              </label>
              <input
                type="text"
                placeholder="Ej. Mostrador, Para llevar, Juan..."
                value={form.clientName || ''}
                onChange={(e) => onChange({ ...form, clientName: e.target.value })}
                className="w-full rounded-2xl border border-white/10 bg-[#0b1220] px-4 py-3 text-sm text-slate-200 outline-none placeholder:text-slate-500 focus:border-emerald-400 focus:ring-2 focus:ring-emerald-400/25"
              />
            </div>
          </div>

          {/* Notas u observaciones */}
          <div>
            <label className="mb-2 flex items-center gap-2 text-xs font-bold text-slate-300">
              <FileText className="h-3.5 w-3.5 text-slate-400" />
              Observaciones del Pedido (Opcional)
            </label>
            <textarea
              rows={2}
              placeholder="Ej: Con poco hielo, sin azúcar, empaque para llevar..."
              value={form.notes}
              onChange={(e) => onChange({ ...form, notes: e.target.value })}
              className="w-full resize-y rounded-2xl border border-white/10 bg-[#0b1220] px-4 py-3 text-sm text-slate-200 outline-none placeholder:text-slate-500 focus:border-emerald-400 focus:ring-2 focus:ring-emerald-400/25"
            />
          </div>

          <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-3 text-xs text-emerald-200 flex items-center justify-between">
            <span className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>Personas a cobrar: <strong>1 persona</strong> · Tarifa por tiempo: <strong>Bs 0.00</strong></span>
            </span>
            <span className="font-bold text-emerald-300 uppercase text-[10px]">Solo productos</span>
          </div>

          <p className="flex items-center gap-2 text-xs text-slate-500">
            <UserRound className="h-3.5 w-3.5" />
            Atendido por: <span className="font-bold text-slate-200">@{username}</span>
          </p>

          <div className="flex flex-col gap-3 pt-1 sm:flex-row">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl border border-white/12 bg-transparent py-3 text-sm font-bold text-slate-300 transition hover:bg-white/5 cursor-pointer"
            >
              <X className="h-4 w-4" />
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#10b981] via-[#059669] to-[#047857] py-3 text-sm font-extrabold text-white shadow-[0_10px_24px_rgba(16,185,129,.35)] transition hover:brightness-110 active:scale-[0.98] disabled:opacity-40 cursor-pointer"
            >
              {submitting ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                  <span>Creando pedido...</span>
                </>
              ) : (
                <>
                  <span>Continuar al Pedido</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
