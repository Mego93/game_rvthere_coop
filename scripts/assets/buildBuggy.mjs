// Builds models/sketchfab/buggy.glb and buggy-phone.glb: original geometry and livery. Run: node scripts/assets/buildBuggy.mjs
// Metres, ground at y 0, nose to -Z. Seats, steering wheel and wheels sit where packages/shared/src/vehicles.ts has them.
import { statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Document, NodeIO, getBounds } from '@gltf-transform/core';
import { KHRMeshQuantization } from '@gltf-transform/extensions';
import sharp from 'sharp';
import { ShapeUtils, Vector2 } from 'three';

const OUT = fileURLToPath(new URL('../../packages/client/public/models/sketchfab/', import.meta.url));

// ---------------------------------------------------------------- vectors
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a) => mul(a, 1 / (Math.hypot(...a) || 1));
const lerp = (a, b, t) => add(a, mul(sub(b, a), t));
const mirror = (p) => [-p[0], p[1], p[2]];

// sRGB hex to the linear colour glTF vertex colours are in.
const rgb = (hex) => [16, 8, 0].map((shift) => (((hex >> shift) & 255) / 255) ** 2.2);
const C = {
  black: rgb(0x131417), dark: rgb(0x222428), tube: rgb(0x0f1012), plastic: rgb(0x1a1b1f),
  lime: rgb(0xc9e31c), cyan: rgb(0x27bde0), blue: rgb(0x1b2f73), steel: rgb(0x80848a),
  white: rgb(0xeef2f4), red: rgb(0xc01c18), amber: rgb(0xd98a14),
  rubber: rgb(0x34302b), dust: rgb(0x746a5c), side: rgb(0x46403a), rim: rgb(0x121214), bolt: rgb(0x5d5f63),
  seat: rgb(0x17181b), bolster: rgb(0x26272c),
};

// ---------------------------------------------------------------- livery atlas layout (1024 x 1024)
const Z0 = -2.2;
const Z1 = 2.2;
const Y0 = 0.3;
const Y1 = 1.5;
const W = 1.8;
const cell = (u, v) => [u / 1024, v / 1024];
const span = (t) => Math.min(1, Math.max(0, t));
const UV = {
  left: (p) => cell(span((p[2] - Z0) / (Z1 - Z0)) * 1024, span((Y1 - p[1]) / (Y1 - Y0)) * 256),
  right: (p) => cell(span((Z1 - p[2]) / (Z1 - Z0)) * 1024, 256 + span((Y1 - p[1]) / (Y1 - Y0)) * 256),
  top: (p) => cell(span((p[2] - Z0) / (Z1 - Z0)) * 1024, 512 + span((W / 2 - p[0]) / W) * 256),
  front: (p) => cell(span((W / 2 - p[0]) / W) * 512, 768 + span((Y1 - p[1]) / (Y1 - Y0)) * 256),
  rear: (p) => cell(512 + span((p[0] + W / 2) / W) * 256, 768 + span((Y1 - p[1]) / (Y1 - Y0)) * 256),
};
const boxUv = (p, n) => {
  if (Math.abs(n[1]) >= Math.max(Math.abs(n[0]), Math.abs(n[2])) * 0.9) return n[1] > 0 ? UV.top(p) : cell(1000, 1000);
  if (Math.abs(n[0]) >= Math.abs(n[2]) * 0.7) return n[0] < 0 ? UV.left(p) : UV.right(p);
  return n[2] < 0 ? UV.front(p) : UV.rear(p);
};
const GRILLE = { u: 768, v: 768, w: 256, h: 128 };
const BOARD = { u: 768, v: 896, w: 256, h: 64 };

// ---------------------------------------------------------------- mesh builder
// A part is a list of flat triangles, either vertex coloured (paint) or textured (livery).
class Mesh {
  paint = [];
  livery = [];
  tri(a, b, c, colour) {
    this.paint.push({ p: [a, b, c], colour });
  }
  decal(a, b, c, uvs) {
    this.livery.push({ p: [a, b, c], uvs });
  }
}

// Triangles of a closed solid, turned so that they face out.
function outward(tris) {
  let volume = 0;
  // Measured from the solid's own middle, so a face left open does not sway the answer.
  const middle = mul(tris.reduce((sum, [a, b, c]) => add(sum, add(a, add(b, c))), [0, 0, 0]), 1 / (3 * tris.length));
  for (const t of tris) {
    const [a, b, c] = t.map((p) => sub(p, middle));
    volume += dot(a, cross(b, c));
  }
  return volume < 0 ? tris.map(([a, b, c]) => [a, c, b]) : tris;
}

// Adds a closed solid: `skin` is a colour, or 'livery' to wrap the atlas round it by the way each face looks.
function solid(mesh, tris, skin) {
  for (const t of outward(tris)) {
    const n = cross(sub(t[1], t[0]), sub(t[2], t[0]));
    if (Math.hypot(...n) < 1e-9) continue;
    if (skin === 'livery') mesh.decal(...t, t.map((p) => boxUv(p, norm(n))));
    else mesh.tri(...t, skin);
  }
}

// The closed surface through rings of equal length, capped at both ends.
function loft(mesh, rings, skin) {
  const tris = [];
  const n = rings[0].length;
  for (let r = 0; r + 1 < rings.length; r++) {
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      tris.push([rings[r][i], rings[r][j], rings[r + 1][j]], [rings[r][i], rings[r + 1][j], rings[r + 1][i]]);
    }
  }
  for (const [ring, flip] of [[rings[0], false], [rings[rings.length - 1], true]]) {
    const centre = mul(ring.reduce(add, [0, 0, 0]), 1 / n);
    for (let i = 0; i < n; i++) {
      const t = [ring[(i + 1) % n], ring[i], centre];
      tris.push(flip ? [t[0], t[2], t[1]] : t);
    }
  }
  solid(mesh, tris, skin);
}

