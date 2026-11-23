'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowDownRight,
  CheckCircle2,
  ClipboardList,
  Clock3,
  History,
  Plus,
  Receipt,
  Search,
  ShoppingBag,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from '@/components/auth-provider';
import { apiFetch } from '@/lib/api';
import { getErrorMessage } from '@/lib/errors';
import { EditableCashMovement, MovementModal } from '@/components/cash/movement-modal';
import { CashCountModal } from '@/components/cash/cash-count-modal';
import { PaymentModal, PendingStay } from '@/components/cash/payment-modal';
import { RegisterGroupModal, CheckInForm } from '@/components/stays/register-group-modal';
import { RegisterExternalSaleModal, ExternalSaleForm } from '@/components/cash/register-external-sale-modal';
import type { PricingSchemeModel } from '@/lib/stay-pricing';
import type { ShiftPaymentItem } from '@/components/cash/tipos-cobro';
import type { CurrentShiftData, OpeningSuggestion, ShiftHistoryItem } from '@/components/cash/tipos-turno';
import { getPaymentGroupLabel } from '@/components/cash/formato-hora';
import { formatBoliviaTime, getGroupLabel, isExternalSale } from '@/lib/hora-estadia';
import { ModalComprobantePago } from '@/components/cash/modal-comprobante-pago';
import { ModalHistorialCierres } from '@/components/cash/modal-historial-cierres';
import type { CashDistribution } from '@/components/cash/importes-por-medio';
import { ModalCorregirMedioPago } from '@/components/cash/modal-corregir-medio-pago';
import { FormularioAperturaTurno } from '@/components/cash/formulario-apertura-turno';
import { ResumenTurno } from '@/components/cash/resumen-turno';
import { PestanaMovimientos } from '@/components/cash/pestana-movimientos';
import { PestanaCobros } from '@/components/cash/pestana-cobros';
import { TarjetaVentaExterna } from '@/components/cash/tarjeta-venta-externa';
import { TarjetaEstadiaPendiente } from '@/components/cash/tarjeta-estadia-pendiente';

const createRegisterGroupForm = (): CheckInForm => ({
  peopleCount: 1,
  usesTv: false,
  notes: '',
});

