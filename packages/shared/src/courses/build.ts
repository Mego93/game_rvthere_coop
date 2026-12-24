import { AMBIENT_ENDS, AMBIENT_MARGIN, AMBIENT_STEEP_SLOPE, CORRIDOR_BERM_FADE, CORRIDOR_BERM_MARGIN, CORRIDOR_RELIEF, CORRIDOR_RIDGE_END, CORRIDOR_RIDGE_HEIGHT, OBSTACLE_WALL_HEIGHT, OBSTACLE_WALL_LATERAL, OBSTACLE_WALL_PIECE, OBSTACLE_WALL_THICKNESS, CHECKPOINT_TRIGGER, SOULEYMAN_SPACING, FINISH_PAD, FINISH_TRIGGER, KILL_PLANE_BELOW, ROAD_WIDTH, SEGMENT_SPAWN_INSET } from '../constants';
import type { Box, BuiltCourse, Checkpoint, GroundBox, Placed } from '../course';
import { add, deepFreeze, quatMul, rotate, vec3, type Pose, type Vec3 } from '../math';
import { routeFrame } from '../corridor';
import { createRouteIndex } from '../routeAlong';
import { createStretches } from './trimStretches';
import { mountainTownBoxes } from './mountainTownLayout';
import { buildSegment, hazardSpan, obstacleSpans, yawPitchQuat, yawQuat, type LocalSegment, type SegmentDef } from '../segments';

export interface CourseDef {
  id: string;
  segments: SegmentDef[];
  targetTime: number;
  // Switches on ambient animals; the built course then carries `ambient` spans.
  ambient?: boolean;
  // Gives the course the solid, uneven land beside the road (see corridor.ts).
  corridor?: boolean;
  theme?: 'desert' | 'valley' | 'mountain' | 'city' | 'airport';
  // A built-up first stretch with solid fronts (see mountainTownLayout.ts).
  town?: true;
  label?: string;
  // Multiplies how many enemy events the course has (default 1).
  enemyDensity?: number;
  // The last share of the route that has twice as many enemy events.
  enemyCityShare?: number;
}

interface Frame {
  pos: Vec3;
  yaw: number;
}

function placer(frame: Frame) {
  const q = yawQuat(frame.yaw);
  const point = (p: Vec3): Vec3 => add(frame.pos, rotate(q, p));
  const box = <T extends Box>(b: T): T => ({ ...b, center: point(b.center), rot: quatMul(q, b.rot) });
  const placed = (prefix: string) => (p: Placed): Placed => ({
    ...p,
    id: `${prefix}${p.id}`,
    pose: { pos: point(p.pose.pos), rot: quatMul(q, p.pose.rot) },
  });
  return { q, point, box, placed };
}

export interface ObstacleWalls {
  // Contiguous pieces of one wall, in order along the route.
  runs: Box[][];
  // Walls across the land from the wall out to the ridge foot at both ends of each run.
  caps: Box[];
}

// Caps reach the ridge top: out to the end of its rise, and above the route height by the ridge, the relief and a margin.
const CAP_OUTER = CORRIDOR_RIDGE_END;
const CAP_TOP = CORRIDOR_RIDGE_HEIGHT + CORRIDOR_RELIEF + 2;
const CAP_BOTTOM = 12;
// Consecutive pieces whose yaw stays within this of the group's first, and within this many metres, are one box.
const MERGE_YAW = (0.5 * Math.PI) / 180;
const MERGE_LENGTH = 64;
// m, the nearest a wall's inner corner may come to the route.
const WALL_CORNER_MIN = 30;
const CAP_STEP = 4;