// A side profile of (z, y) points drawn out from x0 to x1.
function prism(mesh, profile, x0, x1, skin) {
  const faces = ShapeUtils.triangulateShape(profile.map(([z, y]) => new Vector2(z, y)), []);
  const area = ShapeUtils.area(profile.map(([z, y]) => new Vector2(z, y)));
  const at = (x, i) => [x, profile[i][1], profile[i][0]];
  const tris = [];
  for (const [a, b, c] of faces) {
    tris.push([at(x0, a), at(x0, b), at(x0, c)], [at(x1, a), at(x1, c), at(x1, b)]);
  }
  for (let i = 0; i < profile.length; i++) {
    const j = (i + 1) % profile.length;
    const quad = [[at(x0, i), at(x1, i), at(x1, j)], [at(x0, i), at(x1, j), at(x0, j)]];
    tris.push(...(area > 0 ? quad : quad.map(([p, q, r]) => [p, r, q])));
  }
  // The caps must agree with the walls before the whole is turned outward.
  const edges = new Set();
  for (const [p, q, r] of tris.slice(faces.length * 2)) for (const [u, v] of [[p, q], [q, r], [r, p]]) edges.add(`${u}>${v}`);
  for (let k = 0; k < faces.length * 2; k++) {
    const [p, q, r] = tris[k];
    if ([[p, q], [q, r], [r, p]].some(([u, v]) => edges.has(`${u}>${v}`))) tris[k] = [p, r, q];
  }
  solid(mesh, tris, skin);
}
// The same on both sides of the middle.
const both = (mesh, profile, x0, x1, skin) => {
  prism(mesh, profile, x0, x1, skin);
  prism(mesh, profile, -x1, -x0, skin);
};

function box(mesh, [x, y, z], [w, h, d], skin) {
  prism(mesh, [[z - d / 2, y - h / 2], [z + d / 2, y - h / 2], [z + d / 2, y + h / 2], [z - d / 2, y + h / 2]], x - w / 2, x + w / 2, skin);
}

// A thin plate with the given corners (in order), `thick` metres deep below its face.
function plate(mesh, points, thick, skin) {
  let n = norm(cross(sub(points[1], points[0]), sub(points[2], points[0])));
  if (n[1] < 0) n = mul(n, -1);
  loft(mesh, [points, points.map((p) => sub(p, mul(n, thick)))], skin);
}

function ringAt(centre, axis, radius, sides, turn = 0) {
  const a = norm(axis);
  const u = norm(cross(a, Math.abs(a[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
  const v = cross(a, u);
  return Array.from({ length: sides }, (_, i) => {
    const t = turn + (i / sides) * Math.PI * 2;
    return add(centre, add(mul(u, Math.cos(t) * radius), mul(v, Math.sin(t) * radius)));
  });
}

// A round bar along a line of points.
function tube(mesh, points, radius, sides, skin) {
  const rings = points.map((p, i) => {
    const before = i > 0 ? norm(sub(p, points[i - 1])) : null;
    const after = i + 1 < points.length ? norm(sub(points[i + 1], p)) : null;
    return ringAt(p, before && after ? add(before, after) : (before ?? after), radius, sides);
  });
  loft(mesh, rings, skin);
}
const tubes = (mesh, points, radius, sides, skin) => {
  tube(mesh, points, radius, sides, skin);
  tube(mesh, points.map(mirror), radius, sides, skin);
};

// A coil-over: a lime coil round a damper, from the lower mount to the upper.
function coilover(mesh, from, to, lite) {
  const axis = sub(to, from);
  const u = norm(cross(axis, [0, 0, 1]));
  const v = norm(cross(axis, u));
  const turns = lite ? 6 : 7;
  const steps = turns * (lite ? 5 : 10);
  const coil = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = t * turns * Math.PI * 2;
    coil.push(add(lerp(from, to, 0.1 + t * 0.78), add(mul(u, Math.cos(a) * 0.062), mul(v, Math.sin(a) * 0.062))));
  }
  tube(mesh, coil, lite ? 0.023 : 0.016, lite ? 3 : 5, C.lime);
  tube(mesh, [from, lerp(from, to, 0.55)], 0.032, lite ? 4 : 8, C.steel);
  tube(mesh, [lerp(from, to, 0.5), to], 0.022, lite ? 4 : 6, C.steel);
  for (const t of [0.09, 0.89]) tube(mesh, [lerp(from, to, t - 0.025), lerp(from, to, t + 0.025)], 0.075, lite ? 6 : 10, C.plastic);
  if (!lite) tube(mesh, [lerp(from, to, 0.9), lerp(from, to, 1.02)], 0.042, 8, C.lime);
}

// ---------------------------------------------------------------- wheels
const RADIUS = 0.38;
const HALF_WIDTH = 0.19;

// A wheel about the x axis at the origin, its outer face towards `out` (-1 left, 1 right).
function wheel(out, lite, radius = RADIUS, width = 1) {
  const mesh = new Mesh();
  const k = radius / RADIUS;
  const segments = lite ? 14 : 36;
  const at = (x, r, a) => [out * x * width * k, Math.sin(a) * r * k, Math.cos(a) * r * k];
  // Inner bead, shoulders, carcass and outer bead: (x, r).
  const profile = [[-0.12, 0.215], [-0.175, 0.245], [-0.186, 0.325], [-0.148, 0.362], [0.148, 0.362], [0.186, 0.325], [0.175, 0.245], [0.135, 0.22]];
  const shades = [C.side, C.side, C.rubber, C.rubber, C.rubber, C.side, C.side];
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    const b = ((i + 1) / segments) * Math.PI * 2;
    for (let p = 0; p + 1 < profile.length; p++) {
      const [x0, r0] = profile[p];
      const [x1, r1] = profile[p + 1];
      const quad = [at(x0, r0, a), at(x1, r1, a), at(x1, r1, b), at(x0, r0, b)];
      for (const t of [[quad[0], quad[2], quad[1]], [quad[0], quad[3], quad[2]]]) mesh.tri(...(out > 0 ? [t[0], t[2], t[1]] : t), shades[p]);
    }
  }
  // Knobs: two staggered shoulder rows that wrap the sidewall, and a chevron row in the middle. Their tops are dusty.
  const knobs = lite ? (radius < RADIUS ? 8 : 12) : 26;
  const knob = (x0, x1, a0, a1, skew, low0, low1) => {
    // The top is drawn in on every side, so a knob reads as moulded rubber.
    const inset = Math.sign(x1 - x0) * 0.008;
    const ring = (x, low, shift, in_) => [at(x, low, a0 + shift), at(x + in_, RADIUS, a0 + shift + 0.028), at(x + in_, RADIUS, a1 + shift - 0.028), at(x, low, a1 + shift)];
    const a = ring(x0, low0, 0, inset);
    const b = ring(x1, low1, skew, -inset);
    const tris = [];
    // The face inside the carcass is left out.
    for (let i = 0; i < 3; i++) {
      const j = i + 1;
      tris.push([a[i], a[j], b[j]], [a[i], b[j], b[i]]);
    }
    tris.push([a[0], a[2], a[1]], [a[0], a[3], a[2]], [b[0], b[1], b[2]], [b[0], b[2], b[3]]);
    for (const t of outward(tris)) {
      const top = t.every((p) => Math.hypot(p[1], p[2]) > (RADIUS - 0.004) * k);
      mesh.tri(...t, top ? C.dust : C.rubber);
    }
  };
  const step = (Math.PI * 2) / knobs;
  for (let i = 0; i < knobs; i++) {
    const a = i * step;
    knob(0.088, HALF_WIDTH, a, a + step * 0.8, 0.02, 0.356, 0.316);
    knob(-HALF_WIDTH, -0.088, a + step * 0.5, a + step * 1.3, -0.02, 0.316, 0.356);
    knob(-0.078, 0.006, a + step * 0.15, a + step * 0.82, step * 0.3, 0.358, 0.358);
    if (!lite) knob(-0.006, 0.078, a + step * 0.55, a + step * 1.22, -step * 0.3, 0.358, 0.358);
  }
  // The dished rim, the beadlock ring with its bolts, spokes and hub.
  const disc = (x0, x1, r0, r1, colour, sides = lite ? 8 : 24) => {
    const ring = (x, r) => Array.from({ length: sides }, (_, i) => at(x, r, (i / sides) * Math.PI * 2));
    loft(mesh, [ring(x0, r0), ring(x1, r1)], colour);
  };
  disc(-0.1, 0.075, 0.215, 0.215, C.rim);
  const sides = lite ? 12 : 36;
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    const b = ((i + 1) / sides) * Math.PI * 2;
    const ring = (x, r) => [at(x, r, a), at(x, r, b)];
    const loop = [ring(0.13, 0.232), ring(0.172, 0.228), ring(0.172, 0.182), ring(0.085, 0.175)];
    for (let p = 0; p + 1 < loop.length; p++) {
      const quad = [loop[p][0], loop[p + 1][0], loop[p + 1][1], loop[p][1]];
      for (const t of [[quad[0], quad[1], quad[2]], [quad[0], quad[2], quad[3]]]) mesh.tri(...(out > 0 ? t : [t[0], t[2], t[1]]), p === 1 ? C.dark : C.rim);
    }
  }
  const bolts = lite ? 4 : 16;
  for (let i = 0; i < bolts; i++) {
    const a = (i / bolts) * Math.PI * 2;
    const centre = at(0.17, 0.205, a);
    tube(mesh, [centre, add(centre, [out * 0.018 * k, 0, 0])], 0.012 * k, lite ? 3 : 5, C.bolt);
  }
  const spokes = 6;
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * Math.PI * 2 + Math.PI / 2;
    const corner = (x, r, da) => at(x, r, a + da);
    loft(mesh, [
      [corner(0.08, 0.04, -0.5), corner(0.1, 0.185, -0.11), corner(0.1, 0.185, 0.11), corner(0.08, 0.04, 0.5)],
      [corner(0.12, 0.04, -0.5), corner(0.135, 0.185, -0.11), corner(0.135, 0.185, 0.11), corner(0.12, 0.04, 0.5)],
    ], C.dark);
  }
  disc(0.07, 0.15, 0.07, 0.055, C.rim, lite ? 8 : 14);
  disc(0.15, 0.172, 0.032, 0.022, C.dust, 8);
  return mesh;
}

