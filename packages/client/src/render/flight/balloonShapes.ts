import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CLOTH_COLOURS, CLOTH_GLSL, clothCell, PLANK_CELL, WHITE_CELL, WICKER_CELL } from './cloth';
import { BASKET, DECK_HALF, GROUP_PROFILE, HIGH_PROFILE, LOW_PROFILE, TOP_RADIUS, type Profile } from './shared';

// The flight's balloons, one geometry each: y 0 where feet stand.

export type BalloonKind = 'low' | 'high';

// Where each burner's flame starts, over the standing place (under it, for a low one).
export const BURNERS = { group: { y: 2.82 }, high: { y: 2.86 }, low: { y: -12.55 } } as const;

const WICKER = 0xe0b888;
const LEATHER = 0x6b3b22;
const ROPE = 0x4a3a2c;
const STEEL = 0xa8957d;
const TRIM = 0xd99a48;
const BOTTLE = 0x3f6f86;
const BRASS = 0xc99a4a;
const PALE_WOOD = 0xf0d9b4;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const tint = new THREE.Color();
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

// Gathers parts that all end up in one geometry.
class Build {
  private parts: THREE.BufferGeometry[] = [];

  // sway: 0 still to 1 the loosest; heat: how much the burner's light reaches.
  constructor(
    private sway: (y: number) => number,
    private heat: (y: number) => number,
  ) {}

  add(source: THREE.BufferGeometry, colour: number | ((x: number, y: number, z: number) => number), cell = WHITE_CELL): void {
    const geometry = source.index ? source : indexed(source);
    const position = geometry.getAttribute('position');
    if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
    const at = clothCell(cell);
    const uv = geometry.getAttribute('uv');
    const uvs = new Float32Array(position.count * 2);
    const colours = new Float32Array(position.count * 3);
    const sway = new Float32Array(position.count);
    const heat = new Float32Array(position.count);
    for (let i = 0; i < position.count; i++) {
      const y = position.getY(i);
      const inside = cell !== WHITE_CELL && uv;
      uvs[i * 2] = at.u0 + at.du * (inside ? clamp01(uv.getX(i)) : 0.5);
      uvs[i * 2 + 1] = at.v0 + at.dv * (inside ? clamp01(uv.getY(i)) : 0.5);
      tint.setHex(typeof colour === 'number' ? colour : colour(position.getX(i), y, position.getZ(i)), THREE.SRGBColorSpace);
      tint.toArray(colours, i * 3);
      sway[i] = this.sway(y);
      heat[i] = this.heat(y);
    }
    geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
    geometry.setAttribute('sway', new THREE.BufferAttribute(sway, 1));
    geometry.setAttribute('heat', new THREE.BufferAttribute(heat, 1));
    this.parts.push(geometry);
  }

  done(): THREE.BufferGeometry {
    const out = mergeGeometries(this.parts)!;
    for (const part of this.parts) part.dispose();
    out.computeBoundingSphere();
    return out;
  }
}

function indexed(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  geometry.setIndex(Array.from({ length: geometry.getAttribute('position').count }, (_, i) => i));
  return geometry;
}

// A grid over u and v from 0 to 1, smooth all over.
function grid(cols: number, rows: number, at: (u: number, v: number) => THREE.Vector3, uv: (u: number, v: number) => [number, number] = (u, v) => [u, v]): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const index: number[] = [];
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= cols; i++) {
      const p = at(i / cols, j / rows);
      positions.push(p.x, p.y, p.z);
      uvs.push(...uv(i / cols, j / rows));
    }
  }
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const a = j * (cols + 1) + i;
      const c = a + cols + 1;
      index.push(a, a + 1, c + 1, a, c + 1, c);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

const tube = (points: THREE.Vector3[], radius: number, along: number, sides: number, closed = false) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, closed, 'centripetal'), along, radius, sides, closed);

function rod(from: THREE.Vector3, to: THREE.Vector3, radius: number, sides = 4): THREE.BufferGeometry {
  const along = to.clone().sub(from);
  const geometry = new THREE.CylinderGeometry(radius, radius, along.length(), sides, 1, true);
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(v3(0, 1, 0), along.normalize()));
  return geometry.translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2);
}

