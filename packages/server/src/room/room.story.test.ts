import RAPIER from '@dimforge/rapier3d-compat';
import {
  CHARACTER_IDS,
  GOAL_DONE_HAPPINESS,
  GUN_DAMAGE,
  GOLF_SCOREBOARD_SECONDS,
  NEUTRAL_INPUT,
  STORY_DAYS,
  STORY_DAY_SECONDS,
  STORY_DOWN_LOSE_SECONDS,
  TICK_DT,
  defaultAppearance,
  getCourse,
  golfResults,
  goalDone,
  newWeek,
  parseWeek,
  serialiseWeek,
  vec3,
  IDENTITY,
  type BuiltCourse,
  type CharacterId,
  type DayDef,
  type ServerMessage,
  type Spot,
  type Week,
  type World,
  type WorldEvent,
} from '@lodgy/shared';
import { beforeAll, expect, test } from 'vitest';
import { createRoom, type RoomPlayer } from './room';
import { createMemoryWeekStore } from './weekStore';
import type { WeekStore } from './types';

beforeAll(async () => {
  await RAPIER.init();
});

const token = (n: number) => `token-${n}-abcdefghij`;
const flush = async () => {
  for (let i = 0; i < 20; i += 1) await Promise.resolve();
};

const base = getCourse('test');
const spot = (id: string, kind: Spot['kind'], x: number, z: number): Spot => ({ id, kind, pos: vec3(x, 0, z), radius: 1.5 });
const SPOTS: Spot[] = [
  spot('kitchen-1', 'kitchen', 0, 5),
  spot('chef-1', 'chef', 2, 5),
  spot('laptop-1', 'laptop', -5, 5),
  spot('atm-1', 'atm', 10, 5),
  spot('gate-1', 'gate', 0, -10),
  spot('bed-1', 'bed', -10, 5),
  spot('board-1', 'board', 5, 5),
];

const CAMP_SPOTS: Spot[] = [spot('camp-table', 'kitchen', 0, 5)];
const ALL_SPOTS = [...SPOTS, ...CAMP_SPOTS];

// Small stand-ins: the villa has spots and no finish near the players; the desert is won on its first tick when `finishing`.
function courses(finishing: boolean, realArrival = false): Record<string, BuiltCourse> {
  const finish = finishing ? { center: base.checkpoints[0]!.spawn.pos, halfExtents: vec3(20, 20, 20), rot: IDENTITY } : base.finish;
  return {
    villa: { ...base, id: 'villa', pickups: [], spots: SPOTS },
    desert: { ...base, id: 'desert', pickups: [], finish },
    'airport-home': { ...base, id: 'airport-home', pickups: [] },
    agafay: { ...base, id: 'agafay', pickups: [], targetTime: 160 },
    camp: { ...base, id: 'camp', pickups: [], spots: CAMP_SPOTS },
    ...(realArrival ? {} : { arrival: { ...base, id: 'arrival', pickups: [] } }),
  };
}

interface Options {
  week?: Week;
  raw?: string;
  outingFinishes?: boolean;
  characters?: CharacterId[];
  store?: WeekStore;
  noun?: string;
  random?: () => number;
  failLoad?: boolean;
  // Plays the real day 1 (Sunday); otherwise day 1 is the test day.
  sunday?: boolean;
  realArrival?: boolean;
  // Plays the real day 2 (Monday).
  monday?: boolean;
  days?: Record<number, DayDef>;
}

async function setup(options: Options = {}) {
  const store = options.store ?? createMemoryWeekStore();
  const noun = options.noun ?? 'villa';
  if (options.monday && !options.week) options = { ...options, week: seeded((w) => { w.day = 2; }) };
  if (options.week) await store.save(noun, serialiseWeek(options.week));
  if (options.raw !== undefined) await store.save(noun, options.raw);
  const logs: string[] = [];
  const loading: WeekStore = options.failLoad ? { load: () => Promise.reject(new Error('disk')), save: (n, j) => store.save(n, j) } : store;
  const room = createRoom(RAPIER, { noun, courses: courses(options.outingFinishes ?? false, options.realArrival), ...(options.days ? { days: options.days } : options.sunday || options.monday ? {} : { days: { 1: STORY_DAYS[0]! } }), weekStore: loading, random: options.random ?? (() => 0), log: (message) => logs.push(message) }, 0);
  let time = 0;
  const messages: ServerMessage[] = [];
  const characters = options.characters ?? ['sounile'];
  const players: RoomPlayer[] = characters.map((id, i) => {
    // Only the admin's connection is recorded, so a broadcast shows once.
    const player = room.add(`P${i + 1}`, token(i + 1), { send: (data) => { if (i === 0) messages.push(JSON.parse(data) as ServerMessage); }, close: () => {} });
    room.setAppearance(player, defaultAppearance(id));
    return player;
  });
  const admin = players[0]!;
  const patched = new WeakSet<World>();
  const pending: WorldEvent[] = [];
  const holding = new Map<string, number>();
  const seqs = new Map<string, number>();
  const run = (ticks: number) => {
    for (let i = 0; i < ticks; i++) {
      const world = room.debugWorld();
      // Events the real world would emit are injected into the next step of whichever world is current.
      if (world && !patched.has(world)) {
        patched.add(world);
        const step = world.step.bind(world);
        world.step = (...args) => [...step(...args), ...pending.splice(0)];
      }
      for (const player of players) {
        if (!holding.has(player.playerId)) continue;
        const seq = (seqs.get(player.playerId) ?? 0) + 1;
        seqs.set(player.playerId, seq);
        room.pushInput(player, { ...NEUTRAL_INPUT, seq, use: true });
      }
      time += TICK_DT;
      room.update(time);
    }
  };
  const ofType = <T extends ServerMessage['type']>(type: T) => messages.filter((message): message is Extract<ServerMessage, { type: T }> => message.type === type);
  const lastOf = <T extends ServerMessage['type']>(type: T) => ofType(type)[ofType(type).length - 1]!;
  // The current world reports its stage as won from now on.
  const winAt = (elapsed: number) => {
    const current = room.debugWorld()!;
    const status = current.status.bind(current);
    current.status = () => ({ ...status(), state: 'won', elapsed });
  };
  const win = () => {
    const current = room.debugWorld()!;
    const status = current.status.bind(current);
    current.status = () => ({ ...status(), state: 'won' });
  };
  const emit = (player: RoomPlayer, spotId: string) => {
    const kind = ALL_SPOTS.find((entry) => entry.id === spotId)!.kind;
    pending.push({ kind: 'spot', tick: 0, playerId: player.playerId, spotId, spotKind: kind });
  };
  const at = (player: RoomPlayer, spotId: string) => room.debugWorld()!.teleportPlayer(player.playerId, ALL_SPOTS.find((entry) => entry.id === spotId)!.pos);
  const week = () => room.debugWeek()!;
  const friend = (id: CharacterId) => week().friends[id];
  const enterStory = async () => {
    room.configure(admin, { courseId: 'desert', vehicleId: 'lodgy', timeOfDay: 'midday', weather: 'clear', chain: false, mode: 'story' });
    await flush();
    for (const player of players.slice(1)) room.setReady(player, true);
    run(2);
    return room.start(admin);
  };
  room.announce();
  run(2);
  return { room, store, noun, logs, players, admin, messages, run, ofType, lastOf, win, winAt, emit, at, week, friend, enterStory, holding, pending, time: () => time };
}

const seeded = (change: (w: Week) => void): Week => {
  const w = newWeek();
  change(w);
  w.morning = JSON.parse(JSON.stringify({ ...w, morning: null })) as Week;
  return w;
};

// --- S1: story mode ---

test('S1: race stays the default; story start loads the week, builds the villa and sends its stage', async () => {
  const { room, admin, ofType, enterStory, lastOf } = await setup({ week: seeded((w) => { w.day = 3; w.finishedDays = [1, 2]; }) });
  expect(lastOf('lobby').mode).toBe('race');
  expect(lastOf('lobby').story).toBeUndefined();
  expect(await enterStory()).toBeNull();
  expect(room.phase()).toBe('playing');
  expect(room.debugWorld()!.course.id).toBe('villa');
  expect(ofType('stage')).toEqual([{ type: 'stage', courseId: 'villa', index: 0, of: 1 }]);
  expect(lastOf('lobby').story).toEqual({ day: 3, finishedDays: [1, 2] });
  expect(lastOf('storyState').day).toBe(3);
  expect(room.debugWeek()!.goals.map((goal) => goal.status)).toEqual(['pending', 'pending', 'pending', 'pending', 'pending']);
  room.toLobby(admin);
  room.dispose();
});

