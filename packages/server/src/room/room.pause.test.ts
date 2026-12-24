import RAPIER from '@dimforge/rapier3d-compat';
import {
  NEUTRAL_INPUT,
  SUNSET_CLOCK,
  TICK_DT,
  TICK_RATE,
  defaultAppearance,
  getCourse,
  newWeek,
  type CharacterId,
  type InputFields,
  type ServerMessage,
  type Week,
  type World,
  type WorldEvent,
} from '@lodgy/shared';
import { beforeAll, describe, expect, test } from 'vitest';
import { createRoom, type RoomPlayer } from './room';
import { createRoomServer } from './server';
import { connectFakeClient, createFakeDeps } from './testing';
import { createMemoryWeekStore } from './weekStore';

beforeAll(async () => {
  await RAPIER.init();
});

const flush = async () => {
  for (let i = 0; i < 20; i += 1) await Promise.resolve();
};

interface Options {
  characters?: CharacterId[];
  // Story mode from this day; a race when absent.
  day?: number;
  courseId?: string;
  clock?: number;
}

async function setup(options: Options = {}) {
  const store = createMemoryWeekStore();
  const week = newWeek();
  week.day = options.day ?? 1;
  week.morning = JSON.parse(JSON.stringify({ ...week, morning: null })) as Week;
  week.clock = options.clock ?? 0;
  await store.save('nap', JSON.stringify(week));
  const room = createRoom(RAPIER, { noun: 'nap', weekStore: store, random: () => 0, log: () => {} }, 0);
  let time = 0;
  const inboxes = new Map<string, ServerMessage[]>();
  const players: RoomPlayer[] = [];
  const connection = (inbox: ServerMessage[]) => ({ send: (data: string) => inbox.push(JSON.parse(data) as ServerMessage), close: () => {} });
  const join = (id: CharacterId) => {
    const inbox: ServerMessage[] = [];
    const n = inboxes.size + 1;
    const player = room.add(`P${n}`, `token-${n}-abcdefghij`, connection(inbox));
    if (room.phase() === 'lobby') room.setAppearance(player, defaultAppearance(id));
    else player.appearance = defaultAppearance(id);
    inboxes.set(player.playerId, inbox);
    players.push(player);
    return player;
  };
  for (const id of options.characters ?? ['luiz', 'huu']) join(id);
  const [admin, other] = players as [RoomPlayer, RoomPlayer];
  const patched = new WeakSet<World>();
  const pending: WorldEvent[] = [];
  const holding = new Map<string, Partial<InputFields>>();
  const seqs = new Map<string, number>();
  const push = (player: RoomPlayer, fields: Partial<InputFields>) => {
    const seq = (seqs.get(player.playerId) ?? 0) + 1;
    seqs.set(player.playerId, seq);
    room.pushInput(player, { ...NEUTRAL_INPUT, ...fields, seq });
  };
  const run = (ticks: number) => {
    for (let i = 0; i < ticks; i++) {
      const world = room.debugWorld();
      if (world && !patched.has(world)) {
        patched.add(world);
        const step = world.step.bind(world);
        world.step = (inputs) => [...step(inputs), ...pending.splice(0)];
      }
      for (const player of players) {
        const fields = holding.get(player.playerId);
        if (fields) push(player, fields);
      }
      time += TICK_DT;
      room.update(time);
    }
  };
  const seconds = (s: number) => run(Math.round(s * TICK_RATE));
  const inbox = (player: RoomPlayer) => inboxes.get(player.playerId)!;
  const ofType = <T extends ServerMessage['type']>(type: T, player = admin) => inbox(player).filter((m): m is Extract<ServerMessage, { type: T }> => m.type === type);
  const lastOf = <T extends ServerMessage['type']>(type: T, player = admin) => ofType(type, player)[ofType(type, player).length - 1]!;
  const world = () => room.debugWorld()!;
  const snap = () => world().snapshot();
  const snapOf = (player: RoomPlayer) => snap().players.find((entry) => entry.playerId === player.playerId)!;
  room.configure(admin, { courseId: options.courseId ?? 'desert', vehicleId: 'lodgy', timeOfDay: 'midday', weather: 'clear', chain: false, mode: options.day ? 'story' : 'race' });
  await flush();
  for (const player of players.slice(1)) room.setReady(player, true);
  run(2);
  expect(room.start(admin)).toBeNull();
  run(10);
  return { room, players, admin, other, join, connection, run, seconds, push, holding, pending, ofType, lastOf, world, snap, snapOf };
}

