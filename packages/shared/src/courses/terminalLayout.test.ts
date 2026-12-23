import RAPIER from '@dimforge/rapier3d-compat';
import { afterEach, beforeAll, describe, expect, test } from 'vitest';
import { GRAVITY, PLAYER_HEIGHT, PLAYER_JUMP_SPEED, TICK_RATE } from '../constants';
import type { Box } from '../course';
import { enemyNavOf } from '../enemyNav';
import { rotate, sub, vec3, type Vec3 } from '../math';
import { surfaceYAt } from '../surfaceHeight';
import { createWorld, type World } from '../world';
import { ARRIVAL_EVENTS_PER_ROUTE, ARRIVAL_ROUTES, arrival } from './arrival';
import { walkTo } from './soloRig';
import { ARRIVAL_FURNITURE, ARRIVAL_OPENINGS, ARRIVAL_STAIRS, ARRIVAL_STRUCTURES, ARRIVAL_WALL_BOXES, ARRIVAL_ZONES, BRIDGE, CABIN, LOUNGE_FLOOR, ROOM_HEIGHT, TERMINAL, type ArrivalZone, type Furniture, type FurnitureKind, type ZoneName } from './terminalLayout';

beforeAll(async () => {
  await RAPIER.init();
});

const worlds: World[] = [];
afterEach(() => {
  for (const world of worlds.splice(0)) world.dispose();
});
const make = (): World => {
  const world = createWorld(RAPIER, { courseId: 'arrival', vehicleId: 'lodgy', story: true });
  worlds.push(world);
  world.addPlayer('p1');
  return world;
};
const idle = (world: World, ticks: number) => {
  for (let i = 0; i < ticks; i++) world.step(new Map());
};
const feet = (world: World) => world.snapshot().players[0]!.pos;

const inBox = (p: Vec3, box: Box, grow = 0): boolean => {
  const local = rotate({ x: -box.rot.x, y: -box.rot.y, z: -box.rot.z, w: box.rot.w }, sub(p, box.center));
  return Math.abs(local.x) < box.halfExtents.x + grow && Math.abs(local.y) < box.halfExtents.y + grow && Math.abs(local.z) < box.halfExtents.z + grow;
};
const solids = [...arrival.ground, ...arrival.walls];
const solidAt = (p: Vec3) => solids.some((box) => inBox(p, box));

const nav = () => enemyNavOf(arrival);
let fromStart: ReturnType<ReturnType<typeof nav>['field']> = null;
const walked = (p: Vec3): number | null => {
  fromStart ??= nav().field(arrival.playerStart!.pos, Infinity);
  return nav().distance(fromStart!, p);
};

// The footprint of a piece turned by a multiple of 90 degrees.
const footprint = (f: Furniture) => {
  const side = Math.abs(Math.sin(f.yaw)) > 0.5;
  const w = side ? f.size.z : f.size.x;
  const d = side ? f.size.x : f.size.z;
  return { x0: f.center.x - w / 2, x1: f.center.x + w / 2, z0: f.center.z - d / 2, z1: f.center.z + d / 2, y0: f.center.y - f.size.y / 2, y1: f.center.y + f.size.y / 2 };
};
const of = (...kinds: FurnitureKind[]) => ARRIVAL_FURNITURE.filter((f) => kinds.includes(f.kind)).map(footprint);

