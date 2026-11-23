'use client';

import { ChefHat, Sparkles } from 'lucide-react';
import { ControlesCocina } from '@/components/cocina/controles-cocina';
import { GrupoComandas } from '@/components/cocina/grupo-comandas';
import { useCocina } from '@/components/cocina/use-cocina';

export default function KitchenDashboardPage() {
  const cocina = useCocina();
  const { isLoading, feedback, stats } = cocina;

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <ChefHat className="h-10 w-10 animate-pulse text-[#C659A2]" />
          <p className="text-sm text-slate-400">Cargando cocina…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto p-4 sm:p-6">
      <ControlesCocina cocina={cocina} />
      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`rounded-xl border px-4 py-3 text-sm font-medium ${feedback.type === 'success'
            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
            : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
            }`}
        >
          {feedback.message}
        </div>
      )}
      {stats.total === 0 && (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 py-20">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white/5 border border-white/8">
            <Sparkles className="h-8 w-8 text-slate-500" />
          </div>
          <div className="text-center">
            <p className="font-bold text-white">¡Todo al día!</p>
            <p className="mt-1 text-sm text-slate-500">No hay pedidos pendientes en cocina.</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-start">
        {Object.entries(cocina.groupedByStay).map(([id, comandas]) => (
          <GrupoComandas
            key={id}
            stayOrders={comandas}
            isCollapsed={cocina.collapsedGroupIds.has(id)}
            onToggle={() => cocina.toggleGroupCollapse(id)}
            currentTime={cocina.currentTime}
            preparacion={cocina.preparacion}
          />
        ))}
      </div>
    </div>
  );
}
