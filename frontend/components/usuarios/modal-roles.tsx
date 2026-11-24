import { X } from 'lucide-react';
import { useState } from 'react';
import type { Usuario } from './tipos-usuario';
import { ModalUsuario } from './modal-usuario';
import { SelectorRoles } from './selector-roles';

interface PropiedadesModalRoles {
  guardando: boolean;
  error: string | null;
  cerrar: () => void;
  usuario: Usuario;
  guardar: (usuario: Usuario, roles: string[]) => Promise<void>;
}

export function ModalRoles({ usuario, guardando, error, cerrar, guardar }: PropiedadesModalRoles) {
  const [roles, establecerRoles] = useState(usuario.roles);
  return (
    <ModalUsuario idTitulo="roles-title" variante="compacto">
      <div className="flex items-center justify-between border-b border-white/10 pb-3">
        <div>
          <h3 id="roles-title" className="text-base font-extrabold text-white">Asignar roles</h3>
          <p className="text-xs text-slate-400">Usuario: @{usuario.username}</p>
        </div>
        <button type="button" onClick={cerrar} disabled={guardando} className="text-slate-400 hover:text-white" aria-label="Cerrar">
          <X className="h-5 w-5" />
        </button>
      </div>
      <SelectorRoles seleccion={roles} alCambiar={establecerRoles} />
      {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
      <div className="flex items-center justify-end gap-2 border-t border-white/10 pt-3">
        <button type="button" onClick={cerrar} disabled={guardando} className="rounded-xl border border-white/10 px-3 py-1.5 text-xs font-bold text-slate-300">
          Cancelar
        </button>
        <button type="button" onClick={() => guardar(usuario, roles)} disabled={guardando || !roles.length} className="rounded-xl bg-gradient-to-r from-[#C659A2] to-[#7c5cff] px-3.5 py-1.5 text-xs font-bold text-white disabled:opacity-50">
          {guardando ? 'Guardando...' : 'Guardar cambios'}
        </button>
      </div>
    </ModalUsuario>
  );
}
