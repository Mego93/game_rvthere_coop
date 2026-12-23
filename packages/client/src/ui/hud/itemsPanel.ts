import type { ItemKind } from '@lodgy/shared';
import { el, markup, type Writer } from './dom';
import type { HudModel } from './hudModel';
import { SILHOUETTES } from './silhouettes';

const NAMES: Readonly<Record<ItemKind, string>> = { jerrycan: 'Jerrycan', toolbox: 'Toolbox', healthKit: 'Health kit', tajine: 'Tajine', treedent: 'Treedent', fromageBlanc: 'Fromage blanc', kokeZero: 'Koke Zero', ammo: 'Ammo', gun: 'Handgun' };

// The belt at the right edge: the handgun, then the three slots; the one in use is larger and named.
export function createItemsPanel(parent: HTMLElement, write: Writer) {
  const root = el('div', parent, 'hud-slots');
  const rows = [0, 1, 2, 3].map((index) => {
    const node = el('div', root, undefined, index === 0 ? 'item gun' : 'item slot');
    const body = el('div', node);
    const picture = el('div', body, undefined, 'picture');
    const label = el('div', body, undefined, 'label');
    el('span', node, undefined, 'key').textContent = index === 0 ? '' : String(index);
    return { node, picture, label };
  });
  const draw = (index: number, kind: ItemKind | null, selected: boolean) => {
    const row = rows[index]!;
    if (write.changed(row.picture, 'kind', kind)) markup(row.picture, kind ? SILHOUETTES[kind] : '');
    write.text(row.label, kind && selected ? NAMES[kind] : '');
    write.flag(row.node, 'empty', kind === null);
    write.flag(row.node, 'selected', selected);
  };
  return {
    update(slots: HudModel['slots'], gun: HudModel['gun']): void {
      const held = slots.some((slot) => slot.selected && slot.kind !== null);
      write.toggle(rows[0]!.node, !gun.owned);
      draw(0, 'gun', gun.drawn && !held);
      slots.forEach((slot, i) => draw(i + 1, slot.kind as ItemKind | null, slot.selected && slot.kind !== null));
    },
  };
}