// Tall walls just past the shoulder along every obstacle span, both sides, so nobody walks or drives round an obstacle over the land beside it. A run lasts until the berm weight is zero, and a cap at each end reaches out to the ridge foot. Pieces beside another stretch of the route are left out, and a cap stops short of one.
export function obstacleWalls(course: BuiltCourse): ObstacleWalls {
  const frame = routeFrame(course);
  const runs: Box[][] = [];
  const caps: Box[] = [];
  const reach = CORRIDOR_BERM_MARGIN + CORRIDOR_BERM_FADE;
  const spans = mergeSpans(course.corridor!.obstacles.map((s) => ({ from: Math.max(0, s.from - reach), to: Math.min(frame.total, s.to + reach) })));
  const outer = OBSTACLE_WALL_LATERAL + OBSTACLE_WALL_THICKNESS / 2;
  const frameOf = (along: number) => {
    const c = frame.pointAt(along);
    return { c, y: frame.heightAtAlong(along), yaw: Math.atan2(-c.tx, -c.tz) };
  };
  const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
  interface Piece {
    x: number;
    z: number;
    y: number;
    yaw: number;
    turnPrev: number;
    turnNext: number;
  }
  for (const span of spans) {
    const pieces = Math.max(1, Math.ceil((span.to - span.from) / OBSTACLE_WALL_PIECE));
    const length = (span.to - span.from) / pieces;
    const at = Array.from({ length: pieces }, (_, k) => frameOf(span.from + (k + 0.5) * length));
    for (const side of [-1, 1]) {
      const wallRuns: Piece[][] = [];
      let run: Piece[] = [];
      for (let k = 0; k < pieces; k++) {
        const { c, y, yaw } = at[k]!;
        const x = c.x - c.tz * side * OBSTACLE_WALL_LATERAL;
        const z = c.z + c.tx * side * OBSTACLE_WALL_LATERAL;
        if (frame.nearest(x, z).d < OBSTACLE_WALL_LATERAL - 2) {
          if (run.length > 0) wallRuns.push(run);
          run = [];
          continue;
        }
        // Signed yaw change to the neighbours; a left turn is positive.
        run.push({ x, z, y, yaw, turnPrev: k > 0 ? wrap(yaw - at[k - 1]!.yaw) : 0, turnNext: k + 1 < pieces ? wrap(at[k + 1]!.yaw - yaw) : 0 });
      }
      if (run.length > 0) wallRuns.push(run);
      for (const pieceRun of wallRuns) {
        const out: Box[] = [];
        for (let first = 0; first < pieceRun.length; ) {
          let last = first;
          while (last + 1 < pieceRun.length && Math.abs(wrap(pieceRun[last + 1]!.yaw - pieceRun[first]!.yaw)) < MERGE_YAW && (last + 2 - first) * length <= MERGE_LENGTH) last++;
          const a = pieceRun[first]!;
          const b = pieceRun[last]!;
          const group = pieceRun.slice(first, last + 1);
          const yaw = a.yaw + wrap(b.yaw - a.yaw) / 2;
          // On the outside of a bend the facing ends fan apart by the lateral reach times the yaw change; on the inside they overlap already.
          const fan = (turn: number): number => (turn * side > 0 ? 0.5 * outer * Math.abs(turn) : 0);
          let ext = Math.max(fan(a.turnPrev), fan(b.turnNext));
          const bottom = Math.min(...group.map((p) => p.y)) - 4;
          const top = Math.max(...group.map((p) => p.y)) + OBSTACLE_WALL_HEIGHT;
          const make = (extra: number): Box => ({
            center: vec3((a.x + b.x) / 2, (bottom + top) / 2, (a.z + b.z) / 2),
            halfExtents: vec3(OBSTACLE_WALL_THICKNESS / 2, (top - bottom) / 2, Math.hypot(b.x - a.x, b.z - a.z) / 2 + length / 2 + extra + 0.3),
            rot: yawQuat(yaw),
          });
          let box = make(ext);
          // The extension never brings an inner corner within WALL_CORNER_MIN of the route.
          const innerOk = (candidate: Box): boolean =>
            [-1, 1].every((sz) => {
              const corner = rotate(candidate.rot, vec3(-side * candidate.halfExtents.x, 0, sz * candidate.halfExtents.z));
              return frame.nearest(candidate.center.x + corner.x, candidate.center.z + corner.z).d >= WALL_CORNER_MIN;
            });
          for (let tries = 0; ext > 0 && !innerOk(box) && tries < 6; tries++) {
            ext /= 2;
            box = make(ext);
          }
          out.push(box);
          first = last + 1;
        }
        runs.push(out);
      }
      for (const end of [span.from, span.to]) {
        const { c, y, yaw } = frameOf(end);
        // Out from the wall while the nearest route is still this one.
        let reachOut = 0;
        for (let l = OBSTACLE_WALL_LATERAL; l <= CAP_OUTER; l += CAP_STEP) {
          const x = c.x - c.tz * side * l;
          const z = c.z + c.tx * side * l;
          if (frame.nearest(x, z).d < l - 2) break;
          reachOut = l;
        }
        if (reachOut <= OBSTACLE_WALL_LATERAL) continue;
        const mid = (OBSTACLE_WALL_LATERAL + reachOut) / 2;
        caps.push({
          center: vec3(c.x - c.tz * side * mid, y + (CAP_TOP - CAP_BOTTOM) / 2, c.z + c.tx * side * mid),
          halfExtents: vec3((reachOut - OBSTACLE_WALL_LATERAL) / 2 + OBSTACLE_WALL_THICKNESS / 2, (CAP_TOP + CAP_BOTTOM) / 2, OBSTACLE_WALL_THICKNESS / 2),
          rot: yawQuat(yaw),
        });
      }
    }
  }
  return { runs, caps };
}

