'use client';

import { useState } from 'react';
import { Clock, DatabaseBackup, Settings, ShieldCheck, ShoppingBag } from 'lucide-react';
import { useSesion } from '@/components/proveedor-sesion';
import { PanelCatalogoAdmin } from '@/components/configuracion/panel-catalogo-admin';
import { PanelTarifarios } from '@/components/configuracion/panel-tarifarios';
import { PanelRespaldos } from '@/components/configuracion/panel-respaldos';

const pestanas = [
  { id: 'catalogo', label: 'Catálogo', Icon: ShoppingBag, Panel: PanelCatalogoAdmin },
  { id: 'tarifarios', label: 'Tarifarios y cortesías', Icon: Clock, Panel: PanelTarifarios },
  { id: 'respaldos', label: 'Respaldos', Icon: DatabaseBackup, Panel: PanelRespaldos },
] as const;

export default function PaginaConfiguracion() {
  const { tieneRol } = useSesion();
  const [pestana, establecerPestana] = useState<(typeof pestanas)[number]['id']>('catalogo');

  if (!tieneRol('ADMINISTRADOR')) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center p-6 text-center">
        <ShieldCheck className="mb-4 h-16 w-16 text-rose-400" />
        <h1 className="text-xl font-bold text-white">Acceso restringido</h1>
        <p className="mt-2 text-sm text-slate-400">Configuración está reservada para administradores.</p>
      </div>
    );
  }

  const Panel = pestanas.find(({ id }) => id === pestana)!.Panel;

  return (
    <div className="mx-auto max-w-7xl space-y-6 pb-16">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
        <h1 className="flex items-center gap-3 text-xl font-black text-white sm:text-2xl">
          <Settings className="h-9 w-9 rounded-xl bg-violet-500/20 p-2 text-violet-200" />
          Configuración del sistema
        </h1>
        <nav aria-label="Configuración" className="flex flex-wrap gap-1 rounded-2xl border border-white/10 bg-white/5 p-1">
          {pestanas.map(({ id, label: etiqueta, Icon: IconoComponente }) => (
            <button key={id} type="button" aria-pressed={pestana === id} onClick={() => establecerPestana(id)}
              className={`flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold ${pestana === id ? 'bg-violet-600 text-white' : 'text-slate-300 hover:bg-white/10'}`}>
              <IconoComponente className="h-4 w-4" /> {etiqueta}
            </button>
          ))}
        </nav>
      </header>
      <Panel />
    </div>
  );
}
