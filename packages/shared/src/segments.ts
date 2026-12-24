import {
  ALLEY_CLUTTER_SPACING,
  ALLEY_WALL_CLEARANCE,
  ALLEY_WALL_HEIGHT,
  ALLEY_WIDTH,
  BANK_APPROACH,
  BRIDGE_ABUTMENT,
  BRIDGE_BANK_RUN,
  BRIDGE_RAIL_HEIGHT,
  BRIDGE_RAIL_THICKNESS,
  BANK_TOP,
  BUMP_HEIGHT,
  BUMP_LENGTH,
  BOULDER_EDGE_INSET,
  BOULDER_FIRST_ALONG,
  BOULDER_PAIR_SPACING,
  COIN_HEIGHT,
  CURVE_MAX_SLOPE,
  MOUNTAIN_MAX_SLOPE,
  ROAD_JOINT_LIP,
  CRATE_WALL_LATERALS,
  FENCE_HEIGHT,
  FORD_ROCK,
  FORD_ROCK_LATERAL,
  GATES_MAX_COUNT,
  GATES_MIN_COUNT,
  GATES_OFFSET,
  GATES_SPACING,
  HAZARD_DEBRIS_GAP,
  HAZARD_END_CLEARANCE,
  HAZARD_MIN_GAP,
  PALM_OFFSET,
  PIT_ANCHOR_FIRST_ALONG,
  PIT_ANCHOR_PAIR_SPACING,
  PIT_APPROACH,
  PIT_EXIT,
  PROP_KINDS,
  ROADBLOCK_FENCE_HALF,
  ROADBLOCK_LATERAL,
  ROADWORKS_BARRIER_SPACING,
  ROADWORKS_FIRST_ROW,
  ROADWORKS_LAST_ROW_CLEARANCE,
  ROADWORKS_ROW,
  ROADWORKS_ROW_SPACING,
  SAND_APRON,
  SHOULDER_OVERLAP,
  SHOULDER_WIDTH,
  WALL_THICKNESS,
  WATER_HALF_THICKNESS,
  ROAD_JOINT_OVERLAP,
  STOP_HAZARD_CLEAR,
  MUD_MAX_LENGTH,
  MUD_MIN_LENGTH,
  ROCK_HALF,
  ROCK_LATERALS,
  ROCK_SPACING,
  ROAD_MAX_PIECE_YAW,
  ROAD_PIECE_LENGTH,
  ROAD_THICKNESS,
  ROAD_WIDTH,
  SEGMENT_MIN_LENGTH,
  SEGMENT_SPAWN_INSET,
  STOP_COUNTER_OFFSET,
  STOP_OPERATE_GAP,
  STOP_PAD,
  STOP_PAD_LIFT,
  STOP_ZONE_GAP,
  STOP_ZONE,
  type PropKind,
  type Surface,
} from './constants';
import type { Box, GroundBox, Placed, ServiceStop } from './course';
import { DEEP_PIT } from './courses/terrain';
import { VEHICLES } from './vehicles';
import { AXIS_X, AXIS_Y, IDENTITY, add, degToRad, quatFromAxisAngle, quatMul, rotate, vec3, type Quat, type Vec3 } from './math';

export interface Placement {
  kind?: string;
  along: number;
  lateral: number;
  height?: number;
}

export interface SegmentExtras {
  pickups?: Placement[];
  anchors?: Placement[];
  coins?: Placement[];
  stop?: { kind: 'fuel' | 'garage'; side: -1 | 1; along: number };
}

export type Hazard =
  // `first` is the side of the first barrier (default -1, left); the rest alternate.
  | { kind: 'gates'; along: number; count: number; first?: -1 | 1 }
  // The crates fill the right of the road, or the left with `side` -1.
  | { kind: 'crateWall'; along: number; side?: -1 | 1 }
  | { kind: 'roadblock'; along: number }
  // A ground patch covering the road and both shoulders that slows vehicles; static, never in a snapshot.
  | { kind: 'mud'; along: number; length: number }
  // Two boulders (wall boxes that also take the winch hook) on one side of the lane.
  | { kind: 'rocks'; along: number; side: -1 | 1 };

export type SegmentDef =
  | ({ type: 'road'; length: number; curve?: number; slope?: number; debris?: number; hazards?: Hazard[]; surface?: 'road' | 'dirt'; bumps?: number } & SegmentExtras)
  | ({ type: 'alley'; length: number; clutter: number } & SegmentExtras)
  // `reversed` puts the sand first and the apron last, for a road driven the other way.
  | ({ type: 'sand'; length: number; palms: number; reversed?: true } & SegmentExtras)
  | ({ type: 'ford'; width: number; rocks: number } & SegmentExtras)
  // A bank's own `anchors` count takes the place of the extras' anchor list.
  // `reversed` is the bank driven down: the top first, then the descent, then the flat approach.
  | ({ type: 'bank'; height: number; gradient: number; anchors: number; reversed?: true } & Omit<SegmentExtras, 'anchors'>)
  // A pit descends `depth` at `gradient`, runs flat for `floor`, climbs out at `gradientOut` (default `gradient`); its `anchors` count replaces the extras' list.
  | ({ type: 'pit'; depth: number; gradient: number; gradientOut?: number; floor: number; anchors: number } & Omit<SegmentExtras, 'anchors'>)
  | ({ type: 'roadworks'; length: number; obstacles: number } & SegmentExtras)
  // A flat deck with railings over a ravine; `broken` puts the deep pit's profile in the middle, so a vehicle needs the winch.
  // `reversed` (broken only) swaps the two gradients of the broken profile.
  | ({ type: 'bridge'; length: number; broken?: true; reversed?: true } & SegmentExtras);

export interface SurfacePoint {
  pos: Vec3;
  yaw: number;
  pitch: number;
}

// A segment in its own frame: entry at the origin facing -Z. Ids are local (`crate-1`); the course builder prefixes them.
export interface LocalSegment {
  ground: GroundBox[];
  walls: Box[];
  props: Placed[];
  pickups: Placed[];
  anchors: Placed[];
  stops: ServiceStop[];
  coins: Placed[];
  decor: Placed[];
  width: number;
  route: [x: number, z: number][];
  exit: { pos: Vec3; yaw: number };
  // The surface `along` metres (horizontal, along the route) from the entry, on the centre line.
  surfaceAt(along: number): SurfacePoint;
  // Road only: the along position of each debris crate.
  debrisAlong?: number[];
  // Pit and broken bridge only.
  lowGear?: Box[];
}

// A pit this deep or more gets the crawl gear; a shallow dip is driven through at speed.
const LOW_GEAR_PIT_DEPTH = 1;

