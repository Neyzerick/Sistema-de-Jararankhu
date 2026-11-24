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
import { useSesion } from '@/components/proveedor-sesion';
import { consultarApi } from '@/lib/cliente-api';
import { obtenerMensajeError } from '@/lib/errores';
import { MovimientoEditable, ModalMovimiento } from '@/components/caja/modal-movimiento';
import { ModalArqueo } from '@/components/caja/modal-arqueo';
import { ModalCobro, EstadiaPendiente } from '@/components/caja/modal-cobro';
import { ModalRegistrarGrupo, FormularioRegistroGrupo } from '@/components/estadias/modal-registrar-grupo';
import { ModalRegistrarVentaExterna, FormularioVentaExterna } from '@/components/caja/modal-registrar-venta-externa';
import type { Tarifario } from '@/lib/tarifas-estadia';
import type { PagoTurno } from '@/components/caja/tipos-cobro';
import type { DatosTurnoActual, SugerenciaApertura, TurnoHistorico } from '@/components/caja/tipos-turno';
import { obtenerEtiquetaGrupoPago } from '@/components/caja/formato-hora';
import { formatearHoraBolivia, obtenerEtiquetaGrupo, esVentaExterna } from '@/lib/hora-estadia';
import { ModalComprobantePago } from '@/components/caja/modal-comprobante-pago';
import { ModalHistorialCierres } from '@/components/caja/modal-historial-cierres';
import type { DistribucionImportes } from '@/components/caja/importes-por-medio';
import { ModalCorregirMedioPago } from '@/components/caja/modal-corregir-medio-pago';
import { FormularioAperturaTurno } from '@/components/caja/formulario-apertura-turno';
import { ResumenTurno } from '@/components/caja/resumen-turno';
import { PestanaMovimientos } from '@/components/caja/pestana-movimientos';
import { PestanaCobros } from '@/components/caja/pestana-cobros';
import { TarjetaVentaExterna } from '@/components/caja/tarjeta-venta-externa';
import { TarjetaEstadiaPendiente } from '@/components/caja/tarjeta-estadia-pendiente';

const crearFormularioRegistroGrupo = (): FormularioRegistroGrupo => ({
  cantidadPersonas: 1,
  usaTv: false,
  notas: '',
});

