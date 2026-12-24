import type { CharacterId } from '../characters';
import type { Vec3 } from '../math';
import { DOOR_RADIUS, LOST_PROGRESS, LOST_SECONDS } from './constants';

export interface Lost {
  // The road distance at the last 50 m of progress.
  mark: number | null;
  since: number;
  help: boolean;
}

export const newLost = (): Lost => ({ mark: null, since: 0, help: false });

export function stepLost(lost: Lost, distance: number, dt: number, present: number): void {
  if (lost.mark === null || distance <= lost.mark - LOST_PROGRESS) {
    lost.mark = distance;
    lost.since = 0;
  } else lost.since += dt;
  if (present <= 1 || lost.since >= LOST_SECONDS - 1e-6) lost.help = true;
}

export const atDoor = (door: Vec3, friends: readonly { id: CharacterId; pos: Vec3; seat: string | null; downed: number | null }[]): CharacterId[] =>
  friends.filter((f) => f.seat === null && f.downed === null && Math.hypot(f.pos.x - door.x, f.pos.z - door.z) <= DOOR_RADIUS).map((f) => f.id);
