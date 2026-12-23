import RAPIER from '@dimforge/rapier3d-compat';
import { afterEach, beforeAll, describe, expect, test } from 'vitest';
import {
  ENEMY_MAX_ALIVE,
  ENEMY_PACE_CALM_ALIVE,
  ENEMY_PACE_CALM_SECONDS,
  ENEMY_PACE_IDLE_SECONDS,
  ENEMY_PACE_SMALL_CALM_SECONDS,
  ENEMY_PACE_SMALL_FIRST_SECONDS,
  ENEMY_PACE_SMALL_GROUP,
  ENEMY_PACE_MIN,
  ENEMY_PACE_RANGE,
  ENEMY_PACE_REMOVE,
  ENEMY_PACE_SIGHT,
  TICK_RATE,
} from './constants';
import type { Box, BuiltCourse, GroundBox } from './course';
import { buildSegment } from './segments';
import { buildCourse } from './courses/build';
import { ARRIVAL_ROUTES, arrival } from './courses/arrival';
import { ARRIVAL_ZONES } from './courses/terminalLayout';
import { createEnemies, type Enemies, type EnemyEvent, type EnemySnapshot, type EnemyTarget } from './enemies';
import { enemyNavOf } from './enemyNav';
import { IDENTITY, deepFreeze, vec3, type Vec3 } from './math';
import { buildStatics } from './statics';

beforeAll(async () => {
  await RAPIER.init();
});

const frees: (() => void)[] = [];
afterEach(() => {
  for (const free of frees.splice(0)) free();
});

const box = (x0: number, x1: number, z0: number, z1: number, bottom: number, top: number): Box => ({
  center: vec3((x0 + x1) / 2, (top + bottom) / 2, (z0 + z1) / 2),
  halfExtents: vec3((x1 - x0) / 2, (top - bottom) / 2, (z1 - z0) / 2),
  rot: IDENTITY,
});
const straight = buildCourse({ id: 'pace-straight', segments: [{ type: 'road', length: 300 }], targetTime: 100 });
let made = 0;
// An open floor 160 m square.
function field(walls: Box[] = []): BuiltCourse {
  const ground: GroundBox[] = [{ ...box(-80, 80, -80, 80, -1, 0), surface: 'road' }];
  return deepFreeze({ ...straight, id: `pace-${made++}`, ground, walls, props: [], pickups: [], terrain: [], enemyNav: true as const });
}
// Walls all round (x, z): nobody there is seen or reached.
const pen = (x: number, z: number, r = 2): Box[] => [
  box(x - r, x + r, z - r - 0.3, z - r, 0, 3),
  box(x - r, x + r, z + r, z + r + 0.3, 0, 3),
  box(x - r - 0.3, x - r, z - r, z + r, 0, 3),
  box(x + r, x + r + 0.3, z - r, z + r, 0, 3),
];
const at = (id: number, x: number, z: number, y = 0): EnemyEvent => ({ id, along: id, side: 1, at: { x, z, y } });
const friend = (id: string, x: number, z: number, y = 0): EnemyTarget => ({ id, feet: vec3(x, y, z) });
// Three together: too many for the gentle start of a small group.
const crew = (x: number, z: number) => [friend('p', x, z), friend('q', x, z), friend('r', x, z)];

function run(course: BuiltCourse, plan: readonly EnemyEvent[]) {
  const physics = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  const statics = buildStatics(RAPIER, physics, course);
  const enemies: Enemies = createEnemies(RAPIER, physics, course.route, plan, 1, statics.surfaceOf, enemyNavOf(course), true);
  physics.step();
  frees.push(() => physics.free());
  const known = new Set<number>();
  const born: EnemySnapshot[] = [];
  const step = (targets: readonly EnemyTarget[]): EnemySnapshot[] => {
    enemies.step(vec3(0, 0, 0), targets);
    physics.step();
    const list = enemies.snapshot() ?? [];
    for (const e of list) {
      if (!known.has(e.id)) born.push(e);
      known.add(e.id);
    }
    return list;
  };
  const wait = (seconds: number, targets: readonly EnemyTarget[]) => {
    let list: EnemySnapshot[] = [];
    for (let i = 0; i < Math.round(seconds * TICK_RATE); i++) list = step(targets);
    return list;
  };
  return { enemies, born, step, wait };
}

