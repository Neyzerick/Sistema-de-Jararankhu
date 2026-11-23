import type { LucideIcon } from 'lucide-react';
import { SECCION_MENU } from '@/components/etiqueta-seccion-menu';
import { DESTINATIONS, MENU_SECTIONS, menuSections, type Destination, type MenuProduct } from '@/lib/catalogo';
import { DESTINATION_STYLE } from './estilo-secciones';
import { catalogIconButton } from './presentacion-producto';

type Sections = Pick<MenuProduct, 'isComplimentary' | 'isAdditional' | 'isYapa'>;
type SectionFlag = keyof Sections;

function OpcionProducto({ label, style, active, disabled, onSelect }: {
  label: string;
  style: { Icon: LucideIcon; tone: string; catalogTone?: string; muted: string };
  active: boolean;
  disabled?: boolean;
  onSelect?: () => void;
}) {
  const { Icon, tone, catalogTone, muted } = style;
  const selectedTone = catalogTone ?? tone;
  const content = <Icon aria-hidden="true" className="size-4" />;

  if (!onSelect) {
    return active && (
      <span title={label} role="img" aria-label={label} className={`${catalogIconButton} ${selectedTone}`}>
        {content}
      </span>
    );
  }

  return (
    <button type="button" title={label} aria-label={label} aria-pressed={active}
      disabled={disabled} onClick={onSelect}
      className={`${catalogIconButton} transition hover:brightness-125 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-300 disabled:cursor-wait ${active ? selectedTone : muted}`}>
      {content}
    </button>
  );
}

export function TiposProducto({ sections, onToggle, disabled }: {
  sections: Sections;
  onToggle?: (flag: SectionFlag, active: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <div role="group" aria-label="Tipo" className="flex w-max items-center justify-center gap-1">
      {menuSections.map((section) => {
        const { flag, label } = MENU_SECTIONS[section];
        return (
          <OpcionProducto key={section} label={label} style={SECCION_MENU[section]} active={sections[flag]}
            disabled={disabled} onSelect={onToggle && (() => onToggle(flag, !sections[flag]))} />
        );
      })}
    </div>
  );
}

export function DestinoProducto({ destination, onChange, disabled }: {
  destination: Destination;
  onChange?: (value: Destination) => void;
  disabled?: boolean;
}) {
  return (
    <div role="group" aria-label="Destino" className="flex w-max items-center justify-center gap-1">
      {(Object.keys(DESTINATIONS) as Destination[]).map((value) => (
        <OpcionProducto key={value} label={DESTINATIONS[value]} style={DESTINATION_STYLE[value]}
          active={destination === value} disabled={disabled}
          onSelect={onChange && (() => onChange(value))} />
      ))}
    </div>
  );
}
