import { mulberry32 } from './ambient';
import {
  AMBIENT_REARM_CLEAR,
  ANIMAL_HIT_MARGIN,
  ANIMAL_PROBE_LENGTH,
  ANIMAL_PROBE_UP,
  ENEMY_DESPAWN_BEHIND,
  ENEMY_EDGE_OFFSET,
  ENEMY_HALF,
  ENEMY_HEALTH,
  ENEMY_JITTER,
  ENEMY_KNIFE_COOLDOWN,
  ENEMY_KNIFE_RANGE,
  ENEMY_KNIFE_REACH_Y,
  ENEMY_KNOCK_SPEED,
  ENEMY_MAX_ALIVE,
  ENEMY_NAV_FIELD_MOVE,
  ENEMY_NAV_FIELD_MOVE_SHARE,
  ENEMY_NAV_FIELD_SECONDS,
  ENEMY_NAV_TURN_RATE,
  ENEMY_PACE_CALM_ALIVE,
  ENEMY_PACE_CALM_SECONDS,
  ENEMY_PACE_FIELD_MOVE,
  ENEMY_PACE_IDLE_SECONDS,
  ENEMY_PACE_SMALL_CALM_SECONDS,
  ENEMY_PACE_SMALL_FIRST_SECONDS,
  ENEMY_PACE_SMALL_GROUP,
  ENEMY_PACE_GAP_SECONDS,
  ENEMY_PACE_MIN,
  ENEMY_PACE_RANGE,
  ENEMY_PACE_REMOVE,
  ENEMY_PACE_SIGHT,
  ENEMY_REMOVE_AFTER,
  ENEMY_RUN_SPEED,
  ENEMY_SIGHT,
  ENEMY_SLIP_CHANCE,
  ENEMY_SLIP_SECONDS,
  ENEMY_SPACING,
  ENEMY_SPAWN_AHEAD,
  PLAYER_EYE_HEIGHT,
  PLAYER_HEIGHT,
  PLAYER_STEP_HEIGHT,
  ROAD_WIDTH,
  TICK_DT,
  TICK_RATE,
  type Surface,
} from './constants';
import type { EnemyNav, NavField } from './enemyNav';
import { GROUP_ENEMY, GROUP_GROUND, GROUP_STATIC, GROUP_WORLD, groups } from './groups';
import type { Quat, Vec3 } from './math';
import type { Rapier, RapierWorld, RigidBody } from './rapier';
import { createRouteIndex, type RouteIndex } from './routeAlong';

export type EnemyState = 'idle' | 'run' | 'attack' | 'slip' | 'down' | 'dead';

export interface EnemyEvent {
  id: number;
  along: number;
  side: -1 | 1;
  // Where it spawns, instead of beside the route.
  // `y` is the floor it spawns on, where there is one over another.
  at?: { x: number; z: number; y?: number };
}

export interface EnemySnapshot {
  id: number;
  // The centre of the hit box, as an animal's.
  x: number;
  y: number;
  z: number;
  yaw: number;
  state: EnemyState;
}

// A player an enemy may run at: on foot, standing or crouched, not downed or flying.
export interface EnemyTarget {
  id: string;
  feet: Vec3;
}

export interface Stab {
  playerId: string;
  pos: Vec3;
  // The enemy that did it.
  by: number;
}

// Events every ENEMY_SPACING / density m of route, half as far apart from `denseFrom` on; sorted by `along`.
export function planEnemies(seed: number, routeLength: number, denseFrom: number | null, density = 1): EnemyEvent[] {
  const rand = mulberry32(seed);
  const events: EnemyEvent[] = [];
  const spacing = ENEMY_SPACING / density;
  let at = spacing / 2;
  while (at < routeLength) {
    const along = Math.min(routeLength, Math.max(0, at + (rand() * 2 - 1) * ENEMY_JITTER));
    const side: -1 | 1 = rand() < 0.5 ? -1 : 1;
    events.push({ id: events.length, along, side });
    at += denseFrom !== null && at >= denseFrom ? spacing / 2 : spacing;
  }
  return events.sort((a, b) => a.along - b.along).map((e, id) => ({ ...e, id }));
}

