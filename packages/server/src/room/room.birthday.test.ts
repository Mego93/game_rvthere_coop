import RAPIER from '@dimforge/rapier3d-compat';
import {
  AXIS_Y,
  CASINO_PLACES,
  CHARACTER_IDS,
  PALAIS_DANCES,
  PALAIS_LUIZ,
  PALAIS_SEATS,
  STORY_DAY_SECONDS,
  SUNSET_CLOCK,
  TICK_DT,
  TICK_RATE,
  defaultAppearance,
  dinnerSeat,
  newWeek,
  parseWeek,
  quarterHeight,
  quatFromAxisAngle,
  serialiseWeek,
  vec3,
  type CharacterId,
  type ServerMessage,
  type Week,
  type World,
  type WorldEvent,
} from '@lodgy/shared';
import { afterEach, beforeAll, describe, expect, test } from 'vitest';
import { createRoom, type Room, type RoomPlayer } from './room';
import { createRoomServer } from './server';
import { connectFakeClient, createFakeDeps } from './testing';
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
const NOUN = 'fete';

interface Options {
  characters?: CharacterId[];
  // Goals of Tuesday already done, and the clock then; none and a fresh morning by default.
  done?: string[];
  clock?: number;
  store?: WeekStore;
  money?: { cash?: number; bank?: number };
}

async function setup(options: Options = {}) {
  const store = options.store ?? createMemoryWeekStore();
  if (!options.store) {
    const week = newWeek();
    week.day = 3;
    for (const id of CHARACTER_IDS) Object.assign(week.friends[id], { cash: 100, bank: 1000, ...options.money });
    week.morning = JSON.parse(JSON.stringify({ ...week, morning: null })) as Week;
    week.clock = options.done ? (options.clock ?? 300) : 0;
    week.goals = (options.done ?? []).map((id) => ({ id, status: 'done' }));
    await store.save(NOUN, serialiseWeek(week));
  }
  let drawn = 0.5;
  const room = createRoom(RAPIER, { noun: NOUN, weekStore: store, random: () => drawn, log: () => {} }, 0);
  rooms.push(room);
  let time = 0;
  const inboxes = new Map<string, ServerMessage[]>();
  const players: RoomPlayer[] = [];
  const join = (id: CharacterId) => {
    const inbox: ServerMessage[] = [];
    const n = inboxes.size;
    const player = room.add(`P${n + 1}`, `token-${n}-abcdefghij`, { send: (data) => inbox.push(JSON.parse(data) as ServerMessage), close: () => {} });
    if (room.phase() === 'lobby') room.setAppearance(player, defaultAppearance(id));
    else player.appearance = defaultAppearance(id);
    inboxes.set(player.playerId, inbox);
    players.push(player);
    return player;
  };
  for (const id of options.characters ?? ['luiz', 'huu']) join(id);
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
  const until = (test: () => boolean, limit = 900) => {
    for (let i = 0; i < limit * TICK_RATE && !test(); i++) run(1);
    expect(test()).toBe(true);
  };
  const inbox = (player: RoomPlayer = admin) => inboxes.get(player.playerId)!;
  const ofType = <T extends ServerMessage['type']>(type: T, player = admin) => inbox(player).filter((m): m is Extract<ServerMessage, { type: T }> => m.type === type);
  const lastOf = <T extends ServerMessage['type']>(type: T, player = admin) => ofType(type, player)[ofType(type, player).length - 1]!;
  const world = () => room.debugWorld()!;
  const course = () => world().course.id;
  const week = () => room.debugWeek()!;
  const friend = (id: CharacterId) => week().friends[id];
  const status = (goal: string) => week().goals.find((g) => g.id === goal)!.status;
  const snapOf = (player: RoomPlayer) => world().snapshot().players.find((entry) => entry.playerId === player.playerId)!;
  const by = (id: CharacterId) => players.find((player) => player.appearance.characterId === id)!;
  const state = () => lastOf('storyState');
  const dinner = () => state().dinner!;
  const casino = () => state().casino!;
  const events = (kind: string) => ofType('event').filter((e) => e.kind === kind);
  const spot = (id: string) => world().course.spots!.find((s) => s.id === id)!;
  const use = (player: RoomPlayer, id: string) => {
    world().teleportPlayer(player.playerId, spot(id).pos);
    pending.push({ kind: 'spot', tick: 0, playerId: player.playerId, spotId: id, spotKind: spot(id).kind });
    run(2);
  };
  const enter = async () => {
    room.configure(admin, { courseId: 'desert', vehicleId: 'lodgy', timeOfDay: 'midday', weather: 'clear', chain: false, mode: 'story' });
    await flush();
    for (const player of players.slice(1)) room.setReady(player, true);
    run(2);
    expect(room.start(admin)).toBeNull();
    run(2);
  };
  // The whole group arrives: the car in the space and everyone at the door.
  const findRestaurant = () => {
    const quarter = world().course.quarter!;
    const { x, z } = quarter.bay.center;
    world().parkVehicle({ pos: vec3(x, quarterHeight(z), z), rot: quatFromAxisAngle(AXIS_Y, quarter.bayYaw) });
    seconds(3);
    for (const player of players) world().teleportPlayer(player.playerId, quarter.door);
    seconds(0.5);
    expect(status('restaurant')).toBe('done');
  };
  const stored = async () => parseWeek((await store.load(NOUN))!)!;
  return { room, store, players, admin, join, run, seconds, until, inbox, ofType, lastOf, world, course, week, friend, status, snapOf, by, state, dinner, casino, events, spot, use, enter, findRestaurant, stored, draw: (v: number) => (drawn = v), pending };
}
type Ctx = Awaited<ReturnType<typeof setup>>;