export default function CashDashboardPage() {
  const { user, hasRole } = useAuth();
  const router = useRouter();
  const isAdministrator = hasRole('ADMINISTRADOR');

  const [shift, setShift] = useState<CurrentShiftData | null>(null);
  const [pendingStays, setPendingStays] = useState<PendingStay[]>([]);
  const [activeStayCount, setActiveStayCount] = useState(0);
  const [activePricingScheme, setActivePricingScheme] = useState<PricingSchemeModel | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [activeTab, setActiveTab] = useState<'pending' | 'movements' | 'payments'>('pending');

  // Cronómetro local en tiempo real (1 segundo)
  useEffect(() => {
    const actualizarReloj = () => setCurrentTime(Date.now());
    actualizarReloj();
    const timer = setInterval(actualizarReloj, 1000);
    return () => clearInterval(timer);
  }, []);

  // Buscador por hora e identificador de grupo
  const [searchQuery, setSearchQuery] = useState('');
  const [paymentSearchQuery, setPaymentSearchQuery] = useState('');
  const [adminPayments, setAdminPayments] = useState<ShiftPaymentItem[]>([]);
  const [adminPaymentDate, setAdminPaymentDate] = useState('');
  const [adminPaymentShift, setAdminPaymentShift] = useState<'TODOS' | 'MANANA' | 'TARDE'>('TODOS');
  const [isLoadingAdminPayments, setIsLoadingAdminPayments] = useState(false);

  // Estado para movimientos filtrados (admin puede filtrar por fecha/turno)
  const [adminMovementDate, setAdminMovementDate] = useState('');
  const [adminMovementShift, setAdminMovementShift] = useState<'TODOS' | 'MANANA' | 'TARDE'>('TODOS');
  const [movementsList, setMovementsList] = useState<CurrentShiftData['movements']>([]);
  const [isLoadingMovements, setIsLoadingMovements] = useState(false);

  // Estado para eliminación de estadía (solo admin)
  const [stayToDelete, setStayToDelete] = useState<PendingStay | null>(null);
  const [isDeletingStay, setIsDeletingStay] = useState(false);
  const [deleteStayError, setDeleteStayError] = useState<string | null>(null);

  // Filtrado de grupos pendientes por hora (identificador principal de sala)
  const filteredPendingStays = useMemo(() => {
    // Excluir grupos que ya estén totalmente saldados sin cobro pendiente
    const activeList = pendingStays.filter((stay) => {
      if (stay.paymentStatus === 'PAGADO') return false;
      // Las ventas externas siempre se muestran mientras no estén pagadas
      const isExternal = isExternalSale(stay);
      if (isExternal) return true;
      const unpaidMembers = (stay.members || []).filter((m) => m.paymentStatus !== 'PAGADO');
      const unpaidOrders = (stay.additionalOrders || []).filter((o) => !o.isPaid);
      if (unpaidMembers.length === 0 && unpaidOrders.length === 0 && (stay.remainingBalance ?? 0) <= 0) {
        return false;
      }
      return true;
    });

    const q = searchQuery.trim().toLowerCase();
    if (!q) return activeList;

    return activeList.filter((stay) => {
      const time = formatBoliviaTime(stay.startTime, '');
      if (time && time.replace(/^0/, '').includes(q)) return true;
      if (getGroupLabel(stay).toLowerCase().includes(q)) return true;

      // Nombre de algún integrante del grupo
      if (stay.members && stay.members.some((m) => m.name.toLowerCase().includes(q))) {
        return true;
      }

      return false;
    });
  }, [pendingStays, searchQuery]);

  // Filtrado de cobros realizados por hora o número de recibo
  // Tanto admin como cajero usan adminPayments (el backend restringe cajeros a hoy)
  const filteredPayments = useMemo(() => {
    const q = paymentSearchQuery.trim().toLowerCase();
    const payments = adminPayments.length > 0 || activeTab === 'payments' ? adminPayments : (shift?.payments || []);
    if (!q) return payments;

    return payments.filter((p) => {
      const timeStr = getPaymentGroupLabel(p).toLowerCase();
      const endStr = formatBoliviaTime(p.endTime || p.createdAt).toLowerCase();
      if (timeStr.includes(q) || endStr.includes(q)) return true;
      if (p.paymentNumber && String(p.paymentNumber).includes(q)) return true;
      if (p.notes && p.notes.toLowerCase().includes(q)) return true;
      return false;
    });
  }, [shift?.payments, adminPayments, activeTab, paymentSearchQuery]);

  const displayedPayments = adminPayments.length > 0 || activeTab === 'payments' ? adminPayments : (shift?.payments || []);
  const canCorrectPaymentMethod = (payment: ShiftPaymentItem) =>
    (['EFECTIVO', 'QR', 'MIXTO'].includes(payment.method)) &&
    !!shift?.payments.some((currentPayment) => currentPayment.id === payment.id);

  // Modales
  const [isMovementModalOpen, setIsMovementModalOpen] = useState(false);
  const [movementToEdit, setMovementToEdit] = useState<EditableCashMovement | null>(null);
  const [isCashCountModalOpen, setIsCashCountModalOpen] = useState(false);
  const [isEditingInitialCash, setIsEditingInitialCash] = useState(false);
  const [initialCashEditInput, setInitialCashEditInput] = useState('');
  const [isSavingInitialCash, setIsSavingInitialCash] = useState(false);
  const [selectedStayToPay, setSelectedStayToPay] = useState<PendingStay | null>(null);

  // Comprobante / recibo en pestaña de cobros
  const [receiptModalPayment, setReceiptModalPayment] = useState<ShiftPaymentItem | null>(null);
  const [paymentCorrectionError, setPaymentCorrectionError] = useState<string | null>(null);
  const [paymentMethodCorrection, setPaymentMethodCorrection] = useState<ShiftPaymentItem | null>(null);
  const [isCorrectingPaymentMethod, setIsCorrectingPaymentMethod] = useState(false);

  // Registro de nuevo grupo directamente desde Caja
  const [isRegisterGroupOpen, setIsRegisterGroupOpen] = useState(false);
  const [isRegisteringGroup, setIsRegisteringGroup] = useState(false);
  const [registerForm, setRegisterForm] = useState<CheckInForm>(createRegisterGroupForm);

  // Registro de venta externa (sin permanencia en sala)
  const [isExternalSaleOpen, setIsExternalSaleOpen] = useState(false);
  const [isRegisteringExternalSale, setIsRegisteringExternalSale] = useState(false);
  const [externalSaleForm, setExternalSaleForm] = useState<ExternalSaleForm>({ clientName: '', notes: '' });

  // Selección de integrantes específicos por grupo para cobro
  const [selectedMembersByStay, setSelectedMembersByStay] = useState<Record<string, string[]>>({});

  // Toggle de selección de miembro (cualquier integrante que no haya pagado puede seleccionarse)
  const toggleMemberSelection = (stayId: string, memberId: string) => {
    const currentStay = pendingStays.find((s) => s.id === stayId);
    const member = currentStay?.members?.find((m) => m.id === memberId);
    if (!member || member.paymentStatus === 'PAGADO') {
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

  // Seleccionar o deseleccionar todos los integrantes no pagados del grupo
  const selectAllUnpaidMembers = (stay: PendingStay) => {
    const unpaid = (stay.members || [])
      .filter((m) => m.paymentStatus !== 'PAGADO')
      .map((m) => m.id);

    setSelectedMembersByStay((prev) => {
      const current = prev[stay.id] || [];
      const isAllSelected =
        unpaid.length > 0 &&
        unpaid.every((id) => current.includes(id)) &&
        current.length >= unpaid.length;

      return {
        ...prev,
        [stay.id]: isAllSelected ? [] : unpaid,
      };
    });
  };

  // Cobro unificado: Abrir modal de cobro calculando el tiempo hasta este momento (sin detener integrantes hasta confirmar el pago)
  const handlePaySelected = (stay: PendingStay) => {
    const selectedMemberIds = selectedMembersByStay[stay.id] || [];
    const unpaidMembers = (stay.members || []).filter((m) => m.paymentStatus !== 'PAGADO');
    const unpaidProducts = (stay.additionalOrders || []).filter((o) => !o.isPaid);
    const hasRemainingCharges = unpaidProducts.length > 0 || (stay.pendingTvFee ?? 0) > 0;
    if (selectedMemberIds.length === 0 && (unpaidMembers.length > 0 || !hasRemainingCharges)) return;

    try {
      setErrorMsg(null);

      // Determinar si están seleccionados todos los impagos del grupo
      const isAllUnpaidSelected = unpaidMembers.every((m) => selectedMemberIds.includes(m.id));

      const now = new Date();
      const membersList = (stay.members || []).filter((m) => selectedMemberIds.includes(m.id));
      const externalSale = isExternalSale(stay);

      setSelectedStayToPay({
        id: stay.id,
        stayId: stay.id,
        clientName: getGroupLabel(stay),
        peopleCount: membersList.length,
        totalMinutes: stay.totalMinutes,
        isExternalSale: externalSale,
        notes: stay.notes,
        stayMemberIds: selectedMemberIds,
        selectedMembersList: membersList.map((m) => {
          const minutes =
            m.status === 'FINALIZADO' && m.totalMinutes
              ? m.totalMinutes
              : Math.max(1, Math.ceil((now.getTime() - new Date(m.startTime).getTime()) / 60000));
          return {
            id: m.id,
            name: m.name,
            totalMinutes: externalSale ? 0 : minutes,
            timeCost: m.timeCost,
            status: m.status,
          };
        }),
        additionalOrders: stay.additionalOrders,
        pendingTvFee: stay.pendingTvFee,
        selectedOrderItemsList: isAllUnpaidSelected ? unpaidProducts : [],
        selectedOrderItemIds: isAllUnpaidSelected ? unpaidProducts.map((p) => p.id) : [],
        isFullGroup: isAllUnpaidSelected,
      });
    } catch (err) {
      setErrorMsg(getErrorMessage(err, 'Error al abrir el cobro de las personas seleccionadas'));
    }
  };

  // Cobro específico de Venta Externa (sin cálculo de permanencia en sala)
  const handlePayExternalSale = (stay: PendingStay) => {
    try {
      setErrorMsg(null);
      const unpaidProducts = (stay.additionalOrders || []).filter((o) => !o.isPaid);
      const memberIds = (stay.members || []).map((m) => m.id);

      setSelectedStayToPay({
        id: stay.id,
        stayId: stay.id,
        clientName: getGroupLabel(stay),
        peopleCount: 1,
        totalMinutes: stay.totalMinutes || 0,
        isExternalSale: true,
        notes: stay.notes,
        stayMemberIds: memberIds,
        selectedMembersList: (stay.members || []).map((m) => ({
          id: m.id,
          name: m.name,
          totalMinutes: 0,
          status: m.status,
        })),
        additionalOrders: stay.additionalOrders,
        selectedOrderItemsList: unpaidProducts,
        selectedOrderItemIds: unpaidProducts.map((p) => p.id),
        isFullGroup: true,
      });
    } catch (err) {
      setErrorMsg(getErrorMessage(err, 'Error al abrir cobro de venta externa'));
    }
  };

  // Registro de grupo sin iniciar el reloj; el siguiente paso es elegir pedidos.
  const handleCreateGroupFromCash = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setIsRegisteringGroup(true);
      const createdStay = await apiFetch<{ id: string }>('/stays', {
        method: 'POST',
        body: JSON.stringify({
          peopleCount: Number(registerForm.peopleCount),
          usesTv: registerForm.usesTv,
          requestedHours: 1,
          notes: registerForm.notes?.trim() || undefined,
        }),
      });

      setIsRegisterGroupOpen(false);
      setRegisterForm(createRegisterGroupForm());

      // Redirigir directamente al pedido del grupo
      if (createdStay?.id) {
        router.push(`/dashboard/orders?stayId=${createdStay.id}`);
      } else {
        router.push('/dashboard/orders');
      }
    } catch (err) {
      setErrorMsg(getErrorMessage(err, 'Error al registrar grupo'));
    } finally {
      setIsRegisteringGroup(false);
    }
  };

  // Registro de Venta Externa directamente desde Caja
  const handleCreateExternalSale = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setIsRegisteringExternalSale(true);
      const createdStay = await apiFetch<{ id: string }>('/stays', {
        method: 'POST',
        body: JSON.stringify({
          clientName: externalSaleForm.clientName?.trim() || undefined,
          peopleCount: 1,
          requestedHours: 0,
          notes: externalSaleForm.notes.trim() || undefined,
        }),
      });

      setIsExternalSaleOpen(false);
      setExternalSaleForm({ clientName: '', notes: '' });

      // Redirigir directamente al pedido de la venta externa
      if (createdStay?.id) {
        router.push(`/dashboard/orders?stayId=${createdStay.id}`);
      } else {
        router.push('/dashboard/orders');
      }
    } catch (err) {
      setErrorMsg(getErrorMessage(err, 'Error al registrar venta externa'));
    } finally {
      setIsRegisteringExternalSale(false);
    }
  };

  // Formulario apertura de turno
  const [openShiftType, setOpenShiftType] = useState<'MANANA' | 'TARDE'>('MANANA');
  const [initialCashInput, setInitialCashInput] = useState('0.00');
  const [openNotes, setOpenNotes] = useState('');
  const [isOpening, setIsOpening] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [openingSuggestion, setOpeningSuggestion] = useState<OpeningSuggestion | null>(null);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [shiftHistory, setShiftHistory] = useState<ShiftHistoryItem[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);

  const loadData = useCallback(async () => {
    try {
      setIsLoading(true);
      setErrorMsg(null);
      const [shiftData, pendingData, activeStays, activeScheme, suggestion] = await Promise.all([
        apiFetch<CurrentShiftData | null>('/cash/current'),
        apiFetch<PendingStay[]>('/payments/pending'),
        // El contador es complementario: una falla aislada no debe impedir
        // cargar el turno ni los cobros.
        apiFetch<unknown[]>('/stays/active').catch(() => []),
        apiFetch<PricingSchemeModel | null>('/settings/pricing/active').catch(() => null),
        apiFetch<OpeningSuggestion>('/cash/opening-suggestion').catch(() => null),
      ]);
      setShift(shiftData);
      setOpeningSuggestion(suggestion);
      // Al terminar un cierre ya no existe un turno abierto: el efectivo que
      // quedó en caja pasa a ser el fondo inicial real del siguiente turno.
      // No se conserva un valor previo del formulario porque podría pertenecer
      // a un cierre anterior y abrir la caja con un monto incorrecto.
      if (!shiftData && suggestion?.cashCarryover !== undefined) {
        setInitialCashInput(suggestion.cashCarryover.toFixed(2));
      }
      setActiveStayCount(activeStays.length);
      const validPending = (pendingData || []).filter((s) => {
        if (s.paymentStatus === 'PAGADO') return false;
        const unpaidMembers = (s.members || []).filter((m) => m.paymentStatus !== 'PAGADO');
        const unpaidOrders = (s.additionalOrders || []).filter((o) => !o.isPaid);
        if (unpaidMembers.length === 0 && unpaidOrders.length === 0 && (s.remainingBalance ?? 0) <= 0) {
          return false;
        }
        return true;
      });
      setPendingStays(validPending);
      if (activeScheme) {
        setActivePricingScheme(activeScheme);
      }
    } catch (err) {
      setErrorMsg(getErrorMessage(err, 'Error al cargar los datos de caja'));
    } finally {
      setIsLoading(false);
    }
  }, []);

  const handleOpenHistory = async () => {
    try {
      setIsLoadingHistory(true);
      setIsHistoryOpen(true);
      const data = await apiFetch<{ shifts: ShiftHistoryItem[] }>('/cash/history?limit=50');
      setShiftHistory(data.shifts || []);
    } catch (err) {
      setErrorMsg(getErrorMessage(err, 'No se pudo cargar el histórico de cierres'));
      setIsHistoryOpen(false);
    } finally {
      setIsLoadingHistory(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (activeTab !== 'payments') return;

    const loadPayments = async () => {
      try {
        setIsLoadingAdminPayments(true);
        const params = new URLSearchParams({ limit: '100' });
        if (isAdministrator) {
          if (adminPaymentDate) params.set('date', adminPaymentDate);
          if (adminPaymentShift !== 'TODOS') params.set('shiftType', adminPaymentShift);
        }
        const data = await apiFetch<{ payments: ShiftPaymentItem[] }>(`/payments/history?${params.toString()}`);
        setAdminPayments(data.payments || []);
      } catch (err) {
        setErrorMsg(getErrorMessage(err, 'No se pudo cargar el historial de cobros'));
        setAdminPayments([]);
      } finally {
        setIsLoadingAdminPayments(false);
      }
    };

    loadPayments();
  }, [activeTab, adminPaymentDate, adminPaymentShift, isAdministrator]);

  useEffect(() => {
    if (activeTab !== 'movements') return;

    const loadMovements = async () => {
      try {
        setIsLoadingMovements(true);
        const params = new URLSearchParams({ limit: '200' });
        if (isAdministrator) {
          if (adminMovementDate) params.set('date', adminMovementDate);
          if (adminMovementShift !== 'TODOS') params.set('shiftType', adminMovementShift);
        }
        const data = await apiFetch<{ movements: CurrentShiftData['movements'] }>(`/cash/movements/history?${params.toString()}`);
        setMovementsList(data.movements || []);
      } catch {
        // Si falla, mostrar los movimientos del turno actual como fallback
        setMovementsList(shift?.movements || []);
      } finally {
        setIsLoadingMovements(false);
      }
    };

    loadMovements();
  }, [activeTab, adminMovementDate, adminMovementShift, isAdministrator, shift]);

  const handleDeleteStay = async () => {
    if (!stayToDelete) return;
    try {
      setIsDeletingStay(true);
      setDeleteStayError(null);
      await apiFetch(`/stays/${stayToDelete.id}`, { method: 'DELETE' });
      setStayToDelete(null);
      await loadData();
    } catch (err) {
      setDeleteStayError(getErrorMessage(err, 'No se pudo eliminar la estadía'));
    } finally {
      setIsDeletingStay(false);
    }
  };

  const handleCorrectPaymentMethod = async (distribution: CashDistribution) => {
    if (!paymentMethodCorrection || isCorrectingPaymentMethod) return;
    try {
      setIsCorrectingPaymentMethod(true);
      setPaymentCorrectionError(null);
      const corrected = await apiFetch<Partial<ShiftPaymentItem>>(`/payments/${paymentMethodCorrection.id}/method`, {
        method: 'PATCH',
        body: JSON.stringify(distribution),
      });
      setAdminPayments((payments) => payments.map((payment) =>
        payment.id === paymentMethodCorrection.id ? { ...payment, ...corrected } : payment,
      ));
      setPaymentMethodCorrection(null);
      await loadData();
    } catch (err) {
      setPaymentCorrectionError(getErrorMessage(err, 'No se pudo corregir el cobro'));
    } finally {
      setIsCorrectingPaymentMethod(false);
    }
  };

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
    } catch (err) {
      setErrorMsg(getErrorMessage(err, 'Error al iniciar el turno'));
    } finally {
      setIsOpening(false);
    }
  };

  const startEditingInitialCash = () => {
    if (!shift) return;
    setInitialCashEditInput(shift.initialCash.toFixed(2));
    setIsEditingInitialCash(true);
  };

  const saveInitialCash = async () => {
    if (!shift) return;
    const initialCash = Number(initialCashEditInput);
    if (!Number.isFinite(initialCash) || initialCash < 0) {
      setErrorMsg('El saldo anterior debe ser un monto válido igual o mayor a cero');
      return;
    }

    try {
      setIsSavingInitialCash(true);
      await apiFetch(`/cash/${shift.id}/initial-cash`, {
        method: 'PATCH',
        body: JSON.stringify({ initialCash }),
      });
      setIsEditingInitialCash(false);
      await loadData();
    } catch (err) {
      setErrorMsg(getErrorMessage(err, 'No se pudo modificar el saldo anterior'));
    } finally {
      setIsSavingInitialCash(false);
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
  const totalCashIngresos = shift ? shift.totalCashSales + shift.totalCashIn : 0;
  const totalQrIngresos = shift ? shift.totalQrSales + shift.totalQrIn : 0;
  const totalCashBalance = shift?.expectedCash ?? 0;
  const totalQrBalance = shift
    ? (shift.qrBalance ?? totalQrIngresos - shift.totalQrOut)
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
          </div>
        </div>

        {shift && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => {
                setRegisterForm(createRegisterGroupForm());
                setIsRegisterGroupOpen(true);
              }}
              className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#0387C0] to-[#7c5cff] px-3.5 py-2 text-xs font-black text-white shadow-md transition hover:brightness-110 active:scale-95"
            >
              <Plus className="h-4 w-4" /> Registrar Grupo
            </button>
            <button
              type="button"
              onClick={() => {
                setExternalSaleForm({ clientName: '', notes: '' });
                setIsExternalSaleOpen(true);
              }}
              className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-500 px-3.5 py-2 text-xs font-black text-white shadow-md transition hover:brightness-110 active:scale-95"
            >
              <ShoppingBag className="h-4 w-4" /> Venta Externa
            </button>
            {hasRole('ADMINISTRADOR') && (
              <button
                type="button"
                onClick={handleOpenHistory}
                className="flex items-center gap-1.5 rounded-xl border border-[#fbbf24]/25 bg-[#fbbf24]/10 px-3.5 py-2 text-xs font-bold text-[#fcd34d] transition hover:bg-[#fbbf24]/20"
              >
                <History className="h-4 w-4" /> Historial de cierres
              </button>
            )}
            <button
              onClick={() => {
                setMovementToEdit(null);
                setIsMovementModalOpen(true);
              }}
              className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#111a2e]/80 px-3.5 py-2 text-xs font-bold text-slate-300 transition hover:bg-white/5"
            >
              <ArrowDownRight className="h-4 w-4" /> Ingresos y Egresos
            </button>
            <button
              onClick={() => setIsCashCountModalOpen(true)}
              className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#C659A2] via-[#7c5cff] to-[#0387C0] px-4 py-2 text-xs font-black text-white shadow-md transition hover:opacity-90"
            >
              <ClipboardList className="h-4 w-4" /> Arqueo y Cierre
            </button>
          </div>
        )}
        {!shift && hasRole('ADMINISTRADOR') && (
          <button
            type="button"
            onClick={handleOpenHistory}
            className="flex items-center gap-1.5 self-start rounded-xl border border-[#fbbf24]/25 bg-[#fbbf24]/10 px-3.5 py-2 text-xs font-bold text-[#fcd34d] transition hover:bg-[#fbbf24]/20 sm:self-auto"
          >
            <History className="h-4 w-4" /> Historial de cierres
          </button>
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
        <FormularioAperturaTurno
          openShiftType={openShiftType}
          setOpenShiftType={setOpenShiftType}
          initialCashInput={initialCashInput}
          setInitialCashInput={setInitialCashInput}
          openNotes={openNotes}
          setOpenNotes={setOpenNotes}
          isOpening={isOpening}
          openingSuggestion={openingSuggestion}
          handleOpenShift={handleOpenShift}
        />
      ) : (
        /* ══════════════════════════════════════════════════════════
            CASO 2 – TURNO ABIERTO
        ═══════════════════════════════════════════════════════════ */
        <div className="space-y-6">

          {/* ── Turno header card ── */}
          <ResumenTurno
            shift={shift}
            username={user?.username}
            activeStayCount={activeStayCount}
            isEditingInitialCash={isEditingInitialCash}
            initialCashEditInput={initialCashEditInput}
            setInitialCashEditInput={setInitialCashEditInput}
            onCancelEdit={() => setIsEditingInitialCash(false)}
            isSavingInitialCash={isSavingInitialCash}
            startEditingInitialCash={startEditingInitialCash}
            saveInitialCash={saveInitialCash}
            totalCashBalance={totalCashBalance}
            totalQrBalance={totalQrBalance}
            totalCashIngresos={totalCashIngresos}
            totalQrIngresos={totalQrIngresos}
          />

          {/* ── Tabs ── */}
          <div className="flex gap-1.5 overflow-x-auto rounded-2xl border border-white/8 bg-[#111a2e]/90 p-1.5">
            {(
              [
                { id: 'pending', icon: Clock3, label: 'Estadías en Curso y Cobros', count: pendingStays.length },
                { id: 'movements', icon: ArrowDownRight, label: 'Ingresos y Egresos', count: shift.movements.length },
                { id: 'payments', icon: Receipt, label: 'Cobros Realizados', count: shift.payments.length },
              ] as const
            ).map(({ id, icon: Icon, label, count }) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-black transition ${activeTab === id
                  ? 'bg-gradient-to-r from-[#7c5cff] to-[#C659A2] text-white shadow-md'
                  : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'
                  }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
                {count > 0 && (
                  <span
                    className={`ml-0.5 rounded-full px-1.5 py-px text-[10px] font-black ${activeTab === id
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
                <>
                  {/* Barra de Búsqueda por Hora / Identificador de Grupo */}
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 rounded-2xl border border-white/8 bg-[#111a2e]/90 p-3 sm:px-4 shadow-sm">
                    <div className="relative flex-1">
                      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Buscar grupo por hora (ej. 14:30), cliente o integrante..."
                        className="w-full rounded-xl border border-white/10 bg-[#09101c] py-2.5 pl-10 pr-9 text-xs sm:text-sm text-white placeholder-slate-500 font-medium focus:border-[#7c5cff] focus:outline-none focus:ring-1 focus:ring-[#7c5cff] transition"
                      />
                      {searchQuery && (
                        <button
                          type="button"
                          onClick={() => setSearchQuery('')}
                          aria-label="Limpiar búsqueda"
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white transition p-1"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      )}
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-2 text-xs text-slate-400 shrink-0">
                      <span className="font-mono font-bold text-slate-200">
                        {filteredPendingStays.length} de {pendingStays.length}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        {pendingStays.length === 1 ? 'grupo activo' : 'grupos activos'}
                      </span>
                    </div>
                  </div>

                  {/* Estado si la búsqueda no arroja resultados */}
                  {filteredPendingStays.length === 0 ? (
                    <div className="flex flex-col items-center justify-center gap-3 rounded-[1.6rem] border border-white/8 bg-[#111a2e]/90 py-12 px-4 text-center">
                      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#7c5cff]/10 text-[#a78bfa]">
                        <Clock3 className="h-6 w-6" />
                      </div>
                      <div>
                        <h3 className="text-sm font-black text-white">
                          No se encontró ningún grupo para &ldquo;{searchQuery}&rdquo;
                        </h3>
                        <p className="mt-1 text-xs text-slate-400 max-w-sm">
                          Verifica la hora ingresada (ej. 14:30) o busca por el nombre de un integrante.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-xs font-bold text-slate-300 hover:bg-white/10 hover:text-white transition"
                      >
                        Ver todos los grupos ({pendingStays.length})
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
                      {filteredPendingStays.map((stay) => {
                        const isExternal = isExternalSale(stay);

                        if (isExternal) {
                          return (
                            <TarjetaVentaExterna
                              key={stay.id}
                              stay={stay}
                              onPay={handlePayExternalSale}
                              isAdministrator={isAdministrator}
                              onDeleteStay={setStayToDelete}
                            />
                          );
                        }

                        return (
                          <TarjetaEstadiaPendiente
                            key={stay.id}
                            stay={stay}
                            currentTime={currentTime}
                            activePricingScheme={activePricingScheme}
                            selectedForStay={selectedMembersByStay[stay.id] || []}
                            toggleMemberSelection={toggleMemberSelection}
                            selectAllUnpaidMembers={selectAllUnpaidMembers}
                            handlePaySelected={handlePaySelected}
                            isAdministrator={isAdministrator}
                            onDeleteStay={setStayToDelete}
                          />
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* ══════════════════════════════════
              TAB: INGRESOS Y EGRESOS
          ══════════════════════════════════ */}
          {activeTab === 'movements' && (
            <PestanaMovimientos
              movements={movementsList.length > 0 || (adminMovementDate || adminMovementShift !== 'TODOS') ? movementsList : (shift.movements || [])}
              onNew={() => {
                setMovementToEdit(null);
                setIsMovementModalOpen(true);
              }}
              onEdit={(movement) => {
                if (shift.movements.some(({ id }) => id === movement.id)) {
                  setMovementToEdit(movement);
                } else {
                  setErrorMsg('Solo se pueden corregir movimientos del turno abierto.');
                }
              }}
              isAdministrator={isAdministrator}
              movementDate={adminMovementDate}
              setMovementDate={setAdminMovementDate}
              movementShift={adminMovementShift}
              setMovementShift={setAdminMovementShift}
              isLoadingMovements={isLoadingMovements}
            />
          )}

          {/* ══════════════════════════════════
              TAB: COBROS REALIZADOS
          ══════════════════════════════════ */}
          {activeTab === 'payments' && (
            <PestanaCobros
              isAdministrator={isAdministrator}
              paymentSearchQuery={paymentSearchQuery}
              setPaymentSearchQuery={setPaymentSearchQuery}
              adminPaymentDate={adminPaymentDate}
              setAdminPaymentDate={setAdminPaymentDate}
              adminPaymentShift={adminPaymentShift}
              setAdminPaymentShift={setAdminPaymentShift}
              isLoadingAdminPayments={isLoadingAdminPayments}
              filteredPayments={filteredPayments}
              displayedPayments={displayedPayments}
              canCorrectPaymentMethod={canCorrectPaymentMethod}
              onReceipt={setReceiptModalPayment}
              onCorrect={(payment) => { setPaymentCorrectionError(null); setPaymentMethodCorrection(payment); }}
            />
          )}
        </div>
      )}

      {/* ── Modals ── */}
      {shift && (isMovementModalOpen || movementToEdit) && (
        <MovementModal
          shiftId={shift.id}
          availableCash={totalCashBalance}
          availableQr={totalQrBalance}
          movementToEdit={movementToEdit}
          onClose={() => {
            setIsMovementModalOpen(false);
            setMovementToEdit(null);
          }}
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

      {isHistoryOpen && (
        <ModalHistorialCierres
          shiftHistory={shiftHistory}
          isLoadingHistory={isLoadingHistory}
          onClose={() => setIsHistoryOpen(false)}
        />
      )}

      {selectedStayToPay && (
        <PaymentModal
          stay={selectedStayToPay}
          isOpen={!!selectedStayToPay}
          activePricingScheme={activePricingScheme}
          onClose={() => setSelectedStayToPay(null)}
          onSuccess={() => {
            const currentStayId = selectedStayToPay.stayId || selectedStayToPay.id;
            setSelectedMembersByStay((prev) => ({
              ...prev,
              [currentStayId]: [],
            }));
            setSelectedStayToPay(null);
            loadData();
          }}
          apiFetch={apiFetch}
        />
      )}

      {/* Modal para registrar nuevo grupo directamente desde Caja */}
      {isRegisterGroupOpen && (
        <RegisterGroupModal
          open={isRegisterGroupOpen}
          form={registerForm}
          username={user?.username}
          submitting={isRegisteringGroup}
          onChange={setRegisterForm}
          onClose={() => setIsRegisterGroupOpen(false)}
          onSubmit={handleCreateGroupFromCash}
        />
      )}

      {/* Modal para registrar venta externa directamente desde Caja */}
      {isExternalSaleOpen && (
        <RegisterExternalSaleModal
          open={isExternalSaleOpen}
          form={externalSaleForm}
          username={user?.username}
          submitting={isRegisteringExternalSale}
          onChange={setExternalSaleForm}
          onClose={() => setIsExternalSaleOpen(false)}
          onSubmit={handleCreateExternalSale}
        />
      )}

      {paymentMethodCorrection && (
        <ModalCorregirMedioPago
          pago={paymentMethodCorrection}
          availableCash={totalCashBalance}
          availableQr={totalQrBalance}
          error={paymentCorrectionError}
          isCorrectingPaymentMethod={isCorrectingPaymentMethod}
          onClose={() => setPaymentMethodCorrection(null)}
          onConfirm={handleCorrectPaymentMethod}
        />
      )}

      {/* ── Modal de Comprobante / Ticket de Cobro ── */}
      {receiptModalPayment && (
        <ModalComprobantePago pago={receiptModalPayment} onClose={() => setReceiptModalPayment(null)} />
      )}

      {/* ── Modal de confirmación: Eliminar estadía (solo admin) ── */}
      {stayToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-[1.6rem] border border-red-500/30 bg-[#111a2e] p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-red-500/15">
                <svg className="h-5 w-5 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                </svg>
              </div>
              <div>
                <h3 className="text-sm font-black text-white">Eliminar estadía</h3>
                <p className="text-xs text-slate-400 mt-0.5">Esta acción no se puede deshacer</p>
              </div>
            </div>

            <p className="text-xs text-slate-300">
              ¿Estás seguro de que deseas eliminar la estadía de{' '}
              <span className="font-bold text-white">
                {getGroupLabel(stayToDelete)}
              </span>
              ? Se eliminarán también sus integrantes y pedidos asociados (si no tienen cobros registrados).
            </p>

            {deleteStayError && (
              <div className="rounded-xl border border-red-500/25 bg-red-500/10 px-3 py-2 text-xs font-bold text-red-400">
                {deleteStayError}
              </div>
            )}

            <div className="flex gap-2 justify-end pt-1">
              <button
                type="button"
                onClick={() => { setStayToDelete(null); setDeleteStayError(null); }}
                disabled={isDeletingStay}
                className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-xs font-bold text-slate-300 hover:bg-white/10 transition disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleDeleteStay}
                disabled={isDeletingStay}
                className="flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-xs font-black text-white hover:bg-red-500 transition disabled:opacity-50"
              >
                {isDeletingStay ? (
                  <span className="h-3.5 w-3.5 animate-spin rounded-full border border-white border-t-transparent" />
                ) : (
                  <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                  </svg>
                )}
                {isDeletingStay ? 'Eliminando...' : 'Sí, eliminar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