describe('P1: when an event fires', () => {
  const me = crew(0, 0);

  test('its numbers', () => {
    expect([ENEMY_PACE_RANGE, ENEMY_PACE_MIN, ENEMY_PACE_SIGHT, ENEMY_PACE_REMOVE, ENEMY_PACE_CALM_SECONDS, ENEMY_PACE_CALM_ALIVE]).toEqual([35, 14, 20, 60, 20, 3]);
  });

  test('with a friend within 35 m, whatever its place along the route', () => {
    const near = run(field(), [{ ...at(0, 0, -30), along: 290 }]);
    expect(near.wait(0.1, me)).toHaveLength(1);
    const far = run(field(), [at(0, 0, -40)]);
    expect(far.wait(3, me)).toHaveLength(0);
  });

  test('never with a friend closer than 14 m, even behind a wall', () => {
    const world = run(field([box(-10, 10, -6.3, -6, 0, 3)]), [at(0, 0, -12)]);
    expect(world.wait(3, me)).toHaveLength(0);
  });

  test('never in plain sight under 20 m; behind a wall it does', () => {
    expect(run(field(), [at(0, 0, -17)]).wait(3, me)).toHaveLength(0);
    expect(run(field([box(-10, 10, -8.3, -8, 0, 3)]), [at(0, 0, -17)]).wait(0.1, me)).toHaveLength(1);
  });

  test('only with a way to a friend of 40 m at most', () => {
    // A wall between them, open far to one side.
    const around = run(field([box(-30, 30, -15.3, -15, 0, 3)]), [at(0, 0, -25)]);
    expect(around.wait(5, me)).toHaveLength(0);
    expect(run(field(pen(0, 0)), [at(0, 0, -30)]).wait(5, me)).toHaveLength(0);
  });

  test('not while nobody is on foot', () => {
    expect(run(field(), [at(0, 0, -30)]).wait(2, [])).toHaveLength(0);
  });
});

describe('P2: how many and how fast', () => {
  const plan = Array.from({ length: 12 }, (_, i) => at(i, 25 * Math.cos((i * Math.PI) / 6), 25 * Math.sin((i * Math.PI) / 6)));
  const me = crew(0, 0);

  test('at most one new a second, at most 3 alive for 20 s, then the cap', () => {
    const world = run(field(), plan);
    const counts: number[] = [];
    for (let i = 0; i < 40 * TICK_RATE; i++) counts.push(world.step(me).length);
    for (let i = 0; i < counts.length; i++) expect(counts[i]! - (counts[i - TICK_RATE] ?? 0), `tick ${i}`).toBeLessThanOrEqual(1);
    expect(Math.max(...counts.slice(0, ENEMY_PACE_CALM_SECONDS * TICK_RATE))).toBe(ENEMY_PACE_CALM_ALIVE);
    expect(Math.max(...counts)).toBe(ENEMY_MAX_ALIVE);
  });

  test('one or two friends: nobody for 12 s, then one at a time until 30 s', () => {
    expect([ENEMY_PACE_SMALL_GROUP, ENEMY_PACE_SMALL_FIRST_SECONDS, ENEMY_PACE_SMALL_CALM_SECONDS]).toEqual([2, 12, 30]);
    for (const group of [me.slice(0, 1), me.slice(0, 2)]) {
      const world = run(field(), plan);
      const counts: number[] = [];
      for (let i = 0; i < 45 * TICK_RATE; i++) counts.push(world.step(group).length);
      expect(Math.max(...counts.slice(0, ENEMY_PACE_SMALL_FIRST_SECONDS * TICK_RATE - 1))).toBe(0);
      expect(counts[(ENEMY_PACE_SMALL_FIRST_SECONDS + 1) * TICK_RATE]).toBe(1);
      expect(Math.max(...counts.slice(0, ENEMY_PACE_SMALL_CALM_SECONDS * TICK_RATE))).toBe(1);
      expect(Math.max(...counts)).toBeGreaterThan(1);
    }
  });

  test('a restart is calm again', () => {
    const world = run(field(), plan);
    world.wait(30, me);
    world.enemies.rearm(vec3(0, 0, 0));
    expect(world.wait(10, me).length).toBeLessThanOrEqual(ENEMY_PACE_CALM_ALIVE);
  });
});

