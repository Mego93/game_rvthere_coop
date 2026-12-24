import RAPIER from '@dimforge/rapier3d-compat';
import { afterEach, beforeAll, describe, expect, test } from 'vitest';
import { GRAVITY, PLAYER_HEIGHT, PLAYER_JUMP_SPEED, PLAYER_RADIUS, PLAYER_STEP_HEIGHT } from '../constants';
import type { BuiltCourse } from '../course';
import { NEUTRAL_INPUT } from '../protocol';
import { buildStatics } from '../statics';
import { createWorld, type World } from '../world';
import * as shared from '../index';
import { casino } from './casino';
import {
  CASINO_CLOTH, CASINO_FLOORS, CASINO_LUIZ, CASINO_PEOPLE, CASINO_PLACES, CASINO_RED, CASINO_ROOM, CASINO_SOLIDS, CASINO_START, CASINO_TABLE, CASINO_WHEEL, CASINO_WHEEL_ORDER, casinoFloorAt,
} from './casinoLayout';
import { ROOM_CAR, palais } from './palais';
import {
  PALAIS_ASK, PALAIS_DANCES, PALAIS_FLOORS, PALAIS_LUIZ, PALAIS_PEOPLE, PALAIS_ROOMS, PALAIS_ROUND, PALAIS_SEATS, PALAIS_SERVICE, PALAIS_SOLIDS, PALAIS_START, PALAIS_TABLE, palaisFloorAt, roomFront, roomSolidBox,
  type RoomFloor, type RoomPerson, type RoomPlace, type RoomRect, type RoomSolid,
} from './palaisLayout';

interface Room {
  name: string;
  course: BuiltCourse;
  floors: readonly RoomFloor[];
  floorAt: (x: number, z: number) => number | null;
  solids: readonly RoomSolid[];
  people: readonly RoomPerson[];
  start: RoomPlace;
  // Where friends must be able to walk to and from.
  stands: Record<string, RoomPlace>;
  centres: RoomRect[];
}

const PALAIS: Room = {
  name: 'palais', course: palais, floors: PALAIS_FLOORS, floorAt: palaisFloorAt, solids: PALAIS_SOLIDS, people: PALAIS_PEOPLE, start: PALAIS_START, centres: Object.values(PALAIS_ROOMS),
  stands: {
    ...Object.fromEntries(PALAIS_SEATS.map((s) => [s.id, s.stand])),
    ...Object.fromEntries(PALAIS_DANCES.flatMap((d) => [[`${d.id} friend`, d.friend], [`${d.id} dancer`, d.dancer]])),
    ...PALAIS_ASK, finale: PALAIS_LUIZ.finale, cake: PALAIS_LUIZ.cake,
  },
};
const CASINO: Room = {
  name: 'casino', course: casino, floors: CASINO_FLOORS, floorAt: casinoFloorAt, solids: CASINO_SOLIDS, people: CASINO_PEOPLE, start: CASINO_START, centres: [CASINO_ROOM],
  stands: { ...Object.fromEntries(CASINO_PLACES.map((p) => [p.id, p])), luiz: CASINO_LUIZ },
};

const CELL = 0.1;
const STILL = { x: 0, y: 0, z: 0, w: 1 };
const worlds: World[] = [];
const physics = new Map<string, InstanceType<typeof RAPIER.World>>();
const reached = new Map<string, Set<string>>();
const key = (x: number, z: number) => `${Math.round(x / CELL)},${Math.round(z / CELL)}`;
const isWall = (s: RoomSolid) => s.key.includes('.wall');
const furniture = (room: Room) => room.solids.filter((s) => !isWall(s));

const fits = (room: Room, x: number, z: number): boolean => {
  const y = room.floorAt(x, z);
  if (y === null) return false;
  const ball = new RAPIER.Ball(PLAYER_RADIUS);
  return [PLAYER_STEP_HEIGHT + PLAYER_RADIUS + 0.02, PLAYER_HEIGHT - PLAYER_RADIUS].every((up) => physics.get(room.name)!.intersectionWithShape({ x, y: y + up, z }, STILL, ball) === null);
};
const flood = (room: Room): Set<string> => {
  const found = reached.get(room.name);
  if (found) return found;
  const free = new Map<string, number | null>();
  const height = (i: number, j: number) => {
    const at = `${i},${j}`;
    if (!free.has(at)) free.set(at, fits(room, i * CELL, j * CELL) ? room.floorAt(i * CELL, j * CELL) : null);
    return free.get(at)!;
  };
  const cells: [number, number][] = [[Math.round(room.start.x / CELL), Math.round(room.start.z / CELL)]];
  const seen = new Set([cells[0]!.join(',')]);
  for (const [i, j] of cells) {
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const next = `${i + di},${j + dj}`;
      const y = seen.has(next) ? null : height(i + di, j + dj);
      if (y === null || Math.abs(y - height(i, j)!) > PLAYER_STEP_HEIGHT) continue;
      seen.add(next);
      cells.push([i + di, j + dj]);
    }
  }
  reached.set(room.name, seen);
  return seen;
};