describe('L1: the plan', () => {
  test('the terminal is x -40..40, z -24..26, 8 m high, and the district reaches z 100', () => {
    expect([TERMINAL.x0, TERMINAL.x1, TERMINAL.z1, TERMINAL.z0, TERMINAL.height]).toEqual([-40, 40, -24, 26, 8]);
    expect(Math.max(...arrival.ground.map((g) => g.center.z + g.halfExtents.z))).toBe(100);
  });

  test('the lounge is a slab 0.3 m thick at 4 m, open over the baggage stairs, with solid floors in the bridge and the cabin', () => {
    for (const [x, z] of [[0, 15], [-20, 24], [30, 6], [-39, 18]] as const) expect(surfaceYAt(arrival, x, z)).toBeCloseTo(LOUNGE_FLOOR, 6);
    expect(solidAt(vec3(0, 3.6, 15))).toBe(false);
    expect(solidAt(vec3(0, 3.8, 15))).toBe(true);
    expect(surfaceYAt(arrival, -36, 18)!).toBeLessThan(3);
    expect(surfaceYAt(arrival, 7.5, 26.01)!).toBeCloseTo(BRIDGE.from, 2);
    expect(surfaceYAt(arrival, 7.5, 56.29)!).toBeCloseTo(BRIDGE.to, 2);
    expect(surfaceYAt(arrival, -10, 58)!).toBeCloseTo(CABIN.floor, 6);
  });

  test('every opening is open, and solid just beside it', () => {
    for (const o of ARRIVAL_OPENINGS) {
      const at = (s: number, y: number) => (o.axis === 'x' ? vec3(s, y, o.at) : vec3(o.at, y, s));
      for (const s of [o.from + 0.05, (o.from + o.to) / 2, o.to - 0.05]) {
        for (const up of [0.1, 1, Math.min(2, o.y1 - o.y0 - 0.05)]) expect(solids.some((b) => inBox(at(s, o.y0 + up), b) && b.center.y + b.halfExtents.y > o.y0 + 0.05), `${o.id} ${s} ${up}`).toBe(false);
      }
      if (!o.id.startsWith('exit')) expect([o.from - 0.05, o.to + 0.05].every((s) => solidAt(at(s, o.y0 + 1))), o.id).toBe(true);
    }
  });

  test('a lintel closes each way through from its head to the ceiling, clear of a jumping player', () => {
    const jump = PLAYER_HEIGHT + PLAYER_JUMP_SPEED ** 2 / (2 * GRAVITY);
    const heads = (id: string) => ARRIVAL_OPENINGS.find((o) => o.id === id)!.y1;
    for (const id of ['exit-west', 'exit-centre', 'exit-east']) expect(heads(id)).toBe(3.6);
    for (const id of ['hall-baggage', 'hall-passport', 'hall-duty-free', 'passport-baggage', 'passport-duty-free']) {
      expect(heads(id), id).toBe(3);
      expect(heads(id)).toBeGreaterThan(jump);
    }
    expect([heads('staff-door'), heads('gate-door')]).toEqual([2.6, 6.5]);
    const over = ARRIVAL_OPENINGS.filter((o) => !['cabin-door', 'stair-door'].includes(o.id));
    expect(ARRIVAL_WALL_BOXES.lintels).toHaveLength(over.length);
    for (const box of ARRIVAL_WALL_BOXES.lintels) expect(arrival.walls).toContain(box);
    for (const o of over) {
      const top = o.id.startsWith('exit') || o.at === TERMINAL.z0 ? TERMINAL.height : ROOM_HEIGHT;
      const mid = (o.from + o.to) / 2;
      for (const y of [o.y1 + 0.05, top - 0.05]) expect(solidAt(o.axis === 'x' ? vec3(mid, y, o.at) : vec3(o.at, y, mid)), `${o.id} ${y}`).toBe(true);
    }
  });

  test('the zones are the eight of the plan less the outside, and no room is a dead end', () => {
    const names = [...new Set(ARRIVAL_ZONES.map((z) => z.name))].sort();
    expect(names).toEqual(['apron', 'baggage', 'bridge+cabin', 'duty-free', 'hall', 'lounge', 'passport']);
    const ways = (name: ZoneName) => [...ARRIVAL_OPENINGS, ...ARRIVAL_STAIRS].filter((w) => w.between.includes(name) && w.between[0] !== w.between[1]).length;
    for (const name of names.filter((n) => n !== 'apron')) expect(ways(name), name).toBeGreaterThanOrEqual(2);
  });

  test('the stairs rise 0.25 m a step, 4 m wide inside and 1.6 m to the plane', () => {
    for (const s of ARRIVAL_STAIRS) {
      expect(s.rise).toBe(0.25);
      expect(s.x1 - s.x0).toBeCloseTo(s.id === 'aircraft-stair' ? 1.6 : 4, 6);
      const dir = Math.sign(s.zFoot - s.zTop);
      for (let k = 0; k < s.top / s.rise; k++) expect(surfaceYAt(arrival, (s.x0 + s.x1) / 2, s.zTop + dir * (k + 0.5) * s.tread), `${s.id} ${k}`).toBeCloseTo(s.top - k * s.rise, 6);
    }
  });

  test('each piece of furniture is a solid box, none into another or into a wall', () => {
    expect(ARRIVAL_WALL_BOXES.furniture).toHaveLength(ARRIVAL_FURNITURE.length);
    for (const box of ARRIVAL_WALL_BOXES.furniture) expect(arrival.walls).toContain(box);
    const boxes = ARRIVAL_FURNITURE.map((f) => ({ f, ...footprint(f) }));
    const walls = [...ARRIVAL_WALL_BOXES.terminal, ...ARRIVAL_WALL_BOXES.interior, ...ARRIVAL_WALL_BOXES.bridge];
    for (const [i, a] of boxes.entries()) {
      for (const b of boxes.slice(i + 1)) {
        const apart = a.x1 <= b.x0 + 1e-6 || b.x1 <= a.x0 + 1e-6 || a.z1 <= b.z0 + 1e-6 || b.z1 <= a.z0 + 1e-6 || a.y1 <= b.y0 + 1e-6 || b.y1 <= a.y0 + 1e-6;
        expect(apart, `${a.f.kind} ${a.f.center.x},${a.f.center.z} and ${b.f.kind} ${b.f.center.x},${b.f.center.z}`).toBe(true);
      }
      for (const w of walls) {
        const apart = a.x1 <= w.center.x - w.halfExtents.x + 1e-6 || a.x0 >= w.center.x + w.halfExtents.x - 1e-6 || a.z1 <= w.center.z - w.halfExtents.z + 1e-6 || a.z0 >= w.center.z + w.halfExtents.z - 1e-6 || a.y1 <= w.center.y - w.halfExtents.y + 1e-6 || a.y0 >= w.center.y + w.halfExtents.y - 1e-6;
        expect(apart, `${a.f.kind} ${a.f.center.x},${a.f.center.z} in a wall`).toBe(true);
      }
    }
  });

  test('the big models are placed where the plan puts them', () => {
    const at = (kind: string) => ARRIVAL_STRUCTURES.filter((s) => s.kind === kind).map((s) => [s.pos.x, s.pos.z]);
    expect(at('airliner')).toEqual([[-7, 58]]);
    expect(at('jetbridge')).toEqual([[7.5, 26]]);
  });
});

