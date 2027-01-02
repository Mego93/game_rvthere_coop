import RAPIER from '@dimforge/rapier3d-compat';
import {
  AXIS_Y,
  CHARACTER_IDS,
  NEUTRAL_INPUT,
  SONG_BEAT_SECONDS,
  STORY_DAY_SECONDS,
  TICK_DT,
  VEHICLES,
  defaultAppearance,
  getCourse,
  massageSong,
  newWeek,
  parseWeek,
  quarterHeight,
  quatFromAxisAngle,
  vec3,
  type BuiltCourse,
  type CharacterId,
  type InputFields,
  type Lane,
  type ServerMessage,
  type Week,
  type World,
  type WorldEvent,
} from '@lodgy/shared';
import { beforeAll, describe, expect, test, vi } from 'vitest';
import { createRoom, type RoomPlayer } from './room';
import { createMemoryWeekStore } from './weekStore';

// A whole riad is five minutes of play.
vi.setConfig({ testTimeout: 60_000 });

beforeAll(async () => {
  await RAPIER.init();
});

const still = quatFromAxisAngle(AXIS_Y, 0);
const ground = (x: number, z: number) => vec3(x, quarterHeight(z), z);
const BLOCKAGE_Z = 175;
const MEN = [ground(-15, -29.2), ground(-15, -30.8)] as const;
const STOP = ground(-57.6, -94);
const DOOR = ground(-52.5, -94);

// The quarter without its drive, with the fields of the way to the riad.
const jamCourse = (): BuiltCourse => {
  const { quarter: _drive, ...quarter } = getCourse('quarter');
  return {
    ...quarter,
    id: 'jam',
    jam: {
      door: DOOR,
      stop: { center: STOP, halfExtents: vec3(1.9, 3, 6), rot: still },
      blockages: [
        { kind: 'scooter', pos: ground(40, BLOCKAGE_Z), yaw: 0, props: [] },
        { kind: 'cart', pos: ground(40, 5), yaw: 0, props: [] },
        { kind: 'argument', pos: ground(-15, -30), yaw: Math.PI / 2, props: [], men: [MEN[0], MEN[1]] },
      ],
      queues: [],
      marker: DOOR,
    },
  };
};

const villa = () => getCourse('villa');
const spots = (kind: string) => villa().spots!.filter((spot) => spot.kind === kind);
const flush = async () => {
  for (let i = 0; i < 20; i += 1) await Promise.resolve();
};

interface Options {
  characters?: CharacterId[];
  week?: (week: Week) => void;
  saved?: string;
}

