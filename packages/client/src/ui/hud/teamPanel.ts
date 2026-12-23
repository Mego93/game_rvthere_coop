import type { Appearance } from '@lodgy/shared';
import { el, type Writer } from './dom';
import { TEAM_SIDE, type TeamMember, type TeamView } from './teamView';

// The picture of a friend's own human, or null while there is none.
export type Portrait = (appearance: Appearance) => string | null;

export function createTeamPanel(parent: HTMLElement, write: Writer, portrait: Portrait) {
  const root = el('div', parent, 'hud-team');
  const side = (name: string) => {
    const box = el('div', root, undefined, `side ${name}`);
    return Array.from({ length: TEAM_SIDE }, () => {
      const node = el('div', box, undefined, 'face');
      const picture = el('div', node, undefined, 'picture');
      const image = el('img', picture);
      image.alt = '';
      image.hidden = true;
      const initial = el('span', picture, undefined, 'initial');
      const line = el('i', el('b', node));
      const label = el('span', node, undefined, 'name');
      node.hidden = true;
      return { node, picture, image, initial, line, label };
    });
  };
  const left = side('left');
  const centre = el('div', root, undefined, 'centre');
  const clock = el('div', centre, 'hud-clock');
  const sub = el('div', centre, 'hud-sub');
  const right = side('right');

  const draw = (slot: (typeof left)[number], member: TeamMember | undefined) => {
    write.toggle(slot.node, !member);
    if (!member) return;
    const downed = member.downed !== null;
    write.flag(slot.node, 'self', member.self);
    write.flag(slot.node, 'down', downed);
    write.flag(slot.node, 'away', member.away);
    const url = portrait(member.appearance);
    write.toggle(slot.image, url === null);
    write.toggle(slot.initial, url !== null);
    if (url !== null && write.changed(slot.image, 'src', url)) slot.image.src = url;
    if (url === null) {
      write.text(slot.initial, [...member.name][0]?.toUpperCase() ?? '?');
      if (write.changed(slot.picture, 'colour', member.colour)) slot.picture.style.setProperty('--own', member.colour || 'var(--glass-track)');
    }
    write.scale(slot.line, member.health);
    write.flag(slot.line, 'low', member.health < 0.35);
    write.text(slot.label, downed ? String(member.downed) : member.name);
  };

  return {
    root,
    update(view: TeamView | null, clockText: string, subText: string, subWarn: boolean): void {
      for (let i = 0; i < TEAM_SIDE; i++) {
        draw(left[i]!, view?.left[i]);
        draw(right[i]!, view?.right[i]);
      }
      write.text(clock, clockText);
      // Two facts take two lines: the box between the faces is narrow.
      write.text(sub, subText.replace(' · ', '\n'));
      write.flag(sub, 'warn', subWarn);
    },
  };
}