describe('P3: leaving them behind', () => {
  test('one is removed when every friend is over 60 m away, and fires again on return', () => {
    const world = run(field(), [at(0, 0, -30)]);
    const home = crew(0, 0);
    expect(world.wait(0.1, home)).toHaveLength(1);
    // One friend near holds it.
    expect(world.wait(0.2, [friend('p', 0, 70), friend('q', 30, -10)])).toHaveLength(1);
    expect(world.wait(0.2, [friend('p', 0, 75), friend('q', 75, -20)])).toHaveLength(0);
    expect(world.wait(2, home)).toHaveLength(1);
    expect(world.born).toHaveLength(2);
  });

  test('one left with no way to anyone is removed after 6 s out of sight, and fires again', () => {
    expect(ENEMY_PACE_IDLE_SECONDS).toBe(6);
    const world = run(field(pen(30, -10)), [at(0, 0, -30)]);
    expect(world.wait(0.1, crew(0, 0))).toHaveLength(1);
    expect(world.wait(5, crew(30, -10))).toHaveLength(1);
    expect(world.wait(1.5, crew(30, -10))).toHaveLength(0);
    expect(world.wait(2, crew(0, 0))).toHaveLength(1);
  });

  test('one that can be seen stays, and holds no calm place', () => {
    const low = [box(28, 32, -12.3, -12, 0, 1.1), box(28, 32, -8, -7.7, 0, 1.1), box(27.7, 28, -12, -8, 0, 1.1), box(32, 32.3, -12, -8, 0, 1.1)];
    const world = run(field(low), [at(0, 0, -30), at(1, 30, 12)]);
    const [first] = world.wait(0.1, [friend('p', 0, 0)].concat(crew(0, 0).slice(1)));
    expect(first).toBeDefined();
    const list = world.wait(12, crew(30, -10));
    expect(list.map((e) => e.id)).toContain(first!.id);
  });

  test('one that was knocked out never fires again', () => {
    const world = run(field(), [at(0, 0, -30)]);
    const home = crew(0, 0);
    const [e] = world.wait(0.1, home);
    expect(world.enemies.knocks({ pos: vec3(e!.x, e!.y, e!.z), rot: IDENTITY, half: vec3(1, 1, 2) }, 10)).toBe(1);
    world.wait(5, home);
    world.wait(0.2, [friend('p', 0, 75)]);
    expect(world.wait(3, home)).toHaveLength(0);
    expect(world.born).toHaveLength(1);
  });
});

// Friends walking the arrival's routes at 4.5 m/s, `lag` s behind one another.
const LOUNGE = 4;
const SPEED = 4.5;
function along(id: string, seconds: number): Vec3 {
  const points = ARRIVAL_ROUTES.find((r) => r.id === id)!.points;
  let left = Math.max(0, seconds) * SPEED;
  for (let i = 0; i + 1 < points.length; i++) {
    const a = points[i]!;
    const b = points[i + 1]!;
    const d = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    if (left <= d) return vec3(a.x + ((b.x - a.x) * left) / d, a.y + ((b.y - a.y) * left) / d, a.z + ((b.z - a.z) * left) / d);
    left -= d;
  }
  return points.at(-1)!;
}
const walk = (routes: readonly string[], seconds: number) => {
  const world = run(arrival, arrival.enemySpawns!);
  const friends: EnemyTarget[][] = [];
  const lists: EnemySnapshot[][] = [];
  for (let t = 0; t < seconds * TICK_RATE; t++) {
    const targets = routes.map((id, i) => ({ id: `p${i}`, feet: along(id, t / TICK_RATE - 0.4 * i) }));
    friends.push(targets);
    lists.push(world.step(targets));
  }
  return { ...world, friends, lists };
};
const eventOf = (e: EnemySnapshot) => arrival.enemySpawns!.reduce((best, s) => (Math.hypot(s.at!.x - e.x, s.at!.z - e.z) < Math.hypot(best.at!.x - e.x, best.at!.z - e.z) ? s : best));
const apron = (s: EnemyEvent) => s.at!.z > 26 && s.at!.x < 40 && s.at!.y! < 1;
const metBy = (world: ReturnType<typeof walk>, i: number) =>
  new Set(world.lists.flatMap((list, t) => list.filter((e) => Math.hypot(e.x - world.friends[t]![i]!.feet.x, e.z - world.friends[t]![i]!.feet.z) < 20).map((e) => e.id))).size;

