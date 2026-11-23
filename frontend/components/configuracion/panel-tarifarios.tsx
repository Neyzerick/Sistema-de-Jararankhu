'use client';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, Calendar, CheckCircle2, Clock, Layers, Plus, Sparkles, Trash2, User as UserIcon } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { getErrorMessage } from '@/lib/errors';
import { validatePricingTiers } from '@/lib/stay-pricing';

interface PricingTierDto {
  id?: string;
  fromMinutes: number;
  toMinutes: number;
  price: number;
  orderIndex?: number;
}

interface PricingPerkDto {
  id?: string;
  afterMinutes: number;
  description: string;
}

interface PricingSchemeDto {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
  startDate: string;
  endDate: string | null;
  allDayRate: number;
  drinksPerPerson: number;
  upsizePrice: number;
  createdById: string | null;
  createdAt: string;
  createdBy?: {
    id: string;
    username: string;
    firstName: string;
    lastName: string;
  } | null;
  tiers: PricingTierDto[];
  perks: PricingPerkDto[];
  paymentsCount: number;
}


export function PanelTarifarios() {
  const [pricingSchemes, setPricingSchemes] = useState<PricingSchemeDto[]>([]);
  const [modalSchemeOpen, setModalSchemeOpen] = useState(false);
  const [schemeForm, setSchemeForm] = useState({
    name: '',
    description: '',
    allDayRate: 30,
    drinksPerPerson: 1,
    upsizePrice: 4,
    isActive: true,
    tiers: [
      { fromMinutes: 0, toMinutes: 66, price: 6 },
      { fromMinutes: 66, toMinutes: 76, price: 7 },
      { fromMinutes: 76, toMinutes: 86, price: 8 },
      { fromMinutes: 86, toMinutes: 96, price: 9 },
      { fromMinutes: 96, toMinutes: 106, price: 10 },
      { fromMinutes: 106, toMinutes: 126, price: 11 },
      { fromMinutes: 126, toMinutes: 136, price: 12 },
      { fromMinutes: 136, toMinutes: 146, price: 13 },
      { fromMinutes: 146, toMinutes: 156, price: 14 },
      { fromMinutes: 156, toMinutes: 186, price: 15 },
      { fromMinutes: 186, toMinutes: 196, price: 16 },
      { fromMinutes: 196, toMinutes: 206, price: 17 },
      { fromMinutes: 206, toMinutes: 246, price: 18 },
      { fromMinutes: 246, toMinutes: 306, price: 21 },
      { fromMinutes: 306, toMinutes: 366, price: 24 },
      { fromMinutes: 366, toMinutes: 426, price: 26 },
      { fromMinutes: 426, toMinutes: 486, price: 28 },
      { fromMinutes: 486, toMinutes: 1440, price: 30 },
    ],
    perks: [
      { afterMinutes: 156, description: '🎁 Cortesía extra: 1 snack o bebida (Tarifa Bs 15)' },
      { afterMinutes: 306, description: '🎁 Cortesía extra adicional: 2do snack o bebida (Tarifa Bs 24)' },
    ],
  });
  const [isSavingScheme, setIsSavingScheme] = useState(false);

  // Notificaciones feedback
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const notify = useCallback((message: string, type: 'success' | 'error' = 'success') => {
    setFeedback({ type, message });
    setTimeout(() => setFeedback(null), 4500);
  }, []);


  const loadPricing = useCallback(async () => {
    try {
      const data = await apiFetch<PricingSchemeDto[]>('/settings/pricing');
      setPricingSchemes(data);
    } catch (err) {
      notify(getErrorMessage(err, 'Error al cargar tarifarios'), 'error');
    }
  }, [notify]);


  useEffect(() => { void loadPricing(); }, [loadPricing]);
  const handleCreateScheme = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!schemeForm.name.trim()) {
      notify('El nombre del tarifario es obligatorio', 'error');
      return;
    }

    try {
      setIsSavingScheme(true);
      await apiFetch('/settings/pricing', {
        method: 'POST',
        body: JSON.stringify({
          name: schemeForm.name.trim(),
          description: schemeForm.description.trim() || null,
          allDayRate: Number(schemeForm.allDayRate),
          drinksPerPerson: Number(schemeForm.drinksPerPerson),
          upsizePrice: Number(schemeForm.upsizePrice),
          isActive: schemeForm.isActive,
          tiers: schemeForm.tiers.map((t, idx) => ({
            fromMinutes: Number(t.fromMinutes),
            toMinutes: Number(t.toMinutes),
            price: Number(t.price),
            orderIndex: idx + 1,
          })),
          perks: schemeForm.perks.map((p) => ({
            afterMinutes: Number(p.afterMinutes),
            description: p.description.trim(),
          })),
        }),
      });
      notify(`Nueva versión "${schemeForm.name}" guardada y activada exitosamente`);
      setModalSchemeOpen(false);
      await loadPricing();
    } catch (err) {
      notify(getErrorMessage(err, 'Error al crear tarifario'), 'error');
    } finally {
      setIsSavingScheme(false);
    }
  };

  const handleActivateScheme = async (id: string, name: string) => {
    try {
      await apiFetch(`/settings/pricing/${id}/activate`, { method: 'POST' });
      notify(`Tarifario "${name}" activado como versión vigente del anticafé`);
      await loadPricing();
    } catch (err) {
      notify(getErrorMessage(err, 'Error al activar tarifario'), 'error');
    }
  };

  const handleDeleteScheme = async (id: string, name: string) => {
    if (!confirm(`¿Eliminar la versión "${name}"? Esta acción solo es posible porque nunca fue utilizada en cobros de caja.`)) {
      return;
    }
    try {
      await apiFetch(`/settings/pricing/${id}`, { method: 'DELETE' });
      notify(`Versión "${name}" eliminada exitosamente`);
      await loadPricing();
    } catch (err) {
      notify(getErrorMessage(err, 'Error al eliminar tarifario'), 'error');
    }
  };

  const tierValidation = useMemo(() => {
    return validatePricingTiers(schemeForm.tiers);
  }, [schemeForm.tiers]);


  const activePricingScheme = useMemo(() => {
    return pricingSchemes.find((s) => s.isActive) || null;
  }, [pricingSchemes]);


  return (
    <section className="space-y-6">
      {feedback && (
        <div
          role="alert"
          className={`flex items-center gap-3 rounded-2xl p-4 text-sm font-semibold border transition ${
            feedback.type === 'success'
              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
              : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
          ) : (
            <AlertCircle className="h-5 w-5 shrink-0 text-rose-400" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}


          {/* Banner de Tarifario Vigente */}
          {activePricingScheme ? (
            <div className="relative overflow-hidden rounded-3xl border border-[#7c5cff]/30 bg-gradient-to-br from-[#121a2e] to-[#0b1220] p-6 shadow-2xl">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="flex h-6 items-center rounded-full bg-emerald-500/20 border border-emerald-500/40 px-2.5 text-[10px] font-black uppercase tracking-wider text-emerald-300">
                      ● Versión Vigente
                    </span>
                    <span className="text-xs text-slate-400">
                      Desde: {new Date(activePricingScheme.startDate).toLocaleDateString('es-BO')}
                    </span>
                  </div>
                  <h2 className="mt-2 text-2xl font-black text-white">
                    {activePricingScheme.name}
                  </h2>
                  {activePricingScheme.description && (
                    <p className="text-xs text-slate-400 mt-0.5">
                      {activePricingScheme.description}
                    </p>
                  )}
                  {activePricingScheme.createdBy && (
                    <p className="text-[11px] text-slate-500 mt-1 flex items-center gap-1.5">
                      <UserIcon className="h-3.5 w-3.5" />
                      Responsable: @{activePricingScheme.createdBy.username} (
                      {activePricingScheme.createdBy.firstName}{' '}
                      {activePricingScheme.createdBy.lastName})
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <div className="rounded-2xl border border-white/10 bg-white/5 p-3 text-center min-w-[7.5rem]">
                    <p className="text-[10px] font-black uppercase text-slate-400">Tarifa Máxima</p>
                    <p className="text-lg font-black text-[#FDD263]">
                      Bs {activePricingScheme.allDayRate.toFixed(2)}
                    </p>
                    <p className="text-[10px] text-slate-400">Todo el día</p>
                  </div>
                  <div className="rounded-2xl border border-white/10 bg-white/5 p-3 text-center min-w-[7.5rem]">
                    <p className="text-[10px] font-black uppercase text-slate-400">Cortesías Base</p>
                    <p className="text-lg font-black text-[#f472b6]">
                      {activePricingScheme.drinksPerPerson} bebida
                    </p>
                    <p className="text-[10px] text-slate-400">Por persona</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setModalSchemeOpen(true)}
                    className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#7c5cff] to-[#C659A2] px-4 py-3 text-xs font-black text-white shadow-lg shadow-[#7c5cff]/20 hover:brightness-110 active:scale-95 transition"
                  >
                    <Plus className="h-4 w-4" />
                    Nueva Versión
                  </button>
                </div>
              </div>

              {/* Tramos Escalonados del Tarifario Activo */}
              <div className="mt-6 border-t border-white/8 pt-5">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-400 flex items-center gap-2 mb-3">
                  <Layers className="h-4 w-4 text-[#7c5cff]" />
                  Tramos Escalonados de Precio por Permanencia ({activePricingScheme.tiers.length})
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
                  {activePricingScheme.tiers.map((tier) => (
                    <div
                      key={tier.id || tier.fromMinutes}
                      className="rounded-xl border border-white/8 bg-[#09101c]/90 p-3 text-center"
                    >
                      <p className="text-[10px] font-mono text-slate-400">
                        {tier.fromMinutes} a {tier.toMinutes} min
                      </p>
                      <p className="text-sm font-black text-white mt-0.5">
                        Bs {tier.price.toFixed(2)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Reglas de Cortesías por Tiempo */}
              {activePricingScheme.perks.length > 0 && (
                <div className="mt-5 border-t border-white/8 pt-5">
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-400 flex items-center gap-2 mb-3">
                    <Sparkles className="h-4 w-4 text-[#C659A2]" />
                    Reglas de Cortesías Extra por Tiempo de Permanencia
                  </h3>
                  <div className="space-y-2">
                    {activePricingScheme.perks.map((perk) => (
                      <div
                        key={perk.id || perk.afterMinutes}
                        className="flex items-center gap-3 rounded-xl border border-white/8 bg-[#09101c]/70 px-4 py-2.5 text-xs text-slate-200"
                      >
                        <span className="font-mono font-bold text-[#FDD263] shrink-0">
                          ≥ {perk.afterMinutes} min:
                        </span>
                        <span>{perk.description}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-3xl border border-white/10 bg-[#121a2e] p-8 text-center text-slate-400">
              <Clock className="mx-auto h-12 w-12 text-slate-500 mb-3" />
              <p className="font-bold text-white text-base">No hay un tarifario activo</p>
              <p className="text-xs text-slate-400 mt-1 mb-4">
                Crea o activa una versión tarifaria para comenzar a calcular tiempos y cortesías.
              </p>
              <button
                type="button"
                onClick={() => setModalSchemeOpen(true)}
                className="rounded-xl bg-gradient-to-r from-[#7c5cff] to-[#C659A2] px-4 py-2.5 text-xs font-bold text-white shadow-lg"
              >
                Crear Tarifario
              </button>
            </div>
          )}

          {/* Historial de Versiones Anteriores */}
          <div className="space-y-3">
            <h3 className="text-sm font-black uppercase tracking-wider text-slate-400 flex items-center gap-2">
              <Calendar className="h-4 w-4 text-[#7dd3fc]" />
              Historial de Versiones de Tarifario ({pricingSchemes.length})
            </h3>
            <p className="text-xs text-slate-500">
              Los pagos históricos conservan inmutable la tarifa aplicada al momento de su cobro.
            </p>

            <div className="space-y-3">
              {pricingSchemes.map((scheme) => (
                <div
                  key={scheme.id}
                  className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-2xl border p-4 transition ${
                    scheme.isActive
                      ? 'border-[#7c5cff]/40 bg-[#7c5cff]/5'
                      : 'border-white/8 bg-[#111a2e]/80 hover:bg-white/[0.03]'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="font-bold text-white text-sm">{scheme.name}</h4>
                      {scheme.isActive ? (
                        <span className="rounded-md bg-emerald-500/20 px-2 py-0.5 text-[9.5px] font-black text-emerald-300">
                          ACTIVO
                        </span>
                      ) : (
                        <span className="rounded-md bg-slate-500/20 px-2 py-0.5 text-[9.5px] font-black text-slate-400">
                          HISTÓRICO
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-400 mt-1">
                      Vigencia:{' '}
                      <strong>
                        {new Date(scheme.startDate).toLocaleDateString('es-BO')}
                      </strong>{' '}
                      {scheme.endDate
                        ? `hasta ${new Date(scheme.endDate).toLocaleDateString('es-BO')}`
                        : '(Actualmente vigente)'}
                    </p>
                    {scheme.createdBy && (
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Creado por @{scheme.createdBy.username} ({scheme.tiers.length} tramos)
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-4 self-end sm:self-center">
                    <div className="text-right">
                      <p className="text-xs font-mono font-bold text-slate-300">
                        {scheme.paymentsCount} cobros
                      </p>
                      <p className="text-[10px] text-slate-500">asociados a esta tarifa</p>
                    </div>

                    {!scheme.isActive && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleActivateScheme(scheme.id, scheme.name)}
                          className="rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-bold text-slate-300 hover:bg-white/15 hover:text-white transition"
                        >
                          Reactivar versión
                        </button>
                        {scheme.paymentsCount === 0 && (
                          <button
                            type="button"
                            onClick={() => handleDeleteScheme(scheme.id, scheme.name)}
                            title="Eliminar versión no utilizada"
                            className="rounded-xl border border-rose-500/20 bg-rose-500/10 p-1.5 text-rose-400 hover:bg-rose-500/20 transition"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

      {modalSchemeOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-2xl rounded-3xl border border-white/10 bg-[#121a2e] p-6 text-slate-100 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h3 className="font-extrabold text-base text-white flex items-center gap-2">
                <Clock className="h-5 w-5 text-[#7c5cff]" />
                Nueva Versión de Tarifario & Reglas de Cortesía
              </h3>
              <button
                type="button"
                onClick={() => setModalSchemeOpen(false)}
                className="text-slate-400 hover:text-white text-xl font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateScheme} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">
                  Nombre de la Versión <span className="text-rose-400">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Tarifario Noviembre 2026, Tarifario Verano..."
                  value={schemeForm.name}
                  onChange={(e) => setSchemeForm({ ...schemeForm, name: e.target.value })}
                  className="w-full rounded-xl border border-white/10 bg-[#09101c] px-3.5 py-2.5 text-xs text-white focus:border-[#7c5cff] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">
                  Notas de Vigencia / Justificación (opcional)
                </label>
                <textarea
                  rows={2}
                  placeholder="Motivo del ajuste tarifario o promociones de temporada..."
                  value={schemeForm.description}
                  onChange={(e) => setSchemeForm({ ...schemeForm, description: e.target.value })}
                  className="w-full rounded-xl border border-white/10 bg-[#09101c] px-3.5 py-2 text-xs text-white focus:border-[#7c5cff] focus:outline-none resize-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    Tarifa Todo el Día (Bs)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="1"
                    value={schemeForm.allDayRate}
                    onChange={(e) =>
                      setSchemeForm({ ...schemeForm, allDayRate: parseFloat(e.target.value) || 30 })
                    }
                    className="w-full rounded-xl border border-white/10 bg-[#09101c] px-3 py-2 text-xs text-white font-mono font-bold focus:border-[#7c5cff] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    Bebidas de Cortesía Base
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={schemeForm.drinksPerPerson}
                    onChange={(e) =>
                      setSchemeForm({ ...schemeForm, drinksPerPerson: parseInt(e.target.value) || 1 })
                    }
                    className="w-full rounded-xl border border-white/10 bg-[#09101c] px-3 py-2 text-xs text-white font-mono font-bold focus:border-[#7c5cff] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    Agrandado de bebida (Bs)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    value={schemeForm.upsizePrice}
                    onChange={(e) =>
                      setSchemeForm({ ...schemeForm, upsizePrice: parseFloat(e.target.value) || 0 })
                    }
                    className="w-full rounded-xl border border-white/10 bg-[#09101c] px-3 py-2 text-xs text-white font-mono font-bold focus:border-[#7c5cff] focus:outline-none"
                  />
                  <p className="mt-1 text-[10px] text-slate-500">Aplica a frappés y bebidas frías.</p>
                </div>
              </div>

              {/* Tramos de Precios */}
              <div className="space-y-2 border-t border-white/10 pt-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-300">
                    Tramos Escalonados ({schemeForm.tiers.length})
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const last = schemeForm.tiers[schemeForm.tiers.length - 1];
                      const nextFrom = last ? last.toMinutes : 0;
                      setSchemeForm({
                        ...schemeForm,
                        tiers: [
                          ...schemeForm.tiers,
                          { fromMinutes: nextFrom, toMinutes: nextFrom + 60, price: (last?.price || 6) + 2 },
                        ],
                      });
                    }}
                    className="text-xs font-bold text-[#7dd3fc] hover:underline"
                  >
                    + Agregar Tramo
                  </button>
                </div>

                <div className="max-h-48 overflow-y-auto space-y-2 pr-1">
                  {schemeForm.tiers.map((tier, idx) => (
                    <div
                      key={idx}
                      className="flex items-center gap-2 rounded-xl border border-white/8 bg-[#09101c] p-2 text-xs"
                    >
                      <span className="font-mono text-slate-500 w-6">#{idx + 1}</span>
                      <span className="text-slate-400">De</span>
                      <input
                        type="number"
                        min="0"
                        value={tier.fromMinutes}
                        onChange={(e) => {
                          const updated = [...schemeForm.tiers];
                          updated[idx].fromMinutes = parseInt(e.target.value) || 0;
                          setSchemeForm({ ...schemeForm, tiers: updated });
                        }}
                        className="w-16 rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-center font-mono text-white"
                      />
                      <span className="text-slate-400">a</span>
                      <input
                        type="number"
                        min="1"
                        value={tier.toMinutes}
                        onChange={(e) => {
                          const updated = [...schemeForm.tiers];
                          const newTo = parseInt(e.target.value) || 0;
                          updated[idx].toMinutes = newTo;
                          // Autocompletar el inicio del siguiente tramo para prevenir huecos y solapamientos
                          if (updated[idx + 1]) {
                            updated[idx + 1].fromMinutes = newTo;
                          }
                          setSchemeForm({ ...schemeForm, tiers: updated });
                        }}
                        className="w-16 rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-center font-mono text-white"
                      />
                      <span className="text-slate-400">min = Bs</span>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        value={tier.price}
                        onChange={(e) => {
                          const updated = [...schemeForm.tiers];
                          updated[idx].price = parseFloat(e.target.value) || 0;
                          setSchemeForm({ ...schemeForm, tiers: updated });
                        }}
                        className="w-16 rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-center font-mono font-bold text-emerald-300"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const updated = schemeForm.tiers.filter((_, i) => i !== idx);
                          // Si se borra un tramo intermedio, ajustar el siguiente para mantener la continuidad
                          if (updated[idx]) {
                            updated[idx].fromMinutes = idx > 0 ? updated[idx - 1].toMinutes : 0;
                          }
                          setSchemeForm({ ...schemeForm, tiers: updated });
                        }}
                        className="ml-auto text-slate-500 hover:text-rose-400 p-1"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>

                {/* Banner de Validación de Tramos */}
                {!tierValidation.isValid && (
                  <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300 space-y-1">
                    <div className="flex items-center gap-1.5 font-bold text-rose-200">
                      <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
                      Inconsistencia en los tramos:
                    </div>
                    <ul className="list-disc list-inside space-y-0.5 text-[11px] text-rose-300/90 pl-1">
                      {tierValidation.errors.map((err, errIdx) => (
                        <li key={errIdx}>{err}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {/* Activar inmediatamente */}
              <div className="flex items-center gap-2 pt-2 border-t border-white/10">
                <input
                  type="checkbox"
                  id="activateNow"
                  checked={schemeForm.isActive}
                  onChange={(e) => setSchemeForm({ ...schemeForm, isActive: e.target.checked })}
                  className="rounded border-white/20 bg-[#09101c] text-[#7c5cff]"
                />
                <label htmlFor="activateNow" className="text-xs font-semibold text-slate-300 cursor-pointer">
                  Activar inmediatamente como tarifa vigente (la versión anterior quedará guardada como histórica)
                </label>
              </div>

              {/* Botones Modal */}
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setModalSchemeOpen(false)}
                  className="rounded-xl border border-white/10 px-4 py-2 text-xs font-bold text-slate-400 hover:text-white"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSavingScheme || !tierValidation.isValid}
                  className="rounded-xl bg-gradient-to-r from-[#7c5cff] to-[#C659A2] px-5 py-2 text-xs font-black text-white shadow-lg disabled:opacity-40 disabled:cursor-not-allowed transition"
                >
                  {isSavingScheme ? 'Guardando...' : 'Crear y Guardar Versión'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