function mergeSpans(spans: { from: number; to: number }[]): { from: number; to: number }[] {
  const merged: { from: number; to: number }[] = [];
  for (const span of [...spans].sort((a, b) => a.from - b.from || a.to - b.to)) {
    const last = merged[merged.length - 1];
    if (last && span.from <= last.to) last.to = Math.max(last.to, span.to);
    else merged.push({ ...span });
  }
  return merged;
}

export function buildCourse(def: CourseDef): BuiltCourse {
  if (def.segments.length === 0) throw new Error('A course needs at least one segment');
  def.segments.forEach((a, i) => {
    const b = def.segments[i + 1];
    if (a.type !== 'road' || b?.type !== 'road') return;
    // A coarse curve's end overlap would leave a lip against a sloped neighbour.
    const coarse = (s: typeof a) => Boolean(s.curve) && s.slope === undefined;
    if ((coarse(a) && b.slope) || (coarse(b) && a.slope)) throw new Error(`Segments ${i} and ${i + 1}: a curved road next to a sloped one`);
  });
  const ground: GroundBox[] = [];
  const course: BuiltCourse = {
    id: def.id,
    ground,
    walls: [],
    props: [],
    pickups: [],
    anchors: [],
    stops: [],
    coins: [],
    decor: [],
    checkpoints: [],
    ravines: [],
    route: [],
    finish: { center: vec3(0, 0, 0), halfExtents: vec3(0, 0, 0), rot: yawQuat(0) },
    killPlaneY: 0,
    targetTime: def.targetTime,
    ...(def.enemyDensity !== undefined ? { enemyDensity: def.enemyDensity } : {}),
    ...(def.enemyCityShare !== undefined ? { enemyCityShare: def.enemyCityShare } : {}),
  };

  // The boxes that reach out beside a road, by segment, so that a course with sloped bends can draw them back from each other.
  const sloped = def.segments.some((s) => s.type === 'road' && s.curve && s.slope);
  const spans: { from: number; to: number; ground: [number, number]; walls: [number, number] }[] = [];

  const raw: { from: number; to: number }[] = [];
  const obstacles: { from: number; to: number }[] = [];
  let routeAt = 0;
  let alongAt = 0;
  // Route metres to the start of the current segment, and the next mark that a figure checkpoint waits for.
  let travelled = 0;
  let nextFigure = 0;
  let frame: Frame = { pos: vec3(0, 0, 0), yaw: 0 };
  const addRoute = (local: LocalSegment, at: ReturnType<typeof placer>, first: boolean) => {
    const points = local.route.map(([x, z]) => at.point(vec3(x, 0, z)));
    for (const p of first ? points : points.slice(1)) course.route.push([p.x, p.z]);
  };

  def.segments.forEach((segmentDef, index) => {
    const local = buildSegment(segmentDef);
    const at = placer(frame);
    const prefix = `s${index}-`;
    const groundFrom = ground.length;
    const wallsFrom = course.walls.length;
    ground.push(...local.ground.map(at.box));
    course.walls.push(...local.walls.map(at.box));
    if (local.lowGear) (course.lowGear ??= []).push(...local.lowGear.map(at.box));
    course.props.push(...local.props.map(at.placed(prefix)));
    course.pickups.push(...local.pickups.map(at.placed(prefix)));
    course.anchors.push(...local.anchors.map(at.placed(prefix)));
    course.coins.push(...local.coins.map(at.placed(prefix)));
    course.decor.push(...local.decor.map(at.placed(prefix)));
    for (const stop of local.stops) {
      course.stops.push({
        ...stop,
        id: `${prefix}${stop.id}`,
        zone: at.box(stop.zone),
        operatePoint: at.point(stop.operatePoint),
        shopCounter: stop.shopCounter && at.point(stop.shopCounter),
      });
    }
    const spawn = local.surfaceAt(SEGMENT_SPAWN_INSET);
    const spawnPose: Pose = { pos: at.point(spawn.pos), rot: quatMul(at.q, yawPitchQuat(spawn.yaw, spawn.pitch)) };
    const checkpoint: Checkpoint = {
      id: `cp-${index}`,
      trigger: {
        center: at.point(vec3(0, CHECKPOINT_TRIGGER.y, 0)),
        halfExtents: vec3(local.width / 2, CHECKPOINT_TRIGGER.y, CHECKPOINT_TRIGGER.z),
        rot: at.q,
      },
      spawn: spawnPose,
      ...(travelled >= nextFigure ? { figure: true as const } : {}),
    };
    if (travelled >= nextFigure) nextFigure = (Math.floor(travelled / SOULEYMAN_SPACING) + 1) * SOULEYMAN_SPACING;
    for (let i = 1; i < local.route.length; i++) travelled += Math.hypot(local.route[i]![0] - local.route[i - 1]![0], local.route[i]![1] - local.route[i - 1]![1]);
    course.checkpoints.push(checkpoint);
    addRoute(local, at, index === 0);
    const alongFrom = alongAt;
    for (let i = 1; i < local.route.length; i++) alongAt += Math.hypot(local.route[i]![0] - local.route[i - 1]![0], local.route[i]![1] - local.route[i - 1]![1]);
    spans.push({ from: alongFrom, to: alongAt, ground: [groundFrom, ground.length], walls: [wallsFrom, course.walls.length] });
    if (segmentDef.type === 'bridge') course.ravines.push({ from: alongFrom, to: alongAt });
    const from = routeAt;
    if (def.ambient || def.corridor) {
      for (let i = 1; i < local.route.length; i++) routeAt += Math.hypot(local.route[i]![0] - local.route[i - 1]![0], local.route[i]![1] - local.route[i - 1]![1]);
    }
    if (def.corridor) for (const [a, b] of obstacleSpans(segmentDef, routeAt - from)) obstacles.push({ from: from + a, to: from + b });
    if (def.ambient) {
      // Where the bends climb, nearly all the road slopes: only the steep of it is closed to animals and drops.
      const terrain = segmentDef.type !== 'road' || (sloped ? Math.abs(segmentDef.slope ?? 0) >= AMBIENT_STEEP_SLOPE : Boolean(segmentDef.slope));
      if (terrain) raw.push({ from: from - AMBIENT_MARGIN, to: routeAt + AMBIENT_MARGIN });
      const marks: [number, number][] = [];
      if (segmentDef.stop) marks.push([segmentDef.stop.along, segmentDef.stop.along]);
      if (segmentDef.type === 'road') for (const h of segmentDef.hazards ?? []) if (h.kind !== 'mud') marks.push(hazardSpan(h));
      for (const d of local.debrisAlong ?? []) marks.push([d, d]);
      for (const [a, b] of marks) raw.push({ from: from + a - AMBIENT_MARGIN, to: from + b + AMBIENT_MARGIN });
    }
    frame = { pos: at.point(local.exit.pos), yaw: frame.yaw + local.exit.yaw };
  });

  const pad = buildSegment({ type: 'road', length: FINISH_PAD });
  const at = placer(frame);
  ground.push(...pad.ground.map(at.box));
  addRoute(pad, at, false);
  course.finish = {
    center: at.point(vec3(0, FINISH_TRIGGER.y, -FINISH_PAD / 2)),
    halfExtents: FINISH_TRIGGER,
    rot: at.q,
  };

  if (sloped) {
    const stretches = createStretches(course.route);
    // The finish pad runs on after the last segment.
    spans.push({ from: alongAt, to: alongAt + FINISH_PAD, ground: [spans[spans.length - 1]!.ground[1], ground.length], walls: [course.walls.length, course.walls.length] });
    const trimmed = <T extends Box>(boxes: T[], key: 'ground' | 'walls'): T[] => spans.flatMap((span) => stretches(boxes.slice(...span[key]), span.from, span.to));
    const groundKept = trimmed(ground, 'ground');
    const wallsKept = trimmed(course.walls, 'walls');
    ground.splice(0, ground.length, ...groundKept);
    course.walls.splice(0, course.walls.length, ...wallsKept);
  }

  if (def.ambient) {
    const total = createRouteIndex(course.route).length;
    raw.push({ from: -1, to: AMBIENT_ENDS }, { from: total - AMBIENT_ENDS, to: total + 1 });
    const blocked: { from: number; to: number }[] = [];
    for (const span of raw.map((r) => ({ from: Math.max(0, r.from), to: Math.min(total, r.to) })).sort((a, b) => a.from - b.from || a.to - b.to)) {
      const last = blocked[blocked.length - 1];
      if (last && span.from <= last.to) last.to = Math.max(last.to, span.to);
      else blocked.push(span);
    }
    course.ambient = { blocked };
  }
  if (def.corridor) {
    course.corridor = { obstacles: mergeSpans(obstacles), wallsFrom: course.walls.length };
    const { runs, caps } = obstacleWalls(course);
    course.walls.push(...runs.flat(), ...caps);
    if (def.town) course.walls.push(...mountainTownBoxes(course));
  }

  let lowest = Infinity;
  for (const b of ground) {
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const corner = add(b.center, rotate(b.rot, vec3(sx * b.halfExtents.x, b.halfExtents.y, sz * b.halfExtents.z)));
        lowest = Math.min(lowest, corner.y);
      }
    }
  }
  course.killPlaneY = lowest - KILL_PLANE_BELOW;

  return deepFreeze(course);
}
