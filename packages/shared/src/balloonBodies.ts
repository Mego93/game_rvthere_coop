import type RAPIER from '@dimforge/rapier3d-compat';
import { TICK_DT } from './constants';
import { LOW_PROFILE, PILOT, levelY, touristSpots, type FlightPlace, type FlightStop } from './courses/balloonLayout';
import { GROUP_GROUND, GROUP_ITEM, GROUP_STATIC, GROUP_WORLD, groups } from './groups';
import { AXIS_Y, quatFromAxisAngle, vec3 } from './math';
import type { Rapier, RapierWorld } from './rapier';
import { settleQueries } from './settle';
import { BASKET, DECK_HALF } from './story/flightConstants';

export interface BalloonBodies {
  // The balloons of this stop, solid but for the `absent` places; null for none.
  setStop(stop: FlightStop | null, absent?: readonly string[]): void;
  // Returns how far the basket moved, for its riders. A call that finds it at rest after a move makes a world that is never stepped see it.
  setBasket(y: number): number;
  setGates(shut: boolean): void;
  setLanded(on: boolean): void;
  handles(): ReadonlySet<number>;
  dispose(): void;
}

const FLOOR_HALF = 0.1;
const WALL_HALF = 0.05;
const GATE_HEIGHT = 2.2;
// Taller than they look: a jumper must not come to rest on a head.
const PERSON_HALF = 0.9;
const PILOT_RADIUS = 0.25;
const TOURIST_RADIUS = 0.22;
const SAND_HALF = 20;
const SIDES = 20;
// The profile from its widest ring up: below it nothing is ever stood against.
const HULL_FROM = -5.6;

export function createBalloonBodies(rapier: Rapier, physics: RapierWorld): BalloonBodies {
  const body = physics.createRigidBody(rapier.RigidBodyDesc.fixed());
  const basket: RAPIER.Collider[] = [];
  let gates: RAPIER.Collider[] = [];
  let places: RAPIER.Collider[] = [];
  let sand: RAPIER.Collider | null = null;
  let y = 0;
  let moved = false;

  const solid = (desc: RAPIER.ColliderDesc, ground: boolean, parent?: RAPIER.RigidBody) =>
    physics.createCollider(desc.setCollisionGroups(groups(GROUP_WORLD | GROUP_STATIC | (ground ? GROUP_GROUND : 0), GROUP_WORLD | GROUP_ITEM)), parent);
  const box = (x: number, cy: number, z: number, hx: number, hy: number, hz: number, ground = false, parent?: RAPIER.RigidBody) =>
    solid(rapier.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, cy, z), ground, parent);
  const person = (x: number, feet: number, z: number, radius: number, parent?: RAPIER.RigidBody) =>
    solid(rapier.ColliderDesc.capsule(PERSON_HALF, radius).setTranslation(x, feet + PERSON_HALF + radius, z), false, parent);

  const { halfX, halfZ, wall, opening } = BASKET;
  basket.push(box(0, -FLOOR_HALF, 0, halfX, FLOOR_HALF, halfZ, true, body));
  const endX = (halfX - opening / 2) / 2;
  const endZ = (halfZ - opening / 2) / 2;
  for (const i of [-1, 1]) {
    for (const k of [-1, 1]) {
      basket.push(box(i * (halfX - endX), wall / 2, k * (halfZ - WALL_HALF), endX, wall / 2, WALL_HALF, false, body));
      basket.push(box(i * (halfX - WALL_HALF), wall / 2, k * (halfZ - endZ), WALL_HALF, wall / 2, endZ, false, body));
    }
  }
  basket.push(person(PILOT.x, 0, PILOT.z, PILOT_RADIUS, body));

  const settle = () => {
    moved = false;
    settleQueries(rapier, physics, () => vec3(0, y, 0), TICK_DT);
  };
  const remove = (colliders: readonly RAPIER.Collider[]) => {
    for (const collider of colliders) physics.removeCollider(collider, false);
  };
  const shut = (on: boolean) => {
    if (on === gates.length > 0) return;
    remove(gates);
    gates = [];
    if (!on) return;
    for (const side of [-1, 1]) {
      gates.push(box(0, GATE_HEIGHT / 2, side * (halfZ - WALL_HALF), halfX, GATE_HEIGHT / 2, WALL_HALF, false, body));
      gates.push(box(side * (halfX - WALL_HALF), GATE_HEIGHT / 2, 0, WALL_HALF, GATE_HEIGHT / 2, halfZ, false, body));
    }
  };

  const top = (place: FlightPlace) => {
    const points: number[] = [];
    for (const [radius, ringY] of LOW_PROFILE) {
      if (ringY < HULL_FROM) continue;
      for (let i = 0; i < SIDES; i++) points.push(radius * Math.cos((i * 2 * Math.PI) / SIDES), ringY, radius * Math.sin((i * 2 * Math.PI) / SIDES));
    }
    return solid(rapier.ColliderDesc.convexHull(new Float32Array(points))!.setTranslation(place.x, levelY(place.level), place.z), true);
  };
  const deck = (place: FlightPlace) =>
    solid(rapier.ColliderDesc.cuboid(DECK_HALF, 0.125, DECK_HALF).setTranslation(place.x, levelY(place.level) - 0.125, place.z).setRotation(quatFromAxisAngle(AXIS_Y, place.yaw)), true);

  shut(true);
  settle();

  return {
    setStop(stop, absent = []) {
      remove(places);
      places = [];
      for (const place of stop?.places ?? []) {
        if (absent.includes(place.id)) continue;
        places.push(place.kind === 'low' ? top(place) : deck(place));
        for (const tourist of touristSpots(place)) places.push(person(tourist.x, levelY(place.level), tourist.z, TOURIST_RADIUS));
      }
      settle();
    },
    setBasket(to) {
      const by = to - y;
      if (by === 0) {
        if (moved) settle();
        return 0;
      }
      y = to;
      moved = true;
      body.setTranslation({ x: 0, y, z: 0 }, false);
      return by;
    },
    setGates(on) {
      shut(on);
      settle();
    },
    setLanded(on) {
      if (sand) remove([sand]);
      // Its top is under the floor, a step he can walk back up.
      sand = on ? box(0, y - 2 * FLOOR_HALF - 0.5, 0, SAND_HALF, 0.5, SAND_HALF, true) : null;
      if (on) shut(false);
      settle();
    },
    handles: () => new Set([...basket, ...gates, ...places, ...(sand ? [sand] : [])].map((c) => c.handle)),
    dispose() {
      // Removing the body removes what hangs from it.
      remove(places);
      if (sand) remove([sand]);
      physics.removeRigidBody(body);
      basket.length = 0;
      gates = [];
      places = [];
      sand = null;
    },
  };
}