async function wednesday(options: Options = {}) {
  const store = createMemoryWeekStore();
  const week = newWeek();
  week.day = 4;
  options.week?.(week);
  week.morning = JSON.parse(JSON.stringify({ ...week, clock: 0, goals: [], morning: null })) as Week;
  await store.save('riad', options.saved ?? JSON.stringify(week));
  const room = createRoom(RAPIER, { noun: 'riad', weekStore: store, random: () => 0, log: () => {}, courses: { jam: jamCourse() } }, 0);
  let time = 0;
  const messages: ServerMessage[] = [];
  const players: RoomPlayer[] = [];
  // The admin's connection records what it is told.
  const record = { send: (data: string) => { messages.push(JSON.parse(data) as ServerMessage); }, close: () => {} };
  const join = (id: CharacterId) => {
    const listen = players.length === 0;
    const n = players.length + 1;
    const player = room.add(`P${n}`, `token-${n}-abcdefghij`, listen ? record : { send: () => {}, close: () => {} });
    if (room.phase() === 'lobby') room.setAppearance(player, defaultAppearance(id));
    else player.appearance = defaultAppearance(id);
    players.push(player);
    return player;
  };
  for (const id of options.characters ?? ['luiz']) join(id);
  const admin = players[0]!;
  const patched = new WeakSet<World>();
  const pending: WorldEvent[] = [];
  const holding = new Map<string, Partial<InputFields>>();
  const seqs = new Map<string, number>();
  // Stands in for the street's answers, on a course without its blockages.
  const street = { clear: [false, false, false], opened: [] as [number, string][], held: 0 };
  const run = (ticks: number) => {
    for (let i = 0; i < ticks; i++) {
      const world = room.debugWorld();
      if (world && !patched.has(world)) {
        patched.add(world);
        const step = world.step.bind(world);
        world.step = (...args) => [...step(...args), ...pending.splice(0)];
        if (world.course.id === 'jam') Object.assign(world, { jamClear: () => [...street.clear], openBlockage: (index: number, by: string) => street.opened.push([index, by]), holdVehicle: () => (street.held += 1) });
      }
      for (const player of players) {
        const fields = holding.get(player.playerId);
        if (!fields) continue;
        const seq = (seqs.get(player.playerId) ?? 0) + 1;
        seqs.set(player.playerId, seq);
        room.pushInput(player, { ...NEUTRAL_INPUT, ...fields, seq });
      }
      time += TICK_DT;
      room.update(time);
    }
  };
  const seconds = (s: number) => run(Math.round(s / TICK_DT));
  const ofType = <T extends ServerMessage['type']>(type: T) => messages.filter((message): message is Extract<ServerMessage, { type: T }> => message.type === type);
  const lastOf = <T extends ServerMessage['type']>(type: T) => ofType(type)[ofType(type).length - 1]!;
  const world = () => room.debugWorld()!;
  const snapOf = (player: RoomPlayer) => world().snapshot().players.find((entry) => entry.playerId === player.playerId)!;
  const week_ = () => room.debugWeek()!;
  const friend = (id: CharacterId) => week_().friends[id];
  const status = (goalId: string) => week_().goals.find((goal) => goal.id === goalId)!.status;
  const state = () => lastOf('storyState');
  const jam = () => state().jam!;
  const toasts = () => ofType('toast').map((message) => message.text);
  const useSpot = (player: RoomPlayer, spotId: string) => pending.push({ kind: 'spot', tick: 0, playerId: player.playerId, spotId, spotKind: villa().spots!.find((spot) => spot.id === spotId)!.kind });
  const gate = () => useSpot(admin, spots('gate')[0]!.id);
  room.configure(admin, { courseId: 'desert', vehicleId: 'lodgy', timeOfDay: 'night', weather: 'sandstorm', chain: false, mode: 'story' });
  await flush();
  for (const player of players.slice(1)) room.setReady(player, true);
  run(2);
  expect(room.start(admin)).toBeNull();
  run(2);

  const atKitchen = () => {
    const kitchen = spots('kitchen')[0]!;
    for (const player of players) world().teleportPlayer(player.playerId, kitchen.pos);
    run(32);
  };
  const breakfast = () => {
    atKitchen();
    useSpot(players.find((player) => player.appearance.characterId !== 'nandan') ?? admin, spots('kitchen')[0]!.id);
    run(2);
  };
  // Each at a laptop of his own, the use button held.
  const sit = (player: RoomPlayer) => {
    const laptop = spots('laptop')[players.indexOf(player)]!;
    world().teleportPlayer(player.playerId, laptop.pos);
    holding.set(player.playerId, { use: true });
    run(2);
    useSpot(player, laptop.id);
    run(1);
  };
  const stand = (player: RoomPlayer) => {
    holding.set(player.playerId, {});
    run(2);
  };
  const vibe = () => {
    for (const player of players) sit(player);
    seconds(10.2);
    for (const player of players) stand(player);
  };
  // Through the gate after 14:00.
  const leave = () => {
    week_().clock = Math.max(week_().clock, 240);
    gate();
    seconds(5.2);
    expect(world().course.id).toBe('jam');
    run(2);
  };
  const press = (player: RoomPlayer, fields: Partial<InputFields>) => {
    holding.set(player.playerId, fields);
    run(2);
    holding.set(player.playerId, {});
    run(2);
  };
  const getOut = (player: RoomPlayer) => {
    if (snapOf(player).seat !== null) press(player, { interact: true });
    expect(snapOf(player).seat).toBeNull();
  };
  const putCar = (x: number, z: number, yaw = 0) => world().parkVehicle({ pos: ground(x, z), rot: quatFromAxisAngle(AXIS_Y, yaw) });
  const stopThere = () => {
    putCar(STOP.x, STOP.z);
    seconds(3);
  };
  const toDoor = (player: RoomPlayer) => {
    getOut(player);
    world().teleportPlayer(player.playerId, DOOR);
    run(2);
  };
  const arrive = () => {
    stopThere();
    for (const player of players.filter((entry) => entry.connected)) toDoor(player);
    run(2);
  };
  // The massage, with `good` hitting every move as the server tells the song's time.
  const massage = () => state().massage!;
  const song = (from: number, to: number) => massageSong(massage().late).filter((move) => move.beat * SONG_BEAT_SECONDS > from && move.beat * SONG_BEAT_SECONDS <= to);
  let told: { message: unknown; at: number } | null = null;
  let ticked = 0;
  const songNow = () => {
    const message = state();
    if (message.massage?.part !== 'song') return null;
    if (told?.message !== message) told = { message, at: ticked };
    return message.massage.time + (ticked - told.at) * TICK_DT;
  };
  const play = (s: number, good: RoomPlayer[] = players) => {
    for (let i = 0; i < Math.round(s / TICK_DT); i += 1) {
      const before = songNow();
      run(1);
      ticked += 1;
      const now = songNow();
      if (before === null || now === null) continue;
      for (const move of song(before, now)) for (const player of good) if (player.connected) room.massagePress(player, move.lane, move.beat, 0);
    }
  };
  const toRiad = () => {
    leave();
    arrive();
    seconds(6.2);
    expect(world().course.id).toBe('riad');
    run(2);
  };
  const toStorm = () => {
    toRiad();
    play(292);
    expect(world().course.id).toBe('storm-home');
    run(3);
  };
  const driveHome = () => {
    const { finish } = world().course;
    world().parkVehicle({ pos: vec3(finish.center.x, finish.center.y - finish.halfExtents.y, finish.center.z), rot: still });
    run(3);
  };
  return { massage, songNow, play, toRiad, toStorm, driveHome, record, room, store, players, admin, join, run, seconds, ofType, lastOf, world, snapOf, week: week_, friend, status, state, jam, toasts, useSpot, gate, atKitchen, breakfast, sit, stand, vibe, leave, press, getOut, putCar, stopThere, toDoor, arrive, holding, street };
}

type Ctx = Awaited<ReturnType<typeof wednesday>>;

const kits = (ctx: Ctx, player: RoomPlayer) => ctx.snapOf(player).inventory.filter((item) => item === 'healthKit').length;
const two = { characters: ['luiz', 'huu'] as CharacterId[] };
// Neither loses happiness by a trait in a morning this short.
const calmPair: CharacterId[] = ['luiz', 'rafael'];

describe('T1: the day', () => {
  test('opens with its three goals, and a week saved before the day existed opens as a morning', async () => {
    const old = newWeek();
    old.day = 4;
    old.clock = 300;
    old.goals = [{ id: 'vibecode', status: 'done' }, { id: 'eat', status: 'pending' }];
    old.morning = JSON.parse(JSON.stringify({ ...old, clock: 0, goals: [], morning: null })) as Week;
    const ctx = await wednesday({ saved: JSON.stringify(old) });
    expect(ctx.state().goals.map((goal) => [goal.id, goal.status])).toEqual([['breakfast', 'pending'], ['vibeTogether', 'pending'], ['riad', 'pending'], ['massage', 'pending'], ['storm', 'pending']]);
    expect(ctx.state().clock).toBeLessThan(2);
    ctx.room.dispose();
  });

  test('the breakfast is free, and Ishan has his pizza for it', async () => {
    const ctx = await wednesday({ characters: ['luiz', 'nandan'], week: (w) => { w.friends.luiz.food = 10; w.friends.nandan.food = 10; } });
    const cash = ctx.friend('luiz').cash;
    ctx.breakfast();
    expect(ctx.status('breakfast')).toBe('done');
    expect(ctx.friend('luiz').food).toBeCloseTo(35, 0);
    expect(ctx.friend('nandan').food).toBeCloseTo(55, 0);
    expect(ctx.friend('luiz').cash).toBe(cash);
    ctx.room.dispose();
  });
});