// The road from PIT_APPROACH before a deep pit to PIT_EXIT after it.
function pitZone(descentStart: number, climbEnd: number): Box {
  const from = descentStart - PIT_APPROACH;
  const to = climbEnd + PIT_EXIT;
  return { center: vec3(0, 0, -(from + to) / 2), halfExtents: vec3(ROAD_WIDTH, 8, (to - from) / 2), rot: IDENTITY };
}

export const yawQuat = (yaw: number): Quat => quatFromAxisAngle(AXIS_Y, yaw);
export const yawPitchQuat = (yaw: number, pitch: number): Quat => quatMul(yawQuat(yaw), quatFromAxisAngle(AXIS_X, pitch));

// A point `lateral` metres to the right of the centre line (and `height` above the surface) at a surface point.
export function offsetFrom(s: SurfacePoint, lateral: number, height = 0): Vec3 {
  const right = rotate(yawQuat(s.yaw), vec3(1, 0, 0));
  return vec3(s.pos.x + right.x * lateral, s.pos.y + height, s.pos.z + right.z * lateral);
}

interface Piece {
  start: Vec3;
  yaw: number;
  pitch: number;
  // Along the surface.
  length: number;
  // Along the ground, from the entry of the segment.
  alongStart: number;
  horizontal: number;
  surface: Surface;
  // How far the road turns over the piece.
  turn: number;
}

// The most a piece of a fine curve may turn where a road of `slope` degrees goes over a joint: the wedge's overlap and the turned cross-section each lift half the lip.
const fineYaw = (slope: number): number => (slope === 0 ? ROAD_MAX_PIECE_YAW : Math.min(ROAD_MAX_PIECE_YAW, 2 * Math.atan(ROAD_JOINT_LIP / (ROAD_WIDTH * Math.tan(degToRad(Math.abs(slope)))))));
// The end pieces of a fine curve, which may meet the steepest straight.
const FINE_END_YAW = fineYaw(MOUNTAIN_MAX_SLOPE);
// rad, the most a fine curve's route turns between two of its points: its pieces are far finer than the route needs.
const FINE_ROUTE_YAW = Math.PI / 30;
// m a shoulder keeps short of the centre of its bend.
const CENTRE_CLEAR = 0.5;

// Pieces of a road, each starting exactly where the previous one's top surface ends.
function roadPieces(length: number, curve: number, slope: number, surface: Surface = 'road', from?: Piece, fine = false): Piece[] {
  const pitch = degToRad(slope);
  const count = (run: number, turn: number, maxYaw: number): number => Math.max(Math.ceil(run / ROAD_PIECE_LENGTH - 1e-9), Math.ceil(Math.abs(turn) / maxYaw - 1e-9), 1);
  const even = (run: number, n: number): number[] => Array.from({ length: n }, () => run / n);
  // A fine curve has a fine piece at each end and, between them, pieces as long as its own slope allows.
  const end = fine ? (length * FINE_END_YAW) / Math.abs(curve) : 0;
  const lengths = !fine
    ? even(length, count(length, curve, ROAD_MAX_PIECE_YAW))
    : 2 * end >= length
      ? even(length, count(length, curve, FINE_END_YAW))
      : [end, ...even(length - 2 * end, count(length - 2 * end, (curve * (length - 2 * end)) / length, fineYaw(slope))), end];
  const pieces: Piece[] = [];
  let start = from ? endOf(from) : vec3(0, 0, 0);
  let alongStart = from ? from.alongStart + from.horizontal : 0;
  let done = 0;
  const uniform = lengths.every((l) => l === lengths[0]);
  for (const [i, pieceLength] of lengths.entries()) {
    // Uniform pieces keep the arithmetic every other course was built with, to the bit.
    const yaw = uniform ? ((i + 0.5) * curve) / lengths.length : (curve * (done + pieceLength / 2)) / length;
    const horizontal = pieceLength * Math.cos(pitch);
    pieces.push({ start, yaw, pitch, length: pieceLength, alongStart, horizontal, surface, turn: uniform ? curve / lengths.length : (curve * pieceLength) / length });
    start = add(start, rotate(yawPitchQuat(yaw, pitch), vec3(0, 0, -pieceLength)));
    alongStart += horizontal;
    done += pieceLength;
  }
  return pieces;
}

function roadBoxes(pieces: Piece[], overlapOf: number | ((piece: Piece) => number), width = ROAD_WIDTH): GroundBox[] {
  return pieces.map((piece) => {
    const overlap = typeof overlapOf === 'number' ? overlapOf : overlapOf(piece);
    const rot = yawPitchQuat(piece.yaw, piece.pitch);
    // Pieces meet end to end; only a change of yaw leaves a wedge at the outer edge that the overlap closes.
    const before = overlap;
    const total = piece.length + 2 * before;
    const center = add(piece.start, rotate(rot, vec3(0, -ROAD_THICKNESS / 2, -(total / 2 - before))));
    return { center, halfExtents: vec3(width / 2, ROAD_THICKNESS / 2, total / 2), rot, surface: piece.surface };
  });
}

// Solid ground beside the road, per piece: same pose, height and thickness, reaching SHOULDER_WIDTH past each edge.
// `turn` is the yaw change between pieces; on a curve the boxes grow at both ends to close the wedge at the outer edge.
// A fine curve starts its shoulders at the road's edge (no overlap to lip over), grows only the outer one, and stops the inner one short of the bend's centre.
function shoulderBoxes(pieces: Piece[], width = ROAD_WIDTH, fine = false): GroundBox[] {
  const inner = width / 2 - (fine ? 0 : SHOULDER_OVERLAP);
  return pieces.flatMap((piece) => {
    const { turn } = piece;
    const wedge = turn === 0 ? 0 : (fine ? 0 : ROAD_JOINT_OVERLAP) + (width / 2 + SHOULDER_WIDTH) * Math.tan(Math.abs(turn) / 2);
    const rot = yawPitchQuat(piece.yaw, piece.pitch);
    const surface: Surface = piece.surface === 'sand' ? 'sand' : 'gravel';
    // The distance from the middle of a piece to the centre its neighbours turn about.
    const apothem = fine ? piece.horizontal / 2 / Math.tan(Math.abs(turn) / 2) : Infinity;
    return ([-1, 1] as const).flatMap((side) => {
      // A positive turn is to the left, side -1.
      const inside = fine && side === -Math.sign(turn);
      const outer = Math.min(width / 2 + SHOULDER_WIDTH, inside ? apothem - CENTRE_CLEAR : Infinity);
      if (outer <= inner) return [];
      const half = (outer - inner) / 2;
      const before = inside ? 0 : wedge;
      const total = piece.length + 2 * before;
      return [
        {
          center: add(piece.start, rotate(rot, vec3(side * (inner + half), -ROAD_THICKNESS / 2, -(total / 2 - before)))),
          halfExtents: vec3(half, ROAD_THICKNESS / 2, total / 2),
          rot,
          surface,
        },
      ];
    });
  });
}

