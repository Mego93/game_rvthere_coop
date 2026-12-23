import RAPIER from '@dimforge/rapier3d-compat';
import { afterEach, beforeAll, describe, expect, test } from 'vitest';
import { ENEMY_KNIFE_DAMAGE, PLAYER_EYE_HEIGHT, TICK_RATE } from './constants';
import { getCourse } from './courses/index';
import { SOUK_LOOPS, SOUK_POSTS } from './courses/soukLayout';
import type { Enemies } from './enemies';
import { buildEnemyNav } from './enemyNav';
import { NEUTRAL_INPUT, parseServerMessage, type InputFields } from './protocol';
import { createSellers, type SellerSnapshot } from './sellers';
import {
  CROWD_WALKERS, HOSTILE_CROWD, HOSTILE_KO_SECONDS, HOSTILE_SECONDS, SELLERS_MAX_NEAR, SELLER_FOLLOW_MAX, SELLER_OFFER_DISTANCE, SELLER_OFFER_SECONDS, SELLER_PAUSE_SECONDS,
} from './story/constants';
import { createWorld, type World, type WorldEvent } from './world';

declare const console: { info(...args: unknown[]): void };
declare const performance: { now(): number };

beforeAll(async () => {
  await RAPIER.init();
});

const worlds: World[] = [];
afterEach(() => {
  for (const world of worlds.splice(0)) world.dispose();
});

const souk = getCourse('souk');
const nav = buildEnemyNav(souk);
const post = (id: string) => SOUK_POSTS.find((p) => p.id === id)!.pos;

function make(players = 1) {
  const world = createWorld(RAPIER, { courseId: 'souk', vehicleId: 'lodgy', story: true });
  worlds.push(world);
  const ids = Array.from({ length: players }, (_, i) => `p${i + 1}`);
  for (const id of ids) world.addPlayer(id);
  const events: WorldEvent[] = [];
  const run = (seconds: number, inputs: (tick: number) => Record<string, Partial<InputFields>> = () => ({})) => {
    for (let t = 0; t < Math.round(seconds * TICK_RATE); t++) {
      events.push(...world.step(new Map(Object.entries(inputs(t)).map(([id, fields]) => [id, { ...NEUTRAL_INPUT, ...fields }]))));
    }
  };
  // Steps until `done` or the time is up.
  const until = (seconds: number, done: () => boolean, inputs: (tick: number) => Record<string, Partial<InputFields>> = () => ({})) => {
    for (let t = 0; t < Math.round(seconds * TICK_RATE) && !done(); t++) run(1 / TICK_RATE, inputs);
    return done();
  };
  const sellers = () => world.snapshot().sellers!;
  const seller = (id: string) => sellers().find((s) => s.id === id)!;
  const player = (id: string) => world.snapshot().players.find((p) => p.playerId === id)!;
  const put = (id: string, x: number, z: number) => world.teleportPlayer(id, { x, y: 0.1, z });
  const of = (kind: WorldEvent['kind']) => events.filter((event) => event.kind === kind);
  // Everyone waits in the tailor's shop, where no seller comes.
  for (const [i, id] of ids.entries()) put(id, 18 + i, 34);
  run(0.5);
  return { world, ids, events, run, until, sellers, seller, player, put, of };
}

const apart = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const at = (s: SellerSnapshot, p: { x: number; z: number }) => apart(s, p);

