import RAPIER from '@dimforge/rapier3d-compat';
import {
  CHARACTER_IDS,
  NEUTRAL_INPUT,
  SOUK_AREAS,
  STORY_DAY_SECONDS,
  SUNSET_CLOCK,
  TICK_DT,
  TICK_RATE,
  defaultAppearance,
  loseDay,
  newWeek,
  parseWeek,
  quarterHeight,
  quatFromAxisAngle,
  serialiseWeek,
  soukLayout,
  vec3,
  AXIS_Y,
  type CharacterId,
  type ServerMessage,
  type Week,
  type World,
  type WorldEvent,
} from '@lodgy/shared';
import { afterEach, beforeAll, describe, expect, test } from 'vitest';
import { createRoom, type Room, type RoomPlayer } from './room';
import type { WeekStore } from './types';
import { createMemoryWeekStore } from './weekStore';

beforeAll(async () => {
  await RAPIER.init();
});
const rooms: Room[] = [];
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose();
});

const flush = async () => {
  for (let i = 0; i < 20; i += 1) await Promise.resolve();
};
const NOUN = 'week';

const morningOf = (change: (w: Week) => void): Week => {
  const w = newWeek();
  change(w);
  w.morning = JSON.parse(JSON.stringify({ ...w, morning: null })) as Week;
  return w;
};

const stored = async (store: WeekStore) => parseWeek((await store.load(NOUN))!)!;

// A room on the store, in play, with the real courses.
async function open(store: WeekStore, characters: CharacterId[] = ['nandan', 'luiz']) {
  const logs: string[] = [];
  const room = createRoom(RAPIER, { noun: NOUN, weekStore: store, random: () => 0, log: (m) => logs.push(m) }, 0);
  rooms.push(room);
  let time = 0;
  const messages: ServerMessage[] = [];
  const players: RoomPlayer[] = characters.map((id, i) => {
    const player = room.add(`P${i + 1}`, `token-${i}-abcdefghij`, { send: (data) => { if (i === 0) messages.push(JSON.parse(data) as ServerMessage); }, close: () => {} });
    room.setAppearance(player, defaultAppearance(id));
    return player;
  });
  const admin = players[0]!;
  const patched = new WeakSet<World>();
  const pending: WorldEvent[] = [];
  const run = (ticks: number) => {
    for (let i = 0; i < ticks; i++) {
      const world = room.debugWorld();
      if (world && !patched.has(world)) {
        patched.add(world);
        const step = world.step.bind(world);
        world.step = (inputs) => [...step(inputs), ...pending.splice(0)];
      }
      time += TICK_DT;
      room.update(time);
    }
  };
  const seconds = (s: number) => run(Math.round(s * TICK_RATE));
  const ofType = <T extends ServerMessage['type']>(type: T) => messages.filter((m): m is Extract<ServerMessage, { type: T }> => m.type === type);
  const lastOf = <T extends ServerMessage['type']>(type: T) => ofType(type)[ofType(type).length - 1]!;
  const world = () => room.debugWorld()!;
  const course = () => world().course.id;
  const week = () => room.debugWeek()!;
  const status = (goal: string) => week().goals.find((g) => g.id === goal)!.status;
  const enter = async () => {
    room.configure(admin, { courseId: 'desert', vehicleId: 'lodgy', timeOfDay: 'midday', weather: 'clear', chain: false, mode: 'story' });
    await flush();
    for (const player of players.slice(1)) room.setReady(player, true);
    run(2);
    return lastOf('lobby');
  };
  const start = () => {
    expect(room.start(admin)).toBeNull();
    run(2);
  };
  const spot = (id: string) => world().course.spots!.find((s) => s.id === id)!;
  const use = (player: RoomPlayer, id: string) => {
    pending.push({ kind: 'spot', tick: 0, playerId: player.playerId, spotId: id, spotKind: spot(id).kind });
    run(2);
  };
  const gather = (id: string) => {
    players.forEach((player, i) => world().teleportPlayer(player.playerId, { ...spot(id).pos, x: spot(id).pos.x + 0.6 * i }));
    run(35);
  };
  const win = () => {
    const current = world();
    const status = current.status.bind(current);
    current.status = () => ({ ...status(), state: 'won', elapsed: 100 });
    run(2);
  };
  const put = (player: RoomPlayer, x: number, z: number) => world().teleportPlayer(player.playerId, { x, y: 0.1, z });
  return { room, store, players, admin, run, seconds, ofType, lastOf, world, course, week, status, enter, start, spot, use, gather, win, put, pending, logs };
}

