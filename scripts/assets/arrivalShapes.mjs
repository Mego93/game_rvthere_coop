// Hand-made versions for buildArrivalLight.mjs: boxes, lofts and car bodies that keep a silhouette and its colours where simplifying tears it.

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a) => a.map((x) => x / (Math.hypot(...a) || 1));

// A welded primitive's triangles with their corners in the space `matrix` leads to (the model's root).
export function triangleList(welded, matrix) {
  const positions = welded.attributes.POSITION.array;
  const list = [];
  for (let t = 0; t < welded.indices.length; t += 3) {
    const ids = [0, 1, 2].map((k) => welded.indices[t + k]);
    const p = ids.map((v) => apply(matrix, positions.subarray(v * 3, v * 3 + 3)));
    const normal = unit(cross(sub(p[1], p[0]), sub(p[2], p[0]))).map((x) => x * welded.side);
    list.push({ ids, p, normal, middle: [0, 1, 2].map((c) => (p[0][c] + p[1][c] + p[2][c]) / 3) });
  }
  return list;
}

export const apply = (m, [x, y, z]) => [0, 1, 2].map((r) => m[r] * x + m[4 + r] * y + m[8 + r] * z + m[12 + r]);

// The inverse of a transform made of turns, scales and a shift.
export function invert(m) {
  const [a, b, c, d, e, f, g, h, i] = [m[0], m[4], m[8], m[1], m[5], m[9], m[2], m[6], m[10]];
  const det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
  const r = [(e * i - f * h) / det, (c * h - b * i) / det, (b * f - c * e) / det, (f * g - d * i) / det, (a * i - c * g) / det, (c * d - a * f) / det, (d * h - e * g) / det, (b * g - a * h) / det, (a * e - b * d) / det];
  const t = [0, 1, 2].map((k) => -(r[k * 3] * m[12] + r[k * 3 + 1] * m[13] + r[k * 3 + 2] * m[14]));
  return [r[0], r[3], r[6], 0, r[1], r[4], r[7], 0, r[2], r[5], r[8], 0, ...t, 1];
}

// Collects triangles in root space and hands them back in the primitive's own, coloured from its source triangles.
export class Build {
  constructor(welded, matrix, source = triangleList(welded, matrix)) {
    this.welded = welded;
    this.back = invert(matrix);
    this.mirrored = determinant(matrix) < 0;
    this.source = source;
    this.data = Object.fromEntries(Object.keys(welded.attributes).map((s) => [s, []]));
    this.indices = [];
  }

  // The source triangle a new face at `point` facing `normal` should look like.
  like(point, normal, among = this.source) {
    let best = among[0];
    let score = Infinity;
    for (const triangle of among) {
      const away = Math.hypot(...sub(triangle.middle, point)) * (2 - dot(triangle.normal, normal));
      if (away < score) [best, score] = [triangle, away];
    }
    return best;
  }

  // For a flat face: the largest source triangle turned the same way, so one face has one colour.
  largest(normal, among = this.source) {
    const area = (t) => Math.hypot(...cross(sub(t.p[1], t.p[0]), sub(t.p[2], t.p[0])));
    const same = among.filter((t) => dot(t.normal, normal) > 0.7);
    return (same.length ? same : among).reduce((a, b) => (area(b) > area(a) ? b : a));
  }

  // A triangle that faces `normal`; `shade` darkens a vertex colour.
  tri(corners, normal, { shade = 1, match = false, flat = false, vertex: fixed, among, like: given } = {}) {
    const turned = dot(cross(sub(corners[1], corners[0]), sub(corners[2], corners[0])), normal) < 0;
    const [a, b, c] = corners;
    const ordered = turned !== this.mirrored !== this.welded.side < 0 ? [a, c, b] : [a, b, c];
    const middle = [0, 1, 2].map((k) => (a[k] + b[k] + c[k]) / 3);
    const like = given ?? (flat ? this.largest(normal, among) : this.like(middle, normal, among));
    for (const [k, corner] of ordered.entries()) {
      // With `match`, each corner takes the nearest vertex of the face it copies, so a picture stays on it.
      const vertex = fixed ?? (match && !flat ? like.ids.reduce((best, id, i) => (Math.hypot(...sub(like.p[i], corner)) < best[1] ? [id, Math.hypot(...sub(like.p[i], corner))] : best), [like.ids[k], Infinity])[0] : like.ids[k]);
      for (const [semantic, { array, size }] of Object.entries(this.welded.attributes)) {
        if (semantic === 'POSITION') this.data[semantic].push(...apply(this.back, corner));
        else if (semantic === 'NORMAL') this.data[semantic].push(0, 1, 0);
        else {
          let value = [...array.subarray(vertex * size, vertex * size + size)];
          // The texel in the middle of the triangle, not one on a seam.
          if (flat && semantic === 'TEXCOORD_0') value = value.map((_, c) => like.ids.reduce((sum, id) => sum + array[id * size + c], 0) / 3);
          if (semantic === 'COLOR_0') value.forEach((v, i) => { if (i < 3) value[i] = v * shade; });
          this.data[semantic].push(...value);
        }
      }
      this.indices.push(this.indices.length);
    }
  }

