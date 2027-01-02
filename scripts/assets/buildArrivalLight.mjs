// Builds models/arrival/light.glb: simpler versions of what the arrival draws far off. Run: node scripts/assets/buildArrivalLight.mjs
// Needs meshoptimizer, which is not a dependency: `npm i --no-save meshoptimizer`, or MESHOPT=<folder of the package>.
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Document, NodeIO, getBounds } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRMeshQuantization } from '@gltf-transform/extensions';
import { Build, body, bounds as around, box, boxes, drum, loft, outline, pieces, triangleList } from './arrivalShapes.mjs';

const MODELS = fileURLToPath(new URL('../../packages/client/public/models/', import.meta.url));
const meshoptEntry = process.env.MESHOPT ? join(resolve(process.env.MESHOPT), 'index.js') : createRequire(import.meta.url).resolve('meshoptimizer');
const { MeshoptSimplifier } = await import(pathToFileURL(meshoptEntry));
await MeshoptSimplifier.ready;

// Longest side in metres as modelManifest.ts draws it; the terminal set is already in metres.
const SKETCHFAB = {
  'palm-tall': 7, 'suitcase-trunk': 0.7, 'bollard-post': 0.9, 'suitcase-brown': 0.75, hedge: 5, 'flag-pole': 6, 'suitcase-rolling': 0.75,
  'baggage-cart': 2.6, 'lamp-post': 5, 'traffic-cone': 0.7, 'luggage-trolley': 1.7, 'drain-grate': 0.9, 'bench-modern': 1.8, 'taxi-yellow': 4.4,
  'booth-guard': 3, bin: 1, 'wayfinding-totem': 2, fountain: 5, 'planter-urn': 1, 'guard-booth': 3, taxi: 4.6, minibus: 5.3, 'seats-row': 2,
  'car-sedan': 4.5, 'car-hatch': 3.8, 'car-sedan-phone': 4.5, 'car-hatch-phone': 3.8, 'bus-stop-glass': 3.5, 'cafe-terrace': 3,
};

// error: largest surface drift in metres; about one pixel at 10 m (mid) and at 35 m (far) on a 720p screen.
// least: no connected piece of a primitive is cut below this many triangles, so bottles, legs and rails stay solid.
const LEVELS = { mid: { ratio: 0.36, error: 0.016, least: 12 }, far: { ratio: 0.09, error: 0.05, least: 6 } };

// foliage: the material of the primitive holding leaves; pieces up to `small` triangles are leaves, `keep` of them drawn, `wide` times as wide.
const THIN = { far: { error: 0.012 } };
const OVERRIDES = {
  // Cloth that goes faceted, gold bands that sink into the desk, glass and stripes that lie on the walls.
  'flag-pole': { mid: { ownNormals: true }, far: { ownNormals: true } },
  'info-desk': { mid: { error: 0.004 }, far: { error: 0.006 } },
  jetbridge: { mid: { ratio: 1 }, far: { ratio: 1 } },
  'luggage-trolley': THIN,
  'baggage-cart': THIN,
  'potted-palm': {
    mid: { foliage: { material: 'paint', small: 48, keep: 1, wide: 1, ratio: 0.5, least: 4 } },
    far: { foliage: { material: 'paint', small: 48, keep: 0.5, wide: 1.8, ratio: 0.2, least: 4 } },
  },
  'planter-urn': {
    mid: { foliage: { material: 'Flowers', small: 66, keep: 0.45, wide: 1.4, ratio: 0.35, least: 2 } },
    far: { foliage: { material: 'Flowers', small: 66, keep: 0.14, wide: 2.4, ratio: 0.1, least: 1 } },
  },
  // Only its rings give the cone its outline, so it is cut gently.
  'traffic-cone': { mid: { ratio: 0.65, error: 0.003 }, far: { ratio: 0.26, error: 0.008, least: 24 } },
  'palm-tall': {
    mid: { foliage: { material: 'Palmtree-leaf', small: 36, keep: 1, wide: 1.05, ratio: 0.42, least: 10 } },
    far: { ratio: 0.2, foliage: { material: 'Palmtree-leaf', small: 36, keep: 0.6, wide: 1.6, ratio: 0.3, least: 8 } },
  },
};

