'use client';

import React from 'react';
import { Check, Circle } from 'lucide-react';
import { PasswordStrengthResult } from '@/lib/password-validator';

interface PasswordStrengthMeterProps {
  result: PasswordStrengthResult;
  password?: string;
}

export function PasswordStrengthMeter({ result, password }: PasswordStrengthMeterProps) {
  if (!password) {
    return null;
  }

  const { level, score, hasMinLength, isStrongLength, hasLower, hasUpper, hasNumber, hasSymbol, hasObviousSequence } = result;

  const levelConfig = {
    débil: {
      label: 'Débil',
      colorText: 'text-[#fda4af]',
      colorBg: 'bg-[#fb7185]',
      badgeBg: 'bg-[#F86A7B]/15 text-[#fda4af] border-[#fb7185]/35',
      desc: 'No cumple con las pautas mínimas de seguridad (menos de 8 caracteres o solo 1 tipo de carácter).',
    },
    intermedio: {
      label: 'Intermedio',
      colorText: 'text-[#fcd34d]',
      colorBg: 'bg-[#fbbf24]',
      badgeBg: 'bg-[#EBB744]/15 text-[#fcd34d] border-[#fbbf24]/35',
      desc: 'Cumple el estándar mínimo aceptable (8-11 caracteres combinando varios tipos).',
    },
    fuerte: {
      label: 'Fuerte',
      colorText: 'text-[#6ee7b7]',
      colorBg: 'bg-[#34d399]',
      badgeBg: 'bg-[#058148]/20 text-[#6ee7b7] border-[#34d399]/35',
      desc: 'Excelente seguridad según OWASP y NIST (12+ caracteres, 4 tipos de caracteres sin secuencias obvias).',
    },
  }[level];

  return (
    <div className="space-y-2.5 rounded-xl border border-white/10 bg-[#0b1220] p-3.5 text-xs text-slate-400">
      {/* Nivel y Barra de Progreso */}
      <div className="flex items-center justify-between">
        <span className="font-semibold text-slate-300">Seguridad de la contraseña:</span>
        <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider ${levelConfig.badgeBg}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${levelConfig.colorBg}`} />
          {levelConfig.label}
        </span>
      </div>

      {/* Barra de 3 segmentos */}
      <div className="grid grid-cols-3 gap-1.5">
        <div
          className={`h-2 rounded-full transition-all duration-300 ${
            score >= 1 ? levelConfig.colorBg : 'bg-white/10'
          }`}
        />
        <div
          className={`h-2 rounded-full transition-all duration-300 ${
            score >= 2 ? levelConfig.colorBg : 'bg-white/10'
          }`}
        />
        <div
          className={`h-2 rounded-full transition-all duration-300 ${
            score >= 3 ? levelConfig.colorBg : 'bg-white/10'
          }`}
        />
      </div>

      <p className="text-[11px] leading-relaxed text-slate-500">
        {levelConfig.desc}
      </p>

      {/* Lista de Criterios NIST / OWASP */}
      <div className="grid grid-cols-1 gap-x-4 gap-y-1.5 pt-1 text-[11px] sm:grid-cols-2">
        {(
          [
            { ok: hasMinLength, label: 'Mínimo 8 caracteres' },
            { ok: isStrongLength, label: '12+ caracteres (Fuerte)' },
            { ok: hasLower, label: 'Minúsculas (a-z)' },
            { ok: hasUpper, label: 'Mayúsculas (A-Z)' },
            { ok: hasNumber, label: 'Números (0-9)' },
            { ok: hasSymbol, label: 'Símbolos (!@#$...)' },
          ] as const
        ).map(({ ok, label }) => (
          <div key={label} className="flex items-center gap-2">
            <span
              className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full ${
                ok ? 'bg-[#058148]/25 text-[#6ee7b7]' : 'bg-white/10 text-slate-500'
              }`}
            >
              {ok ? <Check className="h-3 w-3" strokeWidth={3} /> : <Circle className="h-2 w-2" />}
            </span>
            <span className={ok ? 'font-semibold text-slate-200' : 'text-slate-500'}>{label}</span>
          </div>
        ))}
      </div>

      {hasObviousSequence && (
        <div className="mt-1 rounded-lg border border-[#fbbf24]/35 bg-[#EBB744]/15 p-2 text-[11px] text-[#fcd34d]">
          Se detectó una secuencia común o repetida (ej. 1234, abcd). Cámbiala para mejorar la seguridad.
        </div>
      )}
    </div>
  );
}
