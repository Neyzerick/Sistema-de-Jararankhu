'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Banknote,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Clock3,
  Coffee,
  Lock,
  Moon,
  Receipt,
  Sun,
  TrendingDown,
  TrendingUp,
  Unlock,
  User,
  Users,
  Wallet,
} from 'lucide-react';
import { useAuth } from '@/components/auth-provider';
import { apiFetch } from '@/lib/api';
import { MovementModal } from '@/components/cash/movement-modal';
import { CashCountModal } from '@/components/cash/cash-count-modal';
import { PaymentModal, PendingStay } from '@/components/cash/payment-modal';

interface CurrentShiftData {
  id: string;
  shiftType: 'MANANA' | 'TARDE';
  status: 'ABIERTO' | 'CERRADO';
  openedAt: string;
  initialCash: number;
  expectedCash: number;
  actualCash: number | null;
  difference: number | null;
  totalSales: number;
  totalCashSales: number;
  totalQrSales: number;
  totalCardSales: number;
  totalCashIn: number;
  totalCashOut: number;
  totalQrIn: number;
  totalQrOut: number;
  totalIngresos?: number;
  totalGastos?: number;
  openedBy?: {
    username: string;
    email: string;
  };
  movements: Array<{
    id: string;
    type: 'INGRESO' | 'EGRESO';
    method?: 'EFECTIVO' | 'QR';
    amount: number;
    reason: string;
    createdAt: string;
  }>;
  payments: Array<{
    id: string;
    amount: number;
    method: string;
    createdAt: string;
    stay?: {
      clientName: string;
      table?: { number: number; name: string };
    } | null;
  }>;
}

