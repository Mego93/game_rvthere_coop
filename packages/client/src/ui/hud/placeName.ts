import type { Spot, SpotKind, Vec3 } from '@lodgy/shared';

// How far beyond a spot's own radius its name already shows.
const SPOT_REACH = 2;

const SPOT_NAMES: Record<SpotKind, string> = { kitchen: 'Kitchen', chef: 'Chef', laptop: 'Laptops', bed: 'Bedroom', couch: 'Couch', board: 'Notice board', atm: 'Cash machine', shop: 'Kiosk', gate: 'Gate' };

const AREA_NAMES: Readonly<Record<string, string>> = { villa: 'The villa', arrival: 'Airport forecourt', agafay: 'Agafay desert', camp: 'Desert camp', primegolf: 'PrimeGolf' };

export function placeName(courseId: string, courseName: string, spots: readonly Spot[], feet: Vec3 | null): string {
  const near = feet ? spots.find((spot) => Math.hypot(spot.pos.x - feet.x, spot.pos.z - feet.z) <= spot.radius + SPOT_REACH) : undefined;
  return near ? SPOT_NAMES[near.kind] : (AREA_NAMES[courseId] ?? courseName);
}