describe('P4: on the arrival', () => {
  test('a group on the taxi route never has a slot held by an apron enemy', () => {
    const world = walk(['taxi', 'taxi', 'taxi'], 55);
    expect(world.born.length).toBeGreaterThanOrEqual(6);
    for (const e of world.born) expect(apron(eventOf(e)), `${e.x},${e.z}`).toBe(false);
    for (const [t, list] of world.lists.entries()) {
      for (const e of list) expect(world.friends[t]!.some((f) => Math.hypot(e.x - f.feet.x, e.y - f.feet.y, e.z - f.feet.z) <= ENEMY_PACE_REMOVE + 1), `tick ${t}`).toBe(true);
    }
  }, 60_000);

  test('a friend alone on route 3 meets enemies, upstairs and on the apron', () => {
    const world = walk(['service'], 75);
    // Alone: one at a time for the first 30 s.
    expect(metBy(world, 0)).toBeGreaterThanOrEqual(4);
    expect(world.born.some((e) => e.y > 4)).toBe(true);
    expect(world.born.some((e) => apron(eventOf(e)))).toBe(true);
  }, 60_000);

  test('friends split over two routes, two on each, both meet enemies', () => {
    const world = walk(['taxi', 'service', 'taxi', 'service'], 70);
    expect(metBy(world, 0)).toBeGreaterThanOrEqual(3);
    expect(metBy(world, 1)).toBeGreaterThanOrEqual(3);
  }, 60_000);

  const zones: [string, Vec3][] = [
    ['start', arrival.playerStart!.pos],
    ['hall', vec3(0, 0, -10)],
    ['passport', vec3(5, 0, 9)],
    ['baggage', vec3(-27, 0, 21)],
    ['duty-free', vec3(26, 0, 8)],
    ['lounge', vec3(5, LOUNGE, 10)],
    ['bridge+cabin', vec3(-8, 3.5, 58)],
    ['apron', vec3(5, 0, 40)],
  ];

  test('a place stands for each zone', () => {
    expect([...new Set(ARRIVAL_ZONES.map((z) => z.name))].every((name) => zones.some(([n]) => n === name))).toBe(true);
  });

  test.each(zones)('standing at %s, every enemy sets off within 3 s', (name, feet) => {
    for (const count of [1, 3]) {
      const world = run(arrival, arrival.enemySpawns!);
      const me = Array.from({ length: count }, (_, i) => ({ id: `p${i}`, feet }));
      const idle = new Map<number, number>();
      for (let t = 0; t < 120 * TICK_RATE; t++) {
        for (const e of world.step(me)) {
          idle.set(e.id, e.state === 'idle' ? (idle.get(e.id) ?? 0) + 1 : 0);
          expect(idle.get(e.id), `${name} ${count} enemy ${e.id} at ${e.x},${e.z} tick ${t}`).toBeLessThanOrEqual(3 * TICK_RATE);
        }
      }
      if (name === 'start') expect(world.born.length).toBeGreaterThan(0);
    }
  }, 60_000);

  test('the start is calm', () => {
    const world = run(arrival, arrival.enemySpawns!);
    const start = arrival.playerStart!.pos;
    const me = [{ id: 'p', feet: start }];
    let before = 0;
    for (let t = 0; t < ENEMY_PACE_CALM_SECONDS * TICK_RATE; t++) {
      const born = world.born.length;
      const list = world.step(me);
      expect(list.length).toBeLessThanOrEqual(1);
      for (const e of world.born.slice(born)) expect(Math.hypot(e.x - start.x, e.z - start.z)).toBeGreaterThanOrEqual(ENEMY_PACE_MIN - 0.3);
      before = list.length;
    }
    expect(before).toBeGreaterThan(0);
  }, 60_000);

  test('the same walk gives the same enemies', () => {
    expect(JSON.stringify(walk(['taxi', 'service'], 25).lists)).toBe(JSON.stringify(walk(['taxi', 'service'], 25).lists));
  }, 60_000);
});

describe('an enemy kept for another', () => {
  test('is left alone by the pacing and by a rearm', () => {
    const world = run(field(), []);
    const id = world.enemies.add(vec3(70, 0, 70), 0, 100);
    world.wait(ENEMY_PACE_IDLE_SECONDS + 1, crew(-70, -70));
    expect(world.enemies.get(id)).not.toBeNull();
    world.enemies.rearm(vec3(0, 0, 0));
    expect(world.enemies.get(id)).not.toBeNull();
  });
});
