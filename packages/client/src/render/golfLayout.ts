import { GOLF_FIELD, GOLF_RINGS, type GolfRing } from '@lodgy/shared';

// Colours of the ring targets, by ring id (hex RGB).
export const RING_COLOURS: Readonly<Record<string, number>> = {
  red: 0xe5483a,
  yellow: 0xf4d03f,
  green: 0x48b85c,
  blue: 0x3b82d6,
  purple: 0x8b5cc6,
  orange: 0xf28c28,
  white: 0xf5f5f5,
  jackpot: 0xffc400,
};

// The visible ball: the real one is 4 cm and would not be seen from the tee, so it is drawn about ten times larger.
export const BALL_VISUAL_DIAMETER = 0.45;
export const BALL_MODEL_DIAMETER = 0.0427;

// The flag at a ring's centre, in metres tall, and the points label above it.
export const FLAG_HEIGHT = 4;
export const LABEL_HEIGHT = 5.4;

// The bay screen on the back wall of the waiting area: centre x, the wall's z, and its size.
export const BAY_SCREEN = { x: -6.8, wallZ: 16.85, width: 4.2, height: 2.36, lift: 0.5 };
// Distance boards along both sides, and the net poles beyond the field's walls.
export const BOARD_DISTANCES = [50, 100, 150, 200] as const;
export const BOARD_X = 23;
export const NET_X = 40.7;
export const NET_HEIGHT = 14;
export const NET_SPACING = 20;

// Field coordinates: the tee is the origin and the field runs toward -z.
export function ringsInField(rings: readonly GolfRing[] = GOLF_RINGS): { ring: GolfRing; colour: number }[] {
  return rings.map((ring) => ({ ring, colour: RING_COLOURS[ring.id] ?? 0xffffff }));
}

// The fraction of the field's width the rings use, for the checks.
export const fieldBounds = () => ({ halfWidth: GOLF_FIELD.width / 2, length: GOLF_FIELD.length });

// The front from the car park: how high the terracotta wall stands, the glazed opening beside the door, and the floodlight right of the name.
export const FRONT_TOP = 5.25;
export const FRONT_WINDOW = { x0: -4.5, x1: -1.85, y1: 2.6 } as const;
export const FRONT_FLOODLIGHT = { x: 6.6, y: 4.45 } as const;
