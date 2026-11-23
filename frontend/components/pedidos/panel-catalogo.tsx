import { useState } from 'react';
import { CheckCircle2, ClipboardList, Search } from 'lucide-react';
import { groupMenuProducts, productsBySection, type MenuSection } from '@/lib/catalogo';
import { CuadriculaMenu, PestanasMenu } from './menu-productos';
import { getGroupLabel, isExternalSale } from '@/lib/hora-estadia';
import type { EstadoPedidos } from './use-pedidos';
import { estadoYapa } from './estado-yapa';
import { AvisosYapa } from './avisos-yapa';

export function PanelCatalogo({ pedidos }: { pedidos: EstadoPedidos }) {
  const {
    menuItems, selectedGroup, currentOrder, addingItemId, mobilePane, setMobilePane,
    handleAddItem, maxComplimentary, complimentaryLeft, yapaNow,
  } = pedidos;
  const [tab, setTab] = useState<MenuSection>('CORTESIA');
  const [searches, setSearches] = useState<Partial<Record<MenuSection, string>>>({});
  const [categories, setCategories] = useState<Partial<Record<MenuSection, string>>>({});
  const externalSale = isExternalSale(selectedGroup);
  const section = externalSale ? 'ADICIONAL' : tab;
  const yapa = estadoYapa(selectedGroup, yapaNow);
  const search = searches[section] ?? '';
  const term = search.trim().toLocaleLowerCase('es');
  const available = productsBySection(menuItems, section);
  const availableCategories = groupMenuProducts(available);
  const selectedCategory = categories[section];
  const category = availableCategories.some((group) => group.category === selectedCategory) ? selectedCategory : '';
  const displayed = available.filter((item) => (!category || item.category === category) &&
    (item.name.toLocaleLowerCase('es').includes(term) || item.description?.toLocaleLowerCase('es').includes(term)));

  const quantities = new Map<number, number>();
  for (const item of currentOrder?.items ?? []) {
    if (section === 'YAPA' ? item.yapaMemberId : !item.yapaMemberId && item.isComplimentary === (section === 'CORTESIA')) {
      quantities.set(item.menuItemId, (quantities.get(item.menuItemId) ?? 0) + item.quantity);
    }
  }

  return (
    <section aria-label="Menú de pedidos"
      className={`${mobilePane === 'menu' ? 'flex' : 'hidden'} min-h-0 w-full flex-col overflow-hidden border-r border-slate-700/40 bg-[#0f172a] lg:flex lg:w-1/2`}>
      <header className="space-y-3 border-b border-slate-700/30 px-4 pb-3 pt-2 sm:px-6">
        <h3 className="flex items-center gap-2 text-base font-black text-white">
          <ClipboardList className="h-4 w-4 text-sky-300" /> Menú
        </h3>
        <PestanasMenu section={section} onChange={setTab} externalSale={externalSale} />
        <div className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${selectedGroup ? 'border-sky-500/30 bg-sky-500/10 text-slate-200' : 'border-amber-500/25 bg-amber-500/10 text-amber-300'}`}>
          {selectedGroup ? (
            <div>
              <p className="font-bold text-white">
                {externalSale ? 'Venta Externa' : 'Grupo'} · {getGroupLabel(selectedGroup)}
                {!externalSale && ` (${selectedGroup.peopleCount} pers.)`}
              </p>
              {section === 'CORTESIA' && (complimentaryLeft > 0 ? (
                <p className="mt-0.5 text-amber-300">Tienes {complimentaryLeft} de {maxComplimentary} cortesía(s) por pedir</p>
              ) : (
                <p className="mt-0.5 flex items-center gap-1 text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Todas las cortesías pedidas ({maxComplimentary}/{maxComplimentary})
                </p>
              ))}
              {section === 'YAPA' && <div className="mt-1"><AvisosYapa {...yapa} /></div>}
            </div>
          ) : <span>Selecciona un grupo para agregar productos al pedido.</span>}
          <button type="button" onClick={() => setMobilePane('groups')}
            className="shrink-0 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-bold text-white lg:hidden">
            {selectedGroup ? 'Ver Pedido →' : 'Ver Grupos →'}
          </button>
        </div>
        {section === 'YAPA' && selectedGroup && !yapa.toOrder && (
          <p role="status" className="text-xs text-slate-400">
            {Number.isFinite(yapa.nextAt)
              ? `Próxima Yapita en ${Math.ceil((yapa.nextAt - yapaNow) / 60000)} min.`
              : 'Por ahora no hay Yapitas por pedir.'}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <label className="flex min-w-32 flex-1 items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2">
            <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <input type="search" aria-label="Buscar en el menú" placeholder="Buscar producto…"
              value={search} onChange={(event) => setSearches({ ...searches, [section]: event.target.value })}
              className="w-full min-w-0 bg-transparent! shadow-none! focus:outline-hidden text-xs text-slate-200" />
          </label>
          <select aria-label="Categoría del menú" value={category}
            onChange={(event) => setCategories({ ...categories, [section]: event.target.value })}
            className="max-w-full rounded-xl border border-white/10 bg-slate-900 px-2 py-2 text-xs text-slate-200">
            <option value="">Todas las categorías</option>
            {availableCategories.map(({ category: id, label }) => <option key={id} value={id}>{label}</option>)}
          </select>
        </div>
      </header>
      <div className="flex-1 overflow-y-auto">
        {(section !== 'YAPA' || yapa.toOrder > 0) && <CuadriculaMenu section={section} items={displayed} order={{
          quantities, addingItemId, groupSelected: Boolean(selectedGroup), complimentaryLeft, addItem: handleAddItem,
          addYapa: yapa.toOrder > 0 ? (item) => void handleAddItem(item, false, true) : undefined,
        }} />}
      </div>
    </section>
  );
}