// Into the dinner by the gate of a day saved after the restaurant.
async function atDinner(options: Options = {}) {
  const ctx = await setup({ done: ['restaurant'], ...options });
  await ctx.enter();
  ctx.use(ctx.admin, 'gate');
  expect(ctx.course()).toBe('palais');
  return ctx;
}
async function atCasino(options: Options = {}) {
  const ctx = await setup({ done: ['restaurant', 'dinner'], ...options });
  await ctx.enter();
  ctx.use(ctx.admin, 'gate');
  expect(ctx.course()).toBe('casino');
  ctx.run(2);
  return ctx;
}
const at = (pos: { x: number; y: number; z: number }, place: { x: number; y: number; z: number }) => Math.hypot(pos.x - place.x, pos.z - place.z) < 0.05;
const toPart = (ctx: Ctx, part: string) => ctx.until(() => ctx.dinner().part === part);
// Everyone confirms, and the wheel turns to the result.
const spin = (ctx: Ctx) => {
  const number = ctx.casino().spin;
  for (const player of ctx.players) ctx.room.betReady(player, true);
  ctx.until(() => ctx.casino().spin > number || ctx.casino().phase === 'board', 40);
};

describe('the chain', () => {
  test('goes from the restaurant to the table after 3 s, at night, with the clock as it was', async () => {
    const ctx = await setup({ characters: ['luiz', 'huu'] });
    await ctx.enter();
    ctx.week().clock = SUNSET_CLOCK;
    ctx.use(ctx.admin, 'gate');
    ctx.seconds(5.5);
    expect(ctx.course()).toBe('quarter');
    ctx.findRestaurant();
    ctx.seconds(2);
    expect(ctx.course()).toBe('quarter');
    ctx.seconds(1.5);
    expect(ctx.course()).toBe('palais');
    expect(ctx.lastOf('stage')).toMatchObject({ courseId: 'palais', timeOfDay: 'night', weather: 'clear' });
    expect(ctx.week().clock).toBeLessThan(STORY_DAY_SECONDS);
    await flush();
    const kept = await ctx.stored();
    expect(kept.clock).toBeLessThan(STORY_DAY_SECONDS);
    expect(kept.goals.find((g) => g.id === 'restaurant')!.status).toBe('done');
  });

  for (const n of [1, 3, 6]) {
    test(`plays Tuesday from morning to bed with ${n}`, async () => {
      const characters = CHARACTER_IDS.slice(0, n) as CharacterId[];
      const ctx = await setup({ characters });
      await ctx.enter();
      ctx.players.forEach((player, i) => ctx.world().teleportPlayer(player.playerId, ctx.spot(`gym-${i}`).pos));
      ctx.run(2);
      for (let rep = 0; rep < 20; rep++) {
        ctx.seconds(1.3);
        ctx.players.forEach((player, i) => ctx.room.beat(player, `gym-${i}`));
      }
      ctx.players.forEach((player, i) => ctx.world().teleportPlayer(player.playerId, { ...ctx.spot('pool').pos, x: ctx.spot('pool').pos.x + i * 0.7 - 2 }));
      ctx.seconds(6);
      expect([ctx.status('workout'), ctx.status('pool')]).toEqual(['done', 'done']);
      ctx.use(ctx.admin, 'gate');
      ctx.seconds(5.5);
      ctx.findRestaurant();
      ctx.seconds(3.5);
      expect(ctx.course()).toBe('palais');
      const clock = ctx.week().clock;
      ctx.until(() => ctx.course() === 'casino', 400);
      expect(ctx.status('dinner')).toBe('done');
      expect(ctx.week().clock).toBe(clock);
      ctx.until(() => ctx.course() === 'villa', 400);
      expect(ctx.status('casino')).toBe('done');
      expect(ctx.week().clock).toBeCloseTo(STORY_DAY_SECONDS, 0);
      expect(ctx.ofType('toast').map((m) => m.text)).toContain('Go to bed');
      expect(ctx.lastOf('stage')).toMatchObject({ courseId: 'villa', timeOfDay: 'night' });
      ctx.players.forEach((player, i) => ctx.use(player, `bed-${i}`));
      ctx.run(4);
      expect(ctx.room.phase()).toBe('lobby');
      expect(ctx.lastOf('daySummary')).toMatchObject({ day: 3, done: ['workout', 'pool', 'restaurant', 'dinner', 'casino'], missed: [] });
    });
  }

  test('reopens with the dinner pending at the villa, at the saved hour, and the gate leads to the table', async () => {
    const ctx = await setup({ done: ['restaurant'], clock: 420 });
    await ctx.enter();
    expect(ctx.course()).toBe('villa');
    ctx.seconds(1.1);
    expect(ctx.state()).toMatchObject({ sunset: true, gateOpen: true, night: false });
    expect(ctx.state().clock).toBeGreaterThanOrEqual(420);
    expect(ctx.state().gym).toBeUndefined();
    ctx.use(ctx.admin, 'gate');
    expect(ctx.course()).toBe('palais');
  });

  test('lets the gate lead to the dinner or the casino at night too', async () => {
    const ctx = await setup({ done: ['restaurant', 'dinner'], clock: STORY_DAY_SECONDS - 1 });
    await ctx.enter();
    ctx.seconds(3);
    expect(ctx.state().night).toBe(true);
    ctx.use(ctx.admin, 'gate');
    expect(ctx.course()).toBe('casino');
  });

  test('saves after the dinner, and after the casino at 23:00; a reopened evening that is over is a night at home', async () => {
    const ctx = await atDinner();
    ctx.until(() => ctx.status('dinner') === 'done', 400);
    await flush();
    expect((await ctx.stored()).clock).toBeLessThan(STORY_DAY_SECONDS);
    ctx.until(() => ctx.course() === 'casino', 20);
    ctx.until(() => ctx.status('casino') === 'done', 400);
    await flush();
    const kept = await ctx.stored();
    expect(kept.clock).toBe(STORY_DAY_SECONDS);
    const again = await setup({ store: ctx.store });
    await again.enter();
    expect(again.course()).toBe('villa');
    expect(again.lastOf('stage')).toMatchObject({ timeOfDay: 'night' });
  });
});

