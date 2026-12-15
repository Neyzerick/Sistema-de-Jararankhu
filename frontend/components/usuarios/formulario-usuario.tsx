import { Sparkles, X, AlertCircle, KeyRound, UserPen, UserPlus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { AltaUsuario, Usuario } from './tipos-usuario';
import { ModalUsuario } from './modal-usuario';
import { SelectorRoles } from './selector-roles';

type PropiedadesFormularioUsuario = {
  guardando: boolean;
  error: string | null;
  cerrar: () => void;
} & (
  | { modo: 'crear'; guardar: (datos: AltaUsuario) => Promise<void> }
  | { modo: 'editar'; usuario: Usuario; guardar: (datos: Partial<AltaUsuario>) => Promise<void> }
);

const claseCampo = 'w-full rounded-xl border px-3 py-2.5 text-sm text-slate-100 outline-none transition-colors';
const claseEtiqueta = 'mb-1.5 block text-sm font-semibold text-slate-200';

export function FormularioUsuario(propiedades: PropiedadesFormularioUsuario) {
  const { guardando, error, cerrar } = propiedades;
  const usuario = propiedades.modo === 'editar' ? propiedades.usuario : null;
  const IconoTitulo = usuario ? UserPen : UserPlus;
  const [datosFormulario, establecerFormularioDatos] = useState<AltaUsuario>(() => ({
    firstName: usuario?.firstName ?? '',
    lastName: usuario?.lastName ?? '',
    username: usuario?.username ?? '',
    roles: usuario?.roles ?? [],
  }));
  const [errorNombreUsuario, establecerErrorNombreUsuario] = useState<string | null>(null);
  const [validacion, establecerValidacion] = useState<string | null>(null);
  const cambiarNombreUsuario = (valor: string) => {
    const limpio = valor.replace(/\s+/g, '');
    if (valor.includes(' ')) {
      establecerErrorNombreUsuario('El nombre de usuario no puede contener espacios. Se han eliminado.');
    } else if (limpio && !/^[a-zA-Z0-9._-]+$/.test(limpio)) {
      establecerErrorNombreUsuario('Solo se permiten letras, números, puntos (.), guiones (-) o guiones bajos (_).');
    } else {
      establecerErrorNombreUsuario(null);
    }
    establecerFormularioDatos((anterior) => ({ ...anterior, username: limpio.toLowerCase() }));
  };

  // Sugerir username basado en primer nombre y apellido
  const sugerirNombreUsuario = () => {
    const f = datosFormulario.firstName.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const l = datosFormulario.lastName.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (!f && !l) return;
    const sugerido = `${f ? f.replace(/[^a-z0-9]/g, '') : ''}${l ? `.${l.replace(/[^a-z0-9]/g, '')}` : ''}`;
    establecerFormularioDatos((anterior) => ({ ...anterior, username: sugerido }));
    establecerErrorNombreUsuario(null);
  };

  const { firstName, lastName, username, roles } = datosFormulario;
  const nombre = firstName.trim();
  const apellido = lastName.trim();
  const cambioNombre = usuario === null || firstName !== (usuario.firstName ?? '');
  const cambioApellido = usuario === null || lastName !== (usuario.lastName ?? '');
  const cambioUsuario = username !== usuario?.username;
  const cambioRoles = !usuario || roles.length !== usuario.roles.length || roles.some(rol => !usuario.roles.includes(rol));

  function enviarFormulario(e: FormEvent) {
    e.preventDefault();
    if ((cambioNombre && nombre.length < 2) || (cambioApellido && apellido.length < 2)) {
      return establecerValidacion('El nombre y el apellido deben tener al menos 2 caracteres.');
    }
    if (cambioUsuario && !/^[a-z0-9._-]{3,30}$/.test(username)) return establecerValidacion('Revisa el nombre de usuario.');
    if (cambioRoles && !roles.length) return establecerValidacion('Debes asignar al menos un rol al usuario.');
    establecerValidacion(null);
    if (propiedades.modo === 'crear') {
      void propiedades.guardar({ firstName: nombre, lastName: apellido, username, roles });
      return;
    }
    void propiedades.guardar({
      firstName: cambioNombre ? nombre : undefined,
      lastName: cambioApellido ? apellido : undefined,
      username: cambioUsuario ? username : undefined,
      roles: cambioRoles ? roles : undefined,
    });
  }

  return (
    <ModalUsuario idTitulo="formulario-usuario-titulo">
      <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-4">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#7c5cff]/20 text-violet-200">
            <IconoTitulo className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h3 id="formulario-usuario-titulo" className="text-lg font-bold text-white">
              {usuario ? 'Editar usuario' : 'Registrar nuevo usuario'}
            </h3>
            {usuario && <p className="break-all text-sm text-slate-400">@{usuario.username}</p>}
          </div>
        </div>
        <button type="button" onClick={cerrar} disabled={guardando} className="text-slate-400 hover:text-white" aria-label="Cerrar">
          <X className="h-5 w-5" />
        </button>
      </div>

      <form onSubmit={enviarFormulario} className="space-y-4">
        <fieldset disabled={guardando} className="min-w-0 space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="usuario-nombre" className={claseEtiqueta}>
                Primer nombre <span className="text-[#F86A7B]">*</span>
              </label>
              <input
                type="text"
                id="usuario-nombre"
                required={cambioNombre}
                maxLength={50}
                value={datosFormulario.firstName}
                onChange={(e) => establecerFormularioDatos({ ...datosFormulario, firstName: e.target.value })}
                placeholder="ej. Carlos"
                className={`${claseCampo} border-white/10`}
              />
            </div>
            <div>
              <label htmlFor="usuario-apellido" className={claseEtiqueta}>
                Primer apellido <span className="text-[#F86A7B]">*</span>
              </label>
              <input
                type="text"
                id="usuario-apellido"
                required={cambioApellido}
                maxLength={50}
                value={datosFormulario.lastName}
                onChange={(e) => establecerFormularioDatos({ ...datosFormulario, lastName: e.target.value })}
                placeholder="ej. Pérez"
                className={`${claseCampo} border-white/10`}
              />
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
              <label htmlFor="usuario-login" className="block text-sm font-semibold text-slate-200">
                Nombre de usuario <span className="text-[#F86A7B]">*</span>
              </label>
              {(datosFormulario.firstName || datosFormulario.lastName) && (
                <button
                  type="button"
                  onClick={sugerirNombreUsuario}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-violet-200 transition hover:text-white"
                >
                  <Sparkles className="h-3 w-3" />
                  Sugerir
                </button>
              )}
            </div>
            <input
              type="text"
              id="usuario-login"
              aria-describedby="usuario-login-ayuda"
              required={cambioUsuario}
              minLength={cambioUsuario ? 3 : undefined}
              maxLength={30}
              value={datosFormulario.username}
              onChange={(e) => cambiarNombreUsuario(e.target.value)}
              placeholder="ej. carlos.perez (sin espacios)"
              className={`${claseCampo} ${errorNombreUsuario ? 'border-rose-400/60' : 'border-white/10'}`}
            />
            {errorNombreUsuario ? (
              <p id="usuario-login-ayuda" className="mt-1 flex items-center gap-1 text-xs text-rose-300">
                <AlertCircle className="h-3 w-3 shrink-0" />
                {errorNombreUsuario}
              </p>
            ) : (
              <p id="usuario-login-ayuda" className="mt-1 text-xs text-slate-400">
                Usa letras, números, puntos, guiones o guiones bajos.
              </p>
            )}
          </div>

          <fieldset>
            <legend className="mb-2 text-sm font-semibold text-slate-200">
              Roles asignados <span className="text-[#F86A7B]">*</span>
            </legend>
            <SelectorRoles seleccion={datosFormulario.roles} alCambiar={roles => establecerFormularioDatos(anterior => ({ ...anterior, roles }))} />
          </fieldset>
        </fieldset>

        {!usuario && (
          <div className="flex gap-2.5 rounded-xl border border-violet-400/20 bg-[#0b1220] p-3 text-xs text-slate-400">
            <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-violet-200" aria-hidden="true" />
            <div>
              <p className="mb-0.5 font-semibold text-slate-200">Contraseña temporal automática</p>
              Podrás copiarla después de crear la cuenta. El empleado deberá cambiarla al ingresar.
            </div>
          </div>
        )}
        {(validacion || error) && <p role="alert" className="text-sm text-rose-300">{validacion || error}</p>}
        <div className="flex items-center justify-end gap-2 border-t border-white/10 pt-3">
          <button type="button" onClick={cerrar} disabled={guardando} className="rounded-xl border border-white/10 px-4 py-2 text-sm font-bold text-slate-300 hover:bg-white/5">
            Cancelar
          </button>
          <button type="submit" disabled={guardando || !(cambioNombre || cambioApellido || cambioUsuario || cambioRoles)} className="rounded-xl bg-gradient-to-r from-[#a63d88] to-[#6845dc] px-4 py-2 text-sm font-bold text-white hover:brightness-110 disabled:opacity-50">
            {usuario
              ? (guardando ? 'Guardando...' : 'Guardar cambios')
              : (guardando ? 'Creando...' : 'Crear usuario')}
          </button>
        </div>
      </form>
    </ModalUsuario>
  );
}