function endOf(piece: Piece): Vec3 {
  return add(piece.start, rotate(yawPitchQuat(piece.yaw, piece.pitch), vec3(0, 0, -piece.length)));
}

function surfaceOnPieces(pieces: Piece[]): (along: number) => SurfacePoint {
  const last = pieces[pieces.length - 1]!;
  const total = last.alongStart + last.horizontal;
  return (along) => {
    if (along < -1e-9 || along > total + 1e-9) throw new RangeError(`along ${along} is outside the segment (0 to ${total})`);
    const piece = pieces.find((p) => along <= p.alongStart + p.horizontal + 1e-9) ?? last;
    const t = piece.horizontal === 0 ? 0 : Math.min(1, Math.max(0, (along - piece.alongStart) / piece.horizontal));
    const from = piece.start;
    const to = endOf(piece);
    return {
      pos: vec3(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t, from.z + (to.z - from.z) * t),
      yaw: piece.yaw,
      pitch: piece.pitch,
    };
  };
}

// Ids are `<kind>-<n>`, n from 1 per kind within the segment, across every list the segment fills.
export function idCounter(): (kind: string) => string {
  const counts = new Map<string, number>();
  return (kind) => {
    const n = (counts.get(kind) ?? 0) + 1;
    counts.set(kind, n);
    return `${kind}-${n}`;
  };
}

// S7: `count` things at fractions (n - 0.5) / count of the route, sides alternating left, right, starting left.
export function evenSlots(count: number, routeLength: number): { along: number; side: -1 | 1 }[] {
  return Array.from({ length: count }, (_, i) => ({ along: ((i + 0.5) / count) * routeLength, side: i % 2 === 0 ? -1 : 1 }));
}

// The pad and stop beside the road at `s`; side is +1 on the right, -1 on the left.
// `lift` raises the pad above the shoulder it overlaps; a ground with no shoulders passes 0.
// The counter offset assumes yaw 0 (a road facing -Z), as every caller has.
export function placeStop(id: string, kind: ServiceStop['kind'], s: SurfacePoint, side: 1 | -1, lift = STOP_PAD_LIFT): { pad: GroundBox; stop: ServiceStop } {
  const rot = yawQuat(s.yaw);
  const padCenter = offsetFrom(s, side * (ROAD_WIDTH / 2 + STOP_PAD.x), -STOP_PAD.y + lift);
  const zoneLateral = side * (ROAD_WIDTH / 2 + STOP_ZONE_GAP + STOP_ZONE.x);
  const operateLateral = side * (ROAD_WIDTH / 2 + STOP_ZONE_GAP + 2 * STOP_ZONE.x + STOP_OPERATE_GAP);
  const operatePoint = offsetFrom(s, operateLateral, lift);
  return {
    pad: { center: padCenter, halfExtents: STOP_PAD, rot, surface: 'road' },
    stop: {
      id,
      kind,
      zone: { center: offsetFrom(s, zoneLateral, STOP_ZONE.y + lift), halfExtents: STOP_ZONE, rot },
      operatePoint,
      shopCounter: kind === 'fuel' ? vec3(operatePoint.x, operatePoint.y, operatePoint.z - STOP_COUNTER_OFFSET) : null,
    },
  };
}

function addExtras(
  def: SegmentExtras,
  flat: boolean,
  surfaceAt: (along: number) => SurfacePoint,
  routeLength: number,
  id: (kind: string) => string,
  out: Pick<LocalSegment, 'ground' | 'pickups' | 'anchors' | 'coins' | 'stops'>,
): void {
  for (const [list, target] of [
    [def.pickups, out.pickups],
    [def.anchors, out.anchors],
  ] as const) {
    for (const p of list ?? []) {
      if (!p.kind) throw new Error('A pickup or anchor placement needs a kind');
      const s = surfaceAt(p.along);
      const rot = list === def.pickups ? yawPitchQuat(s.yaw, s.pitch) : yawQuat(s.yaw);
      target.push({ id: id(p.kind), kind: p.kind, pose: { pos: offsetFrom(s, p.lateral, p.height ?? 0), rot } });
    }
  }
  for (const p of def.coins ?? []) {
    const s = surfaceAt(p.along);
    const kind = p.kind ?? 'coin';
    out.coins.push({ id: id(kind), kind, pose: { pos: offsetFrom(s, p.lateral, p.height ?? COIN_HEIGHT), rot: yawQuat(s.yaw) } });
  }
  if (def.stop) {
    if (!flat) throw new Error('A stop needs a straight, flat road');
    const { kind, side, along } = def.stop;
    if (along - STOP_PAD.z < 0 || along + STOP_PAD.z > routeLength) throw new Error('A stop pad would leave the segment');
    const placed = placeStop(id('stop'), kind, surfaceAt(along), side);
    out.ground.push(placed.pad);
    out.stops.push(placed.stop);
  }
}

// Where a hazard's props start and end along the road, in m, counting the prop depth.
export function hazardSpan(h: Hazard): [start: number, end: number] {
  const barrierZ = PROP_KINDS.barrier.halfExtents.z;
  if (h.kind === 'crateWall') return [h.along - PROP_KINDS.crate.halfExtents.z, h.along + PROP_KINDS.crate.halfExtents.z];
  if (h.kind === 'roadblock') return [h.along - barrierZ, h.along + barrierZ];
  if (h.kind === 'mud') return [h.along, h.along + h.length];
  if (h.kind === 'rocks') return [h.along - ROCK_HALF.z, h.along + (ROCK_LATERALS.length - 1) * ROCK_SPACING + ROCK_HALF.z];
  return [h.along - barrierZ, h.along + (h.count - 1) * GATES_SPACING + barrierZ];
}

// Where a segment blocks or slows the road on purpose, as spans along its route in m; the corridor raises a berm beside each.
export function obstacleSpans(def: SegmentDef, routeLength: number): [from: number, to: number][] {
  switch (def.type) {
    case 'road':
      return (def.hazards ?? []).map(hazardSpan);
    case 'pit':
      return def.depth >= 1 ? [[0, routeLength]] : [];
    case 'alley':
    case 'ford':
    case 'bank':
    case 'roadworks':
      return [[0, routeLength]];
    case 'sand':
    case 'bridge':
      return [];
  }
}

