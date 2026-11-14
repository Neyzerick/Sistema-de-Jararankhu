'use client';

import React, { useCallback, useEffect, useState, useMemo } from 'react';
import {
  Settings,
  ShoppingBag,
  Plus,
  Search,
  CheckCircle2,
  XCircle,
  Archive,
  Trash2,
  Edit3,
  Power,
  RotateCcw,
  Clock,
  Sparkles,
  AlertCircle,
  ShieldCheck,
  Layers,
  Tag,
  Calendar,
  User as UserIcon,
} from 'lucide-react';
import { useAuth } from '@/components/auth-provider';
import { apiFetch } from '@/lib/api';
import { getErrorMessage } from '@/lib/errors';
import { validatePricingTiers } from '@/lib/stay-pricing';

// ─── TIPOS ───────────────────────────────────────────────────────────────────

interface MenuItemDto {
  id: number;
  name: string;
  description: string | null;
  category: string;
  subcategory: string | null;
  price: number;
  imageUrl: string | null;
  isComplimentary: boolean;
  isAvailable: boolean;
  isArchived: boolean;
  displayOrder: number;
  usedCount: number;
  canDelete: boolean;
  createdAt: string;
}

interface PricingTierDto {
  id?: string;
  fromMinutes: number;
  toMinutes: number;
  price: number;
  orderIndex?: number;
}

interface PricingPerkDto {
  id?: string;
  afterMinutes: number;
  description: string;
}

interface PricingSchemeDto {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
  startDate: string;
  endDate: string | null;
  allDayRate: number;
  drinksPerPerson: number;
  upsizePrice: number;
  createdById: string | null;
  createdAt: string;
  createdBy?: {
    id: string;
    username: string;
    firstName: string;
    lastName: string;
  } | null;
  tiers: PricingTierDto[];
  perks: PricingPerkDto[];
  paymentsCount: number;
}

// Mapeos amigables de categorías
const CATEGORY_NAMES: Record<string, string> = {
  BEBIDA_FRIA: 'Bebidas Frías',
  BEBIDA_CALIENTE: 'Bebidas Calientes',
  BEBIDA_CALIENTE_ADICIONAL: 'Bebidas Calientes Especiales',
  BEBIDA_EMBOTELLADA: 'Bebidas Embotelladas',
  COCTEL_SIN_ALCOHOL: 'Cócteles sin Alcohol',
  FRAPPE: 'Frappés',
  LICUADO: 'Licuados',
  SANDWICH: 'Sándwiches',
  COMIDA_RAPIDA: 'Comida Rápida',
  SNACK: 'Snacks',
  SNACK_LIQUIDO: 'Snacks Líquidos / Yogur',
  OTRO: 'Otros',
};

const SUBCATEGORY_NAMES: Record<string, string> = {
  COCTEL: 'Cocteles',
  SODA: 'Sodas Personales',
  FRAPPE: 'Frappes Clásicos',
  FRAPPE_PEQUENO: 'Frappe Pequeño',
  FRAPPE_GRANDE: 'Frappe Grande',
  LICUADO_PEQUENO: 'Licuado Pequeño',
  LICUADO_GRANDE: 'Licuado Grande',
  CAFE: 'Café',
  TE: 'Té',
  INFUSION: 'Infusiones',
  MATE: 'Mates',
  GASEOSA: 'Gaseosas',
  AGUA: 'Agua',
  CASCADA: 'Cascada',
  CASCADITA: 'Cascadita',
  ENERGIZANTE: 'Energizantes',
  SANDWICH: 'Sándwich',
  COMBO: 'Combos',
  RAMEN: 'Ramen',
  NOODLES: 'Noodles',
  SNACK_SALADO: 'Snack Salado',
  SNACK_DULCE: 'Snack Dulce',
  YELI: 'Yeli',
  YOGUR: 'Yogur',
  OTRO: 'Otros',
};