export default function PaginaCaja() {
  const { usuario, tieneRol } = useSesion();
  const navegador = useRouter();
  const esAdministrador = tieneRol('ADMINISTRADOR');

  const [turno, establecerTurno] = useState<DatosTurnoActual | null>(null);
  const [estadiasPendientes, establecerEstadiasPendientes] = useState<EstadiaPendiente[]>([]);
  const [cantidadEstadiasActivas, establecerCantidadEstadiasActivas] = useState(0);
  const [tarifarioActivo, establecerTarifarioActivo] = useState<Tarifario | null>(null);
  const [cargando, establecerCargando] = useState(true);
  const [horaActual, establecerHoraActual] = useState<number>(0);
  const [pestanaActiva, establecerPestanaActiva] = useState<'pending' | 'movements' | 'payments'>('pending');

  // Cronómetro local en tiempo real (1 segundo)
  useEffect(() => {
    const actualizarReloj = () => establecerHoraActual(Date.now());
    actualizarReloj();
    const temporizador = setInterval(actualizarReloj, 1000);
    return () => clearInterval(temporizador);
  }, []);

  // Buscador por hora e identificador de grupo
  const [busquedaGrupos, establecerBusquedaGrupos] = useState('');
  const [busquedaPagos, establecerBusquedaPagos] = useState('');
  const [pagosConsultados, establecerPagosConsultados] = useState<PagoTurno[]>([]);
  const [fechaFiltroPagos, establecerFechaFiltroPagos] = useState('');
  const [turnoFiltroPagos, establecerTurnoFiltroPagos] = useState<'TODOS' | 'MANANA' | 'TARDE'>('TODOS');
  const [cargandoHistorialPagos, establecerCargandoHistorialPagos] = useState(false);

  // Estado para movimientos filtrados (admin puede filtrar por fecha/turno)
  const [fechaFiltroMovimientos, establecerFechaFiltroMovimientos] = useState('');
  const [turnoFiltroMovimientos, establecerTurnoFiltroMovimientos] = useState<'TODOS' | 'MANANA' | 'TARDE'>('TODOS');
  const [listaMovimientos, establecerListaMovimientos] = useState<DatosTurnoActual['movements']>([]);
  const [cargandoMovimientos, establecerCargandoMovimientos] = useState(false);

  // Estado para eliminación de estadía (solo admin)
  const [estadiaParaEliminar, establecerEstadiaParaEliminar] = useState<EstadiaPendiente | null>(null);
  const [eliminandoEstadia, establecerEliminandoEstadia] = useState(false);
  const [errorEliminacionEstadia, establecerErrorEliminacionEstadia] = useState<string | null>(null);

  // Filtrado de grupos pendientes por hora (identificador principal de sala)
  const estadiasPendientesFiltradas = useMemo(() => {
    // Excluir grupos que ya estén totalmente saldados sin cobro pendiente
    const listaActiva = estadiasPendientes.filter((estadia) => {
      if (estadia.paymentStatus === 'PAGADO') return false;
      // Las ventas externas siempre se muestran mientras no estén pagadas
      const esExterna = esVentaExterna(estadia);
      if (esExterna) return true;
      const integrantesPendientes = (estadia.members || []).filter((m) => m.paymentStatus !== 'PAGADO');
      const pedidosPendientes = (estadia.additionalOrders || []).filter((o) => !o.isPaid);
      if (integrantesPendientes.length === 0 && pedidosPendientes.length === 0 && (estadia.remainingBalance ?? 0) <= 0) {
        return false;
      }
      return true;
    });

    const consulta = busquedaGrupos.trim().toLowerCase();
    if (!consulta) return listaActiva;

    return listaActiva.filter((estadia) => {
      const hora = formatearHoraBolivia(estadia.startTime, '');
      if (hora && hora.replace(/^0/, '').includes(consulta)) return true;
      if (obtenerEtiquetaGrupo(estadia).toLowerCase().includes(consulta)) return true;

      // Nombre de algún integrante del grupo
      if (estadia.members && estadia.members.some((m) => m.name.toLowerCase().includes(consulta))) {
        return true;
      }

      return false;
    });
  }, [estadiasPendientes, busquedaGrupos]);

  // Filtrado de cobros realizados por hora o número de recibo
  // Tanto admin como cajero usan adminPayments (el backend restringe cajeros a hoy)
  const pagosFiltrados = useMemo(() => {
    const consulta = busquedaPagos.trim().toLowerCase();
    const pagos = pagosConsultados.length > 0 || pestanaActiva === 'payments' ? pagosConsultados : (turno?.payments || []);
    if (!consulta) return pagos;

    return pagos.filter((p) => {
      const textoHora = obtenerEtiquetaGrupoPago(p).toLowerCase();
      const finTexto = formatearHoraBolivia(p.endTime || p.createdAt).toLowerCase();
      if (textoHora.includes(consulta) || finTexto.includes(consulta)) return true;
      if (p.paymentNumber && String(p.paymentNumber).includes(consulta)) return true;
      if (p.notes && p.notes.toLowerCase().includes(consulta)) return true;
      return false;
    });
  }, [turno?.payments, pagosConsultados, pestanaActiva, busquedaPagos]);

  const pagosMostrados = pagosConsultados.length > 0 || pestanaActiva === 'payments' ? pagosConsultados : (turno?.payments || []);
  const puedeCorregirMedioPago = (pago: PagoTurno) =>
    (['EFECTIVO', 'QR', 'MIXTO'].includes(pago.method)) &&
    !!turno?.payments.some((pagoActual) => pagoActual.id === pago.id);

  // Modales
  const [modalMovimientoAbierto, establecerModalMovimientoAbierto] = useState(false);
  const [movimientoParaEditar, establecerMovimientoParaEditar] = useState<MovimientoEditable | null>(null);
  const [arqueoAbierto, establecerArqueoAbierto] = useState(false);
  const [editandoEfectivoInicial, establecerEditandoEfectivoInicial] = useState(false);
  const [entradaCorreccionEfectivo, establecerEntradaCorreccionEfectivo] = useState('');
  const [guardandoEfectivoInicial, establecerGuardandoEfectivoInicial] = useState(false);
  const [estadiaParaCobrar, establecerEstadiaParaCobrar] = useState<EstadiaPendiente | null>(null);

  // Comprobante / recibo en pestaña de cobros
  const [pagoDelComprobante, establecerPagoDelComprobante] = useState<PagoTurno | null>(null);
  const [errorCorreccionPago, establecerErrorCorreccionPago] = useState<string | null>(null);
  const [pagoParaCorregir, establecerPagoParaCorregir] = useState<PagoTurno | null>(null);
  const [corrigiendoMedioPago, establecerCorrigiendoMedioPago] = useState(false);

  // Registro de nuevo grupo directamente desde Caja
  const [registroGrupoAbierto, establecerRegistroGrupoAbierto] = useState(false);
  const [registrandoGrupo, establecerRegistrandoGrupo] = useState(false);
  const [formularioRegistro, establecerFormularioRegistro] = useState<FormularioRegistroGrupo>(crearFormularioRegistroGrupo);

  // Registro de venta externa (sin permanencia en sala)
  const [registroVentaExternaAbierto, establecerRegistroVentaExternaAbierto] = useState(false);
  const [registrandoVentaExterna, establecerRegistrandoVentaExterna] = useState(false);
  const [formularioVentaExterna, establecerFormularioVentaExterna] = useState<FormularioVentaExterna>({ nombreCliente: '', notas: '' });

  // Selección de integrantes específicos por grupo para cobro
  const [integrantesSeleccionadosPorEstadia, establecerIntegrantesSeleccionadosPorEstadia] = useState<Record<string, string[]>>({});

  // Alternar selección de integrante (cualquier integrante que no haya pagado puede seleccionarse)
  const alternarSeleccionIntegrante = (idEstadia: string, idIntegrante: string) => {
    const estadiaActual = estadiasPendientes.find((s) => s.id === idEstadia);
    const integrante = estadiaActual?.members?.find((m) => m.id === idIntegrante);
    if (!integrante || integrante.paymentStatus === 'PAGADO') {
      return;
    }

    establecerIntegrantesSeleccionadosPorEstadia((anterior) => {
      const actual = anterior[idEstadia] || [];
      const existe = actual.includes(idIntegrante);
      return {
        ...anterior,
        [idEstadia]: existe ? actual.filter((id) => id !== idIntegrante) : [...actual, idIntegrante],
      };
    });
  };

  // Seleccionar o deseleccionar todos los integrantes no pagados del grupo
  const seleccionarIntegrantesPendientes = (estadia: EstadiaPendiente) => {
    const pendientes = (estadia.members || [])
      .filter((m) => m.paymentStatus !== 'PAGADO')
      .map((m) => m.id);

    establecerIntegrantesSeleccionadosPorEstadia((anterior) => {
      const actual = anterior[estadia.id] || [];
      const todosSeleccionados =
        pendientes.length > 0 &&
        pendientes.every((id) => actual.includes(id)) &&
        actual.length >= pendientes.length;

      return {
        ...anterior,
        [estadia.id]: todosSeleccionados ? [] : pendientes,
      };
    });
  };

  // Cobro unificado: Abrir modal de cobro calculando el tiempo hasta este momento (sin detener integrantes hasta confirmar el pago)
  const cobrarIntegrantesSeleccionados = (estadia: EstadiaPendiente) => {
    const idsIntegrantesSeleccionados = integrantesSeleccionadosPorEstadia[estadia.id] || [];
    const integrantesPendientes = (estadia.members || []).filter((m) => m.paymentStatus !== 'PAGADO');
    const productosPendientes = (estadia.additionalOrders || []).filter((o) => !o.isPaid);
    const tieneCargosRestantes = productosPendientes.length > 0 || (estadia.pendingTvFee ?? 0) > 0;
    if (idsIntegrantesSeleccionados.length === 0 && (integrantesPendientes.length > 0 || !tieneCargosRestantes)) return;

    try {
      establecerMensajeError(null);

      // Determinar si están seleccionados todos los impagos del grupo
      const todosLosPendientesSeleccionados = integrantesPendientes.every((m) => idsIntegrantesSeleccionados.includes(m.id));

      const ahora = new Date();
      const listaIntegrantes = (estadia.members || []).filter((m) => idsIntegrantesSeleccionados.includes(m.id));
      const ventaExterna = esVentaExterna(estadia);

      establecerEstadiaParaCobrar({
        id: estadia.id,
        stayId: estadia.id,
        clientName: obtenerEtiquetaGrupo(estadia),
        peopleCount: listaIntegrantes.length,
        totalMinutes: estadia.totalMinutes,
        isExternalSale: ventaExterna,
        notes: estadia.notes,
        stayMemberIds: idsIntegrantesSeleccionados,
        selectedMembersList: listaIntegrantes.map((m) => {
          const minutos =
            m.status === 'FINALIZADO' && m.totalMinutes
              ? m.totalMinutes
              : Math.max(1, Math.ceil((ahora.getTime() - new Date(m.startTime).getTime()) / 60000));
          return {
            id: m.id,
            name: m.name,
            totalMinutes: ventaExterna ? 0 : minutos,
            timeCost: m.timeCost,
            status: m.status,
          };
        }),
        additionalOrders: estadia.additionalOrders,
        pendingTvFee: estadia.pendingTvFee,
        selectedOrderItemsList: todosLosPendientesSeleccionados ? productosPendientes : [],
        selectedOrderItemIds: todosLosPendientesSeleccionados ? productosPendientes.map((p) => p.id) : [],
        isFullGroup: todosLosPendientesSeleccionados,
      });
    } catch (errorCapturado) {
      establecerMensajeError(obtenerMensajeError(errorCapturado, 'Error al abrir el cobro de las personas seleccionadas'));
    }
  };

  // Cobro específico de Venta Externa (sin cálculo de permanencia en sala)
  const cobrarVentaExterna = (estadia: EstadiaPendiente) => {
    try {
      establecerMensajeError(null);
      const productosPendientes = (estadia.additionalOrders || []).filter((o) => !o.isPaid);
      const idsIntegrantes = (estadia.members || []).map((m) => m.id);

      establecerEstadiaParaCobrar({
        id: estadia.id,
        stayId: estadia.id,
        clientName: obtenerEtiquetaGrupo(estadia),
        peopleCount: 1,
        totalMinutes: estadia.totalMinutes || 0,
        isExternalSale: true,
        notes: estadia.notes,
        stayMemberIds: idsIntegrantes,
        selectedMembersList: (estadia.members || []).map((m) => ({
          id: m.id,
          name: m.name,
          totalMinutes: 0,
          status: m.status,
        })),
        additionalOrders: estadia.additionalOrders,
        selectedOrderItemsList: productosPendientes,
        selectedOrderItemIds: productosPendientes.map((p) => p.id),
        isFullGroup: true,
      });
    } catch (errorCapturado) {
      establecerMensajeError(obtenerMensajeError(errorCapturado, 'Error al abrir cobro de venta externa'));
    }
  };

  // Registro de grupo sin iniciar el reloj; el siguiente paso es elegir pedidos.
  const registrarGrupoDesdeCaja = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      establecerRegistrandoGrupo(true);
      const estadiaCreada = await consultarApi<{ id: string }>('/stays', {
        method: 'POST',
        body: JSON.stringify({
          peopleCount: Number(formularioRegistro.cantidadPersonas),
          usesTv: formularioRegistro.usaTv,
          requestedHours: 1,
          notes: formularioRegistro.notas?.trim() || undefined,
        }),
      });

      establecerRegistroGrupoAbierto(false);
      establecerFormularioRegistro(crearFormularioRegistroGrupo());

      // Redirigir directamente al pedido del grupo
      if (estadiaCreada?.id) {
        navegador.push(`/dashboard/orders?stayId=${estadiaCreada.id}`);
      } else {
        navegador.push('/dashboard/orders');
      }
    } catch (errorCapturado) {
      establecerMensajeError(obtenerMensajeError(errorCapturado, 'Error al registrar grupo'));
    } finally {
      establecerRegistrandoGrupo(false);
    }
  };

  // Registro de Venta Externa directamente desde Caja
  const registrarVentaExterna = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      establecerRegistrandoVentaExterna(true);
      const estadiaCreada = await consultarApi<{ id: string }>('/stays', {
        method: 'POST',
        body: JSON.stringify({
          clientName: formularioVentaExterna.nombreCliente?.trim() || undefined,
          peopleCount: 1,
          requestedHours: 0,
          notes: formularioVentaExterna.notas.trim() || undefined,
        }),
      });

      establecerRegistroVentaExternaAbierto(false);
      establecerFormularioVentaExterna({ nombreCliente: '', notas: '' });

      // Redirigir directamente al pedido de la venta externa
      if (estadiaCreada?.id) {
        navegador.push(`/dashboard/orders?stayId=${estadiaCreada.id}`);
      } else {
        navegador.push('/dashboard/orders');
      }
    } catch (errorCapturado) {
      establecerMensajeError(obtenerMensajeError(errorCapturado, 'Error al registrar venta externa'));
    } finally {
      establecerRegistrandoVentaExterna(false);
    }
  };

  // Formulario apertura de turno
  const [tipoTurnoApertura, establecerAbiertoTurnoTipo] = useState<'MANANA' | 'TARDE'>('MANANA');
  const [entradaEfectivoInicial, establecerEntradaEfectivoInicial] = useState('0.00');
  const [notasApertura, establecerAbiertoNotas] = useState('');
  const [abriendoTurno, establecerAbriendoTurno] = useState(false);
  const [mensajeError, establecerMensajeError] = useState<string | null>(null);
  const [sugerenciaApertura, establecerSugerenciaApertura] = useState<SugerenciaApertura | null>(null);
  const [historialAbierto, establecerHistorialAbierto] = useState(false);
  const [historialTurnos, establecerHistorialTurnos] = useState<TurnoHistorico[]>([]);
  const [cargandoHistorial, establecerCargandoHistorial] = useState(false);

  // Reúne turno, estadías pendientes y tarifario. También carga el fondo sugerido cuando toca abrir caja.
  const cargarDatos = useCallback(async () => {
    try {
      establecerCargando(true);
      establecerMensajeError(null);
      const [datosTurno, datosPendientes, estadiasActivas, tarifarioVigente, sugerencia] = await Promise.all([
        consultarApi<DatosTurnoActual | null>('/cash/current'),
        consultarApi<EstadiaPendiente[]>('/payments/pending'),
        // El contador es complementario: una falla aislada no debe impedir
        // cargar el turno ni los cobros.
        consultarApi<unknown[]>('/stays/active').catch(() => []),
        consultarApi<Tarifario | null>('/settings/pricing/active').catch(() => null),
        consultarApi<SugerenciaApertura>('/cash/opening-suggestion').catch(() => null),
      ]);
      establecerTurno(datosTurno);
      establecerSugerenciaApertura(sugerencia);
      // Al terminar un cierre ya no existe un turno abierto: el efectivo que
      // quedó en caja pasa a ser el fondo inicial real del siguiente turno.
      // No se conserva un valor previo del formulario porque podría pertenecer
      // a un cierre anterior y abrir la caja con un monto incorrecto.
      if (!datosTurno && sugerencia?.cashCarryover !== undefined) {
        establecerEntradaEfectivoInicial(sugerencia.cashCarryover.toFixed(2));
      }
      establecerCantidadEstadiasActivas(estadiasActivas.length);
      const pendientesValidos = (datosPendientes || []).filter((s) => {
        if (s.paymentStatus === 'PAGADO') return false;
        const integrantesPendientes = (s.members || []).filter((m) => m.paymentStatus !== 'PAGADO');
        const pedidosPendientes = (s.additionalOrders || []).filter((o) => !o.isPaid);
        if (integrantesPendientes.length === 0 && pedidosPendientes.length === 0 && (s.remainingBalance ?? 0) <= 0) {
          return false;
        }
        return true;
      });
      establecerEstadiasPendientes(pendientesValidos);
      if (tarifarioVigente) {
        establecerTarifarioActivo(tarifarioVigente);
      }
    } catch (errorCapturado) {
      establecerMensajeError(obtenerMensajeError(errorCapturado, 'Error al cargar los datos de caja'));
    } finally {
      establecerCargando(false);
    }
  }, []);

  const abrirHistorial = async () => {
    try {
      establecerCargandoHistorial(true);
      establecerHistorialAbierto(true);
      const datos = await consultarApi<{ shifts: TurnoHistorico[] }>('/cash/history?limit=50');
      establecerHistorialTurnos(datos.shifts || []);
    } catch (errorCapturado) {
      establecerMensajeError(obtenerMensajeError(errorCapturado, 'No se pudo cargar el histórico de cierres'));
      establecerHistorialAbierto(false);
    } finally {
      establecerCargandoHistorial(false);
    }
  };

  useEffect(() => {
    cargarDatos();
  }, [cargarDatos]);

  useEffect(() => {
    if (pestanaActiva !== 'payments') return;

    const cargarPagos = async () => {
      try {
        establecerCargandoHistorialPagos(true);
        const parametros = new URLSearchParams({ limit: '100' });
        if (esAdministrador) {
          if (fechaFiltroPagos) parametros.set('date', fechaFiltroPagos);
          if (turnoFiltroPagos !== 'TODOS') parametros.set('shiftType', turnoFiltroPagos);
        }
        const datos = await consultarApi<{ payments: PagoTurno[] }>(`/payments/history?${parametros.toString()}`);
        establecerPagosConsultados(datos.payments || []);
      } catch (errorCapturado) {
        establecerMensajeError(obtenerMensajeError(errorCapturado, 'No se pudo cargar el historial de cobros'));
        establecerPagosConsultados([]);
      } finally {
        establecerCargandoHistorialPagos(false);
      }
    };

    cargarPagos();
  }, [pestanaActiva, fechaFiltroPagos, turnoFiltroPagos, esAdministrador]);

  useEffect(() => {
    if (pestanaActiva !== 'movements') return;

    const cargarMovimientos = async () => {
      try {
        establecerCargandoMovimientos(true);
        const parametros = new URLSearchParams({ limit: '200' });
        if (esAdministrador) {
          if (fechaFiltroMovimientos) parametros.set('date', fechaFiltroMovimientos);
          if (turnoFiltroMovimientos !== 'TODOS') parametros.set('shiftType', turnoFiltroMovimientos);
        }
        const datos = await consultarApi<{ movements: DatosTurnoActual['movements'] }>(`/cash/movements/history?${parametros.toString()}`);
        establecerListaMovimientos(datos.movements || []);
      } catch {
        // Si falla, mostrar los movimientos del turno actual como fallback
        establecerListaMovimientos(turno?.movements || []);
      } finally {
        establecerCargandoMovimientos(false);
      }
    };

    cargarMovimientos();
  }, [pestanaActiva, fechaFiltroMovimientos, turnoFiltroMovimientos, esAdministrador, turno]);

  const eliminarRegistro = async () => {
    if (!estadiaParaEliminar) return;
    try {
      establecerEliminandoEstadia(true);
      establecerErrorEliminacionEstadia(null);
      await consultarApi(`/stays/${estadiaParaEliminar.id}`, { method: 'DELETE' });
      establecerEstadiaParaEliminar(null);
      await cargarDatos();
    } catch (errorCapturado) {
      establecerErrorEliminacionEstadia(obtenerMensajeError(errorCapturado, 'No se pudo eliminar la estadía'));
    } finally {
      establecerEliminandoEstadia(false);
    }
  };

  // Envía la nueva distribución del pago. El servidor verifica que el turno siga abierto.
  const corregirMedioPago = async (distribucion: DistribucionImportes) => {
    if (!pagoParaCorregir || corrigiendoMedioPago) return;
    try {
      establecerCorrigiendoMedioPago(true);
      establecerErrorCorreccionPago(null);
      const corregido = await consultarApi<Partial<PagoTurno>>(`/payments/${pagoParaCorregir.id}/method`, {
        method: 'PATCH',
        body: JSON.stringify(distribucion),
      });
      establecerPagosConsultados((pagos) => pagos.map((pago) =>
        pago.id === pagoParaCorregir.id ? { ...pago, ...corregido } : pago,
      ));
      establecerPagoParaCorregir(null);
      await cargarDatos();
    } catch (errorCapturado) {
      establecerErrorCorreccionPago(obtenerMensajeError(errorCapturado, 'No se pudo corregir el cobro'));
    } finally {
      establecerCorrigiendoMedioPago(false);
    }
  };

  const abrirTurno = async (e: React.FormEvent) => {
    e.preventDefault();
    establecerMensajeError(null);
    const importeInicialNumerico = parseFloat(entradaEfectivoInicial);
    if (isNaN(importeInicialNumerico) || importeInicialNumerico < 0) {
      establecerMensajeError('El saldo inicial no puede ser negativo');
      return;
    }
    try {
      establecerAbriendoTurno(true);
      await consultarApi('/cash/open', {
        method: 'POST',
        body: JSON.stringify({
          initialCash: importeInicialNumerico,
          shiftType: tipoTurnoApertura,
          notes: notasApertura.trim() || undefined,
        }),
      });
      await cargarDatos();
    } catch (errorCapturado) {
      establecerMensajeError(obtenerMensajeError(errorCapturado, 'Error al iniciar el turno'));
    } finally {
      establecerAbriendoTurno(false);
    }
  };

  const editarEfectivoInicial = () => {
    if (!turno) return;
    establecerEntradaCorreccionEfectivo(turno.initialCash.toFixed(2));
    establecerEditandoEfectivoInicial(true);
  };

  const guardarEfectivoInicial = async () => {
    if (!turno) return;
    const efectivoInicial = Number(entradaCorreccionEfectivo);
    if (!Number.isFinite(efectivoInicial) || efectivoInicial < 0) {
      establecerMensajeError('El saldo anterior debe ser un monto válido igual o mayor a cero');
      return;
    }

    try {
      establecerGuardandoEfectivoInicial(true);
      await consultarApi(`/cash/${turno.id}/initial-cash`, {
        method: 'PATCH',
        body: JSON.stringify({ initialCash: efectivoInicial }),
      });
      establecerEditandoEfectivoInicial(false);
      await cargarDatos();
    } catch (errorCapturado) {
      establecerMensajeError(obtenerMensajeError(errorCapturado, 'No se pudo modificar el saldo anterior'));
    } finally {
      establecerGuardandoEfectivoInicial(false);
    }
  };

  // Mostrar el estado de carga antes de calcular saldos.
  if (cargando) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <div className="text-center space-y-3">
          <span className="mx-auto block h-8 w-8 animate-spin rounded-full border-2 border-[#7c5cff] border-t-transparent" />
          <p className="text-xs font-bold text-slate-400">Cargando estado de caja...</p>
        </div>
      </div>
    );
  }

  // Calcular los saldos que presentan las tarjetas del turno.
  const ingresosEnEfectivo = turno ? turno.totalCashSales + turno.totalCashIn : 0;
  const ingresosEnQr = turno ? turno.totalQrSales + turno.totalQrIn : 0;
  const saldoTotalEfectivo = turno?.expectedCash ?? 0;
  const saldoTotalQr = turno
    ? (turno.qrBalance ?? ingresosEnQr - turno.totalQrOut)
    : 0;

  // Mostrar las pestañas y los diálogos del turno.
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

        {turno && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => {
                establecerFormularioRegistro(crearFormularioRegistroGrupo());
                establecerRegistroGrupoAbierto(true);
              }}
              className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#0387C0] to-[#7c5cff] px-3.5 py-2 text-xs font-black text-white shadow-md transition hover:brightness-110 active:scale-95"
            >
              <Plus className="h-4 w-4" /> Registrar Grupo
            </button>
            <button
              type="button"
              onClick={() => {
                establecerFormularioVentaExterna({ nombreCliente: '', notas: '' });
                establecerRegistroVentaExternaAbierto(true);
              }}
              className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-500 px-3.5 py-2 text-xs font-black text-white shadow-md transition hover:brightness-110 active:scale-95"
            >
              <ShoppingBag className="h-4 w-4" /> Venta Externa
            </button>
            {tieneRol('ADMINISTRADOR') && (
              <button
                type="button"
                onClick={abrirHistorial}
                className="flex items-center gap-1.5 rounded-xl border border-[#fbbf24]/25 bg-[#fbbf24]/10 px-3.5 py-2 text-xs font-bold text-[#fcd34d] transition hover:bg-[#fbbf24]/20"
              >
                <History className="h-4 w-4" /> Historial de cierres
              </button>
            )}
            <button
              onClick={() => {
                establecerMovimientoParaEditar(null);
                establecerModalMovimientoAbierto(true);
              }}
              className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#111a2e]/80 px-3.5 py-2 text-xs font-bold text-slate-300 transition hover:bg-white/5"
            >
              <ArrowDownRight className="h-4 w-4" /> Ingresos y Egresos
            </button>
            <button
              onClick={() => establecerArqueoAbierto(true)}
              className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#C659A2] via-[#7c5cff] to-[#0387C0] px-4 py-2 text-xs font-black text-white shadow-md transition hover:opacity-90"
            >
              <ClipboardList className="h-4 w-4" /> Arqueo y Cierre
            </button>
          </div>
        )}
        {!turno && tieneRol('ADMINISTRADOR') && (
          <button
            type="button"
            onClick={abrirHistorial}
            className="flex items-center gap-1.5 self-start rounded-xl border border-[#fbbf24]/25 bg-[#fbbf24]/10 px-3.5 py-2 text-xs font-bold text-[#fcd34d] transition hover:bg-[#fbbf24]/20 sm:self-auto"
          >
            <History className="h-4 w-4" /> Historial de cierres
          </button>
        )}
      </div>

      {/* ── Error banner ── */}
      {mensajeError && (
        <div className="rounded-2xl border border-[#fb7185]/25 bg-[#fb7185]/10 p-4 text-xs font-bold text-[#fda4af]">
          {mensajeError}
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════
          CASO 1 – SIN TURNO ABIERTO
      ═══════════════════════════════════════════════════════════ */}
      {!turno ? (
        <FormularioAperturaTurno
          tipoTurnoApertura={tipoTurnoApertura}
          establecerAbiertoTurnoTipo={establecerAbiertoTurnoTipo}
          entradaEfectivoInicial={entradaEfectivoInicial}
          establecerEntradaEfectivoInicial={establecerEntradaEfectivoInicial}
          notasApertura={notasApertura}
          establecerAbiertoNotas={establecerAbiertoNotas}
          abriendoTurno={abriendoTurno}
          sugerenciaApertura={sugerenciaApertura}
          solicitarAperturaTurno={abrirTurno}
        />
      ) : (
        /* ══════════════════════════════════════════════════════════
            CASO 2 – TURNO ABIERTO
        ═══════════════════════════════════════════════════════════ */
        <div className="space-y-6">

          {/* ── Turno header card ── */}
          <ResumenTurno
            turno={turno}
            nombreUsuario={usuario?.username}
            cantidadEstadiasActivas={cantidadEstadiasActivas}
            editandoEfectivoInicial={editandoEfectivoInicial}
            entradaCorreccionEfectivo={entradaCorreccionEfectivo}
            establecerEntradaCorreccionEfectivo={establecerEntradaCorreccionEfectivo}
            alCancelarEdicion={() => establecerEditandoEfectivoInicial(false)}
            guardandoEfectivoInicial={guardandoEfectivoInicial}
            iniciarEdicionEfectivo={editarEfectivoInicial}
            confirmarEfectivoInicial={guardarEfectivoInicial}
            saldoTotalEfectivo={saldoTotalEfectivo}
            saldoTotalQr={saldoTotalQr}
            ingresosEnEfectivo={ingresosEnEfectivo}
            ingresosEnQr={ingresosEnQr}
          />

          {/* ── Tabs ── */}
          <div className="flex gap-1.5 overflow-x-auto rounded-2xl border border-white/8 bg-[#111a2e]/90 p-1.5">
            {(
              [
                { id: 'pending', icon: Clock3, label: 'Estadías en Curso y Cobros', count: estadiasPendientes.length },
                { id: 'movements', icon: ArrowDownRight, label: 'Ingresos y Egresos', count: turno.movements.length },
                { id: 'payments', icon: Receipt, label: 'Cobros Realizados', count: turno.payments.length },
              ] as const
            ).map(({ id, icon: IconoComponente, label: etiqueta, count: cantidad }) => (
              <button
                key={id}
                type="button"
                onClick={() => establecerPestanaActiva(id)}
                className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-black transition ${pestanaActiva === id
                  ? 'bg-gradient-to-r from-[#7c5cff] to-[#C659A2] text-white shadow-md'
                  : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'
                  }`}
              >
                <IconoComponente className="h-3.5 w-3.5" />
                {etiqueta}
                {cantidad > 0 && (
                  <span
                    className={`ml-0.5 rounded-full px-1.5 py-px text-[10px] font-black ${pestanaActiva === id
                      ? 'bg-white/25 text-white'
                      : 'bg-[#C659A2]/20 text-[#e879c7]'
                      }`}
                  >
                    {cantidad}
                  </span>
                )}
              </button>
            ))}
          </div>

          {/* ══════════════════════════════════
              TAB: CUENTAS POR COBRAR
          ══════════════════════════════════ */}
          {pestanaActiva === 'pending' && (
            <div className="space-y-4">
              {estadiasPendientes.length === 0 ? (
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
                        value={busquedaGrupos}
                        onChange={(e) => establecerBusquedaGrupos(e.target.value)}
                        placeholder="Buscar grupo por hora (ej. 14:30), cliente o integrante..."
                        className="w-full rounded-xl border border-white/10 bg-[#09101c] py-2.5 pl-10 pr-9 text-xs sm:text-sm text-white placeholder-slate-500 font-medium focus:border-[#7c5cff] focus:outline-none focus:ring-1 focus:ring-[#7c5cff] transition"
                      />
                      {busquedaGrupos && (
                        <button
                          type="button"
                          onClick={() => establecerBusquedaGrupos('')}
                          aria-label="Limpiar búsqueda"
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white transition p-1"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      )}
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-2 text-xs text-slate-400 shrink-0">
                      <span className="font-mono font-bold text-slate-200">
                        {estadiasPendientesFiltradas.length} de {estadiasPendientes.length}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        {estadiasPendientes.length === 1 ? 'grupo activo' : 'grupos activos'}
                      </span>
                    </div>
                  </div>

                  {/* Estado si la búsqueda no arroja resultados */}
                  {estadiasPendientesFiltradas.length === 0 ? (
                    <div className="flex flex-col items-center justify-center gap-3 rounded-[1.6rem] border border-white/8 bg-[#111a2e]/90 py-12 px-4 text-center">
                      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#7c5cff]/10 text-[#a78bfa]">
                        <Clock3 className="h-6 w-6" />
                      </div>
                      <div>
                        <h3 className="text-sm font-black text-white">
                          No se encontró ningún grupo para &ldquo;{busquedaGrupos}&rdquo;
                        </h3>
                        <p className="mt-1 text-xs text-slate-400 max-w-sm">
                          Verifica la hora ingresada (ej. 14:30) o busca por el nombre de un integrante.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => establecerBusquedaGrupos('')}
                        className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-xs font-bold text-slate-300 hover:bg-white/10 hover:text-white transition"
                      >
                        Ver todos los grupos ({estadiasPendientes.length})
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
                      {estadiasPendientesFiltradas.map((estadia) => {
                        const esExterna = esVentaExterna(estadia);

                        if (esExterna) {
                          return (
                            <TarjetaVentaExterna
                              key={estadia.id}
                              estadia={estadia}
                              alCobrar={cobrarVentaExterna}
                              esAdministrador={esAdministrador}
                              alEliminarEstadia={establecerEstadiaParaEliminar}
                            />
                          );
                        }

                        return (
                          <TarjetaEstadiaPendiente
                            key={estadia.id}
                            estadia={estadia}
                            horaActual={horaActual}
                            tarifarioActivo={tarifarioActivo}
                            seleccionParaEstadia={integrantesSeleccionadosPorEstadia[estadia.id] || []}
                            alternarIntegrante={alternarSeleccionIntegrante}
                            seleccionarIntegrantesImpagos={seleccionarIntegrantesPendientes}
                            cobrarSeleccion={cobrarIntegrantesSeleccionados}
                            esAdministrador={esAdministrador}
                            alEliminarEstadia={establecerEstadiaParaEliminar}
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
          {pestanaActiva === 'movements' && (
            <PestanaMovimientos
              movimientos={listaMovimientos.length > 0 || (fechaFiltroMovimientos || turnoFiltroMovimientos !== 'TODOS') ? listaMovimientos : (turno.movements || [])}
              alCrearNuevo={() => {
                establecerMovimientoParaEditar(null);
                establecerModalMovimientoAbierto(true);
              }}
              alEditar={(movimiento) => {
                if (turno.movements.some(({ id }) => id === movimiento.id)) {
                  establecerMovimientoParaEditar(movimiento);
                } else {
                  establecerMensajeError('Solo se pueden corregir movimientos del turno abierto.');
                }
              }}
              esAdministrador={esAdministrador}
              fechaMovimiento={fechaFiltroMovimientos}
              establecerFechaMovimiento={establecerFechaFiltroMovimientos}
              turnoMovimiento={turnoFiltroMovimientos}
              establecerTurnoMovimiento={establecerTurnoFiltroMovimientos}
              cargandoMovimientos={cargandoMovimientos}
            />
          )}

          {/* ══════════════════════════════════
              TAB: COBROS REALIZADOS
          ══════════════════════════════════ */}
          {pestanaActiva === 'payments' && (
            <PestanaCobros
              esAdministrador={esAdministrador}
              busquedaDePagos={busquedaPagos}
              establecerBusquedaDePagos={establecerBusquedaPagos}
              fechaConsultaPagos={fechaFiltroPagos}
              establecerFechaConsultaPagos={establecerFechaFiltroPagos}
              turnoConsultaPagos={turnoFiltroPagos}
              establecerTurnoConsultaPagos={establecerTurnoFiltroPagos}
              cargandoHistorialPagos={cargandoHistorialPagos}
              cobrosFiltrados={pagosFiltrados}
              cobrosVisibles={pagosMostrados}
              correccionMedioPermitida={puedeCorregirMedioPago}
              alVerComprobante={establecerPagoDelComprobante}
              alCorregir={(pago) => { establecerErrorCorreccionPago(null); establecerPagoParaCorregir(pago); }}
            />
          )}
        </div>
      )}

      {/* ── Modals ── */}
      {turno && (modalMovimientoAbierto || movimientoParaEditar) && (
        <ModalMovimiento
          idTurno={turno.id}
          efectivoDisponible={saldoTotalEfectivo}
          qrDisponible={saldoTotalQr}
          movimientoParaEditar={movimientoParaEditar}
          alCerrar={() => {
            establecerModalMovimientoAbierto(false);
            establecerMovimientoParaEditar(null);
          }}
          alCompletar={cargarDatos}
          consultarApi={consultarApi}
        />
      )}

      {turno && (
        <ModalArqueo
          turno={turno}
          abierto={arqueoAbierto}
          alCerrar={() => establecerArqueoAbierto(false)}
          alCompletar={cargarDatos}
          consultarApi={consultarApi}
        />
      )}

      {historialAbierto && (
        <ModalHistorialCierres
          historialTurnos={historialTurnos}
          cargandoHistorial={cargandoHistorial}
          alCerrar={() => establecerHistorialAbierto(false)}
        />
      )}

      {estadiaParaCobrar && (
        <ModalCobro
          estadia={estadiaParaCobrar}
          abierto={!!estadiaParaCobrar}
          tarifarioActivo={tarifarioActivo}
          alCerrar={() => establecerEstadiaParaCobrar(null)}
          alCompletar={() => {
            const idEstadiaActual = estadiaParaCobrar.stayId || estadiaParaCobrar.id;
            establecerIntegrantesSeleccionadosPorEstadia((anterior) => ({
              ...anterior,
              [idEstadiaActual]: [],
            }));
            establecerEstadiaParaCobrar(null);
            cargarDatos();
          }}
          consultarApi={consultarApi}
        />
      )}

      {/* Modal para registrar nuevo grupo directamente desde Caja */}
      {registroGrupoAbierto && (
        <ModalRegistrarGrupo
          abierto={registroGrupoAbierto}
          formulario={formularioRegistro}
          nombreUsuario={usuario?.username}
          enviando={registrandoGrupo}
          alCambiar={establecerFormularioRegistro}
          alCerrar={() => establecerRegistroGrupoAbierto(false)}
          alConfirmar={registrarGrupoDesdeCaja}
        />
      )}

      {/* Modal para registrar venta externa directamente desde Caja */}
      {registroVentaExternaAbierto && (
        <ModalRegistrarVentaExterna
          abierto={registroVentaExternaAbierto}
          formulario={formularioVentaExterna}
          nombreUsuario={usuario?.username}
          enviando={registrandoVentaExterna}
          alCambiar={establecerFormularioVentaExterna}
          alCerrar={() => establecerRegistroVentaExternaAbierto(false)}
          alConfirmar={registrarVentaExterna}
        />
      )}

      {pagoParaCorregir && (
        <ModalCorregirMedioPago
          pago={pagoParaCorregir}
          efectivoDisponible={saldoTotalEfectivo}
          qrDisponible={saldoTotalQr}
          error={errorCorreccionPago}
          corrigiendoMedioPago={corrigiendoMedioPago}
          alCerrar={() => establecerPagoParaCorregir(null)}
          alConfirmar={corregirMedioPago}
        />
      )}

      {/* ── Modal de Comprobante / Ticket de Cobro ── */}
      {pagoDelComprobante && (
        <ModalComprobantePago pago={pagoDelComprobante} alCerrar={() => establecerPagoDelComprobante(null)} />
      )}

      {/* ── Modal de confirmación: Eliminar estadía (solo admin) ── */}
      {estadiaParaEliminar && (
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
                {obtenerEtiquetaGrupo(estadiaParaEliminar)}
              </span>
              ? Se eliminarán también sus integrantes y pedidos asociados (si no tienen cobros registrados).
            </p>

            {errorEliminacionEstadia && (
              <div className="rounded-xl border border-red-500/25 bg-red-500/10 px-3 py-2 text-xs font-bold text-red-400">
                {errorEliminacionEstadia}
              </div>
            )}

            <div className="flex gap-2 justify-end pt-1">
              <button
                type="button"
                onClick={() => { establecerEstadiaParaEliminar(null); establecerErrorEliminacionEstadia(null); }}
                disabled={eliminandoEstadia}
                className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-xs font-bold text-slate-300 hover:bg-white/10 transition disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={eliminarRegistro}
                disabled={eliminandoEstadia}
                className="flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-xs font-black text-white hover:bg-red-500 transition disabled:opacity-50"
              >
                {eliminandoEstadia ? (
                  <span className="h-3.5 w-3.5 animate-spin rounded-full border border-white border-t-transparent" />
                ) : (
                  <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                  </svg>
                )}
                {eliminandoEstadia ? 'Eliminando...' : 'Sí, eliminar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
