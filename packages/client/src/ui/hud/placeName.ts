import type { Spot, SpotKind, Vec3 } from '@lodgy/shared';
import { arrivalPlace } from './arrivalPlaces';

// How far beyond a spot's own radius its name already shows.
const SPOT_REACH = 2;

const SPOT_NAMES: Record<SpotKind, string> = { kitchen: 'Kitchen', chef: 'Chef', laptop: 'Laptops', bed: 'Bedroom', couch: 'Couch', board: 'Notice board', atm: 'Cash machine', shop: 'Kiosk', gate: 'Gate', tailor: 'Tailor', gym: 'Gym', pool: 'Pool', lounger: 'Lounger' };

const AREA_NAMES: Readonly<Record<string, string>> = { villa: 'The villa', arrival: 'Airport', agafay: 'Agafay desert', camp: 'Desert camp', primegolf: 'PrimeGolf', quarter: 'The gardens', jam: 'The gardens' };

export function placeName(courseId: string, courseName: string, spots: readonly Spot[], feet: Vec3 | null, previous: string | null = null): string {
  const near = feet ? spots.find((spot) => Math.hypot(spot.pos.x - feet.x, spot.pos.z - feet.z) <= spot.radius + SPOT_REACH) : undefined;
  if (near) return SPOT_NAMES[near.kind];
  if (courseId === 'arrival' && feet) return arrivalPlace(feet, previous);
  return AREA_NAMES[courseId] ?? courseName;
}
