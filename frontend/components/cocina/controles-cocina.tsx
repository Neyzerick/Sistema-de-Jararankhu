import { CheckCircle2, ChefHat, ChevronDown, ChevronUp, RefreshCw, Volume2, VolumeX, Utensils } from 'lucide-react';
import type { EstadoCocina } from './use-cocina';

export function ControlesCocina({ cocina }: { cocina: EstadoCocina }) {
  const { stats, soundEnabled, setSoundEnabled, loadOrders, isRefreshing, filterTab,
    setFilterTab, groupedByStay, expandAllGroups, collapseAllGroups } = cocina;
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-[#C659A2] to-[#7c5cff]">
            <ChefHat className="h-5 w-5 text-white" />
          </div>
          <div>
            <h1 className="text-lg font-black text-white">Cocina</h1>
            <p className="text-xs text-slate-400">
              {stats.total === 0
                ? 'Sin pedidos pendientes'
                : `${stats.total} pedido(s) activo(s)`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Toggle sonido */}
          <button
            type="button"
            onClick={() => setSoundEnabled((v) => !v)}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-slate-400 transition hover:bg-white/10 hover:text-white"
            title={soundEnabled ? 'Silenciar notificaciones' : 'Activar notificaciones'}
          >
            {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>

          {/* Refrescar */}
          <button
            type="button"
            onClick={() => loadOrders(false)}
            disabled={isRefreshing}
            className="flex h-9 items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 text-xs font-semibold text-slate-300 transition hover:bg-white/10 hover:text-white disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            Actualizar
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/8 pb-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setFilterTab('ALL')}
            className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${filterTab === 'ALL'
              ? 'bg-gradient-to-r from-[#C659A2] to-[#7c5cff] text-white shadow'
              : 'bg-white/5 text-slate-400 hover:bg-white/10 hover:text-slate-200'
              }`}
          >
            <span>Todos en Cocina</span>
            <span className="rounded-full bg-black/25 px-1.5 py-0.2 text-[10px] font-black">
              {stats.total}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setFilterTab('EN_PREPARACION')}
            className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${filterTab === 'EN_PREPARACION'
              ? 'bg-sky-600 text-white shadow'
              : 'bg-white/5 text-slate-400 hover:bg-white/10 hover:text-slate-200'
              }`}
          >
            <Utensils className="h-3 w-3" />
            <span>Por Preparar</span>
            <span className="rounded-full bg-black/25 px-1.5 py-0.2 text-[10px] font-black">
              {stats.inPrep}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setFilterTab('LISTO')}
            className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${filterTab === 'LISTO'
              ? 'bg-emerald-600 text-white shadow'
              : 'bg-white/5 text-slate-400 hover:bg-white/10 hover:text-slate-200'
              }`}
          >
            <CheckCircle2 className="h-3 w-3" />
            <span>Listos / Por Recoger</span>
            <span className="rounded-full bg-black/25 px-1.5 py-0.2 text-[10px] font-black">
              {stats.ready}
            </span>
          </button>
        </div>

        {/* Controles de expansión de grupos */}
        {Object.keys(groupedByStay).length > 0 && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={expandAllGroups}
              className="flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold text-slate-400 hover:bg-white/8 hover:text-white transition"
            >
              <ChevronDown className="h-3.5 w-3.5" />
              <span>Desplegar todos</span>
            </button>
            <span className="text-slate-700">|</span>
            <button
              type="button"
              onClick={collapseAllGroups}
              className="flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold text-slate-400 hover:bg-white/8 hover:text-white transition"
            >
              <ChevronUp className="h-3.5 w-3.5" />
              <span>Plegar todos</span>
            </button>
          </div>
        )}
      </div>
    </>
  );
}
