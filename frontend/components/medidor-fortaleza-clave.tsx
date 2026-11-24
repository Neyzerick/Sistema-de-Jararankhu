'use client';

import React from 'react';
import { Check, Circle } from 'lucide-react';
import { ResultadoFortalezaClave } from '@/lib/validador-clave';

interface PropiedadesMedidorFortalezaClave {
  resultado: ResultadoFortalezaClave;
  clave?: string;
}

export function MedidorFortalezaClave({ resultado, clave }: PropiedadesMedidorFortalezaClave) {
  if (!clave) {
    return null;
  }

  const { nivel, puntuacion, cumpleLongitudMinima, cumpleLongitudFuerte, tieneMinusculas, tieneMayusculas, tieneNumero, tieneSimbolo, contieneSecuenciaObvia } = resultado;

  const configNivel = {
    débil: {
      etiqueta: 'Débil',
      colorTexto: 'text-[#fda4af]',
      colorFondo: 'bg-[#fb7185]',
      fondoInsignia: 'bg-[#F86A7B]/15 text-[#fda4af] border-[#fb7185]/35',
    },
    intermedio: {
      etiqueta: 'Intermedio',
      colorTexto: 'text-[#fcd34d]',
      colorFondo: 'bg-[#fbbf24]',
      fondoInsignia: 'bg-[#EBB744]/15 text-[#fcd34d] border-[#fbbf24]/35',
    },
    fuerte: {
      etiqueta: 'Fuerte',
      colorTexto: 'text-[#6ee7b7]',
      colorFondo: 'bg-[#34d399]',
      fondoInsignia: 'bg-[#058148]/20 text-[#6ee7b7] border-[#34d399]/35',
    },
  }[nivel];

  return (
    <div className="space-y-2.5 rounded-xl border border-white/10 bg-[#0b1220] p-3.5 text-xs text-slate-400">
      {/* Nivel y Barra de Progreso */}
      <div className="flex items-center justify-between">
        <span className="font-semibold text-slate-300">Seguridad de la contraseña:</span>
        <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider ${configNivel.fondoInsignia}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${configNivel.colorFondo}`} />
          {configNivel.etiqueta}
        </span>
      </div>

      {/* Barra de 3 segmentos */}
      <div className="grid grid-cols-3 gap-1.5">
        <div
          className={`h-2 rounded-full transition-all duration-300 ${puntuacion >= 1 ? configNivel.colorFondo : 'bg-white/10'
            }`}
        />
        <div
          className={`h-2 rounded-full transition-all duration-300 ${puntuacion >= 2 ? configNivel.colorFondo : 'bg-white/10'
            }`}
        />
        <div
          className={`h-2 rounded-full transition-all duration-300 ${puntuacion >= 3 ? configNivel.colorFondo : 'bg-white/10'
            }`}
        />
      </div>

      {/* Lista de Criterios NIST / OWASP */}
      <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 pt-1 text-[11px] sm:grid-cols-2">
        {(
          [
            { ok: cumpleLongitudMinima, label: ' 8+ caracteres' },
            { ok: cumpleLongitudFuerte, label: '12+ caracteres' },
            { ok: tieneMinusculas, label: 'Minúsculas' },
            { ok: tieneMayusculas, label: 'Mayúsculas' },
            { ok: tieneNumero, label: 'Números' },
            { ok: tieneSimbolo, label: 'Símbolos' },
          ] as const
        ).map(({ ok, label: etiqueta }) => (
          <div key={etiqueta} className="flex items-center gap-2">
            <span
              className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full ${ok ? 'bg-[#058148]/25 text-[#6ee7b7]' : 'bg-white/10 text-slate-500'
                }`}
            >
              {ok ? <Check className="h-3 w-3" strokeWidth={3} /> : <Circle className="h-2 w-2" />}
            </span>
            <span className={ok ? 'font-semibold text-slate-200' : 'text-slate-500'}>{etiqueta}</span>
          </div>
        ))}
      </div>

      {contieneSecuenciaObvia && (
        <div className="mt-1 rounded-lg border border-[#fbbf24]/35 bg-[#EBB744]/15 p-2 text-[11px] text-[#fcd34d]">
          Se detectó una secuencia común o repetida. Cámbiala para mejorar la seguridad.
        </div>
      )}
    </div>
  );
}
