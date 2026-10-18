'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  Ban,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  Clock3,
  Coffee,
  Coins,
  CreditCard,
  FileText,
  Filter,
  History,
  Info,
  Plus,
  Receipt,
  Search,
  Shield,
  User,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '@/components/auth-provider';
import { apiFetch } from '@/lib/api';
import { RegisterGroupModal } from '@/components/stays/register-group-modal';

function ModalPortal({ children }: { children: React.ReactNode }) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, []);

  if (!mounted) return null;
  return createPortal(children, document.body);
}

// =========================================================================
// TODO: TARIFAS DE TIEMPO
// En esta versión simplificada, el módulo de Estadías solo controla el cronómetro
// y el tiempo transcurrido. El cajero define el monto a cobrar manualmente en Caja.
// Si más adelante se automatiza el tarifario en estadías, se reactivarán estas constantes:
//
// export const FIXED_TIERS: Record<number, number> = {
//   1: 6.0, 2: 11.0, 3: 15.0, 4: 18.0, 5: 21.0, 6: 24.0, 7: 26.0, 8: 28.0, 12: 30.0,
// };
// =========================================================================

export interface StayMemberData {
  id: string;
  stayId: string;
  name: string;
  startTime: string;
  endTime?: string | null;
  totalMinutes?: number | null;
  timeCost?: number | null;
  paidAmount?: number | null;
  status: 'ACTIVO' | 'FINALIZADO' | 'EXONERADO';
  paymentStatus: 'PENDIENTE' | 'PAGADO' | 'EXONERADO';
  elapsedMinutes?: number;
}

interface ActiveStayData {
  id: string;
  clientName: string;
  peopleCount: number;
  requestedHours: number;
  startTime: string;
  notes?: string;
  activeMembersCount?: number;
  members?: StayMemberData[];
  user: {
    id: string;
    username: string;
    email?: string;
  };
}

interface StayHistoryItem {
  id: string;
  clientName: string;
  peopleCount: number;
  requestedHours: number;
  startTime: string;
  endTime?: string;
  status: string;
  totalMinutes?: number;
  timeCost?: number;
  paidAmount?: number;
  notes?: string;
  members?: StayMemberData[];
  user: {
    username: string;
    email?: string;
  };
  payments?: Array<{
    id: string;
    amount: number;
    method: string;
    status: string;
    stayMemberId?: string | null;
  }>;
}