// A lathe in quarters, so that each takes its own stretch of the weave.
function turned(build: Build, profile: readonly (readonly [number, number])[], segments: number, colour: number, cell = WHITE_CELL): void {
  const points = profile.map(([r, y]) => new THREE.Vector2(r, y));
  for (let q = 0; q < 4; q++) {
    const geometry = new THREE.LatheGeometry(points, segments, (q * Math.PI) / 2, Math.PI / 2);
    if (cell !== WHITE_CELL) {
      const uv = geometry.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 0.4);
    }
    build.add(geometry, colour, cell);
  }
}

// The envelope between the mouth and the crown: gores bulging between their tapes, never past the profile.
function envelope(build: Build, profile: Profile, design: number, gores: number, across: number, rings: number): void {
  const spline = new THREE.SplineCurve(profile.map(([r, y]) => new THREE.Vector2(r, y)));
  const line = spline.getSpacedPoints(rings);
  const top = profile[profile.length - 1]![1];
  for (let gore = 0; gore < gores; gore++) {
    const geometry = grid(across, rings, (s, t) => {
      const j = Math.round(t * rings);
      const p = line[j]!;
      const angle = -((gore + s) / gores) * Math.PI * 2;
      const r = Math.max(0, p.x) * (0.95 + 0.05 * Math.sin(Math.PI * s) ** 0.8);
      return v3(Math.cos(angle) * r, Math.min(top, p.y), Math.sin(angle) * r);
    });
    const normal = geometry.getAttribute('normal');
    if (line[rings]!.x < 0.01) for (let i = 0; i <= across; i++) normal.setXYZ(rings * (across + 1) + i, 0, 1, 0);
    // Degenerate rows leave empty normals.
    for (let i = 0; i < normal.count; i++) if (Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i)) < 0.5) normal.setXYZ(i, 0, 1, 0);
    const uv = geometry.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (gore + uv.getX(i)) / gores, uv.getY(i));
    // A little shade drawn into each seam.
    build.add(geometry, (x, _, z) => (Math.abs(Math.sin((Math.atan2(z, x) * gores) / 2)) < 0.2 ? 0xd0d0d0 : 0xffffff), design);
    // Stitched load tape along each seam.
    build.add(
      grid(1, rings, (s, t) => {
        const p = line[Math.round(t * rings)]!;
        const r = Math.max(0, p.x) * 0.95 + 0.012;
        const angle = -(gore / gores) * Math.PI * 2 - ((s - 0.5) * 0.07) / Math.max(0.6, r);
        return v3(Math.cos(angle) * r, Math.min(top, p.y), Math.sin(angle) * r);
      }),
      LEATHER,
    );
  }
}

// The scoop under the mouth and the ring that holds it.
function skirt(build: Build, radius: number, y: number, height: number, colour: number, trim: number, segments: number): void {
  build.add(
    grid(segments, 2, (u, v) => {
      const angle = -u * Math.PI * 2;
      const r = radius * (0.86 + 0.14 * v + 0.025 * Math.sin(u * Math.PI * 16) * (1 - v));
      return v3(Math.cos(angle) * r, y - height * (1 - v), Math.sin(angle) * r);
    }),
    (x, _, z) => (Math.floor(((Math.atan2(z, x) + Math.PI) / (Math.PI * 2)) * 16 + 0.5) % 2 === 0 ? colour : tint.setHex(colour, THREE.SRGBColorSpace).multiplyScalar(0.55).getHex(THREE.SRGBColorSpace)),
  );
  build.add(new THREE.TorusGeometry(radius * 0.87, 0.035, 3, segments).rotateX(Math.PI / 2).translate(0, y - height, 0), trim);
  build.add(new THREE.TorusGeometry(radius, 0.05, 4, segments).rotateX(Math.PI / 2).translate(0, y, 0), LEATHER);
}

// A frame with two coils and their jets; y is the frame's height.
function burner(build: Build, y: number, half: number, lite: boolean): void {
  const corners = [v3(half, y, half), v3(-half, y, half), v3(-half, y, -half), v3(half, y, -half)];
  corners.forEach((c, i) => build.add(rod(c, corners[(i + 1) % 4]!, 0.035, 6), STEEL));
  build.add(rod(v3(-half, y, 0), v3(half, y, 0), 0.028, 6), STEEL);
  for (const x of [-0.2, 0.2]) {
    build.add(new THREE.CapsuleGeometry(0.075, 0.1, 2, lite ? 6 : 8).translate(x, y + 0.05, 0), STEEL);
    const coil = Array.from({ length: 25 }, (_, i) => {
      const a = (i / 24) * Math.PI * 5;
      return v3(x + Math.cos(a) * 0.13, y + 0.1 + (i / 24) * 0.17, Math.sin(a) * 0.13);
    });
    build.add(tube(coil, 0.018, lite ? 20 : 36, lite ? 3 : 4), BRASS);
  }
}