describe('at the table', () => {
  test('lets the group walk in, then holds each on his chair, Luiz on his', async () => {
    const ctx = await atDinner();
    ctx.run(2);
    expect(ctx.dinner()).toMatchObject({ part: 'arrival', luizGuest: false });
    expect(ctx.snapOf(ctx.admin).pinned).toBeUndefined();
    toPart(ctx, 'meal');
    ctx.run(2);
    for (const player of ctx.players) {
      const seat = PALAIS_SEATS.find((s) => s.id === dinnerSeat(player.appearance.characterId))!.seat;
      expect(at(ctx.snapOf(player).pos, seat)).toBe(true);
      expect(ctx.snapOf(player).pinned).toBe(true);
    }
  });

  test('serves the free meal once', async () => {
    const ctx = await atDinner();
    for (const id of ['luiz', 'huu'] as const) ctx.friend(id).food = 20;
    toPart(ctx, 'dances1');
    const food = ctx.friend('huu').food;
    expect(food).toBeGreaterThan(20);
    expect(ctx.friend('huu').cash).toBe(100);
    toPart(ctx, 'fire');
    expect(ctx.friend('huu').food).toBe(food);
  });

  test('brings an accepted dancer to the floor, takes the beats and gives the happiness', async () => {
    const ctx = await atDinner();
    toPart(ctx, 'dances1');
    ctx.run(2);
    const id = ctx.dinner().wave!.invited[0]!;
    expect(ctx.events('invited').map((e) => e.playerId)).toContain(ctx.by(id).playerId);
    const happiness = ctx.friend(id).happiness;
    ctx.room.dinnerAnswer(ctx.by(id), true);
    ctx.seconds(5.2);
    expect(at(ctx.snapOf(ctx.by(id)).pos, PALAIS_DANCES[0]!.friend)).toBe(true);
    ctx.seconds(0.3);
    for (let beat = 0; beat < 12; beat++) {
      ctx.room.dinnerBeat(ctx.by(id), beat, 0.1);
      ctx.seconds(1);
    }
    ctx.until(() => ctx.dinner().friends[id]!.good > 0, 5);
    expect(ctx.dinner().friends[id]!.good).toBe(12);
    expect(ctx.friend(id).happiness).toBe(Math.min(100, happiness + 8));
  });

  test('charges a tip not dodged, cash first and then the bank, and Huu says his phrase', async () => {
    const ctx = await atDinner({ money: { cash: 30, bank: 1000 } });
    toPart(ctx, 'fire');
    ctx.until(() => ctx.dinner().tip !== undefined, 30);
    ctx.room.gesture(ctx.by('luiz'), ctx.dinner().tip!.gesture, 1);
    ctx.week().friends.huu.lastPhrase = null;
    toPart(ctx, 'photo');
    expect(ctx.friend('huu')).toMatchObject({ cash: 0, bank: 980 });
    expect(ctx.friend('huu').lastPhrase).not.toBeNull();
    expect(ctx.lastOf('chat')).toMatchObject({ playerId: ctx.by('huu').playerId, text: 'Le mal est fait' });
    expect(ctx.friend('luiz')).toMatchObject({ cash: 30, bank: 1000 });
    expect(ctx.events('tipPaid').map((e) => e.playerId)).toEqual([ctx.by('huu').playerId]);
    expect(ctx.week().moments).toContainEqual({ day: 'tuesday', kind: 'tipsPaid', friends: ['huu'], numbers: { dh: 50 } });
    expect(ctx.events('tipDodged')).toHaveLength(1);
    expect(ctx.events('laugh').map((e) => e.playerId)).toEqual([ctx.by('huu').playerId]);
  });

  test('pulls Luiz up for the finale, with the cake and his complaints', async () => {
    const ctx = await atDinner();
    toPart(ctx, 'finale');
    ctx.run(2);
    expect(at(ctx.snapOf(ctx.by('luiz')).pos, PALAIS_LUIZ.finale)).toBe(true);
    expect(ctx.events('cake')).toHaveLength(1);
    ctx.seconds(10);
    for (let beat = 0; beat < 8; beat++) {
      for (const player of ctx.players) ctx.room.dinnerBeat(player, beat, 0);
      ctx.seconds(1);
    }
    ctx.seconds(1);
    expect(ctx.dinner().finale!.level).toBe(2);
    expect(ctx.ofType('complain')).toHaveLength(2);
  });

  test('runs to the end with nobody answering, and shows the board', async () => {
    const ctx = await atDinner();
    toPart(ctx, 'board');
    expect(ctx.dinner().score).toEqual({ party: 0, purse: 0, bonus: 0 });
    expect(ctx.status('dinner')).toBe('done');
    ctx.seconds(11);
    expect(ctx.course()).toBe('palais');
    ctx.seconds(1.5);
    expect(ctx.course()).toBe('casino');
  });

  test('gives a joiner a chair of his own and the parts to come', async () => {
    const ctx = await atDinner();
    toPart(ctx, 'meal');
    const joiner = ctx.join('rafael');
    ctx.room.catchUp(joiner);
    ctx.run(2);
    expect(at(ctx.snapOf(joiner).pos, PALAIS_SEATS.find((s) => s.id === dinnerSeat('rafael'))!.seat)).toBe(true);
    toPart(ctx, 'fire');
    expect(ctx.events('invited').map((e) => e.playerId)).toContain(joiner.playerId);
    ctx.room.hold(joiner, 1);
    ctx.seconds(1);
    expect(ctx.dinner().part).toBe('fire');
  });

  test('keeps Luiz a figure when nobody plays him, his needs as they were', async () => {
    const ctx = await atDinner({ characters: ['huu', 'rafael'] });
    const before = JSON.stringify(ctx.friend('luiz'));
    toPart(ctx, 'board');
    expect(ctx.dinner().luizGuest).toBe(true);
    ctx.until(() => ctx.course() === 'casino', 20);
    ctx.run(2);
    expect(ctx.casino().chips.luiz).toBeUndefined();
    expect(JSON.stringify(ctx.friend('luiz'))).toBe(before);
  });

  test('stops while paused, beats included', async () => {
    const ctx = await atDinner();
    toPart(ctx, 'dances1');
    ctx.run(2);
    const view = ctx.dinner();
    const id = view.wave!.invited[0]!;
    ctx.room.pause(ctx.admin, true);
    ctx.room.dinnerAnswer(ctx.by(id), true);
    ctx.seconds(60);
    expect(ctx.dinner()).toEqual(view);
    ctx.room.pause(ctx.admin, false);
    ctx.seconds(3.5);
    expect(ctx.dinner().wave!.accepted).toEqual([]);
    expect(ctx.dinner().left).toBeGreaterThan(view.left - 2);
  });

  test('stops needs and hurts nobody', async () => {
    const ctx = await atDinner();
    const tiredness = ctx.friend('huu').tiredness;
    ctx.world().debugHurt(ctx.admin.playerId, 90);
    ctx.seconds(30);
    expect(ctx.snapOf(ctx.admin)).toMatchObject({ health: 100 });
    expect(ctx.snapOf(ctx.admin).gun).toBeUndefined();
    expect(ctx.friend('huu').tiredness).toBe(tiredness);
  });
});

