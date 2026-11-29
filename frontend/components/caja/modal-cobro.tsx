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
  calcularTarifaPorMinutos,
  Tarifario,
} from '@/lib/tarifas-estadia';
import { obtenerMensajeError } from '@/lib/errores';
import { ErrorApi } from '@/lib/cliente-api';
import { TarjetaCargoCobro } from './tarjeta-cargo-cobro';

export const MOTIVOS_MODIFICACION = [
  'Salida de horario',
  'Autorización superior',
  'Promoción jararankhu',
  'Cortesía autorizada',
] as const;

export type MotivoModificacion = (typeof MOTIVOS_MODIFICACION)[number];

export interface ProductoAdicionalPedido {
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

function agruparCargos(elementos: ProductoAdicionalPedido[], precioDe: (elemento: ProductoAdicionalPedido) => number) {
  const grupos = new Map<string, { key: string; name: string; unitPrice: number; items: ProductoAdicionalPedido[] }>();
  for (const elemento of elementos) {
    const precioUnitario = precioDe(elemento);
    const clave = `${elemento.menuItemId ?? elemento.id}:${precioUnitario}`;
    const grupo = grupos.get(clave);
    if (grupo) {
      grupo.items.push(elemento);
    } else {
      grupos.set(clave, { key: clave, name: elemento.name, unitPrice: precioUnitario, items: [elemento] });
    }
  }
  return [...grupos.values()];
}

// El cobro sigue enviando las unidades seleccionadas por ID de ítem original.
function repartirCantidad(elementos: ProductoAdicionalPedido[], cantidad: number, limite: (elemento: ProductoAdicionalPedido) => number) {
  const distribucion: Record<string, number> = {};
  let restante = Math.max(0, cantidad);
  for (const elemento of elementos) {
    const seleccionado = Math.min(restante, limite(elemento));
    distribucion[elemento.id] = seleccionado;
    restante -= seleccionado;
  }
  return distribucion;
}

export interface IntegrantePendiente {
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

export interface EstadiaPendiente {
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
  tvFeePaid?: boolean;
  stayMemberId?: string | null;
  stayMemberIds?: string[] | null;
  memberName?: string | null;
  selectedMembersList?: Array<{ id: string; name: string; totalMinutes?: number | null; timeCost?: number | null; status?: string }>;
  members?: IntegrantePendiente[];
  finalizedUnpaidCount?: number;
  activeMembersCount?: number;
  paidMembersCount?: number;
  additionalOrders?: ProductoAdicionalPedido[];
  selectedOrderItemsList?: ProductoAdicionalPedido[];
  selectedOrderItemIds?: string[];
  isFullGroup?: boolean;
  isExternalSale?: boolean;
  notes?: string | null;
  requestedHours?: number | null;
}

export type EstadiaParaCobrar = EstadiaPendiente & { checkoutToken: string };

interface PropiedadesModalCobro {
  estadia: EstadiaParaCobrar;
  abierto: boolean;
  alCerrar: () => void;
  alCompletar: () => void;
  alActualizarCobro: () => Promise<void>;
  consultarApi: <T = unknown>(rutaApi: string, opciones?: RequestInit) => Promise<T>;
  tarifarioActivo?: Tarifario | null;
}

export function ModalCobro({
  estadia,
  abierto,
  alCerrar,
  alCompletar,
  alActualizarCobro,
  consultarApi,
  tarifarioActivo,
}: PropiedadesModalCobro) {
  const [tarifarioAplicable, establecerTarifarioAplicable] = useState<Tarifario | null>(
    tarifarioActivo || null,
  );

  useEffect(() => {
    if (tarifarioActivo) {
      establecerTarifarioAplicable(tarifarioActivo);
    } else if (abierto) {
      consultarApi<Tarifario | null>('/settings/pricing/active')
        .then((s) => establecerTarifarioAplicable(s))
        .catch(() => { });
    }
  }, [tarifarioActivo, abierto, consultarApi]);

  // Pedidos adicionales del grupo
  const todosPedidos = useMemo(() => estadia.additionalOrders || [], [estadia.additionalOrders]);
  const seleccionAdicionalesBloqueada = Boolean(estadia.isFullGroup);
  const cargoTvPendiente = estadia.pendingTvFee ?? 0;
  const [tvSeleccionada, establecerTvSeleccionada] = useState(false);
  const subtotalTv = seleccionAdicionalesBloqueada || tvSeleccionada ? cargoTvPendiente : 0;

  // Cantidad de cada adicional que se liquida en este pago.
  const [cantidadesProductosSeleccionadas, establecerCantidadesProductos] = useState<Record<string, number>>({});
  const [cantidadesAgrandadosSeleccionadas, establecerCantidadesAgrandados] = useState<Record<string, number>>({});

  // Inicializar selección según sea cobro total o cobro parcial
  useEffect(() => {
    if (estadia.isFullGroup) {
      // Si se cobra el grupo completo, preseleccionar todas las unidades pendientes.
      establecerCantidadesProductos(
        Object.fromEntries(todosPedidos.filter((o) => !o.isPaid).map((o) => [o.id, o.quantity])),
      );
      establecerCantidadesAgrandados(
        Object.fromEntries(todosPedidos.filter((o) => !o.isPaid).map((o) => [o.id, o.upsizeQuantity || 0])),
      );
    } else {
      // Los ítems previamente seleccionados se inicializan con toda su cantidad pendiente.
      establecerCantidadesProductos(
        Object.fromEntries(
          (estadia.selectedOrderItemIds || [])
            .map((id) => todosPedidos.find((elemento) => elemento.id === id))
            .filter((elemento): elemento is ProductoAdicionalPedido => Boolean(elemento && !elemento.isPaid))
            .map((elemento) => [elemento.id, elemento.quantity]),
        ),
      );
      establecerCantidadesAgrandados(
        Object.fromEntries(
          (estadia.selectedOrderItemIds || [])
            .map((id) => todosPedidos.find((elemento) => elemento.id === id))
            .filter((elemento): elemento is ProductoAdicionalPedido => Boolean(elemento && !elemento.isPaid))
            .map((elemento) => [elemento.id, elemento.upsizeQuantity || 0]),
        ),
      );
    }
  }, [estadia.id, estadia.isFullGroup, estadia.selectedOrderItemIds, todosPedidos]);

  useEffect(() => {
    establecerTvSeleccionada(false);
  }, [estadia.id, abierto]);

  const establecerProductoCantidad = (elementos: ProductoAdicionalPedido[], cantidad: number) => {
    const distribucion = repartirCantidad(elementos, cantidad, (elemento) => elemento.quantity);
    establecerCantidadesProductos((anterior) => ({ ...anterior, ...distribucion }));
    establecerCantidadesAgrandados((anterior) => {
      const siguiente = { ...anterior };
      for (const elemento of elementos) {
        const agrandadosPermitidos = (elemento.paidQuantity || 0) + distribucion[elemento.id] - (elemento.paidUpsizeQuantity || 0);
        siguiente[elemento.id] = Math.min(anterior[elemento.id] || 0, Math.max(0, agrandadosPermitidos));
      }
      return siguiente;
    });
  };

  const obtenerMaximoAgrandados = (elemento: ProductoAdicionalPedido) => {
    const bebidasCubiertas = elemento.isComplimentary
      ? elemento.totalQuantity ?? elemento.upsizeQuantity ?? 0
      : (elemento.paidQuantity || 0) + (cantidadesProductosSeleccionadas[elemento.id] || 0);
    const agrandadosCubiertos = elemento.isComplimentary ? bebidasCubiertas : bebidasCubiertas - (elemento.paidUpsizeQuantity || 0);
    return Math.max(0, Math.min(elemento.upsizeQuantity || 0, agrandadosCubiertos));
  };

  const establecerAgrandadoCantidad = (elementos: ProductoAdicionalPedido[], cantidad: number) => {
    const distribucion = repartirCantidad(elementos, cantidad, obtenerMaximoAgrandados);
    establecerCantidadesAgrandados((anterior) => ({ ...anterior, ...distribucion }));
  };

  const pedidosPendientes = todosPedidos.filter((elemento) => !elemento.isPaid);
  const adicionales = pedidosPendientes.filter((elemento) => !elemento.isComplimentary && elemento.quantity > 0);
  const agrandados = pedidosPendientes.filter((elemento) => (elemento.upsizeQuantity ?? 0) > 0);
  const gruposAdicionales = agruparCargos(adicionales, (elemento) => Number(elemento.unitPrice || 0));
  const gruposAgrandados = agruparCargos(agrandados, (elemento) => Number(elemento.upsizeUnitPrice || 0));
  const todosLosCargosSeleccionados = (cargoTvPendiente === 0 || tvSeleccionada) && pedidosPendientes.every((elemento) =>
    (cantidadesProductosSeleccionadas[elemento.id] || 0) === elemento.quantity &&
    (cantidadesAgrandadosSeleccionadas[elemento.id] || 0) === (elemento.upsizeQuantity || 0),
  );

  const alternarTodosLosCargos = () => {
    establecerCantidadesProductos(todosLosCargosSeleccionados ? {} : Object.fromEntries(adicionales.map((elemento) => [elemento.id, elemento.quantity])));
    establecerCantidadesAgrandados(todosLosCargosSeleccionados ? {} : Object.fromEntries(agrandados.map((elemento) => [elemento.id, elemento.upsizeQuantity || 0])));
    establecerTvSeleccionada(!todosLosCargosSeleccionados && cargoTvPendiente > 0);
  };

  const esVentaExterna = Boolean(
    estadia.isExternalSale ||
    estadia.notes?.includes('VENTA_EXTERNA') ||
    estadia.clientName?.toLowerCase().includes('venta externa'),
  );

  // ─── 1. Cálculo de Tiempo e Integrantes ───
  const importesPorIntegrante = useMemo(() => {
    if (esVentaExterna) {
      return [];
    }

    if (estadia.selectedMembersList) {
      return estadia.selectedMembersList.map((m) => {
        const minutos = m.totalMinutes || 1;
        const precio = m.timeCost ?? calcularTarifaPorMinutos(minutos, tarifarioAplicable);
        return {
          id: m.id,
          name: m.name,
          minutes: minutos,
          price: precio,
        };
      });
    }

    if (estadia.members && estadia.members.length > 0) {
      const pendientes = estadia.members.filter((m) => m.paymentStatus !== 'PAGADO');
      return pendientes.map((m) => {
        const minutos = m.totalMinutes || m.elapsedMinutes || 1;
        const precio = calcularTarifaPorMinutos(minutos, tarifarioAplicable);
        return {
          id: m.id,
          name: m.name,
          minutes: minutos,
          price: precio,
        };
      });
    }

    // Cálculo para grupos anteriores que llegan sin integrantes detallados.
    const minutos = estadia.totalMinutes || 1;
    const precio = calcularTarifaPorMinutos(minutos, tarifarioAplicable);
    return [
      {
        id: estadia.id,
        name: estadia.clientName || 'Grupo',
        minutes: minutos,
        price: precio * (estadia.peopleCount || 1),
      },
    ];
  }, [estadia, tarifarioAplicable, esVentaExterna]);

  const subtotalTiempo = useMemo(() => {
    return importesPorIntegrante.reduce((suma, m) => suma + m.price, 0);
  }, [importesPorIntegrante]);

  // ─── 2. Cálculo de Pedidos Adicionales Seleccionados ───
  const productosSeleccionados = useMemo(() => {
    return todosPedidos
      .filter((producto) => !producto.isPaid && (
        (cantidadesProductosSeleccionadas[producto.id] || 0) > 0 ||
        (cantidadesAgrandadosSeleccionadas[producto.id] || 0) > 0
      ))
      .map((producto) => ({
        ...producto,
        selectedQuantity: cantidadesProductosSeleccionadas[producto.id] || 0,
        selectedUpsizeQuantity: cantidadesAgrandadosSeleccionadas[producto.id] || 0,
      }));
  }, [todosPedidos, cantidadesProductosSeleccionadas, cantidadesAgrandadosSeleccionadas]);

  const subtotalProductos = useMemo(() => {
    return productosSeleccionados.reduce((suma, p) => {
      const precioPorUnidad = Number(p.unitPrice || 0);
      const precioAgrandado = Number(p.upsizeUnitPrice || 0);
      return suma + p.selectedQuantity * precioPorUnidad + p.selectedUpsizeQuantity * precioAgrandado;
    }, 0);
  }, [productosSeleccionados]);

  const totalAgrandadosSeleccionados = useMemo(
    () => productosSeleccionados.reduce((total, producto) => total + producto.selectedUpsizeQuantity, 0),
    [productosSeleccionados],
  );

  // ─── 3. Monto Total Automático ───
  const totalCalculado = useMemo(() => {
    return Number((subtotalTiempo + subtotalProductos + subtotalTv).toFixed(2));
  }, [subtotalTiempo, subtotalProductos, subtotalTv]);

  // Estados del monto a cobrar y división
  const [importeTotal, establecerImporteTotal] = useState<string>(totalCalculado.toFixed(2));
  const [importeEfectivo, establecerImporteEfectivo] = useState<string>(totalCalculado.toFixed(2));
  const [importeQr, establecerImporteQr] = useState<string>('0.00');
  const [motivoModificacion, establecerMotivoModificacion] = useState<string>('');
  const [notas, establecerNotas] = useState('');
  const [enviandoFormulario, establecerEnviandoFormulario] = useState(false);
  const [error, establecerError] = useState<string | null>(null);

  // Sincronizar monto automático cada vez que cambien el tiempo o los productos seleccionados
  useEffect(() => {
    const formateado = totalCalculado.toFixed(2);
    establecerImporteTotal(formateado);
    establecerImporteEfectivo(formateado);
    establecerImporteQr('0.00');
    establecerMotivoModificacion('');
    establecerError(null);
  }, [totalCalculado]);

  // Números parseados
  const totalNumerico = parseFloat(importeTotal) || 0;
  const efectivoNumerico = parseFloat(importeEfectivo) || 0;
  const qrNumerico = parseFloat(importeQr) || 0;
  const sumaPorMedios = Number((efectivoNumerico + qrNumerico).toFixed(2));
  const diferenciaDivision = Number((totalNumerico - sumaPorMedios).toFixed(2));

  // Detección de modificación manual del monto total
  const importeModificado = useMemo(() => {
    return Math.abs(totalNumerico - totalCalculado) > 0.01;
  }, [totalNumerico, totalCalculado]);

  // Validación obligatoria: Efectivo + QR debe coincidir exactamente con el total
  const distribucionValida = totalNumerico >= 0 && Math.abs(diferenciaDivision) < 0.01;

  if (!abierto) return null;

  const restablecerImporteCalculado = () => {
    const formateado = totalCalculado.toFixed(2);
    establecerImporteTotal(formateado);
    establecerImporteEfectivo(formateado);
    establecerImporteQr('0.00');
    establecerMotivoModificacion('');
    establecerError(null);
  };

  const confirmarFormulario = async (e: React.FormEvent) => {
    e.preventDefault();
    establecerError(null);

    if (totalNumerico < 0) {
      establecerError('El total a cobrar no puede ser negativo.');
      return;
    }

    if (totalNumerico < subtotalTv) {
      establecerError('El total debe cubrir el cargo completo por uso de TV.');
      return;
    }

    if (!distribucionValida) {
      establecerError(
        `Validación requerida: La suma de Efectivo (Bs ${efectivoNumerico.toFixed(2)}) + QR (Bs ${qrNumerico.toFixed(2)}) debe coincidir exactamente con el Total a Cobrar (Bs ${totalNumerico.toFixed(2)}). Diferencia: Bs ${diferenciaDivision.toFixed(2)}`,
      );
      return;
    }

    if (importeModificado && !motivoModificacion) {
      establecerError(
        'El monto total fue modificado manualmente. Es obligatorio seleccionar una de las 4 opciones de justificación antes de procesar el cobro.',
      );
      return;
    }

    // Determinar el medio a partir de los importes que se enviarán al servidor.
    let medioDePago: 'EFECTIVO' | 'QR' | 'MIXTO' = 'MIXTO';
    if (efectivoNumerico > 0 && qrNumerico <= 0) {
      medioDePago = 'EFECTIVO';
    } else if (qrNumerico > 0 && efectivoNumerico <= 0) {
      medioDePago = 'QR';
    } else {
      medioDePago = 'MIXTO';
    }

    try {
      establecerEnviandoFormulario(true);
      const esMultiple = importesPorIntegrante.length > 1;
      const esIndividual = importesPorIntegrante.length === 1;

      const nombresIntegrantes = importesPorIntegrante.map((m) => m.name).join(', ');
      const notaPredeterminada = esVentaExterna
        ? `Venta externa de cafetería - ${estadia.clientName || 'Cliente mostrador'}`
        : esMultiple
          ? `Cobro a ${importesPorIntegrante.length} personas (${nombresIntegrantes}) - Entrada: ${estadia.clientName}`
          : esIndividual
            ? `Cobro a ${importesPorIntegrante[0].name} - Entrada: ${estadia.clientName}`
            : `Cobro grupo completo: ${estadia.clientName}`;

      const notasFinales = importeModificado
        ? `${notas.trim() ? `${notas.trim()} | ` : ''}[Monto modificado: ${motivoModificacion} (Calculado: Bs ${totalCalculado.toFixed(2)})]`
        : (notas.trim() || notaPredeterminada);

      await consultarApi('/payments', {
        method: 'POST',
        body: JSON.stringify({
          stayId: estadia.stayId || estadia.id,
          checkoutToken: estadia.checkoutToken,
          stayMemberId:
            estadia.stayMemberId ||
            (estadia.stayMemberIds && estadia.stayMemberIds.length === 1 ? estadia.stayMemberIds[0] : undefined),
          stayMemberIds:
            estadia.stayMemberIds && estadia.stayMemberIds.length > 0
              ? estadia.stayMemberIds
              : importesPorIntegrante.map((m) => m.id),
          includeTvFee: subtotalTv > 0 || undefined,
          orderItems: productosSeleccionados.length > 0
            ? productosSeleccionados.map((producto) => ({
              orderItemId: producto.id,
              quantity: producto.selectedQuantity,
              upsizeQuantity: producto.selectedUpsizeQuantity,
            }))
            : undefined,
          method: medioDePago,
          amount: totalNumerico,
          amountCash: efectivoNumerico,
          amountQr: qrNumerico,
          isAmountModified: importeModificado,
          originalAmount: importeModificado ? totalCalculado : undefined,
          modificationReason: importeModificado ? motivoModificacion : undefined,
          notes: notasFinales,
        }),
      });

      // Solo tras la confirmación del servidor se refresca Caja y se cierra el modal.
      alCompletar();
      alCerrar();
    } catch (errorCapturado) {
      establecerError(obtenerMensajeError(errorCapturado, 'Error al procesar el cobro'));
      if (errorCapturado instanceof ErrorApi && errorCapturado.status === 409) {
        try {
          await alActualizarCobro();
        } catch (errorActualizacion) {
          establecerError(obtenerMensajeError(errorActualizacion, 'Vuelve a abrir el cobro desde Caja'));
        }
      }
    } finally {
      establecerEnviandoFormulario(false);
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
                Cobro ({estadia.clientName}) · {importesPorIntegrante.length} {importesPorIntegrante.length === 1 ? 'persona' : 'personas'}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={alCerrar}
            disabled={enviandoFormulario}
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

        <form onSubmit={confirmarFormulario} className="p-5 space-y-4 max-h-[78vh] overflow-y-auto">
          {/* ── 1. Resumen de Personas y Tarifario por Tiempo ── */}
          {esVentaExterna ? (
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
                  Subtotal: Bs. {subtotalTiempo.toFixed(2)}
                </span>
              </div>

              <div className="space-y-2">
                {importesPorIntegrante.map((m) => (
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
                Bs {(subtotalProductos + subtotalTv).toFixed(2)}
              </strong>
            </div>

            {seleccionAdicionalesBloqueada ? (
              <p className="text-[11px] text-slate-400">Al liquidar el grupo se incluyen todos los cargos pendientes.</p>
            ) : gruposAdicionales.length + gruposAgrandados.length + Number(cargoTvPendiente > 0) > 1 && (
              <button type="button" onClick={alternarTodosLosCargos} className="text-xs font-bold text-amber-200 hover:underline">
                {todosLosCargosSeleccionados ? 'Deseleccionar todos' : 'Seleccionar todos'}
              </button>
            )}

            {adicionales.length > 0 && (
              <div className="space-y-1.5">
                <h5 className="text-[11px] font-semibold text-slate-400">Adicionales</h5>
                {gruposAdicionales.map((grupo) => (
                  <TarjetaCargoCobro key={grupo.key} nombre={grupo.name} etiqueta={`Adicional · ${grupo.name}`}
                    pendiente={grupo.items.reduce((suma, elemento) => suma + elemento.quantity, 0)}
                    seleccionado={grupo.items.reduce((suma, elemento) => suma + (cantidadesProductosSeleccionadas[elemento.id] || 0), 0)}
                    precioUnitario={grupo.unitPrice}
                    alCambiar={seleccionAdicionalesBloqueada ? undefined : (cantidad) => establecerProductoCantidad(grupo.items, cantidad)} />
                ))}
              </div>
            )}

            {agrandados.length > 0 && (
              <div className="space-y-1.5">
                <h5 className="text-[11px] font-semibold text-slate-400">Agrandados</h5>
                {gruposAgrandados.map((grupo) => (
                  <TarjetaCargoCobro key={grupo.key} nombre={grupo.name} etiqueta={`Agrandado · ${grupo.name}`}
                    pendiente={grupo.items.reduce((suma, elemento) => suma + (elemento.upsizeQuantity || 0), 0)}
                    seleccionado={grupo.items.reduce((suma, elemento) => suma + (cantidadesAgrandadosSeleccionadas[elemento.id] || 0), 0)}
                    maximoSeleccionable={grupo.items.reduce((suma, elemento) => suma + obtenerMaximoAgrandados(elemento), 0)}
                    precioUnitario={grupo.unitPrice}
                    alCambiar={seleccionAdicionalesBloqueada ? undefined : (cantidad) => establecerAgrandadoCantidad(grupo.items, cantidad)} />
                ))}
              </div>
            )}

            {cargoTvPendiente > 0 && (
              <TarjetaCargoCobro nombre="Uso de TV" etiqueta="Uso de TV" pendiente={1} seleccionado={Number(subtotalTv > 0)}
                precioUnitario={cargoTvPendiente} alCambiar={seleccionAdicionalesBloqueada ? undefined : (cantidad) => establecerTvSeleccionada(cantidad > 0)}
                estado={subtotalTv > 0 ? 'Cargo único incluido en este cobro' : 'Disponible para este cobro'} />
            )}

            {adicionales.length === 0 && agrandados.length === 0 && cargoTvPendiente === 0 && (
              <p className="py-2 text-center text-xs text-slate-400">No hay cargos adicionales pendientes.</p>
            )}
          </section>

          {/* ── 3. Resumen y Monto Total a Cobrar Automático ── */}
          <div className="rounded-2xl border border-white/10 bg-[#0b1220] p-4 space-y-3">
            {!esVentaExterna && (
              <div className="flex items-center justify-between text-xs border-b border-white/8 pb-2 text-slate-300">
                <span>Tiempo ({importesPorIntegrante.length} personas):</span>
                <strong className="text-white font-mono">Bs. {subtotalTiempo.toFixed(2)}</strong>
              </div>
            )}
            <div className="flex items-center justify-between text-xs border-b border-white/8 pb-2 text-slate-300">
              <span>
                Consumos adicionales ({productosSeleccionados.reduce((total, producto) => total + producto.selectedQuantity, 0)} unidades
                {totalAgrandadosSeleccionados > 0 ? ` · ${totalAgrandadosSeleccionados} agrandado${totalAgrandadosSeleccionados === 1 ? '' : 's'}` : ''}):
              </span>
              <strong className="text-[#fcd34d] font-mono">Bs. {subtotalProductos.toFixed(2)}</strong>
            </div>

            {subtotalTv > 0 && (
              <div className="flex items-center justify-between border-b border-white/8 pb-2 text-xs text-slate-300">
                <span>Uso de TV</span>
                <strong className="font-mono text-[#fcd34d]">Bs {subtotalTv.toFixed(2)}</strong>
              </div>
            )}

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-black uppercase tracking-wide text-white">
                  Monto Total a Cobrar
                </label>
                {importeModificado ? (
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
                  value={importeTotal}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => {
                    const valor = e.target.value;
                    establecerImporteTotal(valor);
                    establecerImporteEfectivo(valor);
                    establecerImporteQr('0.00');
                  }}
                  className={`w-full rounded-xl border py-2.5 pl-10 pr-3 text-xl font-black outline-none transition ${importeModificado
                      ? 'border-amber-500/60 bg-[#0b1220] text-amber-300 focus:border-amber-400 focus:ring-2 focus:ring-amber-400/25'
                      : 'border-white/15 bg-[#0b1220] text-[#34d399] focus:border-[#34d399] focus:ring-2 focus:ring-[#34d399]/25'
                    }`}
                />
              </div>
            </div>

            {/* Justificación obligatoria en caso de modificación */}
            {importeModificado && (
              <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3.5 space-y-2.5 animate-fade-in">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-black text-amber-300">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
                    <span>Monto Modificado (Calculado: Bs {totalCalculado.toFixed(2)})</span>
                  </div>
                  <button
                    type="button"
                    onClick={restablecerImporteCalculado}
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
                  {MOTIVOS_MODIFICACION.map((motivo) => {
                    const esSeleccionado = motivoModificacion === motivo;
                    return (
                      <button
                        key={motivo}
                        type="button"
                        onClick={() => establecerMotivoModificacion(motivo)}
                        className={`flex items-center justify-between p-2.5 rounded-xl border text-xs font-bold transition text-left ${esSeleccionado
                            ? 'border-amber-400 bg-amber-500/25 text-white shadow-sm ring-1 ring-amber-400/50'
                            : 'border-white/10 bg-[#0b1220]/70 text-slate-300 hover:bg-white/5 hover:text-white'
                          }`}
                      >
                        <span className="flex items-center gap-2">
                          <span
                            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border text-[10px] ${esSeleccionado
                                ? 'border-amber-400 bg-amber-400 text-slate-900 font-black'
                                : 'border-white/20'
                              }`}
                          >
                            {esSeleccionado && <Check aria-hidden="true" className="h-3 w-3" />}
                          </span>
                          <span>{motivo}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>

                {!motivoModificacion && (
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
                  onClick={() => { establecerImporteEfectivo(totalNumerico.toFixed(2)); establecerImporteQr('0.00'); }}
                  className="rounded-lg border border-[#34d399]/30 bg-[#34d399]/10 px-2.5 py-1 text-[10px] font-bold text-[#6ee7b7] hover:bg-[#34d399]/20 transition cursor-pointer"
                >
                  Todo Efectivo
                </button>
                <button
                  type="button"
                  onClick={() => { establecerImporteQr(totalNumerico.toFixed(2)); establecerImporteEfectivo('0.00'); }}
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
                  value={importeEfectivo}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => {
                    const valor = e.target.value;
                    establecerImporteEfectivo(valor);
                    const importeEnEfectivo = parseFloat(valor) || 0;
                    const resto = Math.max(0, totalNumerico - importeEnEfectivo);
                    establecerImporteQr(resto.toFixed(2));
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
                  value={importeQr}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => {
                    const valor = e.target.value;
                    establecerImporteQr(valor);
                    const importeEnQr = parseFloat(valor) || 0;
                    const resto = Math.max(0, totalNumerico - importeEnQr);
                    establecerImporteEfectivo(resto.toFixed(2));
                  }}
                  className="w-full rounded-lg border border-white/10 bg-[#0b1220] px-2.5 sm:px-3 py-2 text-sm font-black text-white outline-none focus:border-[#7c5cff]"
                />
              </div>
            </div>

            {/* Validación obligatoria de coincidencia en tiempo real */}
            <div
              className={`rounded-xl border p-2.5 text-xs flex items-center justify-between font-bold ${distribucionValida
                ? 'border-[#34d399]/40 bg-[#34d399]/10 text-[#6ee7b7]'
                : 'border-[#fb7185]/40 bg-[#fb7185]/10 text-[#fda4af]'
                }`}
            >

              <span>
                {distribucionValida
                  ? 'Los montos coinciden'
                  : diferenciaDivision > 0
                    ? `Faltan Bs. ${diferenciaDivision.toFixed(2)}`
                    : `Sobran Bs. ${Math.abs(diferenciaDivision).toFixed(2)}`
                }
              </span>

              {distribucionValida ? (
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
              value={notas}
              onChange={(e) => establecerNotas(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#0b1220] px-3 py-2 text-xs text-slate-200 outline-none focus:border-[#7c5cff]"
            />
          </div>

          {/* Botones de acción */}
          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={alCerrar}
              disabled={enviandoFormulario}
              className="w-1/3 rounded-xl border border-white/10 bg-white/5 py-3 text-xs font-bold text-slate-300 transition hover:bg-white/10 disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={enviandoFormulario || !distribucionValida || totalNumerico < 0 || (importeModificado && !motivoModificacion)}
              className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#058148] via-[#10b981] to-[#34d399] py-3 text-xs font-black text-white shadow-lg shadow-emerald-500/25 transition active:scale-[0.98] hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {enviandoFormulario ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                  <span>Procesando Cobro...</span>
                </>
              ) : importeModificado && !motivoModificacion ? (
                <>
                  <AlertTriangle className="h-4 w-4 text-amber-300" />
                  <span>Selecciona una justificación</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  <span>
                    Cobrar Bs. {totalNumerico.toFixed(2)} {estadia.isFullGroup ? ' (Total)' : ' (Parcial)'}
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
