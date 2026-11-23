import { ChevronLeft, ChevronRight, Filter, Plus, Search, UserCog } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ROLES as AVAILABLE_ROLES } from '@/components/etiqueta-rol';
import type { Usuario } from './tipos-usuario';
import type { AccionesLista } from './acciones-usuario';
import { ListaUsuarios } from './lista-usuarios';

const PAGE_SIZE = 8;

export function DirectorioUsuarios({ users, isLoading, acciones }: { users: Usuario[]; isLoading: boolean; acciones: AccionesLista }) {
  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [page, setPage] = useState(1);

  const filteredUsers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return users.filter((u) => {
      const fullName = `${u.firstName || ''} ${u.lastName || ''}`.toLowerCase();
      const matchesQuery =
        !q ||
        fullName.includes(q) ||
        u.username.toLowerCase().includes(q) ||
        (u.email && u.email.toLowerCase().includes(q));
      const matchesRole = roleFilter === 'ALL' || u.roles.includes(roleFilter);
      const matchesStatus = statusFilter === 'ALL' || u.accessStatus === statusFilter;
      return matchesQuery && matchesRole && matchesStatus;
    });
  }, [users, query, roleFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pagedUsers = filteredUsers.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const startIndex = filteredUsers.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1;
  const endIndex = Math.min(currentPage * PAGE_SIZE, filteredUsers.length);
  return (
    <section className="jar-enter-delay overflow-hidden rounded-[1.6rem] border border-white/8 bg-[#111a2e]/90 shadow-[0_20px_50px_rgba(0,0,0,.35)]">
      <div className="flex flex-col gap-3 border-b border-white/8 p-4 lg:flex-row lg:items-center">
        <label className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            value={query}
            onChange={e => { setQuery(e.target.value); setPage(1); }}
            placeholder="Buscar por nombre, apellido o @usuario..."
            className="w-full rounded-xl border border-white/10 bg-[#0b1220] py-2.5 pl-10 pr-3 text-sm text-slate-100 outline-none placeholder:text-slate-500 focus:border-[#7c5cff] focus:ring-2 focus:ring-[#7c5cff]/25"
          />
        </label>
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative">
            <UserCog className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <select
              aria-label="Filtrar por rol"
              value={roleFilter}
              onChange={e => { setRoleFilter(e.target.value); setPage(1); }}
              className="appearance-none rounded-xl border border-white/10 bg-[#0b1220] py-2.5 pl-10 pr-8 text-sm text-slate-200 outline-none focus:border-[#7c5cff]"
            >
              <option value="ALL">Todos los roles</option>
              {AVAILABLE_ROLES.map((role) => (
                <option key={role.id} value={role.id}>
                  {role.label}
                </option>
              ))}
            </select>
          </div>
          <div className="relative">
            <Filter className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <select
              aria-label="Filtrar por estado"
              value={statusFilter}
              onChange={e => { setStatusFilter(e.target.value); setPage(1); }}
              className="appearance-none rounded-xl border border-white/10 bg-[#0b1220] py-2.5 pl-10 pr-8 text-sm text-slate-200 outline-none focus:border-[#7c5cff]"
            >
              <option value="ALL">Todos los estados</option>
              <option value="ACTIVE">Activo</option>
              <option value="INACTIVE">Inactivo</option>
            </select>
          </div>
          <button
            type="button"
            disabled={acciones.guardando}
            onClick={() => acciones.abrirDialogo({ tipo: 'crear' })}
            className="jar-glow inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#C659A2] via-[#F86A7B] to-[#7c5cff] px-4 py-2.5 text-sm font-bold text-white transition hover:brightness-110"
          >
            <Plus className="h-4 w-4" />
            Agregar nuevo usuario
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="p-12 text-center text-slate-400">
          <div className="mx-auto mb-3 h-6 w-6 animate-spin rounded-full border-2 border-[#7c5cff] border-t-transparent" />
          <p className="text-sm">Cargando lista de usuarios...</p>
        </div>
      ) : filteredUsers.length === 0 ? (
        <div className="p-12 text-center text-sm text-slate-400">No se encontraron usuarios con esos filtros.</div>
      ) : (
        <>
          <ListaUsuarios pagedUsers={pagedUsers} acciones={acciones} />
          <div className="flex flex-col items-center justify-between gap-3 border-t border-white/8 px-5 py-4 text-xs text-slate-400 sm:flex-row">
            <p>
              Mostrando {startIndex} - {endIndex} de {filteredUsers.length} usuarios
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-lg border border-white/10 p-1.5 text-slate-300 transition hover:bg-white/8 disabled:opacity-30"
                aria-label="Página anterior"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-r from-[#7c5cff] to-[#C659A2] text-xs font-bold text-white">
                {currentPage}
              </span>
              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded-lg border border-white/10 p-1.5 text-slate-300 transition hover:bg-white/8 disabled:opacity-30"
                aria-label="Página siguiente"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