test('S1: start waits for the week to load, and a race start never touches the store', async () => {
  const { room, admin, run } = await setup();
  room.configure(admin, { courseId: 'desert', vehicleId: 'lodgy', timeOfDay: 'midday', weather: 'clear', chain: false, mode: 'story' });
  expect(room.start(admin)).toBe('bad_phase');
  await flush();
  run(1);
  expect(room.start(admin)).toBeNull();
  room.dispose();
});

test('S1: a race start in a room whose mode is race builds the course and sends no story messages', async () => {
  const { room, admin, ofType } = await setup();
  room.configure(admin, { courseId: 'desert', vehicleId: 'lodgy', timeOfDay: 'midday', weather: 'clear', chain: false, mode: 'race' });
  expect(room.start(admin)).toBeNull();
  expect(room.debugWorld()!.course.id).toBe('desert');
  expect(ofType('stage')).toEqual([]);
  expect(ofType('storyState')).toEqual([]);
  room.dispose();
});

// --- S2: present and absent ---

test('S2: the friends of the connected players are present; the rest are absent on the couch, and snapshots say so', async () => {
  const { enterStory, run, ofType, room } = await setup({ characters: ['luiz', 'huu'] });
  await enterStory();
  run(6);
  const snapshot = ofType('snapshot').filter((message) => message.absent !== undefined).pop()!;
  expect(snapshot.absent).toEqual(['sounile', 'rafael', 'nandan', 'alexander']);
  expect(Object.keys(ofType('storyState').pop()!.friends).sort()).toEqual(['huu', 'luiz']);
  room.dispose();
});

test('S2: a race snapshot has no absent field', async () => {
  const { room, admin, run, ofType } = await setup();
  room.start(admin);
  run(6);
  expect(ofType('snapshot').every((message) => message.absent === undefined)).toBe(true);
  room.dispose();
});

// --- S3: clock and needs ---

test('S3: the clock and the needs advance with the ticks; absent friends stay frozen', async () => {
  const { enterStory, run, week, friend, room } = await setup({ characters: ['luiz'] });
  await enterStory();
  run(600);
  expect(week().clock).toBeCloseTo(10, 1);
  expect(friend('luiz').food).toBeCloseTo(79, 1);
  expect(friend('huu')).toEqual(newWeek().friends.huu);
  room.dispose();
});

test('S3: holding use at a laptop gives a vibecode tick every 10 s', async () => {
  const { enterStory, run, emit, players, holding, friend, room, at } = await setup();
  await enterStory();
  const [p1] = players;
  at(p1!, 'laptop-1');
  emit(p1!, 'laptop-1');
  holding.set(p1!.playerId, 1);
  run(9 * 60);
  const before = friend('sounile').happiness;
  run(2 * 60);
  // The goal gave +5 at the first use; the first tick of 10 s gave +5 more.
  expect(friend('sounile').happiness).toBeCloseTo(before + 5, 1);
  expect(friend('sounile').happiness).toBeCloseTo(80, 1);
  holding.clear();
  run(30 * 60);
  expect(friend('sounile').happiness).toBeCloseTo(80, 1);
  room.dispose();
});

// --- S4: spots ---

test('S4: the atm takes 500 or the rest of the bank; the kitchen buys and eats the cheapest food and completes the eat goal', async () => {
  const { enterStory, run, emit, players, friend, week, room, at } = await setup();
  await enterStory();
  const [p1] = players;
  at(p1!, 'atm-1');
  emit(p1!, 'atm-1');
  run(2);
  expect(friend('sounile').cash).toBe(500);
  expect(friend('sounile').bank).toBe(1500);
  room.debugWeek()!.friends.sounile.bank = 120;
  emit(p1!, 'atm-1');
  run(2);
  expect(friend('sounile').cash).toBe(620);
  expect(friend('sounile').bank).toBe(0);
  const food = friend('sounile').food;
  at(p1!, 'kitchen-1');
  emit(p1!, 'kitchen-1');
  run(2);
  expect(friend('sounile').cash).toBe(615);
  expect(friend('sounile').food).toBeGreaterThan(food);
  expect(week().goals.find((goal) => goal.id === 'eat')!.status).toBe('done');
  room.dispose();
});

test('S4: a meal needs cash, and a together goal needs every present friend near the spot', async () => {
  const { enterStory, run, emit, players, friend, week, room, at } = await setup({ characters: ['sounile', 'luiz'] });
  await enterStory();
  const [p1, p2] = players;
  room.debugWeek()!.friends.sounile.cash = 50;
  at(p1!, 'kitchen-1');
  at(p2!, 'bed-1');
  emit(p2!, 'kitchen-1');
  run(2);
  // Luiz has no cash.
  expect(friend('luiz').cash).toBe(0);
  expect(week().goals.find((goal) => goal.id === 'eat')!.status).toBe('pending');
  emit(p1!, 'kitchen-1');
  run(2);
  expect(friend('sounile').cash).toBe(45);
  // Eaten, but Luiz stands in the bedroom.
  expect(week().goals.find((goal) => goal.id === 'eat')!.status).toBe('pending');
  at(p2!, 'kitchen-1');
  emit(p1!, 'kitchen-1');
  run(2);
  expect(week().goals.find((goal) => goal.id === 'eat')!.status).toBe('done');
  room.dispose();
});

test('S4: the chef gives pizza to Nandan only, and the kitchen has nothing for him', async () => {
  const { enterStory, run, emit, players, friend, week, room, at } = await setup({ characters: ['nandan', 'luiz'] });
  await enterStory();
  const [nandan, luiz] = players;
  room.debugWeek()!.friends.nandan.cash = 100;
  room.debugWeek()!.friends.luiz.food = 20;
  room.debugWeek()!.friends.nandan.food = 30;
  at(nandan!, 'chef-1');
  at(luiz!, 'chef-1');
  emit(luiz!, 'chef-1');
  run(2);
  expect(friend('luiz').food).toBeLessThanOrEqual(20);
  const food = friend('nandan').food;
  emit(nandan!, 'kitchen-1');
  run(2);
  expect(friend('nandan').cash).toBe(100);
  expect(friend('nandan').food).toBe(food);
  at(luiz!, 'bed-1');
  emit(nandan!, 'chef-1');
  run(2);
  expect(friend('nandan').food).toBeGreaterThan(food + 40);
  expect(week().goals.find((goal) => goal.id === 'eat')!.status).toBe('pending');
  at(luiz!, 'chef-1');
  emit(nandan!, 'chef-1');
  run(2);
  expect(week().goals.find((goal) => goal.id === 'eat')!.status).toBe('done');
  room.dispose();
});

test('S4: the gate starts the outing only once its after goal is done', async () => {
  const { enterStory, run, emit, players, ofType, week, room, at } = await setup();
  await enterStory();
  const [p1] = players;
  room.debugWeek()!.friends.sounile.cash = 50;
  at(p1!, 'gate-1');
  emit(p1!, 'gate-1');
  run(2);
  expect(room.debugWorld()!.course.id).toBe('villa');
  at(p1!, 'kitchen-1');
  emit(p1!, 'kitchen-1');
  run(2);
  expect(week().goals.find((goal) => goal.id === 'eat')!.status).toBe('done');
  emit(p1!, 'gate-1');
  run(2);
  expect(room.debugWorld()!.course.id).toBe('desert');
  expect(ofType('stage').map(({ courseId, index, of }) => [courseId, index, of])).toEqual([['villa', 0, 1], ['desert', 0, 1]]);
  room.dispose();
});

test('S4: a bed does nothing in the day', async () => {
  const { enterStory, run, emit, players, room, at, week } = await setup();
  await enterStory();
  at(players[0]!, 'bed-1');
  emit(players[0]!, 'bed-1');
  run(2);
  expect(room.phase()).toBe('playing');
  expect(week().day).toBe(1);
  room.dispose();
});

// --- S5: outings ---

async function toOuting(options: Options = {}) {
  const ctx = await setup(options);
  await ctx.enterStory();
  const [p1] = ctx.players;
  ctx.room.debugWeek()!.friends.sounile.cash = 50;
  ctx.at(p1!, 'kitchen-1');
  ctx.emit(p1!, 'kitchen-1');
  ctx.emit(p1!, 'gate-1');
  ctx.run(2);
  return ctx;
}

test('S5: an outing takes the friends health in, and on finishing writes it back, completes the goal and returns to the villa', async () => {
  const { room, run, ofType, week, friend, players } = await toOuting({ outingFinishes: true });
  // The desert is won on its first tick.
  run(3);
  expect(room.debugWorld()!.course.id).toBe('villa');
  expect(week().goals.find((goal) => goal.id === 'outing')!.status).toBe('done');
  expect(ofType('stage').map((message) => message.courseId)).toEqual(['villa', 'desert', 'villa']);
  expect(friend('sounile').health).toBe(100);
  expect(players.length).toBe(1);
  room.dispose();
});