describe('pause', () => {
  test('is the admin\'s, and only while playing', async () => {
    const ctx = await setup();
    expect(ctx.room.pause(ctx.other, true)).toBe('not_admin');
    expect(ctx.lastOf('lobby').paused).toBeUndefined();
    expect(ctx.room.pause(ctx.admin, true)).toBeNull();
    expect(ctx.lastOf('lobby', ctx.other)).toMatchObject({ paused: true, phase: 'playing' });
    expect(ctx.lastOf('lobby').resumeIn).toBeUndefined();
    ctx.room.toLobby(ctx.admin);
    expect(ctx.room.pause(ctx.admin, true)).toBe('bad_phase');
    ctx.room.dispose();
  });

  test('stops the world and its time, and owes none of it afterwards', async () => {
    const ctx = await setup();
    ctx.room.pause(ctx.admin, true);
    const before = ctx.snap();
    const sent = ctx.ofType('snapshot').length;
    ctx.seconds(30);
    expect(ctx.snap()).toEqual(before);
    expect(ctx.ofType('snapshot')).toHaveLength(sent);
    ctx.room.pause(ctx.admin, false);
    ctx.seconds(3);
    ctx.seconds(1);
    expect(ctx.snap().tick - before.tick).toBeGreaterThan(TICK_RATE - 4);
    expect(ctx.snap().tick - before.tick).toBeLessThan(TICK_RATE + 4);
    ctx.room.dispose();
  });

  test('drops what arrives while paused, and nobody runs off on resuming', async () => {
    const ctx = await setup();
    ctx.holding.set(ctx.admin.playerId, { moveY: 1 });
    ctx.run(20);
    ctx.room.pause(ctx.admin, true);
    ctx.run(20);
    ctx.holding.clear();
    const at = ctx.snapOf(ctx.admin).pos;
    ctx.room.pause(ctx.admin, false);
    ctx.seconds(3.5);
    const after = ctx.snapOf(ctx.admin).pos;
    expect(Math.hypot(after.x - at.x, after.z - at.z)).toBeLessThan(0.3);
    // The next input is taken as usual.
    ctx.holding.set(ctx.admin.playerId, { moveY: 1 });
    ctx.seconds(1);
    expect(Math.hypot(ctx.snapOf(ctx.admin).pos.x - after.x, ctx.snapOf(ctx.admin).pos.z - after.z)).toBeGreaterThan(1);
    ctx.room.dispose();
  });

  test('answers no emote, purchase or story action, and passes chat on', async () => {
    const ctx = await setup({ day: 2 });
    const bank = ctx.room.debugWeek()!.friends.luiz.bank;
    ctx.room.pause(ctx.admin, true);
    expect(ctx.room.phone(ctx.admin, { kind: 'withdraw', amount: 100 })).toBeNull();
    expect(ctx.room.haggle(ctx.admin, 's1', 'refuse')).toBeNull();
    expect(ctx.room.outfit(ctx.admin, null)).toBeNull();
    expect(ctx.room.buy(ctx.admin, 'healthKit')).toBe('ok');
    ctx.room.complain(ctx.admin);
    ctx.room.golfShot(ctx.admin, { yaw: 0, power: 1, curve: 0 });
    ctx.room.beat(ctx.admin, 'gym-0');
    ctx.room.attendantParks(ctx.admin);
    ctx.room.emote(ctx.admin, 'wave', 100);
    ctx.room.chat(ctx.other, 'hello', 100);
    expect(ctx.room.debugWeek()!.friends.luiz.bank).toBe(bank);
    expect(ctx.ofType('complain')).toEqual([]);
    expect(ctx.ofType('emote')).toEqual([]);
    expect(ctx.lastOf('chat').text).toBe('hello');
    ctx.room.dispose();
  });

  test('counts down 3 s on resuming, and pausing in the countdown pauses again', async () => {
    const ctx = await setup();
    ctx.room.pause(ctx.admin, true);
    const tick = ctx.snap().tick;
    expect(ctx.room.pause(ctx.admin, false)).toBeNull();
    expect(ctx.lastOf('lobby', ctx.other)).toMatchObject({ paused: true, resumeIn: 3 });
    ctx.seconds(2);
    ctx.room.pause(ctx.admin, true);
    expect(ctx.lastOf('lobby').resumeIn).toBeUndefined();
    ctx.seconds(5);
    expect(ctx.snap().tick).toBe(tick);
    ctx.room.pause(ctx.admin, false);
    ctx.seconds(2.9);
    expect(ctx.snap().tick).toBe(tick);
    ctx.seconds(0.3);
    expect(ctx.snap().tick).toBeGreaterThan(tick);
    expect(ctx.lastOf('lobby').paused).toBeUndefined();
    ctx.room.dispose();
  });

  test('gives a joiner the stage, one full snapshot, the story state and the paused state', async () => {
    const ctx = await setup({ day: 2 });
    ctx.room.pause(ctx.admin, true);
    const joiner = ctx.join('nandan');
    ctx.room.announce();
    ctx.room.catchUp(joiner);
    ctx.seconds(2);
    expect(ctx.lastOf('lobby', joiner).paused).toBe(true);
    expect(ctx.ofType('stage', joiner)).toHaveLength(1);
    expect(ctx.ofType('storyState', joiner)).toHaveLength(1);
    const full = ctx.ofType('snapshot', joiner);
    expect(full).toHaveLength(1);
    expect(full[0]!.full).toBe(true);
    expect(full[0]!.players.map((entry) => entry.playerId)).toContain(joiner.playerId);
    ctx.room.hold(joiner, 2);
    const inbox: ServerMessage[] = [];
    ctx.room.rejoin(joiner, ctx.connection(inbox), 3);
    ctx.room.setLoading(joiner, 1e9);
    ctx.seconds(1);
    expect(inbox.filter((m) => m.type === 'snapshot')).toHaveLength(0);
    // The page has built its stage.
    ctx.room.setLoading(joiner, 0);
    ctx.seconds(1);
    expect(inbox.filter((m) => m.type === 'snapshot')).toHaveLength(1);
    ctx.room.dispose();
  });

  test('lets the next admin resume when the admin leaves', async () => {
    const ctx = await setup();
    ctx.room.pause(ctx.admin, true);
    ctx.room.hold(ctx.admin, 1);
    ctx.room.expireHeld(10_000);
    expect(ctx.lastOf('lobby', ctx.other)).toMatchObject({ paused: true, adminId: ctx.other.playerId });
    expect(ctx.room.pause(ctx.other, false)).toBeNull();
    ctx.seconds(3.2);
    expect(ctx.lastOf('lobby', ctx.other).paused).toBeUndefined();
    ctx.room.dispose();
  });

  test('is over when the room empties', async () => {
    const ctx = await setup();
    ctx.room.pause(ctx.admin, true);
    ctx.room.hold(ctx.admin, 1);
    ctx.room.hold(ctx.other, 1);
    ctx.seconds(5);
    const inbox: ServerMessage[] = [];
    ctx.room.rejoin(ctx.other, ctx.connection(inbox), 6);
    ctx.room.announce();
    const tick = ctx.snap().tick;
    ctx.seconds(1);
    expect(inbox.filter((m) => m.type === 'lobby').at(-1)).not.toHaveProperty('paused');
    expect(ctx.snap().tick).toBeGreaterThan(tick);
    ctx.room.dispose();
  });

  for (const [name, act] of [
    ['restarting the course', (ctx: Awaited<ReturnType<typeof setup>>) => ctx.room.restartCourse(ctx.admin)],
    ['restarting at the checkpoint', (ctx: Awaited<ReturnType<typeof setup>>) => ctx.room.restartCheckpoint(ctx.admin)],
    ['a new run', (ctx: Awaited<ReturnType<typeof setup>>) => ctx.room.toLobby(ctx.admin) ?? ctx.room.setReady(ctx.other, true) ?? ctx.room.start(ctx.admin)],
  ] as const) {
    test(`is cleared by ${name}`, async () => {
      const ctx = await setup();
      ctx.seconds(3);
      ctx.room.pause(ctx.admin, true);
      ctx.room.setReady(ctx.other, true);
      expect(act(ctx)).toBeNull();
      ctx.room.setReady(ctx.other, true);
      const tick = ctx.snap().tick;
      ctx.seconds(1);
      expect(ctx.snap().tick).toBeGreaterThan(tick);
      expect(ctx.lastOf('lobby').paused).toBeUndefined();
      ctx.room.dispose();
    });
  }
});

