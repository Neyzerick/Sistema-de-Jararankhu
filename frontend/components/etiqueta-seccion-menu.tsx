import { Coffee, ShoppingCart, Sparkles } from 'lucide-react';
import { MENU_SECTIONS, type MenuSection } from '@/lib/catalogo';

export const SECCION_MENU = {
  CORTESIA: {
    Icon: Coffee,
    tone: 'border-[#F791C9]/30 bg-[#F791C9]/15 text-[#F791C9]',
    catalogTone: 'border-menu-cortesia/85 bg-menu-cortesia/15 text-menu-cortesia',
    muted: 'border-menu-cortesia/25 bg-menu-cortesia/7 text-menu-cortesia/25 hover:border-menu-cortesia/60 hover:bg-menu-cortesia/12',
  },
  YAPA: {
    Icon: Sparkles,
    tone: 'border-[#FCD303]/30 bg-[#FCD303]/15 text-[#FCD303]',
    catalogTone: 'border-menu-yapa/85 bg-menu-yapa/15 text-menu-yapa',
    muted: 'border-menu-yapa/25 bg-menu-yapa/7 text-menu-yapa/25 hover:border-menu-yapa/60 hover:bg-menu-yapa/12',
  },
  ADICIONAL: {
    Icon: ShoppingCart,
    tone: 'border-[#8DA0FB]/30 bg-[#8DA0FB]/15 text-[#8DA0FB]',
    catalogTone: 'border-menu-adicional/85 bg-menu-adicional/15 text-menu-adicional',
    muted: 'border-menu-adicional/25 bg-menu-adicional/7 text-menu-adicional/25 hover:border-menu-adicional/60 hover:bg-menu-adicional/12',
  },
};

export function EtiquetaSeccionMenu({ section }: { section: MenuSection }) {
  const { Icon, tone } = SECCION_MENU[section];
  return (
    <span className={`inline-flex w-fit items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-bold ${tone}`}>
      <Icon aria-hidden="true" className="h-3.5 w-3.5" />
      {MENU_SECTIONS[section].label}
    </span>
  );
}