// The versions the scene draws in such numbers that they are cut to a budget, or made by hand, for one primitive or for all.
// `target` cuts to that many triangles however far it drifts; `make` builds the version.
const BUDGET = (target) => ({ target });
const hand = (make) => ({ make });
// Stock on a shelf is seen from the front.
const SHELF = { small: 0.3, smallFaces: ['+y', '+z'], exact: 4 };
const CARS = ['car-sedan', 'car-hatch', 'car-sedan-phone', 'car-hatch-phone', 'taxi-yellow'];
const RECIPES = {
  'seats-row': { mid: () => hand((b) => boxes(b, { least: 0.02, exact: 100 })), far: () => hand((b) => boxes(b, { least: 0.1, colours: false, exact: 8, faces: ['-x', '+x', '+y', '-z', '+z'] })) },
  'planter-urn': { far: (material) => (material === 'GardenUrn' ? hand((b) => stack(b, { sides: 8, tolerance: 0.018, flat: true })) : undefined) },
  'palm-tall': { far: (material) => BUDGET(material === 'Palmtree-leaf' ? 210 : 40) },
  'suitcase-brown': { far: () => BUDGET(90) },
  'suitcase-trunk': { far: () => hand((b) => boxes(b, { least: 0.08, colours: false, flat: true })) },
  'luggage-trolley': { far: () => BUDGET(230) },
  'baggage-cart': { far: () => BUDGET(250) },
  'bench-modern': { far: () => hand((b) => boxes(b, { least: 0.05, colours: false, flat: true })) },
  'cafe-terrace': { far: (material) => BUDGET({ parasol: 90, table: 20, chairs: 130 }[material]) },
  'bus-stop-glass': { far: () => hand((b) => boxes(b, { least: 0.06, colours: false, flat: true })) },
  'booth-guard': {
    far: (material) => {
      if (material.startsWith('Roof')) return BUDGET(40);
      return /Booth_Table|Booth_Locker|Inside|Ceiling|Light|Inner/.test(material) ? hand(() => {}) : hand((b) => boxes(b, { least: 0.12, colours: false, flat: true }));
    },
  },
  'guard-booth': { far: (material) => hand((b) => booth(b, material === 'ParkingBoothMain')) },
  fountain: { far: (material) => (material === 'Material_2' ? hand((b) => stack(b, { sides: 12, tolerance: 0.1, open: 0.12 })) : BUDGET(material === 'Material_23' ? 220 : 8)) },
  'shelf-goods': { far: () => hand((b) => boxes(b, SHELF)) },
  'shelf-bottles': { far: () => hand((b) => boxes(b, SHELF)) },
  'book-rack': { far: () => hand((b) => boxes(b, SHELF)) },
  'sweets-stand': { far: () => hand((b) => boxes(b, { ...SHELF, exact: 12 })) },
  taxi: { far: () => BUDGET(520) },
};

// A booth: flat boxes, and on the cabin a dark window on each side.
function booth(build, cabin) {
  boxes(build, { least: 0.04, colours: false, flat: true });
  if (!cabin) return;
  const { min, max } = around(build.source.flatMap((t) => t.p));
  const tall = max[1] - min[1];
  const side = (axis, sign, low, high, inset, out, among, window) => {
    const other = 2 - axis;
    const corner = (along, y) => {
      const p = [0, y, 0];
      p[axis] = (sign < 0 ? min[axis] : max[axis]) + sign * out;
      p[other] = along;
      return p;
    };
    const [from, to] = [min[other] + inset, max[other] - inset];
    build.quad([corner(from, min[1] + tall * low), corner(to, min[1] + tall * low), corner(to, min[1] + tall * high), corner(from, min[1] + tall * high)], [0, 1, 2].map((c) => (c === axis ? sign : 0)), window ? { vertex: window } : { flat: true, among });
  };
  const roof = build.source.filter((t) => t.middle[1] > min[1] + tall * 0.88);
  // The window's frame is the dark part of the picture: the triangle nearest the middle of the window.
  const pane = (axis, sign) => {
    const middle = [0, 1, 2].map((c) => (min[c] + max[c]) / 2);
    middle[1] = min[1] + tall * 0.64;
    middle[axis] = sign < 0 ? min[axis] : max[axis];
    return build.like(middle, [0, 1, 2].map((c) => (c === axis ? sign : 0))).ids[0];
  };
  for (const [axis, sign] of [[0, -1], [0, 1], [2, -1], [2, 1]]) {
    side(axis, sign, 0.45, 0.8, (max[2 - axis] - min[2 - axis]) * 0.12, 0.006, null, pane(axis, sign));
    side(axis, sign, 0.86, 1.005, -0.006, 0.008, roof);
  }
}

// Every piece of the primitive as stacked outlines.
function stack(build, options) {
  for (const piece of pieces(build.source, build.welded)) {
    if (piece.length < 8) piece.forEach((t) => build.keep(t));
    else loft(build, piece.flatMap((t) => t.p), options);
  }
}

const sources = [
  ...Object.entries(SKETCHFAB).map(([name, size]) => ({ name, file: `sketchfab/${name}.glb`, size })),
  ...readdirSync(join(MODELS, 'terminal'))
    .filter((f) => f.endsWith('.glb') && f !== 'airliner.glb')
    .sort()
    .map((f) => ({ name: f.slice(0, -4), file: `terminal/${f}` })),
];

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const out = new Document();
const buffer = out.createBuffer();
const scene = out.createScene('light');
out.getRoot().setDefaultScene(scene);