describe('T2: vibecoding together', () => {
  test.each([1, 2, 6])('%i friends at their laptops for 10 s', async (count) => {
    const ctx = await wednesday({ characters: CHARACTER_IDS.slice(0, count) });
    for (const player of ctx.players) ctx.sit(player);
    ctx.seconds(9.5);
    expect(ctx.status('vibeTogether')).toBe('pending');
    ctx.seconds(1);
    expect(ctx.status('vibeTogether')).toBe('done');
    ctx.room.dispose();
  });

  test('a break starts the 10 s again, and a friend who joins without a laptop stops them', async () => {
    const ctx = await wednesday(two);
    const [luiz, huu] = ctx.players as [RoomPlayer, RoomPlayer];
    ctx.sit(luiz);
    ctx.sit(huu);
    ctx.seconds(7);
    ctx.stand(huu);
    ctx.sit(huu);
    ctx.seconds(7);
    expect(ctx.status('vibeTogether')).toBe('pending');
    ctx.join('rafael');
    ctx.seconds(10);
    expect(ctx.status('vibeTogether')).toBe('pending');
    ctx.sit(ctx.players[2]!);
    ctx.seconds(10.2);
    expect(ctx.status('vibeTogether')).toBe('done');
    ctx.room.dispose();
  });
});

describe('who is at a laptop', () => {
  test('is told at the villa while the goal is open, each time the list changes', async () => {
    const ctx = await wednesday(two);
    const [luiz, huu] = ctx.players as [RoomPlayer, RoomPlayer];
    expect(ctx.state().vibing).toEqual([]);
    ctx.sit(huu);
    expect(ctx.state().vibing).toEqual(['huu']);
    ctx.sit(luiz);
    expect(ctx.state().vibing).toEqual(['luiz', 'huu']);
    ctx.stand(huu);
    expect(ctx.state().vibing).toEqual(['luiz']);
    ctx.sit(huu);
    ctx.seconds(10.5);
    expect(ctx.status('vibeTogether')).toBe('done');
    expect(ctx.state().vibing).toBeUndefined();
    ctx.room.dispose();
  });

  test('is not told on the way to the riad', async () => {
    const ctx = await wednesday();
    ctx.leave();
    expect(ctx.state().vibing).toBeUndefined();
    ctx.room.dispose();
  });
});

describe('T3: the bonus', () => {
  // Happiness one tick of vibecoding gives Luiz, the goal's own 5 left out.
  const tick = (ctx: Ctx) => {
    const before = ctx.friend('luiz').happiness;
    const done = ctx.status('vibeTogether');
    ctx.seconds(10);
    return ctx.friend('luiz').happiness - before - (ctx.status('vibeTogether') === done ? 0 : 5);
  };

  test('8 for six ticks with everyone at a laptop, then 5', async () => {
    const ctx = await wednesday({ week: (w) => { w.friends.luiz.happiness = 0; } });
    ctx.sit(ctx.admin);
    ctx.seconds(0.5);
    const got = Array.from({ length: 8 }, () => Math.round(tick(ctx)));
    expect(got).toEqual([8, 8, 8, 8, 8, 8, 5, 5]);
    ctx.room.dispose();
  });

  test('5 when one friend is not at a laptop', async () => {
    const ctx = await wednesday(two);
    ctx.sit(ctx.admin);
    ctx.seconds(0.5);
    expect(tick(ctx)).toBeCloseTo(5, 0);
    ctx.room.dispose();
  });
});

describe('T4: 14:00 and the gate', () => {
  test('the clock jumps to 14:00 when both morning goals are done, and never back', async () => {
    const ctx = await wednesday();
    ctx.breakfast();
    expect(ctx.week().clock).toBeLessThan(60);
    ctx.vibe();
    expect(ctx.week().clock).toBeGreaterThanOrEqual(240);
    expect(ctx.week().clock).toBeLessThan(242);
    expect(ctx.state().gateOpen).toBe(true);
    ctx.room.dispose();
    const later = await wednesday({ week: (w) => { w.clock = 300; w.goals = [{ id: 'breakfast', status: 'done' }]; } });
    later.vibe();
    expect(later.week().clock).toBeGreaterThan(300);
    later.room.dispose();
  });

  test('before 14:00 the gate only tells the time; from then it warns for 5 s and a second use cancels', async () => {
    const ctx = await wednesday();
    ctx.gate();
    ctx.seconds(6);
    expect(ctx.toasts()).toContain('The appointment is at 14:00');
    expect(ctx.state().gateOpen).toBeUndefined();
    expect(ctx.world().course.id).toBe('villa');
    ctx.week().clock = 240;
    ctx.gate();
    ctx.seconds(3);
    expect(ctx.state().leavingIn).toBeGreaterThan(0);
    ctx.gate();
    ctx.seconds(5);
    expect(ctx.world().course.id).toBe('villa');
    expect(ctx.state().leavingIn).toBeUndefined();
    ctx.gate();
    ctx.seconds(4.8);
    expect(ctx.world().course.id).toBe('villa');
    ctx.seconds(0.4);
    expect(ctx.world().course.id).toBe('jam');
    // Both morning goals were left undone.
    expect([ctx.status('breakfast'), ctx.status('vibeTogether')]).toEqual(['pending', 'pending']);
    ctx.room.dispose();
  });

  test('at night the gate does nothing', async () => {
    const ctx = await wednesday();
    ctx.week().clock = STORY_DAY_SECONDS - 1;
    ctx.seconds(2);
    expect(ctx.toasts()).toContain('Go to bed');
    ctx.gate();
    ctx.seconds(6);
    expect(ctx.world().course.id).toBe('villa');
    ctx.room.dispose();
  });
});

