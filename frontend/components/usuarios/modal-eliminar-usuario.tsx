import { Trash2 } from 'lucide-react';
import type { Usuario } from './tipos-usuario';
import { ModalUsuario } from './modal-usuario';

interface PropiedadesModalEliminarUsuario {
  guardando: boolean;
  error: string | null;
  cerrar: () => void;
  usuario: Usuario;
  eliminar: (usuario: Usuario) => Promise<void>;
}

export function ModalEliminarUsuario({ usuario, guardando, error, cerrar, eliminar }: PropiedadesModalEliminarUsuario) {
  return (
    <ModalUsuario idTitulo="delete-user-title">
      <div className="flex items-center gap-3">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#F86A7B]/20 text-[#fda4af]">
          <Trash2 className="h-5 w-5" />
        </div>
        <div>
          <h3 id="delete-user-title" className="text-lg font-extrabold text-white">Eliminar usuario</h3>
          <p className="text-xs text-slate-400">Se intentará remover permanentemente la cuenta.</p>
        </div>
      </div>
      <div className="space-y-1.5 rounded-2xl border border-white/10 bg-[#0b1220] p-4 text-xs text-slate-200">
        <div>
          <span className="font-semibold text-slate-500">Empleado:</span>{' '}
          <span className="font-extrabold">{`${usuario.firstName || ''} ${usuario.lastName || ''}`.trim() || usuario.username}</span>
        </div>
        <div>
          <span className="font-semibold text-slate-500">Usuario:</span> <span className="font-mono">@{usuario.username}</span>
        </div>
        <div>
          <span className="font-semibold text-slate-500">Roles:</span> {usuario.roles.join(', ')}
        </div>
      </div>
      {error && (
        <div role="alert" className="rounded-2xl border border-amber-400/30 bg-amber-400/10 p-3.5 text-xs leading-relaxed text-amber-200">
          <p className="mb-1 font-bold">Protección de integridad y auditoría</p>
          <p>{error}</p>
        </div>
      )}
      <p className="text-[11px] leading-relaxed text-slate-500">
        Por auditoría financiera, los usuarios con historial de turnos, pagos o mesas no pueden eliminarse. En esos casos usa <strong>Desactivar</strong>.
      </p>
      <div className="flex items-center justify-end gap-2 border-t border-white/10 pt-3">
        <button
          type="button"
          onClick={cerrar}
          disabled={guardando}
          className="rounded-xl border border-white/10 px-4 py-2 text-xs font-bold text-slate-300"
        >
          Cancelar
        </button>
        <button type="button" onClick={() => eliminar(usuario)} disabled={guardando} className="rounded-xl bg-[#e11d48] px-4 py-2 text-xs font-bold text-white disabled:opacity-60">
          {guardando ? 'Eliminando...' : 'Sí, eliminar usuario'}
        </button>
      </div>
    </ModalUsuario>
  );
}