function read(accessor) {
  const size = accessor.getElementSize();
  const data = new Float32Array(accessor.getCount() * size);
  const element = [];
  for (let i = 0; i < accessor.getCount(); i++) data.set(accessor.getElement(i, element), i * size);
  return data;
}

// One vertex per distinct position, normal, uv and colour.
// Without a texture the uvs mean nothing and the normals are remade afterwards, so neither holds vertices apart.
function weld(prim, plain) {
  const semantics = ['POSITION', 'NORMAL', 'TEXCOORD_0', 'COLOR_0'].filter((s) => prim.getAttribute(s));
  const data = Object.fromEntries(semantics.map((s) => [s, read(prim.getAttribute(s))]));
  const sizes = Object.fromEntries(semantics.map((s) => [s, prim.getAttribute(s).getElementSize()]));
  const step = { POSITION: 0, NORMAL: 0.02, TEXCOORD_0: 1 / 4096, COLOR_0: 1 / 255 };
  const count = prim.getAttribute('POSITION').getCount();
  const source = prim.getIndices();
  const total = source ? source.getCount() : count;
  const seen = new Map();
  const remap = new Uint32Array(count);
  const kept = [];
  const apart = plain ? semantics.filter((s) => s === 'POSITION' || s === 'COLOR_0') : semantics;
  for (let i = 0; i < count; i++) {
    let key = '';
    for (const s of apart) {
      for (let c = 0; c < sizes[s]; c++) {
        const v = data[s][i * sizes[s] + c];
        key += `${step[s] ? Math.round(v / step[s]) : v},`;
      }
    }
    let to = seen.get(key);
    if (to === undefined) {
      to = kept.length;
      seen.set(key, to);
      kept.push(i);
    }
    remap[i] = to;
  }
  const indices = new Uint32Array(total);
  for (let i = 0; i < total; i++) indices[i] = remap[source ? source.getScalar(i) : i];
  const attributes = Object.fromEntries(semantics.map((s) => {
    const n = sizes[s];
    const array = new Float32Array(kept.length * n);
    kept.forEach((from, to) => array.set(data[s].subarray(from * n, from * n + n), to * n));
    return [s, { array, size: n }];
  }));
  return { indices, attributes, plain, side: inward(prim) };
}

const WEIGHTS = { NORMAL: 0.6, TEXCOORD_0: 0.6, COLOR_0: 0.6 };

// Marks the vertices on a hard edge, a uv seam or a colour border: a permissive collapse may run along them, not across.
function seams({ attributes, plain }) {
  const positions = attributes.POSITION.array;
  const count = positions.length / 3;
  const first = new Map();
  const marked = new Set();
  const differs = (i, j, semantic, limit) => {
    const a = attributes[semantic];
    if (!a) return false;
    for (let c = 0; c < a.size; c++) if (Math.abs(a.array[i * a.size + c] - a.array[j * a.size + c]) > limit) return true;
    return false;
  };
  const keys = [];
  for (let i = 0; i < count; i++) {
    const key = positions.subarray(i * 3, i * 3 + 3).join();
    keys.push(key);
    const j = first.get(key);
    if (j === undefined) first.set(key, i);
    else if (differs(i, j, 'COLOR_0', 0.03) || (!plain && (differs(i, j, 'NORMAL', 0.5) || differs(i, j, 'TEXCOORD_0', 0.02)))) marked.add(key);
  }
  return Uint8Array.from(keys, (key) => (marked.has(key) ? 2 : 0));
}

function simplify({ attributes, indices: all, lock, plain }, ratio, error, flags, least = 1, indices = all) {
  const positions = attributes.POSITION.array;
  const extra = Object.keys(WEIGHTS).filter((s) => attributes[s] && !(plain && s !== 'COLOR_0'));
  const stride = extra.reduce((sum, s) => sum + attributes[s].size, 0);
  const count = positions.length / 3;
  const packed = new Float32Array(count * stride);
  const weights = [];
  let offset = 0;
  for (const s of extra) {
    const { array, size } = attributes[s];
    for (let i = 0; i < count; i++) packed.set(array.subarray(i * size, i * size + size), i * stride + offset);
    // Attribute weights are in the units of the error, so they shrink with it.
    for (let c = 0; c < size; c++) weights.push(WEIGHTS[s] * error);
    offset += size;
  }
  const target = Math.max(least, Math.round((indices.length / 3) * ratio)) * 3;
  if (target >= indices.length) return indices;
  const [result] = stride
    ? MeshoptSimplifier.simplifyWithAttributes(indices, positions, 3, packed, stride, weights, lock, target, error, ['ErrorAbsolute', ...flags])
    : MeshoptSimplifier.simplify(indices, positions, 3, target, error, ['ErrorAbsolute', ...flags]);
  return result.length ? result : indices.slice(0, 3);
}

