import type { CharacterId } from '../characters';
import { GAME_DONE, GAME_FAST, GAME_RATE, NAP_MAX, NAP_RATE, NAP_SECONDS } from './constants';

export interface OwnGamesView {
  // Whole percent per present friend.
  progress: Partial<Record<CharacterId, number>>;
  // Helper to the friend whose game he speeds up.
  helping: Partial<Record<CharacterId, CharacterId>>;
}

export interface OwnGames {
  // Exact percent; a friend with none has not begun.
  progress: Partial<Record<CharacterId, number>>;
  helping: Partial<Record<CharacterId, CharacterId>>;
}

const EPSILON = 1e-6;

export const newOwnGames = (present: readonly CharacterId[], from: number): OwnGames => ({ progress: Object.fromEntries(present.map((id) => [id, from])), helping: {} });

// `sessions` are the friends coding, in the order they sat down: the first at a laptop owns the game, the second helps it, a third adds nothing.
export function stepOwnGames(g: OwnGames, dt: number, sessions: readonly { id: CharacterId; laptop: string }[]): void {
  const seated = new Map<string, CharacterId[]>();
  for (const { id, laptop } of sessions) seated.set(laptop, [...(seated.get(laptop) ?? []), id]);
  g.helping = {};
  for (const [owner, helper] of seated.values()) {
    for (const id of helper ? [owner!, helper] : [owner!]) g.progress[owner!] = Math.min(100, (g.progress[owner!] ?? 0) + GAME_RATE * (id === 'sounile' ? GAME_FAST : 1) * dt);
    if (helper) g.helping[helper] = owner!;
  }
}

const all = (g: OwnGames, present: readonly CharacterId[], percent: number): boolean => present.length > 0 && present.every((id) => (g.progress[id] ?? 0) >= percent - EPSILON);
export const ownGamesDone = (g: OwnGames, present: readonly CharacterId[]): boolean => all(g, present, GAME_DONE);
export const ownGamesFull = (g: OwnGames, present: readonly CharacterId[]): boolean => all(g, present, 100);

export const ownGamesView = (g: OwnGames, present: readonly CharacterId[]): OwnGamesView => ({
  progress: Object.fromEntries(present.map((id) => [id, Math.floor((g.progress[id] ?? 0) + EPSILON)])),
  helping: { ...g.helping },
});

export interface Nap {
  lying: CharacterId[];
  napped: CharacterId[];
  // s each friend has lain today, and the tiredness it has taken off him.
  lain: Partial<Record<CharacterId, number>>;
  rested: Partial<Record<CharacterId, number>>;
}

export const newNap = (): Nap => ({ lying: [], napped: [], lain: {}, rested: {} });
export const lieDown = (n: Nap, id: CharacterId): void => {
  if (!n.lying.includes(id)) n.lying.push(id);
};
export const rouse = (n: Nap, id: CharacterId): void => {
  n.lying = n.lying.filter((entry) => entry !== id);
};

// The tiredness to take off each friend for this step.
export function stepNap(n: Nap, dt: number): Partial<Record<CharacterId, number>> {
  const relief: Partial<Record<CharacterId, number>> = {};
  for (const id of n.lying) {
    n.lain[id] = (n.lain[id] ?? 0) + dt;
    if (n.lain[id]! >= NAP_SECONDS - EPSILON && !n.napped.includes(id)) n.napped.push(id);
    const rested = n.rested[id] ?? 0;
    const off = Math.min(NAP_RATE * dt, NAP_MAX - rested);
    if (off <= EPSILON) continue;
    n.rested[id] = rested + off;
    relief[id] = off;
  }
  return relief;
}
