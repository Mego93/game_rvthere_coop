import RAPIER from '@dimforge/rapier3d-compat';
import {
  CHARACTER_IDS,
  NEUTRAL_INPUT,
  STORY_DAY_SECONDS,
  STORY_DAYS,
  SUNSET_CLOCK,
  TICK_DT,
  VEHICLES,
  defaultAppearance,
  getCourse,
  newWeek,
  parseWeek,
  quarterHeight,
  quatFromAxisAngle,
  vec3,
  AXIS_Y,
  type CharacterId,
  type InputFields,
  type ServerMessage,
  type Week,
  type World,
  type WorldEvent,
} from '@lodgy/shared';
import { beforeAll, describe, expect, test } from 'vitest';
import { createRoom, type RoomPlayer } from './room';
import { createMemoryWeekStore } from './weekStore';

beforeAll(async () => {
  await RAPIER.init();
});

const villa = () => getCourse('villa');
const spotOf = (id: string) => villa().spots!.find((spot) => spot.id === id)!;
const quarter = () => getCourse('quarter').quarter!;
const kerbYaw = () => quarter().bayYaw;
const flush = async () => {
  for (let i = 0; i < 20; i += 1) await Promise.resolve();
};

interface Options {
  characters?: CharacterId[];
  week?: (week: Week) => void;
}