describe('T5: the look', () => {
  test('rain at the villa by day whatever the lobby says, at night from 23:00, and after the outing', async () => {
    const ctx = await wednesday();
    const look = () => ({ timeOfDay: ctx.lastOf('lobby').timeOfDay, weather: ctx.lastOf('lobby').weather });
    expect(look()).toEqual({ timeOfDay: 'midday', weather: 'rain' });
    expect(ctx.world().snapshot().weather ?? 'rain').toBe('rain');
    ctx.week().clock = STORY_DAY_SECONDS - 1;
    ctx.seconds(2);
    expect(look()).toEqual({ timeOfDay: 'night', weather: 'rain' });
    ctx.room.dispose();
    const out = await wednesday();
    out.leave();
    expect(out.lastOf('stage')).toMatchObject({ courseId: 'jam', timeOfDay: 'midday', weather: 'rain' });
    out.arrive();
    out.seconds(6.2);
    expect(out.lastOf('stage')).toMatchObject({ courseId: 'riad', timeOfDay: 'midday', weather: 'rain' });
    out.play(292);
    expect(out.lastOf('stage')).toMatchObject({ courseId: 'storm-home', timeOfDay: 'night', weather: 'rain' });
    out.run(3);
    out.driveHome();
    expect(out.lastOf('stage')).toMatchObject({ courseId: 'villa', timeOfDay: 'night', weather: 'rain' });
    out.room.dispose();
  });

  test('another day keeps the lobby look', async () => {
    const ctx = await wednesday({ week: (w) => { w.day = 2; } });
    expect(ctx.lastOf('lobby')).toMatchObject({ timeOfDay: 'night', weather: 'sandstorm' });
    ctx.week().clock = STORY_DAY_SECONDS - 1;
    ctx.seconds(2);
    expect(ctx.lastOf('lobby')).toMatchObject({ timeOfDay: 'night', weather: 'sandstorm' });
    ctx.room.dispose();
  });
});

describe('the way to the riad', () => {
  test('is Tuesday drive again: everyone seated with a kit, the clock and needs stopped', async () => {
    const ctx = await wednesday({ characters: ['luiz', 'huu'], week: (w) => { w.friends.huu.health = 40; } });
    ctx.leave();
    const clock = ctx.week().clock;
    const needs = { ...ctx.friend('luiz') };
    ctx.seconds(20);
    expect(ctx.week().clock).toBe(clock);
    expect(ctx.friend('luiz')).toMatchObject({ food: needs.food, tiredness: needs.tiredness });
    expect(ctx.players.map((player) => kits(ctx, player))).toEqual([1, 1]);
    expect(ctx.players.map((player) => ctx.snapOf(player).seat)).toEqual(['driver', 'seat1']);
    expect(ctx.snapOf(ctx.players[1]!).health).toBe(40);
    expect(ctx.world().snapshot().enemies ?? []).toEqual([]);
    expect(ctx.world().snapshot().vehicle.fuel).toBe(1);
    expect(ctx.toasts()).toContain('Sounile is at the WC');
    expect(ctx.jam()).toMatchObject({ late: false, open: [false, false, false], reached: [null, null, null], ending: false });
    ctx.room.dispose();
  });
});

describe('T6: the appointment', () => {
  test.each([[['luiz'], 240], [['luiz', 'huu'], 240], [['luiz', 'huu', 'rafael'], 180]] as const)('%j have %i s, fixed at the start', async (characters, total) => {
    const ctx = await wednesday({ characters: [...characters] });
    ctx.leave();
    ctx.seconds(10);
    expect(ctx.jam().left).toBeGreaterThan(total - 12);
    expect(ctx.jam().left).toBeLessThanOrEqual(total - 10);
    ctx.join('sounile');
    ctx.join('nandan');
    ctx.seconds(1);
    expect(ctx.jam().left).toBeLessThanOrEqual(total - 11);
    expect(ctx.jam().left).toBeGreaterThan(total - 13);
    ctx.room.dispose();
  });

  test('a pause stops it', async () => {
    const ctx = await wednesday();
    ctx.leave();
    const left = ctx.jam().left;
    expect(ctx.room.pause(ctx.admin, true)).toBeNull();
    ctx.seconds(30);
    ctx.room.pause(ctx.admin, false);
    ctx.seconds(5);
    expect(left - ctx.jam().left).toBeLessThanOrEqual(3);
    ctx.room.dispose();
  });

  test.each([[0, 5], [250, 0]])('after %i s more the arrival gives %i happiness above the goal', async (wait, bonus) => {
    const ctx = await wednesday({ characters: calmPair, week: (w) => { w.friends.luiz.happiness = 50; w.friends.rafael.happiness = 50; } });
    ctx.leave();
    ctx.seconds(wait);
    expect(ctx.jam().late).toBe(wait > 0);
    ctx.arrive();
    expect(ctx.status('riad')).toBe('done');
    expect(ctx.friend('luiz').happiness).toBe(55 + bonus);
    expect(ctx.friend('rafael').happiness).toBe(55 + bonus);
    ctx.room.dispose();
  });
});