function checkHazards(def: Extract<SegmentDef, { type: 'road' }>, routeLength: number, debrisAlong: number[]): Hazard[] {
  const hazards = def.hazards ?? [];
  if (hazards.length === 0) return hazards;
  // A stop takes only mud and rocks, kept STOP_HAZARD_CLEAR m from its pad.
  if (def.stop && hazards.some((h) => h.kind !== 'mud' && h.kind !== 'rocks')) throw new Error('A segment with a stop takes no hazards');
  const spawnClear = SEGMENT_SPAWN_INSET + VEHICLES.rv.halfExtents.z;
  for (const h of hazards) {
    if (!Number.isFinite(h.along)) throw new Error('A hazard needs a finite along');
    if (h.kind === 'mud' && !(h.length >= MUD_MIN_LENGTH && h.length <= MUD_MAX_LENGTH)) {
      throw new Error(`Mud length must be from ${MUD_MIN_LENGTH} to ${MUD_MAX_LENGTH} m`);
    }
    if (h.kind === 'rocks' && h.side !== -1 && h.side !== 1) throw new Error('Rocks need a side of -1 or 1');
    if (h.kind === 'gates' && !(Number.isInteger(h.count) && h.count >= GATES_MIN_COUNT && h.count <= GATES_MAX_COUNT)) {
      throw new Error(`Gates count must be a whole number from ${GATES_MIN_COUNT} to ${GATES_MAX_COUNT}`);
    }
    const [start, end] = hazardSpan(h);
    if (def.stop && start < def.stop.along + STOP_PAD.z + STOP_HAZARD_CLEAR - 1e-9 && end > def.stop.along - STOP_PAD.z - STOP_HAZARD_CLEAR + 1e-9) {
      throw new Error(`Hazard at ${h.along} m is less than ${STOP_HAZARD_CLEAR} m from the stop pad`);
    }
    if (start < spawnClear - 1e-9) throw new Error(`Hazard at ${h.along} m starts before the spawn clearance (${spawnClear} m)`);
    // A mud patch keeps the spawn clearance at both ends: the next segment's checkpoint spawn lies just past this one's end.
    const endClear = h.kind === 'mud' ? spawnClear : HAZARD_END_CLEARANCE;
    if (end > routeLength - endClear + 1e-9) throw new Error(`Hazard at ${h.along} m ends less than ${endClear} m before the end of the segment`);
    if (h.kind === 'roadblock' && (h.along - ROADBLOCK_FENCE_HALF < 0 || h.along + ROADBLOCK_FENCE_HALF > routeLength)) {
      throw new Error(`The roadblock fences at ${h.along} m leave the segment`);
    }
    const crateZ = PROP_KINDS.crate.halfExtents.z;
    for (const d of debrisAlong) {
      if (start - (d + crateZ) < HAZARD_DEBRIS_GAP - 1e-9 && d - crateZ - end < HAZARD_DEBRIS_GAP - 1e-9) {
        throw new Error(`Hazard at ${h.along} m is less than ${HAZARD_DEBRIS_GAP} m from a debris crate`);
      }
    }
  }
  const sorted = [...hazards].sort((a, b) => a.along - b.along);
  for (let i = 1; i < sorted.length; i++) {
    if (hazardSpan(sorted[i]!)[0] - hazardSpan(sorted[i - 1]!)[1] < HAZARD_MIN_GAP - 1e-9) {
      throw new Error(`Hazards at ${sorted[i - 1]!.along} m and ${sorted[i]!.along} m are less than ${HAZARD_MIN_GAP} m apart`);
    }
  }
  return sorted;
}

// A mud patch on a fine curve: one box for each piece it covers, so that it follows the bend.
function mudOnPieces(h: { along: number; length: number }, pieces: Piece[]): GroundBox[] {
  return pieces.flatMap((piece) => {
    const from = Math.max(h.along, piece.alongStart);
    const to = Math.min(h.along + h.length, piece.alongStart + piece.horizontal);
    if (to - from <= 1e-9) return [];
    const rot = yawPitchQuat(piece.yaw, piece.pitch);
    const scale = piece.length / piece.horizontal;
    const middle = ((from + to) / 2 - piece.alongStart) * scale;
    return [
      {
        center: add(piece.start, rotate(rot, vec3(0, STOP_PAD_LIFT - ROAD_THICKNESS / 2, -middle))),
        halfExtents: vec3(ROAD_WIDTH / 2, ROAD_THICKNESS / 2, ((to - from) * scale) / 2),
        rot,
        surface: 'mud' as const,
      },
    ];
  });
}

function placeHazard(h: Hazard, surfaceAt: (along: number) => SurfacePoint, id: (kind: string) => string, props: Placed[], walls: Box[], anchors: Placed[], ground: GroundBox[], bend?: Piece[]): void {
  const barrier = (s: SurfacePoint, lateral: number): Placed => ({
    id: id('barrier'),
    kind: 'barrier',
    pose: { pos: offsetFrom(s, lateral), rot: yawPitchQuat(s.yaw, s.pitch) },
  });
  if (h.kind === 'gates') {
    const first = h.first ?? -1;
    for (let i = 0; i < h.count; i++) props.push(barrier(surfaceAt(h.along + i * GATES_SPACING), (i % 2 === 0 ? first : -first) * GATES_OFFSET));
  } else if (h.kind === 'mud' && bend) {
    ground.push(...mudOnPieces(h, bend));
  } else if (h.kind === 'mud') {
    const s = surfaceAt(h.along + h.length / 2);
    ground.push({
      center: offsetFrom(s, 0, STOP_PAD_LIFT - ROAD_THICKNESS / 2),
      halfExtents: vec3(ROAD_WIDTH / 2 + SHOULDER_WIDTH, ROAD_THICKNESS / 2, h.length / 2),
      rot: yawPitchQuat(s.yaw, s.pitch),
      surface: 'mud',
    });
  } else if (h.kind === 'rocks') {
    ROCK_LATERALS.forEach((lateral, i) => {
      const s = surfaceAt(h.along + i * ROCK_SPACING);
      const rot = yawPitchQuat(s.yaw, s.pitch);
      walls.push({ center: offsetFrom(s, h.side * lateral, ROCK_HALF.y), halfExtents: ROCK_HALF, rot, rock: true });
      anchors.push({ id: id('boulder'), kind: 'boulder', pose: { pos: offsetFrom(s, h.side * lateral, 2 * ROCK_HALF.y), rot } });
    });
  } else if (h.kind === 'crateWall') {
    const s = surfaceAt(h.along);
    for (const height of [0, 2 * PROP_KINDS.crate.halfExtents.y]) {
      for (const lateral of CRATE_WALL_LATERALS) {
        props.push({ id: id('crate'), kind: 'crate', pose: { pos: offsetFrom(s, lateral * (h.side ?? 1), height), rot: yawPitchQuat(s.yaw, s.pitch) } });
      }
    }
  } else {
    const s = surfaceAt(h.along);
    for (const lateral of [-ROADBLOCK_LATERAL, 0, ROADBLOCK_LATERAL]) props.push(barrier(s, lateral));
    // Fences along the road edge plus a cross-wall over the whole shoulder at the row, so nothing drives round it; all follow the road's pose at the row.
    for (const side of [-1, 1] as const) {
      walls.push({
        center: offsetFrom(s, side * (ROAD_WIDTH / 2 + WALL_THICKNESS / 2), FENCE_HEIGHT / 2),
        halfExtents: vec3(WALL_THICKNESS / 2, FENCE_HEIGHT / 2, ROADBLOCK_FENCE_HALF),
        rot: yawPitchQuat(s.yaw, s.pitch),
      });
      walls.push({
        center: offsetFrom(s, side * (ROAD_WIDTH / 2 + SHOULDER_WIDTH / 2), FENCE_HEIGHT / 2),
        halfExtents: vec3(SHOULDER_WIDTH / 2, FENCE_HEIGHT / 2, WALL_THICKNESS / 2),
        rot: yawPitchQuat(s.yaw, s.pitch),
      });
    }
  }
}

