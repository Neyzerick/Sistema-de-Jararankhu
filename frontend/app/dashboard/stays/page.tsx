'use client';

import React, { useEffect, useState, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Ban,
  Bell,
  BellOff,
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
  Gauge,
  History,
  Info,
  Plus,
  Receipt,
  Search,
  Shield,
  Table2,
  Timer,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from '@/components/auth-provider';
import { apiFetch } from '@/lib/api';
import { PaymentModal, PendingStay } from '@/components/cash/payment-modal';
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

// =========================================================
// TARIFARIO OFICIAL JARARANKHU Y REGLAS DE TIEMPO
// =========================================================
export const FIXED_TIERS: Record<number, number> = {
  1: 6.0,
  2: 11.0,
  3: 15.0,
  4: 18.0,
  5: 21.0,
  6: 24.0,
  7: 26.0,
  8: 28.0,
  12: 30.0, // Todo el día
};

export const ALL_DAY_HOURS = 12;
export const ALL_DAY_RATE = 30.0;
export const TOLERANCE_MINUTES = 10;
export const EXTRA_RATE_PER_INTERVAL = 1.0; // 1 Bs por cliente por cada 10 min de exceso
export const EXTRA_INTERVAL_MINUTES = 10;

export interface ClientPricingBreakdown {
  elapsedMinutes: number;
  requestedHours: number;
  requestedMinutes: number;
  isAllDay: boolean;
  baseRatePerPerson: number;
  baseCost: number;
  extraMinutes: number;
  inTolerance: boolean;
  isExpired: boolean;
  extraIntervals: number;
  extraRatePerPerson: number;
  extraCost: number;
  costPerPerson: number;
  totalCost: number;
  remainingMinutes: number;
}

export function computeClientPricing(
  startTimeStr: string,
  peopleCount: number,
  requestedHours = 1,
  currentTimeMs: number,
): ClientPricingBreakdown {
  const start = new Date(startTimeStr).getTime();
  const elapsedMinutes = Math.max(0, Math.floor((currentTimeMs - start) / 60000));
  const count = Math.max(1, peopleCount);
  const isAllDay = requestedHours >= 12 || requestedHours >= 9;
  const requestedMinutes = isAllDay ? 720 : requestedHours * 60;

  let baseRatePerPerson = 6.0;
  if (isAllDay) {
    baseRatePerPerson = ALL_DAY_RATE;
  } else if (FIXED_TIERS[requestedHours]) {
    baseRatePerPerson = FIXED_TIERS[requestedHours];
  } else if (requestedHours >= 8) {
    baseRatePerPerson = 28.0;
  } else {
    baseRatePerPerson = 6.0 * requestedHours;
  }

  const baseCost = baseRatePerPerson * count;
  const remainingMinutes = requestedMinutes - elapsedMinutes;
  const extraMinutes = Math.max(0, elapsedMinutes - requestedMinutes);

  const inTolerance = extraMinutes > 0 && extraMinutes < TOLERANCE_MINUTES;
  const isExpired = extraMinutes >= TOLERANCE_MINUTES;

  let extraIntervals = 0;
  let extraRatePerPerson = 0;

  if (extraMinutes >= TOLERANCE_MINUTES) {
    extraIntervals = Math.floor(extraMinutes / EXTRA_INTERVAL_MINUTES);
    extraRatePerPerson = extraIntervals * EXTRA_RATE_PER_INTERVAL;
  }

  const extraCost = extraRatePerPerson * count;
  const costPerPerson = baseRatePerPerson + extraRatePerPerson;
  const totalCost = baseCost + extraCost;

  return {
    elapsedMinutes,
    requestedHours,
    requestedMinutes,
    isAllDay,
    baseRatePerPerson,
    baseCost,
    extraMinutes,
    inTolerance,
    isExpired,
    extraIntervals,
    extraRatePerPerson,
    extraCost,
    costPerPerson,
    totalCost,
    remainingMinutes,
  };
}

// =========================================================
// INTERFACES
// =========================================================
interface ActiveStayData {
  id: string;
  clientName: string;
  peopleCount: number;
  requestedHours: number;
  startTime: string;
  complimentaryDrinkClaimed: boolean;
  pricePerHour: number;
  notes?: string;
  tableId?: string | null;
  table?: {
    id: string;
    number: number;
    name: string;
    capacity: number;
  } | null;
  user: {
    id: string;
    username: string;
    email?: string;
  };
}

interface TableData {
  id: string;
  number: number;
  name: string;
  capacity: number;
  isAvailable: boolean;
}

interface StayHistoryItem {
  id: string;
  clientName: string;
  peopleCount: number;
  requestedHours: number;
  startTime: string;
  endTime?: string;
  status: string;
  complimentaryDrinkClaimed: boolean;
  totalMinutes?: number;
  pricePerHour: number;
  timeCost?: number;
  paidAmount?: number;
  notes?: string;
  table?: {
    number: number;
    name: string;
  } | null;
  user: {
    username: string;
    email?: string;
  };
  payments?: Array<{
    id: string;
    amount: number;
    method: string;
    status: string;
  }>;
}

export default function StaysPage() {
  const { user } = useAuth();

  // Estados principales de navegación
  const [activeTab, setActiveTab] = useState<'active' | 'history' | 'rates'>('active');
  const [activeStays, setActiveStays] = useState<ActiveStayData[]>([]);
  const [tables, setTables] = useState<TableData[]>([]);
  const [history, setHistory] = useState<StayHistoryItem[]>([]);
  const [historyTotal, setHistoryTotal] = useState<number>(0);
  const [isLoading, setIsLoading] = useState(true);
  const [currentTime, setCurrentTime] = useState<number>(Date.now());
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Alarma sonora
  const [soundEnabled, setSoundEnabled] = useState(true);
  const alertedStaysRef = useRef<Set<string>>(new Set());

  // Filtros de grupos activos
  const [groupSearch, setGroupSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState<'ALL' | 'NORMAL' | 'TOLERANCE' | 'EXPIRED'>('ALL');

  // Filtros de historial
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
    tableId: '',
    notes: '',
  });

  const [selectedStayForRelocate, setSelectedStayForRelocate] = useState<ActiveStayData | null>(null);
  const [targetTableId, setTargetTableId] = useState('');

  const [closingStay, setClosingStay] = useState<ActiveStayData | null>(null);
  const [paymentModalStay, setPaymentModalStay] = useState<PendingStay | null>(null);

  // Cronómetro local: actualiza currentTime cada 1 segundo
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Función de síntesis de sonido con Web Audio API
  const playChime = (type: 'tolerance' | 'expired') => {
    if (!soundEnabled) return;
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);

      if (type === 'tolerance') {
        // Melodía suave de 2 notas para tolerancia (D5 -> F#5)
        osc.type = 'sine';
        osc.frequency.setValueAtTime(587.33, ctx.currentTime);
        osc.frequency.setValueAtTime(739.99, ctx.currentTime + 0.15);
        gain.gain.setValueAtTime(0.25, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
        osc.start(ctx.currentTime);
        osc.stop(ctx.currentTime + 0.45);
      } else {
        // Alerta de 3 tonos para tiempo excedido (A5 -> D6 -> A5)
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(880, ctx.currentTime);
        osc.frequency.setValueAtTime(1174.66, ctx.currentTime + 0.12);
        osc.frequency.setValueAtTime(880, ctx.currentTime + 0.25);
        gain.gain.setValueAtTime(0.3, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.55);
        osc.start(ctx.currentTime);
        osc.stop(ctx.currentTime + 0.55);
      }
    } catch {
      // Audio bloqueado o no disponible
    }
  };

  // Carga de datos de estadías activas y mesas
  const loadActiveData = async () => {
    try {
      setIsLoading(true);
      const [activeData, tablesData] = await Promise.all([
        apiFetch<ActiveStayData[]>('/stays/active'),
        apiFetch<TableData[]>('/tables'),
      ]);
      setActiveStays(activeData);
      setTables(tablesData);
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Error al cargar estadías activas' });
    } finally {
      setIsLoading(false);
    }
  };

  // Carga de historial según filtro de fecha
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

  // Alarma automática en tiempo real cuando un grupo concluye su tiempo
  useEffect(() => {
    if (!soundEnabled || activeStays.length === 0) return;

    activeStays.forEach((stay) => {
      const pricing = computeClientPricing(stay.startTime, stay.peopleCount, stay.requestedHours, currentTime);
      const stayKeyTol = `${stay.id}-tolerance`;
      const stayKeyExp = `${stay.id}-expired`;

      if (pricing.inTolerance && !alertedStaysRef.current.has(stayKeyTol)) {
        alertedStaysRef.current.add(stayKeyTol);
        playChime('tolerance');
      } else if (pricing.isExpired && !alertedStaysRef.current.has(stayKeyExp)) {
        alertedStaysRef.current.add(stayKeyExp);
        playChime('expired');
      }
    });
  }, [currentTime, activeStays, soundEnabled]);

  // Formatters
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

  const formatDateOnly = (dateStr: string) => {
    try {
      return new Date(dateStr).toLocaleDateString([], { day: '2-digit', month: '2-digit', year: 'numeric' });
    } catch {
      return '--/--/----';
    }
  };

  // Grupos activos con filtros
  const activeStaysWithPricing = useMemo(() => {
    return activeStays.map((stay) => {
      const pricing = computeClientPricing(stay.startTime, stay.peopleCount, stay.requestedHours, currentTime);
      return {
        ...stay,
        pricing,
      };
    });
  }, [activeStays, currentTime]);

  const filteredActiveStays = useMemo(() => {
    return activeStaysWithPricing.filter((stay) => {
      // Búsqueda
      const matchesSearch =
        groupSearch.trim() === '' ||
        stay.clientName.toLowerCase().includes(groupSearch.toLowerCase()) ||
        stay.user.username.toLowerCase().includes(groupSearch.toLowerCase()) ||
        (stay.table && stay.table.name.toLowerCase().includes(groupSearch.toLowerCase()));

      if (!matchesSearch) return false;

      // Filtro de estado
      if (activeFilter === 'NORMAL') return !stay.pricing.inTolerance && !stay.pricing.isExpired;
      if (activeFilter === 'TOLERANCE') return stay.pricing.inTolerance;
      if (activeFilter === 'EXPIRED') return stay.pricing.isExpired;

      return true;
    });
  }, [activeStaysWithPricing, groupSearch, activeFilter]);

  // Métricas de grupos activos
  const activeMetrics = useMemo(() => {
    let totalPeople = 0;
    let inNormal = 0;
    let inTolerance = 0;
    let isExpired = 0;

    activeStaysWithPricing.forEach((s) => {
      totalPeople += s.peopleCount;
      if (s.pricing.isExpired) {
        isExpired++;
      } else if (s.pricing.inTolerance) {
        inTolerance++;
      } else {
        inNormal++;
      }
    });

    return {
      totalGroups: activeStaysWithPricing.length,
      totalPeople,
      inNormal,
      inTolerance,
      isExpired,
    };
  }, [activeStaysWithPricing]);

  // Historial filtrado
  const filteredHistory = useMemo(() => {
    return history.filter((item) => {
      const matchesSearch =
        historySearch.trim() === '' ||
        item.clientName.toLowerCase().includes(historySearch.toLowerCase()) ||
        item.user.username.toLowerCase().includes(historySearch.toLowerCase()) ||
        (item.table && item.table.name.toLowerCase().includes(historySearch.toLowerCase()));

      if (!matchesSearch) return false;

      if (historyStatusFilter !== 'ALL' && item.status !== historyStatusFilter) {
        return false;
      }

      return true;
    });
  }, [history, historySearch, historyStatusFilter]);

  // Resumen del día para el historial
  const historySummary = useMemo(() => {
    let totalRevenue = 0;
    let totalPeople = 0;
    let totalMinutes = 0;
    let completedCount = 0;

    filteredHistory.forEach((item) => {
      if (item.status === 'FINALIZADA') {
        totalRevenue += Number(item.timeCost || 0);
        totalPeople += item.peopleCount;
        totalMinutes += Number(item.totalMinutes || 0);
        completedCount++;
      }
    });

    const avgMinutes = completedCount > 0 ? Math.round(totalMinutes / completedCount) : 0;

    return {
      completedCount,
      totalRevenue,
      totalPeople,
      avgMinutes,
    };
  }, [filteredHistory]);

  // =========================================================
  // HANDLERS
  // =========================================================

  const handleOpenGroupStay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkInForm.clientName.trim()) {
      alert('Por favor indica el nombre o número del grupo');
      return;
    }

    try {
      setCheckInSubmitting(true);
      await apiFetch('/stays', {
        method: 'POST',
        body: JSON.stringify({
          clientName: checkInForm.clientName.trim(),
          peopleCount: Number(checkInForm.peopleCount),
          requestedHours: Number(checkInForm.requestedHours),
          tableId: checkInForm.tableId ? checkInForm.tableId : undefined,
          notes: checkInForm.notes.trim() || undefined,
        }),
      });

      setFeedback({ type: 'success', message: `¡Grupo "${checkInForm.clientName}" registrado exitosamente!` });
      setShowCheckInModal(false);
      setCheckInForm({
        clientName: '',
        peopleCount: 2,
        requestedHours: 1,
        tableId: '',
        notes: '',
      });
      loadActiveData();
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Error al registrar grupo' });
    } finally {
      setCheckInSubmitting(false);
    }
  };

  const handleToggleDrink = async (stayId: string) => {
    try {
      await apiFetch(`/stays/${stayId}/complimentary-drink`, { method: 'PATCH' });
      loadActiveData();
    } catch (err: any) {
      alert(err.message || 'Error al actualizar bebida de cortesía');
    }
  };

  const handleExtendTime = async (stayId: string, hoursToAdd = 1) => {
    try {
      await apiFetch(`/stays/${stayId}/extend-time`, {
        method: 'PATCH',
        body: JSON.stringify({ additionalHours: hoursToAdd }),
      });
      setFeedback({ type: 'success', message: `Tiempo extendido en +${hoursToAdd}h` });
      loadActiveData();
    } catch (err: any) {
      alert(err.message || 'Error al extender tiempo');
    }
  };

  const handleRelocateTable = async () => {
    if (!selectedStayForRelocate || !targetTableId) return;

    try {
      await apiFetch(`/stays/${selectedStayForRelocate.id}/table`, {
        method: 'PATCH',
        body: JSON.stringify({ newTableId: targetTableId }),
      });
      setFeedback({ type: 'success', message: 'Mesa asignada/cambiada correctamente' });
      setSelectedStayForRelocate(null);
      setTargetTableId('');
      loadActiveData();
    } catch (err: any) {
      alert(err.message || 'Error al cambiar mesa');
    }
  };

  const handleConfirmClose = async (stay: ActiveStayData) => {
    try {
      const closed = await apiFetch(`/stays/${stay.id}/close`, {
        method: 'POST',
      });

      // Abrir directamente el modal de cobro de caja con los datos finales calculados
      const pending: PendingStay = {
        id: closed.id,
        clientName: closed.clientName,
        peopleCount: closed.peopleCount,
        totalMinutes: closed.totalMinutes,
        pricePerHour: Number(closed.pricePerHour || 0),
        timeCost: Number(closed.timeCost || 0),
        paidAmount: Number(closed.paidAmount || 0),
        remainingBalance: Math.max(0, Number(closed.timeCost || 0) - Number(closed.paidAmount || 0)),
        table: closed.table,
      };

      setClosingStay(null);
      setPaymentModalStay(pending);
      loadActiveData();
    } catch (err: any) {
      alert(err.message || 'Error al finalizar estadía del grupo');
    }
  };

  const handleCancelStay = async (stayId: string, clientName: string) => {
    const reason = prompt(`¿Motivo de cancelación de la estadía del "${clientName}"?`);
    if (!reason) return;

    try {
      await apiFetch(`/stays/${stayId}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      });
      setFeedback({ type: 'success', message: 'Estadía cancelada correctamente' });
      loadActiveData();
    } catch (err: any) {
      alert(err.message || 'Error al cancelar estadía');
    }
  };

  return (
    <div className="relative space-y-6 overflow-hidden pb-10">
      <div className="pointer-events-none absolute -right-12 -top-10 h-40 w-40 rounded-full bg-[#7c5cff]/12 blur-3xl" />
      <div className="pointer-events-none absolute -left-16 top-1/3 h-36 w-36 rounded-full bg-[#0387C0]/10 blur-3xl" />

      {/* ========================================================= */}
      {/* ENCABEZADO PRINCIPAL DE LA VISTA */}
      {/* ========================================================= */}
      <div className="jar-enter relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#7c5cff] to-[#C659A2] shadow-[0_10px_24px_rgba(124,92,255,.35)]">
            <Timer className="h-6 w-6 text-white" />
          </span>
          <div>
            <h1 className="flex items-center gap-3 bg-gradient-to-r from-white to-[#d8b4fe] bg-clip-text text-3xl font-extrabold tracking-[-.04em] text-transparent">
              Estadías y Control de Tiempo
              <span className="h-2.5 w-2.5 rounded-full bg-[#34d399] shadow-[0_0_10px_#34d399]" />
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Gestión de permanencia por grupos, tarifario oficial por cliente y alertas de tiempo en vivo.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Toggle de Alarma Sonora */}
          <button
            type="button"
            onClick={() => {
              setSoundEnabled(!soundEnabled);
              if (!soundEnabled) {
                playChime('tolerance');
              }
            }}
            className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-bold transition ${
              soundEnabled
                ? 'border-[#fbbf24]/35 bg-[#fbbf24]/15 text-[#fcd34d] hover:bg-[#fbbf24]/25'
                : 'border-white/10 bg-[#0b1220] text-slate-400 hover:bg-white/5'
            }`}
            title="Activar o silenciar alarmas sonoras automáticas al concluir el tiempo"
          >
            {soundEnabled ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}
            Alarma Sonora: {soundEnabled ? 'ON' : 'OFF'}
          </button>

          {/* Botón Nuevo Grupo */}
          <button
            type="button"
            onClick={() => setShowCheckInModal(true)}
            className="jar-glow inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#C659A2] via-[#F86A7B] to-[#7c5cff] px-4 py-2.5 text-sm font-bold text-white transition hover:brightness-110"
          >
            <Plus className="h-4 w-4" />
            Registrar Nuevo Grupo
          </button>
        </div>
      </div>

      {/* FEEDBACK TOAST / BANNER */}
      {feedback && (
        <div
          className={`jar-fade-scale flex items-center justify-between gap-4 rounded-xl border p-4 text-sm font-semibold ${
            feedback.type === 'success'
              ? 'border-[#34d399]/25 bg-[#34d399]/10 text-[#6ee7b7]'
              : 'border-[#fb7185]/35 bg-[#F86A7B]/10 text-[#fda4af]'
          }`}
        >
          <span className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <Info className="h-4 w-4 shrink-0" />
            )}
            {feedback.message}
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="rounded-lg p-1 transition hover:bg-white/10"
            aria-label="Cerrar aviso"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* ========================================================= */}
      {/* PESTAÑAS PRINCIPALES */}
      {/* ========================================================= */}
      <div className="flex flex-wrap items-center gap-2 border-b border-white/8 pb-1">
        {([
          { key: 'active' as const, label: 'Grupos Activos', icon: Clock3 },
          { key: 'history' as const, label: 'Historial por Día', icon: CalendarDays },
          { key: 'rates' as const, label: 'Tarifario y Reglas', icon: Receipt },
        ]).map((tab) => {
          const TabIcon = tab.icon;
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition ${
                isActive
                  ? 'bg-gradient-to-r from-[#7c5cff] to-[#C659A2] text-white shadow-[0_8px_20px_rgba(124,92,255,.3)]'
                  : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'
              }`}
            >
              <TabIcon className="h-4 w-4" />
              {tab.label}
              {tab.key === 'active' && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
                    isActive ? 'bg-white/20 text-white' : 'bg-white/8 text-slate-300'
                  }`}
                >
                  {activeStays.length}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ========================================================= */}
      {/* CONTENIDO TAB 1: GRUPOS ACTIVOS Y TIEMPO */}
      {/* ========================================================= */}
      {activeTab === 'active' && (
        <div className="relative space-y-6">
          {/* Tarjetas de Métricas de Grupos Activos */}
          <div className="jar-enter-delay grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <div className="rounded-2xl border border-white/8 bg-[#111a2e]/90 p-4 shadow-[0_14px_34px_rgba(0,0,0,.28)]">
              <span className="text-[11px] font-bold text-slate-400">Grupos Activos</span>
              <div className="mt-2 flex items-baseline gap-1">
                <span className="text-2xl font-extrabold text-white">{activeMetrics.totalGroups}</span>
                <span className="text-[10px] text-slate-500">grupos</span>
              </div>
            </div>

            <div className="rounded-2xl border border-white/8 bg-[#111a2e]/90 p-4 shadow-[0_14px_34px_rgba(0,0,0,.28)]">
              <span className="text-[11px] font-bold text-slate-400">Personas en Local</span>
              <div className="mt-2 flex items-baseline gap-1">
                <span className="text-2xl font-extrabold text-[#7dd3fc]">{activeMetrics.totalPeople}</span>
                <span className="text-[10px] text-slate-500">clientes</span>
              </div>
            </div>

            <div className="rounded-2xl border border-[#34d399]/25 bg-[#34d399]/10 p-4 shadow-[0_14px_34px_rgba(0,0,0,.28)]">
              <span className="text-[11px] font-bold text-[#6ee7b7]">En Tiempo Normal</span>
              <div className="mt-2 flex items-baseline gap-1">
                <span className="text-2xl font-extrabold text-[#34d399]">{activeMetrics.inNormal}</span>
                <span className="text-[10px] text-[#6ee7b7]/70">a tiempo</span>
              </div>
            </div>

            <div className="rounded-2xl border border-[#fbbf24]/25 bg-[#fbbf24]/10 p-4 shadow-[0_14px_34px_rgba(0,0,0,.28)]">
              <span className="text-[11px] font-bold text-[#fcd34d]">En Tolerancia (&lt;10m)</span>
              <div className="mt-2 flex items-baseline gap-1">
                <span className="text-2xl font-extrabold text-[#fbbf24]">{activeMetrics.inTolerance}</span>
                <span className="text-[10px] text-[#fcd34d]/70">gratis</span>
              </div>
            </div>

            <div className="col-span-2 rounded-2xl border border-[#fb7185]/25 bg-[#fb7185]/10 p-4 shadow-[0_14px_34px_rgba(0,0,0,.28)] sm:col-span-1">
              <span className="text-[11px] font-bold text-[#fda4af]">Tiempo Excedido (&ge;10m)</span>
              <div className="mt-2 flex items-baseline gap-1">
                <span className="text-2xl font-extrabold text-[#fb7185]">{activeMetrics.isExpired}</span>
                <span className="text-[10px] text-[#fda4af]/70">con recargo</span>
              </div>
            </div>
          </div>

          {/* Barra de Filtros y Búsqueda de Grupos */}
          <section className="jar-enter-delay overflow-hidden rounded-[1.6rem] border border-white/8 bg-[#111a2e]/90 shadow-[0_20px_50px_rgba(0,0,0,.35)]">
            <div className="flex flex-col gap-3 border-b border-white/8 p-4 lg:flex-row lg:items-center">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  type="text"
                  value={groupSearch}
                  onChange={(e) => setGroupSearch(e.target.value)}
                  placeholder="Buscar por nombre de grupo, atendido por, o mesa..."
                  className="w-full rounded-xl border border-white/10 bg-[#0b1220] py-2.5 pl-10 pr-3 text-sm text-slate-100 outline-none placeholder:text-slate-500 focus:border-[#7c5cff] focus:ring-2 focus:ring-[#7c5cff]/25"
                />
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto">
                <span className="hidden items-center gap-1.5 pr-1 text-xs font-semibold text-slate-400 sm:flex">
                  <Filter className="h-3.5 w-3.5" />
                  Filtro
                </span>
                <button
                  type="button"
                  onClick={() => setActiveFilter('ALL')}
                  className={`shrink-0 rounded-lg px-3 py-2 text-xs font-bold transition ${
                    activeFilter === 'ALL'
                      ? 'bg-gradient-to-r from-[#7c5cff] to-[#C659A2] text-white'
                      : 'border border-white/8 bg-[#0b1220] text-slate-400 hover:bg-white/5 hover:text-slate-200'
                  }`}
                >
                  Todos ({activeStaysWithPricing.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveFilter('NORMAL')}
                  className={`shrink-0 rounded-lg px-3 py-2 text-xs font-bold transition ${
                    activeFilter === 'NORMAL'
                      ? 'bg-[#058148] text-white'
                      : 'border border-[#34d399]/25 bg-[#34d399]/10 text-[#6ee7b7] hover:bg-[#34d399]/20'
                  }`}
                >
                  En Tiempo ({activeMetrics.inNormal})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveFilter('TOLERANCE')}
                  className={`shrink-0 rounded-lg px-3 py-2 text-xs font-bold transition ${
                    activeFilter === 'TOLERANCE'
                      ? 'bg-[#b45309] text-white'
                      : 'border border-[#fbbf24]/25 bg-[#fbbf24]/10 text-[#fcd34d] hover:bg-[#fbbf24]/20'
                  }`}
                >
                  Tolerancia ({activeMetrics.inTolerance})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveFilter('EXPIRED')}
                  className={`shrink-0 rounded-lg px-3 py-2 text-xs font-bold transition ${
                    activeFilter === 'EXPIRED'
                      ? 'bg-[#be123c] text-white'
                      : 'border border-[#fb7185]/25 bg-[#fb7185]/10 text-[#fda4af] hover:bg-[#fb7185]/20'
                  }`}
                >
                  Excedidos ({activeMetrics.isExpired})
                </button>
              </div>
            </div>

            {/* Grid de Grupos Activos */}
            {isLoading ? (
              <div className="flex flex-col items-center gap-3 p-14">
                <span className="h-6 w-6 animate-spin rounded-full border-2 border-[#7c5cff] border-t-transparent" />
                <p className="text-sm font-semibold text-slate-400">Cargando grupos activos...</p>
              </div>
            ) : filteredActiveStays.length === 0 ? (
              <div className="flex flex-col items-center gap-4 p-14 text-center">
                <span className="flex h-16 w-16 items-center justify-center rounded-2xl border border-white/8 bg-[#0b1220]">
                  <Users className="h-7 w-7 text-slate-500" />
                </span>
                <div>
                  <h3 className="text-sm font-extrabold text-white">No hay grupos activos en este momento</h3>
                  <p className="mt-1 text-xs text-slate-400">
                    Registra un nuevo grupo para comenzar a contabilizar el tiempo y aplicar el tarifario.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCheckInModal(true)}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#7c5cff] to-[#C659A2] px-4 py-2.5 text-sm font-bold text-white transition hover:brightness-110"
                >
                  <Plus className="h-4 w-4" />
                  Registrar Grupo Ahora
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5 p-4 md:grid-cols-2 xl:grid-cols-3">
                {filteredActiveStays.map((stay) => {
                  const { pricing } = stay;

                  // Estilos de tarjeta según estado de tiempo
                  let cardBorderClass =
                    'border-white/8 hover:border-[#7c5cff]/40 hover:shadow-[0_18px_44px_rgba(124,92,255,.14)]';
                  let headerBadgeClass =
                    'border-[#34d399]/30 bg-[#34d399]/10 text-[#6ee7b7]';
                  let headerBadgeText = 'En Tiempo';

                  if (pricing.isExpired) {
                    cardBorderClass =
                      'border-[#fb7185]/50 bg-[#fb7185]/5 shadow-[0_18px_44px_rgba(251,113,133,.18)]';
                    headerBadgeClass = 'animate-pulse border-transparent bg-[#be123c] text-white';
                    headerBadgeText = `¡Excedido +${pricing.extraMinutes}m!`;
                  } else if (pricing.inTolerance) {
                    cardBorderClass =
                      'border-[#fbbf24]/45 bg-[#fbbf24]/5 shadow-[0_18px_44px_rgba(251,191,36,.15)]';
                    headerBadgeClass = 'border-transparent bg-[#b45309] text-white';
                    headerBadgeText = 'Tolerancia (<10m)';
                  }

                  // Porcentaje de progreso de tiempo solicitado
                  const progressPercent = Math.min(
                    100,
                    Math.round((pricing.elapsedMinutes / pricing.requestedMinutes) * 100),
                  );

                  return (
                    <div
                      key={stay.id}
                      className={`flex flex-col justify-between space-y-4 rounded-[1.6rem] border bg-[#111a2e]/90 p-5 transition duration-200 ${cardBorderClass}`}
                    >
                      {/* Encabezado del Grupo */}
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="flex items-center gap-2 text-base font-extrabold tracking-tight text-white">
                              <span className="truncate">{stay.clientName}</span>
                            </h3>
                            <div className="mt-2 flex flex-wrap items-center gap-2">
                              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/8 bg-[#0b1220] px-2.5 py-1 text-[11px] font-bold text-slate-300">
                                <Users className="h-3 w-3 text-slate-500" />
                                {stay.peopleCount} {stay.peopleCount === 1 ? 'persona' : 'personas'}
                              </span>
                              {stay.table ? (
                                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#0387C0]/35 bg-[#0387C0]/20 px-2.5 py-1 text-[11px] font-bold text-[#7dd3fc]">
                                  <Table2 className="h-3 w-3" />
                                  {stay.table.name}
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/8 bg-[#0b1220] px-2.5 py-1 text-[11px] font-bold text-slate-500">
                                  Sin mesa asignada
                                </span>
                              )}
                            </div>
                          </div>

                          <span
                            className={`shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-black uppercase tracking-wide ${headerBadgeClass}`}
                          >
                            {headerBadgeText}
                          </span>
                        </div>

                        {/* Información de Atención y Entrada */}
                        <div className="mt-3 flex items-center justify-between gap-3 border-t border-white/6 pt-3 text-[11px] text-slate-500">
                          <span>
                            Entrada: <strong className="text-slate-200">{formatTimeOnly(stay.startTime)}</strong>
                          </span>
                          <span className="truncate">
                            Atendido por: <strong className="text-slate-200">@{stay.user.username}</strong>
                          </span>
                        </div>
                      </div>

                      {/* Cronómetro y Control de Tiempo */}
                      <div className="space-y-3 rounded-2xl border border-white/8 bg-[#0b1220] p-4">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-slate-400">Tiempo Transcurrido</span>
                          <span className="text-[11px] font-bold text-[#c4b5fd]">
                            Paquete: {pricing.isAllDay ? 'Todo el día (12h)' : `${stay.requestedHours}h`}
                          </span>
                        </div>

                        <div className="flex items-baseline justify-between gap-3">
                          <div className="font-mono text-3xl font-black tracking-tight text-white">
                            {formatStopwatch(stay.startTime)}
                          </div>
                          <div className="text-right">
                            <span className="block text-[10px] font-bold uppercase text-slate-500">
                              Total en Minutos
                            </span>
                            <span className="text-xs font-extrabold text-slate-200">{pricing.elapsedMinutes} min</span>
                          </div>
                        </div>

                        {/* Barra de Progreso Visual */}
                        <div className="space-y-1.5">
                          <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                            <div
                              className={`h-full transition-all duration-500 ${
                                pricing.isExpired
                                  ? 'bg-gradient-to-r from-[#fb7185] to-[#e11d48]'
                                  : pricing.inTolerance
                                  ? 'bg-gradient-to-r from-[#fbbf24] to-[#b45309]'
                                  : 'bg-gradient-to-r from-[#7c5cff] to-[#0387C0]'
                              }`}
                              style={{ width: `${progressPercent}%` }}
                            />
                          </div>
                          <div className="flex items-center justify-between text-[10px] text-slate-500">
                            <span>0h</span>
                            <span>
                              {pricing.remainingMinutes > 0
                                ? `Faltan ${pricing.remainingMinutes}m`
                                : `Completado (${pricing.requestedMinutes}m)`}
                            </span>
                          </div>
                        </div>

                        {/* Alerta de Tolerancia / Exceso */}
                        {pricing.inTolerance && (
                          <div className="flex items-center gap-2 rounded-xl border border-[#fbbf24]/30 bg-[#fbbf24]/10 p-2.5 text-[11px] font-semibold text-[#fcd34d]">
                            <Clock3 className="h-4 w-4 shrink-0" />
                            <span>
                              ¡Tiempo concluido! En tolerancia gratuita ({pricing.extraMinutes} min). Sin recargo aún
                              (&lt;10m).
                            </span>
                          </div>
                        )}

                        {pricing.isExpired && (
                          <div className="flex items-center justify-between gap-2 rounded-xl border border-[#fb7185]/30 bg-[#fb7185]/10 p-2.5 text-[11px] font-semibold text-[#fda4af]">
                            <div className="flex items-center gap-1.5">
                              <Gauge className="h-4 w-4 shrink-0" />
                              <span>
                                Exceso: +{pricing.extraMinutes}m (+{pricing.extraIntervals}x 10m)
                              </span>
                            </div>
                            <span className="shrink-0 rounded-md bg-[#be123c] px-2 py-0.5 text-[10px] font-black text-white">
                              +{pricing.extraRatePerPerson.toFixed(2)} Bs / pers
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Liquidación Económica en Vivo */}
                      <div className="space-y-2 rounded-2xl border border-white/8 bg-gradient-to-r from-[#0b1220] to-[#16203a] p-3.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-slate-400">Tarifa Base por Persona:</span>
                          <span className="font-extrabold text-white">Bs {pricing.baseRatePerPerson.toFixed(2)}</span>
                        </div>

                        {pricing.extraRatePerPerson > 0 && (
                          <div className="flex items-center justify-between text-xs font-bold text-[#fda4af]">
                            <span>Recargo por Tiempo Excedido:</span>
                            <span>
                              +Bs {pricing.extraCost.toFixed(2)} ({stay.peopleCount} x {pricing.extraRatePerPerson} Bs)
                            </span>
                          </div>
                        )}

                        <div className="flex items-baseline justify-between gap-3 border-t border-white/8 pt-2">
                          <div>
                            <span className="block text-[10px] font-bold uppercase text-slate-500">
                              Total Cuenta Actual
                            </span>
                            <span className="text-xs font-semibold text-slate-400">
                              (Bs {pricing.costPerPerson.toFixed(2)} c/u)
                            </span>
                          </div>
                          <span className="text-2xl font-black text-[#6ee7b7]">
                            Bs {pricing.totalCost.toFixed(2)}
                          </span>
                        </div>
                      </div>

                      {/* Bebida de Cortesía */}
                      <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#fbbf24]/25 bg-[#fbbf24]/10 p-3 text-xs">
                        <div className="flex items-center gap-2">
                          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#fbbf24]/15">
                            <Coffee className="h-4 w-4 text-[#fcd34d]" />
                          </span>
                          <div>
                            <span className="block font-bold text-[#fcd34d]">Bebida de Cortesía</span>
                            <span className="text-[10px] text-[#fcd34d]/70">
                              {stay.complimentaryDrinkClaimed ? 'Entregada al grupo' : 'Pendiente de entrega'}
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleToggleDrink(stay.id)}
                          className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[11px] font-bold transition ${
                            stay.complimentaryDrinkClaimed
                              ? 'bg-[#058148] text-white hover:bg-[#34d399]/90'
                              : 'border border-[#fbbf24]/40 bg-transparent text-[#fcd34d] hover:bg-[#fbbf24]/20'
                          }`}
                        >
                          {stay.complimentaryDrinkClaimed && <Check className="h-3.5 w-3.5" />}
                          {stay.complimentaryDrinkClaimed ? 'Entregada' : 'Entregar'}
                        </button>
                      </div>

                      {/* Notas si existen */}
                      {stay.notes && (
                        <p className="flex items-start gap-2 rounded-xl bg-[#0b1220] p-2.5 text-[11px] italic text-slate-400">
                          <FileText className="mt-0.5 h-3 w-3 shrink-0 text-slate-500" />
                          {stay.notes}
                        </p>
                      )}

                      {/* Acciones de la Tarjeta */}
                      <div className="space-y-2 border-t border-white/6 pt-3">
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => handleExtendTime(stay.id, 1)}
                            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/8 bg-[#0b1220] px-3 py-2 text-xs font-bold text-slate-200 transition hover:bg-white/5"
                            title="Añadir 1 hora más al tiempo contratado por el grupo"
                          >
                            <Timer className="h-3.5 w-3.5 text-[#c4b5fd]" />
                            +1 Hora
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setSelectedStayForRelocate(stay);
                              setTargetTableId(stay.tableId || '');
                            }}
                            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/8 bg-[#0b1220] px-3 py-2 text-xs font-bold text-slate-200 transition hover:bg-white/5"
                            title="Asignar o cambiar de mesa física"
                          >
                            <Table2 className="h-3.5 w-3.5 text-[#7dd3fc]" />
                            {stay.table ? 'Cambiar Mesa' : 'Asignar Mesa'}
                          </button>
                        </div>

                        {/* Botón Principal: Finalizar y Cobrar */}
                        <button
                          type="button"
                          onClick={() => setClosingStay(stay)}
                          className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#34d399] to-[#058148] py-3 text-xs font-extrabold text-white shadow-[0_12px_28px_rgba(52,211,153,.22)] transition hover:brightness-110 active:scale-[.98]"
                        >
                          <CreditCard className="h-4 w-4" />
                          Finalizar y Cobrar (Bs {pricing.totalCost.toFixed(2)})
                        </button>

                        <div className="text-right">
                          <button
                            type="button"
                            onClick={() => handleCancelStay(stay.id, stay.clientName)}
                            className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#fb7185] transition hover:text-[#fda4af]"
                          >
                            <Ban className="h-3.5 w-3.5" />
                            Cancelar estadía
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ========================================================= */}
      {/* CONTENIDO TAB 2: HISTORIAL POR DÍA */}
      {/* ========================================================= */}
      {activeTab === 'history' && (
        <div className="relative space-y-6">
          {/* Barra de Filtros del Historial */}
          <section className="jar-enter overflow-hidden rounded-[1.6rem] border border-white/8 bg-[#111a2e]/90 shadow-[0_20px_50px_rgba(0,0,0,.35)]">
            <div className="flex flex-col gap-4 border-b border-white/8 p-5 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <h3 className="text-sm font-extrabold text-white">Filtrar Historial de Estadías</h3>
                <p className="mt-0.5 text-xs text-slate-400">
                  Consulta los grupos atendidos por fecha, duración y recaudación total.
                </p>
              </div>

              {/* Botones de Fecha Rápida */}
              <div className="flex flex-wrap items-center gap-1.5">
                {([
                  { key: 'today' as const, label: 'Hoy', icon: CalendarDays },
                  { key: 'yesterday' as const, label: 'Ayer', icon: ChevronLeft },
                  { key: 'all' as const, label: 'Todo el Historial', icon: History },
                ]).map((f) => {
                  const FilterIcon = f.icon;
                  const isActive = historyDateFilter === f.key;
                  return (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() => setHistoryDateFilter(f.key)}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                        isActive
                          ? 'bg-gradient-to-r from-[#7c5cff] to-[#C659A2] text-white shadow-[0_8px_20px_rgba(124,92,255,.28)]'
                          : 'border border-white/8 bg-[#0b1220] text-slate-400 hover:bg-white/5 hover:text-slate-200'
                      }`}
                    >
                      <FilterIcon className="h-3.5 w-3.5" />
                      {f.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Selector de Fecha Personalizada y Búsqueda */}
            <div className="grid grid-cols-1 gap-3 p-5 sm:grid-cols-3">
              <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#0b1220] px-3 py-2.5">
                <CalendarDays className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                <input
                  type="date"
                  value={customDate}
                  onChange={(e) => {
                    setCustomDate(e.target.value);
                    setHistoryDateFilter('custom');
                  }}
                  className="w-full bg-transparent text-xs font-bold text-slate-100 outline-none [color-scheme:dark]"
                />
              </div>

              <div className="relative flex items-center">
                <Search className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-slate-500" />
                <input
                  type="text"
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  placeholder="Buscar por grupo o cajero..."
                  className="w-full rounded-xl border border-white/10 bg-[#0b1220] py-2.5 pl-9 pr-3 text-sm text-slate-100 outline-none placeholder:text-slate-500 focus:border-[#7c5cff] focus:ring-2 focus:ring-[#7c5cff]/25"
                />
              </div>

              <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#0b1220] px-3 py-2.5">
                <Filter className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                <select
                  value={historyStatusFilter}
                  onChange={(e) => setHistoryStatusFilter(e.target.value as any)}
                  className="w-full bg-transparent text-xs font-bold text-slate-100 outline-none [color-scheme:dark]"
                >
                  <option value="ALL">Todas las estadías</option>
                  <option value="FINALIZADA">Solo Finalizadas</option>
                  <option value="CANCELADA">Solo Canceladas</option>
                </select>
              </div>
            </div>
          </section>

          {/* Resumen del Día Seleccionado */}
          <div className="jar-enter-delay grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border border-white/8 bg-[#111a2e]/90 p-4">
              <span className="text-[11px] font-bold text-slate-400">Grupos Finalizados</span>
              <div className="mt-1.5 flex items-baseline gap-1">
                <span className="text-2xl font-extrabold text-white">{historySummary.completedCount}</span>
                <span className="text-[10px] text-slate-500">grupos</span>
              </div>
            </div>

            <div className="rounded-2xl border border-white/8 bg-[#111a2e]/90 p-4">
              <span className="text-[11px] font-bold text-slate-400">Clientes Atendidos</span>
              <div className="mt-1.5 flex items-baseline gap-1">
                <span className="text-2xl font-extrabold text-[#7dd3fc]">{historySummary.totalPeople}</span>
                <span className="text-[10px] text-slate-500">personas</span>
              </div>
            </div>

            <div className="rounded-2xl border border-[#34d399]/25 bg-[#34d399]/10 p-4">
              <span className="text-[11px] font-bold text-[#6ee7b7]">Recaudación en Tiempo</span>
              <div className="mt-1.5 flex items-baseline gap-1">
                <span className="text-2xl font-extrabold text-[#34d399]">Bs {historySummary.totalRevenue.toFixed(2)}</span>
              </div>
            </div>

            <div className="rounded-2xl border border-white/8 bg-[#111a2e]/90 p-4">
              <span className="text-[11px] font-bold text-slate-400">Tiempo Promedio</span>
              <div className="mt-1.5 flex items-baseline gap-1">
                <span className="text-2xl font-extrabold text-white">
                  {formatMinutesReadable(historySummary.avgMinutes)}
                </span>
              </div>
            </div>
          </div>

          {/* Tabla de Historial Detallado */}
          <section className="jar-enter-delay overflow-hidden rounded-[1.6rem] border border-white/8 bg-[#111a2e]/90 shadow-[0_20px_50px_rgba(0,0,0,.35)]">
            {isLoading ? (
              <div className="flex flex-col items-center gap-3 p-14">
                <span className="h-6 w-6 animate-spin rounded-full border-2 border-[#7c5cff] border-t-transparent" />
                <p className="text-sm font-semibold text-slate-400">Cargando historial...</p>
              </div>
            ) : filteredHistory.length === 0 ? (
              <div className="flex flex-col items-center gap-3 p-14 text-center">
                <span className="flex h-16 w-16 items-center justify-center rounded-2xl border border-white/8 bg-[#0b1220]">
                  <History className="h-7 w-7 text-slate-500" />
                </span>
                <p className="text-sm font-semibold text-slate-400">
                  No se encontraron registros para la fecha o filtros seleccionados.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-white/8 bg-white/3 text-xs font-semibold uppercase tracking-wider text-slate-400">
                    <tr>
                      <th className="px-5 py-4">Grupo / Cliente</th>
                      <th className="px-3 py-4">Personas</th>
                      <th className="px-3 py-4">Fecha y Horario</th>
                      <th className="px-3 py-4">Duración Total</th>
                      <th className="px-3 py-4">Paquete</th>
                      <th className="px-3 py-4">Cortesía</th>
                      <th className="px-3 py-4">Mesa</th>
                      <th className="px-3 py-4">Atendido Por</th>
                      <th className="px-3 py-4">Importe</th>
                      <th className="px-3 py-4">Estado</th>
                      <th className="px-5 py-4 text-right">Acción</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredHistory.map((item, rowIndex) => {
                      const isCancelled = item.status === 'CANCELADA';
                      const cost = Number(item.timeCost || 0);
                      const paid = Number(item.paidAmount || 0);
                      const pendingBalance = Math.max(0, cost - paid);

                      return (
                        <tr
                          key={item.id}
                          className="jar-row-in border-b border-white/6 transition-colors duration-200 hover:bg-white/4"
                          style={{ animationDelay: `${rowIndex * 40}ms` }}
                        >
                          <td className="px-5 py-4 font-extrabold text-white">
                            {item.clientName}
                            {item.notes && (
                              <span className="mt-0.5 block text-[11px] font-normal italic text-slate-500">
                                {item.notes}
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-4">
                            <span className="inline-flex items-center gap-1.5 font-bold text-slate-200">
                              <Users className="h-3.5 w-3.5 text-slate-500" />
                              {item.peopleCount}
                            </span>
                          </td>
                          <td className="px-3 py-4 text-slate-300">
                            <span className="block font-semibold">{formatDateOnly(item.startTime)}</span>
                            <span className="text-[11px] text-slate-500">
                              {formatTimeOnly(item.startTime)} - {item.endTime ? formatTimeOnly(item.endTime) : '--:--'}
                            </span>
                          </td>
                          <td className="px-3 py-4 font-extrabold text-white">
                            {item.totalMinutes ? formatMinutesReadable(item.totalMinutes) : '--'}
                            {item.totalMinutes && (
                              <span className="block text-[11px] font-normal text-slate-500">
                                ({item.totalMinutes} min)
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-4 font-bold text-slate-200">
                            {item.requestedHours >= 12 ? 'Todo el día' : `${item.requestedHours}h`}
                          </td>
                          <td className="px-3 py-4">
                            {item.complimentaryDrinkClaimed ? (
                              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#34d399]/30 bg-[#34d399]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#6ee7b7]">
                                <Check className="h-3 w-3" />
                                Entregada
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/8 bg-[#0b1220] px-2.5 py-0.5 text-[11px] font-semibold text-slate-400">
                                No reclamada
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-4 font-medium text-slate-300">
                            {item.table ? (
                              <span className="inline-flex items-center gap-1.5">
                                <Table2 className="h-3.5 w-3.5 text-slate-500" />
                                {item.table.name}
                              </span>
                            ) : (
                              <span className="italic text-slate-500">Sin mesa</span>
                            )}
                          </td>
                          <td className="px-3 py-4 font-semibold text-slate-200">@{item.user.username}</td>
                          <td className="px-3 py-4">
                            <span className="block font-extrabold text-white">Bs {cost.toFixed(2)}</span>
                            {cost > 0 && (
                              <span
                                className={`inline-flex items-center gap-1 text-[11px] font-bold ${
                                  pendingBalance <= 0 ? 'text-[#6ee7b7]' : 'text-[#fcd34d]'
                                }`}
                              >
                                {pendingBalance <= 0 ? (
                                  <>
                                    <CheckCircle2 className="h-3 w-3" />
                                    Pagado
                                  </>
                                ) : (
                                  `Saldo: Bs ${pendingBalance.toFixed(2)}`
                                )}
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-4">
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                                isCancelled
                                  ? 'border-[#fb7185]/30 bg-[#fb7185]/10 text-[#fda4af]'
                                  : 'border-[#34d399]/30 bg-[#34d399]/10 text-[#6ee7b7]'
                              }`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  isCancelled ? 'bg-[#fb7185]' : 'bg-[#34d399]'
                                }`}
                              />
                              {item.status}
                            </span>
                          </td>
                          <td className="px-5 py-4 text-right">
                            {item.status === 'FINALIZADA' && pendingBalance > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  const pending: PendingStay = {
                                    id: item.id,
                                    clientName: item.clientName,
                                    peopleCount: item.peopleCount,
                                    totalMinutes: item.totalMinutes,
                                    pricePerHour: Number(item.pricePerHour || 0),
                                    timeCost: cost,
                                    paidAmount: paid,
                                    remainingBalance: pendingBalance,
                                    table: item.table ? { id: '', number: item.table.number, name: item.table.name } : null,
                                  };
                                  setPaymentModalStay(pending);
                                }}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#34d399] to-[#058148] px-3 py-2 text-xs font-bold text-white transition hover:brightness-110"
                              >
                                <Wallet className="h-3.5 w-3.5" />
                                Cobrar Saldo
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* ========================================================= */}
      {/* CONTENIDO TAB 3: TARIFARIO Y REGLAS DE NEGOCIO */}
      {/* ========================================================= */}
      {activeTab === 'rates' && (
        <div className="relative space-y-6">
          <section className="jar-enter rounded-[1.6rem] border border-white/8 bg-[#111a2e]/90 p-6 shadow-[0_20px_50px_rgba(0,0,0,.35)]">
            <h3 className="flex items-center gap-2.5 text-base font-extrabold text-white">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#7c5cff] to-[#C659A2]">
                <Receipt className="h-4 w-4 text-white" />
              </span>
              Tarifario Fijo Oficial por Cliente
            </h3>
            <p className="mt-2 text-sm text-slate-400">
              Tarifas escalonadas definidas por Jararankhu Anticafé. Cada cliente paga según el paquete de horas
              solicitado.
            </p>
          </section>

          {/* Grid de Horas y Precios */}
          <div className="jar-enter-delay grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {[
              { hours: 1, rate: 6, label: '1 Hora' },
              { hours: 2, rate: 11, label: '2 Horas' },
              { hours: 3, rate: 15, label: '3 Horas' },
              { hours: 4, rate: 18, label: '4 Horas' },
              { hours: 5, rate: 21, label: '5 Horas' },
              { hours: 6, rate: 24, label: '6 Horas' },
              { hours: 7, rate: 26, label: '7 Horas' },
              { hours: 8, rate: 28, label: '8 Horas' },
              { hours: 12, rate: 30, label: 'Todo el Día' },
            ].map((tier) => (
              <div
                key={tier.hours}
                className="flex flex-col justify-between space-y-2 rounded-2xl border border-white/8 bg-[#111a2e]/90 p-4 transition duration-200 hover:border-[#7c5cff]/45 hover:bg-white/5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-white">{tier.label}</span>
                  <span className="text-[10px] font-bold text-slate-500">por cliente</span>
                </div>
                <div className="text-2xl font-extrabold text-[#6ee7b7]">Bs {tier.rate.toFixed(2)}</div>
                <div className="flex items-center justify-between gap-2 border-t border-white/8 pt-2 text-[10px] text-slate-400">
                  <span className="inline-flex items-center gap-1">
                    <Coffee className="h-3 w-3 text-[#fbbf24]" />
                    Incluye cortesía
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Shield className="h-3 w-3 text-[#7dd3fc]" />
                    +10m gracia
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* Reglas de Tiempo, Tolerancia y Recargos Explicadas */}
          <div className="jar-enter-delay grid grid-cols-1 gap-5 md:grid-cols-2">
            <section className="space-y-3 rounded-[1.6rem] border border-[#34d399]/25 bg-[#34d399]/8 p-6">
              <div className="flex items-center gap-2.5">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#34d399]/15">
                  <Clock3 className="h-5 w-5 text-[#6ee7b7]" />
                </span>
                <h4 className="text-sm font-extrabold text-white">Regla de Tolerancia de 10 Minutos</h4>
              </div>
              <p className="text-sm leading-relaxed text-slate-300">
                Cada grupo cuenta con una{' '}
                <strong className="text-[#6ee7b7]">tolerancia de cortesía de menos de 10 minutos</strong> al concluir
                el tiempo contratado.
              </p>
              <div className="space-y-2 rounded-2xl border border-[#34d399]/25 bg-[#0b1220] p-4 text-sm text-slate-300">
                <p className="flex items-start gap-2">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#6ee7b7]" />
                  <span>
                    Si el grupo sale con menos de 10 minutos de exceso: <strong>0 Bs de recargo adicional</strong>.
                  </span>
                </p>
                <p className="flex items-start gap-2">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#6ee7b7]" />
                  <span>El sistema muestra una alerta ámbar indicando que el tiempo solicitado finalizó.</span>
                </p>
              </div>
            </section>

            <section className="space-y-3 rounded-[1.6rem] border border-[#fb7185]/25 bg-[#fb7185]/8 p-6">
              <div className="flex items-center gap-2.5">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#fb7185]/15">
                  <Coins className="h-5 w-5 text-[#fda4af]" />
                </span>
                <h4 className="text-sm font-extrabold text-white">Recargos por Tiempo Excedido</h4>
              </div>
              <p className="text-sm leading-relaxed text-slate-300">
                Al cumplirse <strong className="text-[#fda4af]">10 minutos de exceso</strong>, se activa el cobro
                adicional por cliente:
              </p>
              <div className="space-y-2 rounded-2xl border border-[#fb7185]/25 bg-[#0b1220] p-4 text-sm text-slate-300">
                <p className="flex items-start gap-2">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#fda4af]" />
                  <span>
                    <strong>+1 Bs por cada cliente</strong> por cada intervalo de 10 minutos transcurridos.
                  </span>
                </p>
                <p className="flex items-start gap-2">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#fda4af]" />
                  <span>
                    <strong>Ejemplo práctico:</strong> Un grupo de 4 personas pide 1 hora (4 × 6 Bs = 24 Bs). Si salen
                    10 minutos tarde, se suma 1 Bs por persona (+4 Bs), totalizando 28 Bs.
                  </span>
                </p>
              </div>
            </section>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL: REGISTRAR NUEVO GRUPO */}
      {/* ========================================================= */}
      <ModalPortal>
        <RegisterGroupModal
          open={showCheckInModal}
          form={checkInForm}
          tables={tables}
          username={user?.username}
          submitting={checkInSubmitting}
          onChange={setCheckInForm}
          onClose={() => setShowCheckInModal(false)}
          onSubmit={handleOpenGroupStay}
        />
      </ModalPortal>

      {/* ========================================================= */}
      {/* MODAL: CAMBIAR O ASIGNAR MESA */}
      {/* ========================================================= */}
      {selectedStayForRelocate && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-[#0b1220]/70 p-5 backdrop-blur-sm sm:p-8"
            role="dialog"
            aria-modal="true"
            aria-labelledby="relocate-table-title"
          >
            <div className="jar-fade-scale w-full max-w-sm space-y-5 rounded-3xl border border-white/10 bg-[#121a2e] p-7 text-slate-100 shadow-2xl sm:p-8">
              <div className="flex items-start gap-3">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0387C0] to-[#7c5cff] shadow-[0_10px_24px_rgba(3,135,192,.35)]">
                  <Table2 className="h-5 w-5 text-white" />
                </span>
                <div>
                  <h3 id="relocate-table-title" className="text-lg font-extrabold text-white">
                    Asignar o Cambiar Mesa
                  </h3>
                  <p className="mt-0.5 text-sm text-slate-400">{selectedStayForRelocate.clientName}</p>
                </div>
              </div>

              <div className="space-y-2 rounded-2xl border border-white/10 bg-[#0b1220] p-4">
                <div className="flex items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-400">
                    <Table2 className="h-3.5 w-3.5" />
                    Mesa actual
                  </span>
                  <strong className="text-sm font-extrabold text-white">
                    {selectedStayForRelocate.table ? selectedStayForRelocate.table.name : 'Sin mesa'}
                  </strong>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-400">
                    <Users className="h-3.5 w-3.5" />
                    Personas
                  </span>
                  <strong className="text-sm font-extrabold text-white">{selectedStayForRelocate.peopleCount}</strong>
                </div>
              </div>

              <div>
                <label className="mb-2 flex items-center gap-2 text-xs font-bold text-slate-300">
                  <Table2 className="h-3.5 w-3.5 text-slate-400" />
                  Mesa destino
                </label>
                <select
                  value={targetTableId}
                  onChange={(e) => setTargetTableId(e.target.value)}
                  className="w-full appearance-none rounded-2xl border border-white/10 bg-[#0b1220] px-4 py-3 text-sm font-semibold text-slate-200 outline-none focus:border-[#7c5cff] focus:ring-2 focus:ring-[#7c5cff]/25"
                >
                  <option value="">Selecciona una mesa disponible</option>
                  {tables
                    .filter((t) => t.isAvailable || t.id === selectedStayForRelocate.tableId)
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} (Capacidad: {t.capacity})
                      </option>
                    ))}
                </select>
              </div>

              <div className="flex items-center gap-2 border-t border-white/10 pt-4">
                <button
                  type="button"
                  onClick={() => setSelectedStayForRelocate(null)}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl border border-white/10 bg-transparent px-4 py-2.5 text-sm font-bold text-slate-300 transition hover:bg-white/5"
                >
                  <X className="h-4 w-4" />
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleRelocateTable}
                  disabled={!targetTableId}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#C659A2] to-[#7c5cff] px-4 py-2.5 text-sm font-extrabold text-white transition hover:brightness-110 disabled:opacity-50"
                >
                  <Check className="h-4 w-4" />
                  Confirmar Mesa
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ========================================================= */}
      {/* MODAL: CONFIRMAR FINALIZACIÓN DE ESTADÍA */}
      {/* ========================================================= */}
      {closingStay && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-[#0b1220]/70 p-5 backdrop-blur-sm sm:p-8"
            role="dialog"
            aria-modal="true"
            aria-labelledby="close-stay-title"
          >
            <div className="jar-fade-scale w-full max-w-md space-y-5 rounded-3xl border border-white/10 bg-[#121a2e] p-7 text-slate-100 shadow-2xl sm:p-8">
              <div className="flex items-start gap-3">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#34d399] to-[#058148] shadow-[0_10px_24px_rgba(52,211,153,.3)]">
                  <CreditCard className="h-5 w-5 text-white" />
                </span>
                <div>
                  <h3 id="close-stay-title" className="text-lg font-extrabold text-white">
                    Finalizar Estadía y Pasar a Cobro
                  </h3>
                  <p className="mt-0.5 text-sm text-slate-400">Revisa el liquidación antes de confirmar</p>
                </div>
              </div>

              {(() => {
                const pricing = computeClientPricing(
                  closingStay.startTime,
                  closingStay.peopleCount,
                  closingStay.requestedHours,
                  currentTime,
                );

                return (
                  <>
                    <div className="space-y-2.5 rounded-2xl border border-white/10 bg-[#0b1220] p-4 text-sm">
                      <div className="flex items-center justify-between gap-3">
                        <span className="font-semibold text-slate-400">Grupo</span>
                        <span className="font-extrabold text-white">{closingStay.clientName}</span>
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <span className="font-semibold text-slate-400">Personas</span>
                        <span className="font-extrabold text-white">{closingStay.peopleCount}</span>
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <span className="font-semibold text-slate-400">Tiempo Transcurrido</span>
                        <span className="font-extrabold text-white">
                          {pricing.elapsedMinutes} min ({formatMinutesReadable(pricing.elapsedMinutes)})
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <span className="font-semibold text-slate-400">Tarifa Base</span>
                        <span className="font-extrabold text-white">
                          Bs {pricing.baseCost.toFixed(2)} ({closingStay.peopleCount} × {pricing.baseRatePerPerson} Bs)
                        </span>
                      </div>

                      {pricing.extraCost > 0 && (
                        <div className="flex items-center justify-between gap-3 font-bold text-[#fda4af]">
                          <span>Recargo por Exceso (+{pricing.extraMinutes}m)</span>
                          <span>+Bs {pricing.extraCost.toFixed(2)}</span>
                        </div>
                      )}

                      <div className="flex items-baseline justify-between gap-3 border-t border-white/10 pt-3">
                        <span className="text-sm font-extrabold text-white">Total Liquidado</span>
                        <span className="text-xl font-black text-[#6ee7b7]">Bs {pricing.totalCost.toFixed(2)}</span>
                      </div>
                    </div>

                    <p className="flex items-start gap-2 rounded-2xl border border-[#38bdf8]/25 bg-[#0387C0]/10 p-3.5 text-xs leading-relaxed text-[#7dd3fc]">
                      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      Al confirmar, la estadía cambiará a estado FINALIZADA y se abrirá el terminal de cobro (Efectivo /
                      QR / División de cuenta).
                    </p>

                    <div className="flex items-center gap-2 border-t border-white/10 pt-4">
                      <button
                        type="button"
                        onClick={() => setClosingStay(null)}
                        className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl border border-white/10 bg-transparent px-4 py-2.5 text-sm font-bold text-slate-300 transition hover:bg-white/5"
                      >
                        <ChevronLeft className="h-4 w-4" />
                        Volver
                      </button>
                      <button
                        type="button"
                        onClick={() => handleConfirmClose(closingStay)}
                        className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#34d399] to-[#058148] px-4 py-2.5 text-sm font-extrabold text-white transition hover:brightness-110"
                      >
                        <CreditCard className="h-4 w-4" />
                        Confirmar y Cobrar
                      </button>
                    </div>
                  </>
                );
              })()}
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ========================================================= */}
      {/* MODAL: COBRAR EN CAJA (EFECTIVO, QR, DIVISIÓN EQUITATIVA) */}
      {/* ========================================================= */}
      {paymentModalStay && (
        <PaymentModal
          stay={paymentModalStay}
          isOpen={!!paymentModalStay}
          onClose={() => setPaymentModalStay(null)}
          onSuccess={() => {
            setPaymentModalStay(null);
            loadActiveData();
            if (activeTab === 'history') {
              loadHistory();
            }
          }}
          apiFetch={apiFetch}
        />
      )}
    </div>
  );
}
