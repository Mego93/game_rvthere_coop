import type RAPIER from '@dimforge/rapier3d-compat';
import type { CharacterId } from '../../characters';
import { COURSE_FRICTION, GRAVITY, PLAYER_RADIUS, PLAYER_SNAP_DISTANCE, PLAYER_STEP_HEIGHT, TICK_DT } from '../../constants';
import { GROUP_PLAYER, GROUP_STATIC, GROUP_WORLD, groups } from '../../groups';
import { IDENTITY, quatFromAxisAngle, vec3, type Quat, type Vec3 } from '../../math';
import type { Rapier, RigidBody } from '../../rapier';
import { settleQueries } from '../../settle';
import { capsuleHalfSegment, capsuleHeight, createWalkController, stepWalk, type WalkState } from '../../walk';
import { BELT_SPEED, LANE_END, TROLLEY_HALF_LENGTH, TROLLEY_HEIGHT, WALKWAY_SPEED } from './constants';
import {
  LANE_BELTS, LANE_BRIDGE, LANE_OBSTACLES, LANE_PITS, LANE_PLATFORMS, LANE_RAMP, LANE_STAIRS, LOUNGE_HEIGHT, PIT_DEPTH, PLANE_HEIGHT, floorAt, onBelt, onWalkway, type LanePlatform, type LaneRect,
} from './lane';
import { newRun, pusherX, stepRun, type Run, type RunEffect } from './run';
import { FACE_RIGHT, LANE_NEUTRAL, sideInput, type LaneInput } from './sideWalk';

export type { LaneInput } from './sideWalk';

// The lane with its physics and the friends in it: one `step` a tick. It stands alone, and holds nothing of the game's own world.

export interface LaneFriend extends WalkState {
  id: CharacterId;
  x: number;
  y: number;
  z: number;
  yaw: number;
  // The higher way he stands on, or last stood on while in the air; he is drawn as deep as it is.
  platform: LanePlatform | null;
}

export interface LaneWorld {
  run: Run;
  present(): readonly CharacterId[];
  // Those on foot: everyone but Luiz.
  friends(): readonly LaneFriend[];
  friend(id: CharacterId): LaneFriend | undefined;
  setPresent(ids: readonly CharacterId[]): void;
  // The buttons a friend held at the last step.
  held(id: CharacterId): LaneInput;
  // Puts a friend on the floor at x.
  place(id: CharacterId, x: number): void;
  step(inputs: Partial<Record<CharacterId, LaneInput>>): RunEffect[];
  // One friend's own tick alone, as step walks him, for a game that goes ahead of the server.
  walkAlone(friend: LaneFriend, input: LaneInput, before: Pick<LaneInput, 'jump' | 'crouch'>): void;
  // Stands the solids where `run` now has them.
  refresh(): void;
  dispose(): void;
}

// The higher ways' own groups, one a level, so that each friend only meets those his feet are over.
const LEVELS = [0x0100, 0x0200, 0x0400] as const;
const DEPTH = 1.5;
const THICK = 2;
const AWAY = -200;
const WALL = 12;
const LANDS_FROM = 0.06;

interface Mover {
  body: RigidBody;
  at(): Vec3 | null;
}

function slopeBox(x0: number, x1: number): { center: Vec3; half: Vec3; rot: Quat } {
  const run = x1 - x0;
  const rise = floorAt(x1) - floorAt(x0);
  const angle = Math.atan2(rise, run);
  const thick = 0.2;
  // The top face runs from floor to floor; the box hangs under it.
  return {
    center: vec3((x0 + x1) / 2 + (Math.sin(angle) * thick) / 2, (floorAt(x0) + floorAt(x1)) / 2 - (Math.cos(angle) * thick) / 2, 0),
    half: vec3(Math.hypot(run, rise) / 2, thick / 2, DEPTH),
    rot: quatFromAxisAngle(vec3(0, 0, 1), angle),
  };
}

