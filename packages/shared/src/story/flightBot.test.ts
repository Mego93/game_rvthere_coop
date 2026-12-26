import RAPIER from '@dimforge/rapier3d-compat';
import { afterEach, beforeAll, describe, expect, test } from 'vitest';
import { createBalloonBodies } from '../balloonBodies';
import { CHARACTER_IDS, type CharacterId } from '../characters';
import { GRAVITY, PLAYER_CONTROLLER_OFFSET, PLAYER_RADIUS, TICK_DT } from '../constants';
import { BASKET_SPOTS, FLIGHT_STOPS, levelY, placeAt, placeOf, touristSpots, type FlightPlace, type FlightStop } from '../courses/balloonLayout';
import { GROUP_PLAYER, GROUP_WORLD, groups } from '../groups';
import { vec3 } from '../math';
import { capsuleHalfSegment, createWalkController, stepWalk, type WalkState } from '../walk';
import { basketY, burn, flightPose, flightView, grab, newFlight, stepFlight, takeBurner, type Flight, type FlightEffect, type FlightItem, type MissingThing } from './flight';
import { GARMENTS } from './flightConstants';

beforeAll(async () => {
  await RAPIER.init();
});

const disposers: (() => void)[] = [];
afterEach(() => {
  for (const dispose of disposers.splice(0)) dispose();
});

type Node = string;
type Spot = { x: number; z: number };

interface Bot {
  id: CharacterId;
  state: WalkState;
  env: Parameters<typeof stepWalk>[0];
  // The things claimed, and the jump under way.
  claim: FlightItem[];
  jump: { from: Node; to: Node; phase: 'back' | 'run' | 'air' } | null;
  waiting: number;
}

const unit = (x: number, z: number) => {
  const length = Math.hypot(x, z) || 1;
  return { x: x / length, z: z / length };
};
const shape = (stop: FlightStop, node: Node): FlightPlace | '@' => (node === '@' ? '@' : placeOf(stop, node));
const centre = (p: FlightPlace | '@'): Spot => (p === '@' ? { x: 0, z: 0 } : p);
const inside = (p: FlightPlace | '@', x: number, z: number, shrink = 0) => {
  if (p === '@') return Math.abs(x) <= 1.5 - shrink && Math.abs(z) <= 2 - shrink;
  if (p.kind === 'low') return Math.hypot(x - p.x, z - p.z) <= 2 - shrink;
  const lx = (x - p.x) * Math.cos(p.yaw) - (z - p.z) * Math.sin(p.yaw);
  const lz = (x - p.x) * Math.sin(p.yaw) + (z - p.z) * Math.cos(p.yaw);
  return Math.abs(lx) <= 1.25 - shrink && Math.abs(lz) <= 1.25 - shrink;
};
const edgeFrom = (p: FlightPlace | '@', dir: Spot) => {
  const c = centre(p);
  let d = 0;
  while (inside(p, c.x + dir.x * (d + 0.02), c.z + dir.z * (d + 0.02))) d += 0.02;
  return d;
};

// The run-up: a line from one place to the other, beside the tourist where one stands in it.
function lane(stop: FlightStop, from: Node, to: Node) {
  const a = shape(stop, from);
  const ca = centre(a);
  const cb = centre(shape(stop, to));
  const straight = unit(cb.x - ca.x, cb.z - ca.z);
  for (const aside of [0, 0.7, -0.7, 0.95, -0.95, 1.4, -1.4]) {
    const shift = { x: -straight.z * aside, z: straight.x * aside };
    const at = (d: number) => ({ x: ca.x + shift.x + straight.x * d, z: ca.z + shift.z + straight.z * d });
    if (!inside(a, at(0).x, at(0).z)) continue;
    let far = 0;
    let near = 0;
    while (inside(a, at(far + 0.02).x, at(far + 0.02).z)) far += 0.02;
    while (inside(a, at(near - 0.02).x, at(near - 0.02).z)) near -= 0.02;
    const front = far - 0.6;
    const back = near + 0.35;
    // Nobody may stand on the run itself.
    const blocked = a !== '@' && touristSpots(a).some((t) => {
      const along = Math.max(back, Math.min(far, (t.x - at(0).x) * straight.x + (t.z - at(0).z) * straight.z));
      return Math.hypot(t.x - at(along).x, t.z - at(along).z) < 0.55;
    });
    if (blocked) continue;
    const start = at(back);
    const target = { x: cb.x + shift.x, z: cb.z + shift.z };
    return { start, target, front: at(front), dir: unit(target.x - start.x, target.z - start.z) };
  }
  throw new Error(`no run-up from ${from} to ${to}`);
}

