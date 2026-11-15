'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Banknote,
  CheckCircle2,
  ClipboardList,
  Clock3,
  Coffee,
  History,
  Lock,
  Moon,
  Plus,
  Pencil,
  Printer,
  QrCode,
  Receipt,
  Search,
  ShoppingBag,
  Sun,
  TrendingDown,
  TrendingUp,
  Unlock,
  User,
  Users,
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
import {
  getPricingForMinutes,
  getComplimentaryPerks,
  PricingSchemeModel,
} from '@/lib/stay-pricing';

export interface PaymentDetailItem {
  id: string;
  paymentId: string;
  type: 'ESTADIA' | 'PRODUCTO' | 'OTRO';
  description: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
  startTime?: string | null;
  endTime?: string | null;
  totalMinutes?: number | null;
  stayMemberId?: string | null;
  orderItemId?: string | null;
}

export interface ShiftPaymentItem {
  id: string;
  paymentNumber?: number | null;
  amount: number;
  amountCash?: number | null;
  amountQr?: number | null;
  amountReceived?: number | null;
  change?: number | null;
  method: string;
  peopleCount?: number;
  startTime?: string | null;
  endTime?: string | null;
  totalMinutes?: number | null;
  isAmountModified?: boolean | null;
  originalAmount?: number | null;
  modificationReason?: string | null;
  notes?: string | null;
  createdAt: string;
  user?: {
    id: string;
    username: string;
    email?: string;
    firstName?: string;
    lastName?: string;
  } | null;
  stay?: {
    id: string;
    clientName: string;
    startTime?: string | null;
    endTime?: string | null;
    peopleCount?: number;
    totalMinutes?: number | null;
    notes?: string | null;
    requestedHours?: number | null;
  } | null;
  details?: PaymentDetailItem[];
}

const createRegisterGroupForm = (overrides: Partial<CheckInForm> = {}): CheckInForm => ({
  clientName: '',
  peopleCount: 1,
  requestedHours: 1,
  notes: '',
  ...overrides,
});

interface CurrentShiftData {
  id: string;
  shiftType: 'MANANA' | 'TARDE';
  status: 'ABIERTO' | 'CERRADO';
  openedAt: string;
  initialCash: number;
  expectedCash: number;
  qrBalance: number;
  canEditInitialCash: boolean;
  actualCash: number | null;
  difference: number | null;
  totalSales: number;
  totalCashSales: number;
  totalQrSales: number;
  totalCashIn: number;
  totalCashOut: number;
  totalQrIn: number;
  totalQrOut: number;
  totalIngresos?: number;
  totalEgresos?: number;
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
  payments: ShiftPaymentItem[];
}

interface OpeningSuggestion {
  cashCarryover: number;
  closedAt: string | null;
}

