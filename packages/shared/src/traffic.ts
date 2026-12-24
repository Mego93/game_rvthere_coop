export type TrafficKind = 'car' | 'scooter' | 'carriage';

export interface TrafficLane {
  id: string;
  // Ground points in driving order; a closed lane joins the last to the first.
  points: [x: number, z: number][];
  closed: boolean;
  kind: TrafficKind;
  // m/s.
  speed: number;
  // `at` (m along this lane) is where it gives way to the lanes `to` while one of their vehicles is between `from` and `until` (m along that lane).
  yields: { at: number; to: string[]; from: number; until: number }[];
}

export interface TrafficSnapshot {
  id: string;
  kind: TrafficKind;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  honk?: true;
  hit?: true;
}