beforeAll(async () => {
  await RAPIER.init();
  for (const room of [PALAIS, CASINO]) {
    const world = new RAPIER.World({ x: 0, y: -GRAVITY, z: 0 });
    buildStatics(RAPIER, world, room.course);
    world.step();
    physics.set(room.name, world);
  }
});
afterEach(() => {
  for (const world of worlds.splice(0)) world.dispose();
});

describe.each([PALAIS, CASINO])('$name', (room) => {
  test('R1: everything solid is one list, and the course is solid nowhere else', () => {
    expect(room.course.walls).toEqual(room.solids.map(roomSolidBox));
    expect(room.course.ground).toHaveLength(room.floors.length + 1);
    expect((shared as unknown as Record<string, BuiltCourse>)[room.name]).toBe(room.course);
  });

  test('R2: things stand on the floor, inside the rooms, and not in each other', () => {
    const list = furniture(room);
    for (const s of list) {
      for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) expect(room.floorAt(s.x + dx * (s.w / 2 - 0.01), s.z + dz * (s.d / 2 - 0.01)), `${s.key} ${s.x},${s.z}`).not.toBeNull();
      for (const other of list) {
        if (other === s) continue;
        const [x, z] = [(s.w + other.w) / 2 - Math.abs(s.x - other.x), (s.d + other.d) / 2 - Math.abs(s.z - other.z)];
        // A chair may be pushed a hand's width under its table.
        expect(Math.min(x, z), `${s.key} ${s.x},${s.z} in ${other.key}`).toBeLessThan(0.1);
      }
    }
  });

  test('R3: a friend walks from the door to every place and room, and no corner is cut off', () => {
    const reach = flood(room);
    for (const [name, p] of Object.entries(room.stands)) {
      expect(fits(room, p.x, p.z), `${name} is free`).toBe(true);
      expect(reach.has(key(p.x, p.z)), name).toBe(true);
      expect(p.y, name).toBe(room.floorAt(p.x, p.z));
    }
    for (const r of room.centres) expect([...reach].some((cell) => { const [i, j] = cell.split(',').map(Number); return Math.hypot(i! * CELL - (r.x0 + r.x1) / 2, j! * CELL - (r.z0 + r.z1) / 2) < 1.6; }), r.id).toBe(true);
    const lost: string[] = [];
    for (const f of room.floors) {
      for (let x = f.x0 + 0.1; x < f.x1; x += 0.2) for (let z = f.z0 + 0.1; z < f.z1; z += 0.2) {
        const [i, j] = [Math.round(x / CELL) * CELL, Math.round(z / CELL) * CELL];
        if (fits(room, i, j) && !reach.has(key(i, j))) lost.push(`${i.toFixed(1)},${j.toFixed(1)}`);
      }
    }
    // Behind a counter or a couch, and nowhere wider: no more than two players' worth of floor.
    expect(lost.filter((at) => !behindCounter(room, at))).toEqual([]);
  });

  test('R4: nobody can climb out', () => {
    const jump = PLAYER_JUMP_SPEED ** 2 / (2 * GRAVITY);
    const low = Math.min(...room.solids.filter(isWall).map((s) => s.floor + s.h));
    for (const s of furniture(room)) if (s.h < 2.4) expect(s.floor + s.h + jump, s.key).toBeLessThan(low);
  });

  test.each(['lodgy', 'rv'] as const)('R5: six friends come in inside the walls, apart, and the car waits outside (%s)', (vehicleId) => {
    const world = createWorld(RAPIER, { courseId: 'camp', vehicleId, story: true }, room.course);
    worlds.push(world);
    for (let i = 0; i < 6; i++) world.addPlayer(`p${i}`);
    for (let i = 0; i < 60; i++) world.step(new Map());
    const { players, vehicle } = world.snapshot();
    for (const p of players) {
      expect(room.floorAt(p.pos.x, p.pos.z), p.playerId).not.toBeNull();
      expect(p.pos.y).toBeGreaterThan(-0.3);
      expect(players.every((o) => o === p || Math.hypot(o.pos.x - p.pos.x, o.pos.z - p.pos.z) > PLAYER_RADIUS * 1.9)).toBe(true);
    }
    expect(Math.hypot(vehicle.pos.x - ROOM_CAR.x, vehicle.pos.z - ROOM_CAR.z)).toBeLessThan(0.5);
    // Everyone can walk off, towards the middle of the way in.
    for (let i = 0; i < 90; i++) world.step(new Map(players.map((p) => [p.playerId, { ...NEUTRAL_INPUT, moveY: 1, yaw: Math.atan2(p.pos.x, p.pos.z - (room.start.z - 2)) }])));
    world.snapshot().players.forEach((p, i) => expect(Math.hypot(p.pos.x - players[i]!.pos.x, p.pos.z - players[i]!.pos.z), p.playerId).toBeGreaterThan(0.6));
  });

  test('R6: everybody stands on free floor or sits on something to sit on', () => {
    expect(new Set(room.people.map((p) => p.id)).size).toBe(room.people.length);
    const SEATS = /(chair|stool|divan|banquette|sofa)$/i;
    for (const p of room.people) {
      const on = room.solids.find((s) => Math.abs(p.at.x - s.x) <= s.w / 2 && Math.abs(p.at.z - s.z) <= s.d / 2);
      if (p.role === 'cashier') continue;
      if (p.seated) expect(on?.key, p.id).toMatch(SEATS);
      else expect(fits(room, p.at.x, p.at.z), p.id).toBe(true);
    }
    for (const p of room.people) for (const o of room.people) if (o !== p) expect(Math.hypot(o.at.x - p.at.x, o.at.z - p.at.z), `${p.id} ${o.id}`).toBeGreaterThan(0.55);
  });
});

