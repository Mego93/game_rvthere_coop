import type { CharacterId } from '../characters';

export const LANE_VEHICLES = Object.freeze(['shuttle', 'bakery', 'chickens', 'tourists', 'taxi'] as const);
export type LaneVehicle = (typeof LANE_VEHICLES)[number];

export interface SearchView {
  // How far the sky has come from black to pink, in whole percent.
  dawn: number;
  // Which vehicle stands at each place of LANES_VEHICLES.
  vehicles: LaneVehicle[];
  called: boolean;
  bread: CharacterId[];
  // Whole s, only in the last 30.
  left?: number;
  late?: true;
}

// After the morning: the cut to the balloons, then the view of them.
export interface RideView {
  left: number;
  ending: boolean;
}