describe('at the casino', () => {
  test('puts everyone at a place with 200 of chips, free to walk', async () => {
    const ctx = await atCasino({ characters: ['luiz', 'huu', 'rafael'] });
    expect(ctx.casino()).toMatchObject({ spin: 1, phase: 'bets' });
    for (const player of ctx.players) {
      const place = CASINO_PLACES[CHARACTER_IDS.indexOf(player.appearance.characterId)]!;
      expect(at(ctx.snapOf(player).pos, place)).toBe(true);
      expect(ctx.snapOf(player).pinned).toBeUndefined();
      expect(ctx.casino().chips[player.appearance.characterId]).toBe(200);
    }
    const joiner = ctx.join('nandan');
    ctx.room.catchUp(joiner);
    ctx.run(2);
    expect(at(ctx.snapOf(joiner).pos, CASINO_PLACES[CHARACTER_IDS.indexOf('nandan')]!)).toBe(true);
    ctx.seconds(1);
    expect(ctx.casino().chips.nandan).toBe(200);
  });

  test('takes a bet only from within 3 m of the table, and only one he can pay', async () => {
    const ctx = await atCasino({ money: { cash: 0, bank: 0 } });
    ctx.world().teleportPlayer(ctx.admin.playerId, { x: -6, y: 0.1, z: 5 });
    ctx.run(2);
    expect(ctx.room.bet(ctx.admin, { kind: 'red', amount: 10 })).toBe('cannot_buy');
    const huu = ctx.by('huu');
    // 2 is black: two reds lose him the 200 of chips, and he has nothing else.
    ctx.draw(2.5 / 37);
    for (let i = 0; i < 2; i++) {
      expect(ctx.room.bet(huu, { kind: 'red', amount: 100 })).toBeNull();
      spin(ctx);
    }
    expect(ctx.room.bet(huu, { kind: 'red', amount: 10 })).toBe('cannot_buy');
  });

  test('takes the stake at closing, chips first, pays cash, and hides the number until then', async () => {
    const ctx = await atCasino();
    ctx.draw(1.5 / 37);
    const huu = ctx.by('huu');
    expect(ctx.room.bet(huu, { kind: 'red', amount: 100 })).toBeNull();
    ctx.seconds(1);
    expect(ctx.casino().bets.huu).toEqual({ kind: 'red', amount: 100 });
    expect(ctx.casino().drawn).toBeUndefined();
    spin(ctx);
    expect(ctx.ofType('storyState').filter((m) => m.casino?.phase === 'bets' && m.casino.drawn !== undefined)).toEqual([]);
    expect(ctx.casino().chips.huu).toBe(100);
    expect(ctx.friend('huu')).toMatchObject({ cash: 300, bank: 1000 });
    expect(ctx.casino().results.huu).toEqual({ net: 200 });
    expect(ctx.week().moments.filter((m) => m.day === 'tuesday' && m.kind !== 'tipsPaid')).toEqual([{ day: 'tuesday', kind: 'casinoWon', friends: ['huu'], numbers: { dh: 200 } }]);
    expect(ctx.events('ballDrop')).toHaveLength(1);
    expect(ctx.events('win').map((e) => e.playerId)).toEqual([huu.playerId]);
    expect(ctx.friend('huu').lastSpend).not.toBeNull();
  });

  test('keeps the rest above +1,000 with the house over a night of the most each spin', async () => {
    const ctx = await atCasino({ money: { cash: 1000, bank: 1000 } });
    ctx.draw(17.5 / 37);
    const huu = ctx.by('huu');
    const happiness = ctx.friend('huu').happiness;
    for (let i = 0; i < 8; i++) {
      expect(ctx.room.bet(huu, { kind: 'number', number: 17, amount: 20 })).toBeNull();
      spin(ctx);
    }
    expect(ctx.casino().phase).toBe('board');
    expect(ctx.casino().results.huu).toEqual({ net: 1000, capped: true });
    // Up, the table up, and the goal.
    expect(ctx.friend('huu').happiness).toBe(Math.min(100, happiness + 5 + 5 + 5));
    ctx.seconds(11);
    expect(ctx.course()).toBe('casino');
    ctx.seconds(1.5);
    expect(ctx.course()).toBe('villa');
  });

  test('gives a friend who reloads his place again, and no second chips', async () => {
    const ctx = await atCasino();
    const huu = ctx.by('huu');
    ctx.room.hold(huu, 1);
    ctx.run(2);
    ctx.room.rejoin(huu, { send: () => {}, close: () => {} }, 2);
    ctx.run(2);
    expect(at(ctx.snapOf(huu).pos, CASINO_PLACES[CHARACTER_IDS.indexOf('huu')]!)).toBe(true);
    ctx.seconds(1);
    expect(ctx.casino().chips.huu).toBe(200);
  });

  test('settles the bet of a friend who leaves', async () => {
    const ctx = await atCasino();
    ctx.draw(1.5 / 37);
    const huu = ctx.by('huu');
    ctx.room.bet(huu, { kind: 'red', amount: 100 });
    ctx.room.hold(huu, 1);
    ctx.seconds(16 + 6.5);
    expect(ctx.friend('huu').cash).toBe(300);
  });
});