// Triangles grouped by the pieces that share positions: a leaf, a frond, a pot.
function components({ indices, attributes }) {
  const positions = attributes.POSITION.array;
  const parent = Array.from({ length: positions.length / 3 }, (_, i) => i);
  const find = (i) => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
  const at = new Map();
  for (let i = 0; i < parent.length; i++) {
    const key = positions.subarray(i * 3, i * 3 + 3).join();
    if (at.has(key)) parent[find(i)] = find(at.get(key));
    else at.set(key, i);
  }
  for (let t = 0; t < indices.length; t += 3) for (const v of [indices[t + 1], indices[t + 2]]) parent[find(v)] = find(indices[t]);
  const pieces = new Map();
  for (let t = 0; t < indices.length; t += 3) {
    const root = find(indices[t]);
    if (!pieces.has(root)) pieces.set(root, []);
    pieces.get(root).push(indices[t], indices[t + 1], indices[t + 2]);
  }
  return [...pieces.values()];
}

// The direction of largest spread of the points, leaving out the directions already found.
function spread(points, found) {
  let axis = [0.577, 0.577, 0.577];
  for (let step = 0; step < 24; step++) {
    const next = [0, 0, 0];
    for (const p of points) {
      const along = p[0] * axis[0] + p[1] * axis[1] + p[2] * axis[2];
      for (let c = 0; c < 3; c++) next[c] += p[c] * along;
    }
    for (const f of found) {
      const along = next[0] * f[0] + next[1] * f[1] + next[2] * f[2];
      for (let c = 0; c < 3; c++) next[c] -= f[c] * along;
    }
    const length = Math.hypot(...next) || 1;
    axis = next.map((v) => v / length);
  }
  return axis;
}

// Scales a leaf across its width, about its own middle.
function widen(welded, piece, by) {
  const positions = welded.attributes.POSITION.array;
  const vertices = [...new Set(piece)];
  const middle = [0, 1, 2].map((c) => vertices.reduce((sum, v) => sum + positions[v * 3 + c], 0) / vertices.length);
  const points = vertices.map((v) => middle.map((m, c) => positions[v * 3 + c] - m));
  const across = spread(points, [spread(points, [])]);
  vertices.forEach((v, i) => {
    const along = points[i][0] * across[0] + points[i][1] * across[1] + points[i][2] * across[2];
    for (let c = 0; c < 3; c++) positions[v * 3 + c] += across[c] * along * (by - 1);
  });
}

function simplifyPieces(welded, settings, error, flags) {
  return Uint32Array.from(components(welded).flatMap((piece) => [...simplify(welded, settings.ratio, error, flags, Math.min(settings.least, piece.length / 3), Uint32Array.from(piece))]));
}

// Each piece on its own, so no leaf is spent to save another. keep: the share of small pieces drawn; the drawn ones are widened.
function simplifyLeaves(welded, settings, { keep, wide, small, ratio, least }, error) {
  const result = [];
  let leaf = 0;
  for (const piece of components(welded)) {
    const count = piece.length / 3;
    if (count > small) {
      result.push(...simplify(welded, settings.ratio, error, [], Math.min(settings.least, count), Uint32Array.from(piece)));
      continue;
    }
    leaf += keep;
    if (leaf < 1 - 1e-9) continue;
    leaf -= 1;
    if (wide !== 1) widen(welded, piece, wide);
    // A leaf is thin, so its error is allowed to be a good part of its length.
    result.push(...simplify(welded, ratio, error * 4, [], Math.min(least, count), Uint32Array.from(piece)));
  }
  return result.length ? Uint32Array.from(result) : welded.indices.slice(0, 3);
}