export default function StaysPage() {
  const { user } = useAuth();

  // Navegación
  const [activeTab, setActiveTab] = useState<'active' | 'history' | 'rates'>('active');
  const [activeStays, setActiveStays] = useState<ActiveStayData[]>([]);
  const [history, setHistory] = useState<StayHistoryItem[]>([]);
  const [historyTotal, setHistoryTotal] = useState<number>(0);
  const [isLoading, setIsLoading] = useState(true);
  const [currentTime, setCurrentTime] = useState<number>(Date.now());
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Filtros
  const [groupSearch, setGroupSearch] = useState('');
  const [historyDateFilter, setHistoryDateFilter] = useState<'today' | 'yesterday' | 'all' | 'custom'>('today');
  const [customDate, setCustomDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [historySearch, setHistorySearch] = useState('');
  const [historyStatusFilter, setHistoryStatusFilter] = useState<'ALL' | 'FINALIZADA' | 'CANCELADA'>('ALL');

  // Modales
  const [showCheckInModal, setShowCheckInModal] = useState(false);
  const [checkInSubmitting, setCheckInSubmitting] = useState(false);
  const [checkInForm, setCheckInForm] = useState({
    clientName: '',
    peopleCount: 2,
    requestedHours: 1,
    notes: '',
  });

  const [closingStay, setClosingStay] = useState<ActiveStayData | null>(null);
  const [isClosingStayLoading, setIsClosingStayLoading] = useState(false);

  // Cronómetro local
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Cargar estadías activas
  const loadActiveData = async () => {
    try {
      setIsLoading(true);
      const activeData = await apiFetch<ActiveStayData[]>('/stays/active');
      setActiveStays(activeData);
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Error al cargar estadías activas' });
    } finally {
      setIsLoading(false);
    }
  };

  // Cargar historial
  const loadHistory = async () => {
    try {
      setIsLoading(true);
      let dateQuery = '';
      if (historyDateFilter === 'today') {
        dateQuery = 'date=today';
      } else if (historyDateFilter === 'yesterday') {
        const yesterday = new Date();
        yesterday.setDate(yesterday.getDate() - 1);
        const yStr = yesterday.toISOString().split('T')[0];
        dateQuery = `date=${yStr}`;
      } else if (historyDateFilter === 'custom' && customDate) {
        dateQuery = `date=${customDate}`;
      }

      const url = dateQuery ? `/stays/history?${dateQuery}&limit=100` : '/stays/history?limit=100';
      const res = await apiFetch<{ items: StayHistoryItem[]; total: number }>(url);
      setHistory(res.items || []);
      setHistoryTotal(res.total || 0);
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Error al cargar historial' });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadActiveData();
  }, []);

  useEffect(() => {
    if (activeTab === 'history') {
      loadHistory();
    }
  }, [activeTab, historyDateFilter, customDate]);

  // Formato de cronómetro
  const formatStopwatch = (startTimeStr: string) => {
    const start = new Date(startTimeStr).getTime();
    const diffSec = Math.max(0, Math.floor((currentTime - start) / 1000));
    const h = Math.floor(diffSec / 3600);
    const m = Math.floor((diffSec % 3600) / 60);
    const s = diffSec % 60;
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const formatMinutesReadable = (totalMinutes: number) => {
    const h = Math.floor(totalMinutes / 60);
    const m = totalMinutes % 60;
    if (h === 0) return `${m}m`;
    return `${h}h ${m}m`;
  };

  const formatTimeOnly = (dateStr: string) => {
    try {
      return new Date(dateStr).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch {
      return '--:--';
    }
  };

  // Filtrado de grupos activos
  const filteredActiveStays = useMemo(() => {
    return activeStays.filter((stay) => {
      if (groupSearch.trim() === '') return true;
      const term = groupSearch.toLowerCase();
      return (
        stay.clientName.toLowerCase().includes(term) ||
        stay.user.username.toLowerCase().includes(term) ||
        (stay.members || []).some((m) => m.name.toLowerCase().includes(term))
      );
    });
  }, [activeStays, groupSearch]);

  // Métricas
  const activeMetrics = useMemo(() => {
    let totalPeople = 0;
    let activeMembers = 0;
    let finishedMembers = 0;

    activeStays.forEach((s) => {
      totalPeople += s.peopleCount;
      (s.members || []).forEach((m) => {
        if (m.status === 'ACTIVO') activeMembers++;
        else finishedMembers++;
      });
    });

    return {
      totalGroups: activeStays.length,
      totalPeople,
      activeMembers,
      finishedMembers,
    };
  }, [activeStays]);

  // Handlers
  const handleOpenGroupStay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkInForm.clientName.trim()) {
      setFeedback({ type: 'error', message: 'Indica el nombre o mesa del grupo' });
      return;
    }

    try {
      setCheckInSubmitting(true);
      await apiFetch('/stays', {
        method: 'POST',
        body: JSON.stringify({
          clientName: checkInForm.clientName.trim(),
          peopleCount: Number(checkInForm.peopleCount),
          requestedHours: 1,
          notes: checkInForm.notes.trim() || undefined,
        }),
      });

      setFeedback({ type: 'success', message: `¡Grupo "${checkInForm.clientName}" iniciado! Cronómetro en marcha.` });
      setShowCheckInModal(false);
      setCheckInForm({
        clientName: '',
        peopleCount: 2,
        requestedHours: 1,
        notes: '',
      });
      loadActiveData();
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Error al registrar grupo' });
    } finally {
      setCheckInSubmitting(false);
    }
  };

  // Finalizar tiempo de un miembro individual
  const handleCheckoutMember = async (stay: ActiveStayData, member: StayMemberData) => {
    try {
      const checkedOut = await apiFetch<StayMemberData>(`/stays/${stay.id}/members/${member.id}/checkout`, {
        method: 'POST',
      });

      setFeedback({
        type: 'success',
        message: `Tiempo finalizado para ${member.name} (${checkedOut.totalMinutes || 1} min). Ya está disponible en Caja para cobrar.`,
      });
      loadActiveData();
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err.message || 'Error al finalizar tiempo del miembro',
      });
    }
  };

  // Renombrar miembro
  const handleRenameMember = async (stayId: string, memberId: string, currentName: string) => {
    const newName = prompt('Editar nombre del integrante:', currentName);
    if (!newName || newName.trim() === '' || newName.trim() === currentName) return;

    try {
      await apiFetch(`/stays/${stayId}/members/${memberId}`, {
        method: 'PATCH',
        body: JSON.stringify({ name: newName.trim() }),
      });
      loadActiveData();
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Error al renombrar' });
    }
  };

  // Finalizar toda la estadía (todos los miembros restantes)
  const handleConfirmCloseStay = async (stay: ActiveStayData) => {
    try {
      setIsClosingStayLoading(true);
      await apiFetch(`/stays/${stay.id}/close`, {
        method: 'POST',
      });

      setClosingStay(null);
      setFeedback({
        type: 'success',
        message: `Estadía de "${stay.clientName}" finalizada. Todos los integrantes han sido enviados a Caja para su cobro.`,
      });
      loadActiveData();
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Error al finalizar estadía' });
    } finally {
      setIsClosingStayLoading(false);
    }
  };

  const handleCancelStay = async (stayId: string, clientName: string) => {
    const reason = prompt(`¿Motivo de cancelación de la estadía "${clientName}"?`);
    if (!reason) return;

    try {
      await apiFetch(`/stays/${stayId}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      });
      setFeedback({ type: 'success', message: `Estadía "${clientName}" cancelada` });
      loadActiveData();
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Error al cancelar' });
    }
  };

  return (
    <div className="relative space-y-6 overflow-hidden pb-10">
      {/* Decorative Blobs */}
      <div
        aria-hidden
        className="pointer-events-none absolute -top-32 -right-32 h-72 w-72 rounded-full bg-[#7c5cff]/10 blur-3xl"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -bottom-20 -left-20 h-60 w-60 rounded-full bg-[#C659A2]/10 blur-3xl"
      />

      {/* HEADER */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#7c5cff] to-[#C659A2] shadow-lg">
            <Clock3 className="h-6 w-6 text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-black tracking-tight text-white sm:text-3xl">
              Estadías y Control de Tiempo
            </h1>
            <p className="mt-0.5 text-xs text-slate-400">
              Gestión de cronómetros por grupo y salidas individuales de integrantes
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowCheckInModal(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#C659A2] via-[#7c5cff] to-[#0387C0] px-4 py-2.5 text-xs font-black text-white shadow-md transition hover:opacity-90"
        >
          <Plus className="h-4 w-4" />
          Nuevo Grupo
        </button>
      </div>

      {/* FEEDBACK TOAST */}
      {feedback && (
        <div
          className={`flex items-center justify-between gap-3 rounded-2xl border p-4 text-xs font-bold ${
            feedback.type === 'success'
              ? 'border-[#34d399]/30 bg-[#34d399]/10 text-[#6ee7b7]'
              : 'border-[#fb7185]/30 bg-[#fb7185]/10 text-[#fda4af]'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? <Check className="h-4 w-4" /> : <Ban className="h-4 w-4" />}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="rounded-lg p-1 transition hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* TABS */}
      <div className="flex gap-1.5 overflow-x-auto rounded-2xl border border-white/8 bg-[#111a2e]/90 p-1.5">
        {([
          { key: 'active' as const, label: 'Grupos Activos', icon: Clock3, count: activeStays.length },
          { key: 'history' as const, label: 'Historial', icon: CalendarDays },
          { key: 'rates' as const, label: 'Información y Reglas', icon: Receipt },
        ]).map((tab) => {
          const TabIcon = tab.icon;
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-black transition ${
                isActive
                  ? 'bg-gradient-to-r from-[#7c5cff] to-[#C659A2] text-white shadow-md'
                  : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'
              }`}
            >
              <TabIcon className="h-3.5 w-3.5" />
              {tab.label}
              {tab.count !== undefined && tab.count > 0 && (
                <span className="ml-1 rounded-full bg-white/20 px-1.5 py-px text-[10px] font-black text-white">
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ========================================================= */}
      {/* TAB 1: GRUPOS ACTIVOS */}
      {/* ========================================================= */}
      {activeTab === 'active' && (
        <div className="space-y-6">
          {/* Métricas */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border border-white/8 bg-[#111a2e]/90 p-4">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Grupos en Local</span>
              <div className="mt-1 flex items-baseline gap-1">
                <span className="text-2xl font-black text-white">{activeMetrics.totalGroups}</span>
                <span className="text-xs text-slate-500">mesas</span>
              </div>
            </div>

            <div className="rounded-2xl border border-white/8 bg-[#111a2e]/90 p-4">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Total Personas</span>
              <div className="mt-1 flex items-baseline gap-1">
                <span className="text-2xl font-black text-[#7dd3fc]">{activeMetrics.totalPeople}</span>
                <span className="text-xs text-slate-500">clientes</span>
              </div>
            </div>

            <div className="rounded-2xl border border-[#34d399]/20 bg-[#34d399]/5 p-4">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#6ee7b7]">Personas Activas</span>
              <div className="mt-1 flex items-baseline gap-1">
                <span className="text-2xl font-black text-[#34d399]">{activeMetrics.activeMembers}</span>
                <span className="text-xs text-[#6ee7b7]/70">en sala</span>
              </div>
            </div>

            <div className="rounded-2xl border border-[#818cf8]/20 bg-[#7c5cff]/5 p-4">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#a78bfa]">Salidas Listas p/ Cobro</span>
              <div className="mt-1 flex items-baseline gap-1">
                <span className="text-2xl font-black text-[#a78bfa]">{activeMetrics.finishedMembers}</span>
                <span className="text-xs text-[#a78bfa]/70">en caja</span>
              </div>
            </div>
          </div>

          {/* Barra de Búsqueda */}
          <div className="overflow-hidden rounded-[1.6rem] border border-white/8 bg-[#111a2e]/90 p-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={groupSearch}
                onChange={(e) => setGroupSearch(e.target.value)}
                placeholder="Buscar por nombre de grupo, integrante o responsable..."
                className="w-full rounded-xl border border-white/10 bg-[#0b1220] py-2.5 pl-10 pr-3 text-xs text-slate-100 outline-none placeholder:text-slate-500 focus:border-[#7c5cff]"
              />
            </div>
          </div>

          {/* Grid de Grupos Activos */}
          {isLoading ? (
            <div className="flex flex-col items-center gap-3 p-14">
              <span className="h-7 w-7 animate-spin rounded-full border-2 border-[#7c5cff] border-t-transparent" />
              <p className="text-xs font-bold text-slate-400">Cargando grupos activos...</p>
            </div>
          ) : filteredActiveStays.length === 0 ? (
            <div className="flex flex-col items-center gap-4 rounded-[1.6rem] border border-white/8 bg-[#111a2e]/90 p-14 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-white/8 bg-[#0b1220]">
                <Users className="h-7 w-7 text-slate-500" />
              </div>
              <div>
                <h3 className="text-base font-black text-white">No hay grupos activos en este momento</h3>
                <p className="mt-1 text-xs text-slate-400">
                  Registra un grupo para comenzar a cronometrar el tiempo de estadía.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCheckInModal(true)}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#C659A2] via-[#7c5cff] to-[#0387C0] px-4 py-2.5 text-xs font-black text-white transition hover:opacity-90"
              >
                <Plus className="h-4 w-4" />
                Registrar Nuevo Grupo
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
              {filteredActiveStays.map((stay) => {
                const activeCount = stay.members?.filter((m) => m.status === 'ACTIVO').length || 0;
                const totalMembers = stay.members?.length || stay.peopleCount;
                const elapsedMin = Math.max(0, Math.floor((currentTime - new Date(stay.startTime).getTime()) / 60000));

                return (
                  <div
                    key={stay.id}
                    className="flex flex-col justify-between space-y-4 rounded-[1.6rem] border border-white/8 bg-[#111a2e]/90 p-5 shadow-[0_20px_50px_rgba(0,0,0,.35)] transition duration-200 hover:border-[#7c5cff]/30"
                  >
                    {/* Encabezado */}
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="truncate text-lg font-black tracking-tight text-white">
                            {stay.clientName}
                          </h3>
                          <div className="mt-1.5 flex items-center gap-2">
                            <span className="inline-flex items-center gap-1 rounded-full border border-white/8 bg-[#0b1220] px-2.5 py-0.5 text-[11px] font-bold text-slate-300">
                              <Users className="h-3 w-3 text-slate-400" />
                              {totalMembers} {totalMembers === 1 ? 'persona' : 'personas'}
                            </span>
                          </div>
                        </div>

                        <span className="shrink-0 rounded-full border border-[#34d399]/30 bg-[#34d399]/10 px-2.5 py-0.5 text-[10px] font-black uppercase text-[#6ee7b7]">
                          {activeCount} en sala
                        </span>
                      </div>

                      <div className="mt-3 flex items-center justify-between border-t border-white/6 pt-2.5 text-[11px] text-slate-400">
                        <span>Entrada: <strong className="text-slate-200">{formatTimeOnly(stay.startTime)}</strong></span>
                        <span>Atendido por: <strong className="text-slate-200">@{stay.user.username}</strong></span>
                      </div>
                    </div>

                    {/* Cronómetro del Grupo */}
                    <div className="rounded-2xl border border-white/8 bg-[#0b1220] p-4">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Cronómetro General</span>
                        <span className="text-[10px] font-bold text-slate-500">{elapsedMin} min transcurridos</span>
                      </div>
                      <div className="mt-1 font-mono text-3xl font-black text-white">
                        {formatStopwatch(stay.startTime)}
                      </div>
                    </div>

                    {/* Lista de Integrantes del Grupo */}
                    <div className="space-y-2 rounded-2xl border border-white/8 bg-[#0b1220]/60 p-3.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-black uppercase tracking-wider text-slate-300">
                          Integrantes ({activeCount}/{totalMembers} activos)
                        </span>
                        <span className="text-[10px] text-slate-500 italic">Salidas individuales</span>
                      </div>

                      <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                        {(stay.members || []).map((m) => {
                          const isActive = m.status === 'ACTIVO';
                          const mMinutes = isActive
                            ? Math.max(0, Math.floor((currentTime - new Date(m.startTime).getTime()) / 60000))
                            : m.totalMinutes || 0;

                          return (
                            <div
                              key={m.id}
                              className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 text-xs transition ${
                                isActive
                                  ? 'border-white/10 bg-[#111a2e] text-white'
                                  : 'border-white/5 bg-white/2 text-slate-500 opacity-80'
                              }`}
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => handleRenameMember(stay.id, m.id, m.name)}
                                    className="truncate font-bold text-white hover:underline text-left"
                                    title="Click para cambiar nombre"
                                  >
                                    {m.name}
                                  </button>
                                  <span
                                    className={`rounded-full px-1.5 py-px text-[9px] font-black uppercase ${
                                      isActive
                                        ? 'bg-[#34d399]/20 text-[#6ee7b7]'
                                        : m.paymentStatus === 'PAGADO'
                                        ? 'bg-blue-500/20 text-blue-300'
                                        : 'bg-purple-500/20 text-purple-300'
                                    }`}
                                  >
                                    {isActive ? 'Activo' : m.paymentStatus === 'PAGADO' ? 'Pagado' : 'Finalizado'}
                                  </span>
                                </div>
                                <div className="mt-0.5 text-[11px] text-slate-400 flex items-center gap-1 font-mono">
                                  <Clock3 className="h-3 w-3 text-slate-500" />
                                  {isActive ? formatStopwatch(m.startTime) : `${mMinutes} min`}
                                </div>
                              </div>

                              <div>
                                {isActive ? (
                                  <button
                                    type="button"
                                    onClick={() => handleCheckoutMember(stay, m)}
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#7c5cff] to-[#C659A2] px-2.5 py-1.5 text-[11px] font-black text-white shadow-sm transition hover:opacity-90"
                                    title="Finaliza el tiempo de esta persona y la envía a Caja para cobrar"
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    Finalizar Tiempo
                                  </button>
                                ) : (
                                  <span className="text-[10px] font-bold text-slate-400 bg-white/5 px-2 py-1 rounded">
                                    {m.paymentStatus === 'PAGADO' ? '✓ Cobrado en Caja' : '⏳ Pendiente en Caja'}
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Notas */}
                    {stay.notes && (
                      <p className="flex items-start gap-2 rounded-xl bg-[#0b1220] p-2.5 text-[11px] italic text-slate-400">
                        <FileText className="mt-0.5 h-3 w-3 shrink-0 text-slate-500" />
                        {stay.notes}
                      </p>
                    )}

                    {/* Acciones del Grupo */}
                    <div className="space-y-2 border-t border-white/6 pt-3">
                      <button
                        type="button"
                        onClick={() => setClosingStay(stay)}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#34d399] to-[#058148] py-2.5 text-xs font-black text-white shadow-md transition hover:brightness-110 active:scale-[.99]"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        Finalizar Estadía del Grupo
                      </button>

                      <div className="text-right">
                        <button
                          type="button"
                          onClick={() => handleCancelStay(stay.id, stay.clientName)}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-[#fb7185] transition hover:text-[#fda4af]"
                        >
                          <Ban className="h-3 w-3" />
                          Cancelar estadía
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 2: HISTORIAL */}
      {/* ========================================================= */}
      {activeTab === 'history' && (
        <div className="space-y-6">
          <div className="overflow-hidden rounded-[1.6rem] border border-white/8 bg-[#111a2e]/90 p-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-white/8 pb-4">
              <div>
                <h3 className="text-sm font-black text-white">Historial de Estadías</h3>
                <p className="text-xs text-slate-400">Registro histórico de grupos atendidos y tiempos</p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {([
                  { key: 'today' as const, label: 'Hoy', icon: CalendarDays },
                  { key: 'yesterday' as const, label: 'Ayer', icon: ChevronLeft },
                  { key: 'all' as const, label: 'Todo', icon: History },
                ]).map((f) => {
                  const FilterIcon = f.icon;
                  const isActive = historyDateFilter === f.key;
                  return (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() => setHistoryDateFilter(f.key)}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                        isActive
                          ? 'bg-gradient-to-r from-[#7c5cff] to-[#C659A2] text-white'
                          : 'border border-white/8 bg-[#0b1220] text-slate-400 hover:bg-white/5'
                      }`}
                    >
                      <FilterIcon className="h-3 w-3" />
                      {f.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-4 overflow-x-auto">
              {history.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  No hay registros de estadías para el período seleccionado.
                </div>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/6 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Grupo</th>
                      <th className="px-4 py-3">Fecha y Hora</th>
                      <th className="px-4 py-3 text-center">Personas</th>
                      <th className="px-4 py-3 text-center">Duración</th>
                      <th className="px-4 py-3 text-right">Monto Cobrado</th>
                      <th className="px-4 py-3 text-center">Estado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/6">
                    {history.map((item) => (
                      <tr key={item.id} className="transition hover:bg-white/2">
                        <td className="px-4 py-3 font-bold text-white">
                          {item.clientName}
                          <span className="block text-[10px] font-normal text-slate-500">
                            @{item.user.username}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-400">
                          {new Date(item.startTime).toLocaleString('es-BO', {
                            dateStyle: 'short',
                            timeStyle: 'short',
                          })}
                        </td>
                        <td className="px-4 py-3 text-center text-slate-300">{item.peopleCount}</td>
                        <td className="px-4 py-3 text-center font-mono text-slate-300">
                          {item.totalMinutes ? `${item.totalMinutes} min` : '--'}
                        </td>
                        <td className="px-4 py-3 text-right font-black text-white">
                          Bs {Number(item.paidAmount || 0).toFixed(2)}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${
                              item.status === 'FINALIZADA'
                                ? 'border border-[#34d399]/30 bg-[#34d399]/10 text-[#6ee7b7]'
                                : 'border border-[#fb7185]/30 bg-[#fb7185]/10 text-[#fda4af]'
                            }`}
                          >
                            {item.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 3: INFORMACIÓN Y REGLAS */}
      {/* ========================================================= */}
      {activeTab === 'rates' && (
        <div className="space-y-6">
          <div className="rounded-[1.6rem] border border-white/8 bg-[#111a2e]/90 p-6 space-y-4">
            <h3 className="text-base font-black text-white">Funcionamiento del Módulo de Estadías</h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              En este sistema, el módulo de <strong>Estadías y Tiempo</strong> tiene como objetivo primordial
              contabilizar con precisión el tiempo que cada grupo y cada integrante pasa en el anticafé.
            </p>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 text-xs">
              <div className="rounded-xl border border-white/8 bg-[#0b1220] p-4 space-y-1.5">
                <span className="font-black text-[#7dd3fc] uppercase text-[11px] block">1. Cronómetro Abierto</span>
                <p className="text-slate-400">
                  El cronómetro corre desde el momento en que se registra el grupo. No se define un tiempo límite forzado.
                </p>
              </div>
              <div className="rounded-xl border border-white/8 bg-[#0b1220] p-4 space-y-1.5">
                <span className="font-black text-[#a78bfa] uppercase text-[11px] block">2. Salidas Individuales</span>
                <p className="text-slate-400">
                  Si un integrante se retira antes que el resto, pulsas &quot;Finalizar Tiempo&quot; en su tarjeta y su cuenta pasa a Caja.
                </p>
              </div>
              <div className="rounded-xl border border-white/8 bg-[#0b1220] p-4 space-y-1.5">
                <span className="font-black text-[#34d399] uppercase text-[11px] block">3. Cobro Manual en Caja</span>
                <p className="text-slate-400">
                  El cajero visualiza los minutos transcurridos y los consumos adicionales del grupo para ingresar el monto a cobrar.
                </p>
              </div>
              <div className="rounded-xl border border-white/8 bg-[#0b1220] p-4 space-y-1.5">
                <span className="font-black text-[#f0abfc] uppercase text-[11px] block">4. Cortesía de Bebida</span>
                <p className="text-slate-400">
                  Cada integrante tiene derecho a 1 bebida de cortesía incluida durante su estadía.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL: REGISTRAR NUEVO GRUPO */}
      {/* ========================================================= */}
      {showCheckInModal && (
        <ModalPortal>
          <RegisterGroupModal
            open={showCheckInModal}
            form={checkInForm}
            username={user?.username}
            submitting={checkInSubmitting}
            onChange={setCheckInForm}
            onClose={() => setShowCheckInModal(false)}
            onSubmit={handleOpenGroupStay}
          />
        </ModalPortal>
      )}

      {/* ========================================================= */}
      {/* MODAL: CONFIRMAR FINALIZACIÓN DEL GRUPO COMPLETO */}
      {/* ========================================================= */}
      {closingStay && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-[#0b1220]/75 p-4 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
          >
            <div className="w-full max-w-md space-y-5 rounded-3xl border border-white/10 bg-[#121a2e] p-6 text-slate-100 shadow-2xl">
              <div className="flex items-start gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#34d399] to-[#058148] shadow-md">
                  <CheckCircle2 className="h-6 w-6 text-white" />
                </div>
                <div>
                  <h3 className="text-base font-black text-white">
                    Finalizar Estadía del Grupo
                  </h3>
                  <p className="text-xs text-slate-400">
                    Se detendrá el cronómetro para todos los integrantes activos
                  </p>
                </div>
              </div>

              <div className="space-y-2 rounded-2xl border border-white/10 bg-[#0b1220] p-4 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-400">Grupo:</span>
                  <span className="font-bold text-white">{closingStay.clientName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Total Integrantes:</span>
                  <span className="font-bold text-white">{closingStay.peopleCount} personas</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Permanencia Grupo:</span>
                  <span className="font-bold text-white">
                    {Math.max(0, Math.floor((currentTime - new Date(closingStay.startTime).getTime()) / 60000))} min
                  </span>
                </div>
              </div>

              <p className="rounded-xl border border-[#38bdf8]/20 bg-[#0387C0]/10 p-3 text-xs text-[#7dd3fc]">
                ℹ️ Los integrantes pasarán a la sección <strong>Cuentas por Cobrar</strong> en Caja para que el cajero registre los pagos correspondientes.
              </p>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setClosingStay(null)}
                  disabled={isClosingStayLoading}
                  className="w-1/3 rounded-xl border border-white/10 py-2.5 text-xs font-bold text-slate-300 hover:bg-white/5"
                >
                  Volver
                </button>
                <button
                  type="button"
                  disabled={isClosingStayLoading}
                  onClick={() => handleConfirmCloseStay(closingStay)}
                  className="flex w-2/3 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#34d399] to-[#058148] py-2.5 text-xs font-black text-white shadow-md hover:brightness-110 disabled:opacity-50"
                >
                  {isClosingStayLoading ? 'Finalizando...' : 'Confirmar y Enviar a Caja'}
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
}