// ---------------------------------------------------------------- body
// The rest height of the config's wheels and the wheels' track and base.
const TRACK = 0.95;
const BASE = 1.3;

function body(lite) {
  const m = new Mesh();
  const sides = lite ? 4 : 8;

  // Belly pan and floor.
  prism(m, [[-1.72, 0.42], [-1.5, 0.33], [1.72, 0.33], [1.95, 0.5], [1.95, 0.56], [-1.72, 0.54]], -0.46, 0.46, C.dark);
  box(m, [0, 0.54, 0], [1.42, 0.06, 1.84], C.plastic);
  box(m, [0, 0.545, 1.4], [1.38, 0.05, 0.98], C.plastic);
  // Skid plate under the nose.
  plate(m, [[-0.34, 0.6, -2.04], [0.34, 0.6, -2.04], [0.44, 0.4, -1.68], [-0.44, 0.4, -1.68]], 0.03, C.steel);

  // The wedge nose: rings of (bottom, shoulder, top, ridge) on each side, narrow where the springs stand.
  const ring = (z, wb, yb, ws, ys, wt, yt, crease) => [
    [-wb, yb, z], [-ws, ys, z], [-wt, yt, z], [-wt * 0.45, yt - crease, z], [0, yt + crease, z],
    [wt * 0.45, yt - crease, z], [wt, yt, z], [ws, ys, z], [wb, yb, z],
  ];
  loft(m, [
    ring(-2.04, 0.27, 0.65, 0.4, 0.8, 0.3, 0.87, 0.004),
    ring(-1.82, 0.3, 0.58, 0.5, 0.9, 0.33, 0.99, 0.014),
    ring(-1.56, 0.34, 0.6, 0.47, 0.99, 0.31, 1.09, 0.02),
    ring(-1.3, 0.36, 0.62, 0.47, 1.05, 0.31, 1.15, 0.022),
    ring(-1.14, 0.4, 0.64, 0.6, 1.1, 0.4, 1.21, 0.014),
    ring(-1.05, 0.44, 0.66, 0.7, 1.1, 0.5, 1.22, 0.004),
  ], 'livery');
  // Honeycomb grille on the tip.
  {
    const corners = [[-0.36, 0.83, -2.052], [0.36, 0.83, -2.052], [0.25, 0.66, -2.052], [-0.25, 0.66, -2.052]];
    const uv = [[0, 0], [1, 0], [0.85, 1], [0.15, 1]].map(([u, v]) => cell(GRILLE.u + u * GRILLE.w, GRILLE.v + v * GRILLE.h));
    m.decal(corners[0], corners[2], corners[3], [uv[0], uv[2], uv[3]]);
    m.decal(corners[0], corners[1], corners[2], [uv[0], uv[1], uv[2]]);
  }
  // Raised hood panels, a black vent and the slit headlights.
  for (const s of [1, -1]) {
    plate(m, [[s * 0.06, 0.955, -1.93], [s * 0.3, 0.995, -1.83], [s * 0.3, 1.14, -1.42], [s * 0.1, 1.13, -1.44]], 0.04, 'livery');
    plate(m, [[s * 0.33, 1.0, -1.86], [s * 0.53, 0.945, -1.74], [s * 0.49, 1.04, -1.42], [s * 0.34, 1.13, -1.46]], 0.035, C.plastic);
    plate(m, [[s * 0.14, 1.2, -1.32], [s * 0.34, 1.215, -1.14], [s * 0.1, 1.245, -1.12]], 0.05, C.plastic);
    // Brow over the light, the slit and its lime edge.
    plate(m, [[s * 0.14, 0.935, -2.06], [s * 0.45, 0.9, -2.0], [s * 0.53, 0.955, -1.78], [s * 0.2, 0.985, -1.88]], 0.035, C.black);
    loft(m, [
      [[s * 0.17, 0.885, -2.075], [s * 0.43, 0.853, -2.015], [s * 0.43, 0.892, -2.012], [s * 0.17, 0.915, -2.072]],
      [[s * 0.17, 0.885, -2.02], [s * 0.43, 0.853, -1.96], [s * 0.43, 0.892, -1.96], [s * 0.17, 0.915, -2.02]],
    ], C.white);
    tube(m, [[s * 0.16, 0.862, -2.062], [s * 0.42, 0.828, -2.012], [s * 0.5, 0.875, -1.84]], 0.011, 4, C.lime);
    // Lower splitters and the blades beside the grille.
    plate(m, [[s * 0.27, 0.66, -2.07], [s * 0.52, 0.74, -1.93], [s * 0.53, 0.6, -1.8], [s * 0.3, 0.55, -1.94]], 0.05, 'livery');
    plate(m, [[s * 0.4, 0.84, -2.02], [s * 0.6, 0.86, -1.82], [s * 0.5, 0.93, -1.66], [s * 0.45, 0.89, -1.84]], 0.035, 'livery');
  }

  // Cowl and dash behind the steering wheel.
  prism(m, [[-1.2, 1.02], [-1.14, 1.02], [-1.14, 1.215], [-1.2, 1.215]], -0.68, 0.68, C.plastic);
  box(m, [0.06, 1.2, -1.14], [0.22, 0.1, 0.05], C.black);
  box(m, [0.06, 1.215, -1.11], [0.18, 0.06, 0.012], C.cyan);
  box(m, [0, 0.93, -1.16], [0.14, 0.3, 0.1], C.plastic);
  // Steering column, from the dash to the wheel's hub.
  tube(m, [[-0.45, 1.245, -1.05], [-0.45, 1.13, -1.2]], 0.028, sides, C.tube);

  // Front quarters between the nose and the doors.
  both(m, [[-1.14, 1.2], [-0.94, 1.23], [-0.6, 1.16], [-0.7, 0.72], [-0.88, 0.56], [-0.9, 0.9], [-1.14, 1.04]], 0.69, 0.75, 'livery');
  // Half doors, with a raised angular slab on each.
  both(m, [[-0.6, 1.16], [-0.2, 1.04], [0.45, 1.01], [0.74, 1.1], [0.86, 0.62], [0.72, 0.42], [-0.72, 0.42], [-0.88, 0.56], [-0.7, 0.72]], 0.72, 0.775, 'livery');
  both(m, [[-0.62, 1.0], [-0.1, 0.93], [0.6, 0.95], [0.7, 0.8], [0.5, 0.52], [-0.5, 0.5], [-0.7, 0.62], [-0.56, 0.76]], 0.775, 0.802, 'livery');
  // Door frames along the top, rocker sills and their lime edge.
  tubes(m, [[0.75, 1.23, -0.94], [0.76, 1.18, -0.6], [0.77, 1.05, -0.2], [0.77, 1.03, 0.45], [0.77, 1.12, 0.76]], 0.026, sides, C.tube);
  both(m, [[-0.78, 0.35], [0.74, 0.35], [0.78, 0.43], [-0.74, 0.45]], 0.66, 0.81, C.black);
  tubes(m, [[0.815, 0.415, -0.72], [0.815, 0.385, 0.72]], 0.012, 4, C.lime);
  // Side pods behind the doors.
  both(m, [[0.56, 0.93], [0.86, 1.02], [0.76, 0.66], [0.62, 0.56]], 0.775, 0.85, C.cyan);
  both(m, [[0.62, 0.89], [0.8, 0.95], [0.74, 0.7], [0.65, 0.64]], 0.85, 0.856, C.black);
  // Rear quarters, open over the wheels.
  // Closes the low side ahead of the rear wheel, where the middle row's shins would show.
  both(m, [[0.7, 0.45], [0.72, 0.95], [1.1, 0.93], [1.55, 0.45]], 0.69, 0.72, C.black);
  both(m, [[0.74, 1.1], [1.02, 1.3], [1.82, 1.33], [2.08, 1.14], [2.04, 0.9], [1.76, 0.87], [1.56, 0.93], [1.04, 0.93], [0.86, 0.62]], 0.69, 0.755, 'livery');
  both(m, [[1.0, 1.25], [1.76, 1.28], [1.96, 1.14], [1.66, 1.04], [1.1, 1.02]], 0.755, 0.775, 'livery');

  // Tail: deck, rear panel, lamps, engine and bumper.
  prism(m, [[1.87, 1.1], [2.04, 1.08], [2.09, 0.8], [1.96, 0.66], [1.87, 0.66]], -0.69, 0.69, 'livery');
  box(m, [0, 0.55, 1.83], [0.6, 0.26, 0.24], C.dark);
  for (const s of [1, -1]) {
    box(m, [s * 0.52, 0.99, 2.085], [0.24, 0.045, 0.02], C.red);
    box(m, [s * 0.52, 0.92, 2.085], [0.1, 0.03, 0.02], C.amber);
    tube(m, [[s * 0.2, 0.55, 1.95], [s * 0.22, 0.56, 2.11]], 0.05, sides, C.steel);
  }
  tube(m, [[-0.72, 0.8, 1.9], [-0.5, 0.7, 2.11], [0.5, 0.7, 2.11], [0.72, 0.8, 1.9]], 0.032, sides, C.tube);
  // Spare wheel upright behind the last row, strapped to the cage.
  {
    const spare = wheel(1, true, 0.33, 0.55);
    // Turned so that its axle lies along z.
    for (const t of spare.paint) m.tri(...t.p.map(([x, y, z]) => [z, y + 1.4, x + 1.98]), t.colour);
  }
  for (const s of [1, -1]) tube(m, [[s * 0.12, 1.08, 2.09], [s * 0.12, 1.72, 2.1]], 0.012, 4, C.lime);

  // Roll cage.
  const r = 0.036;
  tubes(m, [[0.74, 1.17, -1.02], [0.69, 1.93, -0.42]], r, sides, C.tube);
  tubes(m, [[0.62, 1.19, -1.08], [0.69, 1.62, -0.67]], 0.022, sides, C.tube);
  tubes(m, [[0.69, 1.93, -0.42], [0.69, 1.94, 1.66], [0.72, 1.3, 2.0]], r, sides, C.tube);
  tubes(m, [[0.75, 1.08, 0.82], [0.69, 1.93, 0.72]], r, sides, C.tube);
  tubes(m, [[0.73, 1.3, 1.82], [0.69, 1.93, 1.66]], r, sides, C.tube);
  tubes(m, [[0.73, 1.24, 0.84], [0.7, 1.9, 1.62]], 0.022, sides, C.tube);
  for (const [y, z] of [[1.93, -0.42], [1.93, 0.72], [1.94, 1.66], [1.4, 1.96]]) tube(m, [[-0.7, y, z], [0.7, y, z]], 0.028, sides, C.tube);
  // Cargo net under the rear cross bar.
  for (const x of [-0.6, -0.36, 0.36, 0.6]) tube(m, [[x, 1.4, 1.96], [x, 1.09, 1.99]], 0.009, 3, C.plastic);
  for (const y of [1.2, 1.3]) tube(m, [[-0.66, y, 1.975], [0.66, y, 1.975]], 0.009, 3, C.plastic);
  // Flat thin roof panel, its edges in lime, and the header board with the name.
  prism(m, [[-0.55, 1.958], [1.78, 1.968], [1.78, 2.008], [-0.55, 2.0]], -0.76, 0.76, 'livery');
  tubes(m, [[0.765, 1.97, -0.55], [0.765, 1.98, 1.76]], 0.01, 4, C.lime);
  {
    const corners = [[-0.66, 2.03, -0.6], [0.66, 2.03, -0.6], [0.7, 1.91, -0.66], [-0.7, 1.91, -0.66]];
    loft(m, [corners, corners.map(([x, y, z]) => [x, y - 0.005, z + 0.07])], C.black);
    const front = corners.map(([x, y, z]) => [x, y, z - 0.003]);
    // Read from the front: the text starts at +x.
    const uv = [[1, 0], [0, 0], [0, 1], [1, 1]].map(([u, v]) => cell(BOARD.u + u * BOARD.w, BOARD.v + v * BOARD.h));
    m.decal(front[0], front[1], front[2], [uv[0], uv[1], uv[2]]);
    m.decal(front[0], front[2], front[3], [uv[0], uv[2], uv[3]]);
  }
  tube(m, [[0.6, 2.0, 1.6], [0.66, 2.34, 1.7]], 0.008, 4, C.tube);
  box(m, [0.66, 2.36, 1.71], [0.03, 0.05, 0.03], C.red);

  // Front bumper: two hoops of black tube round the grille, and the winch drum.
  tube(m, [[-0.56, 0.66, -1.8], [-0.42, 0.57, -2.11], [0.42, 0.57, -2.11], [0.56, 0.66, -1.8]], 0.034, sides, C.tube);
  tube(m, [[-0.52, 0.66, -1.9], [-0.5, 0.91, -2.01], [-0.34, 0.95, -2.105], [0.34, 0.95, -2.105], [0.5, 0.91, -2.01], [0.52, 0.66, -1.9]], 0.03, sides, C.tube);
  for (const s of [1, -1]) {
    tube(m, [[s * 0.2, 0.57, -2.11], [s * 0.24, 0.95, -2.105]], 0.026, sides, C.tube);
    tube(m, [[s * 0.42, 0.57, -2.11], [s * 0.36, 0.45, -1.72]], 0.026, sides, C.tube);
    box(m, [s * 0.14, 0.615, -2.085], [0.03, 0.12, 0.1], C.plastic);
  }
  tube(m, [[-0.12, 0.615, -2.09], [0.12, 0.615, -2.09]], 0.045, lite ? 8 : 12, C.steel);

  // Suspension: dark blue arms to the hubs, coil-overs and the shock towers above the nose.
  for (const s of [1, -1]) {
    const arm = (from, to, radius) => tube(m, [[s * from[0], from[1], from[2]], [s * to[0], to[1], to[2]]], radius, sides, C.blue);
    const hub = [0.775, 0.36, -BASE];
    arm([0.3, 0.38, -1.66], hub, 0.038);
    arm([0.3, 0.38, -1.02], hub, 0.038);
    arm([0.34, 0.66, -1.52], [0.76, 0.54, -BASE], 0.028);
    arm([0.34, 0.66, -1.08], [0.76, 0.54, -BASE], 0.028);
    arm([0.44, 0.48, -1.6], [0.775, 0.46, -1.42], 0.018);
    box(m, [s * 0.75, 0.42, -BASE], [0.07, 0.3, 0.1], C.plastic);
    tube(m, [[s * 0.7, 0.38, -BASE], [s * 0.79, 0.38, -BASE]], 0.06, sides, C.steel);
    coilover(m, [s * 0.61, 0.43, -1.36], [s * 0.59, 1.24, -1.25], lite);
    tube(m, [[s * 0.66, 1.24, -1.25], [s * 0.3, 1.18, -1.22]], 0.03, sides, C.tube);
    tube(m, [[s * 0.66, 1.24, -1.25], [s * 0.62, 1.16, -1.06]], 0.024, sides, C.tube);
    // Rear: trailing arm, two links and the long coil-over behind the wheel.
    const back = [0.73, 0.38, BASE];
    arm([0.56, 0.46, 0.72], back, 0.05);
    arm([0.3, 0.42, 1.5], back, 0.03);
    arm([0.3, 0.64, 1.46], [0.75, 0.5, 1.36], 0.028);
    box(m, [s * 0.75, 0.42, BASE], [0.07, 0.26, 0.12], C.plastic);
    tube(m, [[s * 0.7, 0.38, BASE], [s * 0.79, 0.38, BASE]], 0.065, sides, C.steel);
    arm([0.66, 0.42, BASE], [0.82, 0.48, 1.92], 0.035);
    coilover(m, [s * 0.83, 0.48, 1.92], [s * 0.79, 1.22, 1.85], lite);
    tube(m, [[s * 0.79, 1.22, 1.85], [s * 0.72, 1.26, 1.84]], 0.03, sides, C.tube);
  }
  tube(m, [[-0.66, 1.24, -1.25], [-0.3, 1.27, -1.23], [0.3, 1.27, -1.23], [0.66, 1.24, -1.25]], 0.022, sides, C.blue);
  return m;
}

