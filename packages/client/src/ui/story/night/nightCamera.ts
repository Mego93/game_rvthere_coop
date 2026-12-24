import { CASINO_WHEEL, PALAIS_DANCES, PALAIS_FLOOR, PALAIS_LUIZ, PALAIS_TABLE, type Vec3 } from '@lodgy/shared';

export type ShotKind = { kind: 'table' | 'finale' | 'wheel' | 'cloth' } | { kind: 'dance'; place: number };

export interface Shot {
  position: Vec3;
  target: Vec3;
}

// How far the look can swing the camera about what it shows.
export const LOOK_MOST = 0.6;

const FLOOR = PALAIS_FLOOR.dining;

function base(shot: ShotKind): Shot {
  if (shot.kind === 'table') return { position: { x: 1.7, y: FLOOR + 2.9, z: -3.9 }, target: { x: -0.2, y: FLOOR + 0.55, z: PALAIS_TABLE.z - 0.9 } };
  if (shot.kind === 'finale') return { position: { x: -0.9, y: FLOOR + 2.55, z: PALAIS_TABLE.z + 2.6 }, target: { x: 0, y: FLOOR + 0.9, z: PALAIS_LUIZ.finale.z } };
  if (shot.kind === 'wheel') return { position: { x: CASINO_WHEEL.x, y: 1.8, z: CASINO_WHEEL.z + 0.65 }, target: { x: CASINO_WHEEL.x, y: CASINO_WHEEL.y, z: CASINO_WHEEL.z + 0.05 } };
  if (shot.kind === 'cloth') return { position: { x: 0.6, y: 1.85, z: 0.9 }, target: { x: 0.65, y: CASINO_WHEEL.y, z: -0.45 } };
  const { friend, dancer } = PALAIS_DANCES[(shot as { place: number }).place % PALAIS_DANCES.length]!;
  const x = (friend.x + dancer.x) / 2;
  // From the table's side, leaning toward the room's middle so that no column is in the way.
  return { position: { x: x * 0.6, y: FLOOR + 2.1, z: friend.z + 2.9 }, target: { x, y: FLOOR + 0.95, z: friend.z } };
}

export function nightShot(shot: ShotKind, look: number): Shot {
  const { position, target } = base(shot);
  const turn = Math.max(-LOOK_MOST, Math.min(LOOK_MOST, look));
  const [dx, dz] = [position.x - target.x, position.z - target.z];
  return {
    position: { x: target.x + dx * Math.cos(turn) + dz * Math.sin(turn), y: position.y, z: target.z - dx * Math.sin(turn) + dz * Math.cos(turn) },
    target,
  };
}

// How far the look has turned from where it was when the shot began, the short way round.
export function turned(from: number, to: number): number {
  const turn = (to - from) % (Math.PI * 2);
  return turn > Math.PI ? turn - Math.PI * 2 : turn < -Math.PI ? turn + Math.PI * 2 : turn;
}
