'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { useAuth } from '@/components/auth-provider';
import { apiFetch } from '@/lib/api';
import { PaymentModal, PendingStay } from '@/components/cash/payment-modal';

interface TableData {
  id: string;
  number: number;
  name: string;
  capacity: number;
  isAvailable: boolean;
  activeStay: {
    id: string;
    clientName: string;
    peopleCount: number;
    startTime: string;
    complimentaryDrinkClaimed: boolean;
    pricePerHour: number;
    notes?: string;
    elapsedMinutes: number;
    user: {
      id: string;
      username: string;
      email?: string;
    };
  } | null;
}

interface StayHistoryItem {
  id: string;
  clientName: string;
  peopleCount: number;
  startTime: string;
  endTime?: string;
  status: string;
  complimentaryDrinkClaimed: boolean;
  totalMinutes?: number;
  pricePerHour: number;
  timeCost?: number;
  notes?: string;
  table: {
    number: number;
    name: string;
  };
  user: {
    username: string;
    email?: string;
  };
}

interface RateConfig {
  id: string;
  pricePerHour: number;
  minimumMinutes: number;
  gracePeriodMinutes: number;
  isActive: boolean;
}

export default function StaysPage() {
  const { user, hasRole } = useAuth();

  // Estados principales
  const [activeTab, setActiveTab] = useState<'tables' | 'history' | 'rates'>('tables');
  const [filterState, setFilterState] = useState<'ALL' | 'AVAILABLE' | 'OCCUPIED'>('ALL');
  const [tables, setTables] = useState<TableData[]>([]);
  const [history, setHistory] = useState<StayHistoryItem[]>([]);
  const [rateConfig, setRateConfig] = useState<RateConfig | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [currentTime, setCurrentTime] = useState<number>(Date.now());
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Modales
  const [checkInTable, setCheckInTable] = useState<TableData | null>(null);
  const [checkInForm, setCheckInForm] = useState({ clientName: '', peopleCount: 2, notes: '' });

  const [selectedStay, setSelectedStay] = useState<{ table: TableData; stayId: string } | null>(null);
  const [showRelocateModal, setShowRelocateModal] = useState(false);
  const [targetTableId, setTargetTableId] = useState('');

  const [closingStay, setClosingStay] = useState<TableData | null>(null);
  const [closingSummary, setClosingSummary] = useState<any>(null);
  const [paymentModalStay, setPaymentModalStay] = useState<PendingStay | null>(null);

  const [editingRates, setEditingRates] = useState(false);
  const [rateForm, setRateForm] = useState({ pricePerHour: 15, minimumMinutes: 30, gracePeriodMinutes: 5 });

  // Cronómetro local: actualiza currentTime cada 1 segundo
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const loadData = async () => {
    try {
      setIsLoading(true);
      const [tablesData, ratesData] = await Promise.all([
        apiFetch<TableData[]>('/tables'),
        apiFetch<RateConfig>('/stays/rate-config'),
      ]);
      setTables(tablesData);
      setRateConfig(ratesData);
      setRateForm({
        pricePerHour: ratesData.pricePerHour,
        minimumMinutes: ratesData.minimumMinutes,
        gracePeriodMinutes: ratesData.gracePeriodMinutes,
      });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Error al cargar mesas' });
    } finally {
      setIsLoading(false);
    }
  };

  const loadHistory = async () => {
    try {
      const res = await apiFetch<{ items: StayHistoryItem[] }>('/stays/history?limit=40');
      setHistory(res.items || []);
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Error al cargar historial' });
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (activeTab === 'history') {
      loadHistory();
    }
  }, [activeTab]);

  // Cálculos dinámicos
  const formatStopwatch = (startTimeStr: string) => {
    const start = new Date(startTimeStr).getTime();
    const diffSec = Math.max(0, Math.floor((currentTime - start) / 1000));
    const h = Math.floor(diffSec / 3600);
    const m = Math.floor((diffSec % 3600) / 60);
    const s = diffSec % 60;
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const calculateLiveCost = (startTimeStr: string, pricePerHour: number, peopleCount: number) => {
    if (!rateConfig) return 0;
    const start = new Date(startTimeStr).getTime();
    const elapsedMinutes = Math.max(0, Math.floor((currentTime - start) / 60000));
    if (elapsedMinutes <= rateConfig.gracePeriodMinutes) return 0;
    const billable = Math.max(elapsedMinutes, rateConfig.minimumMinutes);
    return Math.round((billable / 60) * pricePerHour * peopleCount * 100) / 100;
  };

  const availableTables = useMemo(() => tables.filter((t) => t.isAvailable), [tables]);
  const occupiedTables = useMemo(() => tables.filter((t) => !t.isAvailable), [tables]);

  const filteredTables = useMemo(() => {
    if (filterState === 'AVAILABLE') return availableTables;
    if (filterState === 'OCCUPIED') return occupiedTables;
    return tables;
  }, [tables, filterState, availableTables, occupiedTables]);

  // Handlers
  const handleOpenStay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkInTable) return;

    try {
      await apiFetch('/stays', {
        method: 'POST',
        body: JSON.stringify({
          tableId: checkInTable.id,
          clientName: checkInForm.clientName.trim() || 'Cliente',
          peopleCount: checkInForm.peopleCount,
          notes: checkInForm.notes.trim() || undefined,
        }),
      });
      setFeedback({ type: 'success', message: `Estadía iniciada en ${checkInTable.name}` });
      setCheckInTable(null);
      setCheckInForm({ clientName: '', peopleCount: 2, notes: '' });
      loadData();
    } catch (err: any) {
      alert(err.message || 'Error al iniciar estadía');
    }
  };

  const handleToggleDrink = async (stayId: string) => {
    try {
      await apiFetch(`/stays/${stayId}/complimentary-drink`, { method: 'PATCH' });
      loadData();
    } catch (err: any) {
      alert(err.message || 'Error al actualizar cortesía');
    }
  };

  const handleRelocateTable = async () => {
    if (!selectedStay || !targetTableId) return;

    try {
      await apiFetch(`/stays/${selectedStay.stayId}/table`, {
        method: 'PATCH',
        body: JSON.stringify({ newTableId: targetTableId }),
      });
      setFeedback({ type: 'success', message: 'Mesa cambiada correctamente' });
      setShowRelocateModal(false);
      setSelectedStay(null);
      setTargetTableId('');
      loadData();
    } catch (err: any) {
      alert(err.message || 'Error al cambiar mesa');
    }
  };

  const handleConfirmClose = async () => {
    if (!closingStay?.activeStay) return;
    try {
      const res = await apiFetch(`/stays/${closingStay.activeStay.id}/close`, {
        method: 'POST',
      });
      setClosingSummary(res);
      loadData();
    } catch (err: any) {
      alert(err.message || 'Error al finalizar estadía');
    }
  };

  const handleCancelStay = async (stayId: string, clientName: string) => {
    const reason = prompt(`¿Motivo de cancelación de la estadía de "${clientName}"?`);
    if (!reason) return;

    try {
      await apiFetch(`/stays/${stayId}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      });
      setFeedback({ type: 'success', message: 'Estadía cancelada y mesa liberada' });
      setSelectedStay(null);
      loadData();
    } catch (err: any) {
      alert(err.message || 'Error al cancelar');
    }
  };

  const handleSaveRates = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<RateConfig>('/stays/rate-config', {
        method: 'PATCH',
        body: JSON.stringify(rateForm),
      });
      setRateConfig(res);
      setEditingRates(false);
      setFeedback({ type: 'success', message: 'Tarifas actualizadas correctamente' });
    } catch (err: any) {
      alert(err.message || 'Error al guardar tarifas');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header y Selector de Pestañas */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-extrabold text-[#1C2627]">Estadías y Mesas</h1>
            <span className="rounded-full bg-[#086CA2]/15 px-2.5 py-0.5 text-xs font-bold text-[#086CA2]">
              En vivo
            </span>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            Control de tiempo en tiempo real, asignación de mesas y cálculo de permanencia.
          </p>
        </div>

        {/* Tab Switcher */}
        <div className="flex items-center rounded-2xl bg-white p-1 shadow-sm border border-[#E388BB]/20">
          <button
            onClick={() => setActiveTab('tables')}
            className={`rounded-xl px-4 py-2 text-xs font-extrabold transition ${
              activeTab === 'tables'
                ? 'bg-[#C659A2] text-white shadow-sm'
                : 'text-slate-600 hover:text-[#1C2627]'
            }`}
          >
            ⏱️ Mesas en Vivo ({occupiedTables.length}/{tables.length})
          </button>
          <button
            onClick={() => setActiveTab('history')}
            className={`rounded-xl px-4 py-2 text-xs font-extrabold transition ${
              activeTab === 'history'
                ? 'bg-[#C659A2] text-white shadow-sm'
                : 'text-slate-600 hover:text-[#1C2627]'
            }`}
          >
            📜 Historial
          </button>
          {hasRole('ADMINISTRADOR') && (
            <button
              onClick={() => setActiveTab('rates')}
              className={`rounded-xl px-4 py-2 text-xs font-extrabold transition ${
                activeTab === 'rates'
                  ? 'bg-[#C659A2] text-white shadow-sm'
                  : 'text-slate-600 hover:text-[#1C2627]'
              }`}
            >
              ⚙️ Tarifas
            </button>
          )}
        </div>
      </div>

      {/* Alerta de Feedback */}
      {feedback && (
        <div
          className={`flex items-center justify-between rounded-2xl p-4 text-sm font-semibold ${
            feedback.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              : 'bg-red-50 text-red-800 border border-red-200'
          }`}
        >
          <span>{feedback.message}</span>
          <button onClick={() => setFeedback(null)} className="text-xs font-bold ml-4">
            ✕
          </button>
        </div>
      )}

      {/* ========================================================= */}
      {/* VISTA 1: MESAS EN VIVO */}
      {/* ========================================================= */}
      {activeTab === 'tables' && (
        <div className="space-y-5">
          {/* Filtros rápidos */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-2">
              <button
                onClick={() => setFilterState('ALL')}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                  filterState === 'ALL'
                    ? 'bg-[#1C2627] text-white'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                }`}
              >
                Todas ({tables.length})
              </button>
              <button
                onClick={() => setFilterState('AVAILABLE')}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                  filterState === 'AVAILABLE'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-white text-emerald-700 border border-emerald-200 hover:bg-emerald-50'
                }`}
              >
                🟢 Libres ({availableTables.length})
              </button>
              <button
                onClick={() => setFilterState('OCCUPIED')}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                  filterState === 'OCCUPIED'
                    ? 'bg-[#C659A2] text-white'
                    : 'bg-white text-[#C659A2] border border-[#C659A2]/30 hover:bg-[#C659A2]/10'
                }`}
              >
                ⏱️ Ocupadas ({occupiedTables.length})
              </button>
            </div>

            <button
              onClick={loadData}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50 transition flex items-center gap-1.5"
            >
              <span>🔄</span> Actualizar
            </button>
          </div>

          {/* Grid de Mesas */}
          {isLoading ? (
            <div className="rounded-3xl bg-white p-12 text-center text-slate-500 border border-white shadow-sm">
              <div className="text-3xl animate-bounce mb-2">🦎</div>
              <p className="text-sm font-semibold">Cargando mesas y estadías...</p>
            </div>
          ) : filteredTables.length === 0 ? (
            <div className="rounded-3xl bg-white p-12 text-center text-slate-400 border border-white shadow-sm text-sm">
              No hay mesas con el filtro seleccionado.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {filteredTables.map((t) => {
                const isOccupied = !t.isAvailable && t.activeStay;
                const stay = t.activeStay;

                return (
                  <div
                    key={t.id}
                    className={`rounded-3xl border transition duration-200 flex flex-col justify-between overflow-hidden shadow-sm hover:shadow-md ${
                      isOccupied
                        ? 'border-[#C659A2]/50 bg-gradient-to-b from-white to-[#fff5fa]'
                        : 'border-emerald-200 bg-white'
                    }`}
                  >
                    {/* Header de la Tarjeta */}
                    <div className="p-5 pb-3">
                      <div className="flex items-center justify-between">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-black uppercase tracking-wider ${
                            isOccupied
                              ? 'bg-[#C659A2] text-white'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {isOccupied ? '⏱️ Ocupada' : '🟢 Libre'}
                        </span>
                        <span className="text-xs font-bold text-slate-400">
                          👥 Cap. {t.capacity}
                        </span>
                      </div>

                      <div className="mt-3">
                        <h3 className="text-lg font-black text-[#1C2627] flex items-center gap-1.5">
                          <span>Mesa {t.number}</span>
                          <span className="text-xs font-semibold text-slate-400">· {t.name}</span>
                        </h3>
                      </div>

                      {/* Cuerpo de Mesa Ocupada */}
                      {isOccupied && stay && (
                        <div className="mt-4 space-y-3 rounded-2xl bg-white/80 p-3.5 border border-[#C659A2]/20">
                          <div>
                            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              Cliente / Grupo
                            </p>
                            <p className="text-sm font-extrabold text-[#1C2627] truncate">
                              {stay.clientName} ({stay.peopleCount} pers.)
                            </p>
                          </div>

                          {/* Cronómetro en Vivo */}
                          <div className="rounded-xl bg-[#1C2627] p-2.5 text-center text-white shadow-inner">
                            <p className="text-[10px] font-bold uppercase tracking-widest text-[#FDD263]">
                              Tiempo transcurrido
                            </p>
                            <p className="font-mono text-xl font-black tracking-wider text-white">
                              {formatStopwatch(stay.startTime)}
                            </p>
                            <p className="mt-0.5 text-[11px] font-semibold text-white/70">
                              Costo estimado: <strong className="text-[#FDD263]">Bs {calculateLiveCost(stay.startTime, stay.pricePerHour, stay.peopleCount).toFixed(2)}</strong>
                            </p>
                          </div>

                          {/* Bebida de cortesía */}
                          <button
                            onClick={() => handleToggleDrink(stay.id)}
                            className={`w-full py-1.5 px-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                              stay.complimentaryDrinkClaimed
                                ? 'bg-amber-100 text-amber-900 border border-amber-300'
                                : 'bg-slate-100 text-slate-500 border border-dashed border-slate-300 hover:bg-slate-200'
                            }`}
                            title="Tocar para cambiar estado de cortesía"
                          >
                            <span>☕</span>
                            <span>{stay.complimentaryDrinkClaimed ? 'Cortesía Servida ✓' : 'Cortesía Pendiente'}</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Footer de Acciones */}
                    <div className="border-t border-slate-100 p-4 bg-slate-50/50">
                      {isOccupied ? (
                        <div className="flex gap-2">
                          <button
                            onClick={() => {
                              setSelectedStay({ table: t, stayId: stay!.id });
                            }}
                            className="flex-1 rounded-xl bg-white border border-slate-300 py-2 text-xs font-extrabold text-[#1C2627] hover:bg-slate-100 transition text-center"
                          >
                            ⚙️ Opciones
                          </button>
                          <button
                            onClick={() => {
                              setClosingStay(t);
                            }}
                            className="flex-1 rounded-xl bg-[#F86A7B] py-2 text-xs font-extrabold text-white hover:bg-[#e05667] transition text-center shadow-sm"
                          >
                            Finalizar ➜
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => {
                            setCheckInTable(t);
                            setCheckInForm({ clientName: '', peopleCount: Math.min(2, t.capacity), notes: '' });
                          }}
                          className="w-full rounded-xl bg-emerald-600 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-700 transition shadow-sm flex items-center justify-center gap-1.5"
                        >
                          <span>➕</span> Abrir Estadía
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* VISTA 2: HISTORIAL DE ESTADÍAS */}
      {/* ========================================================= */}
      {activeTab === 'history' && (
        <div className="rounded-3xl bg-white border border-slate-200 shadow-sm overflow-hidden p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <h2 className="text-lg font-bold text-[#1C2627]">Historial Reciente de Estadías</h2>
              <p className="text-xs text-slate-500">Últimas estadías finalizadas y canceladas en el sistema.</p>
            </div>
            <button
              onClick={loadHistory}
              className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50 transition"
            >
              🔄 Recargar
            </button>
          </div>

          {history.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">Aún no hay estadías cerradas en el historial.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 uppercase tracking-wider font-bold">
                    <th className="py-3 px-4">Cliente / Grupo</th>
                    <th className="py-3 px-4">Mesa</th>
                    <th className="py-3 px-4">Personas</th>
                    <th className="py-3 px-4">Inicio / Fin</th>
                    <th className="py-3 px-4">Duración</th>
                    <th className="py-3 px-4">Costo Total</th>
                    <th className="py-3 px-4">Estado</th>
                    <th className="py-3 px-4">Atendido por</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {history.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/70 transition">
                      <td className="py-3.5 px-4 font-extrabold text-[#1C2627]">{item.clientName}</td>
                      <td className="py-3.5 px-4 font-semibold text-slate-700">Mesa {item.table?.number}</td>
                      <td className="py-3.5 px-4">{item.peopleCount}</td>
                      <td className="py-3.5 px-4 text-slate-500">
                        {new Date(item.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        {item.endTime && ` - ${new Date(item.endTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`}
                      </td>
                      <td className="py-3.5 px-4 font-bold text-slate-700">
                        {item.totalMinutes ? `${item.totalMinutes} min` : '-'}
                      </td>
                      <td className="py-3.5 px-4 font-extrabold text-[#C659A2]">
                        {item.timeCost != null ? `Bs ${item.timeCost.toFixed(2)}` : '-'}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            item.status === 'FINALIZADA'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-red-100 text-red-800'
                          }`}
                        >
                          {item.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-slate-500">@{item.user?.username}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* VISTA 3: CONFIGURACIÓN DE TARIFAS (ADMIN) */}
      {/* ========================================================= */}
      {activeTab === 'rates' && hasRole('ADMINISTRADOR') && rateConfig && (
        <div className="rounded-3xl bg-white border border-slate-200 shadow-sm p-6 max-w-xl space-y-5">
          <div>
            <h2 className="text-lg font-bold text-[#1C2627]">Configuración de Tarifas de Tiempo</h2>
            <p className="text-xs text-slate-500">
              Ajusta las tarifas por hora aplicables al cobro de estadías en Jararanco Anticafé.
            </p>
          </div>

          <form onSubmit={handleSaveRates} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Precio por Hora por Persona (Bs) *
              </label>
              <input
                type="number"
                step="0.5"
                min="0"
                required
                value={rateForm.pricePerHour}
                onChange={(e) => setRateForm({ ...rateForm, pricePerHour: parseFloat(e.target.value) || 0 })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm font-semibold text-[#1C2627] focus:outline-none focus:ring-2 focus:ring-[#C659A2]"
              />
              <p className="text-[11px] text-slate-400 mt-1">
                Tarifa base aplicada proporcionalmente por minuto transcurrido.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Tiempo Mínimo (Minutos) *
                </label>
                <input
                  type="number"
                  min="0"
                  required
                  value={rateForm.minimumMinutes}
                  onChange={(e) => setRateForm({ ...rateForm, minimumMinutes: parseInt(e.target.value, 10) || 0 })}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm font-semibold text-[#1C2627] focus:outline-none focus:ring-2 focus:ring-[#C659A2]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Margen de Gracia (Minutos) *
                </label>
                <input
                  type="number"
                  min="0"
                  required
                  value={rateForm.gracePeriodMinutes}
                  onChange={(e) => setRateForm({ ...rateForm, gracePeriodMinutes: parseInt(e.target.value, 10) || 0 })}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm font-semibold text-[#1C2627] focus:outline-none focus:ring-2 focus:ring-[#C659A2]"
                />
              </div>
            </div>

            <div className="rounded-2xl bg-amber-50 p-3 text-xs text-amber-900 border border-amber-200">
              💡 <strong>Regla de Cobro:</strong> Si el cliente permanece menos de {rateForm.gracePeriodMinutes} minutos, el costo es 0. Si supera ese margen, se cobrará al menos {rateForm.minimumMinutes} minutos calculados a Bs {rateForm.pricePerHour.toFixed(2)} por persona.
            </div>

            <button
              type="submit"
              className="w-full rounded-xl bg-[#C659A2] py-2.5 text-xs font-extrabold text-white hover:bg-[#b0488e] transition shadow-sm"
            >
              Guardar Cambios de Tarifa
            </button>
          </form>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL: CHECK-IN / ABRIR ESTADÍA */}
      {/* ========================================================= */}
      {checkInTable && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-extrabold text-[#1C2627]">Abrir Estadía</h3>
                <p className="text-xs font-bold text-[#086CA2]">
                  {checkInTable.name} (Cap. {checkInTable.capacity})
                </p>
              </div>
              <button
                onClick={() => setCheckInTable(null)}
                className="text-lg font-bold text-slate-400 hover:text-slate-700"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleOpenStay} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nombre o Referencia del Cliente / Grupo *
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  placeholder="Ej. Juan Pérez / Mesa Trabajo"
                  value={checkInForm.clientName}
                  onChange={(e) => setCheckInForm({ ...checkInForm, clientName: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-semibold text-[#1C2627] focus:outline-none focus:ring-2 focus:ring-[#C659A2]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Cantidad de Personas *
                </label>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setCheckInForm({ ...checkInForm, peopleCount: Math.max(1, checkInForm.peopleCount - 1) })}
                    className="h-10 w-10 rounded-xl border border-slate-300 bg-slate-100 text-base font-bold text-slate-700 hover:bg-slate-200 transition"
                  >
                    -
                  </button>
                  <span className="w-12 text-center text-lg font-black text-[#1C2627]">
                    {checkInForm.peopleCount}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCheckInForm({ ...checkInForm, peopleCount: checkInForm.peopleCount + 1 })}
                    className="h-10 w-10 rounded-xl border border-slate-300 bg-slate-100 text-base font-bold text-slate-700 hover:bg-slate-200 transition"
                  >
                    +
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Notas adicionales (Opcional)
                </label>
                <input
                  type="text"
                  placeholder="Ej. Conexión para laptop, trajo juego de mesa"
                  value={checkInForm.notes}
                  onChange={(e) => setCheckInForm({ ...checkInForm, notes: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-[#1C2627] focus:outline-none focus:ring-2 focus:ring-[#C659A2]"
                />
              </div>

              <div className="rounded-2xl bg-emerald-50 p-3 text-xs text-emerald-900 border border-emerald-200">
                ⏱️ El cronómetro comenzará a correr inmediatamente al confirmar.
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setCheckInTable(null)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 transition"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-emerald-700 transition shadow-sm"
                >
                  Iniciar Conteo ➜
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL: OPCIONES DE MESA OCUPADA */}
      {/* ========================================================= */}
      {selectedStay && selectedStay.table.activeStay && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-[#1C2627]">
                  Mesa {selectedStay.table.number} · Opciones
                </h3>
                <p className="text-xs text-slate-500">
                  {selectedStay.table.activeStay.clientName} ({selectedStay.table.activeStay.peopleCount} pers.)
                </p>
              </div>
              <button
                onClick={() => setSelectedStay(null)}
                className="text-lg font-bold text-slate-400 hover:text-slate-700"
              >
                ✕
              </button>
            </div>

            <div className="space-y-2.5">
              <button
                onClick={() => {
                  handleToggleDrink(selectedStay.stayId);
                  setSelectedStay(null);
                }}
                className="w-full rounded-xl border border-amber-300 bg-amber-50 p-3 text-left text-xs font-bold text-amber-900 hover:bg-amber-100 transition flex items-center justify-between"
              >
                <span>☕ Bebida de Cortesía</span>
                <span className="font-extrabold">
                  {selectedStay.table.activeStay.complimentaryDrinkClaimed ? 'Reclamada ✓' : 'Pendiente ➜'}
                </span>
              </button>

              <button
                onClick={() => {
                  setShowRelocateModal(true);
                }}
                className="w-full rounded-xl border border-blue-200 bg-blue-50 p-3 text-left text-xs font-bold text-blue-900 hover:bg-blue-100 transition flex items-center justify-between"
              >
                <span>🔄 Cambiar de Mesa</span>
                <span>Seleccionar ➜</span>
              </button>

              {hasRole('ADMINISTRADOR') || hasRole('CAJERO') ? (
                <button
                  onClick={() => handleCancelStay(selectedStay.stayId, selectedStay.table.activeStay!.clientName)}
                  className="w-full rounded-xl border border-red-200 bg-red-50 p-3 text-left text-xs font-bold text-red-700 hover:bg-red-100 transition flex items-center justify-between"
                >
                  <span>⚠️ Cancelar Estadía</span>
                  <span>Sin costo</span>
                </button>
              ) : null}
            </div>

            <button
              onClick={() => setSelectedStay(null)}
              className="w-full rounded-xl border border-slate-200 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 transition"
            >
              Cerrar
            </button>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL: CAMBIAR DE MESA (REUBICAR) */}
      {/* ========================================================= */}
      {showRelocateModal && selectedStay && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl border border-slate-200 space-y-4">
            <h3 className="text-base font-extrabold text-[#1C2627]">Reubicar Grupo a Otra Mesa</h3>
            <p className="text-xs text-slate-500">
              Mesa actual: <strong>Mesa {selectedStay.table.number}</strong>. El tiempo acumulado se mantendrá sin interrupciones.
            </p>

            {availableTables.length === 0 ? (
              <p className="text-xs text-red-600 font-bold">No hay otras mesas libres en este momento.</p>
            ) : (
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-700">Selecciona la nueva mesa:</label>
                <select
                  value={targetTableId}
                  onChange={(e) => setTargetTableId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 p-2.5 text-xs font-semibold text-[#1C2627] focus:outline-none focus:ring-2 focus:ring-[#C659A2]"
                >
                  <option value="">-- Elige una mesa libre --</option>
                  {availableTables.map((at) => (
                    <option key={at.id} value={at.id}>
                      Mesa {at.number} - {at.name} (Cap. {at.capacity})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
              <button
                onClick={() => {
                  setShowRelocateModal(false);
                  setTargetTableId('');
                }}
                className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-100"
              >
                Cancelar
              </button>
              <button
                onClick={handleRelocateTable}
                disabled={!targetTableId}
                className="rounded-xl bg-blue-600 px-3.5 py-1.5 text-xs font-extrabold text-white hover:bg-blue-700 disabled:opacity-40 transition"
              >
                Mudar Grupo ➜
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL: FINALIZAR ESTADÍA (CHECK-OUT PRELIMINAR) */}
      {/* ========================================================= */}
      {closingStay && closingStay.activeStay && !closingSummary && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <span className="rounded-full bg-[#F86A7B]/20 px-2 py-0.5 text-[10px] font-black uppercase text-[#F86A7B]">
                Check-out de Tiempo
              </span>
              <h3 className="text-xl font-black text-[#1C2627] mt-1">
                Finalizar Estadía: Mesa {closingStay.number}
              </h3>
              <p className="text-xs text-slate-500">
                Cliente: <strong>{closingStay.activeStay.clientName}</strong> ({closingStay.activeStay.peopleCount} personas)
              </p>
            </div>

            {/* Resumen en vivo */}
            <div className="rounded-2xl bg-slate-50 p-4 border border-slate-200 space-y-2.5">
              <div className="flex justify-between text-xs text-slate-600">
                <span>Tiempo cronometrado:</span>
                <span className="font-mono font-bold text-sm text-[#1C2627]">
                  {formatStopwatch(closingStay.activeStay.startTime)}
                </span>
              </div>
              <div className="flex justify-between text-xs text-slate-600">
                <span>Tarifa aplicada:</span>
                <span className="font-bold text-[#1C2627]">
                  Bs {closingStay.activeStay.pricePerHour.toFixed(2)} / hora / persona
                </span>
              </div>
              <div className="flex justify-between text-xs text-slate-600">
                <span>Cortesía de bebida:</span>
                <span className="font-bold text-amber-900">
                  {closingStay.activeStay.complimentaryDrinkClaimed ? 'Servida ✓' : 'No reclamada'}
                </span>
              </div>
              <div className="border-t border-slate-200 pt-2 flex justify-between items-center">
                <span className="text-sm font-extrabold text-[#1C2627]">Subtotal Tiempo Estimado:</span>
                <span className="text-xl font-black text-[#C659A2]">
                  Bs {calculateLiveCost(closingStay.activeStay.startTime, closingStay.activeStay.pricePerHour, closingStay.activeStay.peopleCount).toFixed(2)}
                </span>
              </div>
            </div>

            <p className="text-[11px] text-slate-500">
              Al finalizar, el cronómetro se detendrá definitivamente y la mesa quedará libre para el próximo cliente.
            </p>

            <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
              <button
                onClick={() => setClosingStay(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100"
              >
                Continuar Estadía
              </button>
              <button
                onClick={handleConfirmClose}
                className="rounded-xl bg-[#F86A7B] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#e05667] transition shadow-sm"
              >
                Confirmar y Cerrar Mesa ➜
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL: RESUMEN DE ESTADÍA CERRADA (RECIBO DE TIEMPO) */}
      {/* ========================================================= */}
      {closingSummary && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl border border-emerald-300 text-center space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-2xl text-emerald-700">
              ✓
            </div>
            <div>
              <h3 className="text-xl font-black text-[#1C2627]">¡Estadía Finalizada!</h3>
              <p className="text-xs text-slate-500">La mesa ha sido liberada con éxito.</p>
            </div>

            <div className="rounded-2xl bg-slate-50 p-4 text-left text-xs space-y-2 border border-slate-200">
              <div className="flex justify-between">
                <span className="text-slate-500">Cliente:</span>
                <span className="font-extrabold text-[#1C2627]">{closingSummary.clientName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Personas:</span>
                <span className="font-bold">{closingSummary.peopleCount}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Duración total:</span>
                <span className="font-bold text-[#1C2627]">{closingSummary.totalMinutes} minutos</span>
              </div>
              <div className="border-t border-slate-200 pt-2 flex justify-between items-center">
                <span className="font-bold text-[#1C2627]">Monto a cobrar:</span>
                <span className="text-xl font-black text-[#C659A2]">
                  Bs {Number(closingSummary.timeCost || 0).toFixed(2)}
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-2 pt-1">
              <button
                onClick={() => {
                  const pendingStay: PendingStay = {
                    id: closingSummary.id,
                    clientName: closingSummary.clientName,
                    peopleCount: closingSummary.peopleCount,
                    totalMinutes: closingSummary.totalMinutes,
                    pricePerHour: Number(closingSummary.pricePerHour || 0),
                    timeCost: Number(closingSummary.timeCost || 0),
                    paidAmount: Number(closingSummary.paidAmount || 0),
                    remainingBalance: Math.max(
                      0,
                      Number(closingSummary.timeCost || 0) - Number(closingSummary.paidAmount || 0)
                    ),
                    table: closingSummary.table,
                  };
                  setPaymentModalStay(pendingStay);
                  setClosingSummary(null);
                  setClosingStay(null);
                }}
                className="w-full rounded-xl bg-emerald-600 py-2.5 text-xs font-black text-white hover:bg-emerald-700 transition shadow-sm flex items-center justify-center gap-2"
              >
                <span>💵 Cobrar en Caja Ahora</span>
              </button>

              <button
                onClick={() => {
                  setClosingSummary(null);
                  setClosingStay(null);
                }}
                className="w-full rounded-xl bg-slate-100 py-2 text-xs font-extrabold text-slate-600 hover:bg-slate-200 transition"
              >
                Cerrar y Volver al Tablero
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL: COBRAR ESTADÍA / CAJA DIRECTA */}
      {/* ========================================================= */}
      {paymentModalStay && (
        <PaymentModal
          stay={paymentModalStay}
          isOpen={!!paymentModalStay}
          onClose={() => setPaymentModalStay(null)}
          onSuccess={() => {
            setPaymentModalStay(null);
            loadData();
          }}
          apiFetch={apiFetch}
        />
      )}
    </div>
  );
}