async function tuesday(options: Options = {}) {
  const store = createMemoryWeekStore();
  const week = newWeek();
  week.day = 3;
  options.week?.(week);
  week.morning = JSON.parse(JSON.stringify({ ...week, morning: null })) as Week;
  await store.save('quarter', JSON.stringify(week));
  // The day and the drive on their own, as before the birthday night was added: the evening ends at the villa.
  const days = { 3: { goals: STORY_DAYS[3]!.goals.slice(0, 3) } };
  const room = createRoom(RAPIER, { noun: 'quarter', weekStore: store, random: () => 0, log: () => {}, days }, 0);
  let time = 0;
  const messages: ServerMessage[] = [];
  const players: RoomPlayer[] = [];
  const join = (id: CharacterId) => {
    const listen = players.length === 0;
    const n = players.length + 1;
    const player = room.add(`P${n}`, `token-${n}-abcdefghij`, { send: (data) => { if (listen) messages.push(JSON.parse(data) as ServerMessage); }, close: () => {} });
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
  const run = (ticks: number) => {
    for (let i = 0; i < ticks; i++) {
      const world = room.debugWorld();
      if (world && !patched.has(world)) {
        patched.add(world);
        const step = world.step.bind(world);
        world.step = (...args) => [...step(...args), ...pending.splice(0)];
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
  const toasts = () => ofType('toast').map((message) => message.text);
  const useSpot = (player: RoomPlayer, spotId: string) => pending.push({ kind: 'spot', tick: 0, playerId: player.playerId, spotId, spotKind: spotOf(spotId).kind });
  const at = (player: RoomPlayer, spotId: string) => world().teleportPlayer(player.playerId, spotOf(spotId).pos);
  room.configure(admin, { courseId: 'desert', vehicleId: 'lodgy', timeOfDay: 'midday', weather: 'sandstorm', chain: false, mode: 'story' });
  await flush();
  for (const player of players.slice(1)) room.setReady(player, true);
  run(2);
  expect(room.start(admin)).toBeNull();
  run(2);
  // Through the gate after sunset.
  const leave = () => {
    week_().clock = Math.max(week_().clock, SUNSET_CLOCK);
    useSpot(admin, 'gate');
    seconds(5.2);
    expect(world().course.id).toBe('quarter');
  };
  // The car set down somewhere and left to settle.
  const putCar = (x: number, z: number, yaw = kerbYaw()) => world().parkVehicle({ pos: vec3(x, quarterHeight(z), z), rot: quatFromAxisAngle(AXIS_Y, yaw) });
  const park = () => {
    putCar(quarter().bay.center.x, quarter().bay.center.z);
    seconds(3);
  };
  const press = (player: RoomPlayer, fields: Partial<InputFields>) => {
    holding.set(player.playerId, fields);
    run(2);
    holding.set(player.playerId, {});
    run(2);
  };
  // Out of the car and to the restaurant's door.
  const toDoor = (player: RoomPlayer) => {
    if (snapOf(player).seat !== null) press(player, { interact: true });
    expect(snapOf(player).seat).toBeNull();
    world().teleportPlayer(player.playerId, quarter().door);
    run(2);
  };
  return { room, store, players, admin, join, run, seconds, ofType, lastOf, world, snapOf, week: week_, week_, friend, status, state, toasts, useSpot, at, leave, putCar, park, press, toDoor, holding, pending };
}

type Ctx = Awaited<ReturnType<typeof tuesday>>;

// Reps at a place, one a beat.
const train = (ctx: Ctx, player: RoomPlayer, place: string, reps: number) => {
  ctx.at(player, place);
  for (let i = 0; i < reps; i++) {
    ctx.seconds(1.3);
    ctx.room.beat(player, place);
  }
};

describe('the gym', () => {
  test('counts a beat only from a friend standing at the place, not down, on the beat, one friend to a place', async () => {
    const ctx = await tuesday({ characters: ['luiz', 'huu'] });
    const [luiz, huu] = ctx.players as [RoomPlayer, RoomPlayer];
    ctx.room.beat(luiz, 'gym-0');
    ctx.run(2);
    expect(ctx.state().gym).toEqual({ done: 0, goal: 40, mine: { luiz: 0, huu: 0 } });
    ctx.at(luiz, 'gym-0');
    ctx.run(2);
    ctx.room.beat(luiz, 'gym-0');
    ctx.room.beat(luiz, 'gym-0');
    ctx.at(huu, 'gym-0');
    ctx.run(2);
    ctx.room.beat(huu, 'gym-0');
    ctx.run(2);
    expect(ctx.state().gym!.mine).toEqual({ luiz: 1, huu: 0 });
    ctx.at(huu, 'gym-1');
    ctx.run(2);
    ctx.world().debugHurt(huu.playerId, 100);
    ctx.run(2);
    ctx.room.beat(huu, 'gym-1');
    ctx.run(2);
    expect(ctx.state().gym!.mine).toEqual({ luiz: 1, huu: 0 });
    ctx.room.dispose();
  });

  test('is done with the total and 5 from each, and rewards health and tiredness once', async () => {
    const ctx = await tuesday({ characters: ['luiz', 'huu'], week: (w) => { w.friends.luiz.health = 50; w.friends.huu.health = 95; } });
    const [luiz, huu] = ctx.players as [RoomPlayer, RoomPlayer];
    train(ctx, luiz, 'gym-0', 40);
    ctx.run(2);
    expect(ctx.status('workout')).toBe('pending');
    train(ctx, huu, 'gym-1', 4);
    expect(ctx.status('workout')).toBe('pending');
    const tired = ctx.friend('luiz').tiredness;
    train(ctx, huu, 'gym-1', 1);
    ctx.seconds(1);
    expect(ctx.status('workout')).toBe('done');
    expect(ctx.friend('luiz').health).toBeCloseTo(60, 0);
    expect(ctx.friend('huu').health).toBe(100);
    expect(ctx.snapOf(luiz).health).toBe(60);
    expect(ctx.friend('luiz').tiredness - tired).toBeGreaterThan(9.9);
    expect(ctx.friend('luiz').tiredness - tired).toBeLessThan(10.6);
    train(ctx, huu, 'gym-1', 5);
    ctx.seconds(1);
    expect(ctx.snapOf(luiz).health).toBe(60);
    ctx.room.dispose();
  });

  test('keeps the reps of a friend who leaves and lowers the target', async () => {
    const ctx = await tuesday({ characters: ['luiz', 'huu'] });
    const [luiz, huu] = ctx.players as [RoomPlayer, RoomPlayer];
    train(ctx, luiz, 'gym-0', 15);
    train(ctx, huu, 'gym-1', 6);
    ctx.room.hold(huu, 100);
    ctx.seconds(1);
    expect(ctx.state().gym).toEqual({ done: 21, goal: 20, mine: { luiz: 15 } });
    expect(ctx.status('workout')).toBe('done');
    ctx.room.dispose();
  });
});

const pool = () => spotOf('pool').pos;

describe('the pool', () => {
  test('floats a still friend in the water and only there', async () => {
    const ctx = await tuesday({ week: (w) => { w.friends.luiz.tiredness = 60; } });
    ctx.room.float(ctx.admin, true);
    ctx.seconds(5);
    expect(ctx.friend('luiz').tiredness).toBeGreaterThan(60);
    ctx.world().teleportPlayer(ctx.admin.playerId, pool());
    ctx.seconds(1);
    const before = { ...ctx.friend('luiz') };
    ctx.seconds(10);
    expect(ctx.friend('luiz').tiredness - before.tiredness).toBeCloseTo(-10 + 0.6, 0);
    // 5 from floating and 5 for the pool goal, done on the way.
    expect(ctx.friend('luiz').happiness - before.happiness).toBeCloseTo(10, 0);
    expect(ctx.state().pool!.floating).toEqual(['luiz']);
    ctx.seconds(60);
    expect(before.tiredness - ctx.friend('luiz').tiredness).toBeLessThan(30);
    expect(ctx.toasts().filter((text) => text.includes('floating'))).toHaveLength(1);
    ctx.room.float(ctx.admin, false);
    ctx.seconds(1);
    expect(ctx.state().pool!.floating).toEqual([]);
    ctx.room.dispose();
  });

  test('tells everyone of a cannonball and gives the jumper happiness', async () => {
    const ctx = await tuesday();
    ctx.world().teleportPlayer(ctx.admin.playerId, vec3(pool().x, 1.2, pool().z));
    const before = ctx.friend('luiz').happiness;
    ctx.seconds(1);
    expect(ctx.ofType('splash')).toEqual([{ type: 'splash', playerId: ctx.admin.playerId, pos: expect.objectContaining({ x: expect.any(Number) }) }]);
    expect(ctx.friend('luiz').happiness - before).toBeCloseTo(2, 5);
    ctx.room.dispose();
  });

  test('is done when every present friend has been in for 5 s, and then it is sunset', async () => {
    const ctx = await tuesday({ characters: ['luiz', 'huu'] });
    const [luiz, huu] = ctx.players as [RoomPlayer, RoomPlayer];
    ctx.world().teleportPlayer(luiz.playerId, pool());
    ctx.seconds(6);
    expect(ctx.status('pool')).toBe('pending');
    expect(ctx.state().pool!.stayed).toEqual(['luiz']);
    expect(ctx.state().sunset).toBeUndefined();
    ctx.world().teleportPlayer(huu.playerId, vec3(pool().x + 1, pool().y, pool().z));
    ctx.seconds(6);
    expect(ctx.status('pool')).toBe('done');
    expect(ctx.week().clock).toBeGreaterThanOrEqual(SUNSET_CLOCK);
    expect(ctx.week().clock).toBeLessThan(SUNSET_CLOCK + 2);
    expect(ctx.state().sunset).toBe(true);
    expect(ctx.state().gateOpen).toBe(true);
    ctx.room.dispose();
  });
});

describe('the gate', () => {
  test('answers before sunset, which the clock brings on its own', async () => {
    const ctx = await tuesday();
    ctx.useSpot(ctx.admin, 'gate');
    ctx.seconds(6);
    expect(ctx.toasts()).toContain('The evening starts at sunset');
    expect(ctx.world().course.id).toBe('villa');
    ctx.week().clock = SUNSET_CLOCK;
    ctx.seconds(1.1);
    expect(ctx.state()).toMatchObject({ sunset: true, gateOpen: true });
    ctx.room.dispose();
  });

  test('takes a use button held across a hole in the inputs as one press', async () => {
    const ctx = await tuesday();
    ctx.week_().clock = SUNSET_CLOCK;
    ctx.at(ctx.admin, 'gate');
    ctx.holding.set(ctx.admin.playerId, {});
    ctx.run(30);
    ctx.holding.set(ctx.admin.playerId, { use: true });
    ctx.run(10);
    // A slow page: nothing arrives for half a second, then the same held button.
    ctx.holding.delete(ctx.admin.playerId);
    ctx.run(30);
    ctx.holding.set(ctx.admin.playerId, { use: true });
    ctx.run(10);
    expect(ctx.toasts().filter((text) => text.startsWith('Leaving for dinner'))).toHaveLength(1);
    expect(ctx.toasts()).not.toContain('Staying at the villa for now');
    // Let go and pressed again, it is a second press.
    ctx.holding.set(ctx.admin.playerId, {});
    ctx.run(5);
    ctx.holding.set(ctx.admin.playerId, { use: true });
    ctx.run(5);
    expect(ctx.toasts()).toContain('Staying at the villa for now');
  });

  test('warns for 5 s, is cancelled by a second use, and leaving marks nothing', async () => {
    const ctx = await tuesday({ week: (w) => { w.clock = SUNSET_CLOCK; } });
    ctx.week().clock = SUNSET_CLOCK;
    ctx.useSpot(ctx.admin, 'gate');
    ctx.seconds(3);
    expect(ctx.state().leavingIn).toBeGreaterThan(0);
    ctx.useSpot(ctx.admin, 'gate');
    ctx.seconds(5);
    expect(ctx.world().course.id).toBe('villa');
    expect(ctx.state().leavingIn).toBeUndefined();
    ctx.useSpot(ctx.admin, 'gate');
    ctx.seconds(4.8);
    expect(ctx.world().course.id).toBe('villa');
    ctx.seconds(0.4);
    expect(ctx.world().course.id).toBe('quarter');
    expect([ctx.status('workout'), ctx.status('pool')]).toEqual(['pending', 'pending']);
    ctx.room.dispose();
  });

  test('is night at 23:00 without having left, and the gate does nothing', async () => {
    const ctx = await tuesday();
    ctx.week().clock = STORY_DAY_SECONDS - 2;
    ctx.useSpot(ctx.admin, 'gate');
    ctx.seconds(8);
    expect(ctx.world().course.id).toBe('villa');
    expect(ctx.toasts()).toContain('Go to bed');
    ctx.useSpot(ctx.admin, 'gate');
    ctx.seconds(6);
    expect(ctx.world().course.id).toBe('villa');
    ctx.useSpot(ctx.admin, 'bed-0');
    ctx.run(3);
    expect(ctx.room.phase()).toBe('lobby');
    expect(ctx.lastOf('daySummary').missed).toEqual(['workout', 'pool', 'restaurant']);
    ctx.room.dispose();
  });
});

const kits = (ctx: Ctx, player: RoomPlayer) => ctx.snapOf(player).inventory.filter((item) => item === 'healthKit').length;

describe('the drive', () => {
  test('is at night in clear weather with the clock and needs paused, everyone seated with one kit', async () => {
    const ctx = await tuesday({ characters: ['luiz', 'huu'], week: (w) => { w.friends.huu.health = 40; } });
    ctx.leave();
    const clock = ctx.week().clock;
    const needs = { ...ctx.friend('luiz') };
    ctx.seconds(20);
    expect(ctx.week().clock).toBe(clock);
    expect(ctx.friend('luiz')).toMatchObject({ food: needs.food, tiredness: needs.tiredness });
    expect(ctx.players.map((player) => kits(ctx, player))).toEqual([1, 1]);
    expect(ctx.players.map((player) => ctx.snapOf(player).seat)).toEqual(['driver', 'seat1']);
    expect(ctx.snapOf(ctx.players[1]!).health).toBe(40);
    expect(ctx.lastOf('stage')).toMatchObject({ courseId: 'quarter', timeOfDay: 'night', weather: 'clear' });
    expect(ctx.lastOf('lobby')).toMatchObject({ timeOfDay: 'night', weather: 'clear' });
    expect(ctx.lastOf('snapshot').weather ?? 'clear').toBe('clear');
    expect(ctx.world().snapshot().enemies ?? []).toEqual([]);
    expect(ctx.world().snapshot().vehicle.fuel).toBe(1);
    expect(ctx.state().drive).toMatchObject({ help: false, parked: false, clock: null, knocks: 0, offer: false, signal: null, ending: false });
    ctx.room.dispose();
  });

  test('seats a friend who joins and gives him one kit, once', async () => {
    const ctx = await tuesday({ week: (w) => { w.friends.huu.health = 70; } });
    ctx.leave();
    const huu = ctx.join('huu');
    ctx.seconds(1);
    expect(ctx.snapOf(huu).seat).toBe('seat1');
    expect(ctx.snapOf(huu).health).toBe(70);
    expect(kits(ctx, huu)).toBe(1);
    ctx.room.hold(huu, 100);
    ctx.seconds(1);
    ctx.room.rejoin(huu, { send: () => {}, close: () => {} }, 101);
    ctx.seconds(1);
    expect(kits(ctx, huu)).toBe(1);
    ctx.room.dispose();
  });

  test('gives a friend whose connection drops his own seat back', async () => {
    const ctx = await tuesday({ characters: ['luiz', 'huu'] });
    ctx.leave();
    ctx.seconds(1);
    const friend = ctx.players[1]!;
    ctx.press(ctx.admin, { interact: true });
    const seat = ctx.snapOf(friend).seat;
    expect(seat).not.toBeNull();
    ctx.room.hold(friend, 0);
    ctx.seconds(1);
    ctx.room.rejoin(friend, { send: () => {}, close: () => {} }, 0);
    ctx.seconds(1);
    expect(ctx.snapOf(friend).seat).toBe(seat);
  });

  test('loses the day after a downed friend waits 60 real seconds, the day clock paused', async () => {
    const ctx = await tuesday({ characters: ['luiz', 'huu'] });
    const huu = ctx.players[1]!;
    ctx.leave();
    ctx.press(huu, { interact: true });
    ctx.world().debugHurt(huu.playerId, 100);
    ctx.seconds(59);
    expect(ctx.world().course.id).toBe('quarter');
    ctx.seconds(2);
    expect(ctx.toasts()).toContain('Day lost');
    expect(ctx.world().course.id).toBe('villa');
    expect(ctx.state().gym!.done).toBe(0);
    expect(ctx.lastOf('lobby')).toMatchObject({ timeOfDay: 'midday', weather: 'sandstorm' });
    ctx.room.dispose();
  });

  test('puts a group with nobody standing back on its feet after 5 s without losing the day', async () => {
    const ctx = await tuesday();
    ctx.leave();
    ctx.press(ctx.admin, { interact: true });
    ctx.world().debugHurt(ctx.admin.playerId, 100);
    ctx.seconds(4.5);
    expect(ctx.snapOf(ctx.admin).downed).not.toBeNull();
    ctx.seconds(1);
    expect(ctx.snapOf(ctx.admin).downed).toBeNull();
    // The restart goes back to a record that holds his kit.
    expect(kits(ctx, ctx.admin)).toBe(1);
    ctx.seconds(70);
    expect(ctx.world().course.id).toBe('quarter');
    expect(ctx.toasts()).not.toContain('Day lost');
    ctx.room.dispose();
  });

  test('does not lose the day when the second friend falls just before the first one has waited 60 s', async () => {
    const ctx = await tuesday({ characters: ['luiz', 'huu'] });
    ctx.leave();
    for (const player of ctx.players) ctx.press(player, { interact: true });
    ctx.world().debugHurt(ctx.players[1]!.playerId, 100);
    ctx.seconds(57);
    ctx.world().debugHurt(ctx.admin.playerId, 100);
    ctx.seconds(6);
    expect(ctx.world().course.id).toBe('quarter');
    expect(ctx.players.map((player) => ctx.snapOf(player).downed)).toEqual([null, null]);
    ctx.seconds(65);
    expect(ctx.toasts()).not.toContain('Day lost');
    ctx.room.dispose();
  });

  test('a friend who joined keeps his kit when the car goes back to the checkpoint', async () => {
    const ctx = await tuesday();
    ctx.leave();
    const huu = ctx.join('huu');
    ctx.seconds(1);
    expect(kits(ctx, huu)).toBe(1);
    ctx.world().restartCheckpoint();
    ctx.seconds(1);
    expect(kits(ctx, huu)).toBe(1);
    expect(kits(ctx, ctx.admin)).toBe(1);
    ctx.room.dispose();
  });

  for (const used of [false, true]) {
    test(`after everyone was down, a friend who joined ${used ? 'and used his kit gets no other' : 'keeps his kit'}`, async () => {
      const ctx = await tuesday();
      ctx.leave();
      const huu = ctx.join('huu');
      ctx.seconds(1);
      for (const player of [ctx.admin, huu]) ctx.press(player, { interact: true });
      if (used) ctx.world().debugSetInventory(huu.playerId, [null, null, null]);
      for (const player of [ctx.admin, huu]) ctx.world().debugHurt(player.playerId, 100);
      ctx.seconds(6);
      expect(ctx.snapOf(huu).downed).toBeNull();
      expect(kits(ctx, huu)).toBe(used ? 0 : 1);
      expect(kits(ctx, ctx.admin)).toBe(1);
      ctx.room.dispose();
    });
  }

  test('helps a lone friend at once, and a group after 120 s without progress', async () => {
    const alone = await tuesday();
    alone.leave();
    alone.seconds(1.1);
    expect(alone.state().drive!.help).toBe(true);
    alone.room.dispose();
    const two = await tuesday({ characters: ['luiz', 'huu'] });
    two.leave();
    two.seconds(118);
    expect(two.state().drive!.help).toBe(false);
    two.seconds(4);
    expect(two.state().drive!.help).toBe(true);
    two.room.dispose();
  });
});

const rich = (w: Week) => {
  for (const id of CHARACTER_IDS) Object.assign(w.friends[id], { cash: 100, bank: 1000, happiness: 50 });
};

describe('parking', () => {
  test('charges the driver the attendant, and everyone is happier for a clean park', async () => {
    const ctx = await tuesday({ characters: ['luiz', 'huu'], week: rich });
    ctx.leave();
    ctx.park();
    ctx.seconds(1);
    expect(ctx.state().drive).toMatchObject({ parked: true, knocks: 0, signal: null });
    expect(ctx.friend('luiz').cash).toBe(80);
    expect(ctx.friend('huu').cash).toBe(100);
    // 5 for the clean park; Huu loses a little for want of his phrase at the villa.
    expect(ctx.friend('luiz').happiness).toBeCloseTo(55, 0);
    expect(ctx.friend('huu').happiness).toBeCloseTo(55, 0);
    ctx.seconds(3);
    expect(ctx.friend('luiz').cash).toBe(80);
    ctx.room.dispose();
  });

  test('charges the last driver 50 a knock up to 200, and it is then not clean', async () => {
    const ctx = await tuesday({ characters: ['luiz', 'huu'], week: rich });
    ctx.leave();
    ctx.press(ctx.admin, { interact: true });
    for (let i = 0; i < 5; i++) {
      ctx.pending.push({ kind: 'knock', tick: 0 });
      ctx.run(3);
    }
    expect(ctx.friend('luiz')).toMatchObject({ cash: 0, bank: 900 });
    expect(ctx.friend('huu').cash).toBe(100);
    expect(ctx.ofType('event').filter((event) => event.kind === 'knock')).toHaveLength(5);
    ctx.park();
    ctx.seconds(1);
    expect(ctx.state().drive!.knocks).toBe(5);
    expect(ctx.friend('luiz').bank).toBe(880);
    expect(ctx.friend('luiz').happiness).toBe(50);
    ctx.room.dispose();
  });

  test('waves the car near the space, offers after 90 s, and parks it for 50', async () => {
    const ctx = await tuesday({ characters: ['luiz', 'huu'], week: rich });
    const huu = ctx.players[1]!;
    ctx.leave();
    ctx.room.attendantParks(ctx.admin);
    ctx.run(2);
    expect(ctx.state().drive!.parked).toBe(false);
    ctx.putCar(quarter().bay.center.x + 9, quarter().bay.center.z + 3);
    ctx.seconds(3);
    expect(ctx.state().drive!.signal).not.toBeNull();
    expect(ctx.state().drive!.clock).toBeLessThan(90);
    ctx.room.attendantParks(ctx.admin);
    ctx.run(2);
    expect(ctx.state().drive!.parked).toBe(false);
    ctx.seconds(90);
    expect(ctx.state().drive!.offer).toBe(true);
    ctx.room.attendantParks(huu);
    ctx.seconds(1);
    expect(ctx.state().drive!.parked).toBe(false);
    ctx.room.attendantParks(ctx.admin);
    ctx.seconds(4);
    expect(ctx.state().drive).toMatchObject({ parked: true, offer: false });
    expect(ctx.friend('luiz').cash).toBe(50);
    expect(ctx.friend('luiz').happiness).toBe(50);
    ctx.room.dispose();
  });

  test('ends with everyone on foot at the door, and brings the group home at 23:00, at night', async () => {
    const ctx = await tuesday({ characters: ['luiz', 'huu'] });
    const [luiz, huu] = ctx.players as [RoomPlayer, RoomPlayer];
    ctx.leave();
    ctx.park();
    ctx.toDoor(luiz);
    ctx.seconds(1);
    expect(ctx.state().drive).toMatchObject({ atDoor: ['luiz'], ending: false });
    ctx.toDoor(huu);
    ctx.seconds(1.1);
    expect(ctx.state().drive!.ending).toBe(true);
    expect(ctx.status('restaurant')).toBe('done');
    expect(ctx.world().course.id).toBe('quarter');
    ctx.seconds(8);
    expect(ctx.world().course.id).toBe('villa');
    expect(ctx.week().clock).toBeGreaterThanOrEqual(STORY_DAY_SECONDS);
    expect(ctx.state()).toMatchObject({ night: true });
    expect(ctx.state().drive).toBeUndefined();
    expect(ctx.state().sunset).toBeUndefined();
    expect(ctx.lastOf('stage')).toMatchObject({ courseId: 'villa', timeOfDay: 'night', weather: 'clear' });
    expect(ctx.toasts()).toContain('Go to bed');
    ctx.room.dispose();
  });
});

describe('a whole Tuesday', () => {
  for (const characters of [['rafael'], [...CHARACTER_IDS]] as CharacterId[][]) {
    test(`plays from the morning to bed with ${characters.length}`, async () => {
      const ctx = await tuesday({ characters });
      expect(ctx.state().day).toBe(3);
      ctx.players.forEach((player, i) => train(ctx, player, `gym-${i}`, 20));
      ctx.seconds(1);
      expect(ctx.status('workout')).toBe('done');
      ctx.players.forEach((player, i) => ctx.world().teleportPlayer(player.playerId, vec3(pool().x - 3 + i, pool().y, pool().z)));
      ctx.seconds(6);
      expect(ctx.status('pool')).toBe('done');
      ctx.leave();
      expect(VEHICLES.lodgy.seats).toHaveLength(6);
      ctx.park();
      for (const player of ctx.players) ctx.toDoor(player);
      ctx.seconds(9);
      expect(ctx.world().course.id).toBe('villa');
      ctx.players.forEach((player, i) => ctx.useSpot(player, `bed-${i}`));
      ctx.run(4);
      expect(ctx.room.phase()).toBe('lobby');
      expect(ctx.lastOf('daySummary')).toMatchObject({ day: 3, done: ['workout', 'pool', 'restaurant'], missed: [] });
      const saved = parseWeek((await ctx.store.load('quarter'))!)!;
      expect(saved.day).toBe(4);
      expect(Object.keys(saved).sort()).toEqual(Object.keys(newWeek()).sort());
      expect(Object.keys(saved.friends.luiz).sort()).toEqual(Object.keys(newWeek().friends.luiz).sort());
      ctx.room.dispose();
    });
  }
});

describe('joining and leaving', () => {
  test('raises the gym target when a friend joins, and asks his reps of him', async () => {
    const ctx = await tuesday();
    train(ctx, ctx.admin, 'gym-0', 19);
    const huu = ctx.join('huu');
    ctx.run(2);
    train(ctx, ctx.admin, 'gym-0', 1);
    ctx.seconds(1);
    expect(ctx.state().gym).toMatchObject({ done: 20, goal: 40 });
    expect(ctx.status('workout')).toBe('pending');
    train(ctx, huu, 'gym-1', 20);
    ctx.seconds(1);
    expect(ctx.status('workout')).toBe('done');
    ctx.room.dispose();
  });

  test('goes on when the driver leaves on the drive or while parked', async () => {
    const ctx = await tuesday({ characters: ['luiz', 'huu', 'nandan'], week: rich });
    const [luiz, huu, nandan] = ctx.players as [RoomPlayer, RoomPlayer, RoomPlayer];
    ctx.leave();
    ctx.room.hold(luiz, 100);
    ctx.run(2);
    ctx.park();
    // Nobody has sat at the wheel since he left, so he is still the last who did.
    expect(ctx.snapOf(huu).seat).toBe('seat1');
    ctx.room.hold(nandan, 100);
    ctx.run(2);
    const late = ctx.join('rafael');
    ctx.seconds(1);
    ctx.toDoor(huu);
    ctx.toDoor(late);
    ctx.seconds(1);
    expect(ctx.status('restaurant')).toBe('done');
    ctx.room.dispose();
  });

  test('gives a friend who joins during the courtyard view his health and no more', async () => {
    const ctx = await tuesday({ week: (w) => { w.friends.huu.health = 30; } });
    ctx.leave();
    ctx.park();
    ctx.toDoor(ctx.admin);
    ctx.seconds(1);
    ctx.join('huu');
    ctx.seconds(9);
    expect(ctx.world().course.id).toBe('villa');
    expect(ctx.friend('huu').health).toBeLessThan(31);
    ctx.room.dispose();
  });

  test('leaves the gym and the pool undone once the group has gone', async () => {
    const ctx = await tuesday();
    train(ctx, ctx.admin, 'gym-0', 19);
    ctx.leave();
    ctx.park();
    ctx.toDoor(ctx.admin);
    ctx.seconds(9);
    train(ctx, ctx.admin, 'gym-0', 2);
    ctx.world().teleportPlayer(ctx.admin.playerId, pool());
    ctx.seconds(6);
    expect([ctx.status('workout'), ctx.status('pool')]).toEqual(['pending', 'pending']);
    expect(ctx.state().gym).toBeUndefined();
    expect(ctx.state().pool).toBeUndefined();
    ctx.room.dispose();
  });

  test("the traffic's part of a snapshot holds only who has news, and a friend who joins is told every vehicle", async () => {
    const ctx = await tuesday();
    ctx.leave();
    const all = ctx.world().snapshot().traffic!.length;
    ctx.seconds(1);
    const before = ctx.ofType('snapshot').length;
    ctx.seconds(20);
    const sent = ctx.ofType('snapshot').slice(before).filter((message) => !message.full);
    const told = sent.reduce((sum, message) => sum + (message.traffic?.length ?? 0), 0) / sent.length;
    expect(told).toBeLessThan(all * 0.8);
    expect(sent.some((message) => (message.traffic?.length ?? 0) > 0)).toBe(true);
    ctx.join('huu');
    ctx.seconds(0.2);
    expect(ctx.ofType('snapshot').some((message) => message.full && message.traffic?.length === all)).toBe(true);
    ctx.room.dispose();
  });
});