describe('restarting at the checkpoint, which is the car outside', () => {
  for (const [name, open] of [['the table', atDinner], ['the casino', atCasino]] as const) {
    test(`is refused at ${name}, and moves nobody`, async () => {
      const ctx = await open();
      ctx.seconds(12);
      const before = ctx.players.map((player) => ctx.snapOf(player).pos);
      expect(ctx.room.restartCheckpoint(ctx.admin)).toBe('bad_phase');
      expect(ctx.room.adminTool(ctx.admin, 'skipCheckpoint')).toBe('bad_phase');
      ctx.seconds(1);
      ctx.players.forEach((player, i) => expect(at(ctx.snapOf(player).pos, before[i]!)).toBe(true));
    });
  }
});

describe('the messages', () => {
  test('reach the room', () => {
    const fake = createFakeDeps(RAPIER);
    const server = createRoomServer(fake.deps);
    const a = connectFakeClient(server);
    a.send({ type: 'create', name: 'A', token: 'token-a-abcdefghij' });
    a.send({ type: 'start' });
    for (const message of [{ type: 'dinnerAnswer', accept: true }, { type: 'dinnerBeat', beat: 0, off: 0 }, { type: 'gesture', choice: 'menu', took: 1 }, { type: 'betReady', on: true }] as const) a.send(message);
    expect(a.received.filter((m) => m.type === 'error')).toEqual([]);
    a.send({ type: 'bet', bet: { kind: 'red', amount: 10 } });
    expect(a.last('error').reason).toBe('bad_phase');
    server.stop();
  });
});

