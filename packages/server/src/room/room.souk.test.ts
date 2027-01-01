import RAPIER from '@dimforge/rapier3d-compat';
import {
  CHARACTER_IDS,
  HOSTILE_SECONDS,
  IDENTITY,
  NEUTRAL_INPUT,
  OUTFIT_DECLINE_HAPPINESS,
  RUDE_REFUSAL_SECONDS,
  STORY_DAY_SECONDS,
  STORY_DOWN_LOSE_SECONDS,
  TICK_DT,
  TICK_RATE,
  defaultAppearance,
  getCourse,
  newWeek,
  outfitPrice,
  serialiseWeek,
  soukItem,
  soukLayout,
  vec3,
  type BuiltCourse,
  type CharacterId,
  type OutfitPick,
  type ServerMessage,
  type Spot,
  type Week,
  type World,
  type WorldEvent,
} from '@lodgy/shared';
import { afterEach, beforeAll, describe, expect, test } from 'vitest';
import { createRoom, type Room, type RoomPlayer } from './room';
import type { WeekStore } from './types';
import { createMemoryWeekStore } from './weekStore';

declare const console: { info(...args: unknown[]): void };

beforeAll(async () => {
  await RAPIER.init();
});
const rooms: Room[] = [];
afterEach(() => {
  for (const room of rooms.splice(0)) room.dispose();
});

const token = (n: number) => `token-${n}-abcdefghij`;
const flush = async () => {
  for (let i = 0; i < 20; i += 1) await Promise.resolve();
};

const base = getCourse('test');
const spot = (id: string, kind: Spot['kind'], x: number, z: number): Spot => ({ id, kind, pos: vec3(x, 0, z), radius: 1.5 });
const GATE = spot('gate-1', 'gate', 0, -10);
const TABLE = spot('camp-table', 'kitchen', 0, 5);
// Stand-ins for the way there; the souk is the real one.
const courses: Record<string, BuiltCourse> = {
  villa: { ...base, id: 'villa', pickups: [], spots: [GATE] },
  agafay: { ...base, id: 'agafay', pickups: [], targetTime: 160, finish: { center: vec3(0, -50, 0), halfExtents: vec3(1, 1, 1), rot: IDENTITY } },
  camp: { ...base, id: 'camp', pickups: [], spots: [TABLE] },
};

const monday = (change: (w: Week) => void = () => {}): Week => {
  const w = newWeek();
  w.day = 2;
  for (const id of CHARACTER_IDS) w.friends[id].bank = 5000;
  change(w);
  w.morning = JSON.parse(JSON.stringify({ ...w, morning: null })) as Week;
  return w;
};

const PICK: OutfitPick = { jacket: 'velvet', shirt: 'silk', trousers: 'tailored', colour: 'emerald' };
const post = (id: string) => soukLayout.posts.find((p) => p.id === id)!.pos;
const centre = (areaId: string) => {
  const a = soukLayout.areas.find((entry) => entry.id === areaId)!;
  return { x: (a.x0 + a.x1) / 2, z: (a.z0 + a.z1) / 2 };
};
const TAILOR = soukLayout.spots.find((s) => s.kind === 'tailor')!.pos;