// A rounded slab: an eight-cornered section (half width, centre and half depth) at each step of a line in (z, y).
function padded(mesh, steps, skin, lite) {
  loft(mesh, steps.map(({ at: [z, y], w, d, along }) => {
    const [dz, dy] = along;
    const round = lite ? [[-w, 0], [-w * 0.68, -d], [w * 0.68, -d], [w, 0], [w * 0.68, d], [-w * 0.68, d]]
      : [[-w, -d * 0.45], [-w * 0.72, -d], [w * 0.72, -d], [w, -d * 0.45], [w, d * 0.45], [w * 0.72, d], [-w * 0.72, d], [-w, d * 0.45]];
    return round
      .map(([x, t]) => [x, y + t * dy, z + t * dz]);
  }), skin);
}

// A bucket seat about its node: the cushion's top is the origin, the floor 0.42 below.
function seat(lite) {
  const m = new Mesh();
  const flat = [0, 1];
  padded(m, [{ at: [-0.21, -0.045], w: 0.13, d: 0.03, along: flat }, { at: [-0.16, -0.05], w: 0.165, d: 0.05, along: flat }, { at: [0.25, -0.05], w: 0.165, d: 0.05, along: flat }], C.seat, lite);
  const lean = [0.99, -0.14];
  const back = [
    { at: [0.27, -0.09], w: 0.14, d: 0.045, along: lean }, { at: [0.29, 0.06], w: 0.175, d: 0.05, along: lean },
    { at: [0.34, 0.4], w: 0.17, d: 0.048, along: lean }, { at: [0.375, 0.55], w: 0.2, d: 0.045, along: lean },
    { at: [0.39, 0.6], w: 0.12, d: 0.04, along: lean }, { at: [0.395, 0.65], w: 0.1, d: 0.045, along: lean },
    { at: [0.4, 0.71], w: 0.095, d: 0.04, along: lean }, { at: [0.4, 0.735], w: 0.055, d: 0.025, along: lean },
  ];
  padded(m, lite ? [0, 1, 3, 5, 7].map((i) => back[i]) : back, C.seat, lite);
  // Round bolsters along the cushion and up the back.
  const bolster = [[0.195, 0.0, -0.19], [0.205, 0.035, -0.04], [0.2, 0.03, 0.2], [0.195, 0.16, 0.27], [0.2, 0.4, 0.31], [0.21, 0.54, 0.35], [0.15, 0.6, 0.39]];
  tubes(m, lite ? [0, 2, 4, 6].map((i) => bolster[i]) : bolster, 0.036, lite ? 3 : 7, C.bolster);
  for (const s of [1, -1]) {
    tube(m, lite ? [[s * 0.095, 0.02, 0.22], [s * 0.095, 0.55, 0.335]] : [[s * 0.095, 0.02, 0.22], [s * 0.095, 0.3, 0.268], [s * 0.095, 0.55, 0.33]], lite ? 0.016 : 0.013, lite ? 3 : 4, C.lime);
    box(m, [s * 0.14, -0.26, 0.04], [0.035, 0.32, 0.3], C.tube);
    if (!lite) box(m, [s * 0.14, -0.405, 0.04], [0.05, 0.03, 0.44], C.steel);
  }
  if (!lite) box(m, [0, 0.04, 0.17], [0.07, 0.03, 0.04], C.red);
  return m;
}