describe('T7: the blockages', () => {
  test('each is opened by friends once there is room', async () => {
    const ctx = await wednesday();
    ctx.leave();
    ctx.street.clear = [true, false, true];
    ctx.run(2);
    expect(ctx.street.opened).toEqual([[0, 'friends']]);
    ctx.street.clear = [false, true, false];
    ctx.run(2);
    expect(ctx.street.opened).toEqual([[0, 'friends'], [1, 'friends']]);
    expect(ctx.jam().open).toEqual([true, true, false]);
    ctx.room.dispose();
  });

  test('the drivers clear one 45 s after the car reaches it, and it stays open after a restart', async () => {
    const ctx = await wednesday();
    ctx.leave();
    ctx.putCar(40, BLOCKAGE_Z + 14);
    ctx.seconds(2);
    expect(ctx.jam().reached[0]).toBeGreaterThanOrEqual(1);
    ctx.seconds(42);
    expect(ctx.street.opened).toEqual([]);
    ctx.seconds(2);
    expect(ctx.street.opened).toEqual([[0, 'drivers']]);
    ctx.world().restartCheckpoint();
    ctx.seconds(2);
    expect(ctx.jam().open).toEqual([true, false, false]);
    expect(ctx.street.opened).toEqual([[0, 'drivers']]);
    ctx.room.dispose();
  });

  const beside = (ctx: Ctx, player: RoomPlayer, man: 0 | 1) => {
    ctx.getOut(player);
    ctx.world().teleportPlayer(player.playerId, vec3(MEN[man].x, MEN[man].y, MEN[man].z + (man === 0 ? 1.2 : -1.2)));
    ctx.run(2);
  };

  test('one friend calms one man and then the other', async () => {
    const ctx = await wednesday();
    ctx.leave();
    beside(ctx, ctx.admin, 0);
    ctx.holding.set(ctx.admin.playerId, { use: true });
    ctx.seconds(3.3);
    expect(ctx.jam().calm).toEqual([3, 0]);
    expect(ctx.street.opened).toEqual([]);
    beside(ctx, ctx.admin, 1);
    ctx.seconds(3.3);
    expect(ctx.street.opened).toEqual([[2, 'friends']]);
    ctx.room.dispose();
  });

  test('two friends calm both at once', async () => {
    const ctx = await wednesday(two);
    ctx.leave();
    const [luiz, huu] = ctx.players as [RoomPlayer, RoomPlayer];
    beside(ctx, huu, 1);
    beside(ctx, luiz, 0);
    ctx.holding.set(luiz.playerId, { use: true });
    ctx.holding.set(huu.playerId, { use: true });
    ctx.seconds(3.3);
    expect(ctx.street.opened).toEqual([[2, 'friends']]);
    ctx.room.dispose();
  });

  test("Luiz's complaint beside them ends it, again after one far away with the clock stopped", async () => {
    const ctx = await wednesday();
    ctx.leave();
    ctx.room.complain(ctx.admin);
    ctx.run(2);
    expect(ctx.street.opened).toEqual([]);
    beside(ctx, ctx.admin, 0);
    ctx.seconds(21);
    ctx.room.complain(ctx.admin);
    ctx.run(2);
    expect(ctx.street.opened).toEqual([[2, 'friends']]);
    ctx.room.dispose();
  });
});

describe('T8: the end', () => {
  test('nobody is there while one friend is missing, down or seated; then the car is taken and the group goes in', async () => {
    const ctx = await wednesday(two);
    ctx.leave();
    const [luiz, huu] = ctx.players as [RoomPlayer, RoomPlayer];
    ctx.getOut(luiz);
    ctx.getOut(huu);
    ctx.stopThere();
    ctx.toDoor(luiz);
    ctx.seconds(1);
    expect(ctx.jam()).toMatchObject({ atDoor: ['luiz'], stopped: true, ending: false });
    ctx.world().debugHurt(huu.playerId, 100);
    ctx.run(2);
    ctx.world().teleportPlayer(huu.playerId, DOOR);
    ctx.seconds(1);
    expect(ctx.jam().ending).toBe(false);
    expect(ctx.street.held).toBe(0);
    ctx.world().restartCheckpoint();
    ctx.run(5);
    ctx.stopThere();
    ctx.getOut(luiz);
    ctx.getOut(huu);
    ctx.toDoor(luiz);
    ctx.toDoor(huu);
    ctx.run(5);
    expect(ctx.jam().ending).toBe(true);
    expect(ctx.street.held).toBe(1);
    const bank = ctx.friend('luiz').bank;
    ctx.seconds(5.5);
    expect(ctx.world().course.id).toBe('jam');
    ctx.seconds(1);
    expect(ctx.world().course.id).toBe('riad');
    expect(ctx.state().night).toBe(false);
    expect(ctx.state().jam).toBeUndefined();
    // Nothing for the car; 300 dh for the massage.
    expect(ctx.friend('luiz').bank).toBe(bank - 300);
    ctx.room.dispose();
  });
});

describe('T9: a whole day', () => {
  test.each([1, 6])('from the morning to the night with %i', async (count) => {
    const ctx = await wednesday({ characters: CHARACTER_IDS.slice(0, count) });
    ctx.breakfast();
    ctx.vibe();
    ctx.leave();
    ctx.arrive();
    ctx.seconds(6.5);
    expect(ctx.world().course.id).toBe('riad');
    ctx.play(292);
    expect(ctx.world().course.id).toBe('storm-home');
    ctx.run(3);
    ctx.driveHome();
    expect(ctx.world().course.id).toBe('villa');
    for (const player of ctx.players) ctx.useSpot(player, spots('bed')[0]!.id);
    ctx.seconds(1);
    expect(ctx.lastOf('daySummary')).toMatchObject({ day: 4, done: ['breakfast', 'vibeTogether', 'riad', 'massage', 'storm'], missed: [] });
    ctx.room.dispose();
  });
});