  // A vertex of the colour that covers most of the source's faces that pass `where`.
  dominant(where) {
    const colour = this.welded.attributes.COLOR_0 ?? this.welded.attributes.TEXCOORD_0;
    const areas = new Map();
    for (const triangle of this.source.filter(where)) {
      const vertex = triangle.ids[0];
      const key = colour ? `${Array.from(colour.array.subarray(vertex * colour.size, (vertex + 1) * colour.size), (v) => v.toFixed(2))}` : '';
      const area = Math.hypot(...cross(sub(triangle.p[1], triangle.p[0]), sub(triangle.p[2], triangle.p[0])));
      const [sum, first] = areas.get(key) ?? [0, vertex];
      areas.set(key, [sum + area, first]);
    }
    return [...areas.values()].sort((a, b) => b[0] - a[0])[0]?.[1] ?? this.source[0].ids[0];
  }

  quad([a, b, c, d], normal, options = {}) {
    // Both halves copy one source triangle, so the face shows no diagonal.
    const middle = [0, 1, 2].map((k) => (a[k] + b[k] + c[k] + d[k]) / 4);
    options = { like: options.flat ? this.largest(normal, options.among) : this.like(middle, normal, options.among), ...options };
    this.tri([a, b, c], normal, options);
    this.tri([a, c, d], normal, options);
  }

  // A source triangle as it is.
  keep({ ids }) {
    for (const vertex of ids) {
      for (const [semantic, { array, size }] of Object.entries(this.welded.attributes)) this.data[semantic].push(...array.subarray(vertex * size, vertex * size + size));
      this.indices.push(this.indices.length);
    }
  }

  // Nothing to see, but the primitive stays in its place.
  nothing() {
    const [vertex] = this.source[0].ids;
    for (let k = 0; k < 3; k++) {
      for (const [semantic, { array, size }] of Object.entries(this.welded.attributes)) this.data[semantic].push(...array.subarray(vertex * size, vertex * size + size));
      this.indices.push(this.indices.length);
    }
  }

  done() {
    if (!this.indices.length) this.nothing();
    const attributes = Object.fromEntries(Object.entries(this.welded.attributes).map(([s, { size }]) => [s, { array: Float32Array.from(this.data[s]), size }]));
    return { welded: { ...this.welded, attributes }, indices: Uint32Array.from(this.indices) };
  }
}

const determinant = (m) => m[0] * (m[5] * m[10] - m[6] * m[9]) - m[4] * (m[1] * m[10] - m[2] * m[9]) + m[8] * (m[1] * m[6] - m[2] * m[5]);

export function bounds(points) {
  const min = [0, 1, 2].map((c) => Math.min(...points.map((p) => p[c])));
  const max = [0, 1, 2].map((c) => Math.max(...points.map((p) => p[c])));
  return { min, max };
}

// Triangles joined by shared corners; with `colours`, only corners of one colour join.
export function pieces(list, welded, colours = false) {
  const colour = welded.attributes.COLOR_0;
  const key = (triangle, k) => {
    const v = triangle.ids[k];
    return `${triangle.p[k].map((x) => x.toFixed(4))}${colours && colour ? colour.array.subarray(v * colour.size, (v + 1) * colour.size) : ''}`;
  };
  const parent = new Map();
  const find = (k) => {
    if (!parent.has(k)) parent.set(k, k);
    while (parent.get(k) !== k) {
      parent.set(k, parent.get(parent.get(k)));
      k = parent.get(k);
    }
    return k;
  };
  for (const t of list) for (const k of [1, 2]) parent.set(find(key(t, k)), find(key(t, 0)));
  const out = new Map();
  for (const t of list) {
    const root = find(key(t, 0));
    if (!out.has(root)) out.set(root, []);
    out.get(root).push(t);
  }
  return [...out.values()];
}

