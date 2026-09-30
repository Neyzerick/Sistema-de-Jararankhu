'use client';

import React from 'react';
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
      colorText: 'text-rose-600',
      colorBg: 'bg-rose-500',
      badgeBg: 'bg-rose-50 text-rose-700 border-rose-200',
      desc: 'No cumple con las pautas mínimas de seguridad (menos de 8 caracteres o solo 1 tipo de carácter).',
    },
    intermedio: {
      label: 'Intermedio',
      colorText: 'text-amber-600',
      colorBg: 'bg-amber-500',
      badgeBg: 'bg-amber-50 text-amber-700 border-amber-200',
      desc: 'Cumple el estándar mínimo aceptable (8-11 caracteres combinando varios tipos).',
    },
    fuerte: {
      label: 'Fuerte',
      colorText: 'text-emerald-600',
      colorBg: 'bg-emerald-500',
      badgeBg: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      desc: 'Excelente seguridad según OWASP y NIST (12+ caracteres, 4 tipos de caracteres sin secuencias obvias).',
    },
  }[level];

  return (
    <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs text-slate-600">
      {/* Nivel y Barra de Progreso */}
      <div className="flex items-center justify-between">
        <span className="font-semibold text-slate-700">Seguridad de la contraseña:</span>
        <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider ${levelConfig.badgeBg}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${levelConfig.colorBg}`} />
          {levelConfig.label}
        </span>
      </div>

      {/* Barra de 3 segmentos */}
      <div className="grid grid-cols-3 gap-1.5">
        <div
          className={`h-2 rounded-full transition-all duration-300 ${
            score >= 1 ? levelConfig.colorBg : 'bg-slate-200'
          }`}
        />
        <div
          className={`h-2 rounded-full transition-all duration-300 ${
            score >= 2 ? levelConfig.colorBg : 'bg-slate-200'
          }`}
        />
        <div
          className={`h-2 rounded-full transition-all duration-300 ${
            score >= 3 ? levelConfig.colorBg : 'bg-slate-200'
          }`}
        />
      </div>

      <p className="text-[11px] leading-relaxed text-slate-500">
        {levelConfig.desc}
      </p>

      {/* Lista de Criterios NIST / OWASP */}
      <div className="grid grid-cols-2 gap-x-2 gap-y-1 pt-1 text-[11px]">
        <div className="flex items-center gap-1.5">
          <span className={hasMinLength ? 'text-emerald-600 font-bold' : 'text-slate-400'}>
            {hasMinLength ? '✓' : '○'}
          </span>
          <span className={hasMinLength ? 'text-slate-700' : 'text-slate-400'}>
            Mínimo 8 caracteres
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <span className={isStrongLength ? 'text-emerald-600 font-bold' : 'text-slate-400'}>
            {isStrongLength ? '✓' : '○'}
          </span>
          <span className={isStrongLength ? 'text-slate-700' : 'text-slate-400'}>
            12+ caracteres (Fuerte)
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <span className={hasLower ? 'text-emerald-600 font-bold' : 'text-slate-400'}>
            {hasLower ? '✓' : '○'}
          </span>
          <span className={hasLower ? 'text-slate-700' : 'text-slate-400'}>
            Minúsculas (a-z)
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <span className={hasUpper ? 'text-emerald-600 font-bold' : 'text-slate-400'}>
            {hasUpper ? '✓' : '○'}
          </span>
          <span className={hasUpper ? 'text-slate-700' : 'text-slate-400'}>
            Mayúsculas (A-Z)
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <span className={hasNumber ? 'text-emerald-600 font-bold' : 'text-slate-400'}>
            {hasNumber ? '✓' : '○'}
          </span>
          <span className={hasNumber ? 'text-slate-700' : 'text-slate-400'}>
            Números (0-9)
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <span className={hasSymbol ? 'text-emerald-600 font-bold' : 'text-slate-400'}>
            {hasSymbol ? '✓' : '○'}
          </span>
          <span className={hasSymbol ? 'text-slate-700' : 'text-slate-400'}>
            Símbolos (!@#$...)
          </span>
        </div>
      </div>

      {hasObviousSequence && (
        <div className="mt-1 rounded-lg border border-amber-300 bg-amber-50 p-2 text-[11px] text-amber-800">
          Se detectó una secuencia común o repetida (ej. 1234, abcd). Cámbiala para mejorar la seguridad.
        </div>
      )}
    </div>
  );
}
