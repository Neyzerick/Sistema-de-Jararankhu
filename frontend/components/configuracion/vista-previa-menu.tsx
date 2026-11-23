import { Monitor, Smartphone } from 'lucide-react';
import { CuadriculaMenu, type PantallaMenu } from '@/components/pedidos/menu-productos';
import type { MenuProduct, MenuSection } from '@/lib/catalogo';

const screens = [
  { id: 'movil', label: 'Celular', Icon: Smartphone },
  { id: 'escritorio', label: 'Computadora', Icon: Monitor },
] as const;

export function VistaPreviaMenu({ section, items, screen, onScreenChange }: {
  section: MenuSection;
  items: MenuProduct[];
  screen: PantallaMenu;
  onScreenChange: (screen: PantallaMenu) => void;
}) {
  return (
    <section aria-label="Vista previa del mesero" className="min-w-0 rounded-2xl border border-white/10 bg-[#111a2e]">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-3 py-2.5">
        <h3 className="text-sm font-bold text-white">Vista previa del mesero</h3>
        <div role="group" aria-label="Pantalla de la vista previa" className="flex flex-wrap gap-1">
          {screens.map(({ id, label, Icon }) => (
            <button key={id} type="button" aria-pressed={screen === id} onClick={() => onScreenChange(id)}
              className={`flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-bold ${screen === id
                ? 'bg-sky-500/20 text-sky-200' : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'}`}>
              <Icon aria-hidden="true" className="h-4 w-4" /> {label}
            </button>
          ))}
        </div>
      </header>
      <div className="max-h-[65vh] overflow-auto">
        <div className={`mx-auto bg-[#0f172a] ${screen === 'movil' ? 'w-full max-w-[374px]' : 'w-[539px]'}`}>
          <CuadriculaMenu section={section} items={items} preview={screen} />
        </div>
      </div>
    </section>
  );
}