function faceNormal(positions, ...corners) {
  const [a, b, c] = corners.map((v) => v * 3);
  const u = [0, 1, 2].map((k) => positions[b + k] - positions[a + k]);
  const v = [0, 1, 2].map((k) => positions[c + k] - positions[a + k]);
  return [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
}

// Whether the source is wound against its own normals. Asked of the whole primitive: a welded vertex may carry the other face's normal.
function inward(prim) {
  if (!prim.getAttribute('NORMAL')) return 1;
  const positions = read(prim.getAttribute('POSITION'));
  const normals = read(prim.getAttribute('NORMAL'));
  const source = prim.getIndices();
  const total = source ? source.getCount() : positions.length / 3;
  let sum = 0;
  for (let t = 0; t < total; t += 3) {
    const corners = [0, 1, 2].map((k) => (source ? source.getScalar(t + k) : t + k));
    const face = faceNormal(positions, ...corners);
    for (const v of corners) sum += face[0] * normals[v * 3] + face[1] * normals[v * 3 + 1] + face[2] * normals[v * 3 + 2];
  }
  return sum < 0 ? -1 : 1;
}

const CREASE = Math.cos((50 * Math.PI) / 180);

// Normals from the simplified faces: smooth up to the crease angle, a split vertex beyond it.
function renormal(welded, indices) {
  const positions = welded.attributes.POSITION.array;
  const groups = new Map();
  const made = [];
  const local = new Uint32Array(indices.length);
  for (let t = 0; t < indices.length; t += 3) {
    const face = faceNormal(positions, indices[t], indices[t + 1], indices[t + 2]).map((x) => x * welded.side);
    const length = Math.hypot(...face) || 1;
    for (let k = 0; k < 3; k++) {
      const vertex = indices[t + k];
      if (!groups.has(vertex)) groups.set(vertex, []);
      let group = groups.get(vertex).find((g) => (g.sum[0] * face[0] + g.sum[1] * face[1] + g.sum[2] * face[2]) / (Math.hypot(...g.sum) * length || 1) >= CREASE);
      if (!group) {
        group = { vertex, sum: [0, 0, 0], at: made.length };
        groups.get(vertex).push(group);
        made.push(group);
      }
      for (let c = 0; c < 3; c++) group.sum[c] += face[c];
      local[t + k] = group.at;
    }
  }
  const attributes = Object.fromEntries(Object.entries(welded.attributes).map(([semantic, { array, size }]) => {
    const next = new Float32Array(made.length * size);
    made.forEach((group, to) => {
      if (semantic === 'NORMAL') {
        const length = Math.hypot(...group.sum) || 1;
        next.set(group.sum.map((x) => x / length), to * size);
      } else next.set(array.subarray(group.vertex * size, group.vertex * size + size), to * size);
    });
    return [semantic, { array: next, size }];
  }));
  return [{ ...welded, attributes }, local];
}

function accessor(type, array, normalized = false) {
  return out.createAccessor().setBuffer(buffer).setType(type).setArray(array).setNormalized(normalized);
}

// Puts the far part's vertices in the mid part's arrays, adding only those the mid part has no equal for.
function share(mid, far) {
  const { plain } = mid.welded;
  const base = mid.welded.attributes;
  const names = Object.keys(base);
  const at = (attributes, semantic, v) => attributes[semantic].array.subarray(v * attributes[semantic].size, (v + 1) * attributes[semantic].size);
  const place = (attributes, v) => names.filter((s) => s !== 'NORMAL' && !(plain && s === 'TEXCOORD_0')).map((s) => `${at(attributes, s, v)}`).join('/');
  const known = new Map();
  const added = [];
  const normals = [];
  let count = base.POSITION.array.length / 3;
  const enter = (key, v, normal) => {
    if (!known.has(key)) known.set(key, []);
    known.get(key).push([v, normal]);
  };
  for (let v = 0; v < count; v++) enter(place(base, v), v, base.NORMAL && at(base, 'NORMAL', v));
  const own = far.welded.attributes;
  const map = new Map();
  const indices = Uint32Array.from(far.indices, (v) => {
    let to = map.get(v);
    if (to !== undefined) return to;
    const key = place(own, v);
    const normal = own.NORMAL && at(own, 'NORMAL', v);
    // About 14 degrees: shading that close reads the same from afar.
    const match = known.get(key)?.find(([, n]) => !n || n[0] * normal[0] + n[1] * normal[1] + n[2] * normal[2] > 0.97);
    if (match) [to] = match;
    else {
      to = count++;
      added.push(v);
      enter(key, to, normal);
    }
    map.set(v, to);
    return to;
  });
  if (added.length) {
    for (const s of names) {
      const { array, size } = base[s];
      const next = new Float32Array(array.length + added.length * size);
      next.set(array);
      added.forEach((v, i) => next.set(at(own, s, v), array.length + i * size));
      base[s] = { array: next, size };
    }
  }
  return { ...far, welded: mid.welded, indices, base: mid };
}

// Welded by position and colour only, then collapsed across any seam and with loose bits pruned, however far it drifts.
function loose(welded, target) {
  const positions = welded.attributes.POSITION.array;
  const colour = welded.attributes.COLOR_0;
  const first = new Map();
  const indices = welded.indices.map((v) => {
    const key = `${positions.subarray(v * 3, v * 3 + 3)}/${colour?.array.subarray(v * colour.size, (v + 1) * colour.size)}`;
    if (!first.has(key)) first.set(key, v);
    return first.get(key);
  });
  if (indices.length <= target * 3) return indices;
  const extra = welded.plain ? colour : welded.attributes.TEXCOORD_0;
  const flags = ['ErrorAbsolute', 'Permissive', 'Prune'];
  const [result] = extra
    ? MeshoptSimplifier.simplifyWithAttributes(indices, positions, 3, extra.array, extra.size, new Array(extra.size).fill(0.1), null, target * 3, 1e9, flags)
    : MeshoptSimplifier.simplify(indices, positions, 3, target * 3, 1e9, flags);
  return result.length ? result : welded.indices.slice(0, 3);
}

// A car is drawn from all its parts at once: one solid body, drums for wheels, a few boxes; the rest stays as one hidden triangle.
function carRecipe(root) {
  const parts = [];
  const visit = (node) => {
    for (const prim of node.getMesh()?.listPrimitives() ?? []) parts.push({ node, prim, material: prim.getMaterial()?.getName() ?? '', list: triangleList(weld(prim, false), node.getWorldMatrix()) });
    node.listChildren().forEach(visit);
  };
  root.listChildren().forEach(visit);
  // The one primitive of a phone's car or of the yellow taxi holds the wheels too.
  const single = parts.length === 1;
  const shell = parts.filter((p) => single || p.material === 'Chassis').flatMap((p) => p.list);
  const whole = around(parts.flatMap((p) => p.list).flatMap((t) => t.p));
  const [width, height, length] = [0, 1, 2].map((c) => whole.max[c] - whole.min[c]);
  const shape = outline(shell);
  if (single) {
    // Wheels out of the outline, which is redrawn above them.
    const floor = whole.min[1] + height * 0.17;
    shape.bottom = [[whole.min[2], floor], [whole.max[2], floor]];
    shape.min[0] += width * 0.03;
    shape.max[0] -= width * 0.03;
  } else {
    // The doors stand proud of the frame.
    shape.min[0] = whole.min[0] + width * 0.04;
    shape.max[0] = whole.max[0] - width * 0.04;
  }
  // The largest piece of the chassis carries the body.
  const main = parts.filter((p) => p.material === 'Chassis').sort((a, b) => b.list.length - a.list.length)[0];
  return (prim, welded, matrix) => {
    // Wheels share one mesh: the node's place tells them apart.
    const part = parts.find((p) => p.prim === prim && `${p.node.getWorldMatrix()}` === `${matrix}`);
    const build = new Build(welded, matrix);
    if (single) {
      const across = (t) => Math.abs(t.normal[0]) > 0.8 && Math.abs(t.middle[0]) > width * 0.36;
      const between = (low, high) => (t) => across(t) && t.middle[1] > whole.min[1] + height * low && t.middle[1] < whole.min[1] + height * high;
      const side = build.dominant(between(0.3, 0.58));
      const textured = !!welded.attributes.TEXCOORD_0 && !welded.attributes.COLOR_0;
      body(build, shape, { paint: { side, pillar: side, roof: build.dominant((t) => t.normal[1] > 0.7 && t.middle[1] > whole.min[1] + height * 0.45), glass: textured ? build.dominant(between(0.65, 0.85)) : undefined } });
      const tyre = build.dominant((t) => t.middle[1] < whole.min[1] + height * 0.15);
      const radius = height * 0.19;
      for (const x of [whole.min[0], whole.max[0] - width * 0.1]) {
        for (const along of [0.2, 0.8]) {
          const z = whole.min[2] + length * along;
          drum(build, { min: [x, whole.min[1], z - radius], max: [x + width * 0.1, whole.min[1] + radius * 2, z + radius] }, 8, { vertex: tyre });
        }
      }
    } else if (part === main) body(build, shape, { windows: false });
    else if (/Wheel_Tire/.test(part.node.getName())) {
      const tyre = around(part.list.flatMap((t) => t.p));
      // Proud of the solid body, which would swallow it.
      if (tyre.min[0] + tyre.max[0] < 0) tyre.min[0] = shape.min[0] - 0.03;
      else tyre.max[0] = shape.max[0] + 0.03;
      drum(build, tyre);
    }
    else if (/Door_InteriorPanel/.test(part.node.getName())) {
      // The door's trim draws its window, dark, on the outside of the body.
      const b = around(part.list.flatMap((t) => t.p));
      const side = b.min[0] + b.max[0] < 0 ? -1 : 1;
      const x = side < 0 ? shape.min[0] - 0.012 : shape.max[0] + 0.012;
      const low = whole.min[1] + height * 0.61;
      const high = whole.min[1] + height * 0.89;
      build.quad([[x, low, b.min[2]], [x, low, b.max[2]], [x, high, b.max[2] - 0.08], [x, high, b.min[2] + 0.08]], [side, 0, 0]);
    } else if (/Bumpers|_lights/.test(part.material) && !/Door/.test(part.node.getName())) {
      for (const piece of pieces(part.list, welded)) {
        const b = around(piece.flatMap((t) => t.p));
        // A bumper set that runs the car's length is its two ends; the middle would box in the wheels.
        if (b.max[2] - b.min[2] < length * 0.5) box(build, b);
        else for (const [from, to] of [[b.min[2], b.min[2] + 0.18], [b.max[2] - 0.18, b.max[2]]]) box(build, { min: [b.min[0], b.min[1], from], max: [b.max[0], b.min[1] + (b.max[1] - b.min[1]) * 0.8, to] });
      }
    }
    return build.done();
  };
}

// A hand-made face of a textured part is flat: each vertex takes its triangle's normal.
function faceted({ welded, indices }) {
  const positions = welded.attributes.POSITION.array;
  const normals = welded.attributes.NORMAL?.array;
  if (!normals) return;
  for (let t = 0; t < indices.length; t += 3) {
    const face = faceNormal(positions, indices[t], indices[t + 1], indices[t + 2]).map((x) => x * welded.side);
    const length = Math.hypot(...face) || 1;
    for (let k = 0; k < 3; k++) normals.set(face.map((x) => x / length), indices[t + k] * 3);
  }
}

// Positions are written as 16-bit steps of a cube round the whole mesh; the node that holds the mesh scales them back.
function cube(parts) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const { welded, indices } of parts) {
    const { array } = welded.attributes.POSITION;
    for (const v of indices) {
      for (let c = 0; c < 3; c++) {
        min[c] = Math.min(min[c], array[v * 3 + c]);
        max[c] = Math.max(max[c], array[v * 3 + c]);
      }
    }
  }
  return { centre: min.map((v, c) => (v + max[c]) / 2), half: Math.max(...min.map((v, c) => (max[c] - v) / 2)) || 1 };
}