// The steering wheel about its node, in the plane across the column.
function steeringWheel(lite) {
  const m = new Mesh();
  const column = norm([0, 0.53, 0.85]);
  const right = [1, 0, 0];
  const up = norm(cross(column, right));
  const segments = lite ? 10 : 24;
  const point = (a, r, lift = 0) => add(add(mul(right, Math.cos(a) * r), mul(up, Math.sin(a) * r)), mul(column, lift));
  const rim = Array.from({ length: segments + 1 }, (_, i) => point((i / segments) * Math.PI * 2, 0.166));
  tube(m, rim, 0.021, lite ? 4 : 7, C.plastic);
  for (const a of [Math.PI * 0.08, Math.PI * 0.92, Math.PI * 1.5]) tube(m, [point(a, 0.02), point(a, 0.16)], 0.014, 4, C.steel);
  tube(m, [point(0, 0, -0.02), point(0, 0, 0.022)], 0.048, lite ? 6 : 10, C.black);
  tube(m, [point(Math.PI / 2, 0.146, 0), point(Math.PI / 2, 0.19, 0)], 0.016, 5, C.lime);
  return m;
}

// ---------------------------------------------------------------- livery painting
// Blocky capitals on a grid 6 high, each a set of outlines (holes by the even-odd rule).
const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const GLYPHS = {
  K: { w: 4.3, parts: [rect(0, 0, 1.3, 6), [[1.3, 2.4], [2.8, 0], [4.3, 0], [2.4, 3], [4.3, 6], [2.8, 6], [1.3, 3.6]]] },
  H: { w: 4, parts: [rect(0, 0, 1.3, 6), rect(1.3, 2.4, 2.7, 3.7), rect(2.7, 0, 4, 6)] },
  A: { w: 4.3, parts: [[[0, 6], [0, 1.3], [1.3, 0], [3, 0], [4.3, 1.3], [4.3, 6], [3, 6], [3, 4.4], [1.3, 4.4], [1.3, 6]], rect(1.3, 1.5, 3, 2.8)] },
  N: { w: 4.2, parts: [[[0, 0], [1.5, 0], [2.9, 3.2], [2.9, 0], [4.2, 0], [4.2, 6], [2.7, 6], [1.3, 2.8], [1.3, 6], [0, 6]]] },
  M: { w: 5.2, parts: [[[0, 0], [1.5, 0], [2.6, 2.4], [3.7, 0], [5.2, 0], [5.2, 6], [3.9, 6], [3.9, 2.6], [3.1, 4.3], [2.1, 4.3], [1.3, 2.6], [1.3, 6], [0, 6]]] },
  R: { w: 4.2, parts: [[[0, 0], [3.2, 0], [4.2, 1], [4.2, 2.8], [3.3, 3.6], [4.2, 6], [2.8, 6], [2, 3.8], [1.3, 3.8], [1.3, 6], [0, 6]], rect(1.3, 1.2, 2.9, 2.6)] },
  I: { w: 1.3, parts: [rect(0, 0, 1.3, 6)] },
  '-': { w: 2.2, parts: [rect(0, 2.3, 2.2, 3.7)] },
  ' ': { w: 2, parts: [] },
};

