'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Banknote,
  CheckCircle2,
  Coffee,
  Gift,
  Minus,
  Plus,
  QrCode,
  RotateCcw,
  ShoppingBag,
  User,
  Users,
  X,
} from 'lucide-react';
import {
  getPricingForMinutes,
  getComplimentaryPerks,
  PricingSchemeModel,
} from '@/lib/stay-pricing';
import { getErrorMessage } from '@/lib/errors';

export const MODIFICATION_REASONS = [
  'Salida de horario',
  'Autorización superior',
  'Promoción jararankhu',
  'Cortesía autorizada',
] as const;

export type ModificationReason = (typeof MODIFICATION_REASONS)[number];

export interface AdditionalOrderItem {
  id: string;
  menuItemId: number;
  name: string;
  /** Unidades base que aún faltan liquidar; es 0 cuando la bebida es cortesía. */
  quantity: number;
  totalQuantity?: number;
  paidQuantity?: number;
  upsizeQuantity?: number;
  totalUpsizeQuantity?: number;
  paidUpsizeQuantity?: number;
  upsizeUnitPrice?: number | null;
  notes?: string | null;
  isComplimentary: boolean;
  isPaid?: boolean;
  paidAt?: string | null;
  unitPrice?: number | null;
}

export interface StayMemberPendingItem {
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

export interface PendingStay {
  id: string;
  stayId?: string;
  clientName: string;
  peopleCount: number;
  startTime?: string | null;
  endTime?: string | null;
  status?: string;
  paymentStatus?: string;
  totalMinutes?: number | null;
  timeCost?: number | null;
  paidAmount?: number | null;
  remainingBalance?: number | null;
  stayMemberId?: string | null;
  stayMemberIds?: string[] | null;
  memberName?: string | null;
  selectedMembersList?: Array<{ id: string; name: string; totalMinutes?: number | null; status?: string }>;
  members?: StayMemberPendingItem[];
  finalizedUnpaidCount?: number;
  activeMembersCount?: number;
  paidMembersCount?: number;
  additionalOrders?: AdditionalOrderItem[];
  selectedOrderItemsList?: AdditionalOrderItem[];
  selectedOrderItemIds?: string[];
  isFullGroup?: boolean;
  isExternalSale?: boolean;
  notes?: string | null;
  requestedHours?: number | null;
}

interface PaymentModalProps {
  stay: PendingStay;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  apiFetch: <T = unknown>(endpoint: string, options?: RequestInit) => Promise<T>;
  activePricingScheme?: PricingSchemeModel | null;
}

export function PaymentModal({
  stay,
  isOpen,
  onClose,
  onSuccess,
  apiFetch,
  activePricingScheme,
}: PaymentModalProps) {
  const [pricingScheme, setPricingScheme] = useState<PricingSchemeModel | null>(
    activePricingScheme || null,
  );

  useEffect(() => {
    if (activePricingScheme) {
      setPricingScheme(activePricingScheme);
    } else if (isOpen) {
      apiFetch<PricingSchemeModel | null>('/settings/pricing/active')
        .then((s) => setPricingScheme(s))
        .catch(() => {});
    }
  }, [activePricingScheme, isOpen, apiFetch]);

  // Pedidos adicionales del grupo
  const allOrders = useMemo(() => stay.additionalOrders || [], [stay.additionalOrders]);
  const areAdditionalSelectionsLocked = Boolean(stay.isFullGroup);

  // Cantidad de cada adicional que se liquida en este pago.
  const [selectedProductQuantities, setSelectedProductQuantities] = useState<Record<string, number>>({});
  const [selectedUpsizeQuantities, setSelectedUpsizeQuantities] = useState<Record<string, number>>({});

  // Inicializar selección según sea cobro total o cobro parcial
  useEffect(() => {
    if (stay.isFullGroup) {
      // Si se cobra el grupo completo, preseleccionar todas las unidades pendientes.
      setSelectedProductQuantities(
        Object.fromEntries(allOrders.filter((o) => !o.isPaid).map((o) => [o.id, o.quantity])),
      );
      setSelectedUpsizeQuantities(
        Object.fromEntries(allOrders.filter((o) => !o.isPaid).map((o) => [o.id, o.upsizeQuantity || 0])),
      );
    } else {
      // Los ítems previamente seleccionados se inicializan con toda su cantidad pendiente.
      setSelectedProductQuantities(
        Object.fromEntries(
          (stay.selectedOrderItemIds || [])
            .map((id) => allOrders.find((item) => item.id === id))
            .filter((item): item is AdditionalOrderItem => Boolean(item && !item.isPaid))
            .map((item) => [item.id, item.quantity]),
        ),
      );
      setSelectedUpsizeQuantities(
        Object.fromEntries(
          (stay.selectedOrderItemIds || [])
            .map((id) => allOrders.find((item) => item.id === id))
            .filter((item): item is AdditionalOrderItem => Boolean(item && !item.isPaid))
            .map((item) => [item.id, item.upsizeQuantity || 0]),
        ),
      );
    }
  }, [stay.id, stay.isFullGroup, stay.selectedOrderItemIds, allOrders]);

  // Alternar un producto: al marcarlo se cobra todo lo pendiente; luego el
  // cajero puede bajar la cantidad con los controles − / +.
  const toggleProduct = (productId: string) => {
    const target = allOrders.find((o) => o.id === productId);
    if (areAdditionalSelectionsLocked || !target || target.isPaid) return;

    const shouldSelect = !(
      (selectedProductQuantities[productId] || 0) > 0 ||
      (selectedUpsizeQuantities[productId] || 0) > 0
    );
    setSelectedProductQuantities((prev) => ({ ...prev, [productId]: shouldSelect ? target.quantity : 0 }));
    setSelectedUpsizeQuantities((prev) => ({ ...prev, [productId]: shouldSelect ? target.upsizeQuantity || 0 : 0 }));
  };

  const setProductQuantity = (productId: string, quantity: number) => {
    const target = allOrders.find((item) => item.id === productId);
    if (areAdditionalSelectionsLocked || !target || target.isPaid) return;
    const nextQuantity = Math.max(0, Math.min(target.quantity, quantity));
    setSelectedProductQuantities((prev) => ({ ...prev, [productId]: nextQuantity }));
    setSelectedUpsizeQuantities((prev) => ({
      ...prev,
      [productId]: Math.min(
        prev[productId] || 0,
        Math.max(0, (target.paidQuantity || 0) + nextQuantity - (target.paidUpsizeQuantity || 0)),
      ),
    }));
  };

  const setUpsizeQuantity = (productId: string, quantity: number) => {
    const target = allOrders.find((item) => item.id === productId);
    if (areAdditionalSelectionsLocked || !target || target.isPaid) return;
    const selectedProductQuantity = selectedProductQuantities[productId] || 0;
    const coveredDrinks = target.isComplimentary
      ? target.totalQuantity ?? target.quantity
      : (target.paidQuantity || 0) + selectedProductQuantity;
    const maxUpsizes = Math.min(
      target.upsizeQuantity || 0,
      Math.max(0, coveredDrinks - (target.paidUpsizeQuantity || 0)),
    );
    setSelectedUpsizeQuantities((prev) => ({
      ...prev,
      [productId]: Math.max(0, Math.min(maxUpsizes, quantity)),
    }));
  };

  // Alternar selección de todos los consumos adicionales impagos
  const toggleAllUnpaidProducts = () => {
    if (areAdditionalSelectionsLocked) return;
    const unpaidItems = allOrders.filter((o) => !o.isPaid);
    const areAllSelected =
      unpaidItems.length > 0 && unpaidItems.every((item) =>
        selectedProductQuantities[item.id] === item.quantity &&
        selectedUpsizeQuantities[item.id] === (item.upsizeQuantity || 0),
      );
    if (areAllSelected) {
      setSelectedProductQuantities({});
      setSelectedUpsizeQuantities({});
    } else {
      setSelectedProductQuantities(Object.fromEntries(unpaidItems.map((item) => [item.id, item.quantity])));
      setSelectedUpsizeQuantities(Object.fromEntries(unpaidItems.map((item) => [item.id, item.upsizeQuantity || 0])));
    }
  };

  const isExternalSale = Boolean(
    stay.isExternalSale ||
    stay.notes?.includes('VENTA_EXTERNA') ||
    stay.clientName?.toLowerCase().includes('venta externa'),
  );

  // ─── 1. Cálculo de Tiempo e Integrantes ───
  const membersPricing = useMemo(() => {
    if (isExternalSale) {
      return [];
    }

    if (stay.selectedMembersList && stay.selectedMembersList.length > 0) {
      return stay.selectedMembersList.map((m) => {
        const mins = m.totalMinutes || 1;
        const price = getPricingForMinutes(mins, pricingScheme);
        const perks = getComplimentaryPerks(mins, pricingScheme);
        return {
          id: m.id,
          name: m.name,
          minutes: mins,
          price,
          perks,
        };
      });
    }

    if (stay.members && stay.members.length > 0) {
      const unpaid = stay.members.filter((m) => m.paymentStatus !== 'PAGADO');
      return unpaid.map((m) => {
        const mins = m.totalMinutes || m.elapsedMinutes || 1;
        const price = getPricingForMinutes(mins, pricingScheme);
        const perks = getComplimentaryPerks(mins, pricingScheme);
        return {
          id: m.id,
          name: m.name,
          minutes: mins,
          price,
          perks,
        };
      });
    }

    // Caso legacy general de grupo
    const mins = stay.totalMinutes || 1;
    const price = getPricingForMinutes(mins, pricingScheme);
    const perks = getComplimentaryPerks(mins, pricingScheme);
    return [
      {
        id: stay.id,
        name: stay.clientName || 'Grupo',
        minutes: mins,
        price: price * (stay.peopleCount || 1),
        perks,
      },
    ];
  }, [stay, pricingScheme]);

  const timeSubtotal = useMemo(() => {
    return membersPricing.reduce((sum, m) => sum + m.price, 0);
  }, [membersPricing]);

  // ─── 2. Cálculo de Pedidos Adicionales Seleccionados ───
  const selectedProducts = useMemo(() => {
    return allOrders
      .filter((product) => !product.isPaid && (
        (selectedProductQuantities[product.id] || 0) > 0 ||
        (selectedUpsizeQuantities[product.id] || 0) > 0
      ))
      .map((product) => ({
        ...product,
        selectedQuantity: selectedProductQuantities[product.id],
        selectedUpsizeQuantity: selectedUpsizeQuantities[product.id] || 0,
      }));
  }, [allOrders, selectedProductQuantities, selectedUpsizeQuantities]);

  const productsSubtotal = useMemo(() => {
    return selectedProducts.reduce((sum, p) => {
      const uPrice = Number(p.unitPrice || 0);
      const upsizePrice = Number(p.upsizeUnitPrice || 0);
      return sum + p.selectedQuantity * uPrice + p.selectedUpsizeQuantity * upsizePrice;
    }, 0);
  }, [selectedProducts]);

  const selectedUpsizeTotal = useMemo(
    () => selectedProducts.reduce((total, product) => total + product.selectedUpsizeQuantity, 0),
    [selectedProducts],
  );

  // ─── 3. Monto Total Automático ───
  const autoCalculatedTotal = useMemo(() => {
    return Number((timeSubtotal + productsSubtotal).toFixed(2));
  }, [timeSubtotal, productsSubtotal]);

  // Estados del monto a cobrar y división
  const [totalAmount, setTotalAmount] = useState<string>(autoCalculatedTotal.toFixed(2));
  const [cashAmount, setCashAmount] = useState<string>(autoCalculatedTotal.toFixed(2));
  const [qrAmount, setQrAmount] = useState<string>('0.00');
  const [modificationReason, setModificationReason] = useState<string>('');
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Sincronizar monto automático cada vez que cambien el tiempo o los productos seleccionados
  useEffect(() => {
    const formatted = autoCalculatedTotal.toFixed(2);
    setTotalAmount(formatted);
    setCashAmount(formatted);
    setQrAmount('0.00');
    setModificationReason('');
    setError(null);
  }, [autoCalculatedTotal]);

  // Números parseados
  const parsedTotal = parseFloat(totalAmount) || 0;
  const parsedCash = parseFloat(cashAmount) || 0;
  const parsedQr = parseFloat(qrAmount) || 0;
  const sumSplit = Number((parsedCash + parsedQr).toFixed(2));
  const diffSplit = Number((parsedTotal - sumSplit).toFixed(2));

  // Detección de modificación manual del monto total
  const isAmountModified = useMemo(() => {
    return Math.abs(parsedTotal - autoCalculatedTotal) > 0.01;
  }, [parsedTotal, autoCalculatedTotal]);

  // Validación obligatoria: Efectivo + QR debe coincidir exactamente con el total
  const isSplitValid = parsedTotal >= 0 && Math.abs(diffSplit) < 0.01;

  if (!isOpen) return null;

  const handleResetToAuto = () => {
    const formatted = autoCalculatedTotal.toFixed(2);
    setTotalAmount(formatted);
    setCashAmount(formatted);
    setQrAmount('0.00');
    setModificationReason('');
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (parsedTotal < 0) {
      setError('El total a cobrar no puede ser negativo.');
      return;
    }

    if (!isSplitValid) {
      setError(
        `Validación requerida: La suma de Efectivo (Bs ${parsedCash.toFixed(2)}) + QR (Bs ${parsedQr.toFixed(2)}) debe coincidir exactamente con el Total a Cobrar (Bs ${parsedTotal.toFixed(2)}). Diferencia: Bs ${diffSplit.toFixed(2)}`,
      );
      return;
    }

    if (isAmountModified && !modificationReason) {
      setError(
        'El monto total fue modificado manualmente. Es obligatorio seleccionar una de las 4 opciones de justificación antes de procesar el cobro.',
      );
      return;
    }

    // Determinar método de pago
    let methodPayload: 'EFECTIVO' | 'QR' | 'MIXTO' = 'MIXTO';
    if (parsedCash > 0 && parsedQr <= 0) {
      methodPayload = 'EFECTIVO';
    } else if (parsedQr > 0 && parsedCash <= 0) {
      methodPayload = 'QR';
    } else {
      methodPayload = 'MIXTO';
    }

    try {
      setIsSubmitting(true);
      const isMulti = membersPricing.length > 1;
      const isSingle = membersPricing.length === 1;

      const memberNamesStr = membersPricing.map((m) => m.name).join(', ');
      const defaultNote = isExternalSale
        ? `Venta externa de cafetería - ${stay.clientName || 'Cliente mostrador'}`
        : isMulti
        ? `Cobro a ${membersPricing.length} personas (${memberNamesStr}) - Entrada: ${stay.clientName}`
        : isSingle
          ? `Cobro a ${membersPricing[0].name} - Entrada: ${stay.clientName}`
          : `Cobro grupo completo: ${stay.clientName}`;

      const finalNotes = isAmountModified
        ? `${notes.trim() ? `${notes.trim()} | ` : ''}[Monto modificado: ${modificationReason} (Calculado: Bs ${autoCalculatedTotal.toFixed(2)})]`
        : (notes.trim() || defaultNote);

      await apiFetch('/payments', {
        method: 'POST',
        body: JSON.stringify({
          stayId: stay.stayId || stay.id,
          stayMemberId:
            stay.stayMemberId ||
            (stay.stayMemberIds && stay.stayMemberIds.length === 1 ? stay.stayMemberIds[0] : undefined),
          stayMemberIds:
            stay.stayMemberIds && stay.stayMemberIds.length > 0
              ? stay.stayMemberIds
              : membersPricing.map((m) => m.id),
          orderItems: selectedProducts.length > 0
            ? selectedProducts.map((product) => ({
                orderItemId: product.id,
                quantity: product.selectedQuantity,
                upsizeQuantity: product.selectedUpsizeQuantity,
              }))
            : undefined,
          method: methodPayload,
          amount: parsedTotal,
          amountCash: parsedCash,
          amountQr: parsedQr,
          isAmountModified,
          originalAmount: isAmountModified ? autoCalculatedTotal : undefined,
          modificationReason: isAmountModified ? modificationReason : undefined,
          notes: finalNotes,
        }),
      });

      // Cerrar ventana modal inmediatamente y refrescar caja
      onSuccess();
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, 'Error al procesar el cobro'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b1220]/80 backdrop-blur-md p-3 sm:p-4 overflow-y-auto animate-fade-in">
      <div className="w-full max-w-xl rounded-[1.8rem] border border-white/10 bg-[#121a2e] text-slate-100 shadow-[0_25px_70px_rgba(0,0,0,.6)] overflow-hidden my-6">

        {/* Cabecera del Precorte */}
        <div className="flex items-center justify-between border-b border-white/10 bg-[#0b1220]/90 px-5 py-4 text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-[#34d399]/30 to-[#058148]/30 border border-[#34d399]/40 text-[#34d399]">
              <Banknote className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-black uppercase tracking-wider text-white">
                Cobro ({stay.clientName}) · {membersPricing.length} {membersPricing.length === 1 ? 'persona' : 'personas'}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-white/5 p-2 text-white/70 transition hover:bg-white/15 hover:text-white"
            aria-label="Cerrar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div className="mx-5 mt-4 flex items-start gap-2 rounded-2xl border border-[#fb7185]/35 bg-[#fb7185]/10 p-3.5 text-xs font-bold text-[#fda4af]">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[78vh] overflow-y-auto">

          {/* ── 1. Resumen de Personas y Tarifario por Tiempo ── */}
          {isExternalSale ? (
            <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/10 p-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400">
                  <ShoppingBag className="h-5 w-5" />
                </span>
                <div>
                  <h4 className="text-xs font-black text-white flex items-center gap-1.5">
                    Venta Externa de Cafetería
                    <span className="rounded-full bg-emerald-500/20 border border-emerald-500/30 px-2 py-0.5 text-[9px] font-black text-emerald-300 uppercase">
                      Directo
                    </span>
                  </h4>
                  <p className="text-[11px] text-emerald-300/80 mt-0.5">
                    Sin cobro de sala de juegos · Solo productos adicionales
                  </p>
                </div>
              </div>
              <span className="text-xs font-mono font-black text-emerald-400 bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-1 rounded-lg">
                Bs. 0.00
              </span>
            </div>
          ) : (
            <div className="rounded-2xl border border-white/10 bg-[#0b1220]/70 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-black uppercase tracking-wider text-[#a78bfa] flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5" /> Permanencia y Tarifa:
                </span>
                <span className="text-xs font-black text-[#6ee7b7]">
                  Subtotal: Bs. {timeSubtotal.toFixed(2)}
                </span>
              </div>

              <div className="space-y-2">
                {membersPricing.map((m) => (
                  <div
                    key={m.id}
                    className="rounded-xl border border-white/5 bg-white/4 p-2.5 space-y-1.5 transition hover:bg-white/7"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-white flex items-center gap-1.5 truncate">
                        <User className="h-3.5 w-3.5 text-[#38bdf8] shrink-0" />
                        {m.name}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-mono text-slate-300 bg-white/5 px-2 py-0.5 rounded-md">
                          ⏱ {m.minutes} min
                        </span>
                        <span className="font-black text-[#34d399] text-xs">
                          Bs. {m.price.toFixed(2)}
                        </span>
                      </div>
                    </div>

                    {/* Alertas de Cortesías Alcanzadas (3h y 6h) */}
                    {m.perks && m.perks.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {m.perks.map((perk, idx) => (
                          <span
                            key={idx}
                            className="inline-flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-300"
                          >
                            <Gift className="h-3 w-3 text-amber-400 shrink-0" />
                            {perk}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ── 2. Pedidos Adicionales del Grupo (Tickeables / Cobro Automático) ── */}
          <div className="rounded-2xl border border-white/10 bg-[#0b1220]/70 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-black uppercase tracking-wider text-[#fcd34d] flex items-center gap-1.5">
                <Coffee className="h-3.5 w-3.5" /> Adicionales y agrandados:
              </span>
              <span className="text-xs font-black text-[#fcd34d]">
                Subtotal: Bs. {productsSubtotal.toFixed(2)}
              </span>
            </div>

            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>
                {areAdditionalSelectionsLocked
                  ? 'Al liquidar a todos, todos los adicionales y agrandados pendientes se cobran obligatoriamente.'
                  : 'Marca cada adicional o agrandado y define cuántas unidades cobrar ahora:'}
              </span>
              {!areAdditionalSelectionsLocked && allOrders.filter((o) => !o.isPaid).length > 1 && (
                <button
                  type="button"
                  onClick={toggleAllUnpaidProducts}
                  className="text-[10px] font-bold text-[#fcd34d] hover:underline transition"
                >
                  {allOrders.filter((o) => !o.isPaid).every((o) =>
                    selectedProductQuantities[o.id] === o.quantity &&
                    selectedUpsizeQuantities[o.id] === (o.upsizeQuantity || 0),
                  )
                    ? 'Deseleccionar todos'
                    : 'Seleccionar todos'}
                </button>
              )}
            </div>

            {allOrders.length === 0 ? (
              <div className="rounded-xl border border-white/5 bg-white/3 p-3 text-center text-xs text-slate-500">
                No hay adicionales ni agrandados pendientes para este grupo.
              </div>
            ) : (
              <div className="divide-y divide-white/6 max-h-48 overflow-y-auto pr-1 space-y-1">
                {allOrders.map((ord) => {
                  const isPaid = Boolean(ord.isPaid);
                  const selectedQuantity = selectedProductQuantities[ord.id] || 0;
                  const selectedUpsizeQuantity = selectedUpsizeQuantities[ord.id] || 0;
                  const isSelected = selectedQuantity > 0 || selectedUpsizeQuantity > 0;
                  const unitPrice = Number(ord.unitPrice || 0);
                  const pendingUpsizeQuantity = ord.upsizeQuantity || 0;
                  const upsizeQuantity = selectedUpsizeQuantity;
                  const itemTotal = selectedQuantity * unitPrice + upsizeQuantity * Number(ord.upsizeUnitPrice || 0);
                  const totalQuantity = ord.totalQuantity ?? ord.quantity;

                  return (
                    <div
                      key={ord.id}
                      onClick={() => {
                        if (!isPaid && !areAdditionalSelectionsLocked) toggleProduct(ord.id);
                      }}
                      className={`flex items-center justify-between p-2.5 rounded-xl transition ${isPaid
                        ? 'bg-emerald-950/20 border border-emerald-500/20 opacity-70'
                        : isSelected
                          ? `bg-amber-500/15 border border-amber-500/40 ${areAdditionalSelectionsLocked ? '' : 'cursor-pointer'} shadow-sm`
                          : 'bg-white/4 border border-white/6 hover:bg-white/8 cursor-pointer'
                        }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        {/* Checkbox o estado */}
                        {isPaid ? (
                          <span
                            className="flex h-5 w-5 shrink-0 items-center justify-center rounded-lg bg-[#34d399]/25 text-[11px] font-black text-[#34d399]"
                            title="Ya cobrado en una salida anterior"
                          >
                            ✓
                          </span>
                        ) : areAdditionalSelectionsLocked ? (
                          <span
                            className="flex h-5 w-5 shrink-0 items-center justify-center rounded-lg bg-amber-500/20 text-[11px] font-black text-amber-200"
                            title="Se incluye obligatoriamente al liquidar a todos los integrantes"
                          >
                            ✓
                          </span>
                        ) : (
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleProduct(ord.id)}
                            onClick={(e) => e.stopPropagation()}
                            className="h-4 w-4 rounded border-white/20 bg-[#0b1220] text-amber-500 accent-amber-500 cursor-pointer shrink-0"
                          />
                        )}

                        <div className="min-w-0">
                          <p className="text-xs font-black text-white leading-snug truncate">
                            {isPaid
                              ? `${totalQuantity}x ${ord.name}`
                              : ord.isComplimentary
                                ? `Agrandado de cortesía · ${ord.name}`
                                : ord.quantity > 0
                                ? `${ord.quantity} pend. · ${ord.name}`
                                : `Agrandados pend. · ${ord.name}`}
                          </p>
                          <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] text-slate-400 mt-0.5">
                            {ord.isComplimentary ? (
                              <span className="font-bold text-sky-200">· Bebida de cortesía</span>
                            ) : (
                              <span>· Unit: Bs. {unitPrice.toFixed(2)}</span>
                            )}
                            {!isPaid && (ord.paidQuantity || 0) > 0 && (
                              <span>· {ord.paidQuantity} ya pagada{ord.paidQuantity === 1 ? '' : 's'}</span>
                            )}
                            {!isPaid && pendingUpsizeQuantity > 0 && (
                              <span className="font-bold text-violet-200">
                                · {pendingUpsizeQuantity} agrandado{pendingUpsizeQuantity === 1 ? '' : 's'} pendiente{pendingUpsizeQuantity === 1 ? '' : 's'} (+Bs {Number(ord.upsizeUnitPrice || 0).toFixed(2)} c/u)
                              </span>
                            )}
                            {!isPaid && isSelected && upsizeQuantity > 0 && (
                              <span className="font-bold text-[#fcd34d]">· Se cobran {upsizeQuantity} agrandado{upsizeQuantity === 1 ? '' : 's'} (+Bs {(upsizeQuantity * Number(ord.upsizeUnitPrice || 0)).toFixed(2)})</span>
                            )}
                            {ord.notes && <span className="italic text-slate-500">({ord.notes})</span>}
                          </div>
                        </div>
                      </div>

                      {/* Estado y Monto */}
                      <div className="shrink-0 text-right ml-2">
                        {isPaid ? (
                          <span className="rounded-full px-2 py-0.5 text-[9px] font-black uppercase bg-[#34d399]/20 text-[#6ee7b7] border border-[#34d399]/30">
                            ✓ Pagado
                          </span>
                        ) : (
                          <div className="flex flex-col items-end gap-1.5">
                            {areAdditionalSelectionsLocked && ord.quantity > 0 ? (
                              <span className="rounded-lg border border-amber-500/25 bg-amber-500/10 px-2 py-1 text-[10px] font-black text-amber-200">
                                {selectedQuantity} unidad{selectedQuantity === 1 ? '' : 'es'} obligatoria{selectedQuantity === 1 ? '' : 's'}
                              </span>
                            ) : ord.quantity > 0 ? (
                              <div
                                className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#0b1220] p-0.5"
                                onClick={(event) => event.stopPropagation()}
                              >
                                <button
                                  type="button"
                                  onClick={() => setProductQuantity(ord.id, selectedQuantity - 1)}
                                  disabled={selectedQuantity === 0}
                                  className="flex h-6 w-6 items-center justify-center rounded-md bg-white/8 text-slate-200 transition hover:bg-white/15 disabled:cursor-not-allowed disabled:opacity-35"
                                  aria-label={`Cobrar una unidad menos de ${ord.name}`}
                                >
                                  <Minus className="h-3.5 w-3.5" />
                                </button>
                                <span className="min-w-9 text-center text-xs font-black text-white">
                                  {selectedQuantity}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setProductQuantity(ord.id, selectedQuantity + 1)}
                                  disabled={selectedQuantity >= ord.quantity}
                                  className="flex h-6 w-6 items-center justify-center rounded-md bg-amber-500/15 text-amber-200 transition hover:bg-amber-500/25 disabled:cursor-not-allowed disabled:opacity-35"
                                  aria-label={`Cobrar una unidad más de ${ord.name}`}
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            ) : (
                              <span className="rounded-lg border border-emerald-500/20 bg-emerald-500/10 px-2 py-1 text-[10px] font-black text-emerald-200">
                                Bebida pagada
                              </span>
                            )}
                            {pendingUpsizeQuantity > 0 && (
                              areAdditionalSelectionsLocked ? (
                                <span className="rounded-lg border border-violet-400/25 bg-violet-500/10 px-2 py-1 text-[10px] font-black text-violet-200">
                                  {upsizeQuantity} agrandado{upsizeQuantity === 1 ? '' : 's'} obligatorio{upsizeQuantity === 1 ? '' : 's'}
                                </span>
                              ) : (
                                <div
                                  className="flex items-center gap-1 rounded-lg border border-violet-400/25 bg-violet-500/10 p-0.5"
                                  onClick={(event) => event.stopPropagation()}
                                >
                                  <span className="px-1 text-[9px] font-black uppercase text-violet-200">Agr.</span>
                                  <button
                                    type="button"
                                    onClick={() => setUpsizeQuantity(ord.id, upsizeQuantity - 1)}
                                    disabled={upsizeQuantity === 0}
                                    className="flex h-6 w-6 items-center justify-center rounded-md bg-white/8 text-slate-200 transition hover:bg-white/15 disabled:cursor-not-allowed disabled:opacity-35"
                                    aria-label={`Cobrar un agrandado menos de ${ord.name}`}
                                  >
                                    <Minus className="h-3.5 w-3.5" />
                                  </button>
                                  <span className="min-w-6 text-center text-xs font-black text-violet-100">
                                    {upsizeQuantity}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => setUpsizeQuantity(ord.id, upsizeQuantity + 1)}
                                    disabled={upsizeQuantity >= Math.min(
                                      pendingUpsizeQuantity,
                                      Math.max(
                                        0,
                                        (ord.isComplimentary ? (ord.totalQuantity ?? ord.quantity) : (ord.paidQuantity || 0) + selectedQuantity) -
                                          (ord.paidUpsizeQuantity || 0),
                                      ),
                                    )}
                                    className="flex h-6 w-6 items-center justify-center rounded-md bg-violet-500/20 text-violet-100 transition hover:bg-violet-500/30 disabled:cursor-not-allowed disabled:opacity-35"
                                    aria-label={`Cobrar un agrandado más de ${ord.name}`}
                                  >
                                    <Plus className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              )
                            )}
                            {isSelected && (
                              <span className="text-xs font-black text-[#fcd34d]">
                                Bs. {itemTotal.toFixed(2)}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* ── 3. Resumen y Monto Total a Cobrar Automático ── */}
          <div className="rounded-2xl border border-white/10 bg-[#0b1220] p-4 space-y-3">
            {!isExternalSale && (
              <div className="flex items-center justify-between text-xs border-b border-white/8 pb-2 text-slate-300">
                <span>Tiempo ({membersPricing.length} personas):</span>
                <strong className="text-white font-mono">Bs. {timeSubtotal.toFixed(2)}</strong>
              </div>
            )}
            <div className="flex items-center justify-between text-xs border-b border-white/8 pb-2 text-slate-300">
              <span>
                Consumos adicionales ({selectedProducts.reduce((total, product) => total + product.selectedQuantity, 0)} unidades
                {selectedUpsizeTotal > 0 ? ` · ${selectedUpsizeTotal} agrandado${selectedUpsizeTotal === 1 ? '' : 's'}` : ''}):
              </span>
              <strong className="text-[#fcd34d] font-mono">Bs. {productsSubtotal.toFixed(2)}</strong>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-black uppercase tracking-wide text-white">
                  Monto Total a Cobrar
                </label>
                {isAmountModified ? (
                  <span className="text-[10px] text-amber-300 font-bold flex items-center gap-1">
                    <AlertTriangle className="h-3 w-3 text-amber-400" />
                    Modificado manualmente
                  </span>
                ) : (
                  <span className="text-[10px] text-[#34d399] font-bold">
                    ✓ Calculado automáticamente
                  </span>
                )}
              </div>
              <div className="relative">
                <span className="absolute left-3.5 top-2.5 text-sm font-black text-slate-400">Bs</span>
                <input
                  type="number"
                  step="0.50"
                  min="0"
                  required
                  value={totalAmount}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => {
                    const val = e.target.value;
                    setTotalAmount(val);
                    setCashAmount(val);
                    setQrAmount('0.00');
                  }}
                  className={`w-full rounded-xl border py-2.5 pl-10 pr-3 text-xl font-black outline-none transition ${
                    isAmountModified
                      ? 'border-amber-500/60 bg-[#0b1220] text-amber-300 focus:border-amber-400 focus:ring-2 focus:ring-amber-400/25'
                      : 'border-white/15 bg-[#0b1220] text-[#34d399] focus:border-[#34d399] focus:ring-2 focus:ring-[#34d399]/25'
                  }`}
                />
              </div>
            </div>

            {/* Justificación obligatoria en caso de modificación */}
            {isAmountModified && (
              <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3.5 space-y-2.5 animate-fade-in">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-black text-amber-300">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
                    <span>Monto Modificado (Calculado: Bs {autoCalculatedTotal.toFixed(2)})</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleResetToAuto}
                    className="inline-flex items-center gap-1 rounded-lg border border-amber-500/30 bg-amber-500/20 px-2 py-0.5 text-[10.5px] font-bold text-amber-200 transition hover:bg-amber-500/30"
                    title="Restaurar monto calculado por el sistema"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Restaurar
                  </button>
                </div>

                <p className="text-[11px] text-amber-200/90">
                  Selecciona la justificación obligatoria para aplicar este monto:
                </p>

                {/* Las 4 opciones */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {MODIFICATION_REASONS.map((reason) => {
                    const isSelected = modificationReason === reason;
                    return (
                      <button
                        key={reason}
                        type="button"
                        onClick={() => setModificationReason(reason)}
                        className={`flex items-center justify-between p-2.5 rounded-xl border text-xs font-bold transition text-left ${
                          isSelected
                            ? 'border-amber-400 bg-amber-500/25 text-white shadow-sm ring-1 ring-amber-400/50'
                            : 'border-white/10 bg-[#0b1220]/70 text-slate-300 hover:bg-white/5 hover:text-white'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <span
                            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border text-[10px] ${
                              isSelected
                                ? 'border-amber-400 bg-amber-400 text-slate-900 font-black'
                                : 'border-white/20'
                            }`}
                          >
                            {isSelected ? '✓' : ''}
                          </span>
                          <span>{reason}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>

                {!modificationReason && (
                  <p className="text-[10.5px] font-bold text-[#fda4af] flex items-center gap-1 pt-1">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    Obligatorio: Escoge una de las 4 opciones de arriba para continuar.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* ── 4. División de Pago: Efectivo y QR ── */}
          <div className="space-y-3 rounded-2xl border border-white/10 bg-[#0b1220] p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase tracking-wide text-slate-300">
                División de Pago
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => { setCashAmount(parsedTotal.toFixed(2)); setQrAmount('0.00'); }}
                  className="rounded-lg border border-[#34d399]/30 bg-[#34d399]/10 px-2.5 py-1 text-[10px] font-bold text-[#6ee7b7] hover:bg-[#34d399]/20 transition cursor-pointer"
                >
                  Todo Efectivo
                </button>
                <button
                  type="button"
                  onClick={() => { setQrAmount(parsedTotal.toFixed(2)); setCashAmount('0.00'); }}
                  className="rounded-lg border border-[#818cf8]/30 bg-[#7c5cff]/15 px-2.5 py-1 text-[10px] font-bold text-[#c4b5fd] hover:bg-[#7c5cff]/25 transition cursor-pointer"
                >
                  Todo QR
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:gap-3">
              {/* Porción Efectivo */}
              <div className="rounded-xl border border-white/10 bg-[#111a2e] p-2.5 sm:p-3 space-y-1 sm:space-y-1.5">
                <label className="text-[10px] sm:text-[11px] font-bold text-[#6ee7b7] flex items-center gap-1 sm:gap-1.5 uppercase truncate">
                  <Banknote className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">Efectivo (Bs.)</span>
                </label>
                <input
                  type="number"
                  step="0.50"
                  min="0"
                  value={cashAmount}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => {
                    const val = e.target.value;
                    setCashAmount(val);
                    const nCash = parseFloat(val) || 0;
                    const rest = Math.max(0, parsedTotal - nCash);
                    setQrAmount(rest.toFixed(2));
                  }}
                  className="w-full rounded-lg border border-white/10 bg-[#0b1220] px-2.5 sm:px-3 py-2 text-sm font-black text-white outline-none focus:border-[#34d399]"
                />
              </div>

              {/* Porción QR */}
              <div className="rounded-xl border border-white/10 bg-[#111a2e] p-2.5 sm:p-3 space-y-1 sm:space-y-1.5">
                <label className="text-[10px] sm:text-[11px] font-bold text-[#a78bfa] flex items-center gap-1 sm:gap-1.5 uppercase truncate">
                  <QrCode className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">Código QR (Bs.)</span>
                </label>
                <input
                  type="number"
                  step="0.50"
                  min="0"
                  value={qrAmount}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => {
                    const val = e.target.value;
                    setQrAmount(val);
                    const nQr = parseFloat(val) || 0;
                    const rest = Math.max(0, parsedTotal - nQr);
                    setCashAmount(rest.toFixed(2));
                  }}
                  className="w-full rounded-lg border border-white/10 bg-[#0b1220] px-2.5 sm:px-3 py-2 text-sm font-black text-white outline-none focus:border-[#7c5cff]"
                />
              </div>
            </div>

            {/* Validación obligatoria de coincidencia en tiempo real */}
            <div
              className={`rounded-xl border p-2.5 text-xs flex items-center justify-between font-bold ${isSplitValid
                ? 'border-[#34d399]/40 bg-[#34d399]/10 text-[#6ee7b7]'
                : 'border-[#fb7185]/40 bg-[#fb7185]/10 text-[#fda4af]'
                }`}
            >

              <span>
                {isSplitValid
                  ? 'Los montos coinciden'
                  : diffSplit > 0
                    ? `Faltan Bs. ${diffSplit.toFixed(2)}`
                    : `Sobran Bs. ${Math.abs(diffSplit).toFixed(2)}`
                }
              </span>

              {isSplitValid ? (
                <CheckCircle2 size={16} strokeWidth={2.5} />
              ) : (
                <AlertCircle size={16} strokeWidth={2.5} />
              )}
            </div>
          </div>

          {/* Notas opcionales */}
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-400">
              Notas u Observación (opcional):
            </label>
            <input
              type="text"
              placeholder="Ej: Pago conjunto mesa, descuento aplicado..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#0b1220] px-3 py-2 text-xs text-slate-200 outline-none focus:border-[#7c5cff]"
            />
          </div>

          {/* Botones de acción */}
          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="w-1/3 rounded-xl border border-white/10 bg-white/5 py-3 text-xs font-bold text-slate-300 transition hover:bg-white/10 disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !isSplitValid || parsedTotal < 0 || (isAmountModified && !modificationReason)}
              className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#058148] via-[#10b981] to-[#34d399] py-3 text-xs font-black text-white shadow-lg shadow-emerald-500/25 transition active:scale-[0.98] hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {isSubmitting ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                  <span>Procesando Cobro...</span>
                </>
              ) : isAmountModified && !modificationReason ? (
                <>
                  <AlertTriangle className="h-4 w-4 text-amber-300" />
                  <span>Selecciona una justificación</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  <span>
                    Cobrar Bs. {parsedTotal.toFixed(2)} {stay.isFullGroup ? ' (Total)' : ' (Parcial)'}
                  </span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