type Ctx = Awaited<ReturnType<typeof open>>;

// What a player does for each goal, from wherever the day puts the group.
const PLAY: Record<string, (ctx: Ctx) => void> = {
  arrive: (ctx) => {
    expect(ctx.course()).toBe('arrival');
    ctx.win();
  },
  driveHome: (ctx) => {
    expect(ctx.course()).toBe('airport-home');
    ctx.win();
  },
  tajine: (ctx) => {
    ctx.gather('kitchen');
    ctx.use(ctx.players[1]!, 'kitchen');
  },
  primegolf: (ctx) => {
    ctx.use(ctx.admin, 'gate');
    expect(ctx.course()).toBe('primegolf');
    ctx.pending.push({ kind: 'golfEnd', tick: 0 });
    ctx.seconds(4);
  },
  buggy: (ctx) => {
    ctx.use(ctx.admin, 'gate');
    expect(ctx.course()).toBe('agafay');
    ctx.win();
  },
  lunch: (ctx) => {
    if (ctx.course() === 'villa') ctx.use(ctx.admin, 'gate');
    expect(ctx.course()).toBe('camp');
    ctx.gather('camp-table');
    ctx.use(ctx.players[1]!, 'camp-table');
  },
  tailor: (ctx) => {
    if (ctx.course() === 'camp') ctx.seconds(6);
    if (ctx.course() === 'villa') ctx.use(ctx.admin, 'gate');
    expect(ctx.course()).toBe('souk');
    const tailor = soukLayout.spots.find((s) => s.kind === 'tailor')!.pos;
    ctx.put(ctx.admin, tailor.x, tailor.z);
    ctx.run(2);
    expect(ctx.room.outfit(ctx.admin, null)).toBeNull();
    ctx.run(2);
  },
  souk: (ctx) => {
    if (ctx.course() === 'villa') ctx.use(ctx.admin, 'gate');
    expect(ctx.course()).toBe('souk');
    for (const area of SOUK_AREAS) {
      const a = soukLayout.areas.find((entry) => entry.id === area.id)!;
      for (const player of ctx.players) ctx.put(player, (a.x0 + a.x1) / 2, (a.z0 + a.z1) / 2);
      ctx.run(12);
    }
    if (ctx.status('tailor') === 'pending') PLAY.tailor!(ctx);
    const car = ctx.world().snapshot().vehicle.pos;
    ctx.players.forEach((player, i) => ctx.put(player, car.x + 2.5 * (i ? 1 : -1), car.z));
    ctx.seconds(1);
  },
  workout: (ctx) => {
    ctx.players.forEach((player, i) => ctx.world().teleportPlayer(player.playerId, ctx.spot(`gym-${i}`).pos));
    ctx.run(2);
    for (let rep = 0; rep < 20; rep++) {
      ctx.seconds(1.3);
      ctx.players.forEach((player, i) => ctx.room.beat(player, `gym-${i}`));
    }
    ctx.run(2);
  },
  pool: (ctx) => {
    ctx.players.forEach((player, i) => ctx.world().teleportPlayer(player.playerId, { ...ctx.spot('pool').pos, x: ctx.spot('pool').pos.x + i }));
    ctx.seconds(6);
  },
  restaurant: (ctx) => {
    ctx.week().clock = Math.max(ctx.week().clock, SUNSET_CLOCK);
    ctx.use(ctx.admin, 'gate');
    ctx.seconds(5.5);
    expect(ctx.course()).toBe('quarter');
    const quarter = ctx.world().course.quarter!;
    const { x, z } = quarter.bay.center;
    ctx.world().parkVehicle({ pos: vec3(x, quarterHeight(z), z), rot: quatFromAxisAngle(AXIS_Y, quarter.bayYaw) });
    ctx.seconds(3);
    for (const player of ctx.players) {
      // Out of the car and to the door.
      ctx.world().teleportPlayer(player.playerId, quarter.door);
    }
    ctx.seconds(0.5);
    expect(ctx.status('restaurant')).toBe('done');
  },
  // The evening runs by itself; a reopened day reaches it by the gate.
  dinner: (ctx) => {
    if (ctx.course() === 'villa') ctx.use(ctx.admin, 'gate');
    expect(ctx.course()).toBe('palais');
    for (let i = 0; i < 400 && ctx.status('dinner') !== 'done'; i++) ctx.seconds(1);
  },
  casino: (ctx) => {
    if (ctx.course() === 'villa') ctx.use(ctx.admin, 'gate');
    expect(ctx.course()).toBe('casino');
    for (let i = 0; i < 400 && ctx.status('casino') !== 'done'; i++) ctx.seconds(1);
  },
};

