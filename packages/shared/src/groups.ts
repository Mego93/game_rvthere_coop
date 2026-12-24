export const GROUP_WORLD = 0x0001;
export const GROUP_PLAYER = 0x0002;
export const GROUP_GROUND = 0x0004;
export const GROUP_STATIC = 0x0008;
export const GROUP_ITEM = 0x0010;
// Animals touch nothing in the simulation; the hit check finds them with a query.
export const GROUP_ANIMAL = 0x0020;

export function groups(membership: number, filter: number): number {
  return ((membership << 16) | filter) >>> 0;
}
// Enemies touch nothing in the simulation; shots and the vehicle hit check find them with queries.
export const GROUP_ENEMY = 0x0040;
// The quarter's traffic, beside GROUP_ANIMAL: only the car of a world that has traffic collides with it.
export const GROUP_TRAFFIC = 0x0080;