describe('T10: coming and going on the way', () => {
  test.each(['in the car', 'on foot'])('a friend who reloads %s is put back, with his kit once', async (where) => {
    const ctx = await wednesday(two);
    ctx.leave();
    const huu = ctx.players[1]!;
    if (where === 'on foot') {
      ctx.getOut(huu);
      ctx.world().teleportPlayer(huu.playerId, ground(44, 200));
      ctx.run(2);
    }
    ctx.room.hold(huu, 100);
    ctx.seconds(1);
    ctx.room.rejoin(huu, { send: () => {}, close: () => {} }, 101);
    ctx.run(5);
    expect(kits(ctx, huu)).toBe(1);
    if (where === 'in the car') expect(ctx.snapOf(huu).seat).toBe('seat1');
    ctx.room.dispose();
  });

  test('the driver leaving, a friend joining and one reloading while calming or down', async () => {
    const ctx = await wednesday(two);
    ctx.leave();
    const [luiz, huu] = ctx.players as [RoomPlayer, RoomPlayer];
    ctx.room.hold(luiz, 100);
    ctx.seconds(1);
    const late = ctx.join('rafael');
    ctx.room.rejoin(luiz, ctx.record, 100.5);
    ctx.run(2);
    ctx.room.hold(luiz, 100.6);
    ctx.run(5);
    // Passenger seats first, the wheel last: the driver's stays for whoever takes it.
    expect(ctx.snapOf(late).seat).toBe('seat2');
    expect(kits(ctx, late)).toBe(1);
    ctx.getOut(huu);
    ctx.world().teleportPlayer(huu.playerId, vec3(MEN[0].x, MEN[0].y, MEN[0].z + 1.2));
    ctx.holding.set(huu.playerId, { use: true });
    ctx.seconds(1.5);
    ctx.holding.delete(huu.playerId);
    ctx.room.hold(huu, 101);
    ctx.seconds(1);
    ctx.room.rejoin(huu, { send: () => {}, close: () => {} }, 102);
    ctx.seconds(3);
    expect(ctx.street.opened).toEqual([]);
    ctx.world().debugHurt(huu.playerId, 100);
    ctx.run(5);
    ctx.room.hold(huu, 103);
    ctx.seconds(40);
    ctx.room.rejoin(huu, { send: () => {}, close: () => {} }, 104);
    ctx.room.rejoin(luiz, ctx.record, 104.5);
    ctx.seconds(30);
    expect(ctx.snapOf(huu).downed).not.toBeNull();
    expect(ctx.world().course.id).toBe('jam');
    ctx.seconds(35);
    expect(ctx.toasts()).toContain('Day lost');
    expect(ctx.world().course.id).toBe('villa');
    expect(ctx.lastOf('lobby')).toMatchObject({ timeOfDay: 'midday', weather: 'rain' });
    ctx.room.dispose();
  });
});

describe('T11: what is saved', () => {
  const saved = async (ctx: Ctx) => {
    await flush();
    return (await ctx.store.load('riad'))!;
  };
  const reopen = async (from: Ctx) => {
    const json = await saved(from);
    from.room.dispose();
    return wednesday({ saved: json });
  };

  test('each goal is saved as it is done, and a reopened evening is a night at home in the rain', async () => {
    const ctx = await wednesday();
    ctx.breakfast();
    expect(parseWeek(await saved(ctx))!.goals.map((goal) => goal.status)).toEqual(['done', 'pending', 'pending', 'pending', 'pending']);
    const morning = await reopen(ctx);
    expect(morning.status('breakfast')).toBe('done');
    morning.vibe();
    expect(parseWeek(await saved(morning))!.clock).toBeGreaterThanOrEqual(240);
    const noon = await reopen(morning);
    expect(noon.world().course.id).toBe('villa');
    expect(noon.state().gateOpen).toBe(true);
    noon.leave();
    noon.arrive();
    const riad = await reopen(noon);
    expect(riad.world().course.id).toBe('villa');
    expect(riad.state().gateOpen).toBe(true);
    riad.gate();
    riad.run(5);
    expect(riad.world().course.id).toBe('riad');
    riad.play(292);
    const storm = await reopen(riad);
    expect(storm.world().course.id).toBe('villa');
    expect(storm.status('massage')).toBe('done');
    storm.gate();
    storm.run(8);
    expect(storm.world().course.id).toBe('storm-home');
    storm.driveHome();
    expect(parseWeek(await saved(storm))!).toMatchObject({ clock: STORY_DAY_SECONDS });
    const night = await reopen(storm);
    night.run(5);
    expect(night.world().course.id).toBe('villa');
    expect(night.state().night).toBe(true);
    expect(night.lastOf('lobby')).toMatchObject({ timeOfDay: 'night', weather: 'rain' });
    night.gate();
    night.seconds(6);
    expect(night.world().course.id).toBe('villa');
    night.room.dispose();
  });
});

const six = { characters: [...CHARACTER_IDS] };