async function setup(characters: CharacterId[] = ['nandan', 'luiz'], options: { week?: Week; store?: WeekStore } = {}) {
  const store = options.store ?? createMemoryWeekStore();
  if (!options.store) await store.save('souk', serialiseWeek(options.week ?? monday()));
  // Set by a test to pick the seller's item, price and luck.
  const luck = { value: 0.5 };
  const room = createRoom(RAPIER, { noun: 'souk', courses, weekStore: store, random: () => luck.value }, 0);
  rooms.push(room);
  let time = 0;
  const inboxes: ServerMessage[][] = [];
  const connection = (i: number) => ({ send: (data: string) => inboxes[i]!.push(JSON.parse(data) as ServerMessage), close: () => {} });
  const players: RoomPlayer[] = characters.map((id, i) => {
    inboxes.push([]);
    const player = room.add(`P${i + 1}`, token(i + 1), connection(i));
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
        world.step = (...args) => [...step(...args), ...pending.splice(0)];
      }
      time += TICK_DT;
      room.update(time);
    }
  };
  const seconds = (s: number) => run(Math.round(s * TICK_RATE));
  const ofType = <T extends ServerMessage['type']>(type: T, player = 0) => inboxes[player]!.filter((m): m is Extract<ServerMessage, { type: T }> => m.type === type);
  const lastOf = <T extends ServerMessage['type']>(type: T, player = 0) => ofType(type, player)[ofType(type, player).length - 1]!;
  const course = () => room.debugWorld()!.course.id;
  const week = () => room.debugWeek()!;
  const friend = (id: CharacterId) => week().friends[id];
  const status = (goal: string) => week().goals.find((g) => g.id === goal)!.status;
  const put = (player: RoomPlayer, x: number, z: number) => room.debugWorld()!.teleportPlayer(player.playerId, { x, y: 0.1, z });
  const by = (id: CharacterId) => players[characters.indexOf(id)]!;
  const sellers = () => room.debugWorld()!.snapshot().sellers!;
  const use = (player: RoomPlayer, s: Spot) => {
    room.debugWorld()!.teleportPlayer(player.playerId, s.pos);
    pending.push({ kind: 'spot', tick: 0, playerId: player.playerId, spotId: s.id, spotKind: s.kind });
    run(2);
  };
  const enter = async () => {
    room.configure(admin, { courseId: 'desert', vehicleId: 'lodgy', timeOfDay: 'midday', weather: 'clear', chain: false, mode: 'story' });
    await flush();
    for (const player of players.slice(1)) room.setReady(player, true);
    run(2);
    expect(room.start(admin)).toBeNull();
  };
  const toCamp = async () => {
    await enter();
    use(admin, GATE);
    const world = room.debugWorld()!;
    expect(world.course.id).toBe('agafay');
    const now = world.status.bind(world);
    world.status = () => ({ ...now(), state: 'won', elapsed: 100 });
    run(2);
    expect(course()).toBe('camp');
  };
  const toSouk = async () => {
    await toCamp();
    for (const player of players) room.debugWorld()!.teleportPlayer(player.playerId, TABLE.pos);
    pending.push({ kind: 'spot', tick: 0, playerId: admin.playerId, spotId: TABLE.id, spotKind: 'kitchen' });
    seconds(5.2);
    expect(course()).toBe('souk');
    // Out of every seller's sight until a test wants one.
    for (const [i, player] of players.entries()) put(player, 18 + i, 34);
    run(2);
  };
  // The first friend stands in Lantern street until a seller offers him something.
  const offered = (player = admin) => {
    const index = players.indexOf(player);
    const before = ofType('offer', index).length;
    put(player, -4, -34);
    for (let i = 0; i < 40 * TICK_RATE && ofType('offer', index).length === before; i++) run(1);
    expect(ofType('offer', index).length).toBe(before + 1);
    return lastOf('offer', index);
  };
  // Visits the five areas, then everyone goes back to the car.
  const explore = () => {
    for (const area of soukLayout.areas) {
      put(admin, centre(area.id).x, centre(area.id).z);
      seconds(0.2);
    }
    for (const [i, player] of players.entries()) put(player, -4, 33 + i * 0.7);
    seconds(0.2);
  };
  const endDay = () => {
    week().clock = STORY_DAY_SECONDS - TICK_DT;
    seconds(70);
    expect(room.phase()).toBe('lobby');
  };
  room.announce();
  run(2);
  return { room, store, players, admin, inboxes, pending, luck, run, seconds, ofType, lastOf, course, week, friend, status, put, by, sellers, use, enter, toCamp, toSouk, offered, explore, endDay, connection, time: () => time };
}

const outfitOf = (ctx: Awaited<ReturnType<typeof setup>>, id: CharacterId, player = 0) => ctx.lastOf('lobby', player).players.find((p) => p.appearance.characterId === id)!.appearance.outfit;