export function box(build, { min, max }, faces = ['-x', '+x', '-y', '+y', '-z', '+z'], options) {
  for (const face of faces) {
    const axis = 'xyz'.indexOf(face[1]);
    const sign = face[0] === '-' ? -1 : 1;
    const u = (axis + 1) % 3;
    const w = (axis + 2) % 3;
    const corner = (a, b) => {
      const p = [0, 0, 0];
      p[axis] = sign < 0 ? min[axis] : max[axis];
      p[u] = a ? max[u] : min[u];
      p[w] = b ? max[w] : min[w];
      return p;
    };
    build.quad([corner(0, 0), corner(1, 0), corner(1, 1), corner(0, 1)], [0, 1, 2].map((c) => (c === axis ? sign : 0)), options);
  }
}

// Each piece as its box. A piece of a few triangles stays as it is; a piece under `least` of the model's size goes.
export function boxes(build, { least = 0, small = 0, smallFaces, faces, colours = true, match = true, flat = false, exact = 12 } = {}) {
  const size = bounds(build.source.flatMap((t) => t.p));
  const whole = Math.max(...size.max.map((v, c) => v - size.min[c]));
  for (const piece of pieces(build.source, build.welded, colours)) {
    const around = bounds(piece.flatMap((t) => t.p));
    const longest = Math.max(...around.max.map((v, c) => v - around.min[c]));
    if (longest < least * whole) continue;
    if (piece.length <= exact) piece.forEach((t) => build.keep(t));
    else box(build, around, longest < small * whole ? smallFaces : faces, { match, flat, among: piece });
  }
}

// The 8 directions of a cross-section round the upright axis; where two neighbouring support lines meet is a corner.
function section(points, sides) {
  const centre = [0, 2].map((c) => (Math.min(...points.map((p) => p[c])) + Math.max(...points.map((p) => p[c]))) / 2);
  const reach = Array.from({ length: sides }, (_, i) => {
    const a = (i / sides) * Math.PI * 2;
    const d = [Math.cos(a), Math.sin(a)];
    return { d, far: Math.max(0, ...points.map((p) => (p[0] - centre[0]) * d[0] + (p[2] - centre[1]) * d[1])) };
  });
  return reach.map((one, i) => {
    const two = reach[(i + 1) % sides];
    const det = one.d[0] * two.d[1] - one.d[1] * two.d[0];
    return [centre[0] + (one.far * two.d[1] - two.far * one.d[1]) / det, centre[1] + (two.far * one.d[0] - one.far * two.d[0]) / det];
  });
}

// The heights where the outline bends: the source's own rings, thinned until the outline moves by less than `tolerance`.
function levels(points, sides, tolerance) {
  const low = Math.min(...points.map((p) => p[1]));
  const high = Math.max(...points.map((p) => p[1]));
  const near = (high - low) * 0.004;
  const rings = [];
  for (const p of [...points].sort((a, b) => a[1] - b[1])) {
    const last = rings[rings.length - 1];
    if (last && p[1] - last.y <= near) last.points.push(p);
    else rings.push({ y: p[1], points: [p] });
  }
  for (const ring of rings) ring.section = section(ring.points, sides);
  const drift = (a, b, m) => {
    const t = (m.y - a.y) / (b.y - a.y);
    return Math.max(...m.section.map((p, i) => Math.hypot(p[0] - (a.section[i][0] + t * (b.section[i][0] - a.section[i][0])), p[1] - (a.section[i][1] + t * (b.section[i][1] - a.section[i][1])))));
  };
  const thin = (from, to) => {
    let worst = 0;
    let at = -1;
    for (let k = from + 1; k < to; k++) {
      const d = drift(rings[from], rings[to], rings[k]);
      if (d > worst) [worst, at] = [d, k];
    }
    return worst > tolerance ? [...thin(from, at), ...thin(at, to).slice(1)] : [rings[from], rings[to]];
  };
  return rings.length > 1 ? thin(0, rings.length - 1) : rings;
}