describe('the riad', () => {
  test.each([1, 6])('seats %i at the tea, takes 300 dh each and lays them on the tables for the song', async (count) => {
    const ctx = await wednesday({ characters: CHARACTER_IDS.slice(0, count), week: (w) => { w.friends.sounile.health = 20; } });
    ctx.toRiad();
    const { tables, tea } = ctx.world().course.riad!;
    expect(ctx.massage()).toMatchObject({ part: 'arrival', late: false });
    for (const [i, player] of ctx.players.entries()) expect(ctx.snapOf(player).pos.x).toBeCloseTo(tea[i]!.x, 1);
    expect(ctx.players.map((player) => ctx.friend(player.appearance.characterId).bank)).toEqual(ctx.players.map(() => 1700));
    expect(ctx.friend('sounile').health).toBe(50);
    expect(ctx.snapOf(ctx.players[0]!).health).toBe(50);
    ctx.play(21);
    expect(ctx.massage().part).toBe('song');
    expect(ctx.snapOf(ctx.players[0]!).pos.z).toBeCloseTo(tables[0]!.z, 1);
    ctx.room.dispose();
  });

  test('a press is heard only at the riad, in the song, and not in a pause', async () => {
    const ctx = await wednesday();
    ctx.room.massagePress(ctx.admin, 0, 4, 0);
    ctx.toRiad();
    ctx.play(50);
    const health = ctx.friend('luiz').health;
    ctx.room.pause(ctx.admin, true);
    for (const lane of [0, 1, 2, 3] as Lane[]) ctx.room.massagePress(ctx.admin, lane, Math.floor(ctx.songNow()! / SONG_BEAT_SECONDS), 0);
    ctx.run(2);
    expect(ctx.friend('luiz').health).toBe(health);
    ctx.room.dispose();
  });

  test('a pause in the middle of a move stops the song, which goes on where it stopped', async () => {
    const ctx = await wednesday();
    ctx.toRiad();
    ctx.play(50);
    const at = ctx.songNow()!;
    ctx.room.pause(ctx.admin, true);
    ctx.seconds(30);
    ctx.room.pause(ctx.admin, false);
    ctx.seconds(4);
    expect(ctx.massage().time - at).toBeLessThan(2.5);
    ctx.room.dispose();
  });

  test('misses take health from the week and the world', async () => {
    const ctx = await wednesday({ characters: ['luiz', 'huu'] });
    ctx.toRiad();
    const [luiz, huu] = ctx.players as [RoomPlayer, RoomPlayer];
    ctx.play(60, [luiz]);
    expect(ctx.friend('huu').health).toBeLessThan(90);
    expect(ctx.snapOf(huu).health).toBe(ctx.friend('huu').health);
    expect(ctx.snapOf(huu).downed).toBeNull();
    expect(ctx.massage().friends.huu!.yells).toBeGreaterThan(0);
    ctx.room.dispose();
  });

  test('the end of the song gives the score’s happiness and rest to all, then the board and the road', async () => {
    const ctx = await wednesday({ characters: ['luiz', 'rafael'], week: (w) => { w.friends.luiz.happiness = 50; w.friends.luiz.tiredness = 60; } });
    ctx.toRiad();
    const before = { ...ctx.friend('luiz') };
    ctx.play(261);
    expect(ctx.massage().part).toBe('tea');
    expect(ctx.status('massage')).toBe('done');
    expect(ctx.massage().result!.score).toBeGreaterThan(0.95);
    expect(ctx.week().moments.map((m) => [m.day, m.kind])).toContainEqual(['wednesday', 'longestRun']);
    // 5 for the goal and 10 for the score.
    expect(ctx.friend('luiz').happiness - before.happiness).toBeCloseTo(15, 0);
    expect(ctx.friend('luiz').tiredness - before.tiredness).toBeCloseTo(-30, 0);
    ctx.play(31);
    expect(ctx.world().course.id).toBe('storm-home');
    ctx.room.dispose();
  });

  test('everyone out loses the day', async () => {
    const ctx = await wednesday(six);
    ctx.toRiad();
    ctx.play(230, []);
    expect(ctx.toasts()).toContain('Day lost');
    expect(ctx.world().course.id).toBe('villa');
    expect(ctx.state().massage).toBeUndefined();
    ctx.room.dispose();
  });

  test('a friend who reloads has his table and health, and one who joins gets a free one', async () => {
    const ctx = await wednesday({ characters: ['luiz', 'huu'] });
    ctx.toRiad();
    const [luiz, huu] = ctx.players as [RoomPlayer, RoomPlayer];
    ctx.play(60, [luiz]);
    const health = ctx.friend('huu').health;
    ctx.room.hold(huu, 100);
    ctx.play(10, [luiz]);
    ctx.room.rejoin(huu, { send: () => {}, close: () => {} }, 101);
    ctx.run(2);
    expect(ctx.friend('huu').health).toBe(health);
    ctx.play(1);
    expect(ctx.massage().friends.huu!.table).toBe(1);
    const late = ctx.join('rafael');
    ctx.play(1);
    expect(ctx.massage().friends.rafael!.table).toBe(2);
    expect(ctx.snapOf(late).pos.z).toBeCloseTo(ctx.world().course.riad!.tables[2]!.z, 1);
    expect(ctx.friend('rafael').bank).toBe(1700);
    ctx.room.dispose();
  });
});

describe('the riad: every part', () => {
  test.each([['arrival', 0], ['song', 40], ['tea', 262]] as const)('a friend leaving, coming back and another joining in the %s', async (part, at) => {
    const ctx = await wednesday({ characters: ['luiz', 'huu'] });
    ctx.toRiad();
    const [luiz, huu] = ctx.players as [RoomPlayer, RoomPlayer];
    ctx.play(at);
    expect(ctx.massage().part).toBe(part);
    ctx.room.hold(huu, 100);
    ctx.play(2, [luiz]);
    ctx.room.rejoin(huu, { send: () => {}, close: () => {} }, 101);
    const late = ctx.join('rafael');
    ctx.play(2);
    const places = part === 'song' ? ctx.world().course.riad!.tables : ctx.world().course.riad!.tea;
    expect(ctx.snapOf(huu).pos.x).toBeCloseTo(places[1]!.x, 1);
    expect(ctx.snapOf(late).pos.x).toBeCloseTo(places[2]!.x, 1);
    expect(ctx.friend('huu').bank).toBe(1700);
    expect(ctx.toasts()).not.toContain('Day lost');
    ctx.room.dispose();
  });

  test('Huu’s yell says his phrase', async () => {
    const ctx = await wednesday({ characters: ['luiz', 'huu'] });
    ctx.toRiad();
    ctx.play(40, [ctx.admin]);
    expect(ctx.ofType('chat').map((line) => line.text)).toContain('Le mal est fait');
    ctx.room.dispose();
  });
});

