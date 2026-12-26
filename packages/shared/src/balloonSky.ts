import { createBalloonBodies, type BalloonBodies } from './balloonBodies';
import { PLAYER_CONTROLLER_OFFSET } from './constants';
import { FLIGHT_STOPS } from './courses/balloonLayout';
import type { Vec3 } from './math';
import type { Rapier, RapierWorld } from './rapier';
import { BASKET } from './story/flightConstants';

// What a tick of the flight is stepped in: the server builds it from the flight and sends it, the predictor moves it on by itself.
export interface SkyState {
  // The basket eases from `from` to `to`, `t` s into a motion that waits `wait` s and takes `move` s.
  from: number;
  to: number;
  t: number;
  wait: number;
  move: number;
  // Of FLIGHT_STOPS, while its balloons are there to be stood on.
  stop?: number;
  // The stop's arrival deck is not there yet: somebody is being brought on it.
  lift?: true;
  shut?: true;
  landed?: true;
}

export function skyHeight(sky: SkyState, ahead = 0): number {
  const u = Math.max(0, Math.min(1, (sky.t + ahead - sky.wait) / sky.move));
  return sky.from + (sky.to - sky.from) * u * u * (3 - 2 * u);
}

const short = (value: number, places: number): number => Math.round(value * places) / places;
export const roundSky = (sky: SkyState): SkyState => ({ ...sky, from: short(sky.from, 1000), to: short(sky.to, 1000), t: short(sky.t, 10000) });

// How near the floor the feet of one who stands on it are.
const ON_FLOOR = 0.1;
// The walk controller now and then stops for a tick a walker whose feet are exactly its offset over the floor; a hair more and it never does.
const FEET_OVER = PLAYER_CONTROLLER_OFFSET + 0.002;
// A floor that rose this far into him has caught him rather than passed him.
const CAUGHT = 0.3;

export interface Rider {
  pos: Vec3;
  grounded: boolean;
  vy: number;
}

// The basket's floor went from `from` to `to`.
export function carryRider(rider: Rider, from: number, to: number): boolean {
  const { x, y, z } = rider.pos;
  if (Math.abs(x) > BASKET.halfX || Math.abs(z) > BASKET.halfZ) return false;
  const over = y - from;
  if (rider.grounded && Math.abs(over) <= ON_FLOOR) {
    rider.pos = { x, y: to + FEET_OVER, z };
  } else if (from !== to && y < to && over > -CAUGHT) {
    rider.pos = { x, y: to + FEET_OVER, z };
    rider.grounded = true;
    rider.vy = 0;
  } else return false;
  return true;
}

export interface BalloonSky {
  bodies: BalloonBodies;
  // Puts the balloons as they are `ahead` s after `sky`, and returns where the floor was and is.
  apply(sky: SkyState, ahead: number): { from: number; to: number };
}

export function createBalloonSky(rapier: Rapier, physics: RapierWorld): BalloonSky {
  const bodies = createBalloonBodies(rapier, physics);
  let height = 0;
  let stop: number | undefined;
  let lift = false;
  let shut = true;
  let landed = false;
  return {
    bodies,
    apply(sky, ahead) {
      const from = height;
      height = skyHeight(sky, ahead);
      bodies.setBasket(height);
      if (sky.stop !== stop || (sky.lift === true) !== lift) {
        stop = sky.stop;
        lift = sky.lift === true;
        const at = stop === undefined ? null : FLIGHT_STOPS[stop]!;
        bodies.setStop(at, at && lift ? [at.arrival] : []);
      }
      if ((sky.shut === true) !== shut) {
        shut = sky.shut === true;
        bodies.setGates(shut);
      }
      if ((sky.landed === true) !== landed) {
        landed = sky.landed === true;
        bodies.setLanded(landed);
      }
      return { from, to: height };
    },
  };
}
