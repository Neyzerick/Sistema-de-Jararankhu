'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Banknote,
  Check,
  CheckCircle2,
  Clock3,
  Coffee,
  QrCode,
  RotateCcw,
  ShoppingBag,
  User,
  Users,
  X,
} from 'lucide-react';
import {
  getPricingForMinutes,
  PricingSchemeModel,
} from '@/lib/stay-pricing';
import { getErrorMessage } from '@/lib/errors';
import { TarjetaCargoCobro } from './tarjeta-cargo-cobro';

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

function groupCharges(items: AdditionalOrderItem[], priceOf: (item: AdditionalOrderItem) => number) {
  const groups = new Map<string, { key: string; name: string; unitPrice: number; items: AdditionalOrderItem[] }>();
  for (const item of items) {
    const unitPrice = priceOf(item);
    const key = `${item.menuItemId ?? item.id}:${unitPrice}`;
    const group = groups.get(key);
    if (group) {
      group.items.push(item);
    } else {
      groups.set(key, { key, name: item.name, unitPrice, items: [item] });
    }
  }
  return [...groups.values()];
}

// El cobro sigue enviando las unidades seleccionadas por ID de ítem original.
function allocateQuantity(items: AdditionalOrderItem[], quantity: number, limit: (item: AdditionalOrderItem) => number) {
  const allocation: Record<string, number> = {};
  let remaining = Math.max(0, quantity);
  for (const item of items) {
    const selected = Math.min(remaining, limit(item));
    allocation[item.id] = selected;
    remaining -= selected;
  }
  return allocation;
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
  yapaPending?: { ordinal: number; availableAt: string }[];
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
  pendingTvFee?: number;
  stayMemberId?: string | null;
  stayMemberIds?: string[] | null;
  memberName?: string | null;
  selectedMembersList?: Array<{ id: string; name: string; totalMinutes?: number | null; timeCost?: number | null; status?: string }>;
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
        .catch(() => { });
    }
  }, [activePricingScheme, isOpen, apiFetch]);

  // Pedidos adicionales del grupo
  const allOrders = useMemo(() => stay.additionalOrders || [], [stay.additionalOrders]);
  const areAdditionalSelectionsLocked = Boolean(stay.isFullGroup);
  const pendingTvFee = stay.pendingTvFee ?? 0;
  const [tvSelected, setTvSelected] = useState(false);
  const tvSubtotal = areAdditionalSelectionsLocked || tvSelected ? pendingTvFee : 0;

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

  useEffect(() => {
    setTvSelected(false);
  }, [stay.id, isOpen]);

  const setProductQuantity = (items: AdditionalOrderItem[], quantity: number) => {
    const allocation = allocateQuantity(items, quantity, (item) => item.quantity);
    setSelectedProductQuantities((previous) => ({ ...previous, ...allocation }));
    setSelectedUpsizeQuantities((previous) => {
      const next = { ...previous };
      for (const item of items) {
        const allowedUpsizes = (item.paidQuantity || 0) + allocation[item.id] - (item.paidUpsizeQuantity || 0);
        next[item.id] = Math.min(previous[item.id] || 0, Math.max(0, allowedUpsizes));
      }
      return next;
    });
  };

  const getMaxUpsizes = (item: AdditionalOrderItem) => {
    const coveredDrinks = item.isComplimentary
      ? item.totalQuantity ?? item.upsizeQuantity ?? 0
      : (item.paidQuantity || 0) + (selectedProductQuantities[item.id] || 0);
    const coveredUpsizes = item.isComplimentary ? coveredDrinks : coveredDrinks - (item.paidUpsizeQuantity || 0);
    return Math.max(0, Math.min(item.upsizeQuantity || 0, coveredUpsizes));
  };

  const setUpsizeQuantity = (items: AdditionalOrderItem[], quantity: number) => {
    const allocation = allocateQuantity(items, quantity, getMaxUpsizes);
    setSelectedUpsizeQuantities((previous) => ({ ...previous, ...allocation }));
  };

  const unpaidOrders = allOrders.filter((item) => !item.isPaid);
  const additions = unpaidOrders.filter((item) => !item.isComplimentary && item.quantity > 0);
  const upsizes = unpaidOrders.filter((item) => (item.upsizeQuantity ?? 0) > 0);
  const additionGroups = groupCharges(additions, (item) => Number(item.unitPrice || 0));
  const upsizeGroups = groupCharges(upsizes, (item) => Number(item.upsizeUnitPrice || 0));
  const allChargesSelected = (pendingTvFee === 0 || tvSelected) && unpaidOrders.every((item) =>
    (selectedProductQuantities[item.id] || 0) === item.quantity &&
    (selectedUpsizeQuantities[item.id] || 0) === (item.upsizeQuantity || 0),
  );

  const toggleAllCharges = () => {
    setSelectedProductQuantities(allChargesSelected ? {} : Object.fromEntries(additions.map((item) => [item.id, item.quantity])));
    setSelectedUpsizeQuantities(allChargesSelected ? {} : Object.fromEntries(upsizes.map((item) => [item.id, item.upsizeQuantity || 0])));
    setTvSelected(!allChargesSelected && pendingTvFee > 0);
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

    if (stay.selectedMembersList) {
      return stay.selectedMembersList.map((m) => {
        const mins = m.totalMinutes || 1;
        const price = m.timeCost ?? getPricingForMinutes(mins, pricingScheme);
        return {
          id: m.id,
          name: m.name,
          minutes: mins,
          price,
        };
      });
    }

    if (stay.members && stay.members.length > 0) {
      const unpaid = stay.members.filter((m) => m.paymentStatus !== 'PAGADO');
      return unpaid.map((m) => {
        const mins = m.totalMinutes || m.elapsedMinutes || 1;
        const price = getPricingForMinutes(mins, pricingScheme);
        return {
          id: m.id,
          name: m.name,
          minutes: mins,
          price,
        };
      });
    }

    // Caso legacy general de grupo
    const mins = stay.totalMinutes || 1;
    const price = getPricingForMinutes(mins, pricingScheme);
    return [
      {
        id: stay.id,
        name: stay.clientName || 'Grupo',
        minutes: mins,
        price: price * (stay.peopleCount || 1),
      },
    ];
  }, [stay, pricingScheme, isExternalSale]);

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
        selectedQuantity: selectedProductQuantities[product.id] || 0,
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
    return Number((timeSubtotal + productsSubtotal + tvSubtotal).toFixed(2));
  }, [timeSubtotal, productsSubtotal, tvSubtotal]);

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

    if (parsedTotal < tvSubtotal) {
      setError('El total debe cubrir el cargo completo por uso de TV.');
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
          includeTvFee: tvSubtotal > 0 || undefined,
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
                          <Clock3 aria-hidden="true" className="inline h-3 w-3" /> {m.minutes} min
                        </span>
                        <span className="font-black text-[#34d399] text-xs">
                          Bs. {m.price.toFixed(2)}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <section className="space-y-3 rounded-2xl border border-white/10 bg-[#0b1220]/70 p-4">
            <div className="flex items-center justify-between gap-2">
              <h4 className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-menu-adicional">
                <Coffee aria-hidden="true" className="h-3.5 w-3.5" /> Adicionales y agrandados
              </h4>
              <strong className="shrink-0 text-xs text-amber-200">
                Bs {(productsSubtotal + tvSubtotal).toFixed(2)}
              </strong>
            </div>

            {areAdditionalSelectionsLocked ? (
              <p className="text-[11px] text-slate-400">Al liquidar el grupo se incluyen todos los cargos pendientes.</p>
            ) : additionGroups.length + upsizeGroups.length + Number(pendingTvFee > 0) > 1 && (
              <button type="button" onClick={toggleAllCharges} className="text-xs font-bold text-amber-200 hover:underline">
                {allChargesSelected ? 'Deseleccionar todos' : 'Seleccionar todos'}
              </button>
            )}

            {additions.length > 0 && (
              <div className="space-y-1.5">
                <h5 className="text-[11px] font-semibold text-slate-400">Adicionales</h5>
                {additionGroups.map((group) => (
                  <TarjetaCargoCobro key={group.key} name={group.name} label={`Adicional · ${group.name}`}
                    pending={group.items.reduce((sum, item) => sum + item.quantity, 0)}
                    selected={group.items.reduce((sum, item) => sum + (selectedProductQuantities[item.id] || 0), 0)}
                    unitPrice={group.unitPrice}
                    onChange={areAdditionalSelectionsLocked ? undefined : (quantity) => setProductQuantity(group.items, quantity)} />
                ))}
              </div>
            )}

            {upsizes.length > 0 && (
              <div className="space-y-1.5">
                <h5 className="text-[11px] font-semibold text-slate-400">Agrandados</h5>
                {upsizeGroups.map((group) => (
                  <TarjetaCargoCobro key={group.key} name={group.name} label={`Agrandado · ${group.name}`}
                    pending={group.items.reduce((sum, item) => sum + (item.upsizeQuantity || 0), 0)}
                    selected={group.items.reduce((sum, item) => sum + (selectedUpsizeQuantities[item.id] || 0), 0)}
                    maxSelection={group.items.reduce((sum, item) => sum + getMaxUpsizes(item), 0)}
                    unitPrice={group.unitPrice}
                    onChange={areAdditionalSelectionsLocked ? undefined : (quantity) => setUpsizeQuantity(group.items, quantity)} />
                ))}
              </div>
            )}

            {pendingTvFee > 0 && (
              <TarjetaCargoCobro name="Uso de TV" label="Uso de TV" pending={1} selected={Number(tvSubtotal > 0)}
                unitPrice={pendingTvFee} onChange={areAdditionalSelectionsLocked ? undefined : (quantity) => setTvSelected(quantity > 0)}
                status={tvSubtotal > 0 ? 'Cargo único incluido en este cobro' : 'Disponible para este cobro'} />
            )}

            {additions.length === 0 && upsizes.length === 0 && pendingTvFee === 0 && (
              <p className="py-2 text-center text-xs text-slate-400">No hay cargos adicionales pendientes.</p>
            )}
          </section>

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

            {tvSubtotal > 0 && (
              <div className="flex items-center justify-between border-b border-white/8 pb-2 text-xs text-slate-300">
                <span>Uso de TV</span>
                <strong className="font-mono text-[#fcd34d]">Bs {tvSubtotal.toFixed(2)}</strong>
              </div>
            )}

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
                    <Check aria-hidden="true" className="inline h-3 w-3" /> Calculado automáticamente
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
                  className={`w-full rounded-xl border py-2.5 pl-10 pr-3 text-xl font-black outline-none transition ${isAmountModified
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
                        className={`flex items-center justify-between p-2.5 rounded-xl border text-xs font-bold transition text-left ${isSelected
                            ? 'border-amber-400 bg-amber-500/25 text-white shadow-sm ring-1 ring-amber-400/50'
                            : 'border-white/10 bg-[#0b1220]/70 text-slate-300 hover:bg-white/5 hover:text-white'
                          }`}
                      >
                        <span className="flex items-center gap-2">
                          <span
                            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border text-[10px] ${isSelected
                                ? 'border-amber-400 bg-amber-400 text-slate-900 font-black'
                                : 'border-white/20'
                              }`}
                          >
                            {isSelected && <Check aria-hidden="true" className="h-3 w-3" />}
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