test('S5: the health a friend has goes into the outing and comes back with him', async () => {
  const { room, run, friend, players, week } = await toOuting();
  expect(room.debugWorld()!.course.id).toBe('desert');
  expect(room.debugWorld()!.debugPlayerHealth(players[0]!.playerId)).toBe(100);
  room.debugWorld()!.debugHurt(players[0]!.playerId, 30);
  run(2);
  expect(room.debugWorld()!.debugPlayerHealth(players[0]!.playerId)).toBe(70);
  // Night brings the group home.
  week().clock = STORY_DAY_SECONDS - TICK_DT;
  run(2);
  expect(room.debugWorld()!.course.id).toBe('villa');
  expect(friend('sounile').health).toBeCloseTo(70, 0);
  expect(room.debugWorld()!.debugPlayerHealth(players[0]!.playerId)).toBe(70);
  // The goal was not done.
  expect(week().goals.find((goal) => goal.id === 'outing')!.status).toBe('pending');
  room.dispose();
});

test('S5: an absent friend gets one "at the WC" toast per outing', async () => {
  const { ofType } = await toOuting({ characters: ['sounile'] });
  const toasts = ofType('toast').map((message) => message.text);
  expect(toasts).toContain('Rafael is at the WC');
  expect(toasts.filter((text) => text === 'Rafael is at the WC')).toHaveLength(1);
  expect(toasts).not.toContain('Sounile is at the WC');
});

test('S5 (review 1): a player who drops during an outing leaves the outing running, his friend is absent at once and his needs freeze', async () => {
  const ctx = await setup({ characters: ['sounile', 'luiz'] });
  await ctx.enterStory();
  const [p1, p2] = ctx.players;
  ctx.room.debugWeek()!.friends.sounile.cash = 50;
  ctx.at(p1!, 'kitchen-1');
  ctx.at(p2!, 'kitchen-1');
  ctx.emit(p1!, 'kitchen-1');
  ctx.emit(p1!, 'gate-1');
  ctx.run(2);
  expect(ctx.room.debugWorld()!.course.id).toBe('desert');
  ctx.run(120);
  ctx.room.hold(p2!, ctx.time());
  const frozen = JSON.parse(JSON.stringify(ctx.friend('luiz')));
  const sounileFood = ctx.friend('sounile').food;
  ctx.run(600);
  expect(ctx.room.debugWorld()!.course.id).toBe('desert');
  expect(ctx.friend('luiz')).toEqual(frozen);
  expect(ctx.friend('sounile').food).toBeLessThan(sounileFood);
  ctx.run(6);
  expect(Object.keys(ctx.lastOf('storyState').friends)).toEqual(['sounile']);
  ctx.room.dispose();
});

test('S5 (review 4): night falling on the tick a stage is won sends the group home once', async () => {
  const ctx = await setup({ outingFinishes: true, week: seeded((w) => { w.clock = STORY_DAY_SECONDS - 0.001; }) });
  await ctx.enterStory();
  const [p1] = ctx.players;
  ctx.room.debugWeek()!.friends.sounile.cash = 50;
  ctx.at(p1!, 'kitchen-1');
  ctx.emit(p1!, 'kitchen-1');
  ctx.emit(p1!, 'gate-1');
  ctx.run(1);
  // The kitchen use and the gate use happen in the first tick: night has not been noticed, the outing has begun.
  expect(ctx.room.debugWorld()!.course.id).toBe('desert');
  ctx.run(10);
  expect(ctx.ofType('stage').map((message) => message.courseId)).toEqual(['villa', 'desert', 'villa']);
  expect(ctx.ofType('toast').filter((message) => message.text === 'Go to bed')).toHaveLength(1);
  expect(ctx.week().goals.find((goal) => goal.id === 'outing')!.status).toBe('done');
  ctx.room.dispose();
});

// --- S6: night ---

test('S6: at the villa, night asks for bed; everyone in bed ends the day with a summary, saves, and returns to the lobby', async () => {
  const ctx = await setup({ characters: ['sounile', 'luiz'], week: seeded((w) => { w.clock = STORY_DAY_SECONDS - 1; }) });
  await ctx.enterStory();
  const [p1, p2] = ctx.players;
  ctx.at(p1!, 'laptop-1');
  ctx.emit(p1!, 'laptop-1');
  ctx.run(120);
  expect(ctx.ofType('toast').map((message) => message.text)).toContain('Go to bed');
  expect(ctx.lastOf('storyState').night).toBe(true);
  ctx.emit(p1!, 'bed-1');
  ctx.run(2);
  expect(ctx.room.phase()).toBe('playing');
  ctx.emit(p2!, 'bed-1');
  ctx.run(2);
  expect(ctx.room.phase()).toBe('lobby');
  expect(ctx.lastOf('daySummary')).toEqual({ type: 'daySummary', day: 1, done: ['vibecode'], missed: ['eat', 'outing'], skipped: [] });
  expect(ctx.lastOf('lobby').story).toEqual({ day: 2, finishedDays: [1] });
  expect(ctx.lastOf('lobby').phase).toBe('lobby');
  await flush();
  const saved = parseWeek((await ctx.store.load(ctx.noun))!)!;
  expect(saved.day).toBe(2);
  expect(saved.clock).toBe(0);
  // Missed goals cost the present friends happiness; sleep resets tiredness.
  expect(saved.friends.luiz.tiredness).toBe(10);
  expect(saved.friends.luiz.happiness).toBeLessThan(70);
  expect(saved.friends.huu).toEqual(newWeek().friends.huu);
  ctx.room.dispose();
});

test('S6: without everyone in bed the day ends 60 s after night', async () => {
  const ctx = await setup({ week: seeded((w) => { w.clock = STORY_DAY_SECONDS - 1; }) });
  await ctx.enterStory();
  ctx.run(60 + 59 * 60);
  expect(ctx.room.phase()).toBe('playing');
  ctx.run(2 * 60);
  expect(ctx.room.phase()).toBe('lobby');
  expect(ctx.lastOf('daySummary').missed).toEqual(['vibecode', 'eat', 'outing']);
  ctx.room.dispose();
});

test('S6: night outside the villa brings the group home, and the day then ends in bed', async () => {
  const ctx = await toOuting();
  ctx.week().clock = STORY_DAY_SECONDS - TICK_DT;
  ctx.run(3);
  expect(ctx.room.debugWorld()!.course.id).toBe('villa');
  expect(ctx.ofType('toast').map((message) => message.text)).toContain('Go to bed');
  ctx.emit(ctx.players[0]!, 'bed-1');
  ctx.run(2);
  expect(ctx.room.phase()).toBe('lobby');
  expect(ctx.lastOf('daySummary').missed).toContain('outing');
  ctx.room.dispose();
});

// --- S7: losing the day ---

test('S7: a friend downed for 60 s without a revive loses the day: the villa is rebuilt at the morning and the week is as it was', async () => {
  const ctx = await setup({ characters: ['sounile', 'luiz'] });
  await ctx.enterStory();
  const [p1, p2] = ctx.players;
  ctx.room.debugWeek()!.friends.sounile.bank = 1;
  ctx.week().friends.luiz.cash = 77;
  ctx.at(p1!, 'atm-1');
  ctx.emit(p1!, 'atm-1');
  ctx.run(2);
  expect(ctx.friend('sounile').cash).toBe(1);
  ctx.pending.push({ kind: 'downed', tick: 0, playerId: p2!.playerId });
  ctx.run(59 * 60);
  expect(ctx.ofType('toast').map((message) => message.text)).not.toContain('Day lost');
  ctx.run(2 * 60);
  expect(ctx.ofType('toast').map((message) => message.text)).toContain('Day lost');
  expect(ctx.ofType('stage').map((message) => message.courseId)).toEqual(['villa', 'villa']);
  expect(ctx.room.phase()).toBe('playing');
  // A second of the new day has passed since the loss.
  expect(ctx.week().clock).toBeLessThan(2);
  expect(ctx.friend('sounile').cash).toBe(0);
  expect(ctx.friend('luiz').cash).toBe(0);
  expect(ctx.week().goals.map((goal) => goal.status)).toEqual(['pending', 'pending', 'pending']);
  // Step 46: the new day starts its tally again.
  ctx.run(3 * 60);
  expect(ctx.lastOf('tally').players[p2!.playerId]!.downs).toBe(0);
  ctx.room.dispose();
});