// Bumps spread evenly between the spawn clearances; one that would sit on a hazard, the stop pad, a debris crate or a pickup is left out.
function bumpBoxes(def: Extract<SegmentDef, { type: 'road' }>, hazards: Hazard[], debrisAlong: number[], routeLength: number, surfaceAt: (along: number) => SurfacePoint, surface: Surface): GroundBox[] {
  const count = def.bumps ?? 0;
  if (count === 0) return [];
  const spawnClear = SEGMENT_SPAWN_INSET + VEHICLES.rv.halfExtents.z;
  const lo = spawnClear + BUMP_LENGTH / 2;
  const hi = routeLength - spawnClear - BUMP_LENGTH / 2;
  if (hi < lo) return [];
  const crateZ = PROP_KINDS.crate.halfExtents.z;
  const taken: [number, number][] = [
    ...hazards.map(hazardSpan),
    ...debrisAlong.map((d): [number, number] => [d - crateZ, d + crateZ]),
    ...(def.pickups ?? []).map((p): [number, number] => [p.along - 1, p.along + 1]),
  ];
  if (def.stop) taken.push([def.stop.along - STOP_PAD.z - STOP_HAZARD_CLEAR, def.stop.along + STOP_PAD.z + STOP_HAZARD_CLEAR]);
  const boxes: GroundBox[] = [];
  for (let i = 0; i < count; i++) {
    const along = lo + ((i + 0.5) / count) * (hi - lo);
    if (taken.some(([a, b]) => along + BUMP_LENGTH / 2 > a && along - BUMP_LENGTH / 2 < b)) continue;
    const s = surfaceAt(along);
    boxes.push({ center: offsetFrom(s, 0, BUMP_HEIGHT / 2), halfExtents: vec3(ROAD_WIDTH / 2, BUMP_HEIGHT / 2, BUMP_LENGTH / 2), rot: yawPitchQuat(s.yaw, s.pitch), surface, bump: true });
  }
  return boxes;
}

function buildRoad(def: Extract<SegmentDef, { type: 'road' }>): LocalSegment {
  const curve = def.curve ?? 0;
  const slope = def.slope ?? 0;
  if (!(def.length > 0)) throw new Error('A road needs a positive length');
  if (curve !== 0 && Math.abs(slope) > CURVE_MAX_SLOPE) throw new Error(`A curve may slope at most ${CURVE_MAX_SLOPE} degrees`);
  checkCount(def.debris, 'Debris');
  checkCount(def.bumps, 'Bumps');
  const roadSurface: Surface = def.surface === 'dirt' ? 'dirt' : 'road';
  // A curve with a slope given, 0 included, is a fine curve: it can climb, and meet a sloped road.
  const fine = curve !== 0 && def.slope !== undefined;
  const pieces = roadPieces(def.length, curve, slope, roadSurface, undefined, fine);
  const overlap = curve === 0 ? 0 : fine ? (piece: Piece) => (ROAD_WIDTH / 2) * Math.tan(Math.abs(piece.turn) / 2) : ROAD_JOINT_OVERLAP;
  const last = pieces[pieces.length - 1]!;
  const routeLength = last.alongStart + last.horizontal;
  if (routeLength < SEGMENT_MIN_LENGTH) throw new Error(`A segment's route must be at least ${SEGMENT_MIN_LENGTH} m`);
  const surfaceAt = surfaceOnPieces(pieces);
  const id = idCounter();
  const props: Placed[] = [];
  // Debris starts past the RV standing on the checkpoint spawn, so none lands on a player slot there.
  const from = SEGMENT_SPAWN_INSET + VEHICLES.rv.halfExtents.z + PROP_KINDS.crate.halfExtents.z;
  const debrisSlots = evenSlots(def.debris ?? 0, routeLength - from);
  const hazards = checkHazards(def, routeLength, debrisSlots.map((slot) => from + slot.along));
  for (const slot of debrisSlots) {
    const s = surfaceAt(from + slot.along);
    props.push({ id: id('crate'), kind: 'crate', pose: { pos: offsetFrom(s, (slot.side * ROAD_WIDTH) / 4), rot: yawPitchQuat(s.yaw, s.pitch) } });
  }
  const walls: Box[] = [];
  const anchors: Placed[] = [];
  const patches: GroundBox[] = [];
  for (const h of hazards) placeHazard(h, surfaceAt, id, props, walls, anchors, patches, fine ? pieces : undefined);
  patches.push(...bumpBoxes(def, hazards, debrisSlots.map((slot) => from + slot.along), routeLength, surfaceAt, roadSurface));
  const seg: LocalSegment = {
    ground: [...roadBoxes(pieces, overlap), ...shoulderBoxes(pieces, ROAD_WIDTH, fine), ...patches],
    walls,
    props,
    pickups: [],
    anchors,
    stops: [],
    coins: [],
    decor: [],
    width: ROAD_WIDTH,
    route: routeOf(pieces, fine),
    exit: { pos: endOf(last), yaw: curve },
    surfaceAt,
    debrisAlong: debrisSlots.map((slot) => from + slot.along),
  };
  addExtras(def, curve === 0 && slope === 0, surfaceAt, routeLength, id, seg);
  return seg;
}

