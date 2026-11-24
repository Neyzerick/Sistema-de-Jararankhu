import { Sparkles, X, AlertCircle } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { AltaUsuario } from './tipos-usuario';
import { ModalUsuario } from './modal-usuario';
import { SelectorRoles } from './selector-roles';

interface PropiedadesFormularioUsuario {
  guardando: boolean;
  error: string | null;
  cerrar: () => void;
  crear: (datos: AltaUsuario) => Promise<void>;
}

export function FormularioUsuario({ guardando, error, cerrar, crear }: PropiedadesFormularioUsuario) {
  const [datosFormulario, establecerFormularioDatos] = useState<AltaUsuario>({ firstName: '', lastName: '', username: '', roles: [] });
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

  function crearUsuario(e: FormEvent) {
    e.preventDefault();
    const nombre = datosFormulario.firstName.trim();
    const apellido = datosFormulario.lastName.trim();
    if (!nombre || !apellido) return establecerValidacion('El nombre y apellido son obligatorios.');
    if (!/^[a-z0-9._-]{3,30}$/.test(datosFormulario.username)) return establecerValidacion('Revisa el nombre de usuario.');
    if (!datosFormulario.roles.length) return establecerValidacion('Debes asignar al menos un rol al usuario.');
    establecerValidacion(null);
    void crear({ ...datosFormulario, firstName: nombre, lastName: apellido });
  }

  return (
    <ModalUsuario idTitulo="create-user-title">
      <div className="flex items-center justify-between border-b border-white/10 pb-3">
        <div>
          <h3 id="create-user-title" className="text-lg font-extrabold text-white">Registrar nuevo usuario</h3>
          <p className="mt-0.5 text-xs text-slate-400">
            Se generará automáticamente una contraseña temporal de un solo uso.
          </p>
        </div>
        <button type="button" onClick={cerrar} disabled={guardando} className="text-slate-400 hover:text-white" aria-label="Cerrar">
          <X className="h-5 w-5" />
        </button>
      </div>

      <form onSubmit={crearUsuario} className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-300">
              Primer Nombre <span className="text-[#F86A7B]">*</span>
            </label>
            <input
              type="text"
              required
              value={datosFormulario.firstName}
              onChange={(e) => establecerFormularioDatos({ ...datosFormulario, firstName: e.target.value })}
              placeholder="ej. Carlos"
              className="w-full rounded-xl border border-white/10 bg-[#0b1220] px-3.5 py-2.5 text-sm text-white outline-none placeholder:text-slate-500 focus:border-[#7c5cff] focus:ring-2 focus:ring-[#7c5cff]/25"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-300">
              Primer Apellido <span className="text-[#F86A7B]">*</span>
            </label>
            <input
              type="text"
              required
              value={datosFormulario.lastName}
              onChange={(e) => establecerFormularioDatos({ ...datosFormulario, lastName: e.target.value })}
              placeholder="ej. Pérez"
              className="w-full rounded-xl border border-white/10 bg-[#0b1220] px-3.5 py-2.5 text-sm text-white outline-none placeholder:text-slate-500 focus:border-[#7c5cff] focus:ring-2 focus:ring-[#7c5cff]/25"
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="block text-xs font-semibold text-slate-300">
              Nombre de Usuario (Login) <span className="text-[#F86A7B]">*</span>
            </label>
            {(datosFormulario.firstName || datosFormulario.lastName) && (
              <button
                type="button"
                onClick={sugerirNombreUsuario}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#c4b5fd] hover:text-white transition"
              >
                <Sparkles className="h-3 w-3" />
                Sugerir
              </button>
            )}
          </div>
          <input
            type="text"
            required
            minLength={3}
            maxLength={30}
            value={datosFormulario.username}
            onChange={(e) => cambiarNombreUsuario(e.target.value)}
            placeholder="ej. carlos.perez (sin espacios)"
            className={`w-full rounded-xl border bg-[#0b1220] px-3.5 py-2.5 font-mono text-sm text-white outline-none placeholder:text-slate-500 focus:ring-2 ${
              errorNombreUsuario
                ? 'border-[#fb7185]/60 focus:border-[#fb7185] focus:ring-[#fb7185]/20'
                : 'border-white/10 focus:border-[#7c5cff] focus:ring-[#7c5cff]/25'
            }`}
          />
          {errorNombreUsuario ? (
            <p className="mt-1 flex items-center gap-1 text-[11px] text-[#fda4af]">
              <AlertCircle className="h-3 w-3 shrink-0" />
              {errorNombreUsuario}
            </p>
          ) : (
            <p className="mt-1 text-[11px] text-slate-500">
              Una sola palabra sin espacios. Solo letras, números, puntos o guiones.
            </p>
          )}
        </div>

        <div>
          <label className="mb-2 block text-xs font-semibold text-slate-300">
            Roles asignados <span className="text-[#F86A7B]">*</span>
          </label>
          <SelectorRoles compacto seleccion={datosFormulario.roles} alCambiar={roles => establecerFormularioDatos(anterior => ({ ...anterior, roles }))} />
        </div>

        <div className="rounded-xl border border-white/5 bg-[#0b1220]/60 p-3 text-[11px] text-slate-400">
          <p className="font-semibold text-slate-300 mb-0.5">🔑 Contraseña Temporal Automática</p>
          El sistema generará una contraseña aleatoria y segura. Podrás verla y copiarla inmediatamente para entregársela al empleado.
        </div>
        {(validacion || error) && <p role="alert" className="text-sm text-rose-300">{validacion || error}</p>}
        <div className="flex items-center justify-end gap-2 border-t border-white/10 pt-3">
          <button type="button" onClick={cerrar} disabled={guardando} className="rounded-xl border border-white/10 px-4 py-2 text-sm font-bold text-slate-300 hover:bg-white/5">
            Cancelar
          </button>
          <button type="submit" disabled={guardando} className="rounded-xl bg-gradient-to-r from-[#C659A2] to-[#7c5cff] px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
            {guardando ? 'Creando...' : 'Crear usuario'}
          </button>
        </div>
      </form>
    </ModalUsuario>
  );
}