// A rounded rectangle's outline, anticlockwise seen from above.
function outline(hx: number, hz: number, r: number, steps: number): THREE.Vector3[] {
  const out: THREE.Vector3[] = [];
  const corners: [number, number, number][] = [[hx - r, -(hz - r), 0], [-(hx - r), -(hz - r), 1], [-(hx - r), hz - r, 2], [hx - r, hz - r, 3]];
  for (const [cx, cz, q] of corners) {
    for (let i = 0; i <= steps; i++) {
      const a = (q + i / steps) * (Math.PI / 2);
      out.push(v3(cx + Math.cos(a) * r, 0, cz - Math.sin(a) * r));
    }
  }
  return out;
}

// A flat floor with its boards, facing up.
function floor(build: Build, hx: number, hz: number, r: number, y: number): void {
  const edge = outline(hx, hz, r, 6);
  const geometry = new THREE.BufferGeometry();
  const points = [v3(0, 0, 0), ...edge];
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points.flatMap((p) => [p.x, y, p.z]), 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(points.flatMap(() => [0, 1, 0]), 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(points.flatMap((p) => [(p.x + hx) / (2 * hx), (p.z + hz) / (2 * hz)]), 2));
  geometry.setIndex(edge.flatMap((_, i) => [0, i + 1, ((i + 1) % edge.length) + 1]));
  build.add(geometry, 0xffffff, PLANK_CELL);
}

// A woven wall along a path on the ground, from y0 to y1, with its belly outward.
function wall(build: Build, path: THREE.Vector3[], y0: number, y1: number, thick: number, belly: number, closed: boolean, spacing = 0.3): void {
  const curve = new THREE.CatmullRomCurve3(path, closed, 'centripetal');
  const length = curve.getLength();
  const cols = Math.ceil(length / spacing);
  const points = curve.getSpacedPoints(cols);
  const sides = Array.from({ length: cols + 1 }, (_, i) => {
    const t = curve.getTangentAt(i / cols);
    return v3(t.z, 0, -t.x);
  });
  // Outward is away from the middle.
  const sign = sides[0]!.dot(points[0]!) < 0 ? -1 : 1;
  for (const face of [1, -1]) {
    const geometry = grid(
      cols,
      3,
      (u, v) => {
        const i = Math.round(u * cols);
        const out = sign * (face * (thick / 2) + belly * Math.sin(Math.PI * (0.15 + 0.7 * v)));
        return points[i]!.clone().addScaledVector(sides[i]!, out).setY(y0 + (y1 - y0) * v);
      },
      (u, v) => [(u * length) % 4.0001 / 4, (v * (y1 - y0)) / 1.2],
    );
    build.add(geometry, face === 1 ? WICKER : 0xc79a6c, WICKER_CELL);
  }
}

// The group's basket: four woven corners, open in the middle of each side.
function groupBasket(build: Build, lite: boolean): void {
  const { halfX, halfZ, wall: height, opening } = BASKET;
  const gap = opening / 2;
  floor(build, halfX + 0.04, halfZ + 0.04, 0.36, 0);
  wall(build, outline(halfX, halfZ, 0.35, 5), -0.28, -0.005, 0.1, 0.02, true, lite ? 0.6 : 0.4);
  build.add(tube(outline(halfX + 0.05, halfZ + 0.05, 0.38, 5), 0.06, lite ? 40 : 56, lite ? 4 : 6, true), LEATHER);
  build.add(tube(outline(halfX - 0.05, halfZ - 0.05, 0.3, 5).map((p) => p.setY(-0.28)), 0.07, lite ? 40 : 48, lite ? 3 : 5, true), LEATHER);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const r = 0.34;
      const path = [v3(sx * halfX, 0, sz * gap), v3(sx * halfX, 0, sz * (halfZ - r))];
      for (let i = 1; i < 6; i++) {
        const a = (i / 6) * (Math.PI / 2);
        path.push(v3(sx * (halfX - r + Math.cos(a) * r), 0, sz * (halfZ - r + Math.sin(a) * r)));
      }
      path.push(v3(sx * (halfX - r), 0, sz * halfZ), v3(sx * gap, 0, sz * halfZ));
      wall(build, path, 0, height, 0.11, 0.035, false, lite ? 0.32 : 0.22);
      build.add(tube(path.map((p) => p.clone().setY(height)), 0.095, lite ? 14 : 20, lite ? 5 : 7), LEATHER);
      for (const end of [path[0]!, path[path.length - 1]!]) {
        build.add(new THREE.CapsuleGeometry(0.085, height - 0.05, 2, lite ? 6 : 8).translate(end.x, height / 2, end.z), LEATHER);
        build.add(new THREE.SphereGeometry(0.1, lite ? 6 : 8, lite ? 4 : 6).translate(end.x, height, end.z), LEATHER);
      }
    }
  }
}