const stores = new Map();
const written = new Map();

const digest = (...items) => {
  const hash = createHash('sha1');
  for (const item of items) hash.update(typeof item === 'string' ? item : new Uint8Array(item.buffer));
  return hash.digest('hex');
};

// The vertex accessors of a part and where each of its vertices went.
function store({ prim, welded, indices, far }, { centre, half }) {
  const used = new Map();
  for (const list of [indices, far?.indices ?? []]) for (const v of list) if (!used.has(v)) used.set(v, used.size);
  const order = [...used.keys()];
  const attributes = [];
  for (const [semantic, { array, size }] of Object.entries(welded.attributes)) {
    // An untextured primitive's uvs are never read.
    if (semantic === 'TEXCOORD_0' && welded.plain) continue;
    const values = new Float32Array(order.length * size);
    order.forEach((from, to) => values.set(array.subarray(from * size, from * size + size), to * size));
    const type = prim.getAttribute(semantic).getType();
    if (semantic === 'POSITION') {
      attributes.push([semantic, type, Int16Array.from(values, (v, i) => Math.round(((v - centre[i % 3]) / half) * 32767)), true]);
    } else if (semantic === 'NORMAL') {
      attributes.push([semantic, type, Int8Array.from(values, (v) => Math.round(Math.max(-1, Math.min(1, v)) * 127)), true]);
    } else if (semantic === 'COLOR_0') {
      attributes.push([semantic, type, Uint8Array.from(values, (v) => Math.round(Math.max(0, Math.min(1, v)) * 255)), true]);
    } else if (values.every((v) => v >= 0 && v <= 1)) {
      attributes.push([semantic, type, Uint16Array.from(values, (v) => Math.round(v * 65535)), true]);
    } else {
      attributes.push([semantic, type, values, false]);
    }
  }
  const key = digest(...attributes.flatMap(([semantic, , array]) => [semantic, array]));
  let shared = stores.get(key);
  if (!shared) {
    shared = { key, count: order.length, accessors: attributes.map(([semantic, type, array, normalized]) => [semantic, accessor(type, array, normalized)]) };
    stores.set(key, shared);
  }
  return { used, shared };
}

