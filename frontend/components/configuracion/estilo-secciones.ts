import { ChefHat, HandPlatter, type LucideIcon } from 'lucide-react';
import type { Destination } from '@/lib/catalogo';

export const DESTINATION_STYLE = {
  COCINA: {
    Icon: ChefHat,
    tone: 'border-white/45 bg-white/15 text-white',
    muted: 'border-white/20 bg-white/5 text-white/65',
  },
  ENTREGA_DIRECTA: {
    Icon: HandPlatter,
    tone: 'border-slate-200/70 bg-slate-200 text-black',
    muted: 'border-slate-500/75 bg-slate-500 text-black',
  },
} satisfies Record<Destination, { Icon: LucideIcon; tone: string; muted: string }>;
