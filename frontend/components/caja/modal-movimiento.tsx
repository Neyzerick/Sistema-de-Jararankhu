'use client';

import React, { useState } from 'react';
import { ArrowDownRight, ArrowUpRight, X } from 'lucide-react';
import { obtenerMensajeError } from '@/lib/errores';
import { ImportesPorMedio, obtenerErrorSaldo, obtenerDistribucionImportes, validarDistribucionImportes, useDistribucionImportes } from './importes-por-medio';
import type { MedioPago } from './importes-por-medio';

export interface MovimientoEditable {
  id: string;
  type: 'INGRESO' | 'EGRESO';
  method?: MedioPago;
  amountCash?: number | null;
  amountQr?: number | null;
  amount: number;
  reason: string;
}

interface PropiedadesModalMovimiento {
  idTurno: string;
  efectivoDisponible: number;
  qrDisponible: number;
  alCerrar: () => void;
  alCompletar: () => void;
  consultarApi: <T = unknown>(rutaApi: string, opciones?: RequestInit) => Promise<T>;
  movimientoParaEditar?: MovimientoEditable | null;
}

export function ModalMovimiento({
  idTurno,
  efectivoDisponible,
  qrDisponible,
  alCerrar,
  alCompletar,
  consultarApi,
  movimientoParaEditar = null,
}: PropiedadesModalMovimiento) {
  const original = obtenerDistribucionImportes(movimientoParaEditar ?? { amount: 0 });
  const [tipo, establecerTipo] = useState<'EGRESO' | 'INGRESO'>(movimientoParaEditar?.type ?? 'EGRESO');
  const { metodo, efectivo, qr, distribucion, cambiarMetodo, cambiarImporte } =
    useDistribucionImportes(movimientoParaEditar ? original : undefined);
  const [motivo, establecerMotivo] = useState(movimientoParaEditar?.reason ?? '');
  const [enviandoFormulario, establecerEnviandoFormulario] = useState(false);
  const [error, establecerError] = useState<string | null>(null);

  const enEdicion = Boolean(movimientoParaEditar);
  const direccion = tipo === 'EGRESO' ? -1 : 1;

  const confirmarFormulario = async (e: React.FormEvent) => {
    e.preventDefault();
    establecerError(null);

    if (!Number.isFinite(distribucion.amount) || distribucion.amount <= 0) {
      establecerError('Por favor ingresa un monto válido mayor a 0');
      return;
    }

    if (!enEdicion && !motivo.trim()) {
      establecerError('El concepto o motivo del movimiento es obligatorio');
      return;
    }

    const errorValidacion = validarDistribucionImportes(distribucion, enEdicion ? original.amount : undefined) || obtenerErrorSaldo(efectivoDisponible, qrDisponible,
      direccion * (distribucion.amountCash - original.amountCash), direccion * (distribucion.amountQr - original.amountQr));
    if (errorValidacion) {
      establecerError(errorValidacion);
      return;
    }

    try {
      establecerEnviandoFormulario(true);
      await consultarApi(
        enEdicion
          ? `/cash/${idTurno}/movements/${movimientoParaEditar!.id}`
          : `/cash/${idTurno}/movements`,
        {
          method: enEdicion ? 'PATCH' : 'POST',
          body: JSON.stringify({
            ...distribucion,
            ...(!enEdicion ? { type: tipo, reason: motivo.trim() } : {}),
          }),
        },
      );
      alCompletar();
      alCerrar();
    } catch (errorCapturado) {
      establecerError(obtenerMensajeError(errorCapturado, enEdicion ? 'Error al corregir el movimiento' : 'Error al registrar el movimiento'));
    } finally {
      establecerEnviandoFormulario(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b1220]/70 backdrop-blur-sm p-4 animate-fade-in">
      <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-white/10 bg-[#121a2e] p-6 text-slate-100 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div>
            <h3 className="flex items-center gap-2 text-lg font-black text-white">
              {tipo === 'EGRESO' ? (
                <>
                  <ArrowUpRight className="h-5 w-5 text-[#fda4af]" />
                  {enEdicion ? 'Corregir Gasto / Egreso' : 'Registrar Gasto / Egreso'}
                </>
              ) : (
                <>
                  <ArrowDownRight className="h-5 w-5 text-[#6ee7b7]" />
                  {enEdicion ? 'Corregir Ingreso Extra' : 'Registrar Ingreso Extra'}
                </>
              )}
            </h3>
            <p className="text-xs text-slate-400">
              {enEdicion
                ? 'Corrige monto o medio mientras el turno siga abierto.'
                : 'Registro de ingresos y egresos durante el turno'}
            </p>
          </div>
          <button
            onClick={alCerrar}
            className="rounded-lg p-1 text-lg text-slate-400 transition hover:bg-white/8 hover:text-white"
            aria-label="Cerrar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-[#fb7185]/35 bg-[#F86A7B]/10 p-3 text-xs font-bold text-[#fda4af]">
            {error}
          </div>
        )}

        <form onSubmit={confirmarFormulario} className="mt-4 space-y-4">
          {/* Selector de Tipo */}
          {!enEdicion ? <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-300">
              Tipo de Movimiento
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => establecerTipo('EGRESO')}
                className={`py-2 text-xs font-black rounded-xl border transition ${
                  tipo === 'EGRESO'
                    ? 'bg-[#F86A7B]/15 border-[#fb7185]/50 text-[#fda4af] shadow-sm'
                    : 'bg-[#0b1220] border-white/10 text-slate-400 hover:bg-white/5'
                }`}
              >
                (-) Gasto / Egreso
              </button>
              <button
                type="button"
                onClick={() => establecerTipo('INGRESO')}
                className={`py-2 text-xs font-black rounded-xl border transition ${
                  tipo === 'INGRESO'
                    ? 'bg-[#058148]/20 border-[#34d399]/50 text-[#6ee7b7] shadow-sm'
                    : 'bg-[#0b1220] border-white/10 text-slate-400 hover:bg-white/5'
                }`}
              >
                (+) Ingreso Extra
              </button>
            </div>
          </div> : (
            <div className="rounded-xl border border-white/10 bg-[#0b1220] px-3 py-2.5 text-xs text-slate-300">
              Tipo: <strong className={tipo === 'EGRESO' ? 'text-[#fda4af]' : 'text-[#6ee7b7]'}>{tipo}</strong>
              <span className="ml-2 text-slate-500">El tipo no se modifica en una corrección.</span>
            </div>
          )}

          <ImportesPorMedio
            metodo={metodo} efectivo={efectivo} qr={qr} efectivoDisponible={efectivoDisponible} qrDisponible={qrDisponible} minimo={0.01}
            total={distribucion.amount} totalEsperado={enEdicion ? original.amount : undefined}
            alCambiarMedio={(valor) => { establecerError(null); cambiarMetodo(valor); }}
            alCambiarImporte={(medio, valor) => { establecerError(null); cambiarImporte(medio, valor); }}
          />
          {enEdicion && <p className="text-[11px] text-slate-400">La validación de saldo toma en cuenta el movimiento original.</p>}

          {/* Motivo / Concepto */}
          {!enEdicion ? <div>
            <label className="mb-1 block text-xs font-bold text-slate-300">
              Concepto / Motivo *
            </label>
            <input
              type="text"
              required
              value={motivo}
              onChange={(e) => establecerMotivo(e.target.value)}
              placeholder="Ej. Compra de azúcar, insumos de limpieza, cambio..."
              className="w-full rounded-xl border border-white/10 bg-[#0b1220] px-3 py-2 text-xs text-white outline-none placeholder:text-slate-500 focus:border-[#7c5cff] focus:ring-2 focus:ring-[#7c5cff]/25"
            />
          </div> : (
            <div className="rounded-xl border border-white/10 bg-[#0b1220] px-3 py-2.5 text-xs text-slate-300">
              <span className="block text-[10px] font-black uppercase tracking-wider text-slate-500">Concepto sin modificar</span>
              <span className="mt-1 block font-bold text-white">{motivo}</span>
            </div>
          )}

          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={alCerrar}
              className="w-1/2 rounded-xl border border-white/10 py-2.5 text-xs font-bold text-slate-300 transition hover:bg-white/5"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={enviandoFormulario}
              className="w-1/2 rounded-xl bg-gradient-to-r from-[#C659A2] to-[#7c5cff] py-2.5 text-xs font-black text-white transition hover:brightness-110 disabled:opacity-50"
            >
              {enviandoFormulario ? 'Guardando...' : enEdicion ? 'Guardar corrección' : 'Registrar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
