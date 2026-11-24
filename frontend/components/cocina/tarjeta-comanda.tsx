import { EstadoPedido } from '@/components/estado-pedido';
import { CheckCircle2, Clock3, CheckSquare, Package, Square } from 'lucide-react';
import type { ComandaCocina } from './tipos-cocina';
import { ProductosComanda } from './productos-comanda';
import { formatearTiempoTranscurrido, obtenerColorPorEspera } from './tiempo-cocina';
import type { PreparacionCocina } from './use-preparacion';
import { seccionDelItem } from '@/components/pedidos/tipos-pedido';
import { seccionesMenu } from '@/lib/catalogo';

interface PropiedadesTarjetaComanda {
  pedido: ComandaCocina;
  horaActual: number;
  preparacion: PreparacionCocina;
}

export function TarjetaComanda({ pedido, horaActual, preparacion }: PropiedadesTarjetaComanda) {
  const { confirmando, comandaSeleccionadaCompleta, alternarSeleccionCompleta, contarUnidadesSeleccionadas, confirmarSeleccion } = preparacion;
  const confirmacionEnCurso = confirmando.has(pedido.id);
  const colorPorEspera = obtenerColorPorEspera(pedido.sentAt, horaActual);
  const cantidadUnidadesPreparadas = pedido.items.reduce(
    (suma, elemento) => suma + elemento.preparedRegularQuantity + elemento.preparedUpsizeQuantity,
    0,
  );
  const totalUnidadesComanda = pedido.items.reduce((suma, elemento) => suma + elemento.quantity, 0);
  const todosLosProductosListos =
    pedido.status === 'LISTO' ||
    pedido.items.every((elemento) =>
      elemento.preparedRegularQuantity === elemento.quantity - elemento.upsizeQuantity &&
      elemento.preparedUpsizeQuantity === elemento.upsizeQuantity,
    );
  const unidadesSeleccionadas = contarUnidadesSeleccionadas(pedido);
  const todosSeleccionados = comandaSeleccionadaCompleta(pedido);

  return (
    <div
      className={`rounded-2xl border overflow-hidden transition ${todosLosProductosListos
        ? 'border-estado-listo/40 bg-[#12222a] shadow-[0_0_20px_rgba(16,185,129,0.12)]'
        : 'border-white/8 bg-[#121a2e]'
        }`}
    >
      {/* Banner de estado completado */}
      {todosLosProductosListos ? (
        <div className="flex items-center justify-between gap-2 bg-estado-listo/15 border-b border-estado-listo/30 px-3.5 py-2 text-xs font-bold text-estado-listo">
          <div className="flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span className="text-[11px]">¡Pedido preparado!</span>
          </div>
          <EstadoPedido estado="LISTO" claseCss="rounded-full px-2 py-0.5 text-[9px] font-black uppercase tracking-wider" />
        </div>
      ) : cantidadUnidadesPreparadas > 0 ? (
        <div className="flex items-center justify-between bg-estado-preparacion/10 border-b border-estado-preparacion/20 px-3.5 py-1.5 text-[11px] font-bold text-estado-preparacion">
          <span>{cantidadUnidadesPreparadas}/{totalUnidadesComanda} unidades preparadas</span>
          <span className="text-[10px] text-slate-400">({totalUnidadesComanda - cantidadUnidadesPreparadas} por preparar)</span>
        </div>
      ) : null}

      {/* ─ Cabecera del pedido ─ */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/8 bg-white/3 px-3.5 py-2.5">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#C659A2]/20 to-[#7c5cff]/20 border border-[#C659A2]/25 px-2 py-0.5">
            <Package className="h-3 w-3 text-[#C659A2]" />
            <span className="text-xs font-black text-white">Pedido #{pedido.batchNumber}</span>
          </div>

          {/* Temporizador */}
          <div className="flex items-center gap-1">
            <Clock3 className={`h-3.5 w-3.5 ${colorPorEspera}`} />
            <span className={`font-mono text-xs font-bold ${colorPorEspera}`}>
              Desde envío · {formatearTiempoTranscurrido(pedido.sentAt, horaActual)}
            </span>
          </div>

          <span className="text-[11px] text-slate-500">
            @<span className="text-slate-300">{pedido.user.username}</span>
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <EstadoPedido estado={pedido.status} claseCss="rounded-full px-2 py-0.5 text-[9px] font-bold" />
          {!todosLosProductosListos && (
            <button
              type="button"
              onClick={() => alternarSeleccionCompleta(pedido)}
              disabled={confirmacionEnCurso}
              className="flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-300 transition hover:bg-emerald-500/20 disabled:opacity-40"
            >
              {todosSeleccionados ? <Square className="h-3 w-3" /> : <CheckSquare className="h-3 w-3" />}
              {todosSeleccionados ? 'Deseleccionar todo' : 'Seleccionar todo'}
            </button>
          )}
        </div>
      </div>

      {/* ─ Ítems ─ */}
      <div className="divide-y divide-white/5 px-3.5 py-2">
        {seccionesMenu.map((seccion) => (
          <ProductosComanda key={seccion} seccion={seccion} elementos={pedido.items.filter((elemento) => seccionDelItem(elemento) === seccion)}
            confirmacionEnCurso={confirmacionEnCurso} preparacion={preparacion} />
        ))}
      </div>

      {!todosLosProductosListos && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/8 bg-white/2 px-3.5 py-2.5">
          <span className="text-[10px] font-semibold text-slate-500">
            {unidadesSeleccionadas > 0 ? `${unidadesSeleccionadas} unidad${unidadesSeleccionadas !== 1 ? 'es' : ''} seleccionada${unidadesSeleccionadas !== 1 ? 's' : ''}` : 'Selecciona los productos preparados'}
          </span>
          <button
            type="button"
            onClick={() => confirmarSeleccion(pedido)}
            disabled={unidadesSeleccionadas === 0 || confirmacionEnCurso}
            className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#C659A2] to-[#7c5cff] px-3 py-1.5 text-xs font-black text-white shadow-md shadow-[#C659A2]/20 transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-30"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            {confirmacionEnCurso ? 'Enviando…' : `Enviar seleccionados${unidadesSeleccionadas > 0 ? ` (${unidadesSeleccionadas})` : ''}`}
          </button>
        </div>
      )}

      {/* Notas del pedido */}
      {pedido.notes && (
        <div className="border-t border-white/5 bg-yellow-500/5 px-3.5 py-1.5">
          <p className="text-[11px] text-yellow-300">
            <span className="font-bold">Nota:</span> {pedido.notes}
          </p>
        </div>
      )}
    </div>
  );
}
