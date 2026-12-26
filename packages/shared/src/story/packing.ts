import { CHARACTER_IDS, type CharacterId } from '../characters';
import { VILLA_FLOOR } from '../courses/villaSolids';
import { deepFreeze, vec3, type Vec3 } from '../math';

export type CaseAt = 'bed' | 'hand' | 'car';
export interface Packing {
  cases: Record<CharacterId, CaseAt>;
  // Who put his own in the car: it stays there when he comes back.
  loaded: CharacterId[];
}
export type PackingView = Partial<Record<CharacterId, CaseAt>>;
export interface SaturdayView {
  // Where each friend's suitcase is, at the villa and on the road.
  cases: PackingView;
  // The car is in the return bay and the day waits.
  soon?: true;
}

// At the foot of each friend's bed, in the order of CHARACTER_IDS and of the villa's bed spots.
export const CASE_SPOTS: Readonly<Record<CharacterId, Vec3>> = deepFreeze(
  Object.fromEntries(CHARACTER_IDS.map((id, i) => [id, vec3(-2.5 + 1.8 * i, VILLA_FLOOR.house, -11.2)])) as Record<CharacterId, Vec3>,
);

export function newPacking(present: readonly CharacterId[]): Packing {
  return { cases: Object.fromEntries(CHARACTER_IDS.map((id) => [id, present.includes(id) ? 'bed' : 'car'])) as Record<CharacterId, CaseAt>, loaded: [] };
}

const move = (p: Packing, id: CharacterId, from: CaseAt, to: CaseAt): boolean => {
  if (p.cases[id] !== from) return false;
  p.cases[id] = to;
  return true;
};

export const takeCase = (p: Packing, id: CharacterId): boolean => move(p, id, 'bed', 'hand');

export function loadCase(p: Packing, id: CharacterId): boolean {
  if (!move(p, id, 'hand', 'car')) return false;
  p.loaded.push(id);
  return true;
}

export const dropCase = (p: Packing, id: CharacterId): boolean => move(p, id, 'hand', 'bed');

export function leaveCase(p: Packing, id: CharacterId): void {
  p.cases[id] = 'car';
}

export function joinCase(p: Packing, id: CharacterId): void {
  if (!p.loaded.includes(id)) p.cases[id] = 'bed';
}

export const packingDone = (p: Packing, present: readonly CharacterId[]): boolean => present.length > 0 && present.every((id) => p.cases[id] === 'car');

export const packingView = (p: Packing): PackingView => ({ ...p.cases });
