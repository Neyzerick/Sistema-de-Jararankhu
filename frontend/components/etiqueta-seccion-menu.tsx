import { Coffee, ShoppingCart, Sparkles } from 'lucide-react';
import { SECCIONES_MENU, type SeccionMenu } from '@/lib/catalogo';

export const ESTILOS_SECCION_MENU = {
  CORTESIA: {
    Icono: Coffee,
    tono: 'border-[#F791C9]/30 bg-[#F791C9]/15 text-[#F791C9]',
    tonoCatalogo: 'border-menu-cortesia/85 bg-menu-cortesia/15 text-menu-cortesia',
    atenuado: 'border-menu-cortesia/25 bg-menu-cortesia/7 text-menu-cortesia/25 hover:border-menu-cortesia/60 hover:bg-menu-cortesia/12',
  },
  YAPA: {
    Icono: Sparkles,
    tono: 'border-[#FCD303]/30 bg-[#FCD303]/15 text-[#FCD303]',
    tonoCatalogo: 'border-menu-yapa/85 bg-menu-yapa/15 text-menu-yapa',
    atenuado: 'border-menu-yapa/25 bg-menu-yapa/7 text-menu-yapa/25 hover:border-menu-yapa/60 hover:bg-menu-yapa/12',
  },
  ADICIONAL: {
    Icono: ShoppingCart,
    tono: 'border-[#8DA0FB]/30 bg-[#8DA0FB]/15 text-[#8DA0FB]',
    tonoCatalogo: 'border-menu-adicional/85 bg-menu-adicional/15 text-menu-adicional',
    atenuado: 'border-menu-adicional/25 bg-menu-adicional/7 text-menu-adicional/25 hover:border-menu-adicional/60 hover:bg-menu-adicional/12',
  },
};

export function EtiquetaSeccionMenu({ seccion }: { seccion: SeccionMenu }) {
  const { Icono: IconoComponente, tono } = ESTILOS_SECCION_MENU[seccion];
  return (
    <span className={`inline-flex w-fit items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-bold ${tono}`}>
      <IconoComponente aria-hidden="true" className="h-3.5 w-3.5" />
      {SECCIONES_MENU[seccion].etiqueta}
    </span>
  );
}
