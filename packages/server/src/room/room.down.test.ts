import RAPIER from '@dimforge/rapier3d-compat';
import {
  CHARACTER_IDS,
  NEUTRAL_INPUT,
  SUNSET_CLOCK,
  TICK_DT,
  TICK_RATE,
  defaultAppearance,
  newWeek,
  serialiseWeek,
  type InputFields,
  type ServerMessage,
  type Week,
  type World,
  type WorldEvent,
} from '@lodgy/shared';
import { afterEach, beforeAll, describe, expect, test } from 'vitest';
import { createRoom, type Room, type RoomPlayer } from './room';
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

async function setup(day: number, done: string[] = []) {
  const store = createMemoryWeekStore();
  const week = newWeek();
  week.day = day;
  week.morning = JSON.parse(JSON.stringify({ ...week, morning: null })) as Week;
  week.clock = done.length > 0 ? 100 : 0;
  week.goals = done.map((id) => ({ id, status: 'done' }));
  await store.save('down', serialiseWeek(week));
  const room = createRoom(RAPIER, { noun: 'down', weekStore: store, random: () => 0, log: () => {} }, 0);
  rooms.push(room);
  let time = 0;
  const messages: ServerMessage[] = [];
  const connection = { send: (data: string) => void messages.push(JSON.parse(data) as ServerMessage), close: () => {} };
  const silent = { send: () => {}, close: () => {} };
  const players = CHARACTER_IDS.slice(0, 2).map((_, i) => {
    const player = room.add(`P${i + 1}`, `token-${i}-abcdefghij`, i === 0 ? connection : silent);
    room.setAppearance(player, defaultAppearance(i === 0 ? 'luiz' : 'huu'));
    return player;
  });
  const [admin, friend] = players as [RoomPlayer, RoomPlayer];
  const patched = new WeakSet<World>();
  const pending: WorldEvent[] = [];
  const holding = new Map<RoomPlayer, Partial<InputFields>>();
  const seqs = new Map<RoomPlayer, number>();
  const run = (ticks: number) => {
    for (let i = 0; i < ticks; i++) {
      const world = room.debugWorld();
      if (world && !patched.has(world)) {
        patched.add(world);
        const step = world.step.bind(world);
        world.step = (inputs) => [...step(inputs), ...pending.splice(0)];
      }
      for (const [player, fields] of holding) {
        const seq = (seqs.get(player) ?? 0) + 1;
        seqs.set(player, seq);
        room.pushInput(player, { ...NEUTRAL_INPUT, ...fields, seq });
      }
      time += TICK_DT;
      room.update(time);
    }
  };
  const seconds = (s: number) => run(Math.round(s * TICK_RATE));
  const world = () => room.debugWorld()!;
  const snapOf = (player: RoomPlayer) => world().snapshot().players.find((entry) => entry.playerId === player.playerId)!;
  const lost = () => messages.some((m) => m.type === 'toast' && m.text === 'Day lost');
  const gate = () => {
    const spot = world().course.spots!.find((s) => s.kind === 'gate')!;
    world().teleportPlayer(admin.playerId, spot.pos);
    pending.push({ kind: 'spot', tick: 0, playerId: admin.playerId, spotId: spot.id, spotKind: spot.kind });
    run(2);
  };
  room.configure(admin, { courseId: 'desert', vehicleId: 'lodgy', timeOfDay: 'midday', weather: 'clear', chain: false, mode: 'story' });
  await flush();
  room.setReady(friend, true);
  run(2);
  expect(room.start(admin)).toBeNull();
  run(30);
  const reload = () => {
    room.hold(friend, 1);
    seqs.delete(friend);
    holding.delete(friend);
    seconds(5);
    room.rejoin(friend, silent, 2);
    run(5);
  };
  return { room, admin, friend, run, seconds, world, snapOf, lost, gate, holding, reload };
}
type Ctx = Awaited<ReturnType<typeof setup>>;