// The entry, then the end of every piece; of a fine curve only of enough to keep the route to it, since its end pieces are far finer than needed.
function routeOf(pieces: Piece[], sparse = false): [number, number][] {
  const route: [number, number][] = [[0, 0]];
  let turned = 0;
  let run = 0;
  pieces.forEach((piece, i) => {
    turned += Math.abs(piece.turn);
    run += piece.length;
    const next = pieces[i + 1];
    if (sparse && next && turned + Math.abs(next.turn) <= FINE_ROUTE_YAW && run + next.length <= ROAD_PIECE_LENGTH) return;
    route.push([endOf(piece).x, endOf(piece).z]);
    turned = 0;
    run = 0;
  });
  return route;
}
const routeLengthOf = (pieces: Piece[]): number => {
  const last = pieces[pieces.length - 1]!;
  return last.alongStart + last.horizontal;
};

function finish(
  pieces: Piece[],
  parts: Pick<LocalSegment, 'ground' | 'walls' | 'props' | 'anchors' | 'decor'> & { width: number },
  def: SegmentExtras,
  id: (kind: string) => string,
): LocalSegment {
  const routeLength = routeLengthOf(pieces);
  if (routeLength < SEGMENT_MIN_LENGTH) throw new Error(`A segment's route must be at least ${SEGMENT_MIN_LENGTH} m`);
  const surfaceAt = surfaceOnPieces(pieces);
  const seg: LocalSegment = {
    ...parts,
    pickups: [],
    stops: [],
    coins: [],
    route: routeOf(pieces),
    exit: { pos: endOf(pieces[pieces.length - 1]!), yaw: 0 },
    surfaceAt,
  };
  addExtras(def, false, surfaceAt, routeLength, id, seg);
  return seg;
}

// A wall along one edge: the inner face at `inner`, the thickness outward, from the ground top up to `height`.
function edgeWall(side: -1 | 1, inner: number, height: number, length: number): Box {
  return {
    center: vec3(side * (inner + WALL_THICKNESS / 2), height / 2, -length / 2),
    halfExtents: vec3(WALL_THICKNESS / 2, height / 2, length / 2),
    rot: yawQuat(0),
  };
}

function checkCount(count: number | undefined, what: string): void {
  if (count !== undefined && !(Number.isInteger(count) && count >= 0)) throw new Error(`${what} must be a non-negative whole number`);
}

function checkLength(length: number, what: string): void {
  if (!(length > 0)) throw new Error(`${what} needs a positive length`);
}

function buildAlley(def: Extract<SegmentDef, { type: 'alley' }>): LocalSegment {
  checkLength(def.length, 'An alley');
  if (!(def.clutter >= 0 && def.clutter <= 1)) throw new Error('Alley clutter is a density from 0 to 1');
  const pieces = roadPieces(def.length, 0, 0);
  const routeLength = routeLengthOf(pieces);
  if (routeLength < SEGMENT_MIN_LENGTH) throw new Error(`A segment's route must be at least ${SEGMENT_MIN_LENGTH} m`);
  const surfaceAt = surfaceOnPieces(pieces);
  const id = idCounter();
  const kinds: PropKind[] = ['crate', 'cart', 'scooter'];
  const count = Math.floor((def.clutter * def.length) / ALLEY_CLUTTER_SPACING + 1e-9);
  // Clutter starts past the RV standing on the checkpoint spawn, so none lands on a player slot there.
  const from = SEGMENT_SPAWN_INSET + VEHICLES.rv.halfExtents.z + Math.max(...kinds.map((k) => PROP_KINDS[k].halfExtents.z));
  const props = evenSlots(count, routeLength - from).map((slot, i): Placed => {
    const kind = kinds[i % kinds.length]!;
    const lateral = slot.side * (ALLEY_WIDTH / 2 - PROP_KINDS[kind].halfExtents.x - ALLEY_WALL_CLEARANCE);
    return { id: id(kind), kind, pose: { pos: offsetFrom(surfaceAt(from + slot.along), lateral), rot: yawQuat(0) } };
  });
  return finish(
    pieces,
    {
      ground: roadBoxes(pieces, 0, ALLEY_WIDTH),
      walls: [edgeWall(-1, ALLEY_WIDTH / 2, ALLEY_WALL_HEIGHT, routeLength), edgeWall(1, ALLEY_WIDTH / 2, ALLEY_WALL_HEIGHT, routeLength)],
      props,
      anchors: [],
      decor: [],
      width: ALLEY_WIDTH,
    },
    def,
    id,
  );
}

function buildSand(def: Extract<SegmentDef, { type: 'sand' }>): LocalSegment {
  checkLength(def.length, 'A sand segment');
  checkCount(def.palms, 'Palms');
  let pieces: Piece[];
  if (def.reversed) {
    const sand: Piece = { start: vec3(0, 0, 0), yaw: 0, pitch: 0, length: def.length, alongStart: 0, horizontal: def.length, surface: 'sand', turn: 0 };
    pieces = [sand, ...roadPieces(SAND_APRON, 0, 0, 'road', sand)];
  } else {
    const apron = roadPieces(SAND_APRON, 0, 0);
    const start = endOf(apron[apron.length - 1]!);
    pieces = [...apron, { start, yaw: 0, pitch: 0, length: def.length, alongStart: routeLengthOf(apron), horizontal: def.length, surface: 'sand', turn: 0 }];
  }
  const routeLength = routeLengthOf(pieces);
  const surfaceAt = surfaceOnPieces(pieces);
  const id = idCounter();
  const anchors = evenSlots(def.palms, routeLength).map(
    (slot): Placed => ({
      id: id('palm'),
      kind: 'palm',
      pose: { pos: offsetFrom(surfaceAt(slot.along), slot.side * (ROAD_WIDTH / 2 + PALM_OFFSET)), rot: yawQuat(0) },
    }),
  );
  const { reversed: _reversed, ...extras } = def;
  return finish(pieces, { ground: [...roadBoxes(pieces, 0), ...shoulderBoxes(pieces)], walls: [], props: [], anchors, decor: [], width: ROAD_WIDTH }, extras, id);
}