// A word `height` px high and at most `width` px wide, slanted, its top left at (x, y).
function word(text, x, y, width, height, fill, stroke = '#08090b', outline = null) {
  const gap = 0.55;
  const units = [...text].reduce((sum, letter) => sum + GLYPHS[letter].w + gap, -gap) + 6 * 0.2;
  const sx = width / units;
  const sy = height / 6;
  let at = 1.2;
  let path = '';
  for (const letter of text) {
    for (const part of GLYPHS[letter].parts) path += `M${part.map(([u, v]) => `${(x + (at + u - v * 0.2) * sx).toFixed(1)},${(y + v * sy).toFixed(1)}`).join('L')}Z`;
    at += GLYPHS[letter].w + gap;
  }
  const edge = Math.max(3, height * 0.1);
  return (
    (outline ? `<path d="${path}" fill="none" stroke="${outline}" stroke-width="${edge * 2.4}" stroke-linejoin="miter"/>` : '') +
    `<path d="${path}" fill="none" stroke="${stroke}" stroke-width="${edge}"/><path d="${path}" fill="${fill}" fill-rule="evenodd"/>`
  );
}

function painter(seed) {
  let a = seed >>> 0;
  const random = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const range = (lo, hi) => lo + random() * (hi - lo);
  // A torn splash along the line from (x0, y0) to (x1, y1): a ragged ribbon with drops flung off it.
  const splash = (colour, x0, y0, x1, y1, thick) => {
    const length = Math.hypot(x1 - x0, y1 - y0);
    const [dx, dy] = [(x1 - x0) / length, (y1 - y0) / length];
    const steps = Math.max(5, Math.round(length / 16));
    const edge = (side) => Array.from({ length: steps + 1 }, (_, i) => {
      const t = i / steps;
      const taper = Math.sin(Math.PI * (0.08 + t * 0.84));
      const tooth = i % 2 === 0 ? range(0.35, 1.0) : range(0.9, 1.9);
      const off = side * thick * taper * tooth * 0.5;
      const along = t * length + range(-12, 12) + (i % 2 ? 14 * side : 0);
      return `${(x0 + dx * along - dy * off).toFixed(1)},${(y0 + dy * along + dx * off).toFixed(1)}`;
    });
    let svg = `<polygon points="${[...edge(1), ...edge(-1).reverse()].join(' ')}" fill="${colour}"/>`;
    for (let i = 0; i < length / 14; i++) {
      const t = random();
      const off = range(-1.3, 1.3) * thick;
      const [cx, cy] = [x0 + dx * t * length - dy * off, y0 + dy * t * length + dx * off];
      const s = range(1.5, 6);
      svg += `<polygon points="${cx},${cy} ${cx + dx * s * 3},${cy + dy * s * 3 - s} ${cx + dx * s},${cy + s}" fill="${colour}"/>`;
    }
    return svg;
  };
  // Dried mud and dust thrown up along a band.
  const mud = (x, y, width, height, count) => {
    let svg = '';
    for (let i = 0; i < count; i++) {
      const low = random() ** 2;
      const cy = y + height - low * height;
      svg += `<circle cx="${(x + random() * width).toFixed(1)}" cy="${cy.toFixed(1)}" r="${range(0.7, 3.4).toFixed(1)}" fill="${['#9b8366', '#b79f7f', '#77634c'][Math.floor(random() * 3)]}" opacity="${range(0.3, 0.85).toFixed(2)}"/>`;
    }
    return svg;
  };
  return { random, range, splash, mud };
}