const WORLDS: [string, () => Promise<Ctx>][] = [
  ['arrival', () => setup(1)],
  ['villa', () => setup(3)],
  [
    'camp',
    async () => {
      const ctx = await setup(2, ['buggy']);
      ctx.gate();
      return ctx;
    },
  ],
  [
    'souk',
    async () => {
      const ctx = await setup(2, ['buggy', 'lunch']);
      ctx.gate();
      return ctx;
    },
  ],
  [
    'quarter',
    async () => {
      const ctx = await setup(3);
      ctx.room.debugWeek()!.clock = SUNSET_CLOCK;
      ctx.gate();
      ctx.seconds(5.5);
      // Out of the car, whose seats shield them.
      for (const interact of [true, false]) {
        ctx.holding.set(ctx.admin, { interact });
        ctx.holding.set(ctx.friend, { interact });
        ctx.run(2);
      }
      ctx.holding.clear();
      ctx.run(10);
      return ctx;
    },
  ],
];

// The friend falls and some time goes by.
async function fallen(open: () => Promise<Ctx>, course: string, wait = 20) {
  const ctx = await open();
  expect(ctx.world().course.id).toBe(course);
  ctx.world().debugHurt(ctx.friend.playerId, 100);
  ctx.seconds(wait);
  expect(ctx.snapOf(ctx.friend).downed).not.toBeNull();
  return ctx;
}

describe.each(WORLDS)('a downed friend who reloads at %s', (course, open) => {
  test('comes back down where he lay, with the time he had left', async () => {
    const ctx = await fallen(open, course);
    const at = ctx.snapOf(ctx.friend).pos;
    ctx.reload();
    const back = ctx.snapOf(ctx.friend);
    expect(back.downed).not.toBeNull();
    expect(back.health).toBe(0);
    expect(Math.hypot(back.pos.x - at.x, back.pos.z - at.z)).toBeLessThan(0.2);
    // 20 s of the 60 are gone: the 5 s away do not count.
    ctx.seconds(37);
    expect(ctx.lost()).toBe(false);
    ctx.seconds(3);
    expect(ctx.lost()).toBe(true);
  });

  test('does not lose the day at once when he was away past his 60 s', async () => {
    const ctx = await fallen(open, course, 45);
    ctx.room.hold(ctx.friend, 1);
    ctx.seconds(25);
    ctx.room.rejoin(ctx.friend, { send: () => {}, close: () => {} }, 2);
    ctx.seconds(12);
    expect(ctx.snapOf(ctx.friend).downed).not.toBeNull();
    expect(ctx.lost()).toBe(false);
    ctx.seconds(5);
    expect(ctx.lost()).toBe(true);
  });

  test('can still be revived', async () => {
    // Short: the arrival's enemies would reach the reviver.
    const ctx = await fallen(open, course, 1);
    ctx.reload();
    const lying = ctx.snapOf(ctx.friend).pos;
    ctx.world().teleportPlayer(ctx.admin.playerId, { x: lying.x, y: lying.y + 0.05, z: lying.z + 1.2 });
    ctx.world().debugSetInventory(ctx.admin.playerId, ['healthKit', null, null]);
    ctx.run(20);
    ctx.holding.set(ctx.admin, { use: true, yaw: 0, pitch: -0.5 });
    ctx.seconds(4);
    expect(ctx.snapOf(ctx.friend).downed).toBeNull();
    ctx.seconds(60);
    expect(ctx.lost()).toBe(false);
  });
});

describe('a downed friend who is gone', () => {
  for (const [name, leave] of [
    ['is sent away', (ctx: Ctx) => ctx.room.kick(ctx.admin, ctx.friend.playerId)],
    ['never comes back', (ctx: Ctx) => (ctx.room.hold(ctx.friend, 1), ctx.room.expireHeld(10_000))],
    ['is away past the 60 s', (ctx: Ctx) => ctx.room.hold(ctx.friend, 1)],
  ] as const) {
    test(`does not lose the day when he ${name}`, async () => {
      const ctx = await fallen(WORLDS[1]![1], 'villa');
      leave(ctx);
      ctx.seconds(60);
      expect(ctx.lost()).toBe(false);
    });
  }

  test('stands up after a restart while away, and loses nothing', async () => {
    const ctx = await fallen(WORLDS[1]![1], 'villa');
    ctx.room.hold(ctx.friend, 1);
    ctx.room.restartCheckpoint(ctx.admin);
    ctx.run(5);
    ctx.room.rejoin(ctx.friend, { send: () => {}, close: () => {} }, 2);
    ctx.run(5);
    expect(ctx.snapOf(ctx.friend).downed).toBeNull();
    ctx.seconds(60);
    expect(ctx.lost()).toBe(false);
  });
});