function buildFord(def: Extract<SegmentDef, { type: 'ford' }>): LocalSegment {
  checkLength(def.width, 'A ford');
  checkCount(def.rocks, 'Rocks');
  if (def.width < SEGMENT_MIN_LENGTH) throw new Error(`A segment's route must be at least ${SEGMENT_MIN_LENGTH} m`);
  const bed: Piece = { start: vec3(0, 0, 0), yaw: 0, pitch: 0, length: def.width, alongStart: 0, horizontal: def.width, surface: 'riverbed', turn: 0 };
  const surfaceAt = surfaceOnPieces([bed]);
  const id = idCounter();
  // Rocks start past the RV standing on the checkpoint spawn, so none lands under a wheel there.
  const from = SEGMENT_SPAWN_INSET + VEHICLES.rv.halfExtents.z + FORD_ROCK.z;
  const walls = evenSlots(def.rocks, def.width - FORD_ROCK.z - from).map(
    (slot): Box => ({
      center: offsetFrom(surfaceAt(from + slot.along), slot.side * FORD_ROCK_LATERAL, FORD_ROCK.y),
      halfExtents: FORD_ROCK,
      rot: yawQuat(0),
    }),
  );
  const water: Placed = {
    id: id('water'),
    kind: 'water',
    pose: { pos: surfaceAt(def.width / 2).pos, rot: yawQuat(0) },
    size: vec3(ROAD_WIDTH / 2, WATER_HALF_THICKNESS, def.width / 2),
  };
  return finish([bed], { ground: roadBoxes([bed], 0), walls, props: [], anchors: [], decor: [water], width: ROAD_WIDTH }, def, id);
}

function buildBank(def: Extract<SegmentDef, { type: 'bank' }>): LocalSegment {
  if (!(def.height > 0)) throw new Error('A bank needs a positive height');
  checkCount(def.anchors, 'Bank anchors');
  if (!(def.gradient > 0 && def.gradient < 90)) throw new Error('A bank needs a gradient between 0 and 90 degrees');
  let pieces: Piece[];
  let topStart: number;
  if (def.reversed) {
    const top = roadPieces(BANK_TOP, 0, 0);
    const ramp = roadPieces(def.height / Math.sin(degToRad(def.gradient)), 0, -def.gradient, 'gravel', top[top.length - 1]);
    pieces = [...top, ...ramp, ...roadPieces(BANK_APPROACH, 0, 0, 'road', ramp[ramp.length - 1])];
    topStart = 0;
  } else {
    const approach = roadPieces(BANK_APPROACH, 0, 0);
    const ramp = roadPieces(def.height / Math.sin(degToRad(def.gradient)), 0, def.gradient, 'gravel', approach[approach.length - 1]);
    const top = roadPieces(BANK_TOP, 0, 0, 'road', ramp[ramp.length - 1]);
    pieces = [...approach, ...ramp, ...top];
    topStart = top[0]!.alongStart;
  }
  const surfaceAt = surfaceOnPieces(pieces);
  const id = idCounter();
  // Boulders alternate sides; each further pair sits further on (counted from the far end of the top when the bank is driven down).
  const anchors = Array.from({ length: def.anchors }, (_, i): Placed => {
    const side = i % 2 === 0 ? -1 : 1;
    const run = BOULDER_FIRST_ALONG + BOULDER_PAIR_SPACING * Math.floor(i / 2);
    if (run > BANK_TOP) throw new Error('Too many boulders for the top of the bank');
    const along = def.reversed ? topStart + BANK_TOP - run : topStart + run;
    const lateral = (def.reversed ? -side : side) * (ROAD_WIDTH / 2 - BOULDER_EDGE_INSET);
    return { id: id('boulder'), kind: 'boulder', pose: { pos: offsetFrom(surfaceAt(along), lateral), rot: yawQuat(0) } };
  });
  const { anchors: _count, reversed: _reversed, ...extras } = def;
  return finish(pieces, { ground: [...roadBoxes(pieces, 0), ...shoulderBoxes(pieces)], walls: [], props: [], anchors, decor: [], width: ROAD_WIDTH }, extras, id);
}

function buildPit(def: Extract<SegmentDef, { type: 'pit' }>): LocalSegment {
  const gradientOut = def.gradientOut ?? def.gradient;
  if (!(def.depth > 0)) throw new Error('A pit needs a positive depth');
  checkCount(def.anchors, 'Pit anchors');
  for (const g of [def.gradient, gradientOut]) if (!(g > 0 && g < 90)) throw new Error('A pit needs gradients between 0 and 90 degrees');
  // The step limit of courses.test.ts breaks above about 33.7 degrees.
  if (gradientOut > 33) throw new Error('A pit exit may be at most 33 degrees');
  // The RV's length plus margin.
  if (!(def.floor >= 4)) throw new Error('A pit floor must be at least 4 m');
  const approach = roadPieces(PIT_APPROACH, 0, 0);
  const descent = roadPieces(def.depth / Math.sin(degToRad(def.gradient)), 0, -def.gradient, 'gravel', approach[approach.length - 1]);
  const floor = roadPieces(def.floor, 0, 0, 'road', descent[descent.length - 1]);
  const climb = roadPieces(def.depth / Math.sin(degToRad(gradientOut)), 0, gradientOut, 'gravel', floor[floor.length - 1]);
  const exit = roadPieces(PIT_EXIT, 0, 0, 'road', climb[climb.length - 1]);
  const pieces = [...approach, ...descent, ...floor, ...climb, ...exit];
  const surfaceAt = surfaceOnPieces(pieces);
  const exitStart = exit[0]!.alongStart;
  const id = idCounter();
  const anchors = Array.from({ length: def.anchors }, (_, i): Placed => {
    const side = i % 2 === 0 ? -1 : 1;
    const along = exitStart + PIT_ANCHOR_FIRST_ALONG + PIT_ANCHOR_PAIR_SPACING * Math.floor(i / 2);
    if (along > exitStart + PIT_EXIT) throw new Error('Too many boulders for the exit of the pit');
    return { id: id('boulder'), kind: 'boulder', pose: { pos: offsetFrom(surfaceAt(along), side * (ROAD_WIDTH / 2 - BOULDER_EDGE_INSET)), rot: yawQuat(0) } };
  });
  const { anchors: _count, ...extras } = def;
  const built = finish(pieces, { ground: [...roadBoxes(pieces, 0), ...shoulderBoxes(pieces)], walls: [], props: [], anchors, decor: [], width: ROAD_WIDTH }, extras, id);
  return def.depth >= LOW_GEAR_PIT_DEPTH ? { ...built, lowGear: [pitZone(descent[0]!.alongStart, exitStart)] } : built;
}

