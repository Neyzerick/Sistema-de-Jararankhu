import { ChevronLeft, ChevronRight, Filter, Plus, Search, UserCog } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ROLES as AVAILABLE_ROLES } from '@/components/etiqueta-rol';
import type { Usuario } from './tipos-usuario';
import type { AccionesLista } from './acciones-usuario';
import { ListaUsuarios } from './lista-usuarios';

const USUARIOS_POR_PAGINA = 8;

export function DirectorioUsuarios({ usuarios, cargando, acciones }: { usuarios: Usuario[]; cargando: boolean; acciones: AccionesLista }) {
  const [busqueda, establecerBusqueda] = useState('');
  const [filtroRol, establecerRolFiltro] = useState('ALL');
  const [filtroEstado, establecerEstadoFiltro] = useState('ALL');
  const [pagina, establecerPagina] = useState(1);

  const usuariosFiltrados = useMemo(() => {
    const consulta = busqueda.trim().toLowerCase();
    return usuarios.filter((u) => {
      const nombreCompleto = `${u.firstName || ''} ${u.lastName || ''}`.toLowerCase();
      const coincideBusqueda =
        !consulta ||
        nombreCompleto.includes(consulta) ||
        u.username.toLowerCase().includes(consulta) ||
        (u.email && u.email.toLowerCase().includes(consulta));
      const coincideRol = filtroRol === 'ALL' || u.roles.includes(filtroRol);
      const coincideEstado = filtroEstado === 'ALL' || u.accessStatus === filtroEstado;
      return coincideBusqueda && coincideRol && coincideEstado;
    });
  }, [usuarios, busqueda, filtroRol, filtroEstado]);

  const totalPaginas = Math.max(1, Math.ceil(usuariosFiltrados.length / USUARIOS_POR_PAGINA));
  const paginaActual = Math.min(pagina, totalPaginas);
  const usuariosDePagina = usuariosFiltrados.slice((paginaActual - 1) * USUARIOS_POR_PAGINA, paginaActual * USUARIOS_POR_PAGINA);
  const indiceInicial = usuariosFiltrados.length === 0 ? 0 : (paginaActual - 1) * USUARIOS_POR_PAGINA + 1;
  const indiceFinal = Math.min(paginaActual * USUARIOS_POR_PAGINA, usuariosFiltrados.length);
  return (
    <section className="jar-enter-delay overflow-hidden rounded-[1.6rem] border border-white/8 bg-[#111a2e]/90 shadow-[0_20px_50px_rgba(0,0,0,.35)]">
      <div className="flex flex-col gap-3 border-b border-white/8 p-4 lg:flex-row lg:items-center">
        <label className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            value={busqueda}
            onChange={e => { establecerBusqueda(e.target.value); establecerPagina(1); }}
            placeholder="Buscar por nombre, apellido o @usuario..."
            className="w-full rounded-xl border border-white/10 bg-[#0b1220] py-2.5 pl-10 pr-3 text-sm text-slate-100 outline-none placeholder:text-slate-500 focus:border-[#7c5cff] focus:ring-2 focus:ring-[#7c5cff]/25"
          />
        </label>
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative">
            <UserCog className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <select
              aria-label="Filtrar por rol"
              value={filtroRol}
              onChange={e => { establecerRolFiltro(e.target.value); establecerPagina(1); }}
              className="appearance-none rounded-xl border border-white/10 bg-[#0b1220] py-2.5 pl-10 pr-8 text-sm text-slate-200 outline-none focus:border-[#7c5cff]"
            >
              <option value="ALL">Todos los roles</option>
              {AVAILABLE_ROLES.map((rol) => (
                <option key={rol.id} value={rol.id}>
                  {rol.etiqueta}
                </option>
              ))}
            </select>
          </div>
          <div className="relative">
            <Filter className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <select
              aria-label="Filtrar por estado"
              value={filtroEstado}
              onChange={e => { establecerEstadoFiltro(e.target.value); establecerPagina(1); }}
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

      {cargando ? (
        <div className="p-12 text-center text-slate-400">
          <div className="mx-auto mb-3 h-6 w-6 animate-spin rounded-full border-2 border-[#7c5cff] border-t-transparent" />
          <p className="text-sm">Cargando lista de usuarios...</p>
        </div>
      ) : usuariosFiltrados.length === 0 ? (
        <div className="p-12 text-center text-sm text-slate-400">No se encontraron usuarios con esos filtros.</div>
      ) : (
        <>
          <ListaUsuarios usuariosDePagina={usuariosDePagina} acciones={acciones} />
          <div className="flex flex-col items-center justify-between gap-3 border-t border-white/8 px-5 py-4 text-xs text-slate-400 sm:flex-row">
            <p>
              Mostrando {indiceInicial} - {indiceFinal} de {usuariosFiltrados.length} usuarios
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={paginaActual <= 1}
                onClick={() => establecerPagina((p) => Math.max(1, p - 1))}
                className="rounded-lg border border-white/10 p-1.5 text-slate-300 transition hover:bg-white/8 disabled:opacity-30"
                aria-label="Página anterior"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-r from-[#7c5cff] to-[#C659A2] text-xs font-bold text-white">
                {paginaActual}
              </span>
              <button
                type="button"
                disabled={paginaActual >= totalPaginas}
                onClick={() => establecerPagina((p) => Math.min(totalPaginas, p + 1))}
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
