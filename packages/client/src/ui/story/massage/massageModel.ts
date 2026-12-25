import { CALMS_MAX, CHARACTER_NAMES, COLD_HEALTH, RESCUE_HEALTH, RESCUE_SHARE, type CharacterId, type MassageView } from '@lodgy/shared';
import { MASSAGE_LOOP_SECONDS } from '../../../audio/music';
import { createBeatAnchor } from '../night/dinnerModel';

export interface MassageModel {
  title: string;
  line: string;
  lanes: 'hidden' | 'on' | 'dark';
  health: number | null;
  friends: { id: CharacterId; name: string; health: number; out: boolean; me: boolean }[];
  calm: string | null;
  // `share` of the good moves among those asked; `enough` would wake him as it stands.
  rescue: { text: string; share: number; enough: boolean; left: string } | null;
  board: { score: string; rows: { name: string; longest: string; yells: string; faints: string }[]; titles: string[] } | null;
}

export interface MassageChanges {
  yelled: CharacterId[];
  // A neighbour yelled.
  shake: boolean;
  fainted: CharacterId[];
  woken: { id: CharacterId; cold: boolean }[];
  calm: boolean;
}

// The friends who are here, in the order of their tables.
const row = (view: MassageView, present: readonly CharacterId[]) =>
  present.flatMap((id) => (view.friends[id] ? [{ id, ...view.friends[id] }] : [])).sort((a, b) => a.table - b.table);

const names = (ids: readonly CharacterId[]) => ids.map((id) => CHARACTER_NAMES[id]).join(' and ');

export function massageModel({ view, me, present }: { view: MassageView; me: CharacterId | null; present: readonly CharacterId[] }): MassageModel {
  const mine = me ? view.friends[me] : undefined;
  const run = view.rescue;
  const result = view.part === 'tea' ? view.result : undefined;
  let line = 'Lie down and breathe';
  if (view.part === 'tea') line = `Mint tea · ${view.left} s`;
  else if (view.part === 'song') line = mine?.out ? 'You passed out' : mine && mine.from > view.time ? 'Get ready…' : 'Press each move as it reaches the line';
  return {
    title: 'Riad Aïe Aïe',
    line,
    lanes: view.part !== 'song' || !mine ? 'hidden' : mine.out ? 'dark' : 'on',
    health: mine?.health ?? null,
    friends: row(view, present).map(({ id, health, out }) => ({ id, name: CHARACTER_NAMES[id], health, out, me: id === me })),
    calm: view.part === 'song' ? `Calm ${view.calms} / ${CALMS_MAX}` : null,
    rescue: run && run.out.length > 0
      ? {
          text: `${me && run.out.includes(me) ? 'You passed out — the others' : `Wake ${names(run.out)}`}: ${run.good} of ${run.asked}`,
          share: run.asked > 0 ? run.good / run.asked : 0,
          enough: run.asked > 0 && run.good / run.asked >= RESCUE_SHARE,
          left: `${run.left} s`,
        }
      : null,
    board: result
      ? {
          score: `${Math.round(result.score * 100)} %`,
          rows: row(view, present).flatMap(({ id }) => {
            const own = result.friends[id];
            return own ? [{ name: CHARACTER_NAMES[id], longest: String(own.longest), yells: String(own.yells), faints: String(own.faints) }] : [];
          }),
          titles: [...(result.relaxed ? [`Most relaxed: ${CHARACTER_NAMES[result.relaxed]}`] : []), ...(result.loudest ? [`Loudest: ${CHARACTER_NAMES[result.loudest]}`] : [])],
        }
      : null,
  };
}

export function massageChanges(before: MassageView | null, view: MassageView, me: CharacterId | null, present: readonly CharacterId[]): MassageChanges {
  const changes: MassageChanges = { yelled: [], shake: false, fainted: [], woken: [], calm: false };
  if (!before) return changes;
  const order = row(view, present).map((entry) => entry.id);
  for (const { id, out, yells, health } of row(view, present)) {
    const was = before.friends[id];
    if (!was) continue;
    if (yells > was.yells) {
      changes.yelled.push(id);
      if (me && Math.abs(order.indexOf(id) - order.indexOf(me)) === 1 && order.includes(me)) changes.shake = true;
    }
    if (out && !was.out) changes.fainted.push(id);
    if (!out && was.out) changes.woken.push({ id, cold: health < (COLD_HEALTH + RESCUE_HEALTH) / 2 });
  }
  changes.calm = view.calms > before.calms;
  return changes;
}

// The s of the song gone by on this screen, from the server's word and when it came.
export function createSongClock(): (view: MassageView, receivedAt: number, now: number, halted?: boolean) => number | null {
  const anchor = createBeatAnchor();
  let last: number | null = null;
  // `halted` is given once a frame; asking the time in between counts no pause.
  return (view, receivedAt, now, halted) => {
    if (halted && last !== null) anchor.hold(now - last);
    if (halted !== undefined) last = now;
    return view.part === 'song' ? now - anchor('song', -view.time, receivedAt) : null;
  };
}

// s of the song: drums from the third section, silence in the breath, soft again at the end.
const MUSIC = [
  { from: 0, name: 'massageSoft', volume: 0.35 },
  { from: 100, name: 'massageDrums', volume: 0.45 },
  { from: 175, name: null, volume: 0 },
  { from: 190, name: 'massageDrums', volume: 0.45 },
  { from: 225, name: 'massageSoft', volume: 0.3 },
] as const;

export function massageMusicPlan(time: number | null): { name: 'massageSoft' | 'massageDrums'; volume: number; offset: number } | null {
  if (time === null) return null;
  const section = [...MUSIC].reverse().find((entry) => time >= entry.from) ?? MUSIC[0];
  const offset = ((time % MASSAGE_LOOP_SECONDS) + MASSAGE_LOOP_SECONDS) % MASSAGE_LOOP_SECONDS;
  return section.name === null ? null : { name: section.name, volume: section.volume, offset };
}
