import { Ban, KeyRound, Power, Shield, Trash2 } from 'lucide-react';
import type { ReactNode } from 'react';
import type { DialogoUsuario, Usuario } from './tipos-usuario';

function BotonAccion({
  label,
  onClick,
  disabled,
  tone,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  tone: 'violet' | 'cyan' | 'rose' | 'emerald' | 'amber';
  children: ReactNode;
}) {
  const tones = {
    violet: 'border-[#8b5cf6]/40 text-[#c4b5fd] hover:bg-[#8b5cf6]/20 hover:shadow-[0_0_14px_rgba(139,92,246,.45)]',
    cyan: 'border-[#38bdf8]/35 text-[#7dd3fc] hover:bg-[#0387C0]/20 hover:shadow-[0_0_14px_rgba(56,189,248,.4)]',
    rose: 'border-[#fb7185]/40 text-[#fda4af] hover:bg-[#F86A7B]/20 hover:shadow-[0_0_14px_rgba(248,106,123,.4)]',
    emerald: 'border-[#34d399]/35 text-[#6ee7b7] hover:bg-[#058148]/20 hover:shadow-[0_0_14px_rgba(5,129,72,.4)]',
    amber: 'border-[#fbbf24]/40 text-[#fcd34d] hover:bg-[#EBB744]/15 hover:shadow-[0_0_14px_rgba(251,191,36,.35)]',
  };

  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border bg-[#0b1220]/60 transition duration-200 hover:scale-110 disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:scale-100 ${tones[tone]}`}
    >
      {children}
    </button>
  );
}

export interface AccionesLista {
  idActual: string;
  guardando: boolean;
  abrirDialogo: (dialogo: DialogoUsuario) => void;
  cambiarAcceso: (usuario: Usuario) => Promise<void>;
}

export function AccionesUsuario({ usuario, acciones, movil = false }: { usuario: Usuario; acciones: AccionesLista; movil?: boolean }) {
  const { abrirDialogo, cambiarAcceso, guardando, idActual } = acciones;
  const protegido = guardando || usuario.id === idActual;
  const activo = usuario.accessStatus === 'ACTIVE';
  return (
    <>
      <BotonAccion label="Cambiar roles" tone="violet" disabled={guardando} onClick={() => abrirDialogo({ tipo: 'roles', usuario })}>
        <Shield className="h-4 w-4" />
      </BotonAccion>
      <BotonAccion label={movil ? 'Restablecer contraseña' : 'Restablecer contraseña (generar temporal)'} tone="cyan" disabled={protegido} onClick={() => abrirDialogo({ tipo: 'restablecer', usuario })}>
        <KeyRound className="h-4 w-4" />
      </BotonAccion>
      <BotonAccion label={(activo ? 'Desactivar' : 'Activar') + (movil ? '' : ' acceso')} tone={activo ? 'rose' : 'emerald'} disabled={protegido} onClick={() => cambiarAcceso(usuario)}>
        {activo ? <Ban className="h-4 w-4" /> : <Power className="h-4 w-4" />}
      </BotonAccion>
      <BotonAccion label="Eliminar usuario" tone="rose" disabled={protegido} onClick={() => abrirDialogo({ tipo: 'eliminar', usuario })}>
        <Trash2 className="h-4 w-4" />
      </BotonAccion>
    </>
  );
}
