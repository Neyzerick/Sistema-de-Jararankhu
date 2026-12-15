'use client';

import { History, Users, X } from 'lucide-react';
import { useState } from 'react';
import { useSesion } from '@/components/proveedor-sesion';
import { DirectorioUsuarios } from '@/components/usuarios/directorio-usuarios';
import { FormularioUsuario } from '@/components/usuarios/formulario-usuario';
import { ModalRestablecerClave } from '@/components/usuarios/modal-restablecer-clave';
import { ModalClaveTemporal } from '@/components/usuarios/modal-clave-temporal';
import { ModalEliminarUsuario } from '@/components/usuarios/modal-eliminar-usuario';
import { RegistroAccesos } from '@/components/usuarios/registro-accesos';
import { useUsuarios } from '@/components/usuarios/use-usuarios';

export default function PaginaUsuarios() {
  const { usuario, tieneRol } = useSesion();
  if (!usuario || !tieneRol('ADMINISTRADOR')) {
    return (
      <div className="rounded-2xl border border-[#F86A7B]/40 bg-[#F86A7B]/10 p-6 text-center text-[#fda4af]">
        <h2 className="mb-1 text-lg font-bold">Acceso denegado</h2>
        <p className="text-sm">Solo los administradores pueden gestionar usuarios.</p>
      </div>
    );
  }
  return <AdministrarUsuarios idActual={usuario.id} />;
}

function AdministrarUsuarios({ idActual }: { idActual: string }) {
  const [seccion, establecerSeccion] = useState<'directorio' | 'accesos'>('directorio');
  const { actualizarUsuario } = useSesion();
  const estado = useUsuarios(cuenta => {
    if (cuenta.id === idActual) actualizarUsuario(cuenta);
  });
  const { dialogo, abrirDialogo, error, establecerError, consultarUsuarios, mensajeExito, establecerMensajeExito } = estado;
  const cerrar = () => abrirDialogo(null);
  const propiedadesDialogo = { cerrar, guardando: estado.guardando, error: estado.errorDialogo };

  return (
    <div className="relative space-y-6 overflow-hidden pb-6">
      <svg
        className="jar-puzzle pointer-events-none absolute -right-10 -top-8 h-36 w-36 opacity-70"
        viewBox="0 0 64 64"
        aria-hidden="true"
      >
        <path
          d="M24 8c0 4.4 3.6 8 8 8s8-3.6 8-8h6a6 6 0 016 6v6c-4.4 0-8 3.6-8 8s3.6 8 8 8v6a6 6 0 01-6 6h-6c0-4.4-3.6-8-8-8s-8 3.6-8 8h-6a6 6 0 01-6-6v-6c4.4 0 8-3.6 8-8s-3.6-8-8-8v-6a6 6 0 016-6h6z"
          fill="url(#users-puzzle)"
        />
        <defs>
          <linearGradient id="users-puzzle" x1="8" y1="8" x2="56" y2="56">
            <stop stopColor="#C659A2" />
            <stop offset="0.5" stopColor="#FA924B" />
            <stop offset="1" stopColor="#0387C0" />
          </linearGradient>
        </defs>
      </svg>

      <div className="jar-enter flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="mt-1 flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-[#7c5cff] to-[#C659A2] text-white shadow-[0_8px_20px_rgba(124,92,255,.35)]">
            <Users className="h-5 w-5" />
          </span>
          <div>
            <h1 className="bg-gradient-to-r from-white to-[#d8b4fe] bg-clip-text text-3xl font-extrabold tracking-[-.04em] text-transparent">
              Gestión de Usuarios
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Administra cuentas, permisos y accesos del personal.
            </p>
          </div>
        </div>
      </div>

      <nav aria-label="Secciones de Gestión de Usuarios" className="relative grid w-full grid-cols-2 gap-1 rounded-xl border border-white/10 bg-[#0b1220] p-1 sm:w-fit">
        {([
          { id: 'directorio', nombre: 'Directorio', Icono: Users },
          { id: 'accesos', nombre: 'Registro de accesos', Icono: History },
        ] as const).map(({ id, nombre, Icono }) => (
          <button key={id} type="button" aria-pressed={seccion === id} onClick={() => establecerSeccion(id)}
            className="inline-flex items-center justify-center gap-2 rounded-lg px-2 py-2.5 text-sm font-semibold text-slate-300 transition hover:bg-white/8 aria-pressed:bg-[#7c5cff]/25 aria-pressed:text-white sm:px-4">
            <Icono className="h-4 w-4 shrink-0" aria-hidden="true" />{nombre}
          </button>
        ))}
      </nav>

      {seccion === 'accesos' && <RegistroAccesos />}
      <div className="space-y-6" hidden={seccion !== 'directorio'}>
        {mensajeExito && (
          <div className="jar-fade-scale flex items-center justify-between rounded-xl border border-[#34d399]/25 bg-[#34d399]/10 p-4 text-sm text-[#6ee7b7]">
            <span>{mensajeExito}</span>
            <button type="button" onClick={() => establecerMensajeExito(null)} className="text-[#6ee7b7]" aria-label="Cerrar aviso">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {error && (
          <div className="jar-fade-scale flex items-center justify-between rounded-xl border border-[#fb7185]/35 bg-[#F86A7B]/10 p-4 text-sm text-[#fda4af]">
            <span>{error}</span>
            <div className="flex items-center gap-3">
              <button type="button" onClick={consultarUsuarios} className="text-xs underline">
                Reintentar
              </button>
              <button type="button" onClick={() => establecerError(null)} aria-label="Cerrar error">
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        <DirectorioUsuarios usuarios={estado.usuarios} cargando={estado.cargando}
          acciones={{ idActual, guardando: estado.guardando, cambiarAcceso: estado.cambiarAcceso, abrirDialogo }} />
        <p className="text-right text-xs italic text-slate-500">Un gran equipo hace grandes momentos</p>
        {dialogo?.tipo === 'crear' && <FormularioUsuario key="crear" {...propiedadesDialogo} modo="crear" guardar={estado.crear} />}
        {dialogo?.tipo === 'editar' && (
          <FormularioUsuario key={dialogo.usuario.id} {...propiedadesDialogo} modo="editar" usuario={dialogo.usuario}
            guardar={datos => estado.editar(dialogo.usuario, datos)} />
        )}
        {dialogo?.tipo === 'restablecer' && <ModalRestablecerClave {...propiedadesDialogo} usuario={dialogo.usuario} restablecer={estado.restablecer} />}
        {dialogo?.tipo === 'eliminar' && <ModalEliminarUsuario {...propiedadesDialogo} usuario={dialogo.usuario} eliminar={estado.eliminar} />}
        {dialogo?.tipo === 'credencial' && <ModalClaveTemporal datos={dialogo.datos} cerrar={cerrar} />}
      </div>
    </div>
  );
}