test('S7: a friend really downed in the world is not respawned and the day is lost at 60 s', async () => {
  const ctx = await setup({ characters: ['sounile', 'luiz'] });
  await ctx.enterStory();
  const [, p2] = ctx.players;
  ctx.room.debugWorld()!.debugHurt(p2!.playerId, 100);
  ctx.run(59 * 60);
  const downed = ctx.room.debugWorld()!.snapshot().players.find((player) => player.playerId === p2!.playerId)!.downed;
  expect(downed).not.toBeNull();
  expect(ctx.ofType('toast').map((message) => message.text)).not.toContain('Day lost');
  ctx.run(3 * 60);
  expect(ctx.ofType('toast').map((message) => message.text)).toContain('Day lost');
  ctx.room.dispose();
});

test('S7: a revive stops the count', async () => {
  const ctx = await setup({ characters: ['sounile', 'luiz'] });
  await ctx.enterStory();
  const [, p2] = ctx.players;
  ctx.pending.push({ kind: 'downed', tick: 0, playerId: p2!.playerId });
  ctx.run(30 * 60);
  ctx.pending.push({ kind: 'revive', tick: 0, playerId: p2!.playerId });
  ctx.run(60 * 60);
  expect(ctx.ofType('toast').map((message) => message.text)).not.toContain('Day lost');
  ctx.room.dispose();
});

test('S7: hunger costs the world health, and a starved friend is downed in the world', async () => {
  const ctx = await setup();
  await ctx.enterStory();
  ctx.week().friends.sounile.food = 0;
  ctx.run(10 * 60);
  const health = ctx.room.debugWorld()!.debugPlayerHealth(ctx.players[0]!.playerId);
  expect(health).toBeLessThan(100);
  expect(health).toBeGreaterThan(95);
  ctx.room.dispose();
});

// --- S8: Rafael's anger ---

async function shooting(anger: number) {
  const ctx = await setup({ characters: ['sounile', 'rafael'], week: seeded((w) => { w.friends.rafael.anger = anger; w.friends.rafael.food = 5; }) });
  await ctx.enterStory();
  const [p1, p2] = ctx.players;
  ctx.run(2);
  const world = ctx.room.debugWorld()!;
  const snap = world.snapshot().players;
  const target = snap.find((entry) => entry.playerId === p1!.playerId)!.pos;
  const from = snap.find((entry) => entry.playerId === p2!.playerId)!.pos;
  const shot = (): WorldEvent => ({ kind: 'shot', tick: 0, playerId: p2!.playerId, pos: { x: from.x, y: from.y + 1.2, z: from.z }, to: { x: target.x, y: target.y + 1.2, z: target.z }, hit: false });
  return { ...ctx, world, p1: p1!, shot };
}

test('S8: Rafaels shot hits an ally only while his anger is full', async () => {
  const calm = await shooting(60);
  calm.pending.push(calm.shot());
  calm.run(2);
  expect(calm.world.debugPlayerHealth(calm.p1.playerId)).toBe(100);
  calm.room.dispose();
  const angry = await shooting(100);
  expect(angry.week().friends.rafael.anger).toBe(100);
  angry.pending.push(angry.shot());
  angry.run(2);
  expect(angry.world.debugPlayerHealth(angry.p1.playerId)).toBe(100 - GUN_DAMAGE);
  angry.room.dispose();
});

test('S8: only Rafael hits allies', async () => {
  const ctx = await shooting(100);
  const shot = ctx.shot();
  ctx.pending.push({ ...shot, playerId: ctx.p1.playerId });
  ctx.run(2);
  expect(ctx.world.debugPlayerHealth(ctx.p1.playerId)).toBe(100);
  ctx.room.dispose();
});

// --- S9: saving ---

test('S9 (review 3): a room that empties mid-day keeps the morning, and a later room of the same noun resumes there', async () => {
  const store = createMemoryWeekStore();
  const first = await setup({ store });
  await first.enterStory();
  const [p1] = first.players;
  first.at(p1!, 'atm-1');
  first.emit(p1!, 'atm-1');
  first.run(600);
  expect(first.friend('sounile').cash).toBe(500);
  expect(first.friend('sounile').food).toBeLessThan(80);
  first.room.hold(p1!, first.time());
  await flush();
  const saved = parseWeek((await store.load('villa'))!)!;
  expect(saved.clock).toBe(0);
  expect(saved.friends.sounile.cash).toBe(0);
  expect(saved.friends.sounile.food).toBe(80);
  first.room.dispose();

  const second = await setup({ store });
  await second.enterStory();
  expect(second.week().clock).toBe(0);
  expect(second.friend('sounile').cash).toBe(0);
  expect(second.friend('sounile').food).toBe(80);
  second.room.dispose();
});

test('S9 (step 47): a save during an outing is the moment of the last goal done', async () => {
  const store = createMemoryWeekStore();
  const ctx = await toOuting({ store });
  expect(ctx.room.debugWorld()!.course.id).toBe('desert');
  ctx.room.hold(ctx.players[0]!, ctx.time());
  await flush();
  const saved = parseWeek((await store.load('villa'))!)!;
  expect(saved.goals.filter((g) => g.status === 'done').map((g) => g.id)).toEqual(['eat']);
  expect(saved.friends.sounile.cash).toBe(45);
  expect(saved.clock).toBeGreaterThan(0);
  expect(saved.morning!.friends.sounile.cash).toBe(0);
  ctx.room.dispose();
});

test('S9: losing the day saves the morning', async () => {
  const store = createMemoryWeekStore();
  const ctx = await setup({ store, characters: ['sounile', 'luiz'] });
  await ctx.enterStory();
  ctx.pending.push({ kind: 'downed', tick: 0, playerId: ctx.players[1]!.playerId });
  ctx.run(61 * 60);
  await flush();
  expect(parseWeek((await store.load('villa'))!)!.day).toBe(1);
  ctx.room.dispose();
});

test('S9: the admin resets the week from the lobby, and only there', async () => {
  const store = createMemoryWeekStore();
  const ctx = await setup({ store, week: seeded((w) => { w.day = 4; w.finishedDays = [1, 2, 3]; }), characters: ['sounile', 'luiz'] });
  ctx.room.configure(ctx.admin, { courseId: 'desert', vehicleId: 'lodgy', timeOfDay: 'midday', weather: 'clear', chain: false, mode: 'story' });
  await flush();
  expect(ctx.lastOf('lobby').story).toEqual({ day: 4, finishedDays: [1, 2, 3] });
  expect(ctx.room.resetWeek(ctx.players[1]!)).toBe('not_admin');
  expect(ctx.room.resetWeek(ctx.admin)).toBeNull();
  expect(ctx.lastOf('lobby').story).toEqual({ day: 1, finishedDays: [] });
  await flush();
  expect(parseWeek((await store.load('villa'))!)!.day).toBe(1);
  ctx.room.setReady(ctx.players[1]!, true);
  ctx.room.start(ctx.admin);
  expect(ctx.room.resetWeek(ctx.admin)).toBe('bad_phase');
  ctx.room.dispose();
});

test('S9 (review 5): a corrupt saved week is logged and replaced by a new one, never a crash', async () => {
  const ctx = await setup({ raw: '{"version":1,"day":"x"' });
  expect(await ctx.enterStory()).toBeNull();
  expect(ctx.logs.some((line) => line.includes('corrupt'))).toBe(true);
  expect(ctx.week().day).toBe(1);
  expect(ctx.week().friends).toEqual(newWeek().friends);
  expect(ctx.week().finishedDays).toEqual([]);
  ctx.room.dispose();
});

test('S9: a store that cannot load is logged and a new week starts', async () => {
  const ctx = await setup({ failLoad: true });
  expect(await ctx.enterStory()).toBeNull();
  expect(ctx.logs).toHaveLength(1);
  expect(ctx.week().day).toBe(1);
  ctx.room.dispose();
});

test('S9: a week from a store that never saw this room starts new', async () => {
  const ctx = await setup({ noun: 'fresh' });
  await ctx.enterStory();
  expect(ctx.week().friends).toEqual(newWeek().friends);
  ctx.room.dispose();
});

// --- S10, phone, complain, phrase ---

test('S10: the lobby carries story only in story mode', async () => {
  const ctx = await setup();
  ctx.room.configure(ctx.admin, { courseId: 'desert', vehicleId: 'lodgy', timeOfDay: 'midday', weather: 'clear', chain: false, mode: 'story' });
  await flush();
  expect(ctx.lastOf('lobby').story).toEqual({ day: 1, finishedDays: [] });
  ctx.room.configure(ctx.admin, { courseId: 'desert', vehicleId: 'lodgy', timeOfDay: 'midday', weather: 'clear', chain: false, mode: 'race' });
  expect(ctx.lastOf('lobby').story).toBeUndefined();
  ctx.room.dispose();
});