interface ShiftHistoryItem {
  id: string;
  shiftType: 'MANANA' | 'TARDE';
  status: 'ABIERTO' | 'CERRADO';
  openedAt: string;
  closedAt: string | null;
  initialCash: number;
  expectedCash: number | null;
  actualCash: number | null;
  difference: number | null;
  attendedPeople: number;
  cashCarryover: number;
  totalQr: number | null;
  openedBy?: { username: string } | null;
  closedBy?: { username: string } | null;
}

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
    const timer = setInterval(() => {
      setCurrentTime(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const formatStrict24h = (dateInput?: string | Date | null, fallback = '--:--'): string => {
    if (!dateInput) return fallback;
    try {
      const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
      if (isNaN(d.getTime())) return fallback;
      const hours = d.getHours().toString().padStart(2, '0');
      const minutes = d.getMinutes().toString().padStart(2, '0');
      return `${hours}:${minutes}`;
    } catch {
      return fallback;
    }
  };

  const formatStopwatch = (
    startTimeStr?: string | null,
    endTimeStr?: string | null,
    status?: string | null,
    totalMinutes?: number | null,
  ) => {
    if (!startTimeStr) return '00:00:00';
    const start = new Date(startTimeStr).getTime();
    if (isNaN(start)) return '00:00:00';

    let end = currentTime;
    if (status === 'FINALIZADO' || status === 'FINALIZADA') {
      if (endTimeStr) {
        const parsedEnd = new Date(endTimeStr).getTime();
        if (!isNaN(parsedEnd)) end = parsedEnd;
      } else if (totalMinutes && totalMinutes > 0) {
        end = start + totalMinutes * 60000;
      }
    }

    const diffSec = Math.max(0, Math.floor((end - start) / 1000));
    const h = Math.floor(diffSec / 3600);
    const m = Math.floor((diffSec % 3600) / 60);
    const s = diffSec % 60;
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const formatDateTime = (dateInput?: string | Date | null, fallback = '--/-- --:--'): string => {
    if (!dateInput) return fallback;
    try {
      const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
      if (isNaN(d.getTime())) return fallback;
      const day = d.getDate().toString().padStart(2, '0');
      const month = (d.getMonth() + 1).toString().padStart(2, '0');
      const hours = d.getHours().toString().padStart(2, '0');
      const minutes = d.getMinutes().toString().padStart(2, '0');
      return `${day}/${month}, ${hours}:${minutes}`;
    } catch {
      return fallback;
    }
  };

  const formatMinutes = (minutes?: number | null): string => {
    if (!minutes || minutes <= 0) return '0 min';
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    if (h > 0 && m > 0) return `${minutes} min (${h}h ${m}m)`;
    if (h > 0) return `${minutes} min (${h}h)`;
    return `${minutes} min`;
  };

  const getStrict24HourTime = () => {
    const now = new Date();
    return `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;
  };

  // Buscador por hora e identificador de grupo
  const [searchQuery, setSearchQuery] = useState('');
  const [paymentSearchQuery, setPaymentSearchQuery] = useState('');
  const [adminPayments, setAdminPayments] = useState<ShiftPaymentItem[]>([]);
  const [adminPaymentDate, setAdminPaymentDate] = useState('');
  const [adminPaymentShift, setAdminPaymentShift] = useState<'TODOS' | 'MANANA' | 'TARDE'>('TODOS');
  const [isLoadingAdminPayments, setIsLoadingAdminPayments] = useState(false);

  // Filtrado de grupos pendientes por hora (identificador principal de sala)
  const filteredPendingStays = useMemo(() => {
    // Excluir grupos que ya estén totalmente saldados sin cobro pendiente
    const activeList = pendingStays.filter((stay) => {
      if (stay.paymentStatus === 'PAGADO') return false;
      // Las ventas externas siempre se muestran mientras no estén pagadas
      const isExternal = Boolean(stay.isExternalSale || stay.notes?.includes('VENTA_EXTERNA') || stay.requestedHours === 0);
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
      // 1. Hora formateada en 24h (ej: "14:30")
      const timeStr = formatStrict24h(stay.startTime).toLowerCase();
      if (timeStr.includes(q)) return true;

      // 2. Nombre del cliente / identificador del grupo (habitualmente la hora)
      if (stay.clientName && stay.clientName.toLowerCase().includes(q)) return true;

      // 3. Componentes numéricos de la hora
      if (stay.startTime) {
        try {
          const d = new Date(stay.startTime);
          const h = d.getHours().toString();
          const m = d.getMinutes().toString().padStart(2, '0');
          if (`${h}:${m}`.includes(q) || `${h.padStart(2, '0')}:${m}`.includes(q)) {
            return true;
          }
        } catch { }
      }

      // 4. Nombre de algún integrante del grupo
      if (stay.members && stay.members.some((m) => m.name.toLowerCase().includes(q))) {
        return true;
      }

      return false;
    });
  }, [pendingStays, searchQuery]);

  // Filtrado de cobros realizados por hora o número de recibo
  const filteredPayments = useMemo(() => {
    const q = paymentSearchQuery.trim().toLowerCase();
    const payments = isAdministrator ? adminPayments : (shift?.payments || []);
    if (!q) return payments;

    return payments.filter((p) => {
      const timeStr = formatStrict24h(p.startTime).toLowerCase();
      const endStr = formatStrict24h(p.endTime || p.createdAt).toLowerCase();
      if (timeStr.includes(q) || endStr.includes(q)) return true;
      if (p.stay?.clientName && p.stay.clientName.toLowerCase().includes(q)) return true;
      if (p.paymentNumber && String(p.paymentNumber).includes(q)) return true;
      if (p.notes && p.notes.toLowerCase().includes(q)) return true;
      return false;
    });
  }, [shift?.payments, adminPayments, isAdministrator, paymentSearchQuery]);

  const displayedPayments = isAdministrator ? adminPayments : (shift?.payments || []);
  const canCorrectPaymentMethod = (payment: ShiftPaymentItem) =>
    (payment.method === 'EFECTIVO' || payment.method === 'QR') &&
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
    if (selectedMemberIds.length === 0) return;

    try {
      setErrorMsg(null);

      // Determinar si están seleccionados todos los impagos del grupo
      const unpaidMembers = (stay.members || []).filter((m) => m.paymentStatus !== 'PAGADO');
      const isAllUnpaidSelected =
        unpaidMembers.length > 0 &&
        unpaidMembers.every((m) => selectedMemberIds.includes(m.id)) &&
        selectedMemberIds.length >= unpaidMembers.length;

      const unpaidProducts = (stay.additionalOrders || []).filter((o) => !o.isPaid);
      const now = new Date();
      const membersList = (stay.members || []).filter((m) => selectedMemberIds.includes(m.id));
      const isExternalSale = Boolean(stay.isExternalSale || stay.notes?.includes('VENTA_EXTERNA') || stay.requestedHours === 0);

      setSelectedStayToPay({
        id: stay.id,
        stayId: stay.id,
        clientName: stay.clientName,
        peopleCount: membersList.length,
        totalMinutes: stay.totalMinutes,
        isExternalSale: isExternalSale,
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
            totalMinutes: isExternalSale ? 0 : minutes,
            status: m.status,
          };
        }),
        additionalOrders: stay.additionalOrders,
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
        clientName: stay.clientName,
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

  // Renombrar miembro individual
  const handleRenameMember = async (stayId: string, memberId: string, currentName: string) => {
    const newName = prompt('Editar nombre del integrante:', currentName);
    if (!newName || newName.trim() === '' || newName.trim() === currentName) return;
    try {
      await apiFetch(`/stays/${stayId}/members/${memberId}`, {
        method: 'PATCH',
        body: JSON.stringify({ name: newName.trim() }),
      });
      await loadData();
    } catch (err) {
      setErrorMsg(getErrorMessage(err, 'Error al renombrar integrante'));
    }
  };

  // Registro de grupo sin iniciar el reloj; el siguiente paso es elegir pedidos.
  const handleCreateGroupFromCash = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setIsRegisteringGroup(true);
      const now = new Date();
      const current24h = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;
      const clientName = registerForm.clientName?.trim() || current24h;

      const createdStay = await apiFetch<{ id: string }>('/stays', {
        method: 'POST',
        body: JSON.stringify({
          clientName: clientName,
          peopleCount: Number(registerForm.peopleCount),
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
      const now = new Date();
      const current24h = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;
      const clientName = externalSaleForm.clientName?.trim() || current24h;
      const combinedNotes = externalSaleForm.notes?.trim()
        ? `[VENTA_EXTERNA] ${externalSaleForm.notes.trim()}`
        : '[VENTA_EXTERNA] Venta Externa de Cafetería';

      const createdStay = await apiFetch<{ id: string }>('/stays', {
        method: 'POST',
        body: JSON.stringify({
          clientName: clientName,
          peopleCount: 1,
          requestedHours: 1,
          notes: combinedNotes,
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
    if (!isAdministrator || activeTab !== 'payments') return;

    const loadAdminPayments = async () => {
      try {
        setIsLoadingAdminPayments(true);
        const params = new URLSearchParams({ limit: '100' });
        if (adminPaymentDate) params.set('date', adminPaymentDate);
        if (adminPaymentShift !== 'TODOS') params.set('shiftType', adminPaymentShift);
        const data = await apiFetch<{ payments: ShiftPaymentItem[] }>(`/payments/history?${params.toString()}`);
        setAdminPayments(data.payments || []);
      } catch (err) {
        setErrorMsg(getErrorMessage(err, 'No se pudo cargar el historial de cobros'));
        setAdminPayments([]);
      } finally {
        setIsLoadingAdminPayments(false);
      }
    };

    loadAdminPayments();
  }, [activeTab, adminPaymentDate, adminPaymentShift, isAdministrator]);

  const handleCorrectPaymentMethod = async (method: 'EFECTIVO' | 'QR') => {
    if (!paymentMethodCorrection) return;
    try {
      setIsCorrectingPaymentMethod(true);
      setErrorMsg(null);
      await apiFetch(`/payments/${paymentMethodCorrection.id}/method`, {
        method: 'PATCH',
        body: JSON.stringify({ method }),
      });
      setPaymentMethodCorrection(null);
      await loadData();
      if (isAdministrator) {
        const params = new URLSearchParams({ limit: '100' });
        if (adminPaymentDate) params.set('date', adminPaymentDate);
        if (adminPaymentShift !== 'TODOS') params.set('shiftType', adminPaymentShift);
        const data = await apiFetch<{ payments: ShiftPaymentItem[] }>(`/payments/history?${params.toString()}`);
        setAdminPayments(data.payments || []);
      }
    } catch (err) {
      setErrorMsg(getErrorMessage(err, 'No se pudo corregir el método de pago'));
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
  const totalIngresos = shift
    ? (shift.totalSales || 0) + (shift.totalCashIn || 0) + (shift.totalQrIn || 0)
    : 0;
  const totalEgresos = shift
    ? (shift.totalCashOut || 0) + (shift.totalQrOut || 0)
    : 0;
  const totalCashIngresos = shift ? shift.totalCashSales + shift.totalCashIn : 0;
  const totalQrIngresos = shift ? shift.totalQrSales + shift.totalQrIn : 0;
  const totalCashBalance = shift
    ? shift.initialCash + totalCashIngresos - shift.totalCashOut
    : 0;
  const totalQrBalance = shift
    ? (shift.qrBalance ?? totalQrIngresos - shift.totalQrOut)
    : 0;

  const total = totalCashBalance + totalQrBalance;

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
                const nowTime = getStrict24HourTime();
                setRegisterForm(createRegisterGroupForm({
                  clientName: nowTime,
                }));
                setIsRegisterGroupOpen(true);
              }}
              className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#0387C0] to-[#7c5cff] px-3.5 py-2 text-xs font-black text-white shadow-md transition hover:brightness-110 active:scale-95"
            >
              <Plus className="h-4 w-4" /> Registrar Grupo
            </button>
            <button
              type="button"
              onClick={() => {
                const nowTime = getStrict24HourTime();
                setExternalSaleForm({
                  clientName: nowTime,
                  notes: '',
                });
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
                        className={`flex flex-col items-center gap-2 rounded-xl border py-3.5 transition ${isActive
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
                {openingSuggestion && openingSuggestion.cashCarryover > 0 && (
                  <p className="mt-1 text-[11px] font-semibold text-[#fcd34d]">
                    Cargado desde el cierre anterior: Bs {openingSuggestion.cashCarryover.toFixed(2)} en sueltos.
                  </p>
                )}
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
                  {formatStrict24h(shift.openedAt)}
                </strong>{' '}
                · Responsable:{' '}
                <strong className="text-slate-300">@{shift.openedBy?.username || user?.username}</strong>
              </p>
            </div>

            {/* Metric grid */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 p-3 sm:gap-4 sm:p-5">
              {/* Saldo Anterior */}
              <div className="rounded-2xl border border-white/8 bg-[#0b1220]/60 p-3 sm:p-4">
                <div className="mb-1.5 flex items-center justify-between sm:mb-2">
                  <span className="text-[9px] font-bold uppercase tracking-wide text-slate-400 sm:text-[11px] sm:tracking-wider">
                    Saldo Anterior
                  </span>
                  {shift.canEditInitialCash && !isEditingInitialCash ? (
                    <button type="button" onClick={startEditingInitialCash} className="flex h-6 items-center gap-1 rounded-md bg-[#7c5cff]/15 px-1.5 text-[9px] font-bold text-[#c4b5fd] transition hover:bg-[#7c5cff]/25" aria-label="Editar saldo anterior">
                      <Pencil className="h-3 w-3" /> Editar
                    </button>
                  ) : (
                    <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#7c5cff]/15 sm:h-7 sm:w-7">
                      <Wallet className="h-3 w-3 text-[#a78bfa] sm:h-3.5 sm:w-3.5" />
                    </div>
                  )}
                </div>
                {isEditingInitialCash ? (
                  <div className="space-y-1.5">
                    <input type="number" min="0" step="0.10" value={initialCashEditInput} onChange={(e) => setInitialCashEditInput(e.target.value)} className="w-full rounded-lg border border-[#7c5cff]/50 bg-[#111a2e] px-2 py-1 text-base font-black text-white outline-none focus:border-[#a78bfa] sm:text-lg" aria-label="Nuevo saldo anterior" />
                    <div className="flex gap-1.5">
                      <button type="button" onClick={() => setIsEditingInitialCash(false)} className="flex-1 rounded-md bg-white/5 py-1 text-[9px] font-bold text-slate-300 hover:bg-white/10">Cancelar</button>
                      <button type="button" onClick={saveInitialCash} disabled={isSavingInitialCash} className="flex-1 rounded-md bg-[#7c5cff] py-1 text-[9px] font-bold text-white hover:bg-[#8b72ff] disabled:opacity-50">{isSavingInitialCash ? '...' : 'Guardar'}</button>
                    </div>
                  </div>
                ) : (
                  <>
                    <span className="block text-lg font-black text-white sm:text-2xl">Bs {shift.initialCash.toFixed(2)}</span>
                    <span className="mt-0.5 block text-[9px] text-slate-500 sm:text-[10px]">Fondo inicial de caja</span>
                  </>
                )}
              </div>

              {/* Total Ingresos */}
              <div className="rounded-2xl border border-[#34d399]/20 bg-[#34d399]/5 p-3 sm:p-4">
                <div className="mb-1.5 flex items-center justify-between sm:mb-2">
                  <span className="text-[9px] font-bold uppercase tracking-wide text-[#6ee7b7] sm:text-[11px] sm:tracking-wider">
                    (+) Ingresos
                  </span>
                  <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#34d399]/15 sm:h-7 sm:w-7">
                    <TrendingUp className="h-3 w-3 text-[#34d399] sm:h-3.5 sm:w-3.5" />
                  </div>
                </div>
                <span className="block text-lg font-black text-[#34d399] sm:text-2xl">
                  Bs {totalIngresos.toFixed(2)}
                </span>
                <div className="mt-1.5 space-y-0.5 text-[9px] text-slate-400 sm:text-[10px]">
                  <div className="flex justify-between">
                    <span>Efectivo:</span>
                    <span className="font-bold text-slate-300">Bs {totalCashIngresos.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>QR:</span>
                    <span className="font-bold text-slate-300">Bs {totalQrIngresos.toFixed(2)}</span>
                  </div>
                </div>
              </div>

              {/* Total Egresos */}
              <div className="rounded-2xl border border-[#fb7185]/20 bg-[#fb7185]/5 p-3 sm:p-4">
                <div className="mb-1.5 flex items-center justify-between sm:mb-2">
                  <span className="text-[9px] font-bold uppercase tracking-wide text-[#fda4af] sm:text-[11px] sm:tracking-wider">
                    (-) Egresos
                  </span>
                  <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#fb7185]/15 sm:h-7 sm:w-7">
                    <TrendingDown className="h-3 w-3 text-[#fb7185] sm:h-3.5 sm:w-3.5" />
                  </div>
                </div>
                <span className="block text-lg font-black text-[#fb7185] sm:text-2xl">
                  Bs {totalEgresos.toFixed(2)}
                </span>
                <div className="mt-1.5 space-y-0.5 text-[9px] text-slate-400 sm:text-[10px]">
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

              {/* Saldo por método */}
              <div className="rounded-2xl border border-[#FDD263]/20 bg-gradient-to-br from-[#FDD263]/10 to-[#fbbf24]/5 p-3 sm:p-4">
                <div className="mb-1.5 flex items-center justify-between sm:mb-2">
                  <span className="text-[9px] font-bold uppercase tracking-wide text-[#fcd34d] sm:text-[11px] sm:tracking-wider">
                    Saldo caja + QR
                  </span>
                  <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#FDD263]/15 sm:h-7 sm:w-7">
                    <Banknote className="h-3 w-3 text-[#FDD263] sm:h-3.5 sm:w-3.5" />
                  </div>
                </div>
                <span className="block text-lg font-black text-[#fcd34d] sm:text-2xl">
                  Bs {total.toFixed(2)}
                </span>
                <div className="mt-1.5 space-y-0.5 text-[9px] text-slate-400 sm:text-[10px]">
                  <div className="flex justify-between">
                    <span>Efectivo</span>
                    <span className="font-bold text-slate-300">Bs {totalCashBalance.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>QR: </span>
                    <span className="font-bold text-slate-300">Bs {totalQrBalance.toFixed(2)}</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-white/8 bg-[#0b1220]/35 px-4 py-3 sm:px-5">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-300">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#0387C0]/15 text-[#67e8f9]">
                  <Users className="h-3.5 w-3.5" />
                </span>
                Total de estadías activas
              </div>
              <span className="rounded-full border border-[#67e8f9]/25 bg-[#0387C0]/10 px-2.5 py-1 text-sm font-black text-[#a5f3fc]">
                {activeStayCount}
              </span>
            </div>
          </div>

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
                        const isExternal = Boolean(stay.isExternalSale || stay.notes?.includes('VENTA_EXTERNA') || stay.requestedHours === 0);

                        if (isExternal) {
                          const unpaidOrders = (stay.additionalOrders || []).filter((o) => !o.isPaid);
                          const productsSubtotal = unpaidOrders.reduce((sum, item) => sum + (item.unitPrice || 0) * (item.quantity || 1), 0);

                          return (
                            <div
                              key={stay.id}
                              className="jar-enter flex flex-col justify-between overflow-hidden rounded-[1.6rem] border border-emerald-500/40 bg-gradient-to-b from-[#11242e]/90 to-[#0e1b29]/90 shadow-[0_20px_50px_rgba(0,0,0,.35)] ring-1 ring-emerald-500/20"
                            >
                              {/* Cabecera Venta Externa */}
                              <div className="border-b border-white/8 bg-[#0b1b1f]/70 px-5 py-4">
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-2">
                                      <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 shrink-0">
                                        <ShoppingBag className="h-4 w-4" />
                                      </span>
                                      <div>
                                        <h5 className="truncate text-3xl font-black text-white">
                                          {formatStrict24h(stay.startTime, stay.clientName)}
                                        </h5>
                                      </div>
                                    </div>

                                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                                      <span className="inline-flex items-center gap-1 font-bold text-emerald-300 bg-emerald-500/15 px-2 py-0.5 rounded-md border border-emerald-500/30">
                                        🛍️ Venta Externa (Sin sala)
                                      </span>
                                      <span className="inline-flex items-center gap-1 font-mono text-slate-400 bg-[#0b1220] px-2 py-0.5 rounded-md border border-white/5">
                                        ⏱ {formatStrict24h(stay.startTime)}
                                      </span>
                                    </div>
                                  </div>

                                  <span className="shrink-0 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[12px] font-bold text-emerald-300">
                                    1 pers.
                                  </span>
                                </div>

                                {stay.notes && !stay.notes.includes('VENTA_EXTERNA') && (
                                  <div className="mt-2 text-xs text-slate-300 bg-white/5 px-2.5 py-1 rounded-lg border border-white/5">
                                    Nota: {stay.notes}
                                  </div>
                                )}
                              </div>

                              {/* Cuerpo Venta Externa */}
                              <div className="p-5 space-y-4">
                                <div className="space-y-2 rounded-2xl border border-white/8 bg-[#0b1220]/70 p-3.5">
                                  <div className="flex items-center justify-between">
                                    <span className="text-[11px] font-black uppercase tracking-wider text-slate-300">
                                      Productos de Cafetería ({unpaidOrders.length}):
                                    </span>
                                  </div>

                                  {unpaidOrders.length > 0 ? (
                                    <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                                      {unpaidOrders.map((item) => (
                                        <div key={item.id} className="flex items-center justify-between gap-2 text-xs py-1.5 px-2 rounded-lg bg-white/5 border border-white/5">
                                          <div className="flex items-center gap-2 min-w-0">
                                            <Coffee className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                                            <span className="font-semibold text-white truncate">{item.name}</span>
                                            <span className="text-[10px] text-slate-400">x{item.quantity}</span>
                                          </div>
                                          <span className="font-mono font-bold text-emerald-300 shrink-0">
                                            Bs {Number((item.unitPrice || 0) * item.quantity).toFixed(2)}
                                          </span>
                                        </div>
                                      ))}
                                    </div>
                                  ) : (
                                    <div className="py-4 text-center text-xs text-slate-400">
                                      No hay productos cargados en este pedido todavía.
                                    </div>
                                  )}

                                  <div className="pt-2 border-t border-white/8 flex justify-between items-center text-xs">
                                    <span className="text-slate-400 font-bold">Total a cobrar:</span>
                                    <span className="font-mono font-black text-emerald-400 text-sm">
                                      Bs {productsSubtotal.toFixed(2)}
                                    </span>
                                  </div>
                                </div>

                                {/* Botón de cobro venta externa */}
                                <div className="pt-2 border-t border-white/8">
                                  <button
                                    type="button"
                                    onClick={() => handlePayExternalSale(stay)}
                                    className="w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-[#34d399] py-2.5 px-4 text-xs font-black text-white shadow-md transition hover:brightness-110 active:scale-[0.99] cursor-pointer"
                                  >
                                    <Banknote className="h-4 w-4 text-white shrink-0" />
                                    <span>Cobrar Venta Externa (Bs {productsSubtotal.toFixed(2)})</span>
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        }

                        const finalizedCount = stay.finalizedUnpaidCount || 0;
                        const activeCount = stay.activeMembersCount || 0;
                        const paidCount = stay.paidMembersCount || 0;
                        const hasMembers = stay.members && stay.members.length > 0;
                        const selectedForStay = selectedMembersByStay[stay.id] || [];
                        const unpaidMembers = (stay.members || []).filter((m) => m.paymentStatus !== 'PAGADO');
                        const unpaidMembersCount = unpaidMembers.length;
                        const isAllUnpaidSelected =
                          unpaidMembersCount > 0 &&
                          unpaidMembers.every((m) => selectedForStay.includes(m.id)) &&
                          selectedForStay.length >= unpaidMembersCount;

                        return (
                          <div
                            key={stay.id}
                            className={`jar-enter flex flex-col justify-between overflow-hidden rounded-[1.6rem] border bg-[#111a2e]/90 shadow-[0_20px_50px_rgba(0,0,0,.35)] transition ${selectedForStay.length > 0
                              ? 'border-[#7c5cff]/70 shadow-[0_20px_50px_rgba(124,92,255,.2)] ring-1 ring-[#7c5cff]/30'
                              : 'border-white/8'
                              }`}
                          >
                            {/* Cabecera del Grupo: Identificación principal por hora 24h */}
                            <div className="border-b border-white/8 bg-[#0b1220]/60 px-5 py-4">
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2">
                                    <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-gradient-to-br from-[#7c5cff]/30 to-[#C659A2]/30 text-[#d8b4fe] border border-white/10 shrink-0">
                                      <Clock3 className="h-4 w-4 text-[#7dd3fc]" />
                                    </span>
                                    <div>
                                      <div className="flex items-center gap-2">
                                        <h5 className="truncate text-3xl font-black text-white">
                                          {formatStrict24h(stay.startTime, stay.clientName)}
                                        </h5>
                                      </div>
                                    </div>
                                  </div>

                                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[30px] text-slate-400">
                                    <span className="inline-flex items-center gap-1 font-mono font-bold text-[#7dd3fc] bg-[#0b1220] px-2 py-0.5 rounded-md border border-white/5">
                                      ⏱ {formatStopwatch(stay.startTime, stay.endTime, stay.status, stay.totalMinutes)}
                                    </span>
                                  </div>
                                </div>

                                <span className="shrink-0 rounded-full border border-white/10 bg-[#0b1220] px-2.5 py-0.5 text-[12px] font-bold text-slate-300">
                                  {stay.peopleCount} pers.
                                </span>
                              </div>

                              {/* Badges de estado del grupo */}
                              <div className="mt-2.5 flex flex-wrap gap-1.5">
                                {activeCount > 0 && (
                                  <span className="rounded-full border border-[#818cf8]/30 bg-[#7c5cff]/15 px-2 py-0.5 text-[10px] font-bold text-[#a78bfa]">
                                    🟢 {activeCount} en sala
                                  </span>
                                )}
                                {finalizedCount > 0 && (
                                  <span className="rounded-full border border-[#34d399]/30 bg-[#34d399]/10 px-2 py-0.5 text-[10px] font-black uppercase text-[#6ee7b7]">
                                    ⚡ {finalizedCount} tiempo detenido
                                  </span>
                                )}
                                {paidCount > 0 && (
                                  <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] font-bold text-slate-400">
                                    ✓ {paidCount} ya pagado{paidCount > 1 ? 's' : ''}
                                  </span>
                                )}
                                {selectedForStay.length > 0 && (
                                  <span className="rounded-full border border-[#7c5cff]/40 bg-[#7c5cff]/20 px-2 py-0.5 text-[10px] font-black text-[#c4b5fd]">
                                    👤 {selectedForStay.length} seleccionado{selectedForStay.length > 1 ? 's' : ''} para cobro
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Cuerpo de la Tarjeta */}
                            <div className="p-5 space-y-4">
                              {/* Integrantes del Grupo */}
                              {hasMembers ? (
                                <div className="space-y-2 rounded-2xl border border-white/8 bg-[#0b1220]/70 p-3.5">
                                  <div className="flex items-center justify-between">
                                    <span className="text-[11px] font-black uppercase tracking-wider text-slate-300">
                                      Integrantes ({stay.members?.length}):
                                    </span>
                                    {unpaidMembersCount > 0 && (
                                      <button
                                        type="button"
                                        onClick={() => selectAllUnpaidMembers(stay)}
                                        className="text-[10px] font-bold text-[#7dd3fc] hover:underline transition"
                                      >
                                        {isAllUnpaidSelected ? 'Deseleccionar todos' : 'Seleccionar todos'}
                                      </button>
                                    )}
                                  </div>

                                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                                    {stay.members?.map((member) => {
                                      const isPaid = member.paymentStatus === 'PAGADO';
                                      const isSelected = selectedForStay.includes(member.id);
                                      const nowMs = Date.now();
                                      const memberMinutes =
                                        member.status === 'FINALIZADO' && member.totalMinutes
                                          ? member.totalMinutes
                                          : Math.max(1, Math.ceil((nowMs - new Date(member.startTime).getTime()) / 60000));
                                      const memberPrice = getPricingForMinutes(memberMinutes, activePricingScheme);
                                      const memberPerks = getComplimentaryPerks(memberMinutes, activePricingScheme);

                                      return (
                                        <div
                                          key={member.id}
                                          onClick={() => {
                                            if (!isPaid) {
                                              toggleMemberSelection(stay.id, member.id);
                                            }
                                          }}
                                          className={`flex items-center justify-between gap-2.5 rounded-xl border p-2.5 text-xs transition select-none ${isPaid
                                            ? 'border-[#34d399]/40 bg-[#34d399]/10 text-white cursor-default'
                                            : isSelected
                                              ? 'border-[#7c5cff] bg-[#7c5cff]/20 text-white ring-2 ring-[#7c5cff] shadow-[0_0_15px_rgba(124,92,255,0.25)] cursor-pointer'
                                              : 'border-white/10 bg-[#111a2e]/60 text-slate-300 hover:border-[#7c5cff]/50 hover:bg-[#7c5cff]/5 cursor-pointer'
                                            }`}
                                        >
                                          {/* Indicador / Checkbox: check si ya está pagado o checkbox interactivo */}
                                          <div
                                            className="shrink-0 flex items-center"
                                            onClick={(e) => {
                                              if (!isPaid) {
                                                e.stopPropagation();
                                                toggleMemberSelection(stay.id, member.id);
                                              }
                                            }}
                                          >
                                            {isPaid ? (
                                              <span
                                                className="flex h-4 w-4 items-center justify-center rounded bg-[#34d399]/20 text-[10px] font-black text-[#34d399]"
                                                title="Integrante ya pagado"
                                              >
                                                ✓
                                              </span>
                                            ) : (
                                              <input
                                                type="checkbox"
                                                checked={isSelected}
                                                onChange={() => toggleMemberSelection(stay.id, member.id)}
                                                className="h-4 w-4 rounded border-white/20 bg-[#0b1220] text-[#7c5cff] accent-[#7c5cff] cursor-pointer"
                                                title="Seleccionar para cobrar"
                                              />
                                            )}
                                          </div>

                                          {/* Info integrante */}
                                          <div className="min-w-0 flex-1">
                                            <div className="flex items-center gap-1.5">
                                              <User
                                                className={`h-3.5 w-3.5 shrink-0 ${isPaid ? 'text-[#34d399]' : 'text-slate-400'
                                                  }`}
                                              />
                                              <button
                                                type="button"
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                  handleRenameMember(stay.id, member.id, member.name);
                                                }}
                                                className="truncate font-bold text-white hover:underline text-left cursor-pointer"
                                                title="Click para cambiar nombre"
                                              >
                                                {member.name}
                                              </button>
                                              {isPaid && (
                                                <span className="rounded-full px-2 py-0.5 text-[9px] font-black uppercase bg-[#34d399]/20 text-[#6ee7b7] border border-[#34d399]/40">
                                                  ✓ Pagado
                                                </span>
                                              )}
                                            </div>

                                            <div className="mt-1 text-[11px] text-slate-400 flex flex-wrap items-center gap-1.5 font-mono">
                                              {isPaid ? (
                                                <span className="text-[#6ee7b7] font-semibold">
                                                  Saldado ({member.totalMinutes || 1} min) · Bs {getPricingForMinutes(member.totalMinutes || 1, activePricingScheme)}
                                                </span>
                                              ) : member.status === 'FINALIZADO' ? (
                                                <span className="text-[#6ee7b7] font-bold">
                                                  ⏱ Detenido: {formatStopwatch(member.startTime, member.endTime, member.status, member.totalMinutes)} · Bs {memberPrice}
                                                </span>
                                              ) : (
                                                <span className="text-[#a78bfa] font-bold">
                                                  ⏱ {formatStopwatch(member.startTime, member.endTime, member.status)} · Bs {memberPrice}
                                                </span>
                                              )}

                                              {/* Badges de cortesías ganadas por tarifa Bs 15 / Bs 24 */}
                                              {memberPerks.map((p, idx) => (
                                                <span
                                                  key={idx}
                                                  className="rounded px-1.5 py-0.5 text-[9px] font-bold bg-[#FDD263]/15 text-[#fcd34d] border border-[#FDD263]/30 font-sans"
                                                  title={p}
                                                >
                                                  {p.includes('24') ? '1er snack o bebida' : '2do snack o bebida'}
                                                </span>
                                              ))}
                                            </div>
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>
                              ) : (
                                /* Caso legacy */
                                <div className="rounded-xl border border-white/8 bg-[#0b1220]/60 p-3 space-y-2">
                                  <div className="flex justify-between items-center text-xs">
                                    <span className="text-slate-400">Permanencia Grupo:</span>
                                    <span className="font-black text-white text-sm">
                                      {stay.totalMinutes || 0} min
                                    </span>
                                  </div>
                                </div>
                              )}

                              {/* ── BOTÓN DE COBRO UNIFICADO ── */}
                              <div className="pt-2 border-t border-white/8">
                                {unpaidMembersCount === 0 ? (
                                  <div className="flex items-center justify-center gap-2 rounded-xl border border-[#34d399]/30 bg-[#34d399]/10 py-2.5 px-3 text-xs font-black text-[#6ee7b7]">
                                    <CheckCircle2 className="h-4 w-4 text-[#34d399]" />
                                    <span>Grupo Totalmente Saldado</span>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={selectedForStay.length === 0}
                                    onClick={() => handlePaySelected(stay)}
                                    className="w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0387C0] via-[#7c5cff] to-[#34d399] py-2.5 px-4 text-xs font-black text-white shadow-md transition hover:brightness-110 active:scale-[0.99] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                                  >
                                    <>
                                      <Banknote className="h-4 w-4 text-[#34d399] shrink-0" />
                                      <span>
                                        {selectedForStay.length === 0
                                          ? 'Selecciona personas para cobrar'
                                          : `Cobrar (${selectedForStay.length} ${selectedForStay.length === 1 ? 'persona' : 'personas'})`}
                                      </span>
                                    </>
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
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
            <div className="overflow-hidden rounded-[1.6rem] border border-white/8 bg-[#111a2e]/90 shadow-[0_20px_50px_rgba(0,0,0,.35)]">
              {/* header */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/8 bg-[#0b1220]/60 px-5 py-4">
                <h3 className="text-xs font-black uppercase tracking-wider text-white">
                  Detalle de Ingresos y Egresos
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setMovementToEdit(null);
                    setIsMovementModalOpen(true);
                  }}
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
                              className={`rounded-full border px-2 py-0.5 text-[10px] font-black uppercase ${m.type === 'EGRESO'
                                ? 'border-[#fb7185]/30 bg-[#fb7185]/10 text-[#fda4af]'
                                : 'border-[#34d399]/30 bg-[#34d399]/10 text-[#6ee7b7]'
                                }`}
                            >
                              {m.type}
                            </span>
                            <span className={`rounded-full border px-2 py-0.5 text-[10px] font-black uppercase ${m.method === 'QR'
                              ? 'border-[#818cf8]/30 bg-[#7c5cff]/15 text-[#a78bfa]'
                              : 'border-[#34d399]/30 bg-[#34d399]/10 text-[#6ee7b7]'
                              }`}>
                              {m.method || 'EFECTIVO'}
                            </span>
                            <span className="text-[11px] text-slate-500">
                              {formatStrict24h(m.createdAt)}
                            </span>
                          </div>
                          <p className="mt-1.5 text-xs font-bold text-slate-200">{m.reason}</p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <span className={`text-sm font-black ${m.type === 'EGRESO' ? 'text-[#fb7185]' : 'text-[#34d399]'}`}>
                            {m.type === 'EGRESO' ? '-' : '+'} Bs {Number(m.amount).toFixed(2)}
                          </span>
                          <button
                            type="button"
                            onClick={() => setMovementToEdit(m)}
                            className="rounded-lg border border-white/10 p-1.5 text-slate-400 transition hover:border-[#7c5cff]/45 hover:bg-[#7c5cff]/15 hover:text-[#c4b5fd]"
                            aria-label={`Editar ${m.type.toLowerCase()} ${m.reason}`}
                            title="Editar monto o medio"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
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
                          <th className="px-5 py-3">Tipo</th>
                          <th className="px-5 py-3">Concepto / Motivo</th>
                          <th className="px-5 py-3 text-center">Medio</th>
                          <th className="px-5 py-3 text-right">Monto</th>
                          <th className="px-5 py-3 text-right">Acción</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/6">
                        {shift.movements.map((m) => (
                          <tr key={m.id} className="transition hover:bg-white/3">
                            <td className="px-5 py-3 text-slate-500">
                              {formatStrict24h(m.createdAt)}
                            </td>
                            <td className="px-5 py-3">
                              <span
                                className={`rounded-full border px-2 py-0.5 text-[10px] font-black uppercase ${m.type === 'EGRESO'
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
                            <td className="px-5 py-3 text-right">
                              <button
                                type="button"
                                onClick={() => setMovementToEdit(m)}
                                className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2 py-1 text-[10px] font-black text-slate-300 transition hover:border-[#7c5cff]/45 hover:bg-[#7c5cff]/15 hover:text-[#c4b5fd]"
                              >
                                <Pencil className="h-3 w-3" /> Editar
                              </button>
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
              {/* Header de la pestaña */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/8 bg-[#0b1220]/60 px-5 py-4">
                <div>
                  <h3 className="text-xs font-black uppercase tracking-wider text-white flex items-center gap-2">
                    <Receipt className="h-4 w-4 text-[#34d399]" />
                    {isAdministrator ? 'Historial y Desglose de Cobros' : 'Historial y Desglose de Cobros del Turno'}
                  </h3>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {isAdministrator
                      ? 'Consulta cobros por fecha y turno. El historial solo está disponible para Administración.'
                      : 'Registro detallado de los cobros realizados durante tu turno actual.'}
                  </p>
                </div>

                {displayedPayments.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-xl border border-white/10 bg-[#0b1220] px-3 py-1.5 text-xs font-bold text-slate-300">
                      Total Cobrado: <strong className="text-[#34d399] font-mono">Bs {displayedPayments.reduce((sum, payment) => sum + Number(payment.amount), 0).toFixed(2)}</strong>
                    </span>
                    <span className="rounded-xl border border-[#7c5cff]/30 bg-[#7c5cff]/15 px-2.5 py-1.5 text-xs font-bold text-[#c4b5fd]">
                      {displayedPayments.length} {displayedPayments.length === 1 ? 'cobro registrado' : 'cobros registrados'}
                    </span>
                  </div>
                )}
              </div>

              {isAdministrator && (
                <div className="flex flex-col gap-2 border-b border-white/8 bg-[#0b1220]/35 p-3 sm:flex-row sm:items-center sm:px-5">
                  <label className="flex items-center gap-2 text-[11px] font-bold text-slate-400">
                    Fecha
                    <input
                      type="date"
                      value={adminPaymentDate}
                      onChange={(e) => setAdminPaymentDate(e.target.value)}
                      className="rounded-lg border border-white/10 bg-[#09101c] px-2 py-1.5 text-xs text-white outline-none focus:border-[#7c5cff]"
                    />
                  </label>
                  <label className="flex items-center gap-2 text-[11px] font-bold text-slate-400">
                    Turno
                    <select
                      value={adminPaymentShift}
                      onChange={(e) => setAdminPaymentShift(e.target.value as 'TODOS' | 'MANANA' | 'TARDE')}
                      className="rounded-lg border border-white/10 bg-[#09101c] px-2 py-1.5 text-xs text-white outline-none focus:border-[#7c5cff]"
                    >
                      <option value="TODOS">Todos</option>
                      <option value="MANANA">Mañana</option>
                      <option value="TARDE">Tarde</option>
                    </select>
                  </label>
                  {(adminPaymentDate || adminPaymentShift !== 'TODOS') && (
                    <button
                      type="button"
                      onClick={() => { setAdminPaymentDate(''); setAdminPaymentShift('TODOS'); }}
                      className="self-start rounded-lg px-2 py-1.5 text-[11px] font-bold text-slate-400 transition hover:bg-white/5 hover:text-white sm:self-auto"
                    >
                      Limpiar filtros
                    </button>
                  )}
                </div>
              )}

              {isLoadingAdminPayments ? (
                <div className="py-12 text-center text-xs text-slate-400">Cargando cobros…</div>
              ) : displayedPayments.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-500">
                  {isAdministrator ? 'No hay cobros para los filtros seleccionados.' : 'Aún no se han registrado cobros en este turno.'}
                </div>
              ) : (
                <>
                  {/* Buscador de cobros por hora / identificador / recibo */}
                  <div className="border-b border-white/8 bg-[#0b1220]/40 p-3 sm:px-5 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                    <div className="relative flex-1 max-w-md">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={paymentSearchQuery}
                        onChange={(e) => setPaymentSearchQuery(e.target.value)}
                        placeholder="Filtrar cobro por hora (ej. 14:30), recibo o notas..."
                        className="w-full rounded-xl border border-white/10 bg-[#09101c] py-2 pl-9 pr-8 text-xs text-white placeholder-slate-500 font-medium focus:border-[#7c5cff] focus:outline-none focus:ring-1 focus:ring-[#7c5cff] transition"
                      />
                      {paymentSearchQuery && (
                        <button
                          type="button"
                          onClick={() => setPaymentSearchQuery('')}
                          aria-label="Limpiar búsqueda"
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white transition p-0.5"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                    <span className="text-[11px] font-mono text-slate-400">
                      Mostrando {filteredPayments.length} de {displayedPayments.length} cobros
                    </span>
                  </div>

                  {filteredPayments.length === 0 ? (
                    <div className="py-12 text-center text-xs text-slate-400 space-y-2">
                      <p>No se encontraron cobros que coincidan con &ldquo;{paymentSearchQuery}&rdquo;.</p>
                      <button
                        type="button"
                        onClick={() => setPaymentSearchQuery('')}
                        className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:bg-white/10 hover:text-white transition"
                      >
                        Limpiar filtro
                      </button>
                    </div>
                  ) : (
                    <>
                      {/* Vista Móvil: Tarjetas */}
                      <div className="divide-y divide-white/6 md:hidden">
                        {filteredPayments.map((p) => {
                          const cashierName = p.user?.firstName || p.user?.username || 'Cajero';
                          const isExternal = Boolean(
                            p.stay?.notes?.includes('VENTA_EXTERNA') ||
                            p.notes?.includes('VENTA_EXTERNA') ||
                            p.notes?.includes('Venta Externa') ||
                            (p.stay && p.stay.requestedHours === 0)
                          );
                          const groupIdent = p.stay?.clientName || formatStrict24h(p.startTime, 'Grupo');
                          const pCount = isExternal ? 1 : (p.peopleCount || (p.details ? p.details.filter((d) => d.type === 'ESTADIA').length : null) || 1);
                          const endHour = formatStrict24h(p.endTime || p.createdAt);
                          let totalMins = p.totalMinutes || (p.details ? Math.max(0, ...p.details.map((d) => d.totalMinutes || 0)) : 0) || 0;
                          if (isExternal && totalMins === 0 && p.startTime) {
                            try {
                              const startMs = new Date(p.startTime).getTime();
                              const endMs = new Date(p.endTime || p.createdAt).getTime();
                              totalMins = Math.max(1, Math.round((endMs - startMs) / 60000));
                            } catch {}
                          }

                          return (
                            <div key={p.id} className="p-4 space-y-3">
                              {/* Cabecera Móvil */}
                              <div className="flex items-start justify-between gap-2">
                                <div>

                                  <h4 className="mt-0.5 text-sm font-black text-white flex items-center gap-1.5">
                                    <Clock3 className="h-3.5 w-3.5 text-[#38bdf8]" />
                                    {groupIdent}
                                    {isExternal && (
                                      <span className="rounded-full bg-emerald-500/15 border border-emerald-500/30 px-1.5 py-0.5 text-[9px] font-bold text-emerald-400">
                                        Venta Externa
                                      </span>
                                    )}
                                  </h4>
                                  <p className="text-[11px] text-slate-400">
                                    Cajero: <strong className="text-slate-300">{cashierName}</strong>
                                  </p>
                                </div>

                                <div className="text-right">
                                  <span className="block text-base font-black text-[#34d399] font-mono">
                                    Bs {Number(p.amount).toFixed(2)}
                                  </span>
                                  {p.isAmountModified && p.modificationReason && (
                                    <span className="mt-0.5 inline-flex items-center gap-1 rounded-md border border-amber-500/35 bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-bold text-amber-300">
                                      <AlertTriangle className="h-2.5 w-2.5 shrink-0" />
                                      {p.modificationReason}
                                    </span>
                                  )}
                                  <span
                                    className={`mt-0.5 inline-block rounded-full px-2 py-0.5 text-[9px] font-black uppercase ${p.method === 'QR'
                                      ? 'border border-[#818cf8]/30 bg-[#7c5cff]/15 text-[#a78bfa]'
                                      : p.method === 'MIXTO'
                                        ? 'border border-amber-500/30 bg-amber-500/15 text-amber-300'
                                        : 'border border-[#34d399]/30 bg-[#34d399]/10 text-[#6ee7b7]'
                                      }`}
                                  >
                                    {p.method}
                                  </span>
                                </div>
                              </div>

                              {/* Métricas rápidas */}
                              <div className="grid grid-cols-3 gap-2 rounded-xl border border-white/6 bg-[#0b1220]/60 p-2.5 text-center text-[11px]">
                                <div>
                                  <span className="block text-[10px] text-slate-500 uppercase">Personas</span>
                                  <strong className="text-white font-bold">{pCount} pers.</strong>
                                </div>
                                <div>
                                  <span className="block text-[10px] text-slate-500 uppercase">Hora Salida</span>
                                  <strong className="text-[#38bdf8] font-mono">{endHour}</strong>
                                </div>
                                <div>
                                  <span className="block text-[10px] text-slate-500 uppercase">Permanencia</span>
                                  <strong className="text-[#a78bfa] font-mono">{totalMins > 0 ? `${totalMins} min` : '--'}</strong>
                                </div>
                              </div>

                              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                <button
                                  type="button"
                                  onClick={() => setReceiptModalPayment(p)}
                                  className="flex items-center justify-center gap-2 rounded-xl border border-[#34d399]/30 bg-[#34d399]/10 py-2.5 text-xs font-black text-[#6ee7b7] transition hover:bg-[#34d399]/20"
                                  title="Ver Comprobante / Ticket"
                                >
                                  <Receipt className="h-4 w-4" />
                                  Ver Ticket / Comprobante
                                </button>
                                {canCorrectPaymentMethod(p) && (
                                  <button
                                    type="button"
                                    onClick={() => setPaymentMethodCorrection(p)}
                                    className="flex items-center justify-center gap-2 rounded-xl border border-[#38bdf8]/30 bg-[#38bdf8]/10 py-2.5 text-xs font-black text-[#7dd3fc] transition hover:bg-[#38bdf8]/20"
                                  >
                                    <Pencil className="h-3.5 w-3.5" /> Corregir medio
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Vista Desktop: Tabla */}
                      <div className="hidden overflow-x-auto md:block">
                        <table className="w-full text-left text-xs">
                          <thead className="border-b border-white/8 bg-[#0b1220]/80 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            <tr>
                              <th className="px-4 py-3.5">Grupo</th>
                              <th className="px-4 py-3.5">Cajero</th>
                              <th className="px-4 py-3.5 text-center">Personas</th>
                              <th className="px-4 py-3.5 text-center">Hora Final</th>
                              <th className="px-4 py-3.5 text-center">Permanencia</th>
                              <th className="px-4 py-3.5 text-center">Método</th>
                              <th className="px-4 py-3.5 text-right">Monto Total</th>
                              <th className="px-4 py-3.5 text-center">Acciones</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-white/6">
                            {filteredPayments.map((p) => {
                              const cashierName = p.user?.username || p.user?.firstName || 'Cajero';
                              const isExternal = Boolean(
                                p.stay?.notes?.includes('VENTA_EXTERNA') ||
                                p.notes?.includes('VENTA_EXTERNA') ||
                                p.notes?.includes('Venta Externa') ||
                                (p.stay && p.stay.requestedHours === 0)
                              );
                              const groupIdent = p.stay?.clientName || formatStrict24h(p.startTime, 'Grupo');
                              const pCount = isExternal ? 1 : (p.peopleCount || (p.details ? p.details.filter((d) => d.type === 'ESTADIA').length : null) || 1);
                              const endHour = formatStrict24h(p.endTime || p.createdAt);
                              let totalMins = p.totalMinutes || (p.details ? Math.max(0, ...p.details.map((d) => d.totalMinutes || 0)) : 0) || 0;
                              if (isExternal && totalMins === 0 && p.startTime) {
                                try {
                                  const startMs = new Date(p.startTime).getTime();
                                  const endMs = new Date(p.endTime || p.createdAt).getTime();
                                  totalMins = Math.max(1, Math.round((endMs - startMs) / 60000));
                                } catch {}
                              }
                              const cashPortion = p.amountCash !== null && p.amountCash !== undefined ? Number(p.amountCash) : (p.method === 'EFECTIVO' ? Number(p.amount) : 0);
                              const qrPortion = p.amountQr !== null && p.amountQr !== undefined ? Number(p.amountQr) : (p.method === 'QR' ? Number(p.amount) : 0);

                              return (
                                <tr key={p.id} className="transition hover:bg-white/4">
                                  {/* Grupo / Inicio */}
                                  <td className="px-4 py-3.5">
                                    <span className="block font-black text-white text-xs truncate max-w-[150px] flex items-center gap-1.5">
                                      <Clock3 className="h-3.5 w-3.5 text-[#38bdf8] shrink-0" />
                                      {groupIdent}
                                      {isExternal && (
                                        <span className="rounded-full bg-emerald-500/15 border border-emerald-500/30 px-1.5 py-0.5 text-[9px] font-bold text-emerald-400">
                                          Externa
                                        </span>
                                      )}
                                    </span>

                                  </td>

                                  {/* Cajero */}
                                  <td className="px-4 py-3.5">
                                    <span className="font-bold text-slate-200 flex items-center gap-1.5">
                                      <User className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                                      {cashierName}
                                    </span>
                                  </td>

                                  {/* Personas */}
                                  <td className="px-4 py-3.5 text-center">
                                    <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-[#0b1220] px-2.5 py-0.5 text-[11px] font-bold text-slate-200">
                                      <Users className="h-3 w-3 text-[#38bdf8]" />
                                      {pCount} {pCount === 1 ? 'persona' : 'personas'}
                                    </span>
                                  </td>

                                  {/* Hora Final */}
                                  <td className="px-4 py-3.5 text-center font-mono font-bold text-[#38bdf8]">
                                    {endHour}
                                  </td>

                                  {/* Permanencia */}
                                  <td className="px-4 py-3.5 text-center">
                                    <span className="font-mono text-slate-300 font-bold">
                                      {totalMins > 0 ? `${totalMins} min` : '--'}
                                    </span>
                                  </td>

                                  {/* Método */}
                                  <td className="px-4 py-3.5 text-center">
                                    <div className="inline-flex flex-col items-center">
                                      <span
                                        className={`rounded-full px-2.5 py-0.5 text-[9.5px] font-black uppercase ${p.method === 'QR'
                                          ? 'border border-[#818cf8]/30 bg-[#7c5cff]/15 text-[#a78bfa]'
                                          : p.method === 'MIXTO'
                                            ? 'border border-amber-500/30 bg-amber-500/15 text-amber-300'
                                            : 'border border-[#34d399]/30 bg-[#34d399]/10 text-[#6ee7b7]'
                                          }`}
                                      >
                                        {p.method}
                                      </span>
                                      {p.method === 'MIXTO' && (
                                        <span className="text-[9.5px] font-mono text-slate-400 mt-0.5">
                                          EF: {cashPortion.toFixed(0)} · QR: {qrPortion.toFixed(0)}
                                        </span>
                                      )}
                                    </div>
                                  </td>

                                  {/* Monto Total */}
                                  <td className="px-4 py-3.5 text-right font-mono">
                                    <span className="block font-black text-sm text-[#34d399]">
                                      Bs {Number(p.amount).toFixed(2)}
                                    </span>
                                    {p.isAmountModified && p.modificationReason && (
                                      <span className="mt-1 inline-flex items-center gap-1 rounded-md border border-amber-500/35 bg-amber-500/15 px-2 py-0.5 text-[9.5px] font-bold text-amber-300 whitespace-nowrap">
                                        <AlertTriangle className="h-2.5 w-2.5 shrink-0 text-amber-400" />
                                        {p.modificationReason}
                                      </span>
                                    )}
                                  </td>

                                  {/* Acciones */}
                                  <td className="px-4 py-3.5 text-center">
                                    <div className="flex justify-center gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => setReceiptModalPayment(p)}
                                        className="flex items-center justify-center gap-1.5 rounded-xl border border-[#34d399]/30 bg-[#34d399]/10 px-3 py-1.5 text-[11px] font-black text-[#6ee7b7] transition hover:bg-[#34d399]/20"
                                        title="Ver Comprobante / Ticket"
                                      >
                                        <Receipt className="h-3.5 w-3.5" /> Ticket
                                      </button>
                                      {canCorrectPaymentMethod(p) && (
                                        <button
                                          type="button"
                                          onClick={() => setPaymentMethodCorrection(p)}
                                          className="rounded-xl border border-[#38bdf8]/30 bg-[#38bdf8]/10 p-1.5 text-[#7dd3fc] transition hover:bg-[#38bdf8]/20"
                                          title="Corregir método de pago"
                                          aria-label="Corregir método de pago"
                                        >
                                          <Pencil className="h-3.5 w-3.5" />
                                        </button>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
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
          availableCash={totalCashBalance}
          availableQr={totalQrBalance}
          isOpen={isMovementModalOpen || Boolean(movementToEdit)}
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b1220]/80 p-4 backdrop-blur-sm">
          <div className="flex max-h-[85vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#121a2e] shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 bg-[#0b1220] px-5 py-4">
              <div>
                <h2 className="flex items-center gap-2 text-base font-black text-white">
                  <History className="h-5 w-5 text-[#fcd34d]" /> Histórico de cierres
                </h2>
                <p className="mt-0.5 text-[11px] text-slate-400">Solo visible para Administración.</p>
              </div>
              <button type="button" onClick={() => setIsHistoryOpen(false)} className="rounded-lg p-2 text-slate-400 transition hover:bg-white/10 hover:text-white" aria-label="Cerrar histórico">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="overflow-auto">
              {isLoadingHistory ? (
                <p className="p-10 text-center text-sm text-slate-400">Cargando cierres…</p>
              ) : shiftHistory.length === 0 ? (
                <p className="p-10 text-center text-sm text-slate-400">Aún no hay turnos cerrados registrados.</p>
              ) : (
                <table className="min-w-[1040px] w-full text-left text-xs">
                  <thead className="sticky top-0 bg-[#0b1220] text-[10px] font-black uppercase tracking-wider text-slate-400">
                    <tr>
                      <th className="px-4 py-3">Fecha y turno</th>
                      <th className="px-4 py-3">Horarios</th>
                      <th className="px-4 py-3 text-right">Personas atendidas</th>
                      <th className="px-4 py-3 text-right">Apertura</th>
                      <th className="px-4 py-3 text-right">Cierre físico</th>
                      <th className="px-4 py-3 text-right">Cierre QR</th>
                      <th className="px-4 py-3 text-right">Cierre total</th>
                      <th className="px-4 py-3 text-right">Sueltos siguiente turno</th>
                      <th className="px-4 py-3">Responsables</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/6">
                    {shiftHistory.filter((item) => item.status === 'CERRADO').map((item) => {
                      const physicalClosing = item.actualCash ?? 0;
                      const qrClosing = item.totalQr ?? 0;
                      const totalClosing = physicalClosing + qrClosing;

                      return (
                        <tr key={item.id} className="hover:bg-white/4">
                          <td className="px-4 py-3 font-bold text-white">
                            {new Date(item.openedAt).toLocaleDateString('es-BO')} · {item.shiftType === 'MANANA' ? 'Mañana' : 'Tarde'}
                          </td>
                          <td className="px-4 py-3 text-slate-400">
                            {formatStrict24h(item.openedAt)} — {item.closedAt ? formatStrict24h(item.closedAt) : '—'}
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-bold text-violet-200">{item.attendedPeople}</td>
                          <td className="px-4 py-3 text-right font-mono text-slate-200">Bs {item.initialCash.toFixed(2)}</td>
                          <td className="px-4 py-3 text-right font-mono font-bold text-white">Bs {physicalClosing.toFixed(2)}</td>
                          <td className="px-4 py-3 text-right font-mono text-[#67e8f9]">Bs {qrClosing.toFixed(2)}</td>
                          <td className="px-4 py-3 text-right font-mono font-black text-emerald-300">Bs {totalClosing.toFixed(2)}</td>
                          <td className="px-4 py-3 text-right font-mono text-[#fcd34d]">Bs {item.cashCarryover.toFixed(2)}</td>
                          <td className="px-4 py-3 text-slate-400">@{item.openedBy?.username || '—'} → @{item.closedBy?.username || '—'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b1220]/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#121a2e] shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
              <div>
                <h2 className="text-sm font-black text-white">Corregir medio de pago</h2>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  Bs {Number(paymentMethodCorrection.amount).toFixed(2)} · solo durante el turno abierto
                </p>
              </div>
              <button
                type="button"
                disabled={isCorrectingPaymentMethod}
                onClick={() => setPaymentMethodCorrection(null)}
                className="rounded-lg p-2 text-slate-400 transition hover:bg-white/10 hover:text-white disabled:opacity-50"
                aria-label="Cerrar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 p-5">
              <p className="text-xs text-slate-300">
                Selecciona el medio correcto. No se modifica el monto ni los conceptos cobrados; el cambio queda registrado en auditoría.
              </p>
              <div className="grid grid-cols-2 gap-3">
                {(['EFECTIVO', 'QR'] as const).map((method) => (
                  <button
                    key={method}
                    type="button"
                    disabled={isCorrectingPaymentMethod || paymentMethodCorrection.method === method}
                    onClick={() => handleCorrectPaymentMethod(method)}
                    className={`rounded-xl border px-3 py-3 text-xs font-black transition disabled:cursor-not-allowed disabled:opacity-45 ${method === 'QR'
                      ? 'border-[#818cf8]/35 bg-[#7c5cff]/15 text-[#c4b5fd] hover:bg-[#7c5cff]/25'
                      : 'border-[#34d399]/35 bg-[#34d399]/10 text-[#6ee7b7] hover:bg-[#34d399]/20'
                      }`}
                  >
                    {isCorrectingPaymentMethod ? 'Guardando…' : method === 'QR' ? 'Cambiar a QR' : 'Cambiar a efectivo'}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal de Comprobante / Ticket de Cobro ── */}
      {receiptModalPayment && (() => {
        const cashierName = receiptModalPayment.user?.firstName || receiptModalPayment.user?.username || 'Cajero';
        const groupIdent = receiptModalPayment.stay?.clientName || formatStrict24h(receiptModalPayment.startTime, 'Grupo');
        const pCount = receiptModalPayment.peopleCount || (receiptModalPayment.details ? receiptModalPayment.details.filter(d => d.type === 'ESTADIA').length : 1);
        const startHour = formatStrict24h(receiptModalPayment.startTime || receiptModalPayment.stay?.startTime);
        const endHour = formatStrict24h(receiptModalPayment.endTime || receiptModalPayment.createdAt);
        const totalMins = receiptModalPayment.totalMinutes || (receiptModalPayment.details ? Math.max(0, ...receiptModalPayment.details.map(d => d.totalMinutes || 0)) : 0);

        const stayDetails = (receiptModalPayment.details || []).filter(d => d.type === 'ESTADIA');
        const prodDetails = (receiptModalPayment.details || []).filter(d => d.type === 'PRODUCTO');
        const otherDetails = (receiptModalPayment.details || []).filter(d => d.type === 'OTRO');
        const hasStructuredDetails = (receiptModalPayment.details && receiptModalPayment.details.length > 0);

        const cashPortion = receiptModalPayment.amountCash !== null && receiptModalPayment.amountCash !== undefined
          ? Number(receiptModalPayment.amountCash)
          : (receiptModalPayment.method === 'EFECTIVO' ? Number(receiptModalPayment.amount) : 0);
        const qrPortion = receiptModalPayment.amountQr !== null && receiptModalPayment.amountQr !== undefined
          ? Number(receiptModalPayment.amountQr)
          : (receiptModalPayment.method === 'QR' ? Number(receiptModalPayment.amount) : 0);

        const staySubtotal = stayDetails.reduce((sum, d) => sum + Number(d.subtotal), 0);
        const prodSubtotal = prodDetails.reduce((sum, d) => sum + Number(d.subtotal), 0);

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b1220]/85 backdrop-blur-md p-4 animate-fade-in">
            <div className="w-full max-w-md rounded-[1.8rem] border border-white/10 bg-[#121a2e] text-slate-100 shadow-[0_25px_80px_rgba(0,0,0,.7)] overflow-hidden flex flex-col max-h-[90vh]">
              {/* Cabecera del Modal */}
              <div className="flex items-center justify-between border-b border-white/10 bg-[#0b1220]/90 px-6 py-4">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#34d399]/30 to-[#058148]/30 border border-[#34d399]/40 text-[#34d399]">
                    <Receipt className="h-4.5 w-4.5" />
                  </div>
                  <div>
                    <h3 className="text-xs font-black uppercase tracking-wider text-white">
                      Comprobante de Pago
                    </h3>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setReceiptModalPayment(null)}
                  className="rounded-xl bg-white/5 p-1.5 text-white/70 transition hover:bg-white/15 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Contenido tipo Ticket Presentable */}
              <div className="p-6 space-y-4 overflow-y-auto font-sans text-xs flex-1">
                {/* Banner de Marca */}
                <div className="text-center rounded-2xl border border-white/8 bg-[#0b1220]/70 p-4 relative overflow-hidden">
                  <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#0387C0] via-[#7c5cff] to-[#34d399]" />
                  <h4 className="text-base font-black tracking-widest text-white uppercase font-sans">
                    Jararankhu Anticafé
                  </h4>

                  <div className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-0.5 text-[10.5px] font-mono text-slate-300">
                    <Clock3 className="h-3 w-3 text-[#34d399]" />
                    <span>Emisión: {formatDateTime(receiptModalPayment.createdAt)}</span>
                  </div>
                </div>

                {/* Tarjeta de Datos del Grupo y Atendido por */}
                <div className="rounded-2xl border border-white/8 bg-[#0b1220]/50 p-4 space-y-2.5">
                  <div className="flex items-center justify-between border-b border-white/6 pb-2">
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                      Información del Grupo
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#38bdf8]">
                      <Users className="h-3.5 w-3.5" />
                      {pCount} {pCount === 1 ? 'persona' : 'personas'}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="block text-[10px] text-slate-400 uppercase">Grupo / Cliente</span>
                      <strong className="text-white font-black truncate block">{groupIdent}</strong>
                    </div>
                    <div>
                      <span className="block text-[10px] text-slate-400 uppercase">Atendido por</span>
                      <strong className="text-slate-200 font-bold truncate block">{cashierName}</strong>
                    </div>
                    <div>
                      <span className="block text-[10px] text-slate-400 uppercase">Horario</span>
                      <strong className="text-white font-mono text-[11px]">
                        {startHour} → {endHour}
                      </strong>
                    </div>
                    <div>
                      <span className="block text-[10px] text-slate-400 uppercase">Permanencia Total</span>
                      <strong className="text-[#a78bfa] font-mono text-[11px]">
                        {totalMins > 0 ? `${totalMins} min (${formatMinutes(totalMins)})` : '--'}
                      </strong>
                    </div>
                  </div>
                </div>

                {/* Bloque Exclusivo: Monto Modificado Manualmente (solo si aplica) */}
                {(receiptModalPayment.isAmountModified || receiptModalPayment.modificationReason) && (
                  <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-3.5 space-y-2 animate-fade-in">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-black uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                        <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />
                        Monto Total Modificado
                      </span>
                      {receiptModalPayment.originalAmount !== null && receiptModalPayment.originalAmount !== undefined && (
                        <span className="font-mono text-[11px] text-slate-400">
                          Original: <strong className="text-white">Bs {Number(receiptModalPayment.originalAmount).toFixed(2)}</strong>
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between text-xs pt-1.5 border-t border-amber-500/20">
                      <span className="text-slate-300">Justificación autorizada:</span>
                      <span className="rounded-lg bg-amber-400/20 border border-amber-400/40 px-2.5 py-0.5 text-xs font-black text-amber-200">
                        {receiptModalPayment.modificationReason || 'Modificado manualmente'}
                      </span>
                    </div>
                  </div>
                )}

                {/* Desglose Detallado */}
                <div className="space-y-3">
                  {hasStructuredDetails ? (
                    <>
                      {/* Sección Estadías */}
                      {stayDetails.length > 0 && (
                        <div className="rounded-2xl border border-[#7c5cff]/20 bg-[#7c5cff]/5 p-3.5 space-y-2">
                          <div className="flex items-center justify-between border-b border-[#7c5cff]/15 pb-1.5">
                            <span className="text-[10.5px] font-black uppercase tracking-wider text-[#c4b5fd] flex items-center gap-1.5">
                              <Users className="h-3.5 w-3.5 text-[#818cf8]" />
                              Estadía de Integrantes ({stayDetails.length})
                            </span>
                            <span className="font-mono font-bold text-[#34d399] text-xs">
                              Bs {staySubtotal.toFixed(2)}
                            </span>
                          </div>
                          <div className="space-y-1.5 divide-y divide-white/4">
                            {stayDetails.map((d) => (
                              <div key={d.id} className="pt-1.5 first:pt-0 flex items-center justify-between text-xs">
                                <div>
                                  <span className="font-semibold text-white">{d.description}</span>

                                </div>
                                <span className="font-mono font-bold text-white">
                                  Bs {Number(d.subtotal).toFixed(2)}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Sección Consumos */}
                      {prodDetails.length > 0 && (
                        <div className="rounded-2xl border border-amber-500/20 bg-amber-500/5 p-3.5 space-y-2">
                          <div className="flex items-center justify-between border-b border-amber-500/15 pb-1.5">
                            <span className="text-[10.5px] font-black uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                              <Coffee className="h-3.5 w-3.5 text-amber-400" />
                              Consumos de Cafetería ({prodDetails.length})
                            </span>
                            <span className="font-mono font-bold text-amber-300 text-xs">
                              Bs {prodSubtotal.toFixed(2)}
                            </span>
                          </div>
                          <div className="space-y-1.5 divide-y divide-white/4">
                            {prodDetails.map((d) => (
                              <div key={d.id} className="pt-1.5 first:pt-0 flex items-center justify-between text-xs">
                                <div>
                                  <span className="font-semibold text-white">
                                    {d.quantity > 1 ? `${d.quantity}x ` : ''}{d.description}
                                  </span>

                                </div>
                                <span className="font-mono font-bold text-amber-300">
                                  Bs {Number(d.subtotal).toFixed(2)}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Otros detalles */}
                      {otherDetails.length > 0 && (
                        <div className="rounded-2xl border border-white/8 bg-[#0b1220]/40 p-3 space-y-1.5">
                          {otherDetails.map((d) => (
                            <div key={d.id} className="flex items-center justify-between text-xs">
                              <span className="text-slate-200">{d.description}</span>
                              <span className="font-mono font-bold text-white">Bs {Number(d.subtotal).toFixed(2)}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="rounded-2xl border border-white/8 bg-[#0b1220]/40 p-3.5 space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-white">• Estadía de {receiptModalPayment.stay?.clientName || 'Cliente'}</span>
                        <span className="font-mono font-bold text-[#34d399]">Bs {Number(receiptModalPayment.amount).toFixed(2)}</span>
                      </div>
                      {receiptModalPayment.notes && (
                        <p className="text-[10.5px] text-slate-400 italic pt-1 border-t border-white/6">{receiptModalPayment.notes}</p>
                      )}
                    </div>
                  )}
                </div>

                {/* Métodos de Pago */}
                <div className="rounded-2xl border border-white/8 bg-[#0b1220]/60 p-3.5 space-y-2">
                  <span className="block text-[10px] font-black uppercase tracking-wider text-slate-400">
                    Método de Pago Liquidado
                  </span>

                  <div className="space-y-1.5 text-xs">
                    {cashPortion > 0 && (
                      <div className="flex items-center justify-between text-slate-200">
                        <span className="flex items-center gap-1.5">
                          <Banknote className="h-3.5 w-3.5 text-[#34d399]" />
                          Efectivo:
                        </span>
                        <strong className="font-mono text-white">Bs {cashPortion.toFixed(2)}</strong>
                      </div>
                    )}
                    {qrPortion > 0 && (
                      <div className="flex items-center justify-between text-slate-200">
                        <span className="flex items-center gap-1.5">
                          <QrCode className="h-3.5 w-3.5 text-[#818cf8]" />
                          Transferencia QR:
                        </span>
                        <strong className="font-mono text-[#a78bfa]">Bs {qrPortion.toFixed(2)}</strong>
                      </div>
                    )}
                    {cashPortion === 0 && qrPortion === 0 && (
                      <div className="flex items-center justify-between text-slate-200">
                        <span>{receiptModalPayment.method}:</span>
                        <strong className="font-mono text-white">Bs {Number(receiptModalPayment.amount).toFixed(2)}</strong>
                      </div>
                    )}
                    {receiptModalPayment.change !== null && receiptModalPayment.change !== undefined && Number(receiptModalPayment.change) > 0 && (
                      <div className="flex items-center justify-between text-slate-400 text-[11px] pt-1 border-t border-white/6">
                        <span>Cambio entregado:</span>
                        <span className="font-mono font-bold text-slate-300">Bs {Number(receiptModalPayment.change).toFixed(2)}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Gran Total */}
                <div className="rounded-2xl border border-[#34d399]/40 bg-gradient-to-r from-[#058148]/20 via-[#34d399]/15 to-[#0387C0]/20 p-4 flex items-center justify-between">
                  <div>
                    <span className="block text-[10px] font-black uppercase tracking-wider text-[#34d399]">
                      Total Pagado
                    </span>
                    <span className="text-[11px] text-slate-300">
                      Cuenta completamente liquidada
                    </span>
                  </div>
                  <span className="text-2xl font-black text-[#34d399] font-mono">
                    Bs {Number(receiptModalPayment.amount).toFixed(2)}
                  </span>
                </div>

              </div>

              {/* Botones de Acción */}
              <div className="flex items-center gap-3 border-t border-white/10 bg-[#0b1220]/90 p-4">
                <button
                  type="button"
                  onClick={() => setReceiptModalPayment(null)}
                  className="flex-1 rounded-xl border border-white/10 bg-white/5 py-2.5 text-xs font-bold text-slate-300 transition hover:bg-white/10"
                >
                  Cerrar
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0387C0] via-[#7c5cff] to-[#34d399] py-2.5 text-xs font-black text-white shadow-lg transition hover:brightness-110 active:scale-95"
                >
                  <Printer className="h-4 w-4" />
                  Imprimir Ticket
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
