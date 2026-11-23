import { useState } from 'react';
import { apiFetch } from '@/lib/api';
import { agruparPorOrdenDelMenu, MENU_SECTIONS, productsBySection, type MenuSection } from '@/lib/catalogo';
import { getErrorMessage } from '@/lib/errors';
import type { CatalogProduct } from './editor-producto';
import { ListaOrdenMenu, type GrupoOrdenMenu } from './lista-orden-menu';
import { VistaPreviaMenu } from './vista-previa-menu';
import type { PantallaMenu } from '@/components/pedidos/menu-productos';

const panels = [
  { id: 'orden', label: 'Ordenar' },
  { id: 'vista-previa', label: 'Vista previa' },
] as const;

export type PanelOrdenMenu = 'orden' | 'vista-previa';

export function OrdenMenu({ section, products, panel, onPanelChange, screen, onScreenChange, onSave, onReload }: {
  section: MenuSection;
  products: CatalogProduct[];
  panel: PanelOrdenMenu;
  onPanelChange: (panel: PanelOrdenMenu) => void;
  screen: PantallaMenu;
  onScreenChange: (screen: PantallaMenu) => void;
  onSave: (section: MenuSection, ids: number[]) => void;
  onReload: () => Promise<void>;
}) {
  const saved = productsBySection(products.filter((product) => !product.isArchived), section);
  const ids = saved.map((item) => item.id);
  const savedGroups = agruparPorOrdenDelMenu(saved);
  const [draft, setDraft] = useState<GrupoOrdenMenu[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const groups = draft ?? savedGroups;
  const displayed = groups.flatMap(({ items }) => items);
  const previewItems = displayed.filter((item) => item.isAvailable);
  const savedGrouping = savedGroups.flatMap(({ items }) => items);
  const changed = displayed.some((item, index) => item.id !== savedGrouping[index].id);

  async function save() {
    setBusy(true);
    setMessage(null);
    try {
      const result = await apiFetch<{ ids: number[] }>('/settings/catalog/order', {
        method: 'PATCH', body: JSON.stringify({ section, previousIds: ids, ids: displayed.map((item) => item.id) }),
      });
      onSave(section, result.ids);
      setDraft(null);
      setMessage({ text: 'Orden guardado' });
    } catch (error) {
      setMessage({ text: getErrorMessage(error, 'No se pudo guardar el orden'), error: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label={`Orden de ${MENU_SECTIONS[section].label}`}>
      <div className="sticky top-0 z-10 mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#111a2e] p-3">
        <nav aria-label="Paneles de orden del menú" className="flex w-full gap-1 rounded-xl border border-white/10 bg-white/5 p-1 lg:hidden">
          {panels.map(({ id, label }) => (
            <button key={id} type="button" aria-pressed={panel === id} onClick={() => onPanelChange(id)}
              className={`flex-1 rounded-lg px-3 py-2 text-xs font-bold ${panel === id ? 'bg-violet-600 text-white' : 'text-slate-300'}`}>
              {label}
            </button>
          ))}
        </nav>
        <p className={`text-xs text-slate-300 ${panel === 'orden' ? '' : 'hidden lg:block'}`}>
          Arrastra los productos dentro de su categoría o mueve la categoría completa. También puedes usar las flechas.
        </p>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy || !changed} onClick={() => { setDraft(null); setMessage(null); }}
            className="rounded-lg px-3 py-2 text-xs text-slate-300 hover:bg-white/10 disabled:opacity-40">Cancelar</button>
          <button type="button" disabled={busy || !changed} onClick={() => void save()}
            className="rounded-lg bg-violet-600 px-3 py-2 text-xs font-bold text-white hover:bg-violet-500 disabled:opacity-40">
            {busy ? 'Guardando…' : 'Guardar orden'}
          </button>
        </div>
        {message && (
          <div className="flex w-full items-center justify-between gap-2">
            <p role="status" className={`text-xs ${message.error ? 'text-rose-300' : 'text-emerald-300'}`}>{message.text}</p>
            {message.error && (
              <button type="button" disabled={busy} className="text-xs text-violet-200 underline" onClick={async () => {
                setBusy(true);
                try {
                  await onReload();
                  setDraft(null);
                  setMessage(null);
                } catch (error) {
                  setMessage({ text: getErrorMessage(error, 'No se pudo recargar el menú'), error: true });
                } finally {
                  setBusy(false);
                }
              }}>Recargar orden</button>
            )}
          </div>
        )}
      </div>
      <div className="items-start gap-4 lg:grid lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className={panel === 'orden' ? '' : 'hidden lg:block'}>
          <ListaOrdenMenu groups={groups} disabled={busy} onChange={(next) => {
            setDraft(next);
            setMessage(null);
          }} />
        </div>
        <div className={`min-w-0 lg:sticky lg:top-24 ${panel === 'vista-previa' ? '' : 'hidden lg:block'}`}>
          <VistaPreviaMenu section={section} items={previewItems} screen={screen} onScreenChange={onScreenChange} />
        </div>
      </div>
    </section>
  );
}
