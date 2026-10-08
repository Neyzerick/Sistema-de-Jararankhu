'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  ArrowDownRight,
  Banknote,
  CheckCircle2,
  ClipboardList,
  Clock3,
  Lock,
  Moon,
  Receipt,
  Sun,
  Unlock,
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

  // Formulario de apertura de turno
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

  if (isLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <div className="text-center space-y-2">
          <span className="mx-auto block h-7 w-7 animate-spin rounded-full border-2 border-slate-400 border-t-transparent" />
          <p className="text-xs font-bold text-slate-500">Cargando estado de caja...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* TÍTULO Y DESCRIPCIÓN */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-[#1C2627] tracking-tight flex items-center gap-2">
            <Wallet className="h-7 w-7 text-[#086CA2] sm:h-8 sm:w-8" /> Control de Caja y Cobros
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Gestión de turnos, arqueos físicos de efectivo y registro de pagos de estadías
          </p>
        </div>

        {shift && (
          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsMovementModalOpen(true)}
              className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 transition shadow-sm flex items-center gap-1.5"
            >
              <ArrowDownRight className="h-4 w-4" /> Movimiento Caja Chica
            </button>
            <button
              onClick={() => setIsCashCountModalOpen(true)}
              className="rounded-xl bg-[#1C2627] hover:bg-black px-4 py-2 text-xs font-black text-white transition shadow-md flex items-center gap-1.5"
            >
              <ClipboardList className="h-4 w-4" /> Arqueo y Cierre
            </button>
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="rounded-2xl bg-red-50 p-4 text-xs font-bold text-red-600 border border-red-200">
          {errorMsg}
        </div>
      )}

      {/* CASO 1: NO HAY TURNO ABIERTO (APERTURA DE TURNO) */}
      {!shift ? (
        <div className="mx-auto max-w-xl rounded-3xl bg-white p-6 sm:p-8 shadow-xl border border-slate-200 text-center space-y-6">
          <div className="w-16 h-16 rounded-2xl bg-[#086CA2]/10 text-[#086CA2] flex items-center justify-center mx-auto">
            <Lock className="h-8 w-8" />
          </div>

          <div>
            <h2 className="text-xl font-black text-[#1C2627]">
              Caja Cerrada · Iniciar Nuevo Turno
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Para registrar cobros de estadías o gastos de caja chica, debes abrir un turno indicando el saldo inicial.
            </p>
          </div>

          <form onSubmit={handleOpenShift} className="space-y-4 text-left">
            {/* Selector de Turno (M / T) */}
            <div>
              <label className="block text-xs font-black text-slate-700 uppercase tracking-wide mb-1.5">
                Turno de Trabajo *
              </label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setOpenShiftType('MANANA')}
                  className={`p-3 rounded-xl border text-center transition ${
                    openShiftType === 'MANANA'
                      ? 'bg-[#086CA2]/10 border-[#086CA2] text-[#086CA2] font-black'
                      : 'bg-slate-50 border-slate-200 text-slate-600 font-bold'
                  }`}
                >
                  <span className="block"><Sun className="mx-auto h-6 w-6" /></span>
                  <span className="text-xs">Turno Mañana (M)</span>
                </button>

                <button
                  type="button"
                  onClick={() => setOpenShiftType('TARDE')}
                  className={`p-3 rounded-xl border text-center transition ${
                    openShiftType === 'TARDE'
                      ? 'bg-[#086CA2]/10 border-[#086CA2] text-[#086CA2] font-black'
                      : 'bg-slate-50 border-slate-200 text-slate-600 font-bold'
                  }`}
                >
                  <span className="block"><Moon className="mx-auto h-6 w-6" /></span>
                  <span className="text-xs">Turno Tarde (T)</span>
                </button>
              </div>
            </div>

            {/* Saldo Inicial (Saldo Anterior) */}
            <div>
              <label className="block text-xs font-black text-slate-700 uppercase tracking-wide mb-1">
                Saldo Anterior / Fondo Inicial en Efectivo (Bs.) *
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-2.5 text-sm font-bold text-slate-400">Bs</span>
                <input
                  type="number"
                  step="0.10"
                  min="0"
                  required
                  value={initialCashInput}
                  onChange={(e) => setInitialCashInput(e.target.value)}
                  placeholder="100.00"
                  className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-3 text-sm font-black text-slate-900 focus:border-[#086CA2] focus:outline-none"
                />
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                Dinero físico para cambio con el que se inicia la caja.
              </p>
            </div>

            {/* Observaciones iniciales */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Notas / Observación (Opcional)
              </label>
              <input
                type="text"
                value={openNotes}
                onChange={(e) => setOpenNotes(e.target.value)}
                placeholder="Ej. Apertura a cargo de cajero..."
                className="w-full rounded-xl border border-slate-300 py-2 px-3 text-xs focus:border-[#086CA2] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={isOpening}
              className="w-full rounded-xl bg-[#1C2627] hover:bg-black py-3 text-xs font-black text-white transition shadow-lg disabled:opacity-50"
            >
              {isOpening ? (
                'Iniciando Turno...'
              ) : (
                <>
                  <Unlock className="mx-auto h-4 w-4" />
                  Abrir Turno de Caja
                </>
              )}
            </button>
          </form>
        </div>
      ) : (
        /* CASO 2: TURNO ABIERTO (PANEL PRINCIPAL DE CAJA) */
        <div className="space-y-6">
          {/* CUADRANTE OFICIAL DE ARQUEOS DE JARARANKHU */}
          <div className="rounded-3xl bg-white p-5 sm:p-6 shadow-sm border border-slate-200">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full bg-emerald-500 animate-pulse" />
                <h2 className="text-sm font-black text-[#1C2627] uppercase tracking-wide">
                  Turno Activo: {shift.shiftType === 'MANANA' ? 'Mañana (M)' : 'Tarde (T)'}
                </h2>
                <span className="rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 text-[10px] font-black uppercase">
                  Abierto
                </span>
              </div>
              <div className="text-xs text-slate-500">
                Apertura: <strong>{new Date(shift.openedAt).toLocaleTimeString('es-BO', { hour: '2-digit', minute: '2-digit' })}</strong> · Responsable: <strong>@{shift.openedBy?.username || user?.username}</strong>
              </div>
            </div>

            {/* FÓRMULA OFICIAL: SALDO ANTERIOR + INGRESOS - GASTOS = SALDO CIERRE */}
            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
              {/* Saldo Anterior */}
              <div className="rounded-2xl bg-slate-50 p-4 border border-slate-200">
                <span className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Saldo Anterior
                </span>
                <span className="block text-xl font-black text-slate-800 mt-1">
                  Bs {shift.initialCash.toFixed(2)}
                </span>
                <span className="block text-[10px] text-slate-400 mt-0.5">
                  Fondo Inicial de Caja
                </span>
              </div>

              {/* Total Ingresos */}
              <div className="rounded-2xl bg-emerald-50/60 p-4 border border-emerald-200 text-emerald-900">
                <div className="flex justify-between items-start">
                  <span className="block text-[11px] font-extrabold uppercase tracking-wider">
                    (+) Total Ingresos
                  </span>
                  <span className="text-xs font-bold text-emerald-600">
                    +{((shift.totalSales || 0) + (shift.totalCashIn || 0) + (shift.totalQrIn || 0)).toFixed(2)}
                  </span>
                </div>
                <div className="mt-2 space-y-1 text-[11px] font-medium">
                  <div className="flex justify-between">
                    <span className="opacity-75">Subtotal Efectivo:</span>
                    <span className="font-bold">Bs {shift.totalCashSales.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="opacity-75">Subtotal QR:</span>
                    <span className="font-bold">Bs {shift.totalQrSales.toFixed(2)}</span>
                  </div>
                </div>
              </div>

              {/* Total Gastos */}
              <div className="rounded-2xl bg-rose-50/60 p-4 border border-rose-200 text-rose-900">
                <div className="flex justify-between items-start">
                  <span className="block text-[11px] font-extrabold uppercase tracking-wider">
                    (-) Total Gastos
                  </span>
                  <span className="text-xs font-bold text-rose-600">
                    -{((shift.totalCashOut || 0) + (shift.totalQrOut || 0)).toFixed(2)}
                  </span>
                </div>
                <div className="mt-2 space-y-1 text-[11px] font-medium">
                  <div className="flex justify-between">
                    <span className="opacity-75">Egresos Efectivo:</span>
                    <span className="font-bold">Bs {shift.totalCashOut.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="opacity-75">Egresos QR:</span>
                    <span className="font-bold">Bs {shift.totalQrOut.toFixed(2)}</span>
                  </div>
                </div>
              </div>

              {/* Saldo Esperado en Efectivo */}
              <div className="rounded-2xl bg-[#1C2627] p-4 text-white shadow-md">
                <span className="block text-[11px] font-extrabold uppercase tracking-wider text-white/70">
                  (=) Saldo Esperado (Efectivo)
                </span>
                <span className="block text-2xl font-black text-[#FDD263] mt-1">
                  Bs {shift.expectedCash.toFixed(2)}
                </span>
                <span className="block text-[10px] text-white/50 mt-0.5">
                  Fondo Inicial + Ventas Efec - Egresos
                </span>
              </div>
            </div>
          </div>

          {/* PESTAÑAS DE TRABAJO */}
          <div className="flex gap-2 overflow-x-auto border-b border-slate-200 pb-1">
            <button
              type="button"
              onClick={() => setActiveTab('pending')}
              className={`shrink-0 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-black transition flex items-center gap-1.5 ${
                activeTab === 'pending'
                  ? 'bg-[#1C2627] text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Clock3 className="h-4 w-4" /> Cuentas por Cobrar
              {pendingStays.length > 0 && (
                <span className="ml-1 rounded-full bg-[#C659A2] px-1.5 py-0.2 text-[10px] font-black text-white">
                  {pendingStays.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('movements')}
              className={`shrink-0 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-black transition flex items-center gap-1.5 ${
                activeTab === 'movements'
                  ? 'bg-[#1C2627] text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <ArrowDownRight className="h-4 w-4" /> Gastos y Caja Chica ({shift.movements.length})
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('payments')}
              className={`shrink-0 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-black transition flex items-center gap-1.5 ${
                activeTab === 'payments'
                  ? 'bg-[#1C2627] text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Receipt className="h-4 w-4" /> Cobros Realizados ({shift.payments.length})
            </button>
          </div>

          {/* CONTENIDO DE PESTAÑAS */}
          {activeTab === 'pending' && (
            <div className="space-y-4">
              {pendingStays.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center bg-white">
                  <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100">
                    <CheckCircle2 className="h-6 w-6 text-emerald-600" />
                  </div>
                  <h3 className="text-sm font-black text-slate-800">
                    No hay estadías pendientes de cobro
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Todas las mesas finalizadas han sido saldadas en caja.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {pendingStays.map((stay) => {
                    const cost = Number(stay.timeCost || 0);
                    const paid = Number(stay.paidAmount || 0);
                    const balance = stay.remainingBalance !== undefined && stay.remainingBalance !== null
                      ? Number(stay.remainingBalance)
                      : Math.max(0, cost - paid);

                    return (
                      <div
                        key={stay.id}
                        className="rounded-2xl bg-white p-5 border border-slate-200 shadow-sm flex flex-col justify-between hover:border-[#086CA2]/50 transition"
                      >
                        <div className="space-y-2.5">
                          <div className="flex justify-between items-start">
                            <div>
                              <span className="text-xs font-black text-[#086CA2] block">
                                Cliente / Grupo
                              </span>
                              <h4 className="text-base font-black text-slate-900">
                                {stay.clientName}
                              </h4>
                            </div>
                            <span className="rounded-full bg-slate-100 text-slate-700 text-[10px] font-bold px-2 py-0.5">
                              {stay.peopleCount} pers.
                            </span>
                          </div>

                          <div className="bg-slate-50 p-3 rounded-xl text-xs space-y-1">
                            <div className="flex justify-between text-slate-500">
                              <span>Permanencia:</span>
                              <span className="font-bold text-slate-700">
                                {stay.totalMinutes || 0} min
                              </span>
                            </div>
                            <div className="flex justify-between text-slate-500">
                              <span>Costo Total:</span>
                              <span className="font-bold text-slate-700">Bs {cost.toFixed(2)}</span>
                            </div>
                            {paid > 0 && (
                              <div className="flex justify-between text-emerald-700">
                                <span>Abonado:</span>
                                <span className="font-bold">Bs {paid.toFixed(2)}</span>
                              </div>
                            )}
                            <div className="border-t border-slate-200 pt-1 flex justify-between font-black text-sm text-slate-900">
                              <span>Saldo a Pagar:</span>
                              <span className="text-[#C659A2]">Bs {balance.toFixed(2)}</span>
                            </div>
                          </div>
                        </div>

                        <button
                          onClick={() => setSelectedStayToPay(stay)}
                          className="mt-4 w-full rounded-xl bg-[#C659A2] hover:bg-[#A84386] text-white py-2.5 text-xs font-black transition shadow-sm flex items-center justify-center gap-1.5"
                        >
                          <Banknote className="h-4 w-4" /> Cobrar Cuenta
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === 'movements' && (
            <div className="rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/50 p-4">
                <h3 className="text-xs font-black uppercase text-slate-700 tracking-wider">
                  Detalle de Gastos e Ingresos de Caja Chica
                </h3>
                <button
                  type="button"
                  onClick={() => setIsMovementModalOpen(true)}
                  className="rounded-lg bg-[#086CA2] px-3 py-1.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#06537D]"
                >
                  + Nuevo Registro
                </button>
              </div>

              {shift.movements.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  No hay egresos ni ingresos registrados en este turno.
                </div>
              ) : (
                <>
                  {/* Lista para celular */}
                  <div className="divide-y divide-slate-100 md:hidden">
                    {shift.movements.map((m) => (
                      <div key={m.id} className="flex items-start justify-between gap-3 p-4">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[10px] font-black uppercase ${
                                m.type === 'EGRESO'
                                  ? 'border-rose-200 bg-rose-50 text-rose-700'
                                  : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                              }`}
                            >
                              {m.type}
                            </span>
                            <span className="text-[11px] text-slate-500">
                              {new Date(m.createdAt).toLocaleTimeString('es-BO', { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>
                          <p className="mt-1.5 text-xs font-bold text-slate-800">{m.reason}</p>
                        </div>
                        <span
                          className={`shrink-0 text-sm font-black ${
                            m.type === 'EGRESO' ? 'text-rose-600' : 'text-emerald-600'
                          }`}
                        >
                          {m.type === 'EGRESO' ? '-' : '+'} Bs {Number(m.amount).toFixed(2)}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Tabla para tableta y escritorio */}
                  <div className="hidden overflow-x-auto md:block">
                  <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100/70 text-slate-600 font-bold uppercase text-[10px]">
                    <tr>
                      <th className="py-2.5 px-4">Hora</th>
                      <th className="py-2.5 px-4">Tipo</th>
                      <th className="py-2.5 px-4">Concepto / Motivo</th>
                      <th className="py-2.5 px-4 text-center">Medio</th>
                      <th className="py-2.5 px-4 text-right">Monto</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium">
                    {shift.movements.map((m) => (
                      <tr key={m.id} className="hover:bg-slate-50/70 transition">
                        <td className="py-2 px-4 text-slate-500">
                          {new Date(m.createdAt).toLocaleTimeString('es-BO', { hour: '2-digit', minute: '2-digit' })}
                        </td>
                        <td className="py-2 px-4">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                              m.type === 'EGRESO'
                                ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            }`}
                          >
                            {m.type}
                          </span>
                        </td>
                        <td className="py-2 px-4 font-bold text-slate-800">{m.reason}</td>
                        <td className="py-2 px-4 text-center">
                          <span className="font-bold text-slate-600 text-[11px]">
                            {m.method || 'EFECTIVO'}
                          </span>
                        </td>
                        <td className="py-2 px-4 text-right font-black">
                          <span className={m.type === 'EGRESO' ? 'text-rose-600' : 'text-emerald-600'}>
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

          {activeTab === 'payments' && (
            <div className="rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden">
              <div className="p-4 border-b border-slate-100 bg-slate-50/50">
                <h3 className="text-xs font-black uppercase text-slate-700 tracking-wider">
                  Cobros de Estadías Realizados en el Turno
                </h3>
              </div>

              {shift.payments.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  Aún no se han registrado cobros en este turno.
                </div>
              ) : (
                <>
                  {/* Lista para celular */}
                  <div className="divide-y divide-slate-100 md:hidden">
                    {shift.payments.map((p) => (
                      <div key={p.id} className="flex items-start justify-between gap-3 p-4">
                        <div className="min-w-0">
                          <span className="block truncate text-xs font-bold text-slate-800">
                            {p.stay?.clientName || 'Cliente'}
                          </span>
                          <span className="mt-0.5 block text-[11px] text-slate-400">
                            {new Date(p.createdAt).toLocaleTimeString('es-BO', { hour: '2-digit', minute: '2-digit' })}
                            {p.stay?.table ? ` · Mesa ${p.stay.table.number}` : ''}
                          </span>
                        </div>
                        <div className="shrink-0 text-right">
                          <span className="block text-sm font-black text-slate-900">
                            Bs {Number(p.amount).toFixed(2)}
                          </span>
                          <span className="mt-0.5 inline-block rounded-full bg-[#086CA2]/10 px-2 py-0.5 text-[10px] font-black uppercase text-[#086CA2]">
                            {p.method}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Tabla para tableta y escritorio */}
                  <div className="hidden overflow-x-auto md:block">
                  <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100/70 text-slate-600 font-bold uppercase text-[10px]">
                    <tr>
                      <th className="py-2.5 px-4">Hora</th>
                      <th className="py-2.5 px-4">Mesa / Cliente</th>
                      <th className="py-2.5 px-4 text-center">Método</th>
                      <th className="py-2.5 px-4 text-right">Monto Cobrado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium">
                    {shift.payments.map((p) => (
                      <tr key={p.id} className="hover:bg-slate-50/70 transition">
                        <td className="py-2 px-4 text-slate-500">
                          {new Date(p.createdAt).toLocaleTimeString('es-BO', { hour: '2-digit', minute: '2-digit' })}
                        </td>
                        <td className="py-2 px-4">
                          <span className="font-bold text-slate-800 block">
                            {p.stay?.clientName || 'Cliente'}
                          </span>
                          {p.stay?.table && (
                            <span className="text-[11px] text-slate-400">
                              Mesa {p.stay.table.number} ({p.stay.table.name})
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-4 text-center">
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-[#086CA2]/10 text-[#086CA2]">
                            {p.method}
                          </span>
                        </td>
                        <td className="py-2 px-4 text-right font-black text-slate-900">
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

      {/* MODAL DE MOVIMIENTOS DE CAJA CHICA */}
      {shift && (
        <MovementModal
          shiftId={shift.id}
          isOpen={isMovementModalOpen}
          onClose={() => setIsMovementModalOpen(false)}
          onSuccess={loadData}
          apiFetch={apiFetch}
        />
      )}

      {/* MODAL DE ARQUEO Y CIERRE DE TURNO */}
      {shift && (
        <CashCountModal
          shift={shift}
          isOpen={isCashCountModalOpen}
          onClose={() => setIsCashCountModalOpen(false)}
          onSuccess={loadData}
          apiFetch={apiFetch}
        />
      )}

      {/* MODAL DE COBRO DE CUENTA */}
      {selectedStayToPay && (
        <PaymentModal
          stay={selectedStayToPay}
          isOpen={!!selectedStayToPay}
          onClose={() => setSelectedStayToPay(null)}
          onSuccess={loadData}
          apiFetch={apiFetch}
        />
      )}
    </div>
  );
}
