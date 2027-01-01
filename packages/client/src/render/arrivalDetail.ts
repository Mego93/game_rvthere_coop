import * as THREE from 'three';

// The arrival draws hundreds of things in a few merged meshes. Each thing (a piece) can be there in three levels of detail; as the camera walks, the mesh's index is filled again with what is near in full, what is far in fewer triangles, and nothing of what cannot be seen.

export const FULL = 1;
export const MID = 2;
export const FAR = 4;
export const EVERY = FULL | MID | FAR;
const BIT = [FULL, MID, FAR] as const;
const HIDDEN = -1;

// How big a piece must look, as its radius over its distance, to be drawn in full, in the middle version, and at all.
export interface DetailSteps {
  full: number;
  mid: number;
  gone: number;
}

export interface Point {
  x: number;
  y: number;
  z: number;
}
export interface Bounds {
  min: Point;
  max: Point;
}

interface Piece<G> {
  group: G;
  bounds: Bounds;
}

// A piece keeps the level it has until it is this much past a step, so that nothing flickers between two.
const SLACK = 1.12;

export class Pieces<G> {
  readonly list: Piece<G>[] = [];
  // The level each piece is drawn in: 0 full, 1 middle, 2 far, -1 not at all.
  readonly levels: number[] = [];

  add(group: G): number {
    this.list.push({ group, bounds: { min: { x: Infinity, y: Infinity, z: Infinity }, max: { x: -Infinity, y: -Infinity, z: -Infinity } } });
    return this.levels.push(0) - 1;
  }

  grow(piece: number, x: number, y: number, z: number): void {
    const { min, max } = this.list[piece]!.bounds;
    if (x < min.x) min.x = x;
    if (y < min.y) min.y = y;
    if (z < min.z) min.z = z;
    if (x > max.x) max.x = x;
    if (y > max.y) max.y = y;
    if (z > max.z) max.z = z;
  }

  choose(eye: Point, steps: DetailSteps, seen: (group: G, bounds: Bounds) => boolean): void {
    for (let i = 0; i < this.list.length; i++) {
      const { group, bounds } = this.list[i]!;
      this.levels[i] = seen(group, bounds) ? levelOf(eye, bounds, steps, this.levels[i]!) : HIDDEN;
    }
  }
}

// How far the camera may turn, in radians, before what lies behind it is worked out anew, and what is drawn past each side of the picture.
const TURN = 0.2;
const SIDE = 0.4;
// Steeper than this, up or down, the picture's corners reach all round.
const STEEP = 0.5;
// The wedge is cut by two planes, which takes less than a half turn.
const WIDEST = 1.55;
// What stands this near is always drawn, in metres.
const CLOSE = 4;

// Which way the camera that draws the arrival looks. It is known from the first frame drawn on; until then everything is ahead.
export class Gaze {
  camera: THREE.PerspectiveCamera | null = null;
  private readonly ahead = new THREE.Vector3();
  private yaw: number | null = null;
  // The two sides of the wedge that is drawn, as normals pointing into it: x and z of the left one, then of the right one.
  private sides: readonly number[] | null = null;

  follow(): void {
    if (!this.camera) return;
    this.camera.updateMatrixWorld();
    const { x, y, z } = this.camera.getWorldDirection(this.ahead);
    const up = Math.tan((this.camera.fov * Math.PI) / 360);
    const half = Math.min(WIDEST, Math.atan(up * this.camera.aspect) + TURN + SIDE);
    // How far round the corners of a tilted picture reach.
    const ahead = Math.sqrt(1 - y * y) - up * Math.abs(y);
    if (Math.abs(y) > STEEP || ahead <= 0 || Math.atan((up * this.camera.aspect) / ahead) + TURN > half) {
      this.yaw = this.sides = null;
      return;
    }
    const yaw = Math.atan2(x, z);
    if (this.yaw !== null && Math.abs(Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw))) <= TURN) return;
    this.yaw = yaw;
    const [a, b] = [yaw - half, yaw + half];
    this.sides = [Math.cos(a), -Math.sin(a), -Math.cos(b), Math.sin(b)];
  }

  sees(eye: Point, { min, max }: Bounds): boolean {
    if (!this.sides) return true;
    if (min.x - eye.x < CLOSE && eye.x - max.x < CLOSE && min.z - eye.z < CLOSE && eye.z - max.z < CLOSE) return true;
    for (let i = 0; i < 4; i += 2) {
      const nx = this.sides[i]!;
      const nz = this.sides[i + 1]!;
      if (nx * ((nx > 0 ? max.x : min.x) - eye.x) + nz * ((nz > 0 ? max.z : min.z) - eye.z) < 0) return false;
    }
    return true;
  }
}