export default function SettingsPage() {
  const { hasRole } = useAuth();
  const [activeTab, setActiveTab] = useState<'catalog' | 'pricing'>('catalog');

  // ─── ESTADOS DEL CATÁLOGO ─────────────────────────────────────────────────
  const [catalogItems, setCatalogItems] = useState<MenuItemDto[]>([]);
  const [isLoadingCatalog, setIsLoadingCatalog] = useState(true);
  const [catalogSearch, setCatalogSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState<'all' | 'complimentary' | 'additional'>('all');
  const [includeArchived, setIncludeArchived] = useState(false);

  // Modal de Crear / Editar Producto
  const [modalItemOpen, setModalItemOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MenuItemDto | null>(null);
  const [itemForm, setItemForm] = useState({
    name: '',
    description: '',
    category: 'BEBIDA_FRIA',
    subcategory: 'COCTEL',
    price: 0,
    imageUrl: '',
    isComplimentary: true,
    isAvailable: true,
    displayOrder: 0,
  });
  const [isSavingItem, setIsSavingItem] = useState(false);

  // Modal Confirmar Eliminar / Archivar
  const [confirmActionItem, setConfirmActionItem] = useState<{
    item: MenuItemDto;
    type: 'delete' | 'archive' | 'unarchive';
  } | null>(null);

  // ─── ESTADOS DE TARIFARIOS ────────────────────────────────────────────────
  const [pricingSchemes, setPricingSchemes] = useState<PricingSchemeDto[]>([]);
  const [modalSchemeOpen, setModalSchemeOpen] = useState(false);
  const [schemeForm, setSchemeForm] = useState({
    name: '',
    description: '',
    allDayRate: 30,
    drinksPerPerson: 1,
    upsizePrice: 4,
    isActive: true,
    tiers: [
      { fromMinutes: 0, toMinutes: 66, price: 6 },
      { fromMinutes: 66, toMinutes: 76, price: 7 },
      { fromMinutes: 76, toMinutes: 86, price: 8 },
      { fromMinutes: 86, toMinutes: 96, price: 9 },
      { fromMinutes: 96, toMinutes: 106, price: 10 },
      { fromMinutes: 106, toMinutes: 126, price: 11 },
      { fromMinutes: 126, toMinutes: 136, price: 12 },
      { fromMinutes: 136, toMinutes: 146, price: 13 },
      { fromMinutes: 146, toMinutes: 156, price: 14 },
      { fromMinutes: 156, toMinutes: 186, price: 15 },
      { fromMinutes: 186, toMinutes: 196, price: 16 },
      { fromMinutes: 196, toMinutes: 206, price: 17 },
      { fromMinutes: 206, toMinutes: 246, price: 18 },
      { fromMinutes: 246, toMinutes: 306, price: 21 },
      { fromMinutes: 306, toMinutes: 366, price: 24 },
      { fromMinutes: 366, toMinutes: 426, price: 26 },
      { fromMinutes: 426, toMinutes: 486, price: 28 },
      { fromMinutes: 486, toMinutes: 1440, price: 30 },
    ],
    perks: [
      { afterMinutes: 156, description: '🎁 Cortesía extra: 1 snack o bebida (Tarifa Bs 15)' },
      { afterMinutes: 306, description: '🎁 Cortesía extra adicional: 2do snack o bebida (Tarifa Bs 24)' },
    ],
  });
  const [isSavingScheme, setIsSavingScheme] = useState(false);

  // Notificaciones feedback
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const notify = useCallback((message: string, type: 'success' | 'error' = 'success') => {
    setFeedback({ type, message });
    setTimeout(() => setFeedback(null), 4500);
  }, []);

  // ─── CARGA DE DATOS ───────────────────────────────────────────────────────

  const loadCatalog = useCallback(async () => {
    try {
      setIsLoadingCatalog(true);
      const query = new URLSearchParams();
      if (includeArchived) query.set('includeArchived', 'true');
      const data = await apiFetch<MenuItemDto[]>(`/settings/catalog?${query.toString()}`);
      setCatalogItems(data);
    } catch (err) {
      notify(getErrorMessage(err, 'Error al cargar catálogo'), 'error');
    } finally {
      setIsLoadingCatalog(false);
    }
  }, [includeArchived, notify]);

  const loadPricing = useCallback(async () => {
    try {
      const data = await apiFetch<PricingSchemeDto[]>('/settings/pricing');
      setPricingSchemes(data);
    } catch (err) {
      notify(getErrorMessage(err, 'Error al cargar tarifarios'), 'error');
    }
  }, [notify]);

  useEffect(() => {
    if (activeTab === 'catalog') {
      loadCatalog();
    } else {
      loadPricing();
    }
  }, [activeTab, loadCatalog, loadPricing]);

  // ─── ACCIONES DEL CATÁLOGO ────────────────────────────────────────────────

  const openCreateItemModal = () => {
    setEditingItem(null);
    setItemForm({
      name: '',
      description: '',
      category: 'BEBIDA_FRIA',
      subcategory: 'COCTEL',
      price: 0,
      imageUrl: '',
      isComplimentary: true,
      isAvailable: true,
      displayOrder: catalogItems.length + 1,
    });
    setModalItemOpen(true);
  };

  const openEditItemModal = (item: MenuItemDto) => {
    setEditingItem(item);
    setItemForm({
      name: item.name,
      description: item.description || '',
      category: item.category,
      subcategory: item.subcategory || 'OTRO',
      price: item.price,
      imageUrl: item.imageUrl || '',
      isComplimentary: item.isComplimentary,
      isAvailable: item.isAvailable,
      displayOrder: item.displayOrder,
    });
    setModalItemOpen(true);
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemForm.name.trim()) {
      notify('El nombre del producto es obligatorio', 'error');
      return;
    }

    try {
      setIsSavingItem(true);
      if (editingItem) {
        await apiFetch(`/settings/catalog/${editingItem.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            name: itemForm.name,
            description: itemForm.description || null,
            category: itemForm.category,
            subcategory: itemForm.subcategory || null,
            price: itemForm.isComplimentary ? null : Number(itemForm.price),
            imageUrl: itemForm.imageUrl || null,
            isComplimentary: itemForm.isComplimentary,
            isAvailable: itemForm.isAvailable,
            displayOrder: Number(itemForm.displayOrder),
          }),
        });
        notify(`Producto "${itemForm.name}" actualizado correctamente`);
      } else {
        await apiFetch('/settings/catalog', {
          method: 'POST',
          body: JSON.stringify({
            name: itemForm.name,
            description: itemForm.description || null,
            category: itemForm.category,
            subcategory: itemForm.subcategory || null,
            price: itemForm.isComplimentary ? null : Number(itemForm.price),
            imageUrl: itemForm.imageUrl || null,
            isComplimentary: itemForm.isComplimentary,
            isAvailable: itemForm.isAvailable,
            displayOrder: Number(itemForm.displayOrder),
          }),
        });
        notify(`Producto "${itemForm.name}" creado exitosamente`);
      }
      setModalItemOpen(false);
      await loadCatalog();
    } catch (err) {
      notify(getErrorMessage(err, 'Error al guardar producto'), 'error');
    } finally {
      setIsSavingItem(false);
    }
  };

  const handleToggleActive = async (item: MenuItemDto) => {
    try {
      await apiFetch(`/settings/catalog/${item.id}/toggle-active`, {
        method: 'PATCH',
      });
      notify(
        `Producto "${item.name}" ${item.isAvailable ? 'desactivado' : 'activado'} correctamente`,
      );
      await loadCatalog();
    } catch (err) {
      notify(getErrorMessage(err, 'Error al cambiar estado'), 'error');
    }
  };

  const handleConfirmAction = async () => {
    if (!confirmActionItem) return;
    const { item, type } = confirmActionItem;

    try {
      if (type === 'delete') {
        await apiFetch(`/settings/catalog/${item.id}`, { method: 'DELETE' });
        notify(`Producto "${item.name}" eliminado del catálogo`);
      } else if (type === 'archive') {
        await apiFetch(`/settings/catalog/${item.id}/archive`, { method: 'PATCH' });
        notify(`Producto "${item.name}" archivado correctamente (conserva su historial)`);
      } else if (type === 'unarchive') {
        await apiFetch(`/settings/catalog/${item.id}/unarchive`, { method: 'PATCH' });
        notify(`Producto "${item.name}" desarchivado y activo`);
      }
      setConfirmActionItem(null);
      await loadCatalog();
    } catch (err) {
      notify(getErrorMessage(err, 'Error al procesar acción'), 'error');
    }
  };

  // ─── ACCIONES DE TARIFARIOS ───────────────────────────────────────────────

  const handleCreateScheme = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!schemeForm.name.trim()) {
      notify('El nombre del tarifario es obligatorio', 'error');
      return;
    }

    try {
      setIsSavingScheme(true);
      await apiFetch('/settings/pricing', {
        method: 'POST',
        body: JSON.stringify({
          name: schemeForm.name.trim(),
          description: schemeForm.description.trim() || null,
          allDayRate: Number(schemeForm.allDayRate),
          drinksPerPerson: Number(schemeForm.drinksPerPerson),
          upsizePrice: Number(schemeForm.upsizePrice),
          isActive: schemeForm.isActive,
          tiers: schemeForm.tiers.map((t, idx) => ({
            fromMinutes: Number(t.fromMinutes),
            toMinutes: Number(t.toMinutes),
            price: Number(t.price),
            orderIndex: idx + 1,
          })),
          perks: schemeForm.perks.map((p) => ({
            afterMinutes: Number(p.afterMinutes),
            description: p.description.trim(),
          })),
        }),
      });
      notify(`Nueva versión "${schemeForm.name}" guardada y activada exitosamente`);
      setModalSchemeOpen(false);
      await loadPricing();
    } catch (err) {
      notify(getErrorMessage(err, 'Error al crear tarifario'), 'error');
    } finally {
      setIsSavingScheme(false);
    }
  };

  const handleActivateScheme = async (id: string, name: string) => {
    try {
      await apiFetch(`/settings/pricing/${id}/activate`, { method: 'POST' });
      notify(`Tarifario "${name}" activado como versión vigente del anticafé`);
      await loadPricing();
    } catch (err) {
      notify(getErrorMessage(err, 'Error al activar tarifario'), 'error');
    }
  };

  const handleDeleteScheme = async (id: string, name: string) => {
    if (!confirm(`¿Eliminar la versión "${name}"? Esta acción solo es posible porque nunca fue utilizada en cobros de caja.`)) {
      return;
    }
    try {
      await apiFetch(`/settings/pricing/${id}`, { method: 'DELETE' });
      notify(`Versión "${name}" eliminada exitosamente`);
      await loadPricing();
    } catch (err) {
      notify(getErrorMessage(err, 'Error al eliminar tarifario'), 'error');
    }
  };

  const tierValidation = useMemo(() => {
    return validatePricingTiers(schemeForm.tiers);
  }, [schemeForm.tiers]);

  // ─── FILTROS DEL CATÁLOGO ─────────────────────────────────────────────────

  const filteredCatalog = useMemo(() => {
    return catalogItems.filter((item) => {
      if (categoryFilter !== 'ALL' && item.category !== categoryFilter) return false;
      if (typeFilter === 'complimentary' && !item.isComplimentary) return false;
      if (typeFilter === 'additional' && item.isComplimentary) return false;
      if (catalogSearch.trim()) {
        const query = catalogSearch.toLowerCase();
        const matchesName = item.name.toLowerCase().includes(query);
        const matchesDesc = item.description?.toLowerCase().includes(query) || false;
        const matchesSubcat = item.subcategory?.toLowerCase().includes(query) || false;
        if (!matchesName && !matchesDesc && !matchesSubcat) return false;
      }
      return true;
    });
  }, [catalogItems, catalogSearch, categoryFilter, typeFilter]);

  const activePricingScheme = useMemo(() => {
    return pricingSchemes.find((s) => s.isActive) || null;
  }, [pricingSchemes]);

  if (!hasRole('ADMINISTRADOR')) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center p-6 text-center">
        <ShieldCheck className="h-16 w-16 text-[#F86A7B] mb-4" />
        <h2 className="text-xl font-bold text-white">Acceso Restringido</h2>
        <p className="mt-2 text-sm text-slate-400 max-w-md">
          El panel de Configuración está reservado exclusivamente para Administradores del anticafé.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 pb-16">
      {/* ── Header Principal ── */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-white/8 pb-5">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#7c5cff] to-[#C659A2] text-white shadow-lg shadow-[#7c5cff]/20">
              <Settings className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                Configuración del Sistema
              </h1>
              <p className="text-xs text-slate-400">
                Administración de catálogo de productos, cortesías y tarifarios de estadía
              </p>
            </div>
          </div>
        </div>

        {/* Pestañas de Navegación */}
        <div className="flex items-center gap-1 rounded-2xl bg-white/5 p-1.5 border border-white/10 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setActiveTab('catalog')}
            className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
              activeTab === 'catalog'
                ? 'bg-gradient-to-r from-[#7c5cff] to-[#C659A2] text-white shadow-md'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <ShoppingBag className="h-4 w-4" />
            Catálogo ({catalogItems.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('pricing')}
            className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
              activeTab === 'pricing'
                ? 'bg-gradient-to-r from-[#7c5cff] to-[#C659A2] text-white shadow-md'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <Clock className="h-4 w-4" />
            Tarifarios & Cortesías
          </button>
        </div>
      </div>

      {/* Banner de Feedback */}
      {feedback && (
        <div
          role="alert"
          className={`flex items-center gap-3 rounded-2xl p-4 text-sm font-semibold border transition ${
            feedback.type === 'success'
              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
              : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
          ) : (
            <AlertCircle className="h-5 w-5 shrink-0 text-rose-400" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════
          SECCIÓN 1: CATÁLOGO DE MENÚ (CORTESÍAS Y ADICIONALES)
      ═════════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'catalog' && (
        <div className="space-y-5">
          {/* Barra de Filtros y Búsqueda */}
          <div className="flex flex-col gap-3 rounded-2xl border border-white/8 bg-[#111a2e]/90 p-4 sm:flex-row sm:items-center sm:justify-between shadow-lg">
            <div className="flex flex-1 flex-wrap items-center gap-3">
              {/* Buscador */}
              <div className="relative min-w-[14rem] flex-1">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                <input
                  type="text"
                  placeholder="Buscar producto, sabor, subcategoría..."
                  value={catalogSearch}
                  onChange={(e) => setCatalogSearch(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#09101c] pl-10 pr-4 py-2 text-xs text-white placeholder-slate-500 focus:border-[#7c5cff] focus:outline-none"
                />
              </div>

              {/* Filtro Tipo: Cortesía / Adicional */}
              <div className="flex items-center rounded-xl bg-[#09101c] p-1 border border-white/10 text-xs">
                <button
                  type="button"
                  onClick={() => setTypeFilter('all')}
                  className={`px-3 py-1.5 rounded-lg font-bold transition ${
                    typeFilter === 'all' ? 'bg-[#7c5cff] text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Todos
                </button>
                <button
                  type="button"
                  onClick={() => setTypeFilter('complimentary')}
                  className={`px-3 py-1.5 rounded-lg font-bold transition ${
                    typeFilter === 'complimentary'
                      ? 'bg-[#C659A2] text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Cortesías
                </button>
                <button
                  type="button"
                  onClick={() => setTypeFilter('additional')}
                  className={`px-3 py-1.5 rounded-lg font-bold transition ${
                    typeFilter === 'additional'
                      ? 'bg-amber-500 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Adicionales
                </button>
              </div>

              {/* Filtro Categoría */}
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="rounded-xl border border-white/10 bg-[#09101c] px-3 py-2 text-xs text-slate-300 focus:border-[#7c5cff] focus:outline-none"
              >
                <option value="ALL">Todas las Categorías</option>
                {Object.entries(CATEGORY_NAMES).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>

              {/* Checkbox Mostrar Archivados */}
              <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-400 hover:text-white">
                <input
                  type="checkbox"
                  checked={includeArchived}
                  onChange={(e) => setIncludeArchived(e.target.checked)}
                  className="rounded border-white/20 bg-[#09101c] text-[#7c5cff] focus:ring-0"
                />
                <span>Mostrar archivados</span>
              </label>
            </div>

            {/* Botón Nuevo Producto */}
            <button
              type="button"
              onClick={openCreateItemModal}
              className="flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#7c5cff] to-[#C659A2] px-4 py-2.5 text-xs font-black text-white shadow-lg shadow-[#7c5cff]/25 hover:brightness-110 active:scale-95 transition"
            >
              <Plus className="h-4 w-4" />
              Nuevo Producto
            </button>
          </div>

          {/* Tabla de Productos */}
          <div className="overflow-hidden rounded-2xl border border-white/8 bg-[#111a2e]/90 shadow-xl">
            {isLoadingCatalog ? (
              <div className="p-12 text-center text-slate-400 text-xs">
                <span className="mx-auto mb-3 block h-7 w-7 animate-spin rounded-full border-2 border-[#7c5cff] border-t-transparent" />
                Cargando catálogo del anticafé...
              </div>
            ) : filteredCatalog.length === 0 ? (
              <div className="p-12 text-center text-slate-400 text-xs">
                No se encontraron productos con los filtros seleccionados.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-300">
                  <thead className="bg-[#09101c]/80 text-[11px] font-black uppercase tracking-wider text-slate-400 border-b border-white/8">
                    <tr>
                      <th className="px-4 py-3.5">Producto</th>
                      <th className="px-4 py-3.5">Tipo</th>
                      <th className="px-4 py-3.5">Categoría & Subcategoría</th>
                      <th className="px-4 py-3.5">Precio</th>
                      <th className="px-4 py-3.5">Estado</th>
                      <th className="px-4 py-3.5 text-center">Orden</th>
                      <th className="px-4 py-3.5 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {filteredCatalog.map((item) => (
                      <tr
                        key={item.id}
                        className={`transition hover:bg-white/[0.03] ${
                          item.isArchived
                            ? 'bg-purple-950/20 opacity-70'
                            : !item.isAvailable
                            ? 'bg-rose-950/10'
                            : ''
                        }`}
                      >
                        {/* Producto (Nombre + Descripción) */}
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            {item.imageUrl ? (
                              // URL dinámica desde la base de datos; no se puede predeclarar el host en next.config.
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={item.imageUrl}
                                alt={item.name}
                                className="h-10 w-10 rounded-xl object-cover border border-white/10 shrink-0 bg-white/5"
                              />
                            ) : (
                              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/5 border border-white/10 text-slate-400 font-bold text-sm">
                                {item.name.charAt(0).toUpperCase()}
                              </div>
                            )}
                            <div>
                              <p className="font-bold text-white leading-tight">{item.name}</p>
                              {item.description && (
                                <p className="text-[11px] text-slate-400 line-clamp-1 mt-0.5">
                                  {item.description}
                                </p>
                              )}
                              {item.usedCount > 0 && (
                                <span className="inline-block text-[9.5px] font-mono text-slate-500 mt-0.5">
                                  {item.usedCount} pedidos históricos
                                </span>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* Tipo */}
                        <td className="px-4 py-3">
                          {item.isComplimentary ? (
                            <span className="inline-flex items-center gap-1 rounded-md bg-[#C659A2]/20 border border-[#C659A2]/40 px-2 py-0.5 text-[10.5px] font-bold text-[#f472b6]">
                              <Sparkles className="h-3 w-3" />
                              Cortesía
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/20 border border-amber-500/40 px-2 py-0.5 text-[10.5px] font-bold text-amber-300">
                              <Tag className="h-3 w-3" />
                              Adicional
                            </span>
                          )}
                        </td>

                        {/* Categoría & Subcategoría */}
                        <td className="px-4 py-3">
                          <p className="font-semibold text-slate-200">
                            {CATEGORY_NAMES[item.category] || item.category}
                          </p>
                          {item.subcategory && (
                            <p className="text-[11px] text-slate-400">
                              {SUBCATEGORY_NAMES[item.subcategory] || item.subcategory}
                            </p>
                          )}
                        </td>

                        {/* Precio */}
                        <td className="px-4 py-3 font-mono font-bold">
                          {item.isComplimentary ? (
                            <span className="text-slate-400">Incluido (Bs 0)</span>
                          ) : (
                            <span className="text-emerald-300">Bs {item.price.toFixed(2)}</span>
                          )}
                        </td>

                        {/* Estado */}
                        <td className="px-4 py-3">
                          {item.isArchived ? (
                            <span className="inline-flex items-center gap-1 rounded-md bg-purple-500/20 border border-purple-500/40 px-2 py-0.5 text-[10px] font-bold text-purple-300">
                              <Archive className="h-3 w-3" />
                              Archivado
                            </span>
                          ) : item.isAvailable ? (
                            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/20 border border-emerald-500/40 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                              <CheckCircle2 className="h-3 w-3" />
                              Activo
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-md bg-rose-500/20 border border-rose-500/40 px-2 py-0.5 text-[10px] font-bold text-rose-300">
                              <XCircle className="h-3 w-3" />
                              Inactivo
                            </span>
                          )}
                        </td>

                        {/* Orden */}
                        <td className="px-4 py-3 text-center font-mono font-bold text-slate-400">
                          #{item.displayOrder}
                        </td>

                        {/* Acciones */}
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {/* Editar */}
                            <button
                              type="button"
                              onClick={() => openEditItemModal(item)}
                              title="Editar producto"
                              className="rounded-lg bg-white/5 p-1.5 text-slate-300 hover:bg-white/15 hover:text-white transition"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>

                            {/* Activar / Desactivar */}
                            {!item.isArchived && (
                              <button
                                type="button"
                                onClick={() => handleToggleActive(item)}
                                title={item.isAvailable ? 'Desactivar en cartas' : 'Activar en cartas'}
                                className={`rounded-lg p-1.5 transition ${
                                  item.isAvailable
                                    ? 'bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/25'
                                    : 'bg-rose-500/10 text-rose-300 hover:bg-rose-500/25'
                                }`}
                              >
                                <Power className="h-3.5 w-3.5" />
                              </button>
                            )}

                            {/* Eliminar (si nunca se usó) vs Archivar (si tiene historial) */}
                            {item.isArchived ? (
                              <button
                                type="button"
                                onClick={() => setConfirmActionItem({ item, type: 'unarchive' })}
                                title="Desarchivar producto"
                                className="rounded-lg bg-purple-500/10 p-1.5 text-purple-300 hover:bg-purple-500/25 transition"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                              </button>
                            ) : item.canDelete ? (
                              <button
                                type="button"
                                onClick={() => setConfirmActionItem({ item, type: 'delete' })}
                                title="Eliminar producto (nunca fue ordenado)"
                                className="rounded-lg bg-rose-500/10 p-1.5 text-rose-400 hover:bg-rose-500/25 transition"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmActionItem({ item, type: 'archive' })}
                                title="Archivar producto (tiene pedidos en historial)"
                                className="rounded-lg bg-amber-500/10 p-1.5 text-amber-300 hover:bg-amber-500/25 transition"
                              >
                                <Archive className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════
          SECCIÓN 2: TARIFARIOS & REGLAS DE CORTESÍAS
      ═════════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'pricing' && (
        <div className="space-y-6">
          {/* Banner de Tarifario Vigente */}
          {activePricingScheme ? (
            <div className="relative overflow-hidden rounded-3xl border border-[#7c5cff]/30 bg-gradient-to-br from-[#121a2e] to-[#0b1220] p-6 shadow-2xl">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="flex h-6 items-center rounded-full bg-emerald-500/20 border border-emerald-500/40 px-2.5 text-[10px] font-black uppercase tracking-wider text-emerald-300">
                      ● Versión Vigente
                    </span>
                    <span className="text-xs text-slate-400">
                      Desde: {new Date(activePricingScheme.startDate).toLocaleDateString('es-BO')}
                    </span>
                  </div>
                  <h2 className="mt-2 text-2xl font-black text-white">
                    {activePricingScheme.name}
                  </h2>
                  {activePricingScheme.description && (
                    <p className="text-xs text-slate-400 mt-0.5">
                      {activePricingScheme.description}
                    </p>
                  )}
                  {activePricingScheme.createdBy && (
                    <p className="text-[11px] text-slate-500 mt-1 flex items-center gap-1.5">
                      <UserIcon className="h-3.5 w-3.5" />
                      Responsable: @{activePricingScheme.createdBy.username} (
                      {activePricingScheme.createdBy.firstName}{' '}
                      {activePricingScheme.createdBy.lastName})
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <div className="rounded-2xl border border-white/10 bg-white/5 p-3 text-center min-w-[7.5rem]">
                    <p className="text-[10px] font-black uppercase text-slate-400">Tarifa Máxima</p>
                    <p className="text-lg font-black text-[#FDD263]">
                      Bs {activePricingScheme.allDayRate.toFixed(2)}
                    </p>
                    <p className="text-[10px] text-slate-400">Todo el día</p>
                  </div>
                  <div className="rounded-2xl border border-white/10 bg-white/5 p-3 text-center min-w-[7.5rem]">
                    <p className="text-[10px] font-black uppercase text-slate-400">Cortesías Base</p>
                    <p className="text-lg font-black text-[#f472b6]">
                      {activePricingScheme.drinksPerPerson} bebida
                    </p>
                    <p className="text-[10px] text-slate-400">Por persona</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setModalSchemeOpen(true)}
                    className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#7c5cff] to-[#C659A2] px-4 py-3 text-xs font-black text-white shadow-lg shadow-[#7c5cff]/20 hover:brightness-110 active:scale-95 transition"
                  >
                    <Plus className="h-4 w-4" />
                    Nueva Versión
                  </button>
                </div>
              </div>

              {/* Tramos Escalonados del Tarifario Activo */}
              <div className="mt-6 border-t border-white/8 pt-5">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-400 flex items-center gap-2 mb-3">
                  <Layers className="h-4 w-4 text-[#7c5cff]" />
                  Tramos Escalonados de Precio por Permanencia ({activePricingScheme.tiers.length})
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
                  {activePricingScheme.tiers.map((tier) => (
                    <div
                      key={tier.id || tier.fromMinutes}
                      className="rounded-xl border border-white/8 bg-[#09101c]/90 p-3 text-center"
                    >
                      <p className="text-[10px] font-mono text-slate-400">
                        {tier.fromMinutes} a {tier.toMinutes} min
                      </p>
                      <p className="text-sm font-black text-white mt-0.5">
                        Bs {tier.price.toFixed(2)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Reglas de Cortesías por Tiempo */}
              {activePricingScheme.perks.length > 0 && (
                <div className="mt-5 border-t border-white/8 pt-5">
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-400 flex items-center gap-2 mb-3">
                    <Sparkles className="h-4 w-4 text-[#C659A2]" />
                    Reglas de Cortesías Extra por Tiempo de Permanencia
                  </h3>
                  <div className="space-y-2">
                    {activePricingScheme.perks.map((perk) => (
                      <div
                        key={perk.id || perk.afterMinutes}
                        className="flex items-center gap-3 rounded-xl border border-white/8 bg-[#09101c]/70 px-4 py-2.5 text-xs text-slate-200"
                      >
                        <span className="font-mono font-bold text-[#FDD263] shrink-0">
                          ≥ {perk.afterMinutes} min:
                        </span>
                        <span>{perk.description}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-3xl border border-white/10 bg-[#121a2e] p-8 text-center text-slate-400">
              <Clock className="mx-auto h-12 w-12 text-slate-500 mb-3" />
              <p className="font-bold text-white text-base">No hay un tarifario activo</p>
              <p className="text-xs text-slate-400 mt-1 mb-4">
                Crea o activa una versión tarifaria para comenzar a calcular tiempos y cortesías.
              </p>
              <button
                type="button"
                onClick={() => setModalSchemeOpen(true)}
                className="rounded-xl bg-gradient-to-r from-[#7c5cff] to-[#C659A2] px-4 py-2.5 text-xs font-bold text-white shadow-lg"
              >
                Crear Tarifario
              </button>
            </div>
          )}

          {/* Historial de Versiones Anteriores */}
          <div className="space-y-3">
            <h3 className="text-sm font-black uppercase tracking-wider text-slate-400 flex items-center gap-2">
              <Calendar className="h-4 w-4 text-[#7dd3fc]" />
              Historial de Versiones de Tarifario ({pricingSchemes.length})
            </h3>
            <p className="text-xs text-slate-500">
              Los pagos históricos conservan inmutable la tarifa aplicada al momento de su cobro.
            </p>

            <div className="space-y-3">
              {pricingSchemes.map((scheme) => (
                <div
                  key={scheme.id}
                  className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-2xl border p-4 transition ${
                    scheme.isActive
                      ? 'border-[#7c5cff]/40 bg-[#7c5cff]/5'
                      : 'border-white/8 bg-[#111a2e]/80 hover:bg-white/[0.03]'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="font-bold text-white text-sm">{scheme.name}</h4>
                      {scheme.isActive ? (
                        <span className="rounded-md bg-emerald-500/20 px-2 py-0.5 text-[9.5px] font-black text-emerald-300">
                          ACTIVO
                        </span>
                      ) : (
                        <span className="rounded-md bg-slate-500/20 px-2 py-0.5 text-[9.5px] font-black text-slate-400">
                          HISTÓRICO
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-400 mt-1">
                      Vigencia:{' '}
                      <strong>
                        {new Date(scheme.startDate).toLocaleDateString('es-BO')}
                      </strong>{' '}
                      {scheme.endDate
                        ? `hasta ${new Date(scheme.endDate).toLocaleDateString('es-BO')}`
                        : '(Actualmente vigente)'}
                    </p>
                    {scheme.createdBy && (
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Creado por @{scheme.createdBy.username} ({scheme.tiers.length} tramos)
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-4 self-end sm:self-center">
                    <div className="text-right">
                      <p className="text-xs font-mono font-bold text-slate-300">
                        {scheme.paymentsCount} cobros
                      </p>
                      <p className="text-[10px] text-slate-500">asociados a esta tarifa</p>
                    </div>

                    {!scheme.isActive && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleActivateScheme(scheme.id, scheme.name)}
                          className="rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-bold text-slate-300 hover:bg-white/15 hover:text-white transition"
                        >
                          Reactivar versión
                        </button>
                        {scheme.paymentsCount === 0 && (
                          <button
                            type="button"
                            onClick={() => handleDeleteScheme(scheme.id, scheme.name)}
                            title="Eliminar versión no utilizada"
                            className="rounded-xl border border-rose-500/20 bg-rose-500/10 p-1.5 text-rose-400 hover:bg-rose-500/20 transition"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════
          MODAL 1: CREAR / EDITAR PRODUCTO DEL CATÁLOGO
      ═════════════════════════════════════════════════════════════════════════ */}
      {modalItemOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-3xl border border-white/10 bg-[#121a2e] p-6 text-slate-100 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h3 className="font-extrabold text-base text-white flex items-center gap-2">
                <ShoppingBag className="h-5 w-5 text-[#7c5cff]" />
                {editingItem ? 'Editar Producto del Catálogo' : 'Nuevo Producto en el Catálogo'}
              </h3>
              <button
                type="button"
                onClick={() => setModalItemOpen(false)}
                className="text-slate-400 hover:text-white text-xl font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveItem} className="space-y-4">
              {/* Nombre */}
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">
                  Nombre del Producto <span className="text-rose-400">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Frappe - Sandía, Soda Personal, Café con Leche..."
                  value={itemForm.name}
                  onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })}
                  className="w-full rounded-xl border border-white/10 bg-[#09101c] px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:border-[#7c5cff] focus:outline-none"
                />
              </div>

              {/* Tipo: Cortesía o Adicional */}
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">
                  Tipo de Producto <span className="text-rose-400">*</span>
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label
                    className={`flex items-center gap-2.5 p-3 rounded-xl border cursor-pointer transition ${
                      itemForm.isComplimentary
                        ? 'border-[#C659A2] bg-[#C659A2]/15 text-white'
                        : 'border-white/10 bg-[#09101c] text-slate-400'
                    }`}
                  >
                    <input
                      type="radio"
                      name="itemType"
                      checked={itemForm.isComplimentary}
                      onChange={() => setItemForm({ ...itemForm, isComplimentary: true, price: 0 })}
                      className="text-[#C659A2]"
                    />
                    <div>
                      <p className="font-bold text-xs text-white">Bebida de Cortesía</p>
                      <p className="text-[10px] text-slate-400">Incluida en la estadía (Bs 0)</p>
                    </div>
                  </label>

                  <label
                    className={`flex items-center gap-2.5 p-3 rounded-xl border cursor-pointer transition ${
                      !itemForm.isComplimentary
                        ? 'border-amber-500 bg-amber-500/15 text-white'
                        : 'border-white/10 bg-[#09101c] text-slate-400'
                    }`}
                  >
                    <input
                      type="radio"
                      name="itemType"
                      checked={!itemForm.isComplimentary}
                      onChange={() => setItemForm({ ...itemForm, isComplimentary: false })}
                      className="text-amber-500"
                    />
                    <div>
                      <p className="font-bold text-xs text-white">Consumo Adicional</p>
                      <p className="text-[10px] text-slate-400">Tiene precio y se cobra al final</p>
                    </div>
                  </label>
                </div>
              </div>

              {/* Categoría y Subcategoría */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">Categoría</label>
                  <select
                    value={itemForm.category}
                    onChange={(e) => setItemForm({ ...itemForm, category: e.target.value })}
                    className="w-full rounded-xl border border-white/10 bg-[#09101c] px-3 py-2 text-xs text-slate-200 focus:border-[#7c5cff] focus:outline-none"
                  >
                    {Object.entries(CATEGORY_NAMES).map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">Subcategoría</label>
                  <select
                    value={itemForm.subcategory}
                    onChange={(e) => setItemForm({ ...itemForm, subcategory: e.target.value })}
                    className="w-full rounded-xl border border-white/10 bg-[#09101c] px-3 py-2 text-xs text-slate-200 focus:border-[#7c5cff] focus:outline-none"
                  >
                    {Object.entries(SUBCATEGORY_NAMES).map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Precio (si es adicional) */}
              {!itemForm.isComplimentary && (
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    Precio de Venta (Bs) <span className="text-rose-400">*</span>
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    required
                    placeholder="0.00"
                    value={itemForm.price}
                    onChange={(e) => setItemForm({ ...itemForm, price: parseFloat(e.target.value) || 0 })}
                    className="w-full rounded-xl border border-white/10 bg-[#09101c] px-3.5 py-2.5 text-xs text-white font-mono font-bold focus:border-[#7c5cff] focus:outline-none"
                  />
                </div>
              )}

              {/* Descripción */}
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">
                  Descripción / Ingredientes (opcional)
                </label>
                <textarea
                  rows={2}
                  placeholder="Ej: A base de jugo de naranja con toques cítricos y dulces..."
                  value={itemForm.description}
                  onChange={(e) => setItemForm({ ...itemForm, description: e.target.value })}
                  className="w-full rounded-xl border border-white/10 bg-[#09101c] px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:border-[#7c5cff] focus:outline-none resize-none"
                />
              </div>

              {/* URL de Imagen y Orden */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    URL de Imagen (opcional)
                  </label>
                  <input
                    type="text"
                    placeholder="https://..."
                    value={itemForm.imageUrl}
                    onChange={(e) => setItemForm({ ...itemForm, imageUrl: e.target.value })}
                    className="w-full rounded-xl border border-white/10 bg-[#09101c] px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-[#7c5cff] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    Orden de Visualización (#)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={itemForm.displayOrder}
                    onChange={(e) =>
                      setItemForm({ ...itemForm, displayOrder: parseInt(e.target.value) || 0 })
                    }
                    className="w-full rounded-xl border border-white/10 bg-[#09101c] px-3 py-2 text-xs text-white font-mono focus:border-[#7c5cff] focus:outline-none"
                  />
                </div>
              </div>

              {/* Estado: Disponible */}
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="itemAvailable"
                  checked={itemForm.isAvailable}
                  onChange={(e) => setItemForm({ ...itemForm, isAvailable: e.target.checked })}
                  className="rounded border-white/20 bg-[#09101c] text-[#7c5cff]"
                />
                <label htmlFor="itemAvailable" className="text-xs font-semibold text-slate-300 cursor-pointer">
                  Producto activo y visible para meseros / cocina
                </label>
              </div>

              {/* Botones Modal */}
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setModalItemOpen(false)}
                  className="rounded-xl border border-white/10 px-4 py-2 text-xs font-bold text-slate-400 hover:text-white"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSavingItem}
                  className="rounded-xl bg-gradient-to-r from-[#7c5cff] to-[#C659A2] px-5 py-2 text-xs font-black text-white shadow-lg disabled:opacity-50"
                >
                  {isSavingItem ? 'Guardando...' : editingItem ? 'Actualizar Producto' : 'Crear Producto'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════
          MODAL 2: CONFIRMAR ELIMINAR O ARCHIVAR PRODUCTO
      ═════════════════════════════════════════════════════════════════════════ */}
      {confirmActionItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-3xl border border-white/10 bg-[#121a2e] p-6 text-slate-100 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                  confirmActionItem.type === 'delete'
                    ? 'bg-rose-500/20 text-rose-300'
                    : 'bg-amber-500/20 text-amber-300'
                }`}
              >
                {confirmActionItem.type === 'delete' ? (
                  <Trash2 className="h-5 w-5" />
                ) : (
                  <Archive className="h-5 w-5" />
                )}
              </div>
              <div>
                <h3 className="font-extrabold text-base text-white">
                  {confirmActionItem.type === 'delete'
                    ? '¿Eliminar producto?'
                    : confirmActionItem.type === 'archive'
                    ? '¿Archivar producto?'
                    : '¿Desarchivar producto?'}
                </h3>
                <p className="text-xs text-slate-300 mt-1">
                  Producto: <strong>{confirmActionItem.item.name}</strong>
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-400 leading-relaxed">
              {confirmActionItem.type === 'delete' ? (
                <>
                  Este producto <strong>nunca ha sido pedido en mesas</strong>, por lo que puede eliminarse
                  físicamente del catálogo sin afectar auditorías ni reportes contables.
                </>
              ) : confirmActionItem.type === 'archive' ? (
                <>
                  Este producto tiene <strong>{confirmActionItem.item.usedCount} pedidos en el historial</strong>.
                  Para preservar la integridad contable de cobros anteriores, se ocultará de las cartas sin
                  eliminar sus registros pasados.
                </>
              ) : (
                <>El producto volverá a estar disponible en el catálogo activo del sistema.</>
              )}
            </p>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={() => setConfirmActionItem(null)}
                className="rounded-xl border border-white/10 px-3.5 py-2 text-xs font-bold text-slate-400 hover:text-white"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmAction}
                className={`rounded-xl px-4 py-2 text-xs font-black text-white shadow-lg ${
                  confirmActionItem.type === 'delete'
                    ? 'bg-rose-600 hover:bg-rose-500'
                    : 'bg-amber-600 hover:bg-amber-500'
                }`}
              >
                {confirmActionItem.type === 'delete'
                  ? 'Sí, eliminar'
                  : confirmActionItem.type === 'archive'
                  ? 'Sí, archivar'
                  : 'Desarchivar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════
          MODAL 3: CREAR NUEVA VERSIÓN DE TARIFARIO
      ═════════════════════════════════════════════════════════════════════════ */}
      {modalSchemeOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-2xl rounded-3xl border border-white/10 bg-[#121a2e] p-6 text-slate-100 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h3 className="font-extrabold text-base text-white flex items-center gap-2">
                <Clock className="h-5 w-5 text-[#7c5cff]" />
                Nueva Versión de Tarifario & Reglas de Cortesía
              </h3>
              <button
                type="button"
                onClick={() => setModalSchemeOpen(false)}
                className="text-slate-400 hover:text-white text-xl font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateScheme} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">
                  Nombre de la Versión <span className="text-rose-400">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Tarifario Noviembre 2026, Tarifario Verano..."
                  value={schemeForm.name}
                  onChange={(e) => setSchemeForm({ ...schemeForm, name: e.target.value })}
                  className="w-full rounded-xl border border-white/10 bg-[#09101c] px-3.5 py-2.5 text-xs text-white focus:border-[#7c5cff] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">
                  Notas de Vigencia / Justificación (opcional)
                </label>
                <textarea
                  rows={2}
                  placeholder="Motivo del ajuste tarifario o promociones de temporada..."
                  value={schemeForm.description}
                  onChange={(e) => setSchemeForm({ ...schemeForm, description: e.target.value })}
                  className="w-full rounded-xl border border-white/10 bg-[#09101c] px-3.5 py-2 text-xs text-white focus:border-[#7c5cff] focus:outline-none resize-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    Tarifa Todo el Día (Bs)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="1"
                    value={schemeForm.allDayRate}
                    onChange={(e) =>
                      setSchemeForm({ ...schemeForm, allDayRate: parseFloat(e.target.value) || 30 })
                    }
                    className="w-full rounded-xl border border-white/10 bg-[#09101c] px-3 py-2 text-xs text-white font-mono font-bold focus:border-[#7c5cff] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    Bebidas de Cortesía Base
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={schemeForm.drinksPerPerson}
                    onChange={(e) =>
                      setSchemeForm({ ...schemeForm, drinksPerPerson: parseInt(e.target.value) || 1 })
                    }
                    className="w-full rounded-xl border border-white/10 bg-[#09101c] px-3 py-2 text-xs text-white font-mono font-bold focus:border-[#7c5cff] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">
                    Agrandado de bebida (Bs)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    value={schemeForm.upsizePrice}
                    onChange={(e) =>
                      setSchemeForm({ ...schemeForm, upsizePrice: parseFloat(e.target.value) || 0 })
                    }
                    className="w-full rounded-xl border border-white/10 bg-[#09101c] px-3 py-2 text-xs text-white font-mono font-bold focus:border-[#7c5cff] focus:outline-none"
                  />
                  <p className="mt-1 text-[10px] text-slate-500">Aplica a frappés y bebidas frías.</p>
                </div>
              </div>

              {/* Tramos de Precios */}
              <div className="space-y-2 border-t border-white/10 pt-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-300">
                    Tramos Escalonados ({schemeForm.tiers.length})
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const last = schemeForm.tiers[schemeForm.tiers.length - 1];
                      const nextFrom = last ? last.toMinutes : 0;
                      setSchemeForm({
                        ...schemeForm,
                        tiers: [
                          ...schemeForm.tiers,
                          { fromMinutes: nextFrom, toMinutes: nextFrom + 60, price: (last?.price || 6) + 2 },
                        ],
                      });
                    }}
                    className="text-xs font-bold text-[#7dd3fc] hover:underline"
                  >
                    + Agregar Tramo
                  </button>
                </div>

                <div className="max-h-48 overflow-y-auto space-y-2 pr-1">
                  {schemeForm.tiers.map((tier, idx) => (
                    <div
                      key={idx}
                      className="flex items-center gap-2 rounded-xl border border-white/8 bg-[#09101c] p-2 text-xs"
                    >
                      <span className="font-mono text-slate-500 w-6">#{idx + 1}</span>
                      <span className="text-slate-400">De</span>
                      <input
                        type="number"
                        min="0"
                        value={tier.fromMinutes}
                        onChange={(e) => {
                          const updated = [...schemeForm.tiers];
                          updated[idx].fromMinutes = parseInt(e.target.value) || 0;
                          setSchemeForm({ ...schemeForm, tiers: updated });
                        }}
                        className="w-16 rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-center font-mono text-white"
                      />
                      <span className="text-slate-400">a</span>
                      <input
                        type="number"
                        min="1"
                        value={tier.toMinutes}
                        onChange={(e) => {
                          const updated = [...schemeForm.tiers];
                          const newTo = parseInt(e.target.value) || 0;
                          updated[idx].toMinutes = newTo;
                          // Autocompletar el inicio del siguiente tramo para prevenir huecos y solapamientos
                          if (updated[idx + 1]) {
                            updated[idx + 1].fromMinutes = newTo;
                          }
                          setSchemeForm({ ...schemeForm, tiers: updated });
                        }}
                        className="w-16 rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-center font-mono text-white"
                      />
                      <span className="text-slate-400">min = Bs</span>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        value={tier.price}
                        onChange={(e) => {
                          const updated = [...schemeForm.tiers];
                          updated[idx].price = parseFloat(e.target.value) || 0;
                          setSchemeForm({ ...schemeForm, tiers: updated });
                        }}
                        className="w-16 rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-center font-mono font-bold text-emerald-300"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const updated = schemeForm.tiers.filter((_, i) => i !== idx);
                          // Si se borra un tramo intermedio, ajustar el siguiente para mantener la continuidad
                          if (updated[idx]) {
                            updated[idx].fromMinutes = idx > 0 ? updated[idx - 1].toMinutes : 0;
                          }
                          setSchemeForm({ ...schemeForm, tiers: updated });
                        }}
                        className="ml-auto text-slate-500 hover:text-rose-400 p-1"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>

                {/* Banner de Validación de Tramos */}
                {!tierValidation.isValid && (
                  <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300 space-y-1">
                    <div className="flex items-center gap-1.5 font-bold text-rose-200">
                      <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
                      Inconsistencia en los tramos:
                    </div>
                    <ul className="list-disc list-inside space-y-0.5 text-[11px] text-rose-300/90 pl-1">
                      {tierValidation.errors.map((err, errIdx) => (
                        <li key={errIdx}>{err}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {/* Activar inmediatamente */}
              <div className="flex items-center gap-2 pt-2 border-t border-white/10">
                <input
                  type="checkbox"
                  id="activateNow"
                  checked={schemeForm.isActive}
                  onChange={(e) => setSchemeForm({ ...schemeForm, isActive: e.target.checked })}
                  className="rounded border-white/20 bg-[#09101c] text-[#7c5cff]"
                />
                <label htmlFor="activateNow" className="text-xs font-semibold text-slate-300 cursor-pointer">
                  Activar inmediatamente como tarifa vigente (la versión anterior quedará guardada como histórica)
                </label>
              </div>

              {/* Botones Modal */}
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setModalSchemeOpen(false)}
                  className="rounded-xl border border-white/10 px-4 py-2 text-xs font-bold text-slate-400 hover:text-white"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSavingScheme || !tierValidation.isValid}
                  className="rounded-xl bg-gradient-to-r from-[#7c5cff] to-[#C659A2] px-5 py-2 text-xs font-black text-white shadow-lg disabled:opacity-40 disabled:cursor-not-allowed transition"
                >
                  {isSavingScheme ? 'Guardando...' : 'Crear y Guardar Versión'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