// A solid of revolution-like stacked outlines through the piece's vertices. `open` leaves the top a rim of that width, with an inner wall.
export function loft(build, points, { sides = 8, tolerance = 0.02, open = 0, match = false, flat = false } = {}) {
  const rings = levels(points, sides, tolerance);
  const at = (ring, i) => [ring.section[i % sides][0], ring.y, ring.section[i % sides][1]];
  const out = (i) => {
    const a = ((i + 1) / sides) * Math.PI * 2;
    return [Math.cos(a), 0, Math.sin(a)];
  };
  for (let r = 0; r + 1 < rings.length; r++) {
    for (let i = 0; i < sides; i++) build.quad([at(rings[r], i), at(rings[r], i + 1), at(rings[r + 1], i + 1), at(rings[r + 1], i)], out(i), { match, flat });
  }
  const top = rings[rings.length - 1];
  const centre = (ring) => [0, 1, 2].map((c) => Array.from({ length: sides }, (_, i) => at(ring, i)[c]).reduce((a, b) => a + b) / sides);
  if (open) {
    const middle = centre(top);
    const inner = (ring, i) => at(ring, i).map((v, c) => (c === 1 ? v : middle[c] + (v - middle[c]) * (1 - open)));
    const floor = rings[Math.max(0, rings.length - 2)];
    for (let i = 0; i < sides; i++) {
      build.quad([at(top, i), at(top, i + 1), inner(top, i + 1), inner(top, i)], [0, 1, 0], { match, flat });
      const low = (k) => inner(top, k).map((v, c) => (c === 1 ? floor.y : v));
      build.quad([inner(top, i), inner(top, i + 1), low(i + 1), low(i)], out(i).map((v) => -v), { match, flat });
    }
  } else {
    for (let i = 1; i + 1 < sides; i++) build.tri([at(top, 0), at(top, i), at(top, i + 1)], [0, 1, 0], { match, flat });
  }
}

// A wheel: a short drum lying along x.
export function drum(build, { min, max }, sides = 8, options = undefined) {
  const [y, z] = [1, 2].map((c) => (min[c] + max[c]) / 2);
  const ry = (max[1] - min[1]) / 2;
  const rz = (max[2] - min[2]) / 2;
  const at = (x, i) => {
    const a = (i / sides) * Math.PI * 2;
    return [x, y + Math.cos(a) * ry, z + Math.sin(a) * rz];
  };
  for (let i = 0; i < sides; i++) {
    const a = ((i + 0.5) / sides) * Math.PI * 2;
    build.quad([at(min[0], i), at(min[0], i + 1), at(max[0], i + 1), at(max[0], i)], [0, Math.cos(a), Math.sin(a)], options);
  }
  for (let i = 1; i + 1 < sides; i++) {
    build.tri([at(min[0], 0), at(min[0], i), at(min[0], i + 1)], [-1, 0, 0], options);
    build.tri([at(max[0], 0), at(max[0], i), at(max[0], i + 1)], [1, 0, 0], options);
  }
}

// Ramer-Douglas-Peucker on (z, y) points.
function thinLine(line, tolerance) {
  if (line.length < 3) return line;
  const [a, b] = [line[0], line[line.length - 1]];
  let worst = 0;
  let at = 0;
  for (let i = 1; i + 1 < line.length; i++) {
    const t = (line[i][0] - a[0]) / (b[0] - a[0] || 1);
    const d = Math.abs(line[i][1] - (a[1] + t * (b[1] - a[1])));
    if (d > worst) [worst, at] = [d, i];
  }
  return worst > tolerance ? [...thinLine(line.slice(0, at + 1), tolerance), ...thinLine(line.slice(at), tolerance).slice(1)] : [a, b];
}