const CYAN = '#2cc3e6';
const LIME = '#c9e31c';

function atlas() {
  const p = painter(4671);
  const zPx = (z) => ((z - Z0) / (Z1 - Z0)) * 1024;
  const yPx = (y) => ((Y1 - y) / (Y1 - Y0)) * 256;
  let svg = '<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024"><rect width="1024" height="1024" fill="#0d0e11"/>';
  for (const [index, flip] of [false, true].entries()) {
    const x = (z) => (flip ? 1024 - zPx(z) : zPx(z));
    const s = (colour, z0, y0, z1, y1, thick) => p.splash(colour, x(z0), yPx(y0), x(z1), yPx(y1), thick * 213);
    let side = '';
    // Nose and front quarter: cyan over lime, torn.
    side += s(CYAN, -2.05, 0.92, -1.45, 1.08, 0.13);
    side += s(LIME, -2.1, 0.66, -1.65, 0.7, 0.14);
    side += s(CYAN, -1.25, 1.16, -0.55, 1.08, 0.11);
    side += s(CYAN, -0.98, 1.02, -0.2, 0.64, 0.3);
    side += s(LIME, -0.95, 0.54, 0.12, 0.8, 0.22);
    side += s(LIME, -0.5, 1.1, -0.05, 0.99, 0.07);
    // Behind the lettering and over the rear wheel.
    side += s(CYAN, 0.3, 0.55, 0.95, 1.06, 0.24);
    side += s(CYAN, 0.95, 1.2, 1.9, 1.02, 0.2);
    side += s(LIME, 1.5, 0.96, 2.08, 1.24, 0.14);
    side += s(LIME, 0.05, 0.47, 0.82, 0.5, 0.07);
    // The names: huge on the door, the model's on the quarter above and behind.
    const door = [x(-0.68), x(0.54)];
    side += word('KHAN-AM', Math.min(...door), yPx(0.945), Math.abs(door[1] - door[0]), yPx(0.56) - yPx(0.945), LIME, '#0b0c0e', '#f2f5ee');
    const rear = [x(0.96), x(1.7)];
    side += word('MAHARIK RR', Math.min(...rear), yPx(1.2), Math.abs(rear[1] - rear[0]), 27, '#f4f6f8', '#0b0c0e');
    const front = [x(-1.12), x(-0.66)];
    side += word('RR', Math.min(...front) + 14, yPx(1.18), Math.abs(front[1] - front[0]) * 0.55, 20, LIME);
    side += p.mud(0, yPx(0.78), 1024, yPx(0.34) - yPx(0.78), 1500);
    side += p.mud(x(-0.95) - 40, yPx(1.0), 90, 120, 160) + p.mud(x(1.3) - 110, yPx(1.05), 220, 110, 220);
    svg += `<g transform="translate(0 ${index * 256})"><svg width="1024" height="256" overflow="hidden">${side}</svg></g>`;
  }
  // Top: the hood and the roof.
  {
    const x = zPx;
    const y = (across) => ((W / 2 - across) / W) * 256;
    const s = (colour, z0, x0, z1, x1, thick) => p.splash(colour, x(z0), y(x0), x(z1), y(x1), thick * 142);
    let top = '';
    for (const side of [1, -1]) {
      top += s(CYAN, -2.02, side * 0.18, -1.2, side * 0.34, 0.24);
      top += s(LIME, -1.9, side * 0.46, -1.15, side * 0.2, 0.09);
      top += s(CYAN, -0.5, side * 0.62, 0.3, side * 0.46, 0.2);
      top += s(LIME, 0.9, side * 0.5, 1.76, side * 0.66, 0.16);
    }
    top += s(CYAN, 1.1, -0.2, 1.75, 0.2, 0.26);
    top += word('KHAN-AM', x(-0.35), y(0.3), x(1.3) - x(-0.35), y(-0.3) - y(0.3), '#f4f6f8', '#0b0c0e', LIME);
    top += p.mud(x(-2.05), 0, 220, 256, 200);
    svg += `<g transform="translate(0 512)"><svg width="1024" height="256" overflow="hidden">${top}</svg></g>`;
  }
  // Front and rear faces.
  {
    let front = p.splash(CYAN, 40, 150, 210, 110, 60) + p.splash(LIME, 330, 120, 500, 180, 50) + p.splash(LIME, 20, 210, 160, 190, 34) + p.splash(CYAN, 340, 205, 480, 215, 30);
    front += word('RR', 232, 96, 48, 22, LIME) + p.mud(0, 130, 512, 126, 500);
    svg += `<g transform="translate(0 768)"><svg width="512" height="256" overflow="hidden">${front}</svg></g>`;
    let rear = p.splash(CYAN, 0, 60, 110, 130, 46) + p.splash(LIME, 150, 140, 256, 60, 40);
    rear += word('KHAN-AM', 56, 106, 144, 30, LIME) + p.mud(0, 110, 256, 146, 420);
    svg += `<g transform="translate(512 768)"><svg width="256" height="256" overflow="hidden">${rear}</svg></g>`;
  }
  // Honeycomb.
  {
    let comb = `<rect width="${GRILLE.w}" height="${GRILLE.h}" fill="#050506"/>`;
    const r = 10;
    for (let row = -1; row < 9; row++) {
      for (let col = -1; col < 16; col++) {
        const cx = col * r * 1.732 + (row % 2) * r * 0.866;
        const cy = row * r * 1.5;
        comb += `<polygon points="${Array.from({ length: 6 }, (_, i) => `${(cx + Math.cos((i * Math.PI) / 3 + Math.PI / 6) * r).toFixed(1)},${(cy + Math.sin((i * Math.PI) / 3 + Math.PI / 6) * r).toFixed(1)}`).join(' ')}" fill="none" stroke="#3f434a" stroke-width="2.6"/>`;
      }
    }
    svg += `<g transform="translate(${GRILLE.u} ${GRILLE.v})"><svg width="${GRILLE.w}" height="${GRILLE.h}" overflow="hidden">${comb}</svg></g>`;
  }
  // The header board.
  svg += `<g transform="translate(${BOARD.u} ${BOARD.v})"><svg width="${BOARD.w}" height="${BOARD.h}" overflow="hidden"><rect width="256" height="64" fill="#0d0e11"/>${word('KHAN-AM', 34, 10, 190, 44, '#f4f6f8')}${p.splash(LIME, 0, 52, 60, 14, 12)}${p.splash(CYAN, 200, 58, 256, 16, 14)}</svg></g>`;
  // Plain black for undersides.
  svg += '<rect x="960" y="960" width="64" height="64" fill="#0d0e11"/></svg>';
  return Buffer.from(svg);
}

