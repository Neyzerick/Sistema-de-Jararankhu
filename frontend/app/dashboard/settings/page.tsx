'use client';

import { useState } from 'react';
import { Clock, Settings, ShieldCheck, ShoppingBag } from 'lucide-react';
import { useAuth } from '@/components/auth-provider';
import { PanelCatalogoAdmin } from '@/components/configuracion/panel-catalogo-admin';
import { PanelTarifarios } from '@/components/configuracion/panel-tarifarios';

const tabs = [
  { id: 'catalogo', label: 'Catálogo', Icon: ShoppingBag },
  { id: 'tarifarios', label: 'Tarifarios y cortesías', Icon: Clock },
] as const;

export default function SettingsPage() {
  const { hasRole } = useAuth();
  const [tab, setTab] = useState<(typeof tabs)[number]['id']>('catalogo');

  if (!hasRole('ADMINISTRADOR')) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center p-6 text-center">
        <ShieldCheck className="mb-4 h-16 w-16 text-rose-400" />
        <h1 className="text-xl font-bold text-white">Acceso restringido</h1>
        <p className="mt-2 text-sm text-slate-400">Configuración está reservada para administradores.</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 pb-16">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
        <h1 className="flex items-center gap-3 text-xl font-black text-white sm:text-2xl">
          <Settings className="h-9 w-9 rounded-xl bg-violet-500/20 p-2 text-violet-200" />
          Configuración del sistema
        </h1>
        <nav aria-label="Configuración" className="flex flex-wrap gap-1 rounded-2xl border border-white/10 bg-white/5 p-1">
          {tabs.map(({ id, label, Icon }) => (
            <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)}
              className={`flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold ${tab === id ? 'bg-violet-600 text-white' : 'text-slate-300 hover:bg-white/10'}`}>
              <Icon className="h-4 w-4" /> {label}
            </button>
          ))}
        </nav>
      </header>
      {tab === 'catalogo' ? <PanelCatalogoAdmin /> : <PanelTarifarios />}
    </div>
  );
}