function buildRoadworks(def: Extract<SegmentDef, { type: 'roadworks' }>): LocalSegment {
  checkLength(def.length, 'A roadworks segment');
  checkCount(def.obstacles, 'Obstacles');
  const rows = Math.ceil(def.obstacles / ROADWORKS_ROW);
  if (rows > 0 && def.length < ROADWORKS_FIRST_ROW + (rows - 1) * ROADWORKS_ROW_SPACING + ROADWORKS_LAST_ROW_CLEARANCE) {
    throw new Error(`${def.obstacles} obstacles do not fit in ${def.length} m of roadworks`);
  }
  const pieces = roadPieces(def.length, 0, 0);
  const routeLength = routeLengthOf(pieces);
  const surfaceAt = surfaceOnPieces(pieces);
  const id = idCounter();
  const props = Array.from({ length: def.obstacles }, (_, i): Placed => {
    const along = ROADWORKS_FIRST_ROW + Math.floor(i / ROADWORKS_ROW) * ROADWORKS_ROW_SPACING;
    const lateral = ((i % ROADWORKS_ROW) - (ROADWORKS_ROW - 1) / 2) * ROADWORKS_BARRIER_SPACING;
    return { id: id('barrier'), kind: 'barrier', pose: { pos: offsetFrom(surfaceAt(along), lateral), rot: yawQuat(0) } };
  });
  const walls = [edgeWall(-1, ROAD_WIDTH / 2, FENCE_HEIGHT, routeLength), edgeWall(1, ROAD_WIDTH / 2, FENCE_HEIGHT, routeLength)];
  return finish(pieces, { ground: [...roadBoxes(pieces, 0), ...shoulderBoxes(pieces)], walls, props, anchors: [], decor: [], width: ROAD_WIDTH }, def, id);
}

// The shortest bridge: an abutment and a bank at each end.
export const BRIDGE_MIN_LENGTH = 2 * (BRIDGE_ABUTMENT + BRIDGE_BANK_RUN);

// A railing along each edge, one box per piece so it follows a pit; the boxes overlap at the joints.
function railBoxes(pieces: Piece[]): Box[] {
  const lateral = ROAD_WIDTH / 2 + BRIDGE_RAIL_THICKNESS / 2;
  return pieces.flatMap((piece) => {
    const rot = yawPitchQuat(piece.yaw, piece.pitch);
    const total = piece.length + 0.4;
    return ([-1, 1] as const).map((side) => ({
      center: add(piece.start, rotate(rot, vec3(side * lateral, BRIDGE_RAIL_HEIGHT / 2, -piece.length / 2))),
      halfExtents: vec3(BRIDGE_RAIL_THICKNESS / 2, BRIDGE_RAIL_HEIGHT / 2, total / 2),
      rot,
    }));
  });
}

function buildBridge(def: Extract<SegmentDef, { type: 'bridge' }>): LocalSegment {
  if (def.stop) throw new Error('A bridge takes no stop');
  const loose = def as { hazards?: unknown; bumps?: unknown };
  if (loose.hazards !== undefined || loose.bumps !== undefined) throw new Error('A bridge takes no mud, rocks, hazards or bumps');
  if (!(def.length >= BRIDGE_MIN_LENGTH)) throw new Error(`A bridge must be at least ${BRIDGE_MIN_LENGTH} m`);
  const id = idCounter();
  let pieces: Piece[];
  const anchors: Placed[] = [];
  const lowGear: Box[] = [];
  if (def.broken) {
    const { depth, floor: floorLength, anchors: count } = DEEP_PIT;
    const deepOut = DEEP_PIT.gradientOut ?? DEEP_PIT.gradient;
    const [gradient, gradientOut] = def.reversed ? [deepOut, DEEP_PIT.gradient] : [DEEP_PIT.gradient, deepOut];
    const core = depth / Math.tan(degToRad(gradient)) + floorLength + depth / Math.tan(degToRad(gradientOut));
    const approachLength = def.length - core - PIT_EXIT;
    if (approachLength < PIT_APPROACH) throw new Error(`A broken bridge must be at least ${PIT_APPROACH + core + PIT_EXIT} m`);
    const approach = roadPieces(approachLength, 0, 0);
    const descent = roadPieces(depth / Math.sin(degToRad(gradient)), 0, -gradient, 'gravel', approach[approach.length - 1]);
    const floor = roadPieces(floorLength, 0, 0, 'road', descent[descent.length - 1]);
    const climb = roadPieces(depth / Math.sin(degToRad(gradientOut)), 0, gradientOut, 'gravel', floor[floor.length - 1]);
    const exit = roadPieces(PIT_EXIT, 0, 0, 'road', climb[climb.length - 1]);
    pieces = [...approach, ...descent, ...floor, ...climb, ...exit];
    const at = surfaceOnPieces(pieces);
    const exitStart = exit[0]!.alongStart;
    lowGear.push(pitZone(descent[0]!.alongStart, exitStart));
    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const along = exitStart + PIT_ANCHOR_FIRST_ALONG + PIT_ANCHOR_PAIR_SPACING * Math.floor(i / 2);
      anchors.push({ id: id('boulder'), kind: 'boulder', pose: { pos: offsetFrom(at(along), side * (ROAD_WIDTH / 2 - BOULDER_EDGE_INSET)), rot: yawQuat(0) } });
    }
  } else {
    pieces = roadPieces(def.length, 0, 0);
  }
  const { broken: _broken, reversed: _reversed, ...extras } = def;
  const built = finish(pieces, { ground: roadBoxes(pieces, 0), walls: railBoxes(pieces), props: [], anchors, decor: [], width: ROAD_WIDTH }, extras, id);
  return lowGear.length > 0 ? { ...built, lowGear } : built;
}

// The along range (m, horizontal) that the extras of a segment are placed in: the same as the surfaceAt domain of its built segment.
export function segmentAlongLength(def: SegmentDef): number {
  const run = (depth: number, gradient: number): number => depth / Math.tan(degToRad(gradient));
  switch (def.type) {
    case 'road':
      return def.length * Math.cos(degToRad(def.slope ?? 0));
    case 'alley':
    case 'roadworks':
    case 'bridge':
      return def.length;
    case 'sand':
      return SAND_APRON + def.length;
    case 'ford':
      return def.width;
    case 'bank':
      return BANK_APPROACH + run(def.height, def.gradient) + BANK_TOP;
    case 'pit':
      return PIT_APPROACH + run(def.depth, def.gradient) + def.floor + run(def.depth, def.gradientOut ?? def.gradient) + PIT_EXIT;
  }
}

export function buildSegment(def: SegmentDef): LocalSegment {
  switch (def.type) {
    case 'road':
      return buildRoad(def);
    case 'alley':
      return buildAlley(def);
    case 'sand':
      return buildSand(def);
    case 'ford':
      return buildFord(def);
    case 'bank':
      return buildBank(def);
    case 'pit':
      return buildPit(def);
    case 'roadworks':
      return buildRoadworks(def);
    case 'bridge':
      return buildBridge(def);
  }
}