export default function CashDashboardPage() {
  const { user } = useAuth();

  const [shift, setShift] = useState<CurrentShiftData | null>(null);
  const [pendingStays, setPendingStays] = useState<PendingStay[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'pending' | 'movements' | 'payments'>('pending');

  // Modales
  const [isMovementModalOpen, setIsMovementModalOpen] = useState(false);
  const [isCashCountModalOpen, setIsCashCountModalOpen] = useState(false);
  const [selectedStayToPay, setSelectedStayToPay] = useState<PendingStay | null>(null);

  // Selección de integrantes específicos por grupo para cobro parcial
  const [selectedMembersByStay, setSelectedMembersByStay] = useState<Record<string, string[]>>({});

  const toggleMemberSelection = (stayId: string, memberId: string) => {
    // Solo permitir seleccionar miembros con tiempo finalizado y cobro pendiente
    const currentStay = pendingStays.find((s) => s.id === stayId);
    const member = currentStay?.members?.find((m) => m.id === memberId);
    if (!member || member.status !== 'FINALIZADO' || member.paymentStatus !== 'PENDIENTE') {
      return;
    }

    setSelectedMembersByStay((prev) => {
      const current = prev[stayId] || [];
      const exists = current.includes(memberId);
      return {
        ...prev,
        [stayId]: exists ? current.filter((id) => id !== memberId) : [...current, memberId],
      };
    });
  };

  const selectAllFinalizedMembers = (stay: PendingStay) => {
    const finalizedUnpaid = (stay.members || [])
      .filter((m) => m.status === 'FINALIZADO' && m.paymentStatus === 'PENDIENTE')
      .map((m) => m.id);

    setSelectedMembersByStay((prev) => {
      const current = prev[stay.id] || [];
      const isAllSelected =
        finalizedUnpaid.length > 0 &&
        finalizedUnpaid.every((id) => current.includes(id)) &&
        current.length >= finalizedUnpaid.length;

      return {
        ...prev,
        [stay.id]: isAllSelected ? [] : finalizedUnpaid,
      };
    });
  };

  const handlePaySelected = (stay: PendingStay) => {
    const selectedIds = selectedMembersByStay[stay.id] || [];
    if (selectedIds.length === 0) return;

    const membersList = (stay.members || []).filter((m) => selectedIds.includes(m.id));

    setSelectedStayToPay({
      id: stay.id,
      stayId: stay.id,
      clientName: stay.clientName,
      peopleCount: membersList.length,
      totalMinutes: stay.totalMinutes,
      stayMemberIds: selectedIds,
      selectedMembersList: membersList,
      additionalOrders: stay.additionalOrders,
    });
  };

  // Formulario apertura de turno
  const [openShiftType, setOpenShiftType] = useState<'MANANA' | 'TARDE'>('MANANA');
  const [initialCashInput, setInitialCashInput] = useState('100.00');
  const [openNotes, setOpenNotes] = useState('');
  const [isOpening, setIsOpening] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      setIsLoading(true);
      setErrorMsg(null);
      const [shiftData, pendingData] = await Promise.all([
        apiFetch<CurrentShiftData | null>('/cash/current'),
        apiFetch<PendingStay[]>('/payments/pending'),
      ]);
      setShift(shiftData);
      setPendingStays(pendingData || []);
    } catch (err: any) {
      setErrorMsg(err.message || 'Error al cargar los datos de caja');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleOpenShift = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const parsedInitial = parseFloat(initialCashInput);
    if (isNaN(parsedInitial) || parsedInitial < 0) {
      setErrorMsg('El saldo inicial no puede ser negativo');
      return;
    }
    try {
      setIsOpening(true);
      await apiFetch('/cash/open', {
        method: 'POST',
        body: JSON.stringify({
          initialCash: parsedInitial,
          shiftType: openShiftType,
          notes: openNotes.trim() || undefined,
        }),
      });
      await loadData();
    } catch (err: any) {
      setErrorMsg(err.message || 'Error al iniciar el turno');
    } finally {
      setIsOpening(false);
    }
  };

  /* ─── Loading ──────────────────────────────────────────────── */
  if (isLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <div className="text-center space-y-3">
          <span className="mx-auto block h-8 w-8 animate-spin rounded-full border-2 border-[#7c5cff] border-t-transparent" />
          <p className="text-xs font-bold text-slate-400">Cargando estado de caja...</p>
        </div>
      </div>
    );
  }

  /* ─── Derived values ────────────────────────────────────────── */
  const totalIngresos = shift
    ? (shift.totalSales || 0) + (shift.totalCashIn || 0) + (shift.totalQrIn || 0)
    : 0;
  const totalGastos = shift
    ? (shift.totalCashOut || 0) + (shift.totalQrOut || 0)
    : 0;

  /* ─── Render ──────────────────────────────────────────────── */
  return (
    <div className="relative space-y-6 overflow-hidden pb-10">
      {/* ── Decorative blobs ── */}
      <div
        aria-hidden
        className="pointer-events-none absolute -top-32 -right-32 h-72 w-72 rounded-full bg-[#7c5cff]/10 blur-3xl"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -bottom-20 -left-20 h-60 w-60 rounded-full bg-[#C659A2]/10 blur-3xl"
      />

      {/* ── Page header ── */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#7c5cff] to-[#C659A2] shadow-lg">
            <Wallet className="h-6 w-6 text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-black tracking-tight text-white sm:text-3xl">
              Control de Caja y Cobros
            </h1>
            <p className="mt-0.5 text-xs text-slate-400">
              Gestión de turnos, arqueos y registro de pagos de estadías
            </p>
          </div>
        </div>

        {shift && (
          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsMovementModalOpen(true)}
              className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#111a2e]/80 px-3.5 py-2 text-xs font-bold text-slate-300 transition hover:bg-white/5"
            >
              <ArrowDownRight className="h-4 w-4" /> Mov. Caja Chica
            </button>
            <button
              onClick={() => setIsCashCountModalOpen(true)}
              className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#C659A2] via-[#7c5cff] to-[#0387C0] px-4 py-2 text-xs font-black text-white shadow-md transition hover:opacity-90"
            >
              <ClipboardList className="h-4 w-4" /> Arqueo y Cierre
            </button>
          </div>
        )}
      </div>

      {/* ── Error banner ── */}
      {errorMsg && (
        <div className="rounded-2xl border border-[#fb7185]/25 bg-[#fb7185]/10 p-4 text-xs font-bold text-[#fda4af]">
          {errorMsg}
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════
          CASO 1 – SIN TURNO ABIERTO
      ═══════════════════════════════════════════════════════════ */}
      {!shift ? (
        <div className="mx-auto max-w-xl overflow-hidden rounded-[1.6rem] border border-white/8 bg-[#111a2e]/90 shadow-[0_20px_50px_rgba(0,0,0,.35)]">
          {/* header strip */}
          <div className="flex items-center justify-center gap-3 border-b border-white/8 bg-[#0b1220]/60 py-6">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#7c5cff] to-[#C659A2] shadow-lg">
              <Lock className="h-7 w-7 text-white" />
            </div>
          </div>

          <div className="p-6 sm:p-8 space-y-6">
            <div className="text-center">
              <h2 className="text-xl font-black text-white">
                Caja Cerrada · Iniciar Turno
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                Para registrar cobros o movimientos debes abrir un turno con el saldo inicial de caja.
              </p>
            </div>

            <form onSubmit={handleOpenShift} className="space-y-5">
              {/* Turno */}
              <div>
                <label className="mb-2 block text-[11px] font-black uppercase tracking-wider text-slate-400">
                  Turno de Trabajo *
                </label>
                <div className="grid grid-cols-2 gap-3">
                  {(['MANANA', 'TARDE'] as const).map((t) => {
                    const isActive = openShiftType === t;
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setOpenShiftType(t)}
                        className={`flex flex-col items-center gap-2 rounded-xl border py-3.5 transition ${
                          isActive
                            ? 'border-[#7c5cff] bg-[#7c5cff]/15 text-[#a78bfa]'
                            : 'border-white/8 bg-[#0b1220]/60 text-slate-400 hover:border-white/15 hover:bg-white/5'
                        }`}
                      >
                        {t === 'MANANA' ? (
                          <Sun className={`h-6 w-6 ${isActive ? 'text-[#fbbf24]' : ''}`} />
                        ) : (
                          <Moon className={`h-6 w-6 ${isActive ? 'text-[#818cf8]' : ''}`} />
                        )}
                        <span className="text-xs font-black">
                          {t === 'MANANA' ? 'Turno Mañana' : 'Turno Tarde'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Saldo Inicial */}
              <div>
                <label className="mb-1.5 block text-[11px] font-black uppercase tracking-wider text-slate-400">
                  Saldo Anterior / Fondo Inicial (Bs.) *
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-500">
                    Bs
                  </span>
                  <input
                    type="number"
                    step="0.10"
                    min="0"
                    required
                    value={initialCashInput}
                    onChange={(e) => setInitialCashInput(e.target.value)}
                    placeholder="100.00"
                    className="w-full rounded-xl border border-white/10 bg-[#0b1220]/80 py-2.5 pl-10 pr-3 text-sm font-black text-white placeholder-slate-600 focus:border-[#7c5cff] focus:outline-none"
                  />
                </div>
                <p className="mt-1 text-[11px] text-slate-500">
                  Dinero físico para cambio con el que se inicia la caja.
                </p>
              </div>

              {/* Notas */}
              <div>
                <label className="mb-1.5 block text-[11px] font-bold text-slate-400">
                  Notas / Observación (Opcional)
                </label>
                <input
                  type="text"
                  value={openNotes}
                  onChange={(e) => setOpenNotes(e.target.value)}
                  placeholder="Ej. Apertura a cargo de cajero..."
                  className="w-full rounded-xl border border-white/10 bg-[#0b1220]/80 py-2 px-3 text-xs text-white placeholder-slate-600 focus:border-[#7c5cff] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={isOpening}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#C659A2] via-[#7c5cff] to-[#0387C0] py-3 text-xs font-black text-white shadow-lg transition hover:opacity-90 disabled:opacity-50"
              >
                {isOpening ? (
                  <>
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                    Iniciando Turno...
                  </>
                ) : (
                  <>
                    <Unlock className="h-4 w-4" />
                    Abrir Turno de Caja
                  </>
                )}
              </button>
            </form>
          </div>
        </div>
      ) : (
        /* ══════════════════════════════════════════════════════════
            CASO 2 – TURNO ABIERTO
        ═══════════════════════════════════════════════════════════ */
        <div className="space-y-6">

          {/* ── Turno header card ── */}
          <div className="overflow-hidden rounded-[1.6rem] border border-white/8 bg-[#111a2e]/90 shadow-[0_20px_50px_rgba(0,0,0,.35)]">
            {/* top strip */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/8 bg-[#0b1220]/60 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[#34d399]" />
                <span className="text-sm font-black uppercase tracking-wide text-white">
                  Turno Activo: {shift.shiftType === 'MANANA' ? 'Mañana (M)' : 'Tarde (T)'}
                </span>
                <span className="rounded-full border border-[#34d399]/30 bg-[#34d399]/10 px-2 py-0.5 text-[10px] font-black uppercase text-[#6ee7b7]">
                  Abierto
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Apertura:{' '}
                <strong className="text-slate-300">
                  {new Date(shift.openedAt).toLocaleTimeString('es-BO', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </strong>{' '}
                · Responsable:{' '}
                <strong className="text-slate-300">@{shift.openedBy?.username || user?.username}</strong>
              </p>
            </div>

            {/* Metric grid */}
            <div className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
              {/* Saldo Anterior */}
              <div className="rounded-2xl border border-white/8 bg-[#0b1220]/60 p-4">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Saldo Anterior
                  </span>
                  <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#7c5cff]/15">
                    <Wallet className="h-3.5 w-3.5 text-[#a78bfa]" />
                  </div>
                </div>
                <span className="block text-2xl font-black text-white">
                  Bs {shift.initialCash.toFixed(2)}
                </span>
                <span className="mt-0.5 block text-[10px] text-slate-500">Fondo inicial de caja</span>
              </div>

              {/* Total Ingresos */}
              <div className="rounded-2xl border border-[#34d399]/20 bg-[#34d399]/5 p-4">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#6ee7b7]">
                    (+) Ingresos
                  </span>
                  <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#34d399]/15">
                    <TrendingUp className="h-3.5 w-3.5 text-[#34d399]" />
                  </div>
                </div>
                <span className="block text-2xl font-black text-[#34d399]">
                  Bs {totalIngresos.toFixed(2)}
                </span>
                <div className="mt-1.5 space-y-0.5 text-[10px] text-slate-400">
                  <div className="flex justify-between">
                    <span>Efectivo:</span>
                    <span className="font-bold text-slate-300">Bs {shift.totalCashSales.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>QR:</span>
                    <span className="font-bold text-slate-300">Bs {shift.totalQrSales.toFixed(2)}</span>
                  </div>
                </div>
              </div>

              {/* Total Gastos */}
              <div className="rounded-2xl border border-[#fb7185]/20 bg-[#fb7185]/5 p-4">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#fda4af]">
                    (-) Gastos
                  </span>
                  <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#fb7185]/15">
                    <TrendingDown className="h-3.5 w-3.5 text-[#fb7185]" />
                  </div>
                </div>
                <span className="block text-2xl font-black text-[#fb7185]">
                  Bs {totalGastos.toFixed(2)}
                </span>
                <div className="mt-1.5 space-y-0.5 text-[10px] text-slate-400">
                  <div className="flex justify-between">
                    <span>Efectivo:</span>
                    <span className="font-bold text-slate-300">Bs {shift.totalCashOut.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>QR:</span>
                    <span className="font-bold text-slate-300">Bs {shift.totalQrOut.toFixed(2)}</span>
                  </div>
                </div>
              </div>

              {/* Saldo Esperado */}
              <div className="rounded-2xl border border-[#FDD263]/20 bg-gradient-to-br from-[#FDD263]/10 to-[#fbbf24]/5 p-4">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#fcd34d]">
                    (=) Saldo Esperado
                  </span>
                  <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#FDD263]/15">
                    <Banknote className="h-3.5 w-3.5 text-[#FDD263]" />
                  </div>
                </div>
                <span className="block text-2xl font-black text-[#FDD263]">
                  Bs {shift.expectedCash.toFixed(2)}
                </span>
                <span className="mt-0.5 block text-[10px] text-slate-500">
                  Fondo + Ventas Ef. − Egresos
                </span>
              </div>
            </div>
          </div>

          {/* ── Tabs ── */}
          <div className="flex gap-1.5 overflow-x-auto rounded-2xl border border-white/8 bg-[#111a2e]/90 p-1.5">
            {(
              [
                { id: 'pending', icon: Clock3, label: 'Cuentas por Cobrar', count: pendingStays.length },
                { id: 'movements', icon: ArrowDownRight, label: 'Gastos y Caja Chica', count: shift.movements.length },
                { id: 'payments', icon: Receipt, label: 'Cobros Realizados', count: shift.payments.length },
              ] as const
            ).map(({ id, icon: Icon, label, count }) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-black transition ${
                  activeTab === id
                    ? 'bg-gradient-to-r from-[#7c5cff] to-[#C659A2] text-white shadow-md'
                    : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
                {count > 0 && (
                  <span
                    className={`ml-0.5 rounded-full px-1.5 py-px text-[10px] font-black ${
                      activeTab === id
                        ? 'bg-white/25 text-white'
                        : 'bg-[#C659A2]/20 text-[#e879c7]'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            ))}
          </div>

          {/* ══════════════════════════════════
              TAB: CUENTAS POR COBRAR
          ══════════════════════════════════ */}
          {activeTab === 'pending' && (
            <div className="space-y-4">
              {pendingStays.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-3 rounded-[1.6rem] border border-white/8 bg-[#111a2e]/90 py-16">
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#34d399]/10">
                    <CheckCircle2 className="h-7 w-7 text-[#34d399]" />
                  </div>
                  <div className="text-center">
                    <h3 className="text-sm font-black text-white">
                      No hay cuentas pendientes de cobro
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-400">
                      Todos los grupos y salidas individuales registradas están al día.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
                  {pendingStays.map((stay) => {
                    const finalizedCount = stay.finalizedUnpaidCount || 0;
                    const activeCount = stay.activeMembersCount || 0;
                    const paidCount = stay.paidMembersCount || 0;
                    const hasMembers = stay.members && stay.members.length > 0;
                    const selectedForStay = selectedMembersByStay[stay.id] || [];

                    return (
                      <div
                        key={stay.id}
                        className={`jar-enter flex flex-col justify-between overflow-hidden rounded-[1.6rem] border bg-[#111a2e]/90 shadow-[0_20px_50px_rgba(0,0,0,.35)] transition ${
                          selectedForStay.length > 0
                            ? 'border-[#C659A2]/60 shadow-[0_20px_50px_rgba(198,89,162,.2)]'
                            : finalizedCount > 0
                            ? 'border-[#7c5cff]/40 shadow-[0_20px_50px_rgba(124,92,255,.15)]'
                            : 'border-white/8'
                        }`}
                      >
                        {/* Cabecera del Grupo */}
                        <div className="border-b border-white/8 bg-[#0b1220]/60 px-5 py-4">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <Users className="h-4 w-4 text-[#7c5cff] shrink-0" />
                                <h4 className="truncate text-base font-black text-white">
                                  {stay.clientName}
                                </h4>
                              </div>

                              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
                                <span>
                                  Entrada: <strong className="text-slate-300">
                                    {stay.startTime
                                      ? new Date(stay.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                                      : '--:--'}
                                  </strong>
                                </span>
                                <span>·</span>
                                <span>⏱ <strong>{stay.totalMinutes || 0} min</strong> en total</span>
                              </div>
                            </div>

                            <span className="shrink-0 rounded-full border border-white/10 bg-[#0b1220] px-2.5 py-0.5 text-[10px] font-bold text-slate-400">
                              {stay.peopleCount} pers.
                            </span>
                          </div>

                          {/* Badges de estado del grupo */}
                          <div className="mt-2.5 flex flex-wrap gap-1.5">
                            {finalizedCount > 0 && (
                              <span className="rounded-full border border-[#34d399]/30 bg-[#34d399]/10 px-2 py-0.5 text-[10px] font-black uppercase text-[#6ee7b7]">
                                ⚡ {finalizedCount} listo{finalizedCount > 1 ? 's' : ''} p/ cobrar
                              </span>
                            )}
                            {activeCount > 0 && (
                              <span className="rounded-full border border-[#818cf8]/30 bg-[#7c5cff]/15 px-2 py-0.5 text-[10px] font-bold text-[#a78bfa]">
                                {activeCount} en sala
                              </span>
                            )}
                            {stay.status === 'FINALIZADA' && (
                              <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] font-bold text-slate-400">
                                Estadía Finalizada
                              </span>
                            )}
                            {selectedForStay.length > 0 && (
                              <span className="rounded-full border border-[#C659A2]/40 bg-[#C659A2]/20 px-2 py-0.5 text-[10px] font-black text-[#f472b6]">
                                ✓ {selectedForStay.length} marcados
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Cuerpo de la Tarjeta */}
                        <div className="p-5 space-y-4">
                          {/* Consumos adicionales del menú si existen */}
                          {stay.additionalOrders && stay.additionalOrders.length > 0 && (
                            <div className="rounded-xl border border-white/8 bg-[#0b1220]/60 p-3 space-y-1.5">
                              <span className="text-[10px] font-black uppercase text-[#fcd34d] flex items-center gap-1">
                                <Coffee className="h-3 w-3" /> Consumos Adicionales del Grupo:
                              </span>
                              <div className="divide-y divide-white/5 text-[11px]">
                                {stay.additionalOrders.map((ord) => (
                                  <div key={ord.id} className="py-1 flex justify-between text-slate-300">
                                    <span>{ord.quantity}x {ord.name}</span>
                                    <span className="text-[10px] text-slate-500 italic">Adicional</span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Integrantes del Grupo con Checkbox de Selección */}
                          {hasMembers ? (
                            <div className="space-y-2 rounded-2xl border border-white/8 bg-[#0b1220]/70 p-3.5">
                              <div className="flex items-center justify-between">
                                <span className="text-[11px] font-black uppercase tracking-wider text-slate-300">
                                  Integrantes ({stay.members?.length}):
                                </span>
                                {finalizedCount > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => selectAllFinalizedMembers(stay)}
                                    className="text-[10px] font-bold text-[#7dd3fc] hover:underline transition"
                                  >
                                    {selectedForStay.length > 0 && selectedForStay.length === finalizedCount
                                      ? 'Deseleccionar'
                                      : `Seleccionar listos (${finalizedCount})`}
                                  </button>
                                )}
                              </div>

                              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                                {stay.members?.map((member) => {
                                  const isFinalizedUnpaid =
                                    member.status === 'FINALIZADO' && member.paymentStatus === 'PENDIENTE';
                                  const isPaid = member.paymentStatus === 'PAGADO';
                                  const isSelected = selectedForStay.includes(member.id);
                                  const hasActiveMembers = activeCount > 0;

                                  return (
                                    <div
                                      key={member.id}
                                      onClick={() => {
                                        if (isFinalizedUnpaid) toggleMemberSelection(stay.id, member.id);
                                      }}
                                      className={`flex items-center justify-between gap-2.5 rounded-xl border p-2.5 text-xs transition select-none ${
                                        isSelected
                                          ? 'border-[#7c5cff] bg-[#7c5cff]/20 text-white ring-1 ring-[#7c5cff]/50 cursor-pointer'
                                          : isFinalizedUnpaid
                                          ? 'border-[#34d399]/30 bg-[#34d399]/5 text-white hover:bg-[#34d399]/10 cursor-pointer'
                                          : isPaid
                                          ? 'border-white/5 bg-white/2 text-slate-500 cursor-default'
                                          : 'border-white/5 bg-[#111a2e]/60 text-slate-400 cursor-not-allowed opacity-80'
                                      }`}
                                    >
                                      {/* Checkbox de selección (solo para finalizados pendientes) */}
                                      <div
                                        className="shrink-0 flex items-center"
                                        onClick={(e) => e.stopPropagation()}
                                      >
                                        {isFinalizedUnpaid ? (
                                          <input
                                            type="checkbox"
                                            checked={isSelected}
                                            onChange={() => toggleMemberSelection(stay.id, member.id)}
                                            className="h-4 w-4 rounded border-white/20 bg-[#0b1220] text-[#7c5cff] accent-[#7c5cff] cursor-pointer"
                                            title="Seleccionar para cobrar"
                                          />
                                        ) : isPaid ? (
                                          <span className="flex h-4 w-4 items-center justify-center rounded bg-[#34d399]/20 text-[10px] font-black text-[#34d399]">
                                            ✓
                                          </span>
                                        ) : (
                                          <span
                                            className="flex h-4 w-4 items-center justify-center rounded border border-white/10 bg-white/5 text-[10px] text-slate-500 cursor-not-allowed"
                                            title="En sala: No se puede cobrar hasta finalizar su tiempo en Estadías"
                                          >
                                            -
                                          </span>
                                        )}
                                      </div>

                                      {/* Info integrante */}
                                      <div className="min-w-0 flex-1">
                                        <div className="flex items-center gap-1.5">
                                          <User className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                                          <span className="truncate font-bold text-white">
                                            {member.name}
                                          </span>
                                          <span
                                            className={`rounded-full px-1.5 py-px text-[9px] font-black uppercase ${
                                              isFinalizedUnpaid
                                                ? 'bg-[#34d399]/20 text-[#6ee7b7] border border-[#34d399]/30'
                                                : isPaid
                                                ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                                                : 'bg-amber-500/15 text-amber-300 border border-amber-500/25'
                                            }`}
                                          >
                                            {isFinalizedUnpaid
                                              ? 'Listo p/ Cobrar'
                                              : isPaid
                                              ? 'Pagado'
                                              : 'En sala (activo)'}
                                          </span>
                                        </div>

                                        <div className="mt-1 text-[11px] text-slate-400 flex items-center gap-1">
                                          <Clock3 className="h-3 w-3 text-slate-500" />
                                          {isFinalizedUnpaid ? (
                                            <span>
                                              Permanencia: <strong className="text-slate-200">{member.totalMinutes || 1} min</strong>
                                            </span>
                                          ) : isPaid ? (
                                            <span className="text-[#6ee7b7]">
                                              Saldado en caja
                                            </span>
                                          ) : (
                                            <span className="text-amber-400/80">
                                              Tiempo corriendo ({member.elapsedMinutes || 0} min)
                                            </span>
                                          )}
                                        </div>
                                      </div>

                                      {/* Acción rápida individual */}
                                      <div
                                        className="shrink-0"
                                        onClick={(e) => e.stopPropagation()}
                                      >
                                        {isFinalizedUnpaid ? (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setSelectedStayToPay({
                                                id: stay.id,
                                                stayId: stay.id,
                                                clientName: stay.clientName,
                                                peopleCount: 1,
                                                totalMinutes: member.totalMinutes,
                                                stayMemberId: member.id,
                                                memberName: member.name,
                                                additionalOrders: stay.additionalOrders,
                                              });
                                            }}
                                            className="flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#C659A2] to-[#7c5cff] px-2.5 py-1.5 text-[11px] font-black text-white shadow-sm transition hover:opacity-90"
                                            title="Cobrar la salida individual de esta persona"
                                          >
                                            <Banknote className="h-3.5 w-3.5" /> Cobrar
                                          </button>
                                        ) : isPaid ? (
                                          <span className="text-[10px] font-bold text-[#6ee7b7] bg-[#34d399]/10 px-2 py-1 rounded">
                                            ✓ Pagado
                                          </span>
                                        ) : (
                                          <span
                                            className="text-[10px] font-bold text-amber-400/80 bg-amber-400/10 border border-amber-400/20 px-2 py-1 rounded cursor-not-allowed"
                                            title="Finaliza su tiempo primero en Estadías para cobrar"
                                          >
                                            En sala
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          ) : (
                            /* Caso legacy sin miembros individuales */
                            <div className="rounded-xl border border-white/8 bg-[#0b1220]/60 p-3 space-y-2">
                              <div className="flex justify-between items-center text-xs">
                                <span className="text-slate-400">Permanencia Grupo:</span>
                                <span className="font-black text-white text-sm">
                                  {stay.totalMinutes || 0} min
                                </span>
                              </div>
                            </div>
                          )}

                          {/* Botón dinámico de cobro */}
                          {selectedForStay.length > 0 ? (
                            <div className="space-y-2 pt-1">
                              <button
                                type="button"
                                onClick={() => handlePaySelected(stay)}
                                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#C659A2] to-[#7c5cff] py-2.5 text-xs font-black text-white shadow-lg shadow-[#7c5cff]/20 transition hover:brightness-110 active:scale-[0.99]"
                              >
                                <Banknote className="h-4 w-4" /> Cobrar Seleccionados ({selectedForStay.length})
                              </button>
                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSelectedMembersByStay((prev) => ({ ...prev, [stay.id]: [] }))
                                  }
                                  className="w-1/2 rounded-xl border border-white/10 bg-[#0b1220] py-1.5 text-[11px] font-bold text-slate-400 transition hover:bg-white/5 hover:text-slate-200"
                                >
                                  Desmarcar
                                </button>
                                <button
                                  type="button"
                                  disabled={activeCount > 0}
                                  onClick={() => {
                                    if (activeCount > 0) return;
                                    setSelectedStayToPay({
                                      id: stay.id,
                                      stayId: stay.id,
                                      clientName: stay.clientName,
                                      peopleCount: stay.peopleCount,
                                      totalMinutes: stay.totalMinutes,
                                      additionalOrders: stay.additionalOrders,
                                    });
                                  }}
                                  className={`w-1/2 rounded-xl border py-1.5 text-[11px] font-bold transition flex items-center justify-center gap-1 ${
                                    activeCount > 0
                                      ? 'border-white/5 bg-[#0b1220]/40 text-slate-600 cursor-not-allowed opacity-60'
                                      : 'border-white/10 bg-[#0b1220] text-slate-400 hover:bg-white/5 hover:text-white'
                                  }`}
                                  title={
                                    activeCount > 0
                                      ? `Hay ${activeCount} persona(s) activa(s) en sala`
                                      : 'Cobrar todo el grupo'
                                  }
                                >
                                  {activeCount > 0 && <Lock className="h-3 w-3 text-amber-500/70" />}
                                  Cobrar Todo
                                </button>
                              </div>
                            </div>
                          ) : activeCount > 0 ? (
                            <div className="space-y-1.5">
                              <button
                                type="button"
                                disabled
                                className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/5 bg-[#0b1220]/50 py-2.5 text-xs font-bold text-slate-500 cursor-not-allowed opacity-75"
                                title="No se puede cobrar todo el grupo porque aún hay integrantes activos en sala. Finaliza su tiempo en Estadías."
                              >
                                <Lock className="h-3.5 w-3.5 text-amber-500/80" /> Cobrar Todo el Grupo (Bloqueado)
                              </button>
                              <p className="text-[10.5px] text-center text-amber-400/90 font-medium">
                                ⚠️ Hay {activeCount} persona{activeCount > 1 ? 's' : ''} activa{activeCount > 1 ? 's' : ''} en sala. Finaliza su tiempo en Estadías para cobrar todo.
                              </p>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedStayToPay({
                                  id: stay.id,
                                  stayId: stay.id,
                                  clientName: stay.clientName,
                                  peopleCount: stay.peopleCount,
                                  totalMinutes: stay.totalMinutes,
                                  additionalOrders: stay.additionalOrders,
                                });
                              }}
                              className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#0b1220] py-2.5 text-xs font-bold text-slate-300 transition hover:bg-white/5 hover:text-white"
                            >
                              <Banknote className="h-3.5 w-3.5 text-[#7dd3fc]" /> Cobrar Todo el Grupo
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

          {/* ══════════════════════════════════
              TAB: MOVIMIENTOS CAJA CHICA
          ══════════════════════════════════ */}
          {activeTab === 'movements' && (
            <div className="overflow-hidden rounded-[1.6rem] border border-white/8 bg-[#111a2e]/90 shadow-[0_20px_50px_rgba(0,0,0,.35)]">
              {/* header */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/8 bg-[#0b1220]/60 px-5 py-4">
                <h3 className="text-xs font-black uppercase tracking-wider text-white">
                  Detalle de Gastos e Ingresos de Caja Chica
                </h3>
                <button
                  type="button"
                  onClick={() => setIsMovementModalOpen(true)}
                  className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#C659A2] via-[#7c5cff] to-[#0387C0] px-3.5 py-1.5 text-xs font-black text-white shadow-sm transition hover:opacity-90"
                >
                  <ArrowUpRight className="h-3.5 w-3.5" /> + Nuevo Registro
                </button>
              </div>

              {shift.movements.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-500">
                  No hay egresos ni ingresos registrados en este turno.
                </div>
              ) : (
                <>
                  {/* Mobile list */}
                  <div className="divide-y divide-white/6 md:hidden">
                    {shift.movements.map((m) => (
                      <div key={m.id} className="flex items-start justify-between gap-3 p-4">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[10px] font-black uppercase ${
                                m.type === 'EGRESO'
                                  ? 'border-[#fb7185]/30 bg-[#fb7185]/10 text-[#fda4af]'
                                  : 'border-[#34d399]/30 bg-[#34d399]/10 text-[#6ee7b7]'
                              }`}
                            >
                              {m.type}
                            </span>
                            <span className="text-[11px] text-slate-500">
                              {new Date(m.createdAt).toLocaleTimeString('es-BO', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </div>
                          <p className="mt-1.5 text-xs font-bold text-slate-200">{m.reason}</p>
                        </div>
                        <span
                          className={`shrink-0 text-sm font-black ${
                            m.type === 'EGRESO' ? 'text-[#fb7185]' : 'text-[#34d399]'
                          }`}
                        >
                          {m.type === 'EGRESO' ? '-' : '+'} Bs {Number(m.amount).toFixed(2)}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Desktop table */}
                  <div className="hidden overflow-x-auto md:block">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-white/6 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        <tr>
                          <th className="px-5 py-3">Hora</th>
                          <th className="px-5 py-3">Tipo</th>
                          <th className="px-5 py-3">Concepto / Motivo</th>
                          <th className="px-5 py-3 text-center">Medio</th>
                          <th className="px-5 py-3 text-right">Monto</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/6">
                        {shift.movements.map((m) => (
                          <tr key={m.id} className="transition hover:bg-white/3">
                            <td className="px-5 py-3 text-slate-500">
                              {new Date(m.createdAt).toLocaleTimeString('es-BO', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </td>
                            <td className="px-5 py-3">
                              <span
                                className={`rounded-full border px-2 py-0.5 text-[10px] font-black uppercase ${
                                  m.type === 'EGRESO'
                                    ? 'border-[#fb7185]/30 bg-[#fb7185]/10 text-[#fda4af]'
                                    : 'border-[#34d399]/30 bg-[#34d399]/10 text-[#6ee7b7]'
                                }`}
                              >
                                {m.type}
                              </span>
                            </td>
                            <td className="px-5 py-3 font-bold text-slate-200">{m.reason}</td>
                            <td className="px-5 py-3 text-center">
                              <span className="text-[11px] font-bold text-slate-400">
                                {m.method || 'EFECTIVO'}
                              </span>
                            </td>
                            <td className="px-5 py-3 text-right font-black">
                              <span className={m.type === 'EGRESO' ? 'text-[#fb7185]' : 'text-[#34d399]'}>
                                {m.type === 'EGRESO' ? '-' : '+'}Bs {Number(m.amount).toFixed(2)}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          )}

          {/* ══════════════════════════════════
              TAB: COBROS REALIZADOS
          ══════════════════════════════════ */}
          {activeTab === 'payments' && (
            <div className="overflow-hidden rounded-[1.6rem] border border-white/8 bg-[#111a2e]/90 shadow-[0_20px_50px_rgba(0,0,0,.35)]">
              {/* header */}
              <div className="border-b border-white/8 bg-[#0b1220]/60 px-5 py-4">
                <h3 className="text-xs font-black uppercase tracking-wider text-white">
                  Cobros de Estadías Realizados en el Turno
                </h3>
              </div>

              {shift.payments.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-500">
                  Aún no se han registrado cobros en este turno.
                </div>
              ) : (
                <>
                  {/* Mobile list */}
                  <div className="divide-y divide-white/6 md:hidden">
                    {shift.payments.map((p) => (
                      <div key={p.id} className="flex items-start justify-between gap-3 p-4">
                        <div className="min-w-0">
                          <span className="block truncate text-xs font-bold text-white">
                            {p.stay?.clientName || 'Cliente'}
                          </span>
                          <span className="mt-0.5 block text-[11px] text-slate-500">
                            {new Date(p.createdAt).toLocaleTimeString('es-BO', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                            {p.stay?.table ? ` · Mesa ${p.stay.table.number}` : ''}
                          </span>
                        </div>
                        <div className="shrink-0 text-right">
                          <span className="block text-sm font-black text-white">
                            Bs {Number(p.amount).toFixed(2)}
                          </span>
                          <span
                            className={`mt-0.5 inline-block rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${
                              p.method === 'QR'
                                ? 'border border-[#818cf8]/30 bg-[#7c5cff]/15 text-[#a78bfa]'
                                : 'border border-[#34d399]/30 bg-[#34d399]/10 text-[#6ee7b7]'
                            }`}
                          >
                            {p.method}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Desktop table */}
                  <div className="hidden overflow-x-auto md:block">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-white/6 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        <tr>
                          <th className="px-5 py-3">Hora</th>
                          <th className="px-5 py-3">Mesa / Cliente</th>
                          <th className="px-5 py-3 text-center">Método</th>
                          <th className="px-5 py-3 text-right">Monto Cobrado</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/6">
                        {shift.payments.map((p) => (
                          <tr key={p.id} className="transition hover:bg-white/3">
                            <td className="px-5 py-3 text-slate-500">
                              {new Date(p.createdAt).toLocaleTimeString('es-BO', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </td>
                            <td className="px-5 py-3">
                              <span className="block font-bold text-white">
                                {p.stay?.clientName || 'Cliente'}
                              </span>
                              {p.stay?.table && (
                                <span className="text-[11px] text-slate-500">
                                  Mesa {p.stay.table.number} ({p.stay.table.name})
                                </span>
                              )}
                            </td>
                            <td className="px-5 py-3 text-center">
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase ${
                                  p.method === 'QR'
                                    ? 'border border-[#818cf8]/30 bg-[#7c5cff]/15 text-[#a78bfa]'
                                    : 'border border-[#34d399]/30 bg-[#34d399]/10 text-[#6ee7b7]'
                                }`}
                              >
                                {p.method}
                              </span>
                            </td>
                            <td className="px-5 py-3 text-right font-black text-white">
                              Bs {Number(p.amount).toFixed(2)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* ── Modals ── */}
      {shift && (
        <MovementModal
          shiftId={shift.id}
          isOpen={isMovementModalOpen}
          onClose={() => setIsMovementModalOpen(false)}
          onSuccess={loadData}
          apiFetch={apiFetch}
        />
      )}

      {shift && (
        <CashCountModal
          shift={shift}
          isOpen={isCashCountModalOpen}
          onClose={() => setIsCashCountModalOpen(false)}
          onSuccess={loadData}
          apiFetch={apiFetch}
        />
      )}

      {selectedStayToPay && (
        <PaymentModal
          stay={selectedStayToPay}
          isOpen={!!selectedStayToPay}
          onClose={() => setSelectedStayToPay(null)}
          onSuccess={() => {
            const currentStayId = selectedStayToPay.stayId || selectedStayToPay.id;
            setSelectedMembersByStay((prev) => ({
              ...prev,
              [currentStayId]: [],
            }));
            loadData();
          }}
          apiFetch={apiFetch}
        />
      )}
    </div>
  );
}