describe('the way to the souk and back', () => {
  test('the camp lunch leads to the souk with the Lodgy parked, sellers out and no other enemies', async () => {
    const ctx = await setup();
    await ctx.toSouk();
    expect(ctx.lastOf('stage').courseId).toBe('souk');
    const snapshot = ctx.room.debugWorld()!.snapshot();
    expect(ctx.room.debugWorld()!.vehicleConfig.id).toBe('lodgy');
    expect(snapshot.sellers!.length).toBeGreaterThan(30);
    expect(snapshot.enemies).toBeUndefined();
    expect(ctx.lastOf('storyState').areas).toEqual([]);
    // The first snapshot of the new world is full, so everyone is in it.
    expect(ctx.ofType('snapshot', 1).some((m) => m.full && m.sellers?.length === snapshot.sellers!.length)).toBe(true);
  });

  test('the sellers\' part of the snapshot holds only who has news, and a returning friend is told everyone', async () => {
    const ctx = await setup(['nandan', 'alexander', 'luiz', 'huu', 'rafael', 'sounile']);
    await ctx.toSouk();
    const all = ctx.room.debugWorld()!.snapshot().sellers!.length;
    ctx.seconds(1);
    ctx.inboxes[0]!.length = 0;
    ctx.seconds(30);
    const snapshots = ctx.ofType('snapshot').filter((m) => !m.full);
    const bytes = snapshots.reduce((sum, m) => sum + (m.sellers ? JSON.stringify(m.sellers).length + 11 : 0), 0) / snapshots.length;
    const whole = JSON.stringify(ctx.room.debugWorld()!.snapshot().sellers).length + 11;
    console.info(`sellers in a souk snapshot: ${Math.round(bytes)} bytes on average, ${whole} with all of them`);
    expect(bytes).toBeLessThan(whole * 0.7);
    expect(Math.max(...snapshots.map((m) => m.sellers?.length ?? 0))).toBeLessThan(all);
    const late = ctx.by('huu');
    ctx.room.hold(late, ctx.time());
    ctx.inboxes[3]!.length = 0;
    ctx.room.rejoin(late, ctx.connection(3), ctx.time());
    ctx.run(6);
    expect(ctx.ofType('snapshot', 3)[0]!.sellers).toHaveLength(all);
  });

  test('night in the souk leads home', async () => {
    const ctx = await setup(['luiz']);
    await ctx.toSouk();
    ctx.week().clock = STORY_DAY_SECONDS - TICK_DT;
    ctx.run(3);
    expect(ctx.course()).toBe('villa');
    expect(ctx.lastOf('storyState').areas).toBeUndefined();
  });

  test('the souk goal needs all five areas and every present friend within 6 m of the car, then leads home after 5 s', async () => {
    const ctx = await setup(['luiz', 'huu']);
    await ctx.toSouk();
    const [luiz, huu] = ctx.players;
    for (const area of soukLayout.areas.slice(0, 4)) {
      ctx.put(huu!, centre(area.id).x, centre(area.id).z);
      ctx.seconds(0.2);
    }
    ctx.put(luiz!, -4, 35);
    ctx.put(huu!, -4, 34);
    ctx.seconds(1);
    expect(ctx.status('souk')).toBe('pending');
    expect(ctx.lastOf('storyState').areas).toEqual(['spice', 'leather', 'lantern', 'shoe']);
    ctx.put(huu!, centre('jewellery').x, centre('jewellery').z);
    ctx.seconds(1);
    expect(ctx.lastOf('storyState').areas).toHaveLength(5);
    // Huu is still in the lane.
    expect(ctx.status('souk')).toBe('pending');
    ctx.put(huu!, 0, 35);
    ctx.seconds(0.5);
    expect(ctx.status('souk')).toBe('pending');
    ctx.put(huu!, -4, 34);
    ctx.seconds(0.5);
    expect(ctx.status('souk')).toBe('done');
    ctx.seconds(4);
    expect(ctx.course()).toBe('souk');
    ctx.seconds(1.2);
    expect(ctx.course()).toBe('villa');
  });

  test('the souk has its ATM and its laptop', async () => {
    const ctx = await setup(['luiz']);
    await ctx.toSouk();
    const cash = ctx.friend('luiz').cash;
    ctx.use(ctx.admin, soukLayout.spots.find((s) => s.kind === 'atm')!);
    expect(ctx.friend('luiz').cash).toBe(cash + 500);
  });
});

