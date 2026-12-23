import { mulberry32 } from './ambient';
import { ENEMY_HALF, ENEMY_HEALTH, TICK_DT, TICK_RATE } from './constants';
import { insideBox } from './checkpoints';
import type { Market } from './course';
import type { Enemies, EnemySnapshot, EnemyTarget } from './enemies';
import type { EnemyNav, NavField } from './enemyNav';
import { GROUP_ENEMY, GROUP_GROUND, GROUP_WORLD, groups } from './groups';
import type { Vec3 } from './math';
import type { Rapier, RapierWorld, RigidBody } from './rapier';
import {
  CROWD_ASIDE_DISTANCE, CROWD_ASIDE_RANGE, CROWD_SPEED, CROWD_SPEED_SPREAD, CROWD_WALKERS, HOSTILE_CROWD, HOSTILE_KO_SECONDS, HOSTILE_SECONDS, SELLERS_MAX_NEAR, SELLER_FIRST_SECONDS, SELLER_FOLLOW_MAX,
  SELLER_LOSE_RANGE, SELLER_NOTICE_RANGE, SELLER_OFFER_DISTANCE, SELLER_OFFER_SECONDS, SELLER_PAUSE_SECONDS, SELLER_WALK_SPEED,
} from './story/constants';

// Sellers ids start with 's' (their post's), walkers with 'w'.
export const SELLER_STATES = ['stand', 'walk', 'offer', 'aside', 'idle', 'run', 'attack', 'slip', 'down'] as const;
export type SellerState = (typeof SELLER_STATES)[number];

export interface SellerSnapshot {
  id: string;
  // The centre of the body, as an enemy's.
  x: number;
  y: number;
  z: number;
  yaw: number;
  // 'idle', 'run', 'attack', 'slip' and 'down' are a knife enemy's.
  state: SellerState;
  // The friend being approached or offered to.
  to?: string;
  hostile?: true;
}

export interface SellerEvent {
  // 'sellerGone': an offer ended without the server's word (the friend left, he gave up, or he turned hostile).
  kind: 'sellerOffer' | 'sellerGone' | 'sellerHostile';
  sellerId: string;
  playerId?: string;
  pos: Vec3;
}

export interface Sellers {
  // Moves everyone; call before the physics step and before the enemies'.
  step(targets: readonly EnemyTarget[]): SellerEvent[];
  // The fighter with this enemy id stabbed somebody.
  stabbed(enemyId: number): void;
  // A shot at a calm seller turns him hostile; false when no calm seller owns this collider.
  damage(colliderHandle: number, amount: number, by: string): SellerEvent[] | null;
  // A seller turns hostile with the two nearest walkers; null when there is no such calm seller.
  provoke(sellerId: string, by: string, health?: number): SellerEvent[] | null;
  // The offer is over (sold or refused): he goes back to his stall.
  dismiss(sellerId: string): void;
  snapshot(): SellerSnapshot[];
}

type Mode = 'post' | 'loop' | 'approach' | 'offer' | 'return' | 'fight' | 'ko';

interface Person {
  id: string;
  walker: boolean;
  // Feet.
  x: number;
  y: number;
  z: number;
  yaw: number;
  mode: Mode;
  moving: boolean;
  body: RigidBody | null;
  handle: number | null;
  // The seller's post, or the walker's loop and the m walked along it.
  post: number;
  loop: number;
  along: number;
  speed: number;
  // m stepped off the loop, and to which side.
  aside: number;
  asideX: number;
  asideZ: number;
  to: string | null;
  seenX: number;
  seenZ: number;
  walked: number;
  ticks: number;
  // The points still to walk back through; null until they are found.
  path: Vec3[] | null;
  enemy: number | null;
  calmAt: number;
}

const HALF_HEIGHT = ENEMY_HALF.y;
// The ground is looked for from this far over the feet, so a stair step is found and a roof is not.
const PROBE_UP = 0.45;
const PROBE_LENGTH = 3;
// A walker waits while a friend stands this close ahead.
const WAIT_RANGE = 0.9;
const RETURN_REACH = 500;

