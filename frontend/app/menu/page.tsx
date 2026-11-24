import type { Metadata } from 'next';
import { MenuPublico } from '@/components/menu-publico';

export const metadata: Metadata = {
  title: 'Menú | Jararankhu Anticafé',
  description: 'Menú de productos de Jararankhu Anticafé.',
};

export default function PaginaMenu() {
  return <MenuPublico />;
}