const ORDER: Record<number, string[]> = {
  1: ['arrive', 'driveHome', 'tajine', 'primegolf'],
  2: ['buggy', 'lunch', 'tailor', 'souk'],
  3: ['workout', 'pool', 'restaurant', 'dinner', 'casino'],
};

const doneIn = (week: Week) => week.goals.filter((g) => g.status === 'done').map((g) => g.id);

describe('a week interrupted after every goal', () => {
  for (const day of [1, 2, 3]) {
    test(`day ${day} is reopened from the store each time and finished`, async () => {
      const store = createMemoryWeekStore();
      await store.save(NOUN, serialiseWeek(morningOf((w) => { w.day = day; for (const id of CHARACTER_IDS) w.friends[id].bank = 5000; })));
      let clock = 0;
      for (const [i, goal] of ORDER[day]!.entries()) {
        const ctx = await open(store);
        const lobby = await ctx.enter();
        expect(lobby.story).toEqual({ day, finishedDays: [], ...(i > 0 ? { clock: expect.any(Number) } : {}) });
        ctx.start();
        expect(doneIn(ctx.week())).toEqual(ORDER[day]!.slice(0, i));
        expect(ctx.week().clock).toBeGreaterThanOrEqual(clock);
        PLAY[goal]!(ctx);
        expect(ctx.status(goal), goal).toBe('done');
        const kept = await stored(store);
        expect(doneIn(kept)).toEqual(ORDER[day]!.slice(0, i + 1));
        expect(kept.morning!.clock).toBe(0);
        clock = kept.clock;
        // The room is left empty, with nothing more saved than the goal's moment.
        for (const player of ctx.players) ctx.room.hold(player, 1);
        await flush();
        expect((await stored(store)).clock).toBe(clock);
      }
      const last = await open(store);
      await last.enter();
      last.start();
      expect(last.course()).toBe('villa');
      expect(doneIn(last.week())).toEqual(ORDER[day]);
      last.week().clock = Math.max(last.week().clock, STORY_DAY_SECONDS);
      last.run(2);
      for (const player of last.players) last.use(player, `bed-${last.players.indexOf(player)}`);
      last.run(4);
      expect(last.room.phase()).toBe('lobby');
      expect(last.lastOf('daySummary')).toMatchObject({ day, done: ORDER[day], missed: [] });
      expect(await stored(store)).toMatchObject({ day: day + 1, clock: 0, goals: [] });
    });
  }
});

const monday = (change: (w: Week) => void = () => {}) => morningOf((w) => { w.day = 2; change(w); });

async function begun(week: Week, characters?: CharacterId[]) {
  const store = createMemoryWeekStore();
  await store.save(NOUN, serialiseWeek(week));
  const ctx = await open(store, characters);
  await ctx.enter();
  ctx.start();
  return ctx;
}

