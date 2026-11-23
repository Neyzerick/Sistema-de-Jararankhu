import type { LucideIcon } from 'lucide-react';

interface OpcionFiltro<Value extends string> {
  value: Value;
  label: string;
  Icon?: LucideIcon;
  tone?: string;
}

export function OpcionesFiltro<Value extends string>({ label, value, options, onChange, expandir = false }: {
  label: string;
  value: Value;
  options: OpcionFiltro<Value>[];
  onChange: (value: Value) => void;
  expandir?: boolean;
}) {
  return (
    <div role="group" aria-label={label}
      className="flex min-w-0 flex-wrap items-center gap-1 rounded-xl border border-white/10 bg-[#09101c] p-1 text-xs">
      {options.map(({ value: option, label, Icon, tone }) => (
        <button key={option} type="button" aria-pressed={value === option} onClick={() => onChange(option)}
          className={`inline-flex min-h-8 items-center gap-1.5 rounded-lg border px-2 py-1 font-bold transition-colors ${expandir ? 'grow justify-center' : ''} ${value === option
            ? tone ?? 'border-violet-400/50 bg-violet-500/35 text-white'
            : 'border-transparent text-slate-400 hover:bg-white/5 hover:text-white'}`}>
          {Icon && <Icon aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />} {label}
        </button>
      ))}
    </div>
  );
}