export function groupBalloon(lite: boolean): THREE.BufferGeometry {
  const [mouthR, mouthY] = GROUP_PROFILE[2]!;
  const build = new Build(
    (y) => clamp01((y - mouthY) / (22 - mouthY)),
    (y) => (y > mouthY - 0.8 ? 0.15 + 0.85 * Math.exp(-(y - mouthY) / 7) : 0.3 * clamp01(y / 2.6)),
  );
  envelope(build, GROUP_PROFILE.slice(2), 0, 24, lite ? 3 : 4, lite ? 24 : 28);
  skirt(build, mouthR, mouthY, 0.9, CLOTH_COLOURS[0]![1], TRIM, lite ? 24 : 40);
  groupBasket(build, lite);
  const top = BURNERS.group.y - 0.32;
  burner(build, top, 0.46, lite);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      // Padded uprights from the corners to the burner, then steel cables to the mouth.
      const head = v3(sx * 0.46, top, sz * 0.46);
      build.add(rod(v3(sx * 1.34, BASKET.wall, sz * 1.84), head, 0.038, 6), LEATHER);
      for (const turn of [-0.3, 0.3]) {
        const a = Math.atan2(sz, sx) + turn;
        build.add(rod(head, v3(Math.cos(a) * mouthR * 0.86, mouthY - 0.9, Math.sin(a) * mouthR * 0.86), 0.014), ROPE);
      }
      build.add(rod(v3(sx * 1.42, BASKET.wall, sz * 1.9), v3(sx * mouthR * 0.62, mouthY - 0.9, sz * mouthR * 0.62), 0.014), ROPE);
    }
  }
  // Gas bottles strapped in three corners; the pilot has the fourth.
  for (const [x, z] of [[-1.24, 1.72], [-1.24, -1.72], [1.24, -1.72]] as const) {
    build.add(new THREE.CapsuleGeometry(0.17, 0.46, 4, 12).translate(x, 0.42, z), BOTTLE);
    build.add(new THREE.TorusGeometry(0.175, 0.022, 4, 14).rotateX(Math.PI / 2).translate(x, 0.5, z), LEATHER);
    build.add(new THREE.TorusGeometry(0.07, 0.018, 4, 10).rotateX(Math.PI / 2).translate(x, 0.84, z), BRASS);
  }
  return build.done();
}