describe('sellers and the crowd', () => {
  test('15 sellers stand at their stalls and 20 walkers walk their loops at walking pace, on the walk grid', () => {
    const { world, sellers, run } = make();
    const first = sellers();
    expect(first.filter((s) => s.id.startsWith('s'))).toHaveLength(SOUK_POSTS.length);
    expect(first.filter((s) => s.id.startsWith('w'))).toHaveLength(CROWD_WALKERS);
    for (const p of SOUK_POSTS) expect(at(first.find((s) => s.id === p.id)!, p.pos)).toBeLessThan(0.1);
    for (let i = 0; i < 20; i++) {
      const before = sellers();
      run(1);
      for (const now of sellers().filter((s) => s.id.startsWith('w'))) {
        const moved = apart(now, before.find((s) => s.id === now.id)!);
        expect(moved).toBeLessThanOrEqual(1.7);
        expect(moved).toBeGreaterThan(0.5);
        const node = nav.nodeAt({ x: now.x, y: now.y - 0.7, z: now.z });
        expect(node, `${now.id} at ${now.x},${now.z}`).toBeGreaterThanOrEqual(0);
        expect(apart(nav.position(node), now)).toBeLessThan(0.6);
      }
    }
    expect(SOUK_LOOPS.length).toBe(5);
    expect(world.snapshot().enemies).toBeUndefined();
  });

  test('a walker never pushes a player', () => {
    const { put, player, run, sellers } = make();
    put('p1', -13.5, -34.5);
    run(0.5);
    const stood = player('p1').pos;
    let near = Infinity;
    for (let i = 0; i < 1800; i++) {
      run(1 / TICK_RATE);
      near = Math.min(near, ...sellers().filter((s) => s.id.startsWith('w')).map((s) => at(s, stood)));
    }
    expect(near).toBeLessThan(1.5);
    expect(apart(player('p1').pos, stood)).toBeLessThan(0.02);
  });

  test('a seller walks up to a friend, stops 1.6 m away and offers once', () => {
    const { put, until, seller, of, player, run } = make();
    put('p1', -4, -34);
    expect(until(15, () => of('sellerOffer').length > 0)).toBe(true);
    expect(of('sellerOffer')[0]).toMatchObject({ sellerId: 's6', playerId: 'p1' });
    const s = seller('s6');
    expect(s.state).toBe('offer');
    expect(s.to).toBe('p1');
    expect(at(s, player('p1').pos)).toBeCloseTo(SELLER_OFFER_DISTANCE, 1);
    run(2);
    expect(of('sellerOffer')).toHaveLength(1);
    expect(at(seller('s6'), player('p1').pos)).toBeCloseTo(SELLER_OFFER_DISTANCE, 1);
  });

  test('nobody approaches a friend in the tailor\'s shop', () => {
    const { run, sellers } = make(3);
    run(20);
    expect(sellers().filter((s) => s.to !== undefined)).toEqual([]);
  });

  test('at most 3 approach the group and one a friend', () => {
    const { put, run, sellers, of } = make(6);
    for (const [i, p] of ['s6', 's7', 's8', 's9', 's12', 's3'].entries()) put(`p${i + 1}`, post(p).x + (p === 's3' || p === 's12' ? 1.5 : 0.5), post(p).z + 2.5);
    let most = 0;
    for (let i = 0; i < 25 * TICK_RATE; i++) {
      run(1 / TICK_RATE);
      const busy = sellers().filter((s) => s.to !== undefined);
      expect(new Set(busy.map((s) => s.to)).size).toBe(busy.length);
      most = Math.max(most, busy.length);
    }
    expect(most).toBe(SELLERS_MAX_NEAR);
    expect(of('sellerOffer').length).toBeGreaterThanOrEqual(3);
  });

  test('walking away ends it, he goes back, and no seller approaches that friend for 20 s', () => {
    const { put, until, seller, of, run, sellers } = make();
    put('p1', -4, -34);
    until(15, () => of('sellerOffer').length > 0);
    put('p1', 8, -34);
    run(0.1);
    expect(of('sellerGone')[0]).toMatchObject({ sellerId: 's6', playerId: 'p1' });
    expect(seller('s6').to).toBeUndefined();
    let free = 0;
    for (; free < 40 && !sellers().some((s) => s.to === 'p1'); free += 0.1) run(0.1);
    expect(free).toBeGreaterThanOrEqual(SELLER_PAUSE_SECONDS - 0.5);
    expect(free).toBeLessThan(SELLER_PAUSE_SECONDS + 2);
    expect(until(30, () => at(seller('s6'), post('s6')) < 0.1)).toBe(true);
    expect(seller('s6').state).toBe('stand');
  });

  test('he follows a friend who drifts off for at most 8 m, then gives up', () => {
    const { put, until, seller, of, player, run } = make();
    put('p1', -4, -34);
    until(15, () => of('sellerOffer').length > 0);
    const start = seller('s6');
    let z = -34;
    let x = player('p1').pos.x;
    let furthest = 0;
    for (let i = 0; i < 12 * TICK_RATE && of('sellerGone').length === 0; i++) {
      // Slower than the seller, so he keeps up.
      x += 1.2 / TICK_RATE;
      put('p1', x, z);
      run(1 / TICK_RATE);
      furthest = Math.max(furthest, at(seller('s6'), start));
    }
    expect(of('sellerGone')[0]).toMatchObject({ sellerId: 's6' });
    expect(furthest).toBeGreaterThan(SELLER_FOLLOW_MAX - 2);
    expect(furthest).toBeLessThanOrEqual(SELLER_FOLLOW_MAX + 0.1);
  });

  test('an offer nobody answers ends by itself, and a dismissed seller goes back without a word', () => {
    const first = make();
    first.put('p1', -4, -34);
    first.until(15, () => first.of('sellerOffer').length > 0);
    first.run(SELLER_OFFER_SECONDS + 0.2);
    expect(first.of('sellerGone')).toHaveLength(1);
    const second = make();
    second.put('p1', -4, -34);
    second.until(15, () => second.of('sellerOffer').length > 0);
    second.world.dismissSeller('s6');
    second.run(1);
    expect(second.of('sellerGone')).toHaveLength(0);
    expect(second.seller('s6').state).toBe('walk');
    expect(second.until(20, () => at(second.seller('s6'), post('s6')) < 0.1)).toBe(true);
  });

  const shootAt = (from: { x: number; y: number; z: number }, s: SellerSnapshot): Partial<InputFields> => ({
    fire: true,
    yaw: Math.atan2(-(s.x - from.x), -(s.z - from.z)),
    pitch: Math.atan2(s.y - (from.y + PLAYER_EYE_HEIGHT), Math.hypot(s.x - from.x, s.z - from.z)),
  });
  const hostiles = (list: SellerSnapshot[]) => list.filter((s) => s.hostile);

  test('a shot turns a seller and the two nearest walkers into knife enemies', () => {
    const { put, run, seller, sellers, player, of, until } = make();
    put('p1', post('s9').x, post('s9').z + 6);
    run(0.2);
    const near = sellers().filter((s) => s.id.startsWith('w')).sort((a, b) => at(a, seller('s9')) - at(b, seller('s9'))).slice(0, HOSTILE_CROWD).map((s) => s.id);
    run(1 / TICK_RATE, () => ({ p1: shootAt(player('p1').pos, seller('s9')) }));
    expect(of('shot')[0]).toMatchObject({ hit: true });
    expect(of('sellerHostile')[0]).toMatchObject({ sellerId: 's9', playerId: 'p1' });
    expect(hostiles(sellers()).map((s) => s.id).sort()).toEqual(['s9', ...near].sort());
    expect(until(15, () => of('stab').length > 0)).toBe(true);
    run(0.1);
    expect(player('p1').health).toBeLessThanOrEqual(100 - ENEMY_KNIFE_DAMAGE);
  });

  test('after 30 s without a victim they calm down and go back, whole again', () => {
    const { put, run, seller, sellers, world, until } = make();
    put('p1', 18, 34);
    expect(world.provokeSeller('s9', 'p1')).toBe(true);
    expect(world.provokeSeller('s9', 'p1')).toBe(false);
    run(HOSTILE_SECONDS - 1);
    expect(hostiles(sellers())).toHaveLength(1 + HOSTILE_CROWD);
    run(2);
    expect(hostiles(sellers())).toHaveLength(0);
    expect(until(60, () => at(seller('s9'), post('s9')) < 0.1)).toBe(true);
    expect(seller('s9').state).toBe('stand');
  });

  test('a knocked out fighter lies for a moment, then gets up calm', () => {
    const { put, run, seller, player, of, world, until } = make();
    put('p1', post('s9').x, post('s9').z + 7);
    run(0.2);
    expect(until(10, () => seller('s9').state === 'down', () => ({ p1: shootAt(player('p1').pos, seller('s9')) }))).toBe(true);
    expect(of('shot').filter((e) => e.killed)).toHaveLength(1);
    expect(seller('s9').hostile).toBeUndefined();
    run(HOSTILE_KO_SECONDS - 0.5);
    expect(seller('s9').state).toBe('down');
    run(1);
    expect(seller('s9').state).not.toBe('down');
    expect(until(60, () => at(seller('s9'), post('s9')) < 0.1)).toBe(true);
    expect(world.snapshot().enemies).toBeUndefined();
  });

  test('a restart from the checkpoint in a fight keeps the fighters and the world going', () => {
    const { world, put, run, sellers } = make();
    put('p1', 18, 34);
    world.provokeSeller('s9', 'p1');
    run(0.5);
    world.restartCheckpoint();
    expect(() => run(1)).not.toThrow();
    expect(hostiles(sellers())).toHaveLength(1 + HOSTILE_CROWD);
    run(HOSTILE_SECONDS);
    expect(hostiles(sellers())).toHaveLength(0);
  });

  test('a seller whose fighter is gone walks off', () => {
    const physics = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    let gone = false;
    const enemies = { add: () => 1, get: () => (gone ? null : { id: 1, x: post('s9').x, y: 0.7, z: post('s9').z, yaw: 0, state: 'run' as const }), drop: () => {} };
    const crowd = createSellers(RAPIER, physics, souk.market!, nav, enemies as unknown as Enemies, 1);
    crowd.provoke('s9', 'p1');
    crowd.step([]);
    gone = true;
    expect(() => crowd.step([])).not.toThrow();
    expect(crowd.snapshot().filter((s) => s.hostile)).toEqual([]);
    physics.free();
  });

  test('a fight ends the offer in progress and the walkers around it step aside', () => {
    const { put, until, of, world, run, sellers } = make();
    put('p1', -4, -34);
    until(15, () => of('sellerOffer').length > 0);
    until(60, () => sellers().some((s) => s.id.startsWith('w') && at(s, post('s7')) < 8 && at(s, post('s7')) > 3));
    world.provokeSeller('s6', 'p1');
    run(1 / TICK_RATE);
    expect(of('sellerGone')[0]).toMatchObject({ sellerId: 's6', playerId: 'p1' });
    let aside = false;
    for (let i = 0; i < 10 * TICK_RATE && !aside; i++) {
      run(1 / TICK_RATE);
      aside = sellers().some((s) => s.state === 'aside' && !s.hostile);
    }
    expect(aside).toBe(true);
    expect(sellers().filter((s) => s.to !== undefined && !s.hostile)).toEqual([]);
  });

  test('the same steps give the same crowd', () => {
    const play = () => {
      const { put, run, sellers } = make(2);
      put('p1', -4, -34);
      put('p2', 36, -30);
      run(20);
      return JSON.stringify(sellers());
    };
    expect(play()).toBe(play());
  });

  test('the snapshot stays under the limit, sellers add at most 2.6 KB, and the client accepts it', () => {
    const { world, put, run } = make(6);
    for (let i = 1; i <= 6; i++) put(`p${i}`, -8 + 3 * i, -34);
    run(8);
    world.provokeSeller('s6', 'p1');
    run(1);
    const snapshot = world.snapshot();
    const size = (s: object) => JSON.stringify({ type: 'snapshot', ackSeq: 0, full: true, ...s }).length;
    const { sellers: _sellers, ...without } = snapshot;
    console.info(`souk full snapshot: ${size(snapshot)} bytes, sellers add ${size(snapshot) - size(without)}`);
    expect(size(snapshot)).toBeLessThan(32_000);
    expect(size(snapshot) - size(without)).toBeLessThanOrEqual(2600);
    expect(parseServerMessage(JSON.stringify({ type: 'snapshot', ackSeq: 0, full: true, ...snapshot }))).not.toBeNull();
    expect(parseServerMessage(JSON.stringify({ type: 'snapshot', ackSeq: 0, full: true, ...snapshot, sellers: [{ id: 's0', x: null }] }))).toBeNull();
  });

  test('sellers cost at most 1 ms a tick with six players, a fight included', () => {
    const measure = (market: boolean) => {
      const { market: _market, ...bare } = souk;
      const world = createWorld(RAPIER, { courseId: 'souk', vehicleId: 'lodgy', story: true }, market ? souk : bare);
      worlds.push(world);
      for (let i = 1; i <= 6; i++) world.addPlayer(`p${i}`);
      for (const [i, p] of ['s0', 's6', 's7', 's9', 's12', 's3'].entries()) world.teleportPlayer(`p${i + 1}`, { x: post(p).x + 1.5, y: 0.1, z: post(p).z + 2 });
      for (let t = 0; t < 120; t++) world.step(new Map());
      const ticks = 2400;
      const from = performance.now();
      let worst = 0;
      for (let t = 0; t < ticks; t++) {
        if (t === 600) world.provokeSeller('s6', 'p2');
        if (t === 700) world.provokeSeller('s9', 'p4');
        const before = performance.now();
        world.step(new Map());
        worst = Math.max(worst, performance.now() - before);
      }
      return { mean: (performance.now() - from) / ticks, worst };
    };
    const without = measure(false);
    const withSellers = measure(true);
    console.info(`souk tick with 6 players: ${withSellers.mean.toFixed(3)} ms (worst ${withSellers.worst.toFixed(1)}), without sellers ${without.mean.toFixed(3)} ms (worst ${without.worst.toFixed(1)})`);
    expect(withSellers.mean - without.mean).toBeLessThanOrEqual(1);
  });
});
