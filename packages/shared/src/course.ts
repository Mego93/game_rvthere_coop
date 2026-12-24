import type { Surface } from './constants';
import type { RoomPlace } from './courses/palaisLayout';
import type { Pose, Quat, Vec3 } from './math';
import type { EnemyEvent } from './enemies';
import type { TrafficKind, TrafficLane } from './traffic';
import type { SpotKind } from './story/days';
import type { SoukKind } from './story/souk';

export interface Box {
  center: Vec3;
  halfExtents: Vec3;
  rot: Quat;
  // A rock of a rocks hazard: a wall box the client draws as its boulder, not as a wall.
  rock?: true;
  // Never drawn: what is there is drawn by the client from its own list.
  unseen?: true;
  // A road bump: ground that sits on top of the road surface.
  bump?: true;
}

export interface GroundBox extends Box {
  surface: Surface;
}

// A walkable heightfield. Heights are row-major vertices, (rows + 1) x (cols + 1) values at index `zi * (cols + 1) + xi`, over the square from (x0, z0) to (x0 + cols * cell, z0 + rows * cell). Patches never overlap.
export interface GroundPatch {
  id: string;
  x0: number;
  z0: number;
  cell: number;
  cols: number;
  rows: number;
  heights: number[];
  surface: Surface;
}

// Anything placed in the course. `kind` tells the client what to draw.
export interface Placed {
  id: string;
  kind: string;
  pose: Pose;
  // Half extents, for decor drawn as a box (water).
  size?: Vec3;
}

export interface ServiceStop {
  id: string;
  kind: 'fuel' | 'garage';
  zone: Box;
  operatePoint: Vec3;
  shopCounter: Vec3 | null;
}

export interface Checkpoint {
  id: string;
  trigger: Box;
  // A pose on the ground. The vehicle spawns above it by its ride height.
  spawn: Pose;
  // Souleyman stands here and greets the crew; every checkpoint saves, only these have the figure.
  figure?: true;
}

// A place where `use` does something in a story world; `pos` is on the ground.
export interface Spot {
  id: string;
  kind: SpotKind;
  pos: Vec3;
  radius: number;
}

// Where a seller stands by their stall; `goods` is what the stall sells.
export interface SellerPost {
  id: string;
  areaId: string;
  goods: SoukKind;
  pos: Vec3;
  yaw: number;
}

export interface Market {
  posts: SellerPost[];
  // Closed walks the crowd follows, as ground points.
  loops: [x: number, z: number][][];
  // Where no seller approaches anyone.
  quiet: Box[];
}

export type BlockageKind = 'scooter' | 'cart' | 'argument';

export interface Blockage {
  kind: BlockageKind;
  // The middle of the way through, on the ground, and the heading of the route there.
  pos: Vec3;
  yaw: number;
  // Ids in `props` of what stands in the way; none for the argument.
  props: string[];
  // Where the two men stand, for the argument.
  men?: [Vec3, Vec3];
}

export interface JamQueue {
  // Index in `blockages` of the one whose opening moves this queue up.
  blockage: number;
  // The centre line of the route through it in driving order, as ground points.
  points: [x: number, z: number][];
  // `along` m of `points`; `side` of the way through, -1 left and 1 right of the driving direction.
  vehicles: { along: number; side: -1 | 1; kind: TrafficKind }[];
}

// Wednesday's way to the riad. `blockages` are in the order of the drive: scooter, cart, argument.
export interface CourseJam {
  // The riad's door on the pavement, and the marked place where the car is left.
  door: Vec3;
  stop: Box;
  blockages: Blockage[];
  queues: JamQueue[];
  // The riad on the map.
  marker: Vec3;
}

// Where the massage holds each friend, by table order: his table while the song plays, his chair at the tea.
export interface CourseRiad {
  tables: RoomPlace[];
  tea: RoomPlace[];
}

export interface BuiltCourse {
  id: string;
  // The name the lobby shows, for a course with no def.
  label?: string;
  ground: GroundBox[];
  // Uneven walkable ground, validated by withTerrain (terrain.ts).
  terrain?: GroundPatch[];
  walls: Box[];
  props: Placed[];
  pickups: Placed[];
  anchors: Placed[];
  stops: ServiceStop[];
  coins: Placed[];
  decor: Placed[];
  checkpoints: Checkpoint[];
  // Along-route spans (m) of the bridges; the land under each is sunk (see corridor.ts).
  ravines: { from: number; to: number }[];
  // Where a vehicle with a crawl gear uses it: around each deep pit and broken bridge.
  lowGear?: Box[];
  route: [x: number, z: number][];
  finish: Box;
  // 'players': the world is won when every alive present player stands in `finish`, not when the vehicle does (an on-foot course, whose vehicle is parked in the finish; no fuel is used).
  finishBy?: 'players';
  // Where players start and respawn, instead of beside the vehicle; `yaw` turns the vehicle's spawn slots (an on-foot course).
  playerStart?: { pos: Vec3; yaw: number };
  killPlaneY: number;
  targetTime: number;
  // Enemy plan inputs carried from the course def: the event multiplier, and the last share of the route with double events.
  enemyDensity?: number;
  enemyCityShare?: number;
  // Fixed enemy events, sorted by `along` (m of `route`), each with its spawn point `at`; they replace the plan drawn from the route.
  enemySpawns?: EnemyEvent[];
  // Enemies find their way on a walk grid (enemyNav.ts) instead of running straight at a friend.
  enemyNav?: true;
  // Along-route spans (m) with no ambient animals, sorted and disjoint; only on courses that opt in.
  ambient?: { blocked: { from: number; to: number }[] };
  // Present on courses that opt in to the solid land beside the road: the along-route spans (m) of the obstacles that get a berm, sorted and disjoint, and the index in `walls` where the obstacle walls and caps start (they are not drawn).
  // Story worlds only: where `use` emits a spot event.
  spots?: Spot[];
  // Parts of a world that count as visited once a friend stands in them.
  areas?: { id: string; box: Box }[];
  // Sellers and a crowd walk this course (sellers.ts); story worlds only.
  market?: Market;
  // Tuesday's drive: the parking space, the yaw of its kerb line, the restaurant's door, the parked neighbours (indices in `walls`) and the traffic's lanes.
  quarter?: { bay: Box; bayYaw: number; door: Vec3; neighbours: number[]; lanes: TrafficLane[] };
  jam?: CourseJam;
  riad?: CourseRiad;
  // Water across the road, where the tyres hold less.
  puddles?: Box[];
  // The vehicle stands where it is: nobody boards or pushes it.
  parked?: true;
  // Golf worlds: the tee, where the player on turn stands (the origin of field coordinates).
  golf?: { tee: Vec3 };
  corridor?: { obstacles: { from: number; to: number }[]; wallsFrom: number };
}