describe('saving', () => {
  test('writes the copy of the last goal, never the moment of leaving', async () => {
    const ctx = await begun(monday());
    PLAY.buggy!(ctx);
    const cash = ctx.week().friends.luiz.cash;
    ctx.seconds(3);
    ctx.week().friends.luiz.cash = cash + 500;
    ctx.room.toLobby(ctx.admin);
    await flush();
    const kept = await stored(ctx.store);
    expect(kept.friends.luiz.cash).toBe(cash);
    expect(doneIn(kept)).toEqual(['buggy']);
    // The room itself starts again from the same moment.
    expect(ctx.week()).toEqual(kept);
    expect(ctx.lastOf('lobby').story).toEqual({ day: 2, finishedDays: [], clock: kept.clock });
  });

  test('keeps the health of the evening, which only the quarter holds', async () => {
    const ctx = await begun(morningOf((w) => { w.day = 3; w.friends.luiz.health = 90; }));
    const park = ctx.world;
    ctx.week().clock = SUNSET_CLOCK;
    ctx.use(ctx.admin, 'gate');
    ctx.seconds(5.5);
    // Out of the car, whose seat shields him.
    for (const [seq, interact] of [[1, true], [2, false]] as const) {
      ctx.room.pushInput(ctx.players[1]!, { ...NEUTRAL_INPUT, interact, seq });
      ctx.run(2);
    }
    park().debugHurt(ctx.players[1]!.playerId, 30);
    ctx.run(2);
    const quarter = park().course.quarter!;
    const { x, z } = quarter.bay.center;
    park().parkVehicle({ pos: vec3(x, quarterHeight(z), z), rot: quatFromAxisAngle(AXIS_Y, quarter.bayYaw) });
    ctx.seconds(3);
    for (const player of ctx.players) park().teleportPlayer(player.playerId, quarter.door);
    ctx.seconds(0.5);
    await flush();
    expect(ctx.status('restaurant')).toBe('done');
    const inWorld = park().carryOut().players.find((p) => p.id === ctx.players[1]!.playerId)!.health;
    expect((await stored(ctx.store)).friends.luiz.health).toBe(inWorld);
    expect(inWorld).toBeLessThan(90);
  });

  test('writes the morning while no goal is done', async () => {
    const ctx = await begun(monday());
    ctx.seconds(3);
    ctx.week().friends.luiz.cash = 500;
    ctx.room.toLobby(ctx.admin);
    await flush();
    expect(await stored(ctx.store)).toEqual(loseDay(monday()));
    expect(ctx.lastOf('lobby').story).toEqual({ day: 2, finishedDays: [] });
  });

  test('goes back to the morning, saved, when the day is lost after a goal', async () => {
    const ctx = await begun(morningOf((w) => { w.day = 1; }));
    PLAY.arrive!(ctx);
    expect((await stored(ctx.store)).clock).toBeGreaterThan(0);
    ctx.world().debugHurt(ctx.players[1]!.playerId, 100);
    ctx.seconds(61);
    await flush();
    expect(ctx.ofType('toast').map((m) => m.text)).toContain('Day lost');
    expect(await stored(ctx.store)).toMatchObject({ day: 1, clock: 0 });
    expect(ctx.course()).toBe('arrival');
  });
});