// The strip a barman or a hostess works in, which guests need not reach.
function behindCounter(room: Room, at: string): boolean {
  const [x, z] = at.split(',').map(Number) as [number, number];
  return room.solids.some((s) => /(bar|barShelf|desk)$/.test(s.key) && Math.abs(x - s.x) < s.w / 2 + 1.2 && Math.abs(z - s.z) < s.d / 2 + 1.2);
}

const distanceToSolid = (s: RoomSolid, x: number, z: number) => Math.hypot(Math.max(0, Math.abs(x - s.x) - s.w / 2), Math.max(0, Math.abs(z - s.z) - s.d / 2));

describe('the dinner', () => {
  test('P1: six chairs at one table, each facing it, none with its back to the curtains', () => {
    expect(PALAIS_SEATS).toHaveLength(6);
    expect(PALAIS_SOLIDS.filter((s) => s.key === 'palais.chair')).toHaveLength(6);
    for (const { id, seat, stand } of PALAIS_SEATS) {
      expect(PALAIS_SOLIDS.some((s) => s.key === 'palais.chair' && s.x === seat.x && s.z === seat.z && s.yaw === seat.yaw), id).toBe(true);
      const out = roomFront(seat.yaw);
      expect(distanceToSolid(PALAIS_TABLE, seat.x + out.x * 0.4, seat.z + out.z * 0.4), id).toBeLessThan(0.05);
      expect(out.z, id).toBeLessThanOrEqual(1e-9);
      expect(Math.hypot(stand.x - seat.x, stand.z - seat.z), id).toBeLessThan(0.8);
    }
    expect(PALAIS_SEATS.some((s) => s.id === PALAIS_LUIZ.seat)).toBe(true);
  });

  test('P2: two couples dance hand in hand beside the table, before the curtains, with room round them', () => {
    expect(PALAIS_DANCES).toHaveLength(2);
    for (const { friend, dancer } of PALAIS_DANCES) {
      expect(Math.hypot(friend.x - dancer.x, friend.z - dancer.z)).toBeCloseTo(0.72, 5);
      const looks = roomFront(friend.yaw);
      const back = roomFront(dancer.yaw);
      expect(looks.x * (dancer.x - friend.x) + looks.z * (dancer.z - friend.z)).toBeGreaterThan(0.7);
      expect(back.x * (friend.x - dancer.x) + back.z * (friend.z - dancer.z)).toBeGreaterThan(0.7);
      const middle = [(friend.x + dancer.x) / 2, (friend.z + dancer.z) / 2] as const;
      for (const s of furniture(PALAIS)) expect(distanceToSolid(s, ...middle), s.key).toBeGreaterThan(1.3);
      expect(middle[1]).toBeLessThan(PALAIS_TABLE.z);
    }
  });

  test('P3: the performers, the band, the waiter, the photographer and other guests are there', () => {
    const count = (role: string) => PALAIS_PEOPLE.filter((p) => p.role === role).length;
    expect([count('dancer'), count('candle'), count('fire'), count('waiter'), count('photographer')]).toEqual([4, 3, 1, 1, 1]);
    expect(count('oud') + count('violin') + count('drum') + count('tambourine')).toBe(4);
    expect(count('guest')).toBeGreaterThanOrEqual(12);
  });

  test('P4: the way round the table and the waiter\'s way are free for a performer all along', () => {
    for (const [name, way] of [['round', PALAIS_ROUND], ['service', PALAIS_SERVICE]] as const) {
      way.forEach(([ax, az], i) => {
        const [bx, bz] = way[(i + 1) % way.length]!;
        for (let t = 0; t <= 1; t += 0.05) expect(fits(PALAIS, ax + (bx - ax) * t, az + (bz - az) * t), `${name} ${i} ${t.toFixed(2)}`).toBe(true);
      });
    }
  });
});