describe('the tailor', () => {
  test('a buyer at the tailor picks an outfit: paid from the bank, on everyone\'s screen, the goal done when both have', async () => {
    const ctx = await setup(['nandan', 'alexander', 'luiz']);
    await ctx.toSouk();
    ctx.friend('nandan').happiness = 50;
    const happiness = 50;
    ctx.put(ctx.by('nandan'), TAILOR.x, TAILOR.z);
    ctx.run(1);
    expect(ctx.room.outfit(ctx.by('nandan'), PICK)).toBeNull();
    expect(ctx.friend('nandan').bank).toBe(5000 - outfitPrice(PICK));
    expect(ctx.friend('nandan').happiness).toBeGreaterThan(happiness + 14);
    expect(outfitOf(ctx, 'nandan', 2)).toEqual(PICK);
    expect(outfitOf(ctx, 'luiz', 2)).toBeUndefined();
    ctx.seconds(0.2);
    expect(ctx.status('tailor')).toBe('pending');
    expect(ctx.room.outfit(ctx.by('nandan'), PICK)).toBe('cannot_buy');
    ctx.put(ctx.by('alexander'), TAILOR.x + 1, TAILOR.z);
    ctx.run(1);
    expect(ctx.room.outfit(ctx.by('alexander'), null)).toBeNull();
    ctx.seconds(0.2);
    expect(ctx.status('tailor')).toBe('done');
  });

  test('"not today" costs 5 happiness once and leaves the door open', async () => {
    const ctx = await setup(['nandan', 'alexander']);
    await ctx.toSouk();
    ctx.put(ctx.by('nandan'), TAILOR.x, TAILOR.z);
    ctx.run(1);
    const happiness = ctx.friend('nandan').happiness;
    expect(ctx.room.outfit(ctx.by('nandan'), null)).toBeNull();
    expect(ctx.friend('nandan').happiness).toBeCloseTo(happiness + OUTFIT_DECLINE_HAPPINESS, 0);
    expect(ctx.room.outfit(ctx.by('nandan'), null)).toBe('cannot_buy');
    expect(ctx.room.outfit(ctx.by('nandan'), PICK)).toBeNull();
  });

  test('refused for a friend who is no buyer, away from the tailor, short of money or outside the souk', async () => {
    const ctx = await setup(['nandan', 'luiz'], { week: monday((w) => { w.friends.nandan.bank = 100; }) });
    await ctx.enter();
    expect(ctx.room.outfit(ctx.by('nandan'), PICK)).toBe('cannot_buy');
    ctx.room.toLobby(ctx.admin);
    const other = await setup(['nandan', 'luiz'], { week: monday((w) => { w.friends.nandan.bank = 100; }) });
    expect(other.room.outfit(other.admin, PICK)).toBe('bad_phase');
    await other.toSouk();
    expect(other.room.outfit(other.by('nandan'), PICK)).toBe('cannot_buy');
    expect(other.room.outfit(other.by('nandan'), null)).toBe('cannot_buy');
    other.put(other.by('luiz'), TAILOR.x, TAILOR.z);
    other.put(other.by('nandan'), TAILOR.x, TAILOR.z);
    other.run(1);
    expect(other.room.outfit(other.by('luiz'), PICK)).toBe('cannot_buy');
    expect(other.room.outfit(other.by('nandan'), PICK)).toBe('cannot_buy');
    expect(other.friend('nandan').bank).toBe(100);
  });

  test('the outfit stays in later days, in a new room on the same store and after a rejoin', async () => {
    const ctx = await setup(['nandan', 'luiz']);
    await ctx.toSouk();
    ctx.put(ctx.by('nandan'), TAILOR.x, TAILOR.z);
    ctx.run(1);
    ctx.room.outfit(ctx.by('nandan'), PICK);
    const luiz = ctx.by('luiz');
    ctx.room.hold(luiz, ctx.time());
    ctx.inboxes[1]!.length = 0;
    ctx.room.rejoin(luiz, ctx.connection(1), ctx.time());
    ctx.room.announce();
    expect(outfitOf(ctx, 'nandan', 1)).toEqual(PICK);
    ctx.explore();
    ctx.seconds(6);
    ctx.endDay();
    await flush();
    expect(outfitOf(ctx, 'nandan')).toEqual(PICK);
    const again = await setup(['nandan'], { store: ctx.store });
    await again.enter();
    expect(outfitOf(again, 'nandan')).toEqual(PICK);
  });

  test('a lost day gives the outfit money back and takes the outfit off', async () => {
    const ctx = await setup(['nandan', 'luiz']);
    await ctx.toSouk();
    ctx.put(ctx.by('nandan'), TAILOR.x, TAILOR.z);
    ctx.run(1);
    ctx.room.outfit(ctx.by('nandan'), PICK);
    expect(ctx.week().moments).toContainEqual({ day: 'monday', kind: 'outfits', friends: ['nandan'], numbers: {} });
    ctx.room.debugWorld()!.debugHurt(ctx.by('luiz').playerId, 100);
    ctx.seconds(STORY_DOWN_LOSE_SECONDS + 2);
    expect(ctx.course()).toBe('villa');
    expect(ctx.friend('nandan').bank).toBe(5000);
    expect(ctx.friend('nandan').outfit).toBeNull();
    expect(outfitOf(ctx, 'nandan')).toBeUndefined();
    // The morning's list, so that the second try records nothing twice.
    expect(ctx.week().moments).toEqual([]);
  });
});

