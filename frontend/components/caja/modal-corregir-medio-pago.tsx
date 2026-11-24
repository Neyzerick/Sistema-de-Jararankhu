import { useState } from 'react';
import { X } from 'lucide-react';
import { ImportesPorMedio, obtenerErrorSaldo, obtenerDistribucionImportes, validarDistribucionImportes, useDistribucionImportes } from './importes-por-medio';
import type { DistribucionImportes } from './importes-por-medio';
import type { PagoTurno } from './tipos-cobro';

interface PropiedadesModalCorregirMedioPago {
  pago: PagoTurno;
  efectivoDisponible: number;
  qrDisponible: number;
  corrigiendoMedioPago: boolean;
  error: string | null;
  alCerrar: () => void;
  alConfirmar: (distribucion: DistribucionImportes) => void;
}

export function ModalCorregirMedioPago({ pago, efectivoDisponible, qrDisponible, corrigiendoMedioPago, error, alCerrar, alConfirmar }: PropiedadesModalCorregirMedioPago) {
  const original = obtenerDistribucionImportes(pago);
  const { metodo, efectivo, qr, distribucion, cambiarMetodo, cambiarImporte } = useDistribucionImportes(original);
  const [errorValidacion, establecerErrorValidacion] = useState('');

  function confirmar(evento: React.FormEvent) {
    evento.preventDefault();
    const problema = validarDistribucionImportes(distribucion, original.amount) || obtenerErrorSaldo(efectivoDisponible, qrDisponible,
      distribucion.amountCash - original.amountCash, distribucion.amountQr - original.amountQr);
    establecerErrorValidacion(problema);
    if (!problema) alConfirmar(distribucion);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b1220]/80 p-4 backdrop-blur-sm">
      <div role="dialog" aria-modal="true" aria-labelledby="titulo-corregir-cobro"
        className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-white/10 bg-[#121a2e] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div>
            <h2 id="titulo-corregir-cobro" className="text-sm font-black text-white">Corregir cobro</h2>
            <p className="mt-0.5 text-[11px] text-slate-400">Importe registrado · Bs {original.amount.toFixed(2)}</p>
          </div>
          <button type="button" disabled={corrigiendoMedioPago} onClick={alCerrar}
            className="rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-white disabled:opacity-50" aria-label="Cerrar">
            <X className="size-4" />
          </button>
        </div>
        <form onSubmit={confirmar} className="space-y-4 p-5">
          <ImportesPorMedio metodo={metodo} efectivo={efectivo} qr={qr} efectivoDisponible={efectivoDisponible} qrDisponible={qrDisponible} minimo={0}
            total={distribucion.amount} totalEsperado={original.amount}
            alCambiarMedio={(valor) => { establecerErrorValidacion(''); cambiarMetodo(valor); }}
            alCambiarImporte={(medio, valor) => { establecerErrorValidacion(''); cambiarImporte(medio, valor); }} />
          <p className="text-[11px] text-slate-400">La validación de saldo toma en cuenta el cobro original.</p>
          {(errorValidacion || error) && <p role="alert" className="text-xs font-bold text-rose-300">{errorValidacion || error}</p>}
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={alCerrar} disabled={corrigiendoMedioPago}
              className="rounded-xl border border-white/10 py-2.5 text-xs font-bold text-slate-300">Cancelar</button>
            <button type="submit" disabled={corrigiendoMedioPago}
              className="rounded-xl bg-violet-600 py-2.5 text-xs font-bold text-white disabled:opacity-50">
              {corrigiendoMedioPago ? 'Guardando…' : 'Guardar corrección'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
