import { ChefHat, HandPlatter, type LucideIcon } from 'lucide-react';
import type { Destino } from '@/lib/catalogo';

export const ESTILO_DESTINO = {
  COCINA: {
    Icono: ChefHat,
    tono: 'border-white/45 bg-white/15 text-white',
    atenuado: 'border-white/20 bg-white/5 text-white/65',
  },
  ENTREGA_DIRECTA: {
    Icono: HandPlatter,
    tono: 'border-slate-200/70 bg-slate-200 text-black',
    atenuado: 'border-slate-500/75 bg-slate-500 text-black',
  },
} satisfies Record<Destino, { Icono: LucideIcon; tono: string; atenuado: string }>;