describe('haggling', () => {
  const cashed = () => monday((w) => { for (const id of CHARACTER_IDS) w.friends[id].cash = 5000; });

  test('the friend concerned alone gets the offer, with the item and his price', async () => {
    const ctx = await setup(['luiz', 'huu'], { week: cashed() });
    await ctx.toSouk();
    const offer = ctx.offered();
    const item = soukItem(offer.itemId)!;
    expect(offer).toMatchObject({ name: item.name, kind: item.kind, rounds: 3 });
    expect(item.kind).not.toBe('sneakers');
    expect(offer.price).toBe(item.price * 2);
    expect(ctx.ofType('offer', 1)).toEqual([]);
  });

  test('Huu is offered sneakers only', async () => {
    const ctx = await setup(['huu'], { week: cashed() });
    await ctx.toSouk();
    expect(ctx.offered().kind).toBe('sneakers');
  });

  test('accepting pays in cash and tells whether it is a fake; the seller goes back', async () => {
    const ctx = await setup(['luiz'], { week: cashed() });
    await ctx.toSouk();
    const offer = ctx.offered();
    ctx.luck.value = 0.1;
    expect(ctx.room.haggle(ctx.admin, offer.sellerId, 'accept')).toBeNull();
    const result = ctx.lastOf('haggleResult');
    expect(result).toEqual({ type: 'haggleResult', sellerId: offer.sellerId, outcome: 'bought', price: offer.price, itemId: offer.itemId, fake: true, fakeText: soukItem(offer.itemId)!.fake });
    expect(ctx.friend('luiz').cash).toBe(5000 - offer.price);
    expect(ctx.friend('luiz').souvenirs).toEqual([offer.itemId]);
    expect(ctx.week().moments).toContainEqual({ day: 'monday', kind: 'souvenirs', friends: ['luiz'], numbers: { count: 1 } });
    ctx.seconds(1);
    expect(ctx.sellers().find((s) => s.id === offer.sellerId)!.to).toBeUndefined();
    expect(ctx.lastOf('storyState').friends.luiz!.souvenirs).toEqual([offer.itemId]);
    expect(ctx.room.haggle(ctx.admin, offer.sellerId, 'accept')).toBe('cannot_buy');
    expect(ctx.friend('luiz').souvenirs).toHaveLength(1);
  });

  test('a counter-offer is judged on the server, and one above the cash costs no round', async () => {
    const ctx = await setup(['luiz'], { week: monday((w) => { w.friends.luiz.cash = 50; }) });
    await ctx.toSouk();
    const offer = ctx.offered();
    const fair = soukItem(offer.itemId)!.price;
    expect(ctx.room.haggle(ctx.admin, offer.sellerId, 'accept')).toBeNull();
    expect(ctx.lastOf('haggleResult')).toMatchObject({ outcome: 'noCash' });
    expect(ctx.room.haggle(ctx.admin, offer.sellerId, 'counter', fair)).toBeNull();
    expect(ctx.lastOf('haggleResult')).toMatchObject({ outcome: 'noCash' });
    ctx.friend('luiz').cash = 5000;
    ctx.luck.value = 0.99;
    ctx.room.haggle(ctx.admin, offer.sellerId, 'counter', fair);
    const counter = ctx.lastOf('haggleResult');
    expect(counter).toMatchObject({ outcome: 'counter', rounds: 2 });
    expect(counter.price).toBeLessThan(offer.price);
    expect(counter.price).toBeGreaterThanOrEqual(fair);
    ctx.room.haggle(ctx.admin, offer.sellerId, 'counter', 1);
    expect(ctx.lastOf('haggleResult')).toMatchObject({ outcome: 'insulted' });
    expect(ctx.room.haggle(ctx.admin, offer.sellerId, 'accept')).toBe('cannot_buy');
    expect(ctx.friend('luiz').cash).toBe(5000);
  });

  test('only the friend concerned, close to the seller, can answer', async () => {
    const ctx = await setup(['luiz', 'huu'], { week: cashed() });
    await ctx.toSouk();
    const offer = ctx.offered();
    const huu = ctx.players[1]!;
    expect(ctx.room.haggle(huu, offer.sellerId, 'accept')).toBe('cannot_buy');
    expect(ctx.room.haggle(ctx.admin, 'w3', 'accept')).toBe('cannot_buy');
    ctx.put(ctx.admin, -13, -34);
    expect(ctx.room.haggle(ctx.admin, offer.sellerId, 'accept')).toBe('cannot_buy');
    expect(ctx.friend('luiz').cash).toBe(5000);
    // Walking away ends it and the card is closed.
    ctx.run(2);
    expect(ctx.lastOf('haggleResult')).toEqual({ type: 'haggleResult', sellerId: offer.sellerId, outcome: 'left' });
  });

  test('a refusal sends him away; a second within 6 s turns him and two of the crowd on the friend', async () => {
    const ctx = await setup(['luiz'], { week: cashed() });
    await ctx.toSouk();
    const offer = ctx.offered();
    expect(ctx.room.haggle(ctx.admin, offer.sellerId, 'refuse')).toBeNull();
    expect(ctx.lastOf('haggleResult')).toMatchObject({ outcome: 'refused' });
    ctx.seconds(1);
    expect(ctx.sellers().filter((s) => s.hostile)).toEqual([]);
    expect(ctx.room.haggle(ctx.admin, offer.sellerId, 'refuse')).toBeNull();
    expect(ctx.lastOf('haggleResult')).toMatchObject({ outcome: 'rude' });
    ctx.seconds(1);
    expect(ctx.sellers().filter((s) => s.hostile).map((s) => s.id)).toContain(offer.sellerId);
    expect(ctx.sellers().filter((s) => s.hostile)).toHaveLength(3);
  });

  test('a second refusal after 6 s does nothing', async () => {
    const ctx = await setup(['luiz'], { week: cashed() });
    await ctx.toSouk();
    const offer = ctx.offered();
    ctx.room.haggle(ctx.admin, offer.sellerId, 'refuse');
    ctx.seconds(RUDE_REFUSAL_SECONDS + 0.5);
    expect(ctx.room.haggle(ctx.admin, offer.sellerId, 'refuse')).toBe('cannot_buy');
    expect(ctx.sellers().filter((s) => s.hostile)).toEqual([]);
  });

  test('a friend who drops mid-haggle frees the seller, and can come back and be offered again', async () => {
    const ctx = await setup(['luiz', 'huu'], { week: cashed() });
    await ctx.toSouk();
    const huu = ctx.players[1]!;
    const offer = ctx.offered(huu);
    ctx.room.hold(huu, ctx.time());
    ctx.seconds(1);
    expect(ctx.sellers().find((s) => s.id === offer.sellerId)!.to).toBeUndefined();
    ctx.room.rejoin(huu, ctx.connection(1), ctx.time());
    ctx.run(2);
    expect(ctx.course()).toBe('souk');
    expect(ctx.room.haggle(huu, offer.sellerId, 'accept')).toBe('cannot_buy');
    expect(ctx.friend('huu').cash).toBe(5000);
    ctx.explore();
    expect(ctx.status('souk')).toBe('done');
  });
});