interface Entry {
  id: number;
  eventId: number;
  body: RigidBody;
  collider: ReturnType<RapierWorld['createCollider']> | null;
  x: number;
  y: number;
  z: number;
  yaw: number;
  vx: number;
  vz: number;
  health: number;
  state: EnemyState;
  knife: number;
  slip: number;
  // Seconds left before a downed or dead enemy is removed.
  linger: number;
  // Seconds it has stood idle, on a paced course.
  stood: number;
  slickDone: boolean;
  hint: number | undefined;
  // The direction it runs in on a walk grid, which turns smoothly.
  heading: number | undefined;
}

// A friend's distance field and where and when it was built.
interface Friend {
  field: NavField | null;
  x: number;
  y: number;
  z: number;
  tick: number;
}

// Feet this far under a node's floor or over it find the ground there.
const NAV_PROBE_UP = 0.45;
// Nodes of the way looked ahead for the furthest one in a straight line.
const NAV_LOOK_AHEAD = 6;

export interface Enemies {
  // Spawns, moves and removes; returns the stabs of this tick. Call before the physics step.
  step(vehiclePos: Vec3, targets: readonly EnemyTarget[]): Stab[];
  // Live enemies the vehicle's chassis box meets while it moves faster than ENEMY_KNOCK_SPEED; each is knocked down, once. Returns the count.
  knocks(chassis: { pos: Vec3; rot: Quat; half: Vec3 }, vehicleSpeed: number): number;
  // Takes health from the live enemy that owns this collider; false when none does.
  damage(colliderHandle: number, amount: number, onKill?: () => void): boolean;
  // Removes every enemy; events ahead of the spawn window fire again.
  rearm(vehiclePos: Vec3): void;
  // Absent (undefined) when none are alive.
  snapshot(): EnemySnapshot[] | undefined;
  // An enemy of another's keeping (a hostile seller): it fights like the rest, but is never removed by itself and is not in the snapshot.
  add(feet: Vec3, yaw: number, health: number): number;
  get(id: number): EnemySnapshot | null;
  drop(id: number): void;
}

// The event id of an enemy no event of the plan made.
const KEPT = -1;

const round = (v: number): number => Math.round(v * 100) / 100;