// The side view of a body along z: its top and bottom edges, read off the triangles that cross each station.
export function outline(triangles, stations = 40, tolerance = 0.035) {
  const { min, max } = bounds(triangles.flatMap((t) => t.p));
  const top = [];
  const bottom = [];
  for (let i = 0; i <= stations; i++) {
    const z = min[2] + (max[2] - min[2]) * Math.min(0.995, Math.max(0.005, i / stations));
    const heights = [];
    for (const { p } of triangles) {
      for (let k = 0; k < 3; k++) {
        const [a, b] = [p[k], p[(k + 1) % 3]];
        if ((a[2] - z) * (b[2] - z) <= 0 && a[2] !== b[2]) heights.push(a[1] + ((z - a[2]) / (b[2] - a[2])) * (b[1] - a[1]));
      }
    }
    if (!heights.length) continue;
    top.push([z, Math.max(...heights)]);
    bottom.push([z, Math.min(...heights)]);
  }
  top[0][0] = bottom[0][0] = min[2];
  top[top.length - 1][0] = bottom[bottom.length - 1][0] = max[2];
  return { top: thinLine(top, tolerance), bottom: thinLine(bottom, tolerance), min, max };
}

const heightAt = (line, z) => {
  const i = Math.max(1, line.findIndex(([at]) => at >= z));
  const [a, b] = [line[i - 1], line[i]];
  return a[1] + ((z - a[0]) / (b[0] - a[0] || 1)) * (b[1] - a[1]);
};

// A car body: the side view drawn across the width, in a lower part and a narrower cabin above the belt line, with dark side windows.
export function body(build, shape, { windows = true, paint = {} } = {}) {
  const { top, bottom, min, max } = shape;
  const belt = min[1] + (max[1] - min[1]) * 0.6;
  const wide = (max[0] - min[0]) / 2;
  const middle = (max[0] + min[0]) / 2;
  const slab = (upper, lower, half, side_ = paint.side, roof_ = paint.roof) => {
    const stations = [...new Set([...upper, ...lower].map(([z]) => z))].sort((a, b) => a - b);
    const ring = stations.map((z) => ({ z, hi: Math.max(heightAt(upper, z), heightAt(lower, z)), lo: heightAt(lower, z) }));
    for (let i = 0; i + 1 < ring.length; i++) {
      const [a, b] = [ring[i], ring[i + 1]];
      for (const side of [-1, 1]) {
        const x = middle + side * half;
        build.quad([[x, a.lo, a.z], [x, b.lo, b.z], [x, b.hi, b.z], [x, a.hi, a.z]], [side, 0, 0], { vertex: side_ });
      }
      const [l, r] = [middle - half, middle + half];
      build.quad([[l, a.hi, a.z], [r, a.hi, a.z], [r, b.hi, b.z], [l, b.hi, b.z]], [0, 1, 0], { vertex: roof_ });
      build.quad([[l, a.lo, a.z], [r, a.lo, a.z], [r, b.lo, b.z], [l, b.lo, b.z]], [0, -1, 0], { vertex: side_ });
    }
    for (const [end, way] of [[ring[0], -1], [ring[ring.length - 1], 1]]) {
      if (end.hi - end.lo > 0.01) build.quad([[middle - half, end.lo, end.z], [middle + half, end.lo, end.z], [middle + half, end.hi, end.z], [middle - half, end.hi, end.z]], [0, 0, way], { vertex: side_ });
    }
  };
  const low = thinLine(top.map(([z, y]) => [z, Math.min(y, belt)]), 0.02);
  slab(low, bottom, wide * 0.97);
  const cabin = top.filter(([, y]) => y > belt);
  if (cabin.length < 2) return;
  const step = (max[2] - min[2]) / 200;
  const from = Math.max(min[2], cabin[0][0] - step * 6);
  const to = Math.min(max[2], cabin[cabin.length - 1][0] + step * 6);
  const roof = [[from, belt], ...cabin, [to, belt]];
  slab(roof, [[from, belt - 0.01], [to, belt - 0.01]], wide * 0.86, paint.pillar, paint.roof);
  if (!windows) return;
  const zs = cabin.map(([z]) => z);
  const [w0, w1] = [Math.min(...zs), Math.max(...zs)];
  const high = Math.max(...cabin.map(([, y]) => y));
  for (const side of [-1, 1]) {
    const x = middle + side * (wide * 0.86 + 0.008);
    const pane = (a, b) => build.quad([[x, belt + 0.04, a], [x, belt + 0.04, b], [x, high - 0.09, b - (b - a) * 0.08], [x, high - 0.09, a + (b - a) * 0.08]], [side, 0, 0], paint.glass === undefined ? { shade: 0.3 } : { vertex: paint.glass });
    const half = (w0 + w1) / 2;
    pane(w0, half - 0.05);
    pane(half + 0.05, w1);
  }
}