describe('opening a saved day', () => {
  const midday = (day: number, clock: number, done: string[], change: (w: Week) => void = () => {}) => {
    const w = morningOf((x) => { x.day = day; change(x); });
    w.clock = clock;
    w.goals = done.map((id) => ({ id, status: 'done' as const }));
    return w;
  };

  test('keeps done goals and works the others out again from who is there', async () => {
    const week = midday(2, 100, ['buggy']);
    week.goals.push({ id: 'lunch', status: 'pending' }, { id: 'tailor', status: 'skipped' }, { id: 'souk', status: 'pending' });
    const ctx = await begun(week, ['nandan']);
    expect(ctx.week().goals.map((g) => g.status)).toEqual(['done', 'pending', 'pending', 'pending']);
    expect(ctx.week().clock).toBeGreaterThanOrEqual(100);
  });

  test('resumes in the first opening world still to be done', async () => {
    const ctx = await begun(midday(1, 90, ['arrive']));
    expect(ctx.course()).toBe('airport-home');
    PLAY.driveHome!(ctx);
    expect(ctx.course()).toBe('villa');
  });

  test('is night at the villa when saved at night', async () => {
    const ctx = await begun(midday(2, STORY_DAY_SECONDS, ['buggy']));
    expect(ctx.ofType('toast').map((m) => m.text)).toContain('Go to bed');
    ctx.use(ctx.admin, 'gate');
    expect(ctx.course()).toBe('villa');
  });

  test('keeps the sunset, and the night after the evening', async () => {
    const ctx = await begun(midday(3, SUNSET_CLOCK, ['pool']));
    ctx.seconds(1.1);
    expect(ctx.lastOf('storyState')).toMatchObject({ sunset: true, gateOpen: true });
    const after = await begun(midday(3, STORY_DAY_SECONDS, ['restaurant', 'dinner', 'casino']));
    expect(after.lastOf('stage')).toMatchObject({ courseId: 'villa', timeOfDay: 'night', weather: 'clear' });
    expect(after.lastOf('lobby')).toMatchObject({ timeOfDay: 'night' });
    expect(after.lastOf('storyState').gym).toBeUndefined();
  });

  test('leads from the gate to the camp and to the souk', async () => {
    const camp = await begun(midday(2, 100, ['buggy']));
    camp.use(camp.admin, 'gate');
    expect(camp.course()).toBe('camp');
    const souk = await begun(midday(2, 100, ['buggy', 'lunch']));
    souk.use(souk.admin, 'gate');
    expect(souk.course()).toBe('souk');
  });

  test('goes home from the souk when only the tailor was left', async () => {
    const ctx = await begun(midday(2, 100, ['buggy', 'lunch', 'souk']));
    expect(ctx.status('tailor')).toBe('pending');
    ctx.use(ctx.admin, 'gate');
    expect(ctx.course()).toBe('souk');
    ctx.seconds(10);
    expect(ctx.course()).toBe('souk');
    PLAY.tailor!(ctx);
    expect(ctx.status('tailor')).toBe('done');
    ctx.seconds(10);
    expect(ctx.course()).toBe('souk');
    const car = ctx.world().snapshot().vehicle.pos;
    ctx.players.forEach((player, i) => ctx.put(player, car.x + 2.5 * (i ? 1 : -1), car.z));
    ctx.seconds(10);
    expect(ctx.course()).toBe('villa');
  });

  test('opens an old save as a morning, and a corrupt one as a new week, logged', async () => {
    const old = JSON.parse(serialiseWeek(morningOf((w) => { w.day = 2; w.finishedDays = [1]; }))) as Record<string, unknown>;
    const strip = (week: Record<string, unknown>) => {
      week.version = 1;
      for (const friend of Object.values(week.friends as Record<string, Record<string, unknown>>)) {
        delete friend.outfit;
        delete friend.souvenirs;
      }
    };
    strip(old);
    strip(old.morning as Record<string, unknown>);
    const store = createMemoryWeekStore();
    await store.save(NOUN, JSON.stringify(old));
    const ctx = await open(store);
    expect((await ctx.enter()).story).toEqual({ day: 2, finishedDays: [1] });
    ctx.start();
    expect(ctx.course()).toBe('villa');
    expect(ctx.week().goals.map((g) => g.status)).toEqual(['pending', 'pending', 'pending', 'pending']);
    const bad = createMemoryWeekStore();
    await bad.save(NOUN, '{oops');
    const fresh = await open(bad);
    expect((await fresh.enter()).story).toEqual({ day: 1, finishedDays: [] });
    expect(fresh.logs.join()).toContain('corrupt');
  });
});