function writePrimitive(part, box) {
  const base = part.base ?? part;
  base.stored ??= store(base, box);
  const { used, shared } = base.stored;
  const local = Array.from(part.indices, (v) => used.get(v));
  const small = shared.count <= 255 ? Uint8Array.from(local) : shared.count > 65535 ? Uint32Array.from(local) : Uint16Array.from(local);
  const key = digest(`${part.prim.getMode()}`, shared.key, small);
  let result = written.get(key);
  if (!result) {
    result = out.createPrimitive().setMode(part.prim.getMode());
    for (const [semantic, data] of shared.accessors) result.setAttribute(semantic, data);
    result.setIndices(accessor('SCALAR', small));
    written.set(key, result);
  }
  return result;
}

// A vector turned by a quaternion.
function turn([x, y, z, w], [a, b, c]) {
  const t = [2 * (y * c - z * b), 2 * (z * a - x * c), 2 * (x * b - y * a)];
  return [a + w * t[0] + y * t[2] - z * t[1], b + w * t[1] + z * t[0] - x * t[2], c + w * t[2] + x * t[1] - y * t[0]];
}

const triangles = (prim) => (prim.getIndices() ?? prim.getAttribute('POSITION')).getCount() / 3;
const rows = [];

for (const { name, file, size } of sources) {
  const document = await io.read(join(MODELS, file));
  const root = document.getRoot().getDefaultScene() ?? document.getRoot().listScenes()[0];
  const bounds = getBounds(root);
  const longest = Math.max(...bounds.max.map((v, i) => v - bounds.min[i]));
  const metres = size ? size / longest : 1;
  const row = { name, source: 0, mid: 0, far: 0 };
  const simplified = new Map();
  const car = CARS.includes(name) ? carRecipe(root) : null;
  const reduce = (mesh, scale, level, matrix) => mesh.listPrimitives().map((prim, i) => {
    const settings = { ...LEVELS[level], ...OVERRIDES[name]?.[level] };
    const material = prim.getMaterial();
    const plain = !settings.ownNormals && !material?.getBaseColorTexture() && !material?.getNormalTexture() && !!prim.getAttribute('NORMAL');
    const welded = weld(prim, plain);
    welded.lock = seams(welded);
    const error = settings.error / scale;
    const foliage = settings.foliage && settings.foliage.material === material?.getName() ? settings.foliage : null;
    const made = car && level === 'far';
    const recipe = made ? null : RECIPES[name]?.[level]?.(material?.getName() ?? '');
    let result;
    if (made) result = car(prim, welded, matrix);
    else if (recipe?.make) {
      const build = new Build(welded, matrix);
      recipe.make(build);
      result = build.done();
    } else {
      let indices = foliage ? simplifyLeaves(welded, settings, foliage, error) : simplifyPieces(welded, settings, error, []);
      // Split vertices can pin a mesh far above its target; then collapse along the seams, still within the error.
      if (!foliage && indices.length / welded.indices.length > settings.ratio * 1.2) indices = simplifyPieces(welded, settings, error, ['Permissive']);
      if (recipe?.target && indices.length > recipe.target * 3) indices = loose({ ...welded, indices }, recipe.target);
      result = { welded, indices };
    }
    if (!plain) {
      if (made || recipe?.make) faceted(result);
      return { prim, ...result };
    }
    const [remade, local] = renormal(result.welded, result.indices);
    return { prim, welded: remade, indices: local };
  });
  const count = (list) => list.reduce((sum, part) => sum + part.indices.length, 0);
  const build = (node, scale) => {
    const mesh = node.getMesh();
    const matrix = node.getWorldMatrix();
    // A hand-made version depends on where the node stands, not on its mesh alone.
    const key = `${document.getRoot().listMeshes().indexOf(mesh)}:${scale}:${car || RECIPES[name] ? matrix : ''}`;
    let made = simplified.get(key);
    if (made) return made;
    const [mid, own] = Object.keys(LEVELS).map((level) => reduce(mesh, scale, level, matrix));
    // A far version that saves little over the mid one is not worth its bytes.
    let far = mid;
    if (car || RECIPES[name]?.far || count(own) <= 0.75 * count(mid)) {
      far = own.map((part, i) => share(mid[i], part));
      mid.forEach((part, i) => { part.far = far[i]; });
    }
    const box = cube([...mid, ...far]);
    made = { box, mid: out.createMesh(), far: out.createMesh() };
    for (const part of mid) made.mid.addPrimitive(writePrimitive(part, box));
    for (const part of far) made.far.addPrimitive(writePrimitive(part, box));
    simplified.set(key, made);
    return made;
  };
  for (const level of Object.keys(LEVELS)) {
    const copy = (node) => {
      const clone = out.createNode(node.getName()).setTranslation(node.getTranslation()).setRotation(node.getRotation()).setScale(node.getScale());
      const mesh = node.getMesh();
      if (mesh) {
        const { [level]: made, box } = build(node, Math.max(...node.getWorldScale().map(Math.abs)) * metres);
        if (node.listChildren().length) {
          // First among the children, so the meshes keep their order.
          clone.addChild(out.createNode().setTranslation(box.centre).setScale([box.half, box.half, box.half]).setMesh(made));
        } else {
          const offset = node.getScale().map((v, c) => v * box.centre[c]);
          const turned = turn(node.getRotation(), offset);
          clone.setTranslation(node.getTranslation().map((v, c) => v + turned[c]));
          clone.setScale(node.getScale().map((v) => v * box.half)).setMesh(made);
        }
        for (const prim of made.listPrimitives()) row[level] += triangles(prim);
        if (level === 'mid') for (const prim of mesh.listPrimitives()) row.source += triangles(prim);
      }
      for (const child of node.listChildren()) clone.addChild(copy(child));
      return clone;
    };
    const holder = out.createNode(`${name}__${level}`);
    for (const node of root.listChildren()) holder.addChild(copy(node));
    scene.addChild(holder);
  }
  rows.push(row);
}

out.createExtension(KHRMeshQuantization).setRequired(true);
const dir = join(MODELS, 'arrival');
mkdirSync(dir, { recursive: true });
await io.write(process.env.OUT ?? join(dir, 'light.glb'), out);
for (const r of rows) console.log(`${r.name.padEnd(20)} ${String(r.source).padStart(5)} ${String(r.mid).padStart(5)} ${(r.mid / r.source).toFixed(2)} ${String(r.far).padStart(5)} ${(r.far / r.source).toFixed(2)}`);
console.log(`light.glb ${(statSync(process.env.OUT ?? join(dir, 'light.glb')).size / 1024 / 1024).toFixed(2)} MB`);