test('phone: withdraw, shop and eat answer cannot_buy when refused; Alexander only buys on the phone', async () => {
  const ctx = await setup({ characters: ['alexander', 'luiz'] });
  const [alexander, luiz] = ctx.players;
  expect(ctx.room.phone(alexander!, { kind: 'withdraw', amount: 100 })).toBe('bad_phase');
  await ctx.enterStory();
  expect(ctx.room.phone(alexander!, { kind: 'withdraw', amount: 100 })).toBeNull();
  expect(ctx.friend('alexander').cash).toBe(100);
  expect(ctx.room.phone(alexander!, { kind: 'withdraw', amount: 5000 })).toBe('cannot_buy');
  expect(ctx.room.phone(alexander!, { kind: 'phoneBuy', item: 'tcgPack' })).toBeNull();
  expect(ctx.friend('alexander').bank).toBe(2000 - 100 - 150);
  expect(ctx.room.phone(luiz!, { kind: 'phoneBuy', item: 'tcgPack' })).toBe('cannot_buy');
  expect(ctx.room.phone(alexander!, { kind: 'buy', item: 'water' })).toBeNull();
  expect(ctx.friend('alexander').items).toEqual(['water']);
  expect(ctx.room.phone(alexander!, { kind: 'eat', item: 'water' })).toBeNull();
  expect(ctx.room.phone(alexander!, { kind: 'eat', item: 'water' })).toBe('cannot_buy');
  ctx.room.dispose();
});

test('phone: Fake Republic pays into the bank once a day, only when poor, and tells the player', async () => {
  const ctx = await setup({ random: () => 0.3 });
  await ctx.enterStory();
  const [p1] = ctx.players;
  expect(ctx.room.phone(p1!, { kind: 'fakeRepublic', pick: 1 })).toBe('cannot_buy');
  ctx.week().friends.sounile.bank = 50;
  expect(ctx.room.phone(p1!, { kind: 'fakeRepublic', pick: 1 })).toBeNull();
  expect(ctx.ofType('fakeRepublic')).toEqual([{ type: 'fakeRepublic', pick: 1, outcome: 300 }]);
  expect(ctx.friend('sounile').bank).toBe(350);
  ctx.week().friends.sounile.bank = 50;
  expect(ctx.room.phone(p1!, { kind: 'fakeRepublic', pick: 1 })).toBe('cannot_buy');
  ctx.room.dispose();
});

test('complain: Luiz complains with a cooldown, and everyone gets the same line', async () => {
  const ctx = await setup({ characters: ['luiz', 'huu'], random: () => 0.5 });
  const [luiz, huu] = ctx.players;
  ctx.room.complain(luiz!);
  expect(ctx.ofType('complain')).toEqual([]);
  await ctx.enterStory();
  ctx.room.complain(huu!);
  expect(ctx.ofType('complain')).toEqual([]);
  const happiness = ctx.friend('luiz').happiness;
  ctx.room.complain(luiz!);
  expect(ctx.lastOf('complain')).toEqual({ type: 'complain', playerId: luiz!.playerId, line: 6 });
  expect(ctx.friend('luiz').happiness).toBe(happiness + 2);
  ctx.room.complain(luiz!);
  expect(ctx.ofType('complain')).toHaveLength(1);
  ctx.run(21 * 60);
  ctx.room.complain(luiz!);
  expect(ctx.ofType('complain')).toHaveLength(2);
  ctx.room.dispose();
});

test('phrase: Huus quick phrase "Le mal est fait" updates lastPhrase, other lines do not', async () => {
  const ctx = await setup({ characters: ['huu'] });
  await ctx.enterStory();
  const [huu] = ctx.players;
  ctx.run(60);
  ctx.room.chat(huu!, 'Thanks!', ctx.time());
  expect(ctx.friend('huu').lastPhrase).toBeNull();
  ctx.room.chat(huu!, 'Le mal est fait', ctx.time() + 10);
  expect(ctx.friend('huu').lastPhrase).toBeCloseTo(ctx.week().clock, 6);
  ctx.room.dispose();
});

test('story: restartCourse is refused, toLobby keeps the morning, and a joiner mid-day is sent the stage and joins with his saved needs', async () => {
  const ctx = await setup({ week: seeded((w) => { w.friends.luiz.health = 60; w.friends.luiz.food = 33; }) });
  await ctx.enterStory();
  expect(ctx.room.restartCourse(ctx.admin)).toBe('bad_phase');
  const messages: ServerMessage[] = [];
  const luiz = ctx.room.add('P9', token(9), { send: (data) => messages.push(JSON.parse(data) as ServerMessage), close: () => {} });
  luiz.appearance = defaultAppearance('luiz');
  ctx.room.catchUp(luiz);
  expect(messages.find((message) => message.type === 'stage')).toEqual({ type: 'stage', courseId: 'villa', index: 0, of: 1 });
  ctx.run(20);
  expect(ctx.room.debugWorld()!.debugPlayerHealth(luiz.playerId)).toBeCloseTo(60, 0);
  expect(ctx.friend('luiz').food).toBeCloseTo(33, 0);
  expect(CHARACTER_IDS.includes('luiz')).toBe(true);
  ctx.room.dispose();
});

// --- S8: Sunday (step 41b) ---

const stages = (ctx: Awaited<ReturnType<typeof setup>>) => ctx.ofType('stage').map((message) => message.courseId);
const statusOf = (ctx: Awaited<ReturnType<typeof setup>>, goalId: string) => ctx.week().goals.find((goal) => goal.id === goalId)!.status;

async function toSundayVilla(options: Options = {}) {
  const ctx = await setup({ sunday: true, ...options });
  await ctx.enterStory();
  ctx.win();
  ctx.run(2);
  ctx.win();
  ctx.run(2);
  expect(ctx.room.debugWorld()!.course.id).toBe('villa');
  return ctx;
}

test('S8: Sunday opens on foot, then by road, then at the villa, marking each goal done', async () => {
  const ctx = await setup({ sunday: true });
  await ctx.enterStory();
  expect(ctx.room.debugWorld()!.course.id).toBe('arrival');
  expect(ctx.week().goals.map((goal) => [goal.id, goal.status])).toEqual([['arrive', 'pending'], ['driveHome', 'pending'], ['tajine', 'pending'], ['primegolf', 'pending']]);
  ctx.run(30);
  expect(ctx.room.debugWorld()!.course.id).toBe('arrival');
  ctx.win();
  ctx.run(2);
  expect(ctx.room.debugWorld()!.course.id).toBe('airport-home');
  expect(statusOf(ctx, 'arrive')).toBe('done');
  expect(statusOf(ctx, 'driveHome')).toBe('pending');
  ctx.run(30);
  expect(ctx.room.debugWorld()!.course.id).toBe('airport-home');
  ctx.win();
  ctx.run(2);
  expect(ctx.room.debugWorld()!.course.id).toBe('villa');
  expect(statusOf(ctx, 'driveHome')).toBe('done');
  expect(stages(ctx)).toEqual(['arrival', 'airport-home', 'villa']);
  expect(ctx.lastOf('storyState').goals.map((goal) => [goal.id, goal.status])).toEqual([['arrive', 'done'], ['driveHome', 'done'], ['tajine', 'pending'], ['primegolf', 'pending']]);
  ctx.room.dispose();
});

test('S8: the real arrival is built with enemies and its on-foot finish ends the opening when the friend walks in', async () => {
  const ctx = await setup({ sunday: true, realArrival: true });
  await ctx.enterStory();
  const world = ctx.room.debugWorld()!;
  expect(world.course.id).toBe('arrival');
  expect(world.course.finishBy).toBe('players');
  ctx.run(30);
  expect(world.status().state).toBe('running');
  world.teleportPlayer(ctx.players[0]!.playerId, world.course.finish.center);
  ctx.run(10);
  expect(ctx.room.debugWorld()!.course.id).toBe('airport-home');
  expect(statusOf(ctx, 'arrive')).toBe('done');
  ctx.room.dispose();
});

