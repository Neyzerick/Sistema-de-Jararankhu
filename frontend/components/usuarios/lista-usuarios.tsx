import { KeyRound } from 'lucide-react';
import { EtiquetaRol } from '@/components/etiqueta-rol';
import type { Usuario } from './tipos-usuario';
import { AccionesUsuario, type AccionesLista } from './acciones-usuario';

const COLORES_AVATAR = [
  'from-[#7c5cff] to-[#C659A2]',
  'from-[#C659A2] to-[#F86A7B]',
  'from-[#0387C0] to-[#7c5cff]',
  'from-[#FA924B] to-[#C659A2]',
  'from-[#058148] to-[#0387C0]',
  'from-[#EBB744] to-[#F86A7B]',
];
function colorAvatar(nombre: string) {
  const suma = (nombre || '').split('').reduce((acc, caracter) => acc + caracter.charCodeAt(0), 0);
  return COLORES_AVATAR[suma % COLORES_AVATAR.length];
}

function obtenerIniciales(usuario: { firstName?: string; lastName?: string; username: string }) {
  if (usuario.firstName && usuario.lastName) {
    return `${usuario.firstName[0]}${usuario.lastName[0]}`.toUpperCase();
  }
  const partes = usuario.username.replace(/[._-]/g, ' ').split(' ').filter(Boolean);
  if (partes.length >= 2) return `${partes[0][0]}${partes[1][0]}`.toUpperCase();
  return usuario.username.slice(0, 2).toUpperCase();
}
function EstadoAcceso({ usuario }: { usuario: Usuario }) {
  if (usuario.accessStatus === 'ACTIVE') {
    return (
      <div className="flex flex-col gap-1">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6ee7b7]">
          <span className="h-2 w-2 rounded-full bg-[#34d399] shadow-[0_0_8px_#34d399]" />
          Activo
        </span>
        {usuario.mustChangePassword && (
          <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 text-[10px] font-semibold text-amber-300" title="Debe cambiar su contraseña en el próximo inicio de sesión">
            <KeyRound className="h-2.5 w-2.5" /> Clave temporal
          </span>
        )}
      </div>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#fda4af]">
      <span className="h-2 w-2 rounded-full bg-[#fb7185] shadow-[0_0_8px_#fb7185]" />
      Inactivo
    </span>
  );
}

export function ListaUsuarios({ usuariosDePagina, acciones }: { usuariosDePagina: Usuario[]; acciones: AccionesLista }) {
  return (
    <>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-white/8 text-xs font-semibold uppercase tracking-wider text-slate-400">
              <th className="px-5 py-4">Empleado / Usuario</th>
              <th className="px-3 py-4">Roles asignados</th>
              <th className="px-3 py-4">Estado del acceso</th>
              <th className="px-5 py-4 text-right">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {usuariosDePagina.map((u, indice) => {
              const nombreCompleto = `${u.firstName || ''} ${u.lastName || ''}`.trim();
              return (
                <tr
                  key={u.id}
                  className="jar-row-in border-b border-white/6 transition-colors duration-200 hover:bg-white/4"
                  style={{ animationDelay: `${indice * 40}ms` }}
                >
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-3">
                      <span
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br text-xs font-bold text-white ${colorAvatar(u.username)}`}
                      >
                        {obtenerIniciales(u)}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-bold text-white">
                          {nombreCompleto || u.username}
                        </p>
                        <p className="truncate text-xs text-slate-400 font-mono">@{u.username}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-4">
                    <div className="flex flex-wrap gap-1.5">
                      {u.roles.map((rol) => (
                        <EtiquetaRol key={rol} rol={rol} claseCss="text-[11px]" />
                      ))}
                    </div>
                  </td>
                  <td className="px-3 py-4"><EstadoAcceso usuario={u} /></td>
                  <td className="px-5 py-4">
                    <div className="flex items-center justify-end gap-1.5">
                      <AccionesUsuario usuario={u} acciones={acciones} />
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="divide-y divide-white/8 md:hidden">
        {usuariosDePagina.map((u, indice) => {
          const nombreCompleto = `${u.firstName || ''} ${u.lastName || ''}`.trim();
          return (
            <div key={u.id} className="jar-row-in space-y-3 p-4" style={{ animationDelay: `${indice * 40}ms` }}>
              <div className="flex items-center gap-3">
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br text-xs font-bold text-white ${colorAvatar(u.username)}`}
                >
                  {obtenerIniciales(u)}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-white">{nombreCompleto || u.username}</p>
                  <p className="truncate text-xs font-mono text-slate-400">@{u.username}</p>
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-white/6 pt-2">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  Estado
                </span>
                <EstadoAcceso usuario={u} />
              </div>

              <div className="flex flex-wrap gap-1">
                {u.roles.map((rol) => (
                  <EtiquetaRol key={rol} rol={rol} claseCss="text-[10px]" />
                ))}
              </div>
              <div className="flex items-center gap-2 pt-1">
                <AccionesUsuario usuario={u} acciones={acciones} movil />
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