// A low one carries its own basket beneath, and its flat crown is a place to stand.
function lowBalloon(design: number, lite: boolean): THREE.BufferGeometry {
  const colours = CLOTH_COLOURS[design]!;
  const [, mouthY] = LOW_PROFILE[3]!;
  const mouthR = LOW_PROFILE[3]![0];
  const build = new Build(
    (y) => clamp01((-1 - y) / 13),
    (y) => (y > mouthY - 1 ? 0.12 + 0.88 * Math.exp(-(y - mouthY) / 5) : 0.35),
  );
  envelope(build, LOW_PROFILE.slice(3), design, lite ? 14 : 16, lite ? 3 : 4, lite ? 17 : 23);
  const segments = lite ? 24 : 40;
  // The crown: sewn rings of cloth, panel by panel.
  const bands: [number, number, number][] = [[1.62, TOP_RADIUS + 0.01, colours[1]], [1.18, 1.62, colours[2]], [0.62, 1.18, colours[0]], [0.5, 0.62, colours[2]], [0, 0.5, colours[1]]];
  for (const [inner, outer, colour] of bands) {
    const ring = new THREE.RingGeometry(inner, outer, segments, 1).rotateX(-Math.PI / 2);
    build.add(ring, (x, _, z) => {
      const panel = Math.floor(((Math.atan2(z, x) + Math.PI) / (Math.PI * 2)) * 16 - 0.001);
      return panel % 2 === 0 ? colour : new THREE.Color(colour).multiplyScalar(0.82).getHex();
    });
  }
  for (const [r, thick] of [[TOP_RADIUS, 0.07], [1.18, 0.018], [0.5, 0.03]] as const) {
    build.add(new THREE.TorusGeometry(r, thick, r === TOP_RADIUS ? 4 : 3, segments).rotateX(Math.PI / 2).translate(0, r === TOP_RADIUS ? 0 : -thick * 0.5, 0), r === TOP_RADIUS ? PALE_WOOD : LEATHER);
  }
  skirt(build, mouthR, mouthY, 0.45, colours[1], TRIM, lite ? 16 : 28);
  turned(build, [[0, -15], [0.82, -15], [0.93, -14.88], [1, -14.4], [0.97, -13.92], [0.7, -13.9], [0.68, -14.6]], lite ? 6 : 8, WICKER, WICKER_CELL);
  build.add(new THREE.TorusGeometry(0.92, 0.075, 6, lite ? 24 : 32).rotateX(Math.PI / 2).translate(0, -13.9, 0), LEATHER);
  burner(build, BURNERS.low.y - 0.3, 0.3, lite);
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + (k * Math.PI) / 2;
    build.add(rod(v3(Math.cos(a) * 0.88, -13.9, Math.sin(a) * 0.88), v3(Math.cos(a) * 0.72, mouthY - 0.45, Math.sin(a) * 0.72), 0.03), ROPE);
  }
  return build.done();
}

// A high one holds an open wooden deck, roped at its corners alone.
function highBalloon(design: number, lite: boolean): THREE.BufferGeometry {
  const colours = CLOTH_COLOURS[design]!;
  const [mouthR, mouthY] = HIGH_PROFILE[2]!;
  const build = new Build(
    (y) => clamp01((y - mouthY) / (15 - mouthY)),
    (y) => (y > mouthY - 1 ? 0.12 + 0.88 * Math.exp(-(y - mouthY) / 5) : 0.3 * clamp01(y / 2.6)),
  );
  envelope(build, HIGH_PROFILE.slice(2), design, lite ? 14 : 16, lite ? 3 : 4, lite ? 17 : 23);
  skirt(build, mouthR, mouthY, 0.45, colours[1], TRIM, lite ? 16 : 28);
  floor(build, DECK_HALF, DECK_HALF, 0.16, 0);
  wall(build, outline(DECK_HALF - 0.02, DECK_HALF - 0.02, 0.16, 3), -0.24, -0.02, 0.02, 0.015, true);
  build.add(tube(outline(DECK_HALF, DECK_HALF, 0.17, 4).map((p) => p.setY(-0.05)), 0.048, lite ? 36 : 56, lite ? 4 : 6, true), PALE_WOOD);
  build.add(tube(outline(DECK_HALF - 0.04, DECK_HALF - 0.04, 0.16, 4).map((p) => p.setY(-0.24)), 0.05, lite ? 24 : 40, lite ? 3 : 4, true), colours[1]);
  turned(build, [[0, -0.27], [1, -0.26], [DECK_HALF - 0.06, -0.22]], lite ? 4 : 6, 0x9c7350, WICKER_CELL);
  const top = BURNERS.high.y - 0.32;
  burner(build, top, 0.34, lite);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const corner = v3(sx * (DECK_HALF - 0.08), 0, sz * (DECK_HALF - 0.08));
      const mouth = v3(sx * mouthR * 0.66, mouthY - 0.45, sz * mouthR * 0.66);
      build.add(rod(corner, mouth, 0.028, 5), PALE_WOOD);
      build.add(new THREE.SphereGeometry(0.065, 8, 6).translate(corner.x, 0.02, corner.z), BRASS);
      build.add(rod(mouth, v3(sx * 0.34, top, sz * 0.34), 0.016), ROPE);
      // A little pennant tied to each rope.
      const tie = corner.clone().lerp(mouth, 0.7);
      build.add(
        grid(3, 1, (u, v) => tie.clone().add(v3(sx * u * 0.34, (v - 0.5) * 0.24 * (1 - u * 0.9) - u * 0.06, sz * (u * 0.1 + Math.sin(u * 6) * 0.03)))),
        colours[(sx + sz + 2) % 3]!,
      );
    }
  }
  return build.done();
}