test('S8: losing the day in an opening restarts it at the arrival with the morning week', async () => {
  const ctx = await setup({ sunday: true, characters: ['sounile', 'luiz'] });
  await ctx.enterStory();
  ctx.win();
  ctx.run(2);
  expect(ctx.room.debugWorld()!.course.id).toBe('airport-home');
  expect(statusOf(ctx, 'arrive')).toBe('done');
  ctx.pending.push({ kind: 'downed', tick: 0, playerId: ctx.players[1]!.playerId });
  ctx.run((STORY_DOWN_LOSE_SECONDS + 2) * 60);
  expect(ctx.ofType('toast').map((message) => message.text)).toContain('Day lost');
  expect(ctx.room.debugWorld()!.course.id).toBe('arrival');
  expect(stages(ctx)).toEqual(['arrival', 'airport-home', 'arrival']);
  expect(ctx.week().goals.map((goal) => goal.status)).toEqual(['pending', 'pending', 'pending', 'pending']);
  expect(ctx.week().clock).toBeLessThan(2);
  // The new arrival opens the day again.
  ctx.win();
  ctx.run(2);
  expect(ctx.room.debugWorld()!.course.id).toBe('airport-home');
  ctx.room.dispose();
});

test('S8: night falling in the first opening world sends the group to the villa with both opening goals missed', async () => {
  const ctx = await setup({ sunday: true, week: seeded((w) => { w.clock = STORY_DAY_SECONDS - 0.001; }) });
  await ctx.enterStory();
  expect(ctx.room.debugWorld()!.course.id).toBe('arrival');
  ctx.run(3);
  expect(ctx.room.debugWorld()!.course.id).toBe('villa');
  expect(stages(ctx)).toEqual(['arrival', 'villa']);
  expect(statusOf(ctx, 'arrive')).toBe('pending');
  expect(statusOf(ctx, 'driveHome')).toBe('pending');
  ctx.run(3);
  expect(ctx.ofType('toast').filter((message) => message.text === 'Go to bed')).toHaveLength(1);
  // The opening does not restart: the group stays at the villa and sleeps.
  expect(stages(ctx)).toEqual(['arrival', 'villa']);
  ctx.emit(ctx.players[0]!, 'bed-1');
  ctx.run(2);
  expect(ctx.room.phase()).toBe('lobby');
  expect(ctx.lastOf('daySummary')).toEqual({ type: 'daySummary', day: 1, done: [], missed: ['arrive', 'driveHome', 'tajine', 'primegolf'], skipped: [] });
  ctx.room.dispose();
});

test('S8: night falling on the drive home keeps the arrival done and counts the drive as missed', async () => {
  const ctx = await setup({ sunday: true, week: seeded((w) => { w.clock = STORY_DAY_SECONDS - 5; }) });
  await ctx.enterStory();
  ctx.win();
  ctx.run(2);
  expect(ctx.room.debugWorld()!.course.id).toBe('airport-home');
  ctx.run(6 * 60);
  expect(ctx.room.debugWorld()!.course.id).toBe('villa');
  expect(stages(ctx)).toEqual(['arrival', 'airport-home', 'villa']);
  expect(statusOf(ctx, 'arrive')).toBe('done');
  expect(statusOf(ctx, 'driveHome')).toBe('pending');
  ctx.emit(ctx.players[0]!, 'bed-1');
  ctx.run(5);
  expect(ctx.lastOf('daySummary')).toMatchObject({ done: ['arrive'], missed: ['driveHome', 'tajine', 'primegolf'] });
  ctx.room.dispose();
});

test('S8: the tajine is a free meal for every present friend when they eat together', async () => {
  const ctx = await toSundayVilla({ characters: ['sounile', 'luiz'] });
  const [p1, p2] = ctx.players;
  ctx.week().friends.sounile.cash = 50;
  ctx.week().friends.luiz.cash = 9;
  ctx.week().friends.luiz.food = 10;
  ctx.week().friends.luiz.happiness = 40;
  const happinessBefore = ctx.friend('luiz').happiness;
  // Luiz is away from the kitchen: the tajine is not eaten together.
  ctx.at(p1!, 'kitchen-1');
  ctx.at(p2!, 'gate-1');
  ctx.emit(p1!, 'kitchen-1');
  ctx.run(2);
  expect(statusOf(ctx, 'tajine')).toBe('pending');
  expect(ctx.friend('luiz').food).toBeLessThan(12);
  ctx.at(p2!, 'kitchen-1');
  ctx.week().friends.sounile.cash = 50;
  ctx.emit(p1!, 'kitchen-1');
  ctx.run(2);
  expect(statusOf(ctx, 'tajine')).toBe('done');
  expect(ctx.friend('luiz').food).toBeGreaterThan(55);
  expect(ctx.friend('luiz').happiness).toBeGreaterThan(happinessBefore + 9);
  expect(ctx.friend('luiz').cash).toBe(9);
  expect(ctx.friend('luiz').items).toEqual([]);
  ctx.room.dispose();
});

test('S8: the free tajine completes with 0 cash', async () => {
  const ctx = await toSundayVilla({ characters: ['sounile', 'luiz'] });
  const [p1, p2] = ctx.players;
  ctx.week().friends.sounile.cash = 0;
  ctx.week().friends.luiz.cash = 0;
  ctx.week().friends.luiz.food = 10;
  ctx.at(p1!, 'kitchen-1');
  ctx.at(p2!, 'kitchen-1');
  ctx.emit(p1!, 'kitchen-1');
  ctx.run(2);
  expect(statusOf(ctx, 'tajine')).toBe('done');
  expect(ctx.friend('luiz').food).toBeGreaterThan(55);
  expect(ctx.friend('luiz').cash).toBe(0);
  ctx.room.dispose();
});

async function toGolf(characters: CharacterId[] = ['sounile', 'luiz']) {
  const ctx = await toSundayVilla({ characters });
  const [p1] = ctx.players;
  // The gate does nothing before the tajine.
  ctx.at(p1!, 'gate-1');
  ctx.emit(p1!, 'gate-1');
  ctx.run(2);
  expect(ctx.room.debugWorld()!.course.id).toBe('villa');
  ctx.week().friends.sounile.cash = 50;
  for (const player of ctx.players) ctx.at(player, 'kitchen-1');
  ctx.emit(p1!, 'kitchen-1');
  ctx.run(2);
  expect(statusOf(ctx, 'tajine')).toBe('done');
  ctx.emit(p1!, 'gate-1');
  ctx.run(2);
  return ctx;
}

const playerOf = (ctx: Awaited<ReturnType<typeof setup>>, id: CharacterId) => ctx.players.find((player) => player.appearance.characterId === id)!;
const golfOf = (ctx: Awaited<ReturnType<typeof setup>>) => ctx.room.debugWorld()!.golfState()!;

test('S8: the gate starts PrimeGolf only after the tajine, with no drive, and starts the game for the present friends', async () => {
  const ctx = await toGolf();
  expect(ctx.room.debugWorld()!.course.id).toBe('primegolf');
  expect(stages(ctx)).toEqual(['arrival', 'airport-home', 'villa', 'primegolf']);
  const state = golfOf(ctx);
  expect(state.order).toEqual(CHARACTER_IDS.filter((id) => id === 'sounile' || id === 'luiz'));
  expect(Object.values(state.left)).toEqual([6, 6]);
  expect(ctx.room.debugWorld()!.snapshot().golf?.turn).toBe(state.order[0]);
  expect(statusOf(ctx, 'primegolf')).toBe('pending');
  ctx.room.dispose();
});

test('S8: the clock is paused in PrimeGolf and runs again at the villa', async () => {
  const ctx = await toGolf();
  const clock = ctx.week().clock;
  ctx.run(300);
  expect(ctx.week().clock).toBe(clock);
  ctx.room.dispose();
});

test('S8: a shot from a friend not on turn, or outside golf, is ignored; the friend on turn can shoot', async () => {
  const ctx = await toSundayVilla({ characters: ['sounile', 'luiz'] });
  const [p1] = ctx.players;
  // No golf at the villa: nothing happens, nothing throws.
  ctx.room.golfShot(p1!, { yaw: 0, power: 1, curve: 0 });
  ctx.run(2);
  const golf = await toGolf();
  const state = golfOf(golf);
  const other = playerOf(golf, state.order[1]!);
  const onTurn = playerOf(golf, state.order[0]!);
  golf.room.golfShot(other, { yaw: 0, power: 1, curve: 0 });
  golf.run(3);
  expect(golf.room.debugWorld()!.snapshot().golf?.ball).toBeNull();
  expect(golfOf(golf).turn).toBe(state.order[0]);
  golf.room.golfShot(onTurn, { yaw: 0, power: 0.3, curve: 0 });
  golf.run(3);
  expect(golf.room.debugWorld()!.snapshot().golf?.ball).not.toBeNull();
  // The ball is in play: a second shot is refused too.
  golf.room.golfShot(onTurn, { yaw: 0, power: 0.3, curve: 0 });
  golf.run(400);
  expect(golfOf(golf).scores[state.order[0]!]).toHaveLength(1);
  expect(golfOf(golf).turn).toBe(state.order[1]);
  ctx.room.dispose();
  golf.room.dispose();
});