describe('the storm', () => {
  const seats = (ctx: Ctx) => ctx.players.map((player) => ctx.snapOf(player)?.seat);
  const home = () => getCourse('test').checkpoints[0]!.spawn.pos;

  test.each([1, 6])('has %i in the car, in the seats they came in, and nobody gets out', async (count) => {
    const ctx = await wednesday({ characters: CHARACTER_IDS.slice(0, count) });
    ctx.toStorm();
    expect(seats(ctx)).toEqual(['driver', 'seat1', 'seat2', 'seat3', 'seat4', 'seat5'].slice(0, count));
    for (const player of ctx.players) ctx.press(player, { interact: true });
    expect(seats(ctx)[0]).toBe('driver');
    expect(ctx.state().storm).toMatchObject({ wiping: [], tired: [] });
    ctx.room.dispose();
  });

  test('when the driver leaves the car stops and the first passenger takes the wheel', async () => {
    const ctx = await wednesday({ characters: ['luiz', 'huu', 'rafael'] });
    ctx.toStorm();
    const [luiz, huu] = ctx.players as [RoomPlayer, RoomPlayer];
    ctx.holding.set(luiz.playerId, { moveY: 1 });
    ctx.seconds(2);
    ctx.holding.delete(luiz.playerId);
    ctx.room.hold(luiz, 100);
    ctx.run(3);
    expect(ctx.snapOf(huu).seat).toBe('driver');
    const car = ctx.world().snapshot().vehicle.linvel;
    expect(Math.hypot(car.x, car.z)).toBeLessThan(0.5);
    ctx.room.rejoin(luiz, ctx.record, 101);
    ctx.run(5);
    expect(ctx.snapOf(luiz).seat).not.toBeNull();
    expect(ctx.snapOf(huu).seat).toBe('driver');
    ctx.room.dispose();
  });

  const wrecks: [string, (ctx: Ctx) => void][] = [
    ['a checkpoint restart', (ctx) => ctx.world().restartCheckpoint()],
    ['a skip to the next checkpoint', (ctx) => void expect(ctx.world().adminTool('skipCheckpoint')).toBe(true)],
    [
      'a reset by holding',
      (ctx) => {
        ctx.world().debugVehicle().addFuel(-1);
        ctx.holding.set(ctx.players[1]!.playerId, { reset: true });
        ctx.seconds(3);
        ctx.holding.delete(ctx.players[1]!.playerId);
      },
    ],
    ['a destroyed car', (ctx) => void ctx.world().debugVehicle().damage(10, 0)],
  ];

  test.each(wrecks)('after %s everyone is back in the car, in the same seats', async (_, wreck) => {
    const ctx = await wednesday({ characters: ['luiz', 'huu', 'rafael'] });
    ctx.toStorm();
    ctx.world().debugSeat(ctx.players[1]!.playerId, 'seat4');
    ctx.run(2);
    const before = seats(ctx);
    wreck(ctx);
    ctx.seconds(1);
    expect(seats(ctx)).toEqual(before);
    expect(before).toEqual(['driver', 'seat4', 'seat2']);
    ctx.room.dispose();
  });

  test('after a restart a friend whose seat was taken meanwhile gets a free one', async () => {
    const ctx = await wednesday({ characters: ['luiz', 'huu'] });
    ctx.toStorm();
    const [luiz, huu] = ctx.players as [RoomPlayer, RoomPlayer];
    ctx.room.hold(luiz, 100);
    ctx.run(3);
    expect(ctx.snapOf(huu).seat).toBe('driver');
    ctx.room.rejoin(luiz, ctx.record, 101);
    ctx.run(5);
    ctx.world().restartCheckpoint();
    ctx.seconds(1);
    expect(seats(ctx).filter((seat) => seat === 'driver')).toHaveLength(1);
    expect(ctx.snapOf(luiz).seat).not.toBeNull();
    ctx.room.dispose();
  });

  test('the glass steams, a passenger wipes it and a puddle throws water over it', async () => {
    const ctx = await wednesday({ characters: ['luiz', 'huu'] });
    ctx.toStorm();
    const huu = ctx.players[1]!;
    ctx.seconds(10);
    const steam = ctx.state().storm!.steam;
    expect(steam).toBeGreaterThan(22);
    ctx.holding.set(huu.playerId, { use: true });
    ctx.seconds(2);
    expect(ctx.state().storm).toMatchObject({ wiping: ['huu'] });
    expect(ctx.state().storm!.steam).toBeLessThan(steam - 15);
    ctx.holding.set(huu.playerId, {});
    ctx.seconds(1);
    const dry = ctx.state().storm!.steam;
    const puddle = ctx.world().course.puddles![0]!;
    const f = { x: 2 * -(puddle.rot.y * puddle.rot.w), z: -(1 - 2 * puddle.rot.y * puddle.rot.y) };
    ctx.world().parkVehicle({ pos: vec3(puddle.center.x - f.x * 9, puddle.center.y - 1, puddle.center.z - f.z * 9), rot: puddle.rot });
    ctx.run(2);
    ctx.world().debugBody('vehicle')!.setLinvel({ x: f.x * 20, y: 0, z: f.z * 20 }, true);
    ctx.seconds(1);
    expect(ctx.state().storm!.steam).toBeGreaterThan(dry + 45);
    ctx.room.dispose();
  });

  test('lightning is for everyone at once, its thunder after it', async () => {
    const ctx = await wednesday();
    ctx.toStorm();
    ctx.seconds(36);
    const kinds = ctx.ofType('event').map((message) => message.kind).filter((kind) => kind === 'lightning' || kind === 'thunder');
    expect(kinds.slice(0, 2)).toEqual(['lightning', 'thunder']);
    ctx.room.dispose();
  });

  test.each([[false, 10], [true, 5]])('at the gate, after a restart %s, the goal is done for %i happiness and it is 23:00', async (restart, happiness) => {
    const ctx = await wednesday({ week: (w) => { w.friends.luiz.happiness = 20; } });
    ctx.toStorm();
    if (restart) {
      ctx.world().restartCheckpoint();
      ctx.run(3);
    }
    const before = ctx.friend('luiz').happiness;
    ctx.driveHome();
    expect(ctx.status('storm')).toBe('done');
    expect(ctx.friend('luiz').happiness - before).toBe(happiness);
    expect(ctx.state().night).toBe(true);
    expect(ctx.state().storm).toBeUndefined();
    ctx.room.dispose();
  });

  test('a friend who joins or reloads is put in a seat with the week’s health', async () => {
    const ctx = await wednesday({ characters: ['luiz', 'huu'] });
    ctx.toStorm();
    const huu = ctx.players[1]!;
    const health = ctx.snapOf(huu).health;
    ctx.room.hold(huu, 100);
    ctx.seconds(1);
    ctx.room.rejoin(huu, { send: () => {}, close: () => {} }, 101);
    ctx.join('rafael');
    ctx.run(5);
    expect(ctx.snapOf(huu).seat).toBe('seat1');
    expect(ctx.snapOf(huu).health).toBe(health);
    expect(ctx.snapOf(ctx.players[2]!).seat).toBe('seat2');
    ctx.room.dispose();
  });
});