export const strangerBalloon = (kind: BalloonKind, design: number, lite: boolean): THREE.BufferGeometry => (kind === 'low' ? lowBalloon(design, lite) : highBalloon(design, lite));

// A small one for the far sky: 15 m from basket to crown.
export function farBalloon(design: number): THREE.BufferGeometry {
  const build = new Build(
    () => 0,
    (y) => 1 - y / 15,
  );
  const spline = new THREE.SplineCurve(HIGH_PROFILE.slice(2).map(([r, y]) => new THREE.Vector2(r, y)));
  const line = spline.getSpacedPoints(9);
  build.add(
    grid(20, 9, (u, v) => {
      const p = line[Math.round(v * 9)]!;
      return v3(Math.cos(-u * Math.PI * 2) * p.x, p.y, Math.sin(-u * Math.PI * 2) * p.x);
    }),
    0xffffff,
    design,
  );
  build.add(new THREE.CylinderGeometry(0.7, 0.55, 0.9, 8).translate(0, 0.45, 0), WICKER);
  for (const x of [-0.6, 0.6]) build.add(rod(v3(x, 0.9, 0), v3(x * 1.6, 3.3, 0), 0.05, 3), ROPE);
  return build.done();
}

export type BalloonMaterial = THREE.MeshLambertMaterial & { uniforms: { time: { value: number }; calm: { value: number }; glow: { value: number } } };

// Cloth at dawn: violet in the shade, a warm rim toward the sun, the sun through it from behind, and the burner's light inside.
export function balloonMaterial(atlas: THREE.Texture): BalloonMaterial {
  const material = new THREE.MeshLambertMaterial({ map: atlas, vertexColors: true, side: THREE.DoubleSide }) as BalloonMaterial;
  const uniforms = { time: { value: 0 }, calm: { value: 0 }, glow: { value: 0 } };
  material.uniforms = uniforms;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float sway;\nattribute float heat;\nvarying float vHeat;\nuniform float time;\nuniform float calm;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vHeat = heat;
        {
          float phase = modelMatrix[3].x * 0.37 + modelMatrix[3].z * 0.53;
          float w = sway * sway * (1.0 - calm);
          float turn = w * 0.035 * sin(time * 0.31 + phase);
          transformed.xz = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * transformed.xz;
          transformed.x += w * 0.22 * sin(time * 0.7 + phase);
          transformed.z += w * 0.18 * sin(time * 0.53 + phase * 1.7);
        }`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vHeat;\nuniform float glow;\n${CLOTH_GLSL}`)
      // Past the atlas's own u, the shader draws the design.
      .replace('#include <map_fragment>', 'diffuseColor.rgb *= vMapUv.x > 2.0 ? clothColour(vMapUv) : texture2D(map, vMapUv).rgb;')
      .replace(
        '#include <opaque_fragment>',
        `{
          vec3 albedo = diffuseColor.rgb;
          vec3 eye = normalize(vViewPosition);
          // Violet light from the sky in the shade.
          outgoingLight += albedo * vec3(0.085, 0.06, 0.17);
          #if NUM_DIR_LIGHTS > 0
            vec3 toSun = directionalLights[0].direction;
            vec3 sunColour = directionalLights[0].color;
            float edge = pow(1.0 - abs(dot(normal, eye)), 2.6);
            float facing = max(0.0, dot(-eye, toSun));
            outgoingLight += sunColour * edge * (0.05 + 0.3 * facing) * (albedo * 0.7 + 0.18) * smoothstep(-0.35, 0.35, dot(normal, toSun) + facing);
            outgoingLight += albedo * sunColour * pow(facing, 2.0) * max(0.0, -dot(normal, toSun)) * 0.26;
          #endif
          // Inside the envelope the cloth is lit through.
          if (!gl_FrontFacing) outgoingLight = albedo * (vec3(0.34, 0.24, 0.26) + vec3(0.5, 0.27, 0.11) * vHeat);
          outgoingLight += (albedo * 0.85 + 0.04) * vec3(1.5, 0.62, 0.16) * glow * vHeat * vHeat;
        }
        #include <opaque_fragment>`,
      );
  };
  return material;
}