// The ring 'red' lies 20 m ahead and 12 m to the right: this shot lands in it.
const RED_SHOT = { yaw: -Math.atan2(12, 20), power: 0.36, curve: 0 };

// Plays the game to its end: the first friend aims at the red ring, the others drop the ball at the tee.
async function playGolf(ctx: Awaited<ReturnType<typeof setup>>) {
  const first = golfOf(ctx).order[0]!;
  for (let balls = 0; balls < 40; balls += 1) {
    const turn = golfOf(ctx).turn;
    if (turn === null) break;
    // The last ball stays on the scoreboard before the next can be hit.
    for (let t = 0; t < 400 && ctx.room.debugWorld()!.snapshot().golf?.ball !== null; t += 1) ctx.run(1);
    ctx.room.golfShot(playerOf(ctx, turn), turn === first ? RED_SHOT : { yaw: 0, power: 0, curve: 0 });
    for (let t = 0; t < 600 && golfOf(ctx).turn === turn; t += 1) ctx.run(1);
  }
  return golfOf(ctx);
}

test('S8: a full two-player golf game applies the results, completes the goal and returns the group to the villa', async () => {
  const ctx = await toGolf();
  for (const player of ctx.players) ctx.week().friends[player.appearance.characterId].happiness = 20;
  for (const player of ctx.players) ctx.week().friends[player.appearance.characterId].cash = 200;
  const before = JSON.parse(JSON.stringify(ctx.week())) as Week;
  const first = golfOf(ctx).order[0]!;
  const second = golfOf(ctx).order[1]!;
  const ended = await playGolf(ctx);
  expect(ended.turn).toBeNull();
  expect(ended.scores[first]).toHaveLength(6);
  expect(ended.scores[second]).toEqual([0, 0, 0, 0, 0, 0]);
  expect(ended.scores[first]!.every((points) => points >= 10)).toBe(true);
  // The scoreboard shows before the group leaves.
  expect(ctx.room.debugWorld()!.course.id).toBe('primegolf');
  ctx.run(Math.ceil((GOLF_SCOREBOARD_SECONDS + 1) * 60));
  expect(ctx.room.debugWorld()!.course.id).toBe('villa');
  expect(stages(ctx).slice(-2)).toEqual(['primegolf', 'villa']);
  expect(statusOf(ctx, 'primegolf')).toBe('done');
  const expected = goalDone(golfResults(ended, before), 'primegolf', [first, second]);
  for (const id of [first, second]) {
    expect(ctx.friend(id).happiness).toBeCloseTo(expected.friends[id].happiness, 3);
    expect(ctx.friend(id).cash).toBe(expected.friends[id].cash);
  }
  // The best player gained happiness, the worst paid from his cash.
  expect(ctx.friend(first).happiness).toBeGreaterThanOrEqual(before.friends[first].happiness + 15);
  expect(ctx.friend(second).cash).toBe(Math.max(0, before.friends[second].cash - 30));
  const points = ended.scores[first]!.reduce((sum, n) => sum + n, 0);
  expect(ctx.week().moments).toEqual([
    { day: 'sunday', kind: 'golfBest', friends: [first], numbers: { points } },
    { day: 'sunday', kind: 'coffeePaid', friends: [second], numbers: { dh: before.friends[second].cash - ctx.friend(second).cash } },
  ]);
  // The clock runs again.
  const clock = ctx.week().clock;
  ctx.run(60);
  expect(ctx.week().clock).toBeGreaterThan(clock);
  // The game is over: the gate does not start it again.
  ctx.emit(ctx.players[0]!, 'gate-1');
  ctx.run(2);
  expect(ctx.room.debugWorld()!.course.id).toBe('villa');
  ctx.room.dispose();
});

test('S8: a friend who disconnects mid-golf has his remaining balls skipped and keeps his score', async () => {
  const ctx = await toGolf();
  const state = golfOf(ctx);
  const [a, b] = state.order as [CharacterId, CharacterId];
  ctx.room.golfShot(playerOf(ctx, a), { yaw: 0, power: 0, curve: 0 });
  ctx.run(240);
  expect(golfOf(ctx).scores[a]).toHaveLength(1);
  expect(golfOf(ctx).turn).toBe(b);
  // The friend on turn leaves: his balls go, the turn passes.
  ctx.room.hold(playerOf(ctx, b), ctx.time());
  expect(golfOf(ctx).left[b]).toBe(0);
  expect(golfOf(ctx).turn).toBe(a);
  ctx.run(2);
  expect(ctx.room.debugWorld()!.course.id).toBe('primegolf');
  // The one left plays on alone and the game ends after his balls.
  for (let i = 0; i < 6 && ctx.room.debugWorld()!.course.id === 'primegolf'; i += 1) {
    ctx.room.golfShot(playerOf(ctx, a), { yaw: 0, power: 0, curve: 0 });
    ctx.run(240);
  }
  ctx.run(Math.ceil((GOLF_SCOREBOARD_SECONDS + 1) * 60));
  expect(ctx.room.debugWorld()!.course.id).toBe('villa');
  expect(statusOf(ctx, 'primegolf')).toBe('done');
  ctx.room.dispose();
});

test('S8: when everyone leaves mid-golf the game is over, the room waits, and a returning friend finds the group back at the villa', async () => {
  const ctx = await toGolf();
  const [p1, p2] = ctx.players;
  ctx.room.hold(p1!, ctx.time());
  ctx.room.hold(p2!, ctx.time());
  expect(golfOf(ctx).turn).toBeNull();
  ctx.run(120);
  expect(ctx.room.debugWorld()!.course.id).toBe('primegolf');
  expect(ctx.room.phase()).toBe('playing');
  ctx.room.rejoin(p1!, { send: () => {}, close: () => {} }, ctx.time());
  ctx.run(Math.ceil((GOLF_SCOREBOARD_SECONDS + 1) * 60));
  expect(ctx.room.debugWorld()!.course.id).toBe('villa');
  expect(statusOf(ctx, 'primegolf')).toBe('done');
  ctx.room.dispose();
});

// --- S11: Monday (step 41c) ---

async function toRace(characters: CharacterId[] = ['sounile', 'luiz']) {
  const ctx = await setup({ monday: true, characters });
  await ctx.enterStory();
  expect(ctx.room.debugWorld()!.course.id).toBe('villa');
  ctx.at(ctx.players[0]!, 'gate-1');
  ctx.emit(ctx.players[0]!, 'gate-1');
  ctx.run(2);
  return ctx;
}

async function toCamp(characters: CharacterId[] = ['sounile', 'luiz'], elapsed = 100) {
  const ctx = await toRace(characters);
  ctx.winAt(elapsed);
  ctx.run(2);
  expect(ctx.room.debugWorld()!.course.id).toBe('camp');
  return ctx;
}

test('S11: the gate starts the race on Monday with everyone seated in the buggy, driver first in join order', async () => {
  const ctx = await toRace(['sounile', 'luiz', 'huu']);
  const world = ctx.room.debugWorld()!;
  expect(world.course.id).toBe('agafay');
  expect(world.vehicleConfig.id).toBe('buggy');
  expect(ctx.ofType('stage').map((message) => message.courseId)).toEqual(['villa', 'agafay']);
  const seats = world.snapshot().players.map((snap) => [snap.playerId, snap.seat]);
  expect(seats).toEqual([[ctx.players[0]!.playerId, 'driver'], [ctx.players[1]!.playerId, 'seat1'], [ctx.players[2]!.playerId, 'seat2']]);
  expect(statusOf(ctx, 'buggy')).toBe('pending');
  ctx.room.dispose();
});

test('S11: idle time before the buggy first moves is not counted in the race time', async () => {
  const ctx = await toRace();
  ctx.run(300);
  expect(ctx.room.debugWorld()!.status().elapsed).toBe(0);
  ctx.room.dispose();
});

test('S11: the gate does not start the race on another day', async () => {
  const ctx = await setup({ sunday: true });
  await ctx.enterStory();
  ctx.win();
  ctx.run(2);
  ctx.win();
  ctx.run(2);
  ctx.at(ctx.players[0]!, 'gate-1');
  ctx.emit(ctx.players[0]!, 'gate-1');
  ctx.run(2);
  expect(ctx.room.debugWorld()!.course.id).toBe('villa');
  ctx.room.dispose();
});

test('S11: the clock and needs are paused during the race', async () => {
  const ctx = await toRace();
  const clock = ctx.week().clock;
  const food = ctx.friend('sounile').food;
  ctx.run(300);
  expect(ctx.week().clock).toBe(clock);
  expect(ctx.friend('sounile').food).toBe(food);
  ctx.room.dispose();
});

