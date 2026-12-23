import type { Box, Checkpoint, Vec3 } from '@lodgy/shared';

// Brings an angle into (-PI, PI].
function wrap(angle: number): number {
  const wrapped = angle % (2 * Math.PI);
  if (wrapped > Math.PI) return wrapped - 2 * Math.PI;
  if (wrapped <= -Math.PI) return wrapped + 2 * Math.PI;
  return wrapped;
}

// Yaw convention: 0 faces -z, positive turns left.
export function bearingTo(from: Vec3, to: Vec3): number {
  return Math.atan2(-(to.x - from.x), -(to.z - from.z));
}

// checkpointIndex is the last reached checkpoint (0 at the start).
export function compassTarget(checkpoints: readonly Checkpoint[], finish: Box, checkpointIndex: number, won: boolean): Vec3 | null {
  if (won) return null;
  return (checkpoints[checkpointIndex + 1]?.trigger ?? finish).center;
}

export function compassLabel(distance: number | null): string {
  return distance === null ? '' : `${Math.round(distance)} m`;
}