describe('a whole Monday by script', () => {
  const finish = async (ctx: Awaited<ReturnType<typeof setup>>) => {
    ctx.explore();
    expect(ctx.status('souk')).toBe('done');
    ctx.seconds(5.2);
    expect(ctx.course()).toBe('villa');
    ctx.endDay();
    return ctx.lastOf('daySummary');
  };

  test('with six friends', async () => {
    const ctx = await setup([...CHARACTER_IDS], { week: monday((w) => { for (const id of CHARACTER_IDS) w.friends[id].cash = 3000; }) });
    await ctx.toSouk();
    for (const id of ['nandan', 'alexander'] as const) {
      ctx.put(ctx.by(id), TAILOR.x, TAILOR.z);
      ctx.run(1);
      expect(ctx.room.outfit(ctx.by(id), PICK)).toBeNull();
    }
    const offer = ctx.offered();
    expect(ctx.room.haggle(ctx.admin, offer.sellerId, 'accept')).toBeNull();
    const summary = await finish(ctx);
    expect(summary.done.sort()).toEqual(['buggy', 'lunch', 'souk', 'tailor']);
    expect(summary.missed).toEqual([]);
  });

  test('with one friend, both buyers absent', async () => {
    const ctx = await setup(['rafael']);
    await ctx.toSouk();
    expect(ctx.status('tailor')).toBe('skipped');
    const summary = await finish(ctx);
    expect(summary.done.sort()).toEqual(['buggy', 'lunch', 'souk']);
    expect(summary.skipped).toEqual(['tailor']);
  });

  test('with one buyer who never sees the tailor: the souk waits, and both are missed at the end of the day', async () => {
    const ctx = await setup(['alexander']);
    await ctx.toSouk();
    ctx.explore();
    ctx.seconds(6);
    expect(ctx.course()).toBe('souk');
    expect(ctx.status('souk')).toBe('pending');
    expect(ctx.lastOf('storyState').goals.find((g) => g.id === 'souk')!.label).toContain('tailor');
    ctx.endDay();
    expect(ctx.lastOf('daySummary').missed.sort()).toEqual(['souk', 'tailor']);
  });

  test('the souk waits for every present buyer to buy or say no, then takes the group home', async () => {
    const ctx = await setup(['nandan', 'alexander', 'luiz']);
    await ctx.toSouk();
    const goal = () => ctx.lastOf('storyState').goals.find((g) => g.id === 'souk')!.label;
    expect(goal()).not.toContain('tailor');
    ctx.put(ctx.by('nandan'), TAILOR.x, TAILOR.z);
    ctx.run(1);
    expect(ctx.room.outfit(ctx.by('nandan'), PICK)).toBeNull();
    ctx.explore();
    ctx.seconds(1.5);
    expect(ctx.status('souk')).toBe('pending');
    expect(goal()).toContain('tailor');
    ctx.put(ctx.by('alexander'), TAILOR.x, TAILOR.z);
    ctx.run(1);
    expect(ctx.room.outfit(ctx.by('alexander'), null)).toBeNull();
    for (const [i, player] of ctx.players.entries()) ctx.put(player, -4, 33 + i * 0.7);
    ctx.seconds(1.5);
    expect(ctx.status('souk')).toBe('done');
    expect(goal()).not.toContain('tailor');
  });

  test('a buyer who leaves no longer holds the souk back', async () => {
    const ctx = await setup(['luiz', 'nandan']);
    await ctx.toSouk();
    ctx.explore();
    ctx.seconds(1.5);
    expect(ctx.status('souk')).toBe('pending');
    ctx.room.hold(ctx.by('nandan'), ctx.time());
    ctx.seconds(1.5);
    expect(ctx.status('souk')).toBe('done');
  });

  test('with a buyer who drops before deciding: the goal is skipped', async () => {
    const ctx = await setup(['luiz', 'nandan']);
    await ctx.toSouk();
    const [luiz, nandan] = ctx.players;
    ctx.room.hold(nandan!, ctx.time());
    ctx.run(2);
    for (const area of soukLayout.areas) {
      ctx.put(luiz!, centre(area.id).x, centre(area.id).z);
      ctx.seconds(0.2);
    }
    ctx.put(luiz!, -4, 35);
    ctx.seconds(5.5);
    expect(ctx.course()).toBe('villa');
    expect(ctx.status('tailor')).toBe('skipped');
  });

  test('with a fight in the souk', async () => {
    const ctx = await setup(['luiz', 'huu']);
    await ctx.toSouk();
    const offer = ctx.offered();
    ctx.room.haggle(ctx.admin, offer.sellerId, 'refuse');
    ctx.room.haggle(ctx.admin, offer.sellerId, 'refuse');
    ctx.seconds(3);
    expect(ctx.friend('luiz').health).toBeLessThan(100);
    // Up on a roof nobody can walk to, until they calm down.
    for (const [i, player] of ctx.players.entries()) ctx.room.debugWorld()!.teleportPlayer(player.playerId, vec3(-45 + i, 4.6, -35));
    ctx.seconds(HOSTILE_SECONDS + 10);
    expect(ctx.course()).toBe('souk');
    expect(ctx.sellers().filter((s) => s.hostile)).toEqual([]);
    const summary = await finish(ctx);
    expect(summary.done.sort()).toEqual(['buggy', 'lunch', 'souk']);
  });

  test('the client messages of a player go through the room', async () => {
    const ctx = await setup(['luiz']);
    await ctx.toSouk();
    ctx.run(1);
    expect(ctx.room.haggle(ctx.admin, 's0', 'refuse')).toBe('cannot_buy');
    ctx.room.pushInput(ctx.admin, { ...NEUTRAL_INPUT, seq: 1 });
    ctx.run(1);
  });
});