export function createLaneWorld(rapier: Rapier, options: { seed: number; present: readonly CharacterId[] }): LaneWorld {
  const physics = new rapier.World({ x: 0, y: -GRAVITY, z: 0 });
  physics.timestep = TICK_DT;
  const run = newRun({ seed: options.seed, present: options.present.length });
  const solid = groups(GROUP_WORLD | GROUP_STATIC, GROUP_WORLD);
  const shape = (half: Vec3, membership = solid) => rapier.ColliderDesc.cuboid(half.x, half.y, half.z).setFriction(COURSE_FRICTION).setCollisionGroups(membership);
  const still = (r: LaneRect, membership = solid) =>
    physics.createCollider(shape(vec3((r.x1 - r.x0) / 2, (r.y1 - r.y0) / 2, DEPTH), membership).setTranslation((r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2, 0));

  // What never moves.
  const floor = (x0: number, x1: number, top: number) => still({ x0, x1, y0: top - THICK, y1: top });
  floor(-1, LANE_STAIRS.x0, LOUNGE_HEIGHT);
  for (let i = 0; i < LANE_STAIRS.steps - 1; i++) {
    const x0 = LANE_STAIRS.x0 + i * LANE_STAIRS.tread;
    floor(x0, x0 + LANE_STAIRS.tread, LOUNGE_HEIGHT - (i + 1) * LANE_STAIRS.rise);
  }
  floor(LANE_STAIRS.x0, LANE_BELTS[0]!.x1, 0);
  floor(LANE_BELTS[1]!.x0, LANE_BELTS[1]!.x1, 0);
  floor(LANE_BELTS[2]!.x0, LANE_BRIDGE.x0, 0);
  for (const pit of LANE_PITS) floor(pit.x0, pit.x1, -PIT_DEPTH);
  const bridge = slopeBox(LANE_BRIDGE.x0, LANE_BRIDGE.x1);
  physics.createCollider(shape(bridge.half).setTranslation(bridge.center.x, bridge.center.y, 0).setRotation(bridge.rot));
  floor(LANE_BRIDGE.x1, LANE_END + 1, PLANE_HEIGHT);
  still({ x0: -1, x1: 0, y0: 0, y1: WALL });
  still({ x0: LANE_END, x1: LANE_END + 1, y0: 0, y1: WALL });
  for (const p of LANE_PLATFORMS) still({ x0: p.x0, x1: p.x1, y0: p.top - 0.1, y1: p.top }, groups(LEVELS[p.level], GROUP_WORLD));

  // What moves, or goes away: moved out of the world when it is not there.
  const movers: Mover[] = [];
  const mover = (half: Vec3, at: () => Vec3 | null, rot: Quat = IDENTITY) => {
    const start = at() ?? vec3(0, AWAY, 0);
    // Fixed though they move: a friend pressed against a kinematic body loses most of his jump.
    const body = physics.createRigidBody(rapier.RigidBodyDesc.fixed().setTranslation(start.x, start.y, start.z).setRotation(rot));
    physics.createCollider(shape(half), body);
    movers.push({ body, at });
  };
  const isOpen = (id: string) => run.obstacles[id]!.open;
  mover(vec3(TROLLEY_HALF_LENGTH, TROLLEY_HEIGHT / 2, DEPTH), () => vec3(run.trolley.x, floorAt(run.trolley.x) + TROLLEY_HEIGHT / 2, 0));
  for (const o of LANE_OBSTACLES) {
    for (const r of o.solids) {
      const half = vec3((r.x1 - r.x0) / 2, (r.y1 - r.y0) / 2, DEPTH);
      mover(half, () => {
        if (isOpen(o.id)) return null;
        const x = o.kind === 'case' ? run.cases[o.id]!.x : (r.x0 + r.x1) / 2;
        return vec3(x, o.kind === 'case' ? floorAt(x) + half.y : (r.y0 + r.y1) / 2, 0);
      });
    }
  }
  const ramp = slopeBox(LANE_RAMP.x0, LANE_RAMP.x1);
  mover(ramp.half, () => (isOpen('ramp') ? ramp.center : null), ramp.rot);
  for (const pit of LANE_PITS) mover(vec3((pit.x1 - pit.x0) / 2 + 0.05, 0.1, DEPTH), () => (isOpen('belts') ? vec3((pit.x0 + pit.x1) / 2, -0.1, 0) : null));
  const setMovers = () => {
    for (const m of movers) m.body.setTranslation(m.at() ?? vec3(m.body.translation().x, AWAY, 0), false);
  };

  const controller = createWalkController(rapier, physics);
  const collider: RAPIER.Collider = physics.createCollider(rapier.ColliderDesc.capsule(capsuleHalfSegment(false), PLAYER_RADIUS).setCollisionGroups(groups(GROUP_PLAYER, 0)));
  const standing = new rapier.Capsule(capsuleHalfSegment(false), PLAYER_RADIUS);
  const settle = () => settleQueries(rapier, physics, () => vec3(2, LOUNGE_HEIGHT, 0), TICK_DT);
  settle();

  let present: CharacterId[] = [];
  const entries = new Map<CharacterId, { friend: LaneFriend; before: LaneInput }>();
  let luizBefore: LaneInput = LANE_NEUTRAL;

  const sync = (f: LaneFriend) => {
    f.pos.z = 0;
    f.x = f.pos.x;
    f.y = f.pos.y;
    f.z = 0;
  };
  const put = (f: LaneFriend, x: number, y: number) => {
    Object.assign(f, { pos: vec3(x, y, 0), walk: { x: 0, z: 0 }, carry: { x: 0, z: 0 }, vy: 0, grounded: true, crouched: false, slideTicks: 0, slideCooldown: 0, slideAir: 0, slideDir: { x: 0, z: 0 }, launch: 0, platform: null });
    sync(f);
  };
  const setPresent = (ids: readonly CharacterId[]) => {
    present = [...new Set(ids)];
    const onFoot: CharacterId[] = present.filter((id) => id !== 'luiz');
    for (const id of [...entries.keys()]) if (!onFoot.includes(id)) entries.delete(id);
    for (const id of onFoot) {
      if (entries.has(id)) continue;
      const friend = { id, yaw: FACE_RIGHT } as LaneFriend;
      const x = Math.max(0.6, pusherX(run, 1) - (entries.size % 3) * 0.6);
      put(friend, x, floorAt(x));
      entries.set(id, { friend, before: LANE_NEUTRAL });
    }
    if (!present.includes('luiz')) luizBefore = LANE_NEUTRAL;
  };
  setPresent(options.present);

  // The higher ways he can stand on now: those his feet are over.
  const filterFor = (f: LaneFriend): number => {
    let filter = GROUP_WORLD;
    for (const p of LANE_PLATFORMS) if (f.x > p.x0 - PLAYER_RADIUS - 0.2 && f.x < p.x1 + PLAYER_RADIUS + 0.2 && f.y >= p.top - LANDS_FROM) filter |= LEVELS[p.level];
    return groups(GROUP_WORLD, filter);
  };

  const walk = (f: LaneFriend, input: LaneInput, before: Pick<LaneInput, 'jump' | 'crouch'>) => {
    const fields = sideInput(input, before, f.yaw);
    f.yaw = fields.yaw;
    if (f.grounded) {
      const low = f.y < floorAt(f.x) + 0.1 && f.y > floorAt(f.x) - 0.1;
      const onDeck = Math.abs(f.x - run.trolley.x) < TROLLEY_HALF_LENGTH + 0.1 && Math.abs(f.y - floorAt(run.trolley.x) - TROLLEY_HEIGHT) < 0.1;
      f.carry.x = onDeck ? run.trolley.speed : low && onBelt(f.x) ? (isOpen('belts') ? BELT_SPEED : -BELT_SPEED) : low && onWalkway(f.x) ? WALKWAY_SPEED : 0;
    }
    // Stepping up and snapping down are for walking: in a jump against a wall they eat the climb.
    if (f.grounded && !fields.jumpPressed) {
      controller.enableAutostep(PLAYER_STEP_HEIGHT, PLAYER_RADIUS, false);
      controller.enableSnapToGround(PLAYER_SNAP_DISTANCE);
    } else {
      controller.disableAutostep();
      controller.disableSnapToGround();
    }
    stepWalk({ controller, collider, physics, standing, groups: filterFor(f) }, f, fields);
    sync(f);
    const platform = LANE_PLATFORMS.find((p) => Math.abs(f.y - p.top) < 0.08 && f.x > p.x0 - PLAYER_RADIUS && f.x < p.x1 + PLAYER_RADIUS) ?? null;
    if (f.grounded) f.platform = platform;
  };

  // Out of what has just moved into him: to the nearer side of the trolley or a suitcase, and up onto a floor that has closed under him.
  const freeOf = (f: LaneFriend) => {
    const boxes = [{ x: run.trolley.x, half: TROLLEY_HALF_LENGTH, top: TROLLEY_HEIGHT }];
    for (const o of LANE_OBSTACLES) if (o.kind === 'case' && !isOpen(o.id)) boxes.push({ x: run.cases[o.id]!.x, half: (o.x1 - o.x0) / 2, top: o.solids[0]!.y1 - o.solids[0]!.y0 });
    for (const b of boxes) {
      const base = floorAt(b.x);
      const near = b.half + PLAYER_RADIUS + 0.02;
      // His feet are round: the higher they are over the edge, the less of him is beside the box.
      const over = Math.max(0, f.y + PLAYER_RADIUS - base - b.top);
      const reach = over < PLAYER_RADIUS ? Math.sqrt(PLAYER_RADIUS ** 2 - over ** 2) : 0;
      if (Math.abs(f.x - b.x) >= b.half + reach - 0.02 || f.y > base + b.top - 0.05 || f.y + capsuleHeight(f.crouched) < base) continue;
      f.pos.x = Math.max(PLAYER_RADIUS, b.x + (f.x < b.x ? -near : near));
      f.pos.y = Math.max(f.pos.y, floorAt(f.pos.x));
    }
    const closed = (isOpen('ramp') && f.pos.x > LANE_RAMP.x0 && f.pos.x < LANE_RAMP.x1) || (isOpen('belts') && LANE_PITS.some((p) => f.pos.x > p.x0 && f.pos.x < p.x1));
    if (closed && f.pos.y < floorAt(f.pos.x) - 0.02) {
      f.pos.y = floorAt(f.pos.x) + 0.02;
      f.vy = 0;
    }
    sync(f);
  };

  const world: LaneWorld = {
    run,
    present: () => present,
    friends: () => [...entries.values()].map((e) => e.friend),
    friend: (id) => entries.get(id)?.friend,
    setPresent,
    held: (id) => entries.get(id)?.before ?? LANE_NEUTRAL,
    place(id, x) {
      const entry = entries.get(id);
      if (entry) put(entry.friend, x, floorAt(x) + 0.02);
    },
    step(inputs) {
      const seen = [...entries.values()].map((entry) => {
        const now = inputs[entry.friend.id] ?? LANE_NEUTRAL;
        const { friend, before } = entry;
        if (!run.pushers.includes(friend.id)) walk(friend, now, before);
        entry.before = { ...now };
        return { friend, now, before };
      });
      const luiz = present.includes('luiz') ? (inputs.luiz ?? LANE_NEUTRAL) : null;
      const effects = stepRun(run, TICK_DT, {
        present,
        friends: seen.map(({ friend, now, before }) => ({
          id: friend.id, x: friend.x, y: friend.y, move: Number.isFinite(now.move) ? Math.max(-1, Math.min(1, now.move)) : 0, use: now.use, usePressed: now.use && !before.use, letGo: now.jump && !before.jump,
        })),
        luiz: luiz && { lean: Number.isFinite(luiz.move) ? luiz.move : 0, usePressed: luiz.use && !luizBefore.use },
      });
      if (luiz) luizBefore = { ...luiz };
      for (const { friend } of seen) {
        const place = run.pushers.indexOf(friend.id);
        if (place >= 0) {
          const x = Math.max(PLAYER_RADIUS, pusherX(run, place));
          put(friend, x, floorAt(x));
          friend.yaw = FACE_RIGHT;
          friend.walk.x = run.trolley.speed;
        } else freeOf(friend);
      }
      for (const e of effects) if (e.kind === 'return') world.place(e.id, e.x);
      setMovers();
      physics.step();
      return effects;
    },
    walkAlone(friend, input, before) {
      walk(friend, input, before);
      freeOf(friend);
    },
    refresh() {
      setMovers();
      physics.step();
    },
    dispose() {
      physics.free();
    },
  };
  return world;
}
