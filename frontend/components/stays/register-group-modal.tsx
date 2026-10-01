'use client';

import React from 'react';
import {
  ArrowRight,
  Clock3,
  Coffee,
  Coins,
  FileText,
  Info,
  Minus,
  Plus,
  Shield,
  Sun,
  Table2,
  UserRound,
  Users,
  X,
} from 'lucide-react';

export type CheckInForm = {
  clientName: string;
  peopleCount: number;
  requestedHours: number;
  tableId: string;
  notes: string;
};

type TableOption = {
  id: string;
  name: string;
  capacity: number;
  isAvailable: boolean;
};

const HOUR_PACKAGES = [
  { h: 1, rate: 6, label: '1 Hora' },
  { h: 2, rate: 11, label: '2 Horas' },
  { h: 3, rate: 15, label: '3 Horas' },
  { h: 4, rate: 18, label: '4 Horas' },
  { h: 5, rate: 21, label: '5 Horas' },
  { h: 6, rate: 24, label: '6 Horas' },
  { h: 7, rate: 26, label: '7 Horas' },
  { h: 8, rate: 28, label: '8 Horas' },
];

export function RegisterGroupModal({
  open,
  form,
  tables,
  username,
  submitting,
  onChange,
  onClose,
  onSubmit,
}: {
  open: boolean;
  form: CheckInForm;
  tables: TableOption[];
  username?: string;
  submitting?: boolean;
  onChange: (next: CheckInForm) => void;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}) {
  if (!open) return null;

  const ratePerPerson = form.requestedHours >= 12 ? 30 : HOUR_PACKAGES.find((p) => p.h === form.requestedHours)?.rate ?? 6;
  const totalEstimated = ratePerPerson * form.peopleCount;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-[#0b1220]/75 p-4 backdrop-blur-md sm:p-6">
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
          <div>
            <label className="mb-2 flex items-center gap-2 text-xs font-bold text-slate-300">
              <UserRound className="h-3.5 w-3.5 text-[#c4b5fd]" />
              Nombre o Número del Grupo <span className="text-[#fb7185]">*</span>
            </label>
            <div className="relative">
              <Users className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                required
                placeholder="Ej: Grupo 4, Amigos de Carlos, Los Gamers..."
                value={form.clientName}
                onChange={(e) => onChange({ ...form, clientName: e.target.value })}
                className="w-full rounded-2xl border border-white/10 bg-[#0b1220] py-3 pl-11 pr-4 text-sm font-semibold text-white outline-none placeholder:text-slate-500 focus:border-[#7c5cff] focus:ring-2 focus:ring-[#7c5cff]/25"
              />
            </div>
          </div>

          <div>
            <label className="mb-2 flex items-center gap-2 text-xs font-bold text-slate-300">
              <Users className="h-3.5 w-3.5 text-[#c4b5fd]" />
              Cantidad de Personas <span className="text-[#fb7185]">*</span>
            </label>
            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex items-center overflow-hidden rounded-2xl border border-white/10 bg-[#0b1220]">
                <button
                  type="button"
                  onClick={() => onChange({ ...form, peopleCount: Math.max(1, form.peopleCount - 1) })}
                  className="flex h-11 w-11 items-center justify-center text-slate-300 transition hover:bg-white/8 hover:text-white"
                  aria-label="Restar persona"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={form.peopleCount}
                  onChange={(e) =>
                    onChange({
                      ...form,
                      peopleCount: Math.max(1, parseInt(e.target.value, 10) || 1),
                    })
                  }
                  className="h-11 w-14 border-x border-white/10 bg-transparent text-center text-lg font-extrabold text-white outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                />
                <button
                  type="button"
                  onClick={() => onChange({ ...form, peopleCount: form.peopleCount + 1 })}
                  className="flex h-11 w-11 items-center justify-center text-slate-300 transition hover:bg-white/8 hover:text-white"
                  aria-label="Sumar persona"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#7c5cff]/30 bg-[#7c5cff]/15 px-3 py-1.5 text-xs font-bold text-[#c4b5fd]">
                <Users className="h-3.5 w-3.5" />
                {form.peopleCount} {form.peopleCount === 1 ? 'persona' : 'personas'}
              </span>
            </div>
          </div>

          <div>
            <label className="mb-1 flex items-center gap-2 text-xs font-bold text-slate-300">
              <Clock3 className="h-3.5 w-3.5 text-[#7dd3fc]" />
              Tiempo Solicitado
            </label>
            <p className="mb-3 text-[11px] text-slate-500">Selecciona el tiempo que el grupo desea estar.</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {HOUR_PACKAGES.map((pack) => {
                const selected = form.requestedHours === pack.h;
                return (
                  <button
                    key={pack.h}
                    type="button"
                    onClick={() => onChange({ ...form, requestedHours: pack.h })}
                    className={`flex min-h-[4.5rem] flex-col items-center justify-center rounded-2xl border px-2 py-2.5 text-center transition duration-200 ${
                      selected
                        ? 'border-transparent bg-gradient-to-br from-[#C659A2] via-[#7c5cff] to-[#0387C0] text-white shadow-[0_10px_24px_rgba(124,92,255,.35)]'
                        : 'border-white/10 bg-[#0b1220] text-slate-300 hover:border-[#7c5cff]/40 hover:bg-white/5'
                    }`}
                  >
                    <Clock3 className={`mb-1 h-4 w-4 ${selected ? 'text-white' : 'text-slate-500'}`} />
                    <span className="text-xs font-extrabold">{pack.label}</span>
                    <span className={`text-[11px] ${selected ? 'text-white/80' : 'text-slate-500'}`}>({pack.rate} Bs)</span>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => onChange({ ...form, requestedHours: 12 })}
                className={`col-span-2 flex min-h-[4.25rem] items-center justify-center gap-3 rounded-2xl border px-4 py-3 text-left transition duration-200 sm:col-span-2 ${
                  form.requestedHours === 12
                    ? 'border-transparent bg-gradient-to-r from-[#C659A2] via-[#7c5cff] to-[#0387C0] text-white shadow-[0_10px_24px_rgba(124,92,255,.35)]'
                    : 'border-white/10 bg-[#0b1220] text-slate-300 hover:border-[#7c5cff]/40 hover:bg-white/5'
                }`}
              >
                <Sun className="h-5 w-5 shrink-0" />
                <span>
                  <span className="block text-sm font-extrabold">Todo el día</span>
                  <span className="text-xs opacity-80">(30 Bs)</span>
                </span>
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-[#7c5cff]/25 bg-gradient-to-r from-[#1b1140] via-[#14203a] to-[#0f2a3a] p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#7c5cff]/25 text-[#c4b5fd]">
                  <Coins className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-sm font-extrabold text-white">Cálculo inicial estimado</p>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {form.peopleCount} {form.peopleCount === 1 ? 'persona' : 'personas'} × Bs {ratePerPerson.toFixed(2)} c/u
                  </p>
                </div>
              </div>
              <p className="text-xl font-black tracking-tight text-white">Bs {totalEstimated.toFixed(2)}</p>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#C659A2]/25 px-3 py-1 text-[11px] font-bold text-[#f0abfc]">
                <Coffee className="h-3.5 w-3.5" />
                Incluye {form.peopleCount} {form.peopleCount === 1 ? 'bebida' : 'bebidas'} de cortesía
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0387C0]/20 px-3 py-1 text-[11px] font-bold text-[#7dd3fc]">
                <Shield className="h-3.5 w-3.5" />
                10 min de tolerancia
                <Info className="h-3 w-3 opacity-70" />
              </span>
            </div>
          </div>

          <div>
            <label className="mb-2 flex items-center gap-2 text-xs font-bold text-slate-300">
              <Table2 className="h-3.5 w-3.5 text-slate-400" />
              Mesa Física (Opcional)
            </label>
            <select
              value={form.tableId}
              onChange={(e) => onChange({ ...form, tableId: e.target.value })}
              className="w-full appearance-none rounded-2xl border border-white/10 bg-[#0b1220] px-4 py-3 text-sm font-semibold text-slate-200 outline-none focus:border-[#7c5cff] focus:ring-2 focus:ring-[#7c5cff]/25"
            >
              <option value="">Sin mesa asignada (Salón / Barra)</option>
              {tables
                .filter((t) => t.isAvailable)
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} (Capacidad: {t.capacity} personas)
                  </option>
                ))}
            </select>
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