const round = (v: number): number => Math.round(v * 100) / 100;
const flat = (ax: number, az: number, bx: number, bz: number): number => Math.hypot(ax - bx, az - bz);
const yawTo = (dx: number, dz: number): number => Math.atan2(-dx, -dz);
const ticksOf = (seconds: number): number => Math.round(seconds * TICK_RATE);

export function createSellers(rapier: Rapier, physics: RapierWorld, market: Market, nav: EnemyNav, enemies: Enemies, seed: number): Sellers {
  const rand = mulberry32(seed);
  let tick = 0;
  let scratch: NavField | undefined;
  // The tick a seller may next approach each friend.
  const paused = new Map<string, number>();
  let queued: SellerEvent[] = [];

  const loops = market.loops.map((points) => {
    const lengths = points.map(([x, z], i) => flat(x, z, points[(i + 1) % points.length]![0], points[(i + 1) % points.length]![1]));
    return { points, lengths, total: lengths.reduce((sum, v) => sum + v, 0) };
  });

  const pointOn = (loop: number, along: number): { x: number; z: number; dx: number; dz: number } => {
    const { points, lengths, total } = loops[loop]!;
    let left = ((along % total) + total) % total;
    let i = 0;
    while (left > lengths[i]! && i < lengths.length - 1) left -= lengths[i++]!;
    const [ax, az] = points[i]!;
    const [bx, bz] = points[(i + 1) % points.length]!;
    const t = lengths[i]! > 0 ? left / lengths[i]! : 0;
    const dx = (bx - ax) / (lengths[i] || 1);
    const dz = (bz - az) / (lengths[i] || 1);
    return { x: ax + (bx - ax) * t, z: az + (bz - az) * t, dx, dz };
  };

  const floorAt = (x: number, z: number, around: number): number => {
    const fromY = around + PROBE_UP;
    const hit = physics.castRay(new rapier.Ray({ x, y: fromY, z }, { x: 0, y: -1, z: 0 }), PROBE_LENGTH, true, undefined, groups(GROUP_WORLD, GROUP_GROUND));
    return hit ? fromY - hit.timeOfImpact : around;
  };

  // Calm sellers can be shot; they are in the enemies' group, so players walk through them.
  const embody = (p: Person) => {
    p.body = physics.createRigidBody(rapier.RigidBodyDesc.kinematicPositionBased().setTranslation(p.x, p.y + HALF_HEIGHT, p.z));
    p.handle = physics.createCollider(rapier.ColliderDesc.cuboid(ENEMY_HALF.x, ENEMY_HALF.y, ENEMY_HALF.z).setCollisionGroups(groups(GROUP_ENEMY, GROUP_WORLD)), p.body).handle;
  };
  const disembody = (p: Person) => {
    if (p.body) physics.removeRigidBody(p.body);
    p.body = null;
    p.handle = null;
  };

  const blank = (id: string, walker: boolean): Person => ({
    id, walker, x: 0, y: 0, z: 0, yaw: 0, mode: walker ? 'loop' : 'post', moving: false, body: null, handle: null, post: 0, loop: 0, along: 0, speed: SELLER_WALK_SPEED,
    aside: 0, asideX: 0, asideZ: 0, to: null, seenX: 0, seenZ: 0, walked: 0, ticks: 0, path: null, enemy: null, calmAt: 0,
  });

  const sellers: Person[] = market.posts.map((post, i) => {
    const p = { ...blank(post.id, false), x: post.pos.x, y: post.pos.y, z: post.pos.z, yaw: post.yaw, post: i };
    p.y = floorAt(p.x, p.z, p.y);
    embody(p);
    return p;
  });
  const perLoop = Math.ceil(CROWD_WALKERS / loops.length);
  const walkers: Person[] = Array.from({ length: CROWD_WALKERS }, (_, i) => {
    const loop = i % loops.length;
    const along = (Math.floor(i / loops.length) / perLoop) * loops[loop]!.total + rand() * 3;
    const at = pointOn(loop, along);
    return { ...blank(`w${i}`, true), loop, along, speed: CROWD_SPEED + rand() * CROWD_SPEED_SPREAD, x: at.x, z: at.z, y: floorAt(at.x, at.z, 0), yaw: yawTo(at.dx, at.dz) };
  });
  const everyone = [...sellers, ...walkers];

  const move = (p: Person, x: number, z: number) => {
    const dx = x - p.x;
    const dz = z - p.z;
    if (Math.hypot(dx, dz) > 1e-9) {
      p.yaw = yawTo(dx, dz);
      p.moving = true;
    }
    p.x = x;
    p.z = z;
    p.y = floorAt(x, z, p.y);
    p.body?.setNextKinematicTranslation({ x: p.x, y: p.y + HALF_HEIGHT, z: p.z });
  };

  // Up to `step` m straight towards a point; returns the m walked.
  const towards = (p: Person, x: number, z: number, step: number): number => {
    const d = flat(p.x, p.z, x, z);
    const length = Math.min(step, d);
    if (length > 1e-9) move(p, p.x + ((x - p.x) / d) * length, p.z + ((z - p.z) / d) * length);
    return length;
  };

  // Where a person goes back to.
  const home = (p: Person): Vec3 => {
    if (!p.walker) return market.posts[p.post]!.pos;
    const at = pointOn(p.loop, p.along);
    return { x: at.x, y: floorAt(at.x, at.z, p.y), z: at.z };
  };

  // The corners of the shortest walk to `to`, or just `to` when the grid has none.
  const route = (from: Vec3, to: Vec3): Vec3[] => {
    const field = nav.field(to, RETURN_REACH, scratch);
    if (!field) return [to];
    scratch = field;
    const out: Vec3[] = [];
    let anchor = from;
    let last: Vec3 | null = null;
    let at = from;
    for (let i = 0; i < nav.nodes; i++) {
      const next = nav.next(field, at);
      if (!next) break;
      at = { x: next.x, y: next.y, z: next.z };
      if (last && !nav.clearLine(anchor, at)) {
        out.push(last);
        anchor = last;
      }
      last = at;
      if (next.distance <= 1e-9 || nav.nodeAt(at) === field.source) break;
    }
    if (last && !nav.clearLine(anchor, to)) out.push(last);
    out.push(to);
    return out;
  };

  const goBack = (p: Person) => {
    p.mode = 'return';
    p.to = null;
    p.path = null;
    p.aside = 0;
  };

  const endApproach = (p: Person, events: SellerEvent[]) => {
    const playerId = p.to!;
    if (p.mode === 'offer') events.push({ kind: 'sellerGone', sellerId: p.id, playerId, pos: { x: p.x, y: p.y, z: p.z } });
    paused.set(playerId, tick + ticksOf(SELLER_PAUSE_SECONDS));
    goBack(p);
  };

  const approach = (p: Person, target: EnemyTarget | undefined, events: SellerEvent[]) => {
    if (!target) return endApproach(p, events);
    const feet = target.feet;
    const d = flat(p.x, p.z, feet.x, feet.z);
    const offering = p.mode === 'offer';
    if (offering && (d > SELLER_LOSE_RANGE || ++p.ticks >= ticksOf(SELLER_OFFER_SECONDS))) return endApproach(p, events);
    const clear = nav.clearLine({ x: p.x, y: p.y, z: p.z }, feet);
    if (clear) {
      p.seenX = feet.x;
      p.seenZ = feet.z;
    }
    if (d > SELLER_OFFER_DISTANCE + (offering ? 0.1 : 0.02) || !clear) {
      const step = Math.min(SELLER_WALK_SPEED * TICK_DT, clear ? d - SELLER_OFFER_DISTANCE : Infinity, SELLER_FOLLOW_MAX - p.walked);
      // Round a corner he walks to where the friend was last seen.
      const walked = step > 1e-9 ? towards(p, p.seenX, p.seenZ, step) : 0;
      p.walked += walked;
      if (p.walked >= SELLER_FOLLOW_MAX - 1e-6 || walked <= 1e-9) return endApproach(p, events);
      return;
    }
    p.yaw = yawTo(feet.x - p.x, feet.z - p.z);
    if (offering) return;
    p.mode = 'offer';
    p.walked = 0;
    p.ticks = 0;
    events.push({ kind: 'sellerOffer', sellerId: p.id, playerId: target.id, pos: { x: p.x, y: p.y, z: p.z } });
  };

  const fighting = () => everyone.filter((p) => p.mode === 'fight');
  const nearFight = (x: number, z: number, fighters: readonly Person[]) => fighters.some((f) => flat(f.x, f.z, x, z) <= CROWD_ASIDE_RANGE);

  // Each friend free of sellers may get the nearest one who sees them.
  const assign = (targets: readonly EnemyTarget[], fighters: readonly Person[]) => {
    let busy = sellers.filter((p) => p.to !== null).length;
    for (const target of targets) {
      let from = paused.get(target.id);
      if (from === undefined) {
        from = tick + ticksOf(SELLER_FIRST_SECONDS * (1 + rand()));
        paused.set(target.id, from);
      }
      if (busy >= SELLERS_MAX_NEAR || tick < from || sellers.some((p) => p.to === target.id)) continue;
      if (market.quiet.some((box) => insideBox(target.feet, box)) || nearFight(target.feet.x, target.feet.z, fighters)) continue;
      let best: Person | null = null;
      let bestDistance: number = SELLER_NOTICE_RANGE;
      for (const p of sellers) {
        if (p.mode !== 'post') continue;
        const d = flat(p.x, p.z, target.feet.x, target.feet.z);
        if (d <= bestDistance && nav.clearLine({ x: p.x, y: p.y, z: p.z }, target.feet)) {
          best = p;
          bestDistance = d;
        }
      }
      if (!best) continue;
      best.mode = 'approach';
      best.to = target.id;
      best.walked = 0;
      best.seenX = target.feet.x;
      best.seenZ = target.feet.z;
      busy += 1;
    }
  };

  const stroll = (p: Person, targets: readonly EnemyTarget[], fighters: readonly Person[]) => {
    const at = pointOn(p.loop, p.along);
    if (nearFight(p.x, p.z, fighters)) {
      if (p.aside === 0) {
        // To whichever side of the way is open.
        const from = { x: p.x, y: p.y, z: p.z };
        const open = [1, -1].find((side) => nav.clearLine(from, { x: at.x - at.dz * side * CROWD_ASIDE_DISTANCE, y: p.y, z: at.z + at.dx * side * CROWD_ASIDE_DISTANCE }));
        p.asideX = -at.dz * (open ?? 0);
        p.asideZ = at.dx * (open ?? 0);
      }
      p.aside = Math.min(CROWD_ASIDE_DISTANCE, p.aside + p.speed * TICK_DT);
    } else if (p.aside > 0) p.aside = Math.max(0, p.aside - p.speed * TICK_DT);
    else if (!targets.some((t) => flat(t.feet.x, t.feet.z, p.x, p.z) < WAIT_RANGE && (t.feet.x - p.x) * at.dx + (t.feet.z - p.z) * at.dz > 0)) p.along += p.speed * TICK_DT;
    else return;
    const next = pointOn(p.loop, p.along);
    move(p, next.x + p.asideX * p.aside, next.z + p.asideZ * p.aside);
    // Waiting aside, he looks along the way again.
    if (!p.moving) p.yaw = yawTo(next.dx, next.dz);
  };

  const fight = (p: Person, events: SellerEvent[]) => {
    if (p.mode === 'approach' || p.mode === 'offer') endApproach(p, events);
    disembody(p);
    p.mode = 'fight';
    p.to = null;
    p.path = null;
    p.aside = 0;
    p.calmAt = tick + ticksOf(HOSTILE_SECONDS);
  };

  const calm = (p: Person) => {
    enemies.drop(p.enemy!);
    p.enemy = null;
    if (!p.walker) embody(p);
    goBack(p);
  };

  // Where the enemies have taken a fighter.
  const follow = (p: Person, body: EnemySnapshot) => {
    p.x = body.x;
    p.y = body.y - HALF_HEIGHT;
    p.z = body.z;
    p.yaw = body.yaw;
  };

  const provoke = (sellerId: string, by: string, health: number = ENEMY_HEALTH): SellerEvent[] | null => {
    const seller = sellers.find((p) => p.id === sellerId);
    if (!seller || seller.mode === 'fight' || seller.mode === 'ko') return null;
    const events: SellerEvent[] = [];
    const crowd = walkers
      .filter((p) => p.mode !== 'fight' && p.mode !== 'ko')
      .sort((a, b) => flat(a.x, a.z, seller.x, seller.z) - flat(b.x, b.z, seller.x, seller.z))
      .slice(0, HOSTILE_CROWD);
    for (const p of [seller, ...crowd]) {
      fight(p, events);
      p.enemy = enemies.add({ x: p.x, y: p.y, z: p.z }, p.yaw, p === seller ? health : ENEMY_HEALTH);
    }
    events.push({ kind: 'sellerHostile', sellerId, playerId: by, pos: { x: seller.x, y: seller.y, z: seller.z } });
    return events;
  };

  return {
    step(targets) {
      tick += 1;
      const events = queued;
      queued = [];
      for (const p of everyone) p.moving = false;
      const fighters = fighting();
      // One walk home is worked out per tick.
      let planned = false;
      for (const p of everyone) {
        switch (p.mode) {
          case 'approach':
          case 'offer':
            if (nearFight(p.x, p.z, fighters)) endApproach(p, events);
            else approach(p, targets.find((t) => t.id === p.to), events);
            break;
          case 'loop':
            stroll(p, targets, fighters);
            break;
          case 'return': {
            if (p.path === null) {
              if (planned) break;
              planned = true;
              p.path = route({ x: p.x, y: p.y, z: p.z }, home(p));
            }
            const next = p.path[0]!;
            towards(p, next.x, next.z, SELLER_WALK_SPEED * TICK_DT);
            if (flat(p.x, p.z, next.x, next.z) > 1e-3) break;
            p.path.shift();
            if (p.path.length > 0) break;
            p.mode = p.walker ? 'loop' : 'post';
            p.path = null;
            if (!p.walker) p.yaw = market.posts[p.post]!.yaw;
            break;
          }
          case 'fight': {
            const body = enemies.get(p.enemy!);
            // His fighter was taken away: he walks off.
            if (!body) {
              calm(p);
              break;
            }
            follow(p, body);
            const { state } = body;
            if (state === 'down' || state === 'dead') {
              p.mode = 'ko';
              p.calmAt = tick + ticksOf(HOSTILE_KO_SECONDS);
            } else if (tick >= p.calmAt) calm(p);
            break;
          }
          case 'ko':
            if (tick >= p.calmAt) calm(p);
            break;
          case 'post':
            break;
        }
      }
      assign(targets, fighters);
      return events;
    },
    stabbed(enemyId) {
      const p = everyone.find((entry) => entry.enemy === enemyId);
      if (p) p.calmAt = tick + ticksOf(HOSTILE_SECONDS);
    },
    damage(colliderHandle, amount, by) {
      const p = sellers.find((entry) => entry.handle === colliderHandle);
      return p ? provoke(p.id, by, ENEMY_HEALTH - amount) : null;
    },
    provoke,
    dismiss(sellerId) {
      const p = sellers.find((entry) => entry.id === sellerId);
      if (!p || (p.mode !== 'approach' && p.mode !== 'offer')) return;
      paused.set(p.to!, tick + ticksOf(SELLER_PAUSE_SECONDS));
      goBack(p);
    },
    snapshot: () =>
      everyone.map((p) => {
        const body = p.enemy === null ? null : enemies.get(p.enemy);
        const state: SellerState = body
          ? body.state === 'dead' ? 'down' : body.state
          : p.mode === 'offer' ? 'offer' : p.aside > 0 ? 'aside' : p.moving ? 'walk' : 'stand';
        return {
          id: p.id,
          x: round(body?.x ?? p.x),
          y: round(body?.y ?? p.y + HALF_HEIGHT),
          z: round(body?.z ?? p.z),
          yaw: round(body?.yaw ?? p.yaw),
          state,
          ...(p.to !== null ? { to: p.to } : {}),
          ...(p.mode === 'fight' ? { hostile: true as const } : {}),
        };
      }),
  };
}