// ---------------------------------------------------------------- glTF
// One indexed primitive from flat triangles; corners that agree are shared.
function primitive(doc, buffer, tris, textured, material) {
  const position = [];
  const normal = [];
  const extra = [];
  const index = [];
  const seen = new Map();
  for (const t of tris) {
    const n = norm(cross(sub(t.p[1], t.p[0]), sub(t.p[2], t.p[0])));
    const nq = n.map((v) => Math.round(v * 127));
    t.p.forEach((p, i) => {
      const value = textured ? t.uvs[i].map((v) => Math.round(v * 65535)) : t.colour.map((v) => Math.max(1, Math.round(v * 255)));
      const key = `${p.map((v) => v.toFixed(5))}|${nq}|${value}`;
      let at = seen.get(key);
      if (at === undefined) {
        at = seen.size;
        seen.set(key, at);
        position.push(...p);
        normal.push(...nq);
        extra.push(...value);
      }
      index.push(at);
    });
  }
  const accessor = (type, array, normalized = false) => doc.createAccessor().setType(type).setArray(array).setNormalized(normalized).setBuffer(buffer);
  const prim = doc.createPrimitive()
    .setMaterial(material)
    .setIndices(accessor('SCALAR', seen.size > 65535 ? new Uint32Array(index) : new Uint16Array(index)))
    .setAttribute('POSITION', accessor('VEC3', new Float32Array(position)))
    .setAttribute('NORMAL', accessor('VEC3', new Int8Array(normal), true));
  if (textured) prim.setAttribute('TEXCOORD_0', accessor('VEC2', new Uint16Array(extra), true));
  else prim.setAttribute('COLOR_0', accessor('VEC3', new Uint8Array(extra), true));
  return prim;
}

async function write(file, lite) {
  const doc = new Document();
  const buffer = doc.createBuffer();
  doc.createExtension(KHRMeshQuantization).setRequired(true);
  const texture = doc.createTexture('livery')
    .setMimeType('image/jpeg')
    .setImage(await sharp(atlas()).resize(lite ? 512 : 1024).jpeg({ quality: lite ? 80 : 85, chromaSubsampling: '4:4:4' }).toBuffer());
  const paint = doc.createMaterial('paint').setRoughnessFactor(0.55).setMetallicFactor(0);
  const livery = doc.createMaterial('livery').setBaseColorTexture(texture).setRoughnessFactor(0.32).setMetallicFactor(0);
  const scene = doc.createScene();
  const meshOf = (name, part) => {
    const mesh = doc.createMesh(name);
    if (part.paint.length > 0) mesh.addPrimitive(primitive(doc, buffer, part.paint, false, paint));
    if (part.livery.length > 0) mesh.addPrimitive(primitive(doc, buffer, part.livery, true, livery));
    return mesh;
  };
  const node = (name, mesh, at = [0, 0, 0]) => scene.addChild(doc.createNode(name).setTranslation(at).setMesh(mesh));
  node('body', meshOf('body', body(lite)));
  const chair = meshOf('seat', seat(lite));
  const places = [['driver', -0.45, -0.8], ['seat1', 0.45, -0.8], ['seat2', -0.45, 0.3], ['seat3', 0.45, 0.3], ['seat4', -0.45, 1.4], ['seat5', 0.45, 1.4]];
  for (const [id, x, z] of places) node(`seat-${id}`, chair, [x, 0.984, z]);
  node('steering-wheel', meshOf('steering', steeringWheel(lite)), [-0.45, 1.245, -1.05]);
  for (const [side, out] of [['left', -1], ['right', 1]]) {
    const tyre = meshOf(`wheel-${side}`, wheel(out, lite));
    node(`wheel-front-${side}`, tyre, [out * TRACK, RADIUS, -BASE]);
    node(`wheel-back-${side}`, tyre, [out * TRACK, RADIUS, BASE]);
  }
  await new NodeIO().registerExtensions([KHRMeshQuantization]).write(OUT + file, doc);
  let triangles = 0;
  for (const n of scene.listChildren()) for (const prim of n.getMesh().listPrimitives()) triangles += prim.getIndices().getCount() / 3;
  const { min, max } = getBounds(scene);
  console.log(file, 'triangles', triangles, 'bytes', statSync(OUT + file).size, 'longest', Math.max(...max.map((v, i) => v - min[i])).toFixed(4), 'box', min.map((v) => v.toFixed(3)).join(' '), max.map((v) => v.toFixed(3)).join(' '));
}

await write('buggy.glb', false);
await write('buggy-phone.glb', true);