test('S11: the win applies the medal happiness, sends raceResult, marks the buggy done and switches to the camp', async () => {
  const ctx = await toRace();
  const before = ctx.friend('sounile').happiness;
  const luizBefore = ctx.friend('luiz').happiness;
  const huuBefore = ctx.friend('huu').happiness;
  ctx.winAt(120);
  ctx.run(2);
  expect(ctx.lastOf('raceResult')).toEqual({ type: 'raceResult', time: 120, target: 160, medal: 'gold' });
  expect(ctx.week().moments).toContainEqual({ day: 'monday', kind: 'buggyMedal', friends: ['sounile', 'luiz', 'huu'].filter((id) => ctx.week().moments.at(-1)!.friends.includes(id as never)), numbers: { medal: 1, seconds: 120 } });
  expect(statusOf(ctx, 'buggy')).toBe('done');
  expect(ctx.room.debugWorld()!.course.id).toBe('camp');
  expect(ctx.ofType('stage').map((message) => message.courseId)).toEqual(['villa', 'agafay', 'camp']);
  // Medal 10 plus the goal's own happiness; the absent friend is untouched.
  expect(ctx.friend('sounile').happiness).toBeGreaterThan(before + 9);
  expect(ctx.friend('luiz').happiness).toBeGreaterThan(luizBefore + 9);
  expect(ctx.friend('huu').happiness).toBe(huuBefore);
  ctx.room.dispose();
});

test('S11: a slow time costs happiness and bronze is flat', async () => {
  const slow = await toRace(['sounile']);
  const base = slow.friend('sounile').happiness;
  slow.winAt(330);
  slow.run(2);
  expect(slow.lastOf('raceResult').medal).toBe('bronze');
  // The goal's own happiness, minus the slow penalty of 5.
  expect(slow.friend('sounile').happiness).toBe(base + GOAL_DONE_HAPPINESS - 5);
  slow.room.dispose();
  const bronze = await toRace(['sounile']);
  bronze.winAt(250);
  bronze.run(2);
  expect(bronze.lastOf('raceResult')).toEqual({ type: 'raceResult', time: 250, target: 160, medal: 'bronze' });
  bronze.room.dispose();
});

test('S11 (review): a race finished with one friend present seats him as driver and rewards only him', async () => {
  const ctx = await toRace(['luiz']);
  expect(ctx.room.debugWorld()!.snapshot().players.map((snap) => snap.seat)).toEqual(['driver']);
  const sounile = ctx.friend('sounile').happiness;
  ctx.winAt(150);
  ctx.run(2);
  expect(ctx.lastOf('raceResult').medal).toBe('gold');
  expect(ctx.room.debugWorld()!.course.id).toBe('camp');
  expect(ctx.friend('sounile').happiness).toBe(sounile);
  ctx.room.dispose();
});

test('S11: a disconnect mid-race keeps the race going', async () => {
  const ctx = await toRace();
  ctx.run(60);
  ctx.room.hold(ctx.players[1]!, ctx.time());
  ctx.run(120);
  expect(ctx.room.debugWorld()!.course.id).toBe('agafay');
  ctx.winAt(120);
  ctx.run(2);
  expect(ctx.room.debugWorld()!.course.id).toBe('camp');
  expect(ctx.lastOf('raceResult').medal).toBe('gold');
  ctx.room.dispose();
});

test('S11 (review): everyone leaving mid-race and rejoining resumes the race with the timer continuing', async () => {
  const ctx = await toRace();
  const world = ctx.room.debugWorld()!;
  const body = world.debugVehicle().body;
  const at = body.translation();
  body.setTranslation({ x: at.x + 5, y: at.y, z: at.z }, true);
  ctx.run(120);
  const elapsed = world.status().elapsed;
  expect(elapsed).toBeGreaterThan(1);
  for (const player of ctx.players) ctx.room.hold(player, ctx.time());
  ctx.run(300);
  expect(ctx.room.debugWorld()).toBe(world);
  expect(world.status().elapsed).toBe(elapsed);
  ctx.players.forEach((player, i) => ctx.room.rejoin(player, { send: (data) => { if (i === 0) ctx.messages.push(JSON.parse(data) as ServerMessage); }, close: () => {} }, ctx.time()));
  ctx.run(60);
  expect(ctx.room.debugWorld()).toBe(world);
  expect(ctx.room.debugWorld()!.course.id).toBe('agafay');
  expect(world.status().elapsed).toBeGreaterThan(elapsed);
  ctx.winAt(world.status().elapsed);
  ctx.run(2);
  expect(ctx.lastOf('raceResult').time).toBeCloseTo(elapsed + 1, 0);
  expect(ctx.room.debugWorld()!.course.id).toBe('camp');
  ctx.room.dispose();
});

test('S11: lunch together at the camp table is free with 0 cash, and the group goes on to the souk after 5 s', async () => {
  const ctx = await toCamp();
  ctx.week().friends.sounile.cash = 0;
  ctx.week().friends.luiz.cash = 0;
  ctx.week().friends.luiz.food = 10;
  expect(statusOf(ctx, 'lunch')).toBe('pending');
  for (const player of ctx.players) ctx.at(player, 'camp-table');
  ctx.emit(ctx.players[0]!, 'camp-table');
  ctx.run(2);
  expect(statusOf(ctx, 'lunch')).toBe('done');
  expect(ctx.friend('luiz').food).toBeGreaterThan(55);
  expect(ctx.friend('luiz').cash).toBe(0);
  expect(ctx.friend('sounile').cash).toBe(0);
  expect(ctx.room.debugWorld()!.course.id).toBe('camp');
  ctx.run(4 * 60);
  expect(ctx.room.debugWorld()!.course.id).toBe('camp');
  ctx.run(1.2 * 60);
  expect(ctx.room.debugWorld()!.course.id).toBe('souk');
  expect(ctx.ofType('stage').map((message) => message.courseId)).toEqual(['villa', 'agafay', 'camp', 'souk']);
  ctx.room.dispose();
});

test('S11: lunch is not done unless everyone is at the table', async () => {
  const ctx = await toCamp();
  ctx.at(ctx.players[0]!, 'camp-table');
  ctx.emit(ctx.players[0]!, 'camp-table');
  ctx.run(2);
  expect(statusOf(ctx, 'lunch')).toBe('pending');
  ctx.room.dispose();
});

test('S11: a camp spot event never completes a villa goal', async () => {
  const days = { 2: { goals: [...STORY_DAYS[2]!.goals, { id: 'villaGoal', label: 'Villa kitchen', kind: 'spot' as const, spot: 'kitchen' as const }] } };
  const ctx = await setup({ monday: true, characters: ['sounile'], days });
  await ctx.enterStory();
  ctx.at(ctx.players[0]!, 'gate-1');
  ctx.emit(ctx.players[0]!, 'gate-1');
  ctx.run(2);
  ctx.winAt(100);
  ctx.run(2);
  expect(ctx.room.debugWorld()!.course.id).toBe('camp');
  ctx.at(ctx.players[0]!, 'camp-table');
  ctx.emit(ctx.players[0]!, 'camp-table');
  ctx.run(2);
  expect(statusOf(ctx, 'lunch')).toBe('done');
  expect(statusOf(ctx, 'villaGoal')).toBe('pending');
  ctx.room.dispose();
});

test('S11: at the villa a kitchen use does not complete lunch', async () => {
  const ctx = await setup({ monday: true, characters: ['sounile'], week: seeded((w) => { w.day = 2; }) });
  await ctx.enterStory();
  ctx.week().goals.find((goal) => goal.id === 'buggy')!.status = 'done';
  ctx.week().friends.sounile.cash = 50;
  ctx.at(ctx.players[0]!, 'kitchen-1');
  ctx.emit(ctx.players[0]!, 'kitchen-1');
  ctx.run(2);
  expect(statusOf(ctx, 'lunch')).toBe('pending');
  ctx.room.dispose();
});

test('S11 (review): night falling at the camp takes the group to the villa and lunch counts as missed', async () => {
  const ctx = await toCamp();
  ctx.week().clock = STORY_DAY_SECONDS - TICK_DT;
  ctx.run(3);
  expect(ctx.room.debugWorld()!.course.id).toBe('villa');
  expect(statusOf(ctx, 'lunch')).toBe('pending');
  expect(statusOf(ctx, 'buggy')).toBe('done');
  ctx.run(60 * 61);
  expect(ctx.lastOf('daySummary')).toMatchObject({ day: 2, done: ['buggy'], missed: ['lunch', 'souk'] });
  ctx.room.dispose();
});