function levelOf(eye: Point, { min, max }: Bounds, steps: DetailSteps, now: number): number {
  const radius = Math.hypot(max.x - min.x, max.y - min.y, max.z - min.z) / 2;
  const dx = Math.max(min.x - eye.x, 0, eye.x - max.x);
  const dy = Math.max(min.y - eye.y, 0, eye.y - max.y);
  const dz = Math.max(min.z - eye.z, 0, eye.z - max.z);
  const size = radius / Math.max(0.01, Math.hypot(dx, dy, dz));
  const past = (step: number, level: number) => size >= (now !== HIDDEN && now <= level ? step / SLACK : step);
  return past(steps.full, 0) ? 0 : past(steps.mid, 1) ? 1 : past(steps.gone, 2) ? 2 : HIDDEN;
}

// Where a piece's triangles lie in the mesh's whole index, and the levels they are part of.
export interface Part {
  piece: number;
  levels: number;
  start: number;
  count: number;
}

export class DetailMesh extends THREE.Mesh {
  private readonly whole: Uint32Array;
  private readonly shown: Int8Array;
  // Told which camera draws the mesh.
  gaze: Gaze | null = null;

  // The geometry's index holds every level of every piece.
  constructor(geometry: THREE.BufferGeometry, material: THREE.Material, private readonly parts: readonly Part[], private readonly pieces: Pieces<never> | Pieces<unknown>) {
    super(geometry, material);
    this.whole = Uint32Array.from(geometry.index!.array);
    this.shown = new Int8Array(parts.length).fill(HIDDEN);
    const index = new THREE.BufferAttribute(new Uint32Array(this.whole.length), 1);
    index.setUsage(THREE.DynamicDrawUsage);
    geometry.setIndex(index);
    // What it draws lies all round the camera.
    this.frustumCulled = false;
    this.refresh(true);
  }

  override onBeforeRender = (_renderer: unknown, _scene: unknown, camera: THREE.Camera): void => {
    if (this.gaze && (camera as THREE.PerspectiveCamera).isPerspectiveCamera) this.gaze.camera = camera as THREE.PerspectiveCamera;
  };

  refresh(force = false): void {
    let changed = force;
    for (let i = 0; i < this.parts.length; i++) {
      const part = this.parts[i]!;
      const level = this.pieces.levels[part.piece]!;
      const on = level !== HIDDEN && (part.levels & BIT[level]!) !== 0 ? 1 : 0;
      if (on === this.shown[i]) continue;
      this.shown[i] = on;
      changed = true;
    }
    if (!changed) return;
    const index = this.geometry.index!;
    const out = index.array as Uint32Array;
    let at = 0;
    // Neighbours are copied in one go.
    for (let i = 0; i < this.parts.length; i++) {
      if (this.shown[i] !== 1) continue;
      const start = this.parts[i]!.start;
      let end = start + this.parts[i]!.count;
      while (i + 1 < this.parts.length && this.shown[i + 1] === 1 && this.parts[i + 1]!.start === end) end += this.parts[++i]!.count;
      out.set(this.whole.subarray(start, end), at);
      at += end - start;
    }
    index.clearUpdateRanges();
    if (at > 0) index.addUpdateRange(0, at);
    index.needsUpdate = true;
    this.geometry.setDrawRange(0, at);
    this.visible = at > 0;
  }
}

// Collects the parts of one mesh as they are poured in.
export class PartList {
  readonly parts: Part[] = [];

  add(piece: number, levels: number, start: number, count: number): void {
    const last = this.parts[this.parts.length - 1];
    if (last && last.piece === piece && last.levels === levels && last.start + last.count === start) last.count += count;
    else if (count > 0) this.parts.push({ piece, levels, start, count });
  }
}
