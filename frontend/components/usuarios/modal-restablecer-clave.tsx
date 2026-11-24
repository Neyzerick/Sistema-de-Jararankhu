import { KeyRound, X } from 'lucide-react';
import type { Usuario } from './tipos-usuario';
import { ModalUsuario } from './modal-usuario';

interface PropiedadesModalRestablecerClave {
  guardando: boolean;
  error: string | null;
  cerrar: () => void;
  usuario: Usuario;
  restablecer: (usuario: Usuario) => Promise<void>;
}

export function ModalRestablecerClave({ usuario, guardando, error, cerrar, restablecer }: PropiedadesModalRestablecerClave) {
  return (
    <ModalUsuario idTitulo="reset-pwd-title" variante="compacto">
      <div className="flex items-center justify-between border-b border-white/10 pb-3">
        <div className="flex items-center gap-2">
          <KeyRound className="h-5 w-5 text-cyan-400" />
          <h3 id="reset-pwd-title" className="text-base font-extrabold text-white">Restablecer contraseña</h3>
        </div>
        <button type="button" onClick={cerrar} disabled={guardando} className="text-slate-400 hover:text-white" aria-label="Cerrar">
          <X className="h-5 w-5" />
        </button>
      </div>
      <p className="text-xs leading-5 text-slate-300">
        ¿Deseas restablecer la contraseña para el empleado{' '}
        <strong className="text-white">
          {`${usuario.firstName || ''} ${usuario.lastName || ''}`.trim() || usuario.username}
        </strong>{' '}
        (<span className="font-mono text-purple-300">@{usuario.username}</span>)?
      </p>
      <p className="text-[11px] leading-relaxed text-slate-400 bg-white/5 p-2.5 rounded-xl border border-white/10">
        Se generará una <strong>nueva contraseña temporal aleatoria</strong> y se activará la bandera de cambio obligatorio. Podrás verla y copiarla en la siguiente pantalla para entregársela al empleado.
      </p>
      {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
      <div className="flex items-center justify-end gap-2 border-t border-white/10 pt-3">
        <button type="button" onClick={cerrar} disabled={guardando} className="rounded-xl border border-white/10 px-3 py-1.5 text-xs font-bold text-slate-300">
          Cancelar
        </button>
        <button type="button" onClick={() => restablecer(usuario)} disabled={guardando} className="rounded-xl bg-gradient-to-r from-[#0387C0] to-[#7c5cff] px-3.5 py-1.5 text-xs font-bold text-white disabled:opacity-50">
          {guardando ? 'Generando...' : 'Generar nueva contraseña'}
        </button>
      </div>
    </ModalUsuario>
  );
}