export function createEnemies(
  rapier: Rapier,
  physics: RapierWorld,
  route: readonly (readonly [number, number])[],
  plan: readonly EnemyEvent[],
  seed: number,
  surfaceOf: (colliderHandle: number) => Surface | null,
  nav: EnemyNav | null = null,
  // Events fire by where the friends are and not by the route; only with a walk grid.
  paced = false,
  // The road's height at a route distance, to cast the spawn ray from above a climb.
  roadHeight?: (along: number) => number,
): Enemies {
  const index: RouteIndex = createRouteIndex(route);
  const rand = mulberry32(seed);
  const fired = plan.map(() => false);
  const entries = new Map<number, Entry>();
  const byHandle = new Map<number, number>();
  const queryGroups = groups(GROUP_WORLD, GROUP_ENEMY);
  let nextId = 1;
  let vehicleHint: number | undefined;
  let probe: { half: Vec3; shape: InstanceType<Rapier['Cuboid']> } | null = null;

  const remove = (entry: Entry) => {
    if (entry.collider) byHandle.delete(entry.collider.handle);
    physics.removeRigidBody(entry.body);
    entries.delete(entry.id);
  };

  // The ground below (x, z) and its surface, by one ray; `fallback` where the ray finds none.
  const groundAt = (x: number, z: number, aroundY: number, fallback: number, up = ANIMAL_PROBE_UP): { y: number; surface: Surface | null } => {
    const fromY = aroundY + up;
    const hit = physics.castRay(new rapier.Ray({ x, y: fromY, z }, { x: 0, y: -1, z: 0 }), ANIMAL_PROBE_LENGTH, true, undefined, groups(GROUP_WORLD, GROUP_GROUND));
    return hit ? { y: fromY - hit.timeOfImpact, surface: surfaceOf(hit.collider.handle) } : { y: fallback, surface: null };
  };

  // A downed or dead enemy is out of every query but stays in view until it is removed.
  const lieDown = (entry: Entry, state: 'down' | 'dead') => {
    entry.state = state;
    entry.vx = 0;
    entry.vz = 0;
    entry.linger = ENEMY_REMOVE_AFTER;
    if (entry.collider) {
      byHandle.delete(entry.collider.handle);
      physics.removeCollider(entry.collider, false);
      entry.collider = null;
    }
  };

  const spawn = (event: EnemyEvent, vehicleY: number) => {
    const at = index.pointAt(event.along);
    // The right of the travel direction is (-tz, tx).
    const lateral = event.side * (ROAD_WIDTH / 2 + ENEMY_EDGE_OFFSET);
    const x = event.at?.x ?? at.x - at.tz * lateral;
    const z = event.at?.z ?? at.z + at.tx * lateral;
    const floor = event.at?.y;
    const above = Math.max(vehicleY, roadHeight?.(event.along) ?? vehicleY);
    const y = (floor === undefined ? groundAt(x, z, above, vehicleY - 1) : groundAt(x, z, floor, floor, NAV_PROBE_UP)).y + ENEMY_HALF.y;
    place(event.id, x, y, z, 0, ENEMY_HEALTH);
  };

  const place = (eventId: number, x: number, y: number, z: number, yaw: number, health: number): Entry => {
    const body = physics.createRigidBody(rapier.RigidBodyDesc.kinematicPositionBased().setTranslation(x, y, z));
    const collider = physics.createCollider(rapier.ColliderDesc.cuboid(ENEMY_HALF.x, ENEMY_HALF.y, ENEMY_HALF.z).setCollisionGroups(groups(GROUP_ENEMY, GROUP_WORLD)), body);
    const entry: Entry = {
      id: nextId++,
      eventId,
      body,
      collider,
      x,
      y,
      z,
      yaw,
      vx: 0,
      vz: 0,
      health,
      state: 'idle',
      knife: 0,
      slip: 0,
      linger: 0,
      stood: 0,
      slickDone: false,
      hint: undefined,
      heading: undefined,
    };
    entries.set(entry.id, entry);
    byHandle.set(collider.handle, entry.id);
    return entry;
  };

  const think = (entry: Entry, targets: readonly EnemyTarget[], stabs: Stab[]) => {
    entry.knife = Math.max(0, entry.knife - TICK_DT);
    let best: EnemyTarget | null = null;
    let bestDistance = ENEMY_SIGHT;
    for (const t of targets) {
      const d = Math.hypot(t.feet.x - entry.x, t.feet.z - entry.z);
      if (d <= bestDistance) {
        best = t;
        bestDistance = d;
      }
    }
    entry.vx = 0;
    entry.vz = 0;
    if (!best) {
      entry.state = 'idle';
      return;
    }
    const dx = best.feet.x - entry.x;
    const dz = best.feet.z - entry.z;
    entry.yaw = Math.atan2(-dx, -dz);
    const feetY = entry.y - ENEMY_HALF.y;
    if (bestDistance <= ENEMY_KNIFE_RANGE && Math.abs(best.feet.y - feetY) <= ENEMY_KNIFE_REACH_Y) {
      entry.state = 'attack';
      if (entry.knife <= 1e-9) {
        entry.knife = ENEMY_KNIFE_COOLDOWN;
        stabs.push({ playerId: best.id, pos: { x: entry.x, y: entry.y, z: entry.z }, by: entry.id });
      }
      return;
    }
    // Slipping: certain the first time on mud or dirt, else a chance per second.
    const here = groundAt(entry.x, entry.z, entry.y, feetY);
    const slick = here.surface === 'mud' || here.surface === 'dirt';
    if (entry.state === 'run' && ((slick && !entry.slickDone) || rand() < ENEMY_SLIP_CHANCE * TICK_DT)) {
      if (slick) entry.slickDone = true;
      entry.state = 'slip';
      entry.slip = ENEMY_SLIP_SECONDS;
      return;
    }
    entry.state = 'run';
    // A target straight above or below gives no direction to run in.
    if (bestDistance < 1e-6) return;
    const step = Math.min(ENEMY_RUN_SPEED * TICK_DT, Math.max(0, bestDistance - ENEMY_KNIFE_RANGE * 0.5));
    const nx = entry.x + (dx / bestDistance) * step;
    const nz = entry.z + (dz / bestDistance) * step;
    entry.vx = ((nx - entry.x) / TICK_DT) || 0;
    entry.vz = ((nz - entry.z) / TICK_DT) || 0;
    entry.y = groundAt(nx, nz, entry.y, feetY).y + ENEMY_HALF.y;
    entry.x = nx;
    entry.z = nz;
    entry.body.setNextKinematicTranslation({ x: entry.x, y: entry.y, z: entry.z });
  };

  const friends = new Map<string, Friend>();
  let tick = 0;

  // m to the nearest live enemy that has no straight way to this friend, or Infinity.
  const needed = (t: EnemyTarget): number => {
    let nearest = Infinity;
    for (const e of entries.values()) {
      if (e.state === 'down' || e.state === 'dead') continue;
      const d = Math.hypot(t.feet.x - e.x, t.feet.z - e.z);
      if (d > ENEMY_SIGHT || d >= nearest) continue;
      if (!nav!.clearLine({ x: e.x, y: e.y - ENEMY_HALF.y, z: e.z }, t.feet)) nearest = d;
    }
    return nearest;
  };

  // At most one friend's field is rebuilt per tick: a new friend first, else the longest stale one that moved.
  const stale = (t: EnemyTarget): boolean => {
    const known = friends.get(t.id);
    if (known && (tick - known.tick < ENEMY_NAV_FIELD_SECONDS * TICK_RATE || Math.hypot(t.feet.x - known.x, t.feet.y - known.y, t.feet.z - known.z) < ENEMY_PACE_FIELD_MOVE)) return false;
    return plan.some((e) => !fired[e.id] && (!e.at || Math.hypot(t.feet.x - e.at.x, t.feet.z - e.at.z) <= ENEMY_PACE_RANGE));
  };

  // Whether an enemy at the spot would have a way to this friend that it takes: no longer than it sees.
  const walkable = (spot: Vec3, t: EnemyTarget): boolean => {
    const field = friends.get(t.id)?.field;
    const walked = field ? nav!.distance(field, spot) : null;
    // The field may be from where the friend stood a moment ago.
    return walked !== null && walked + apart(nav!.position(field!.source), t.feet) <= ENEMY_SIGHT;
  };

  const refresh = (targets: readonly EnemyTarget[]) => {
    tick += 1;
    for (const id of friends.keys()) if (!targets.some((t) => t.id === id)) friends.delete(id);
    let pick: EnemyTarget | null = null;
    let pickTick = Infinity;
    for (const t of targets) {
      const known = friends.get(t.id);
      let builtAt = -1;
      let moved = Infinity;
      if (known) {
        moved = Math.hypot(t.feet.x - known.x, t.feet.y - known.y, t.feet.z - known.z);
        if (moved < ENEMY_NAV_FIELD_MOVE && (moved < 1e-3 || tick - known.tick < ENEMY_NAV_FIELD_SECONDS * TICK_RATE)) continue;
        builtAt = known.tick;
      }
      if (builtAt >= pickTick) continue;
      // No field is needed while every enemy that sees the friend has a straight line to them, and a far enemy can wait for the friend to move further.
      const nearest = needed(t);
      if (nearest === Infinity || (moved >= ENEMY_NAV_FIELD_MOVE && moved < nearest * ENEMY_NAV_FIELD_MOVE_SHARE)) continue;
      pick = t;
      pickTick = builtAt;
    }
    // No enemy asks: pacing wants to know the walk from any event that could fire for a friend.
    if (!pick && paced) pick = targets.find(stale) ?? null;
    if (!pick) return;
    const known = friends.get(pick.id);
    // A friend in the air or off the grid keeps the last field.
    const field = nav!.field(pick.feet, ENEMY_SIGHT, known?.field ?? undefined) ?? known?.field ?? null;
    friends.set(pick.id, { field, x: pick.feet.x, y: pick.feet.y, z: pick.feet.z, tick });
  };

  // No floor, wall or rail between the two.
  const unobstructed = (entry: Entry, feet: Vec3): boolean => {
    const dx = feet.x - entry.x;
    const dy = feet.y + PLAYER_HEIGHT / 2 - entry.y;
    const dz = feet.z - entry.z;
    const length = Math.hypot(dx, dy, dz);
    if (length < 1e-6) return true;
    const ray = new rapier.Ray({ x: entry.x, y: entry.y, z: entry.z }, { x: dx / length, y: dy / length, z: dz / length });
    return physics.castRay(ray, length, true, undefined, groups(GROUP_WORLD, GROUP_STATIC)) === null;
  };

  const thinkNav = (grid: EnemyNav, entry: Entry, targets: readonly EnemyTarget[], stabs: Stab[]) => {
    entry.knife = Math.max(0, entry.knife - TICK_DT);
    entry.vx = 0;
    entry.vz = 0;
    const feet = { x: entry.x, y: entry.y - ENEMY_HALF.y, z: entry.z };
    let stabbed: EnemyTarget | null = null;
    let stabDistance: number = ENEMY_KNIFE_RANGE;
    for (const t of targets) {
      const d = Math.hypot(t.feet.x - entry.x, t.feet.z - entry.z);
      if (d <= stabDistance && Math.abs(t.feet.y - feet.y) <= ENEMY_KNIFE_REACH_Y && unobstructed(entry, t.feet)) {
        stabbed = t;
        stabDistance = d;
      }
    }
    if (stabbed) {
      entry.yaw = Math.atan2(-(stabbed.feet.x - entry.x), -(stabbed.feet.z - entry.z));
      entry.heading = entry.yaw;
      entry.state = 'attack';
      if (entry.knife <= 1e-9) {
        entry.knife = ENEMY_KNIFE_COOLDOWN;
        stabs.push({ playerId: stabbed.id, pos: { x: entry.x, y: entry.y, z: entry.z }, by: entry.id });
      }
      return;
    }

    let best: EnemyTarget | null = null;
    let bestDistance: number = ENEMY_SIGHT;
    let straight = false;
    for (const t of targets) {
      const d = Math.hypot(t.feet.x - entry.x, t.feet.z - entry.z);
      if (d > bestDistance) continue;
      const clear = grid.clearLine(feet, t.feet);
      const field = friends.get(t.id)?.field;
      const walked = clear ? d : field ? grid.distance(field, feet) : null;
      if (walked !== null && walked <= bestDistance) {
        best = t;
        bestDistance = walked;
        straight = clear;
      }
    }
    if (!best) {
      entry.state = 'idle';
      entry.heading = undefined;
      return;
    }

    // Where to run: the friend, or the furthest point of the way that is in a straight line.
    let aim: Vec3 = best.feet;
    let step: Vec3 | null = null;
    if (!straight) {
      const field = friends.get(best.id)!.field!;
      const next = grid.next(field, feet);
      if (!next) {
        entry.state = 'idle';
        return;
      }
      step = { x: next.x, y: next.y, z: next.z };
      aim = step;
      let node = grid.nodeAt(step);
      for (let k = 1; k < NAV_LOOK_AHEAD && node !== field.source; k++) {
        node = field.parent[node]!;
        const further = grid.position(node);
        if (!grid.clearLine(feet, further)) break;
        aim = further;
      }
    }

    // Slipping, as off the grid.
    const here = groundAt(entry.x, entry.z, feet.y, feet.y, NAV_PROBE_UP);
    const slick = here.surface === 'mud' || here.surface === 'dirt';
    if (entry.state === 'run' && ((slick && !entry.slickDone) || rand() < ENEMY_SLIP_CHANCE * TICK_DT)) {
      if (slick) entry.slickDone = true;
      entry.state = 'slip';
      entry.slip = ENEMY_SLIP_SECONDS;
      return;
    }
    entry.state = 'run';

    const dx = aim.x - entry.x;
    const dz = aim.z - entry.z;
    const span = Math.hypot(dx, dz);
    if (span < 1e-6) return;
    const wanted = Math.atan2(-dx, -dz);
    const turn = Math.atan2(Math.sin(wanted - (entry.heading ?? wanted)), Math.cos(wanted - (entry.heading ?? wanted)));
    const most = ENEMY_NAV_TURN_RATE * TICK_DT;
    let heading = wanted - turn + Math.max(-most, Math.min(most, turn));
    const reach = straight ? Math.max(0, span - ENEMY_KNIFE_RANGE * 0.5) : span;
    const length = Math.min(ENEMY_RUN_SPEED * TICK_DT, reach);
    if (length < 1e-6) return;
    const to = { x: entry.x - Math.sin(heading) * length, y: feet.y, z: entry.z - Math.cos(heading) * length };
    // A turn that would clip a corner is dropped for the direct line.
    if (!grid.clearLine(feet, to)) {
      heading = wanted;
      to.x = entry.x + (dx / span) * length;
      to.z = entry.z + (dz / span) * length;
      if (!grid.clearLine(feet, to) && step) {
        heading = Math.atan2(-(step.x - entry.x), -(step.z - entry.z));
        to.x = entry.x - Math.sin(heading) * length;
        to.z = entry.z - Math.cos(heading) * length;
      }
    }
    entry.heading = heading;
    entry.yaw = Math.atan2(Math.sin(heading), Math.cos(heading));
    const node = grid.nodeAt(to);
    const floor = node < 0 ? feet.y : grid.position(node).y;
    // At the edge of a stair or a gallery the ray can miss it; the grid's floor holds then.
    const under = groundAt(to.x, to.z, floor, floor, NAV_PROBE_UP).y;
    const y = (Math.abs(under - floor) > PLAYER_STEP_HEIGHT ? floor : under) + ENEMY_HALF.y;
    entry.vx = (to.x - entry.x) / TICK_DT || 0;
    entry.vz = (to.z - entry.z) / TICK_DT || 0;
    entry.x = to.x;
    entry.y = y;
    entry.z = to.z;
    entry.body.setNextKinematicTranslation({ x: entry.x, y: entry.y, z: entry.z });
  };

  // The ticks of this run, and the tick of its latest new enemy.
  let clock = 0;
  let latest = -Infinity;

  const apart = (a: { x: number; y: number; z: number }, b: Vec3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

  // Whether a friend's eyes see the spot: nothing solid between them.
  const seen = (spot: Vec3, t: EnemyTarget): boolean => {
    const dx = t.feet.x - spot.x;
    const dy = t.feet.y - spot.y;
    const dz = t.feet.z - spot.z;
    const length = Math.hypot(dx, dy, dz);
    const ray = new rapier.Ray({ x: spot.x, y: spot.y + PLAYER_EYE_HEIGHT, z: spot.z }, { x: dx / length, y: dy / length, z: dz / length });
    return physics.castRay(ray, length, true, undefined, groups(GROUP_WORLD, GROUP_STATIC)) === null;
  };

  const spotOf = (event: EnemyEvent, aroundY: number): Vec3 => {
    const at = index.pointAt(event.along);
    const lateral = event.side * (ROAD_WIDTH / 2 + ENEMY_EDGE_OFFSET);
    const x = event.at?.x ?? at.x - at.tz * lateral;
    const z = event.at?.z ?? at.z + at.tx * lateral;
    return { x, y: event.at?.y ?? groundAt(x, z, aroundY, aroundY).y, z };
  };

  // Takes away what every friend has left far behind, then fires at most one event: the one by the friend with the fewest enemies about them.
  const pace = (targets: readonly EnemyTarget[]) => {
    clock += 1;
    if (targets.length === 0) return;
    for (const entry of [...entries.values()]) {
      if (entry.eventId === KEPT || entry.state === 'down' || entry.state === 'dead') continue;
      const feet = { x: entry.x, y: entry.y - ENEMY_HALF.y, z: entry.z };
      entry.stood = entry.state === 'idle' ? entry.stood + TICK_DT : 0;
      const useless = entry.stood >= ENEMY_PACE_IDLE_SECONDS && !targets.some((t) => seen(feet, t));
      if (useless || targets.every((t) => apart(feet, t.feet) > ENEMY_PACE_REMOVE)) {
        remove(entry);
        fired[entry.eventId] = false;
      }
    }
    if (clock - latest < ENEMY_PACE_GAP_SECONDS * TICK_RATE || entries.size >= ENEMY_MAX_ALIVE) return;
    const alive = [...entries.values()].filter((e) => e.state !== 'down' && e.state !== 'dead');
    // One that has long stood with no way to anyone takes no calm place.
    const busy = alive.filter((e) => e.stood < ENEMY_PACE_IDLE_SECONDS).length;
    if (targets.length <= ENEMY_PACE_SMALL_GROUP) {
      if (clock < ENEMY_PACE_SMALL_FIRST_SECONDS * TICK_RATE) return;
      if (clock <= ENEMY_PACE_SMALL_CALM_SECONDS * TICK_RATE && busy >= 1) return;
    }
    if (clock <= ENEMY_PACE_CALM_SECONDS * TICK_RATE && busy >= ENEMY_PACE_CALM_ALIVE) return;
    let pick: EnemyEvent | null = null;
    let pickCrowd = Infinity;
    let pickDistance = Infinity;
    for (const event of plan) {
      if (fired[event.id]) continue;
      // Most of the plan is far from everyone: seen off before anything costs.
      if (event.at && targets.every((t) => Math.hypot(t.feet.x - event.at!.x, t.feet.z - event.at!.z) > ENEMY_PACE_RANGE)) continue;
      const spot = spotOf(event, targets[0]!.feet.y);
      let near: EnemyTarget | null = null;
      let distance = Infinity;
      for (const t of targets) {
        const d = apart(spot, t.feet);
        if (d < distance) {
          near = t;
          distance = d;
        }
      }
      if (distance > ENEMY_PACE_RANGE || distance < ENEMY_PACE_MIN) continue;
      if (!targets.some((t) => walkable(spot, t))) continue;
      if (targets.some((t) => apart(spot, t.feet) < ENEMY_PACE_SIGHT && seen(spot, t))) continue;
      const crowd = alive.filter((e) => apart({ x: e.x, y: e.y - ENEMY_HALF.y, z: e.z }, near!.feet) <= ENEMY_PACE_RANGE).length;
      if (crowd < pickCrowd || (crowd === pickCrowd && distance < pickDistance)) {
        pick = event;
        pickCrowd = crowd;
        pickDistance = distance;
      }
    }
    if (!pick) return;
    fired[pick.id] = true;
    latest = clock;
    spawn(pick, targets[0]!.feet.y);
  };

  const view = (e: Entry): EnemySnapshot => ({ id: e.id, x: round(e.x), y: round(e.y), z: round(e.z), yaw: round(e.yaw), state: e.state });

  return {
    step(vehiclePos, targets) {
      const projected = index.project(vehiclePos.x, vehiclePos.z, vehicleHint);
      vehicleHint = projected.segment;
      const stabs: Stab[] = [];
      if (nav) refresh(targets);
      for (const entry of [...entries.values()]) {
        const where = index.project(entry.x, entry.z, entry.hint);
        entry.hint = where.segment;
        if (!paced && entry.eventId !== KEPT && projected.along - where.along > ENEMY_DESPAWN_BEHIND) {
          remove(entry);
          continue;
        }
        if (entry.state === 'down' || entry.state === 'dead') {
          entry.linger -= TICK_DT;
          if (entry.linger <= 1e-9 && entry.eventId !== KEPT) remove(entry);
          continue;
        }
        if (entry.state === 'slip') {
          entry.slip -= TICK_DT;
          if (entry.slip > 1e-9) continue;
          entry.state = 'idle';
        }
        if (nav) thinkNav(nav, entry, targets, stabs);
        else think(entry, targets, stabs);
      }
      if (paced) {
        pace(targets);
        return stabs;
      }
      for (const event of plan) {
        if (fired[event.id] || event.along < projected.along) continue;
        if (event.along - projected.along > ENEMY_SPAWN_AHEAD) break;
        if (entries.size >= ENEMY_MAX_ALIVE) break;
        fired[event.id] = true;
        spawn(event, vehiclePos.y);
      }
      return stabs;
    },
    knocks(chassis, vehicleSpeed) {
      if (entries.size === 0 || vehicleSpeed <= ENEMY_KNOCK_SPEED) return 0;
      if (!probe || probe.half.x !== chassis.half.x || probe.half.y !== chassis.half.y || probe.half.z !== chassis.half.z) {
        probe = { half: chassis.half, shape: new rapier.Cuboid(chassis.half.x + ANIMAL_HIT_MARGIN, chassis.half.y + ANIMAL_HIT_MARGIN, chassis.half.z + ANIMAL_HIT_MARGIN) };
      }
      const touched: number[] = [];
      physics.intersectionsWithShape(
        chassis.pos,
        chassis.rot,
        probe.shape,
        (collider) => {
          const id = byHandle.get(collider.handle);
          if (id !== undefined) touched.push(id);
          return true;
        },
        undefined,
        queryGroups,
      );
      let count = 0;
      for (const id of touched.sort((a, b) => a - b)) {
        const entry = entries.get(id);
        if (!entry || entry.state === 'down' || entry.state === 'dead') continue;
        lieDown(entry, 'down');
        count += 1;
      }
      return count;
    },
    damage(colliderHandle, amount, onKill) {
      const entry = entries.get(byHandle.get(colliderHandle) ?? -1);
      if (!entry) return false;
      entry.health -= amount;
      if (entry.health <= 0) {
        lieDown(entry, 'dead');
        onKill?.();
      }
      return true;
    },
    rearm(vehiclePos) {
      vehicleHint = undefined;
      friends.clear();
      for (const entry of [...entries.values()]) if (entry.eventId !== KEPT) remove(entry);
      const along = index.project(vehiclePos.x, vehiclePos.z).along;
      clock = 0;
      latest = -Infinity;
      for (const event of plan) fired[event.id] = !paced && event.along <= along + AMBIENT_REARM_CLEAR;
    },
    snapshot() {
      const own = [...entries.values()].filter((e) => e.eventId !== KEPT);
      if (own.length === 0) return undefined;
      return own.map(view);
    },
    add(feet, yaw, health) {
      const entry = place(KEPT, feet.x, feet.y + ENEMY_HALF.y, feet.z, yaw, health);
      if (health <= 0) lieDown(entry, 'dead');
      return entry.id;
    },
    get(id) {
      const entry = entries.get(id);
      return entry ? view(entry) : null;
    },
    drop(id) {
      const entry = entries.get(id);
      if (entry) remove(entry);
    },
  };
}