describe('L2: widths and headroom', () => {
  test('no enemy spot or pickup lies in a solid, and every spot has a way to the start', () => {
    const nav = enemyNavOf(arrival);
    const field = nav.field(arrival.playerStart!.pos, Infinity)!;
    for (const e of arrival.enemySpawns!) {
      const at = vec3(e.at!.x, e.at!.y!, e.at!.z);
      for (const up of [0.2, 0.7, 1.3]) expect(solidAt(vec3(at.x, at.y + up, at.z)), `event ${e.id}`).toBe(false);
      expect(nav.distance(field, at), `event ${e.id}`).not.toBeNull();
    }
    for (const { id, pose: { pos } } of arrival.pickups) expect(solidAt(vec3(pos.x, pos.y + 0.2, pos.z)), id).toBe(false);
  });

  // A slot a player can slip into and barely fits is where one catches: every gap is too narrow to enter, or a way through.
  test('no two pieces, and no piece and wall, stand 0.5 to 0.9 m apart', () => {
    const plain = (b: Box) => Math.abs(b.rot.x) + Math.abs(b.rot.z) < 1e-6;
    const extent = (b: Box) => {
      const side = Math.abs(b.rot.y) > 0.5 && Math.abs(b.rot.y) < 0.9;
      const hx = side ? b.halfExtents.z : b.halfExtents.x;
      const hz = side ? b.halfExtents.x : b.halfExtents.z;
      return { x0: b.center.x - hx, x1: b.center.x + hx, y0: b.center.y - b.halfExtents.y, y1: b.center.y + b.halfExtents.y, z0: b.center.z - hz, z1: b.center.z + hz };
    };
    const all = arrival.walls.filter(plain).map(extent);
    const bad: string[] = [];
    for (const [i, box] of ARRIVAL_WALL_BOXES.furniture.entries()) {
      // The plane's rows are its legroom, open onto the aisle.
      if (ARRIVAL_FURNITURE[i]!.kind === 'plane-seats') continue;
      const a = extent(box);
      for (const b of all) {
        if (Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) < 0.3) continue;
        for (const [u, v] of [['x', 'z'], ['z', 'x']] as const) {
          const low = Math.max(a[`${v}0`], b[`${v}0`]);
          const high = Math.min(a[`${v}1`], b[`${v}1`]);
          if (high - low < 0.05) continue;
          const from = Math.min(a[`${u}1`], b[`${u}1`]);
          const to = Math.max(a[`${u}0`], b[`${u}0`]);
          if (to - from < 0.5 || to - from >= 0.9 - 1e-6) continue;
          // Something else may stand in it.
          const mid = { [u]: (from + to) / 2, [v]: (low + high) / 2 } as Record<'x' | 'z', number>;
          if (all.some((c) => mid.x >= c.x0 && mid.x <= c.x1 && mid.z >= c.z0 && mid.z <= c.z1 && c.y0 < a.y0 + 1 && c.y1 > a.y0 + 0.3)) continue;
          const f = ARRIVAL_FURNITURE[i]!;
          bad.push(`${f.kind} ${f.center.x},${f.center.z} y${a.y0}: ${(to - from).toFixed(2)} m along ${u} to ${((b.x0 + b.x1) / 2).toFixed(2)},${((b.z0 + b.z1) / 2).toFixed(2)}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });

  test('passport lanes are 1.6 m or more', () => {
    for (const z of [13, 16]) {
      const across = of('passport-booth', 'queue-belt').filter((f) => f.z0 < z && f.z1 > z).sort((a, b) => a.x0 - b.x0);
      expect(across).toHaveLength(4);
      for (const [from, to] of [[-12, across[0]!.x0], ...across.slice(1).map((f, i) => [across[i]!.x1, f.x0]), [across.at(-1)!.x1, 12]] as const) expect(to - from).toBeGreaterThanOrEqual(1.6);
    }
  });

  test('duty-free aisles are 1.8 m or more and the shelves 1.6 m high', () => {
    const shelves = of('shelf-goods', 'shelf-bottles');
    expect(shelves.length).toBeGreaterThanOrEqual(12);
    for (const s of shelves) expect(s.y1 - s.y0).toBeCloseTo(1.6, 6);
    for (const a of shelves) {
      for (const b of shelves) {
        if (b.x0 > a.x0 && a.z0 < b.z1 && b.z0 < a.z1) expect(b.x0 - a.x1).toBeGreaterThanOrEqual(1.8);
        if (b.z0 > a.z1 - 1e-6 && a.x0 < b.x1 && b.x0 < a.x1 && b.z0 - a.z1 > 0.05) expect(b.z0 - a.z1).toBeGreaterThanOrEqual(1.8);
      }
    }
  });

  test('the cabin aisle is 1.2 m or more', () => {
    const seats = of('plane-seats', 'galley');
    const left = Math.max(...seats.filter((s) => s.z0 < 58).map((s) => s.z1));
    const right = Math.min(...seats.filter((s) => s.z0 > 58).map((s) => s.z0));
    expect(right - left).toBeGreaterThanOrEqual(1.2 - 1e-9);
  });

  test('every open cell a friend can walk to, inside, on the bridge and in the plane, has 2 m of headroom', () => {
    const inside = (p: Vec3) => ARRIVAL_ZONES.some((z: ArrivalZone) => z.name !== 'apron' && p.x > z.x0 && p.x < z.x1 && p.z > z.z0 && p.z < z.z1);
    const low: string[] = [];
    let cells = 0;
    for (let n = 0; n < nav().nodes; n++) {
      const p = nav().position(n);
      if (!inside(p) || walked(p) === null) continue;
      cells++;
      for (const up of [0.45, 1, 1.5, 1.95]) if (solidAt(vec3(p.x, p.y + up, p.z))) low.push(`${p.x},${p.y.toFixed(2)},${p.z}+${up}`);
    }
    expect(cells).toBeGreaterThan(5000);
    expect(low.slice(0, 10)).toEqual([]);
  }, 60_000);
});

const ROOM_POINTS: readonly (readonly [string, number, number, number])[] = [
  ['hall', 0, -14, 0], ['hall west', -36, -20, 0], ['hall east', 36, -20, 0], ['café', 22, -3.6, 0], ['passport', 0, 8, 0], ['passport east', 10, 22, 0], ['baggage', -15, 20, 0], ['under the baggage stairs side', -39, 24, 0],
  ['duty-free', 26, 18, 0], ['duty-free far', 38.5, 18, 0], ['lounge west', -30, 18, 4], ['lounge east', 36, 16, 4], ['lounge gate', 9, 24, 4], ['bridge', 7.5, 40, 3.75], ['cabin aft', -23, 58, 3.5], ['cabin nose', 8, 57, 3.5],
  ['apron', 0, 36, 0], ['apron far', -60, 90, 0], ['under the wing', -10, 70, 0], ['outside the staff door', -30, 29, 0], ['forecourt', 0, -30, 0],
];

describe('L3: walking', () => {
  test('every room, pickup and route point is reached from the start on the walk grid', () => {
    for (const [name, x, z, y] of ROOM_POINTS) expect(walked(vec3(x, y, z)), name).not.toBeNull();
    for (const p of arrival.pickups) expect(walked(p.pose.pos), p.id).not.toBeNull();
    for (const r of ARRIVAL_ROUTES) for (const p of r.points) expect(walked(p), `${r.id} ${p.x},${p.y},${p.z}`).not.toBeNull();
  });

  test('the routes start at the start and cross the zones the plan names', () => {
    const visits = (id: string, zone: ZoneName) => {
      const pts = ARRIVAL_ROUTES.find((r) => r.id === id)!.points;
      return ARRIVAL_ZONES.filter((z) => z.name === zone).some((z) => pts.some((p) => p.x >= z.x0 && p.x <= z.x1 && p.z >= z.z0 && p.z <= z.z1 && p.y >= z.floor - 0.5 && p.y <= z.floor + 1.5));
    };
    for (const zone of ['passport', 'hall'] as const) expect(visits('taxi', zone), zone).toBe(true);
    for (const zone of ['passport', 'baggage', 'lounge', 'hall'] as const) expect(visits('carpark', zone), zone).toBe(true);
    for (const zone of ['passport', 'baggage', 'lounge', 'bridge+cabin', 'apron'] as const) expect(visits('service', zone), zone).toBe(true);
  });

  test.each(['taxi', 'carpark', 'service'])('a walker on the %s route never drops through a floor', (id) => {
    const world = make();
    idle(world, 10);
    const points = ARRIVAL_ROUTES.find((r) => r.id === id)!.points;
    for (let i = 1; i < points.length && points[i]!.z > -24; i++) {
      const to = points[i]!;
      expect(walkTo(world, 'p1', { x: to.x, z: to.z }, 0.5, 40), `${to.x}, ${to.z}`).toBe(true);
      expect(Math.abs(feet(world).y - to.y), `at ${to.x}, ${to.z}`).toBeLessThan(0.6);
    }
  }, 240_000);

  test('a friend put down on the slab, the bridge or in the cabin stays there', () => {
    const world = make();
    for (const [x, y, z] of [[0, 4, 15], [-39, 4, 18], [7.5, 4.05, 27], [7.5, 3.75, 41], [-10, 3.5, 58], [-22, 3.5, 60.3]] as const) {
      world.teleportPlayer('p1', vec3(x, y + 0.1, z));
      idle(world, TICK_RATE);
      expect(feet(world).y, `${x}, ${z}`).toBeGreaterThan(y - 0.15);
    }
  });

  test('a friend starts in the passport hall under the slab', () => {
    const world = make();
    idle(world, 30);
    expect(feet(world).y).toBeLessThan(0.3);
    expect(feet(world).y + PLAYER_HEIGHT).toBeLessThan(LOUNGE_FLOOR);
  });
});

describe('L4: enemies and pickups', () => {
  const spawns = arrival.enemySpawns ?? [];

  test('each event is at least 25 m of walking from the start, on a floor, and none at an end of the cabin aisle', () => {
    for (const e of spawns) {
      const at = vec3(e.at!.x, e.at!.y!, e.at!.z);
      expect(walked(at)!, `${at.x},${at.y},${at.z}`).toBeGreaterThanOrEqual(25);
      const floor = nav().position(nav().nodeAt(at));
      expect(Math.abs(floor.y - at.y), `${at.x},${at.z}`).toBeLessThan(0.35);
      expect(solidAt(vec3(at.x, at.y + 0.9, at.z))).toBe(false);
      if (at.y > 3 && at.z > CABIN.z0 && at.z < CABIN.z1) expect(at.x > -20 && at.x < 5, `${at.x}`).toBe(true);
    }
  });

  test('a third of the events lie on each route, some upstairs and some in front of the doors', () => {
    expect(spawns).toHaveLength(3 * ARRIVAL_EVENTS_PER_ROUTE);
    expect(spawns.some((e) => e.at!.y! > 3)).toBe(true);
    expect(spawns.some((e) => e.at!.z < -24)).toBe(true);
  });

  test('ammo lies outside twice, in the duty-free and in the cabin, and a health kit behind the café counter', () => {
    const at = (kind: string) => arrival.pickups.filter((p) => p.kind === kind).map((p) => p.pose.pos);
    expect(at('ammo')).toHaveLength(4);
    expect(at('ammo').some((p) => p.x > 12 && p.x < 40 && p.z > 4 && p.z < 26 && p.y < 1)).toBe(true);
    expect(at('ammo').some((p) => Math.abs(p.y - CABIN.floor) < 0.1 && p.z > CABIN.z0 && p.z < CABIN.z1)).toBe(true);
    const [kit] = at('healthKit');
    const counter = of('cafe-counter');
    expect(kit!.x).toBeGreaterThan(counter[0]!.x0);
    expect(kit!.z).toBeGreaterThan(Math.max(...counter.map((c) => c.z1)));
  });
});