describe('a pause in the middle of things', () => {
  test('holds a race\'s time and a downed friend\'s countdown', async () => {
    const ctx = await setup();
    ctx.holding.set(ctx.admin.playerId, { moveY: 1 });
    ctx.world().debugHurt(ctx.other.playerId, 100);
    ctx.seconds(5);
    const left = ctx.snapOf(ctx.other).downed!;
    const elapsed = ctx.snap().elapsed;
    ctx.room.pause(ctx.admin, true);
    ctx.seconds(60);
    expect(ctx.snapOf(ctx.other).downed).toBe(left);
    expect(ctx.snap().elapsed).toBe(elapsed);
    ctx.room.dispose();
  });

  test('holds a fight', async () => {
    const ctx = await setup({ day: 1 });
    // Walk on up the arrival until its first enemies are out.
    ctx.holding.set(ctx.admin.playerId, { moveY: 1, sprint: true, yaw: Math.PI });
    for (let i = 0; i < 60 && !ctx.snap().enemies?.length; i++) ctx.seconds(1);
    expect(ctx.snap().enemies!.length).toBeGreaterThan(0);
    const before = ctx.snap();
    ctx.room.pause(ctx.admin, true);
    ctx.seconds(20);
    expect(ctx.snap()).toEqual(before);
    ctx.room.dispose();
  });

  test('holds the drive\'s 60 s for a downed friend', async () => {
    const ctx = await setup({ day: 3, clock: SUNSET_CLOCK });
    ctx.pending.push({ kind: 'spot', tick: 0, playerId: ctx.admin.playerId, spotId: 'gate', spotKind: 'gate' });
    ctx.seconds(5.5);
    expect(ctx.world().course.id).toBe('quarter');
    ctx.holding.set(ctx.other.playerId, { interact: true });
    ctx.run(2);
    ctx.holding.set(ctx.other.playerId, {});
    ctx.run(2);
    ctx.world().debugHurt(ctx.other.playerId, 100);
    ctx.seconds(30);
    ctx.room.pause(ctx.admin, true);
    ctx.seconds(100);
    ctx.room.pause(ctx.admin, false);
    ctx.seconds(3);
    ctx.seconds(28);
    expect(ctx.world().course.id).toBe('quarter');
    ctx.seconds(3);
    expect(ctx.world().course.id).toBe('villa');
    ctx.room.dispose();
  });
});

describe('the pause message', () => {
  test('reaches the room and is refused to others', () => {
    const fake = createFakeDeps(RAPIER);
    const server = createRoomServer(fake.deps);
    const a = connectFakeClient(server);
    a.send({ type: 'create', name: 'A', token: 'token-a-abcdefghij' });
    const b = connectFakeClient(server);
    b.send({ type: 'join', room: a.last('welcome').room, name: 'B', token: 'token-b-abcdefghij' });
    b.send({ type: 'ready', ready: true });
    fake.advance(3);
    a.send({ type: 'start' });
    b.send({ type: 'pause', on: true });
    expect(b.last('error').reason).toBe('not_admin');
    a.send({ type: 'pause', on: true });
    expect(b.last('lobby').paused).toBe(true);
    server.stop();
  });
});