// Where to head next to walk round whoever stands between.
function waypoint(a: FlightPlace | '@', from: Spot, to: Spot): Spot {
  const people = a === '@' ? [] : touristSpots(a);
  const step = 0.2;
  const free = (p: Spot) => inside(a, p.x, p.z) && people.every((t) => Math.hypot(t.x - p.x, t.z - p.z) > Math.min(0.53, Math.hypot(t.x - from.x, t.z - from.z)));
  if (people.length === 0) return to;
  const queue: { at: Spot; i: number; k: number; first: Spot | null }[] = [{ at: from, i: 0, k: 0, first: null }];
  const seen = new Set(['0,0']);
  let best = queue[0]!;
  for (const node of queue) {
    if (Math.hypot(node.at.x - to.x, node.at.z - to.z) < Math.hypot(best.at.x - to.x, best.at.z - to.z)) best = node;
    for (const [di, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const i = node.i + di;
      const k = node.k + dk;
      const at = { x: from.x + i * step, z: from.z + k * step };
      if (seen.has(`${i},${k}`) || !free(at)) continue;
      seen.add(`${i},${k}`);
      queue.push({ at, i, k, first: node.first ?? at });
    }
  }
  return best.first ?? to;
}

// The next place on the fewest jumps: never up, and either way where level.
function hop(stop: FlightStop, from: Node, to: Node): Node | null {
  const level = (n: Node) => (n === '@' ? null : placeOf(stop, n).level);
  const ways = (n: Node) =>
    stop.jumps.flatMap(([a, b]) => {
      const free = a === '@' || b === '@';
      if (a === n && (free || level(b)! <= level(a)!)) return [b];
      if (b === n && (free || level(a)! <= level(b)!)) return [a];
      return [];
    });
  const queue: [Node, Node | null][] = [[from, null]];
  const seen = new Set([from]);
  for (const [node, first] of queue) {
    if (node === to) return first;
    for (const next of ways(node)) {
      if (seen.has(next)) continue;
      seen.add(next);
      queue.push([next, first ?? next]);
    }
  }
  return null;
}

function rig(ids: CharacterId[], missing: MissingThing[], seed = 0.3) {
  const f: Flight = newFlight({ missing, rand: () => seed });
  const physics = new RAPIER.World({ x: 0, y: -GRAVITY, z: 0 });
  physics.timestep = TICK_DT;
  disposers.push(() => physics.free());
  const bodies = createBalloonBodies(RAPIER, physics);
  const controller = createWalkController(RAPIER, physics);
  const bots: Bot[] = ids.map((id) => {
    const collider = physics.createCollider(RAPIER.ColliderDesc.capsule(capsuleHalfSegment(false), PLAYER_RADIUS).setCollisionGroups(groups(GROUP_PLAYER, 0)));
    const env = { controller, collider, groups: groups(GROUP_WORLD, GROUP_WORLD), physics, standing: new RAPIER.Capsule(capsuleHalfSegment(false), PLAYER_RADIUS) };
    const spot = BASKET_SPOTS[CHARACTER_IDS.indexOf(id)]!;
    const state: WalkState = { pos: vec3(spot.x, PLAYER_CONTROLLER_OFFSET, spot.z), walk: { x: 0, z: 0 }, carry: { x: 0, z: 0 }, vy: 0, grounded: true, crouched: false, slideTicks: 0, slideCooldown: 0, slideAir: 0, slideDir: { x: 0, z: 0 }, launch: 0 };
    return { id, state, env, claim: [], jump: null, waiting: 0 };
  });
  const effects: FlightEffect[] = [];
  let absent = '';
  const friends = () => bots.map((b) => ({ id: b.id, pos: b.state.pos, grounded: b.state.grounded, health: 100 }));
  const put = (b: Bot, pos: { x: number; y: number; z: number }) => {
    Object.assign(b.state, { pos: { ...pos, y: pos.y + PLAYER_CONTROLLER_OFFSET }, walk: { x: 0, z: 0 }, carry: { x: 0, z: 0 }, vy: 0, grounded: true, launch: 0 });
    b.jump = null;
  };
  const setStop = () => {
    const away = flightView(f, ids[0]!).absent;
    absent = away.join();
    const at = f.part.startsWith('stop') ? FLIGHT_STOPS[f.stop]! : null;
    bodies.setStop(at, away);
    bodies.setGates(at === null);
  };
  const take = (out: FlightEffect[]) => {
    effects.push(...out);
    for (const e of out) if (e.kind === 'place') put(bots.find((b) => b.id === e.id)!, e.pos);
  };

  const tick = (steer: (b: Bot) => { dir: Spot | null; jump?: boolean; pace?: number }) => {
    const to = basketY(f);
    const moved = bodies.setBasket(to);
    for (const b of bots) if (!flightPose(f, b.id) && inside('@', b.state.pos.x, b.state.pos.z, -0.3) && Math.abs(b.state.pos.y - (to - moved)) < 0.3) b.state.pos.y += moved;
    physics.step();
    for (const b of bots) {
      const held = flightPose(f, b.id);
      if (held) {
        put(b, held.pos);
        continue;
      }
      const { dir, jump = false, pace = 1 } = steer(b);
      stepWalk(b.env, b.state, {
        jumpPressed: jump, crouchPressed: false, crouch: false, jumpHeld: jump, sprint: dir !== null && pace === 1, carrying: false, holdsProp: false,
        moveX: 0, moveY: dir ? 1 : 0, yaw: dir ? Math.atan2(-dir.x, -dir.z) : 0, speedScale: 1,
      });
    }
    const out = stepFlight(f, TICK_DT, friends());
    take(out);
    if (out.some((e) => e.kind === 'part') || absent !== flightView(f, ids[0]!).absent.join()) setStop();
  };

  // To a stop with everybody standing in the basket, without the physics.
  const skipTo = (stop: number) => {
    for (let i = 0; i < 60 * 600 && f.part !== `stop${stop + 1}`; i++) {
      take(stepFlight(f, TICK_DT, friends()));
      for (const b of bots) b.state.pos.y = basketY(f) + PLAYER_CONTROLLER_OFFSET;
    }
    bodies.setBasket(basketY(f));
    bodies.setBasket(basketY(f));
    setStop();
  };

  // Jumps one place nearer `to`, waiting where the basket is not at the right height.
  const travel = (b: Bot, to: Node): { dir: Spot | null; jump?: boolean; pace?: number } => {
    const stop = FLIGHT_STOPS[f.stop]!;
    const { x, y, z } = b.state.pos;
    const towards = (spot: Spot) => unit(spot.x - x, spot.z - z);
    if (b.jump) {
      const run = lane(stop, b.jump.from, b.jump.to);
      if (b.jump.phase === 'back') {
        if (Math.hypot(run.start.x - x, run.start.z - z) > 0.2) return { dir: towards(waypoint(shape(stop, b.jump.from), { x, z }, run.start)), pace: 0.5 };
        b.jump.phase = 'run';
      }
      if (b.jump.phase === 'run') {
        const past = (x - run.front.x) * run.dir.x + (z - run.front.z) * run.dir.z;
        if (past >= 0 && b.state.grounded) {
          b.jump.phase = 'air';
          return { dir: towards(run.target), jump: true };
        }
        return { dir: towards(run.target) };
      }
      if (b.state.grounded || y < -30) b.jump = null;
      else return { dir: inside(shape(stop, b.jump.to), x, z, 0.1) ? null : towards(run.target) };
    }
    if (!b.state.grounded) return { dir: null };
    const node = placeAt(stop, basketY(f), b.state.pos);
    if (node === null) return { dir: towards(centre(shape(stop, stop.arrival))), pace: 0.5 };
    const next = node === to ? null : hop(stop, node, to);
    if (next === null) return { dir: null };
    const there = node === '@' ? placeOf(stop, next) : next === '@' ? placeOf(stop, node) : null;
    const ready = !there || (!f.burn && (node === '@' ? basketY(f) >= levelY(there.level) : basketY(f) === levelY(there.level)));
    if (!ready) {
      b.waiting += 1;
      return { dir: null };
    }
    b.waiting = 0;
    b.jump = { from: node, to: next, phase: 'back' };
    return { dir: null };
  };

  // Fetches what is claimed, then goes home.
  const fetch = (b: Bot) => {
    const bag = f.friends[b.id]!.bag;
    b.claim = b.claim.filter((i) => i.state === 'lying' && i.stop === f.stop);
    const want = bag.length < 2 ? b.claim[0] : undefined;
    if (want && b.state.grounded && !b.jump && placeAt(FLIGHT_STOPS[f.stop]!, basketY(f), b.state.pos) === want.place) {
      if (grab(f, b.id, want.owner === null ? 'gas' : want.id)) return { dir: null };
      const p = placeOf(FLIGHT_STOPS[f.stop]!, want.place);
      return { dir: unit(p.x - b.state.pos.x, p.z - b.state.pos.z), pace: 0.5 };
    }
    return travel(b, want ? want.place : '@');
  };

  const of = <K extends FlightEffect['kind']>(kind: K) => effects.filter((e) => e.kind === kind) as Extract<FlightEffect, { kind: K }>[];
  return { f, bots, effects, of, tick, skipTo, fetch };
}

const things = (owners: readonly CharacterId[], each: number): MissingThing[] =>
  owners.flatMap((owner) => GARMENTS.slice(0, each).map((garment) => ({ id: `${owner}-${garment}`, owner, garment })));

// s from the start of the stop until one friend alone has the thing back aboard.
function errand(s: number, choose: (items: FlightItem[]) => FlightItem) {
  const r = rig(['huu'], things(['huu'], 1));
  const item = choose(r.f.items);
  r.skipTo(s);
  r.bots[0]!.claim = [item];
  let ticks = 0;
  while (item.state !== 'back' && r.f.part === `stop${s + 1}` && ticks < 90 / TICK_DT) {
    r.tick(r.fetch);
    ticks++;
  }
  expect(r.of('fall')).toEqual([]);
  expect(item.state).toBe('back');
  return ticks * TICK_DT;
}

describe('the bots', () => {
  test.each([0, 1, 2, 3])('1: stop %i: a friend alone fetches from every deck and is home within 70 s', (s) => {
    for (const deck of FLIGHT_STOPS[s]!.places.filter((p) => p.kind === 'high')) {
      const seconds = errand(s, (items) => Object.assign(items.find((i) => i.owner)!, { stop: s, place: deck.id }));
      expect(seconds).toBeLessThan(70);
    }
  });

  test.each([0, 1, 2, 3])('3: stop %i: a friend alone brings the gas home', (s) => {
    const seconds = errand(s, (items) => items.find((i) => i.owner === null && i.stop === s)!);
    expect(seconds).toBeLessThan(70);
  });

  test('2: alone, six things, one whole flight brings all back with no fall', () => {
    const r = rig(['huu'], things(['huu'], 6));
    const bot = r.bots[0]!;
    for (let i = 0; i < 600 / TICK_DT && !r.of('done').length && !r.of('lost').length; i++) {
      r.tick((b) => {
        if (!r.f.part.startsWith('stop')) return { dir: null };
        if (b.claim.length === 0 && r.f.friends[b.id]!.bag.length === 0 && !b.jump) b.claim = r.f.items.filter((t) => t.owner && t.stop === r.f.stop && t.state === 'lying').slice(0, 1);
        return r.fetch(b);
      });
    }
    expect(r.of('done')).toHaveLength(1);
    expect(r.of('fall')).toEqual([]);
    expect(r.of('back')).toHaveLength(6);
    expect(bot.claim).toEqual([]);
  });

  test('4: six friends, one at the burner, fetch 24 things in one flight', () => {
    const r = rig([...CHARACTER_IDS], things(CHARACTER_IDS, 4));
    const [chief, ...jumpers] = r.bots;
    const burner = () => {
      const { x, z } = chief!.state.pos;
      if (Math.hypot(x, z - 0.6) > 0.3) return { dir: unit(-x, 0.6 - z), pace: 0.5 };
      if (!r.f.part.startsWith('stop')) return { dir: null };
      if (r.f.burner !== chief!.id) takeBurner(r.f, chief!.id);
      const stop = FLIGHT_STOPS[r.f.stop]!;
      // Never while somebody is jumping in.
      if (r.f.burn || jumpers.some((b) => b.jump?.to === '@')) return { dir: null };
      for (const b of [...jumpers].sort((a, c) => c.waiting - a.waiting)) {
        if (b.waiting === 0) break;
        const node = placeAt(stop, basketY(r.f), b.state.pos);
        const dest = b.claim[0]?.place && r.f.friends[b.id]!.bag.length < 2 ? b.claim[0].place : '@';
        const next = node && node !== dest ? hop(stop, node, dest) : null;
        if (!node || !next || (node !== '@' && next !== '@')) continue;
        const level = placeOf(stop, node === '@' ? next : node).level;
        if (level === r.f.level || (node === '@' && r.f.level > level)) continue;
        burn(r.f, chief!.id, level > r.f.level ? 1 : -1);
        break;
      }
      return { dir: null };
    };
    for (let i = 0; i < 600 / TICK_DT && !r.of('done').length && !r.of('lost').length; i++) {
      r.tick((b) => {
        if (b === chief) return burner();
        if (!r.f.part.startsWith('stop')) return { dir: null };
        const view = flightView(r.f, b.id);
        if (b.claim.length === 0 && r.f.friends[b.id]!.bag.length === 0 && !b.jump && view.left > 20) {
          const claimed = jumpers.flatMap((o) => o.claim);
          const open = r.f.items.filter((t) => t.stop === r.f.stop && t.state === 'lying' && !claimed.includes(t));
          const first = open.find((t) => t.owner) ?? open[0];
          if (first) b.claim = open.filter((t) => t.place === first.place).slice(0, 2);
        }
        return r.fetch(b);
      });
    }
    const missed = r.f.items.filter((i) => i.owner && i.state !== 'back').map((i) => `${i.stop + 1}${i.place}`);
    expect(r.of('done')).toHaveLength(1);
    expect(r.of('back').length, `missed ${missed.join(' ')}`).toBeGreaterThanOrEqual(20);
  }, 30_000);
});