describe('the roulette table', () => {
  test('C1: six places and Luiz\'s stand round it, looking at it, a hand from the edge and apart', () => {
    expect(CASINO_PLACES).toHaveLength(6);
    const all = [...CASINO_PLACES, { id: 'luiz', ...CASINO_LUIZ }, ...CASINO_PEOPLE.filter((p) => p.role === 'croupier').map((p) => ({ id: p.id, ...p.at }))];
    for (const p of all) {
      const gap = distanceToSolid(CASINO_TABLE, p.x, p.z);
      expect(gap, p.id).toBeGreaterThan(PLAYER_RADIUS);
      expect(gap, p.id).toBeLessThan(0.75);
      const out = roomFront(p.yaw);
      expect(out.x * (CASINO_TABLE.x - p.x) + out.z * (CASINO_TABLE.z - p.z), p.id).toBeGreaterThan(0.4);
      for (const o of all) if (o !== p) expect(Math.hypot(o.x - p.x, o.z - p.z), `${p.id} ${o.id}`).toBeGreaterThan(2 * PLAYER_RADIUS);
    }
  });

  test('C2: one single-zero wheel: 37 pockets, red and black by turns', () => {
    expect([...CASINO_WHEEL_ORDER].sort((a, b) => a - b)).toEqual(Array.from({ length: 37 }, (_, i) => i));
    expect(CASINO_RED).toHaveLength(18);
    for (let i = 2; i < 37; i++) expect(CASINO_RED.includes(CASINO_WHEEL_ORDER[i]!)).not.toBe(CASINO_RED.includes(CASINO_WHEEL_ORDER[i - 1]!));
  });

  test('C3: every bet of the game has its cell on the cloth, beside the wheel, none over another', () => {
    const cells = new Map(CASINO_CLOTH.map((c) => [c.cell, c]));
    for (const bet of [...Array.from({ length: 37 }, (_, i) => i), 'red', 'black', 'odd', 'even', 'dozen-1', 'dozen-2', 'dozen-3'] as const) expect(cells.has(bet), String(bet)).toBe(true);
    expect(CASINO_CLOTH).toHaveLength(44);
    for (const c of CASINO_CLOTH) {
      expect(c.x - c.w / 2).toBeGreaterThan(CASINO_WHEEL.x + CASINO_WHEEL.radius);
      expect(Math.abs(c.x - CASINO_TABLE.x) + c.w / 2).toBeLessThan(CASINO_TABLE.w / 2);
      expect(Math.abs(c.z - CASINO_TABLE.z) + c.d / 2).toBeLessThan(CASINO_TABLE.d / 2);
      for (const o of CASINO_CLOTH) if (o !== c) expect(Math.min((c.w + o.w) / 2 - Math.abs(c.x - o.x), (c.d + o.d) / 2 - Math.abs(c.z - o.z)), `${c.cell} ${o.cell}`).toBeLessThan(1e-6);
    }
    // Three to a column, as on a real cloth: 1, 2, 3 side by side, 4 after 1.
    expect(cells.get(4)!.x - cells.get(1)!.x).toBeCloseTo(cells.get(1)!.w);
    expect(cells.get(1)!.z).toBeGreaterThan(cells.get(3)!.z);
  });
});
