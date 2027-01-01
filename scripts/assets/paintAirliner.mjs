// Repaints the arrival's airliner as a Transavia A320, in place. A second run changes nothing.
// Run: node scripts/assets/paintAirliner.mjs [file.glb]
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import sharp from 'sharp';

const file = process.argv[2] ?? fileURLToPath(new URL('../../packages/client/public/models/terminal/airliner.glb', import.meta.url));

// Vertex colours are linear; the textures repeat them in sRGB so panels and paint match.
const WHITE = [0.807, 0.815, 0.823];
const GREEN = [0, 0.672, 0.15];
const GREY = [0.323, 0.352, 0.392];
const TEAL = [0.014, 0.159, 0.175];
const ORANGE = [0.462, 0.117, 0.045];
const PANE = [0.019, 0.033, 0.05];
const srgb = (c) => `rgb(${c.map((v) => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055))).join(',')})`;
const is = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 0.02;
const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

const io = new NodeIO();
const document = await io.read(file);
const asset = document.getRoot().getAsset();
if (asset.extras?.livery === 'transavia') process.exit(0);
const buffer = document.getRoot().listBuffers()[0];
const node = (name) => document.getRoot().listNodes().find((n) => n.getName() === name);
const primitives = (name) => node(name).getMesh().listPrimitives();
const material = (primitive) => primitive.getMaterial().getName();
const SEMANTICS = ['POSITION', 'NORMAL', 'TEXCOORD_0', 'COLOR_0'];
const SIZES = [3, 3, 2, 3];

// A primitive as a list of triangles of [position, normal, uv, colour] corners.
function read(primitive) {
  const accessors = SEMANTICS.map((s) => primitive.getAttribute(s));
  const indices = primitive.getIndices();
  const count = indices ? indices.getCount() : accessors[0].getCount();
  const triangles = [];
  for (let i = 0; i < count; i += 3) triangles.push([0, 1, 2].map((j) => accessors.map((a) => a.getElement(indices ? indices.getScalar(i + j) : i + j, []))));
  return triangles;
}

function write(primitive, triangles) {
  const seen = new Map();
  const data = SEMANTICS.map(() => []);
  const indices = [];
  for (const corner of triangles.flat()) {
    const key = corner.map((v) => v.map((n) => n.toFixed(5))).join(';');
    let index = seen.get(key);
    if (index === undefined) {
      seen.set(key, (index = seen.size));
      corner.forEach((v, i) => data[i].push(...v));
    }
    indices.push(index);
  }
  const old = [...SEMANTICS.map((s) => primitive.getAttribute(s)), primitive.getIndices()];
  SEMANTICS.forEach((s, i) => primitive.setAttribute(s, document.createAccessor().setType(SIZES[i] === 2 ? 'VEC2' : 'VEC3').setArray(new Float32Array(data[i])).setBuffer(buffer)));
  primitive.setIndices(document.createAccessor().setType('SCALAR').setArray(new Uint16Array(indices)).setBuffer(buffer));
  for (const accessor of old) accessor?.dispose();
}

// Cuts every triangle along field = 0 and paints the negative side.
function paintWhere(triangles, field, colour) {
  const out = [];
  for (const triangle of triangles) {
    const d = triangle.map((v) => field(v[0]));
    const sides = [[], []];
    for (let i = 0; i < 3; i++) {
      const j = (i + 1) % 3;
      if (d[i] <= 0) sides[0].push(triangle[i]);
      if (d[i] >= 0) sides[1].push(triangle[i]);
      if (d[i] * d[j] < 0) {
        const t = d[i] / (d[i] - d[j]);
        const cut = triangle[i].map((v, k) => lerp(v, triangle[j][k], t));
        sides[0].push(cut);
        sides[1].push(cut);
      }
    }
    sides.forEach((polygon, side) => {
      // A triangle wholly on one side leaves only an edge or a point on the other.
      if (polygon.length < 3 || polygon.every((v) => Math.abs(field(v[0])) < 1e-6)) return;
      const painted = side === 0 ? polygon.map((v) => [v[0], v[1], v[2], colour]) : polygon;
      for (let i = 2; i < painted.length; i++) out.push([painted[0], painted[i - 1], painted[i]]);
    });
  }
  return out;
}

// The hull's own cross-sections: at each station the half ring from the top (angle 0) to the belly (angle pi).
const stations = new Map();
for (const name of ['hull', 'hull-top']) {
  for (const t of read(primitives(name)[0])) {
    for (const [[x, y, z], [, ny, nz], , colour] of t) {
      if (!is(colour, WHITE) || z < -0.001) continue;
      const key = x.toFixed(2);
      if (!stations.has(key)) stations.set(key, new Map());
      stations.get(key).set(`${y.toFixed(3)},${z.toFixed(3)}`, [y, z, ny, nz]);
    }
  }
}
const rings = [...stations]
  .map(([x, points]) => {
    const list = [...points.values()];
    const ys = list.map((p) => p[0]);
    const middle = (Math.min(...ys) + Math.max(...ys)) / 2;
    // The nose and tail rings came with their normals pointing in; panels need them out.
    const ring = list
      .map(([y, z, ny, nz]) => {
        const sign = ny * (y - middle) + nz * z < 0 ? -1 : 1;
        return { y, z, ny: sign * ny, nz: sign * nz, angle: Math.atan2(z, y - middle) };
      }).sort((a, b) => a.angle - b.angle);
    return { x: Number(x), middle, ring };
  })
  .filter((s) => s.ring.length >= 7)
  .sort((a, b) => a.x - b.x);

// The A320's blunter nose: the last rings are fattened about their middles.
const NOSE = [[17, 1], [18.6, 1.03], [20, 1.1], [21.1, 1.19], [21.9, 1.33], [22.3, 1.33]];
const fatten = (x) => {
  if (x <= NOSE[0][0]) return 1;
  const i = NOSE.findIndex(([at]) => at >= x - 0.001);
  if (i < 0) return NOSE.at(-1)[1];
  const [[x0, f0], [x1, f1]] = [NOSE[i - 1], NOSE[i]];
  return f0 + ((f1 - f0) * (x - x0)) / (x1 - x0);
};
for (const s of rings) {
  const f = fatten(s.x);
  for (const p of s.ring) {
    p.y = s.middle + (p.y - s.middle) * f;
    p.z *= f;
  }
}
const middleAt = new Map(rings.map((s) => [s.x.toFixed(2), s.middle]));
const rounder = ([x, y, z]) => {
  const middle = middleAt.get(x.toFixed(2));
  return middle === undefined || x <= 17 ? [x, y, z] : [x, middle + (y - middle) * fatten(x), z * fatten(x)];
};

function between(x) {
  let i = rings.findIndex((s) => s.x >= x);
  i = Math.max(1, i < 0 ? rings.length - 1 : i);
  const [a, b] = [rings[i - 1], rings[i]];
  return { a, b, t: (x - a.x) / (b.x - a.x) };
}

// A point on the skin at x and an angle from the top, lifted off it by `lift`; side is the sign of z.
function skin(x, angle, side, lift) {
  const { a, b, t } = between(x);
  const on = ({ ring }) => {
    let i = ring.findIndex((p) => p.angle >= angle);
    i = Math.max(1, i < 0 ? ring.length - 1 : i);
    const [p, q] = [ring[i - 1], ring[i]];
    const u = (angle - p.angle) / (q.angle - p.angle || 1);
    return ['y', 'z', 'ny', 'nz'].map((k) => p[k] + (q[k] - p[k]) * u);
  };
  const [y, z, ny, nz] = lerp(on(a), on(b), t);
  const length = Math.hypot(ny, nz) || 1;
  const normal = [0, ny / length, (side * nz) / length];
  return { position: [x, y + normal[1] * lift, side * z + normal[2] * lift], normal };
}

// The angle at which the constant cabin section reaches height y.
function angleAt(x, y) {
  let [lo, hi] = [0, Math.PI];
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    if (skin(x, mid, 1, 0).position[1] > y) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

function grid(columns, rows, corner) {
  const triangles = [];
  const at = Array.from({ length: rows + 1 }, (_, j) => Array.from({ length: columns + 1 }, (_, i) => corner(i / columns, j / rows)));
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < columns; i++) triangles.push([at[j][i], at[j + 1][i], at[j + 1][i + 1]], [at[j][i], at[j + 1][i + 1], at[j][i + 1]]);
  }
  return triangles;
}

// Winds each triangle so its face looks along its corners' normals.
const outward = (triangles) =>
  triangles.map((t) => {
    const [p, q, r] = t.map((v) => v[0]);
    const u = q.map((v, i) => v - p[i]);
    const w = r.map((v, i) => v - p[i]);
    const face = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const dot = t.reduce((sum, v) => sum + v[1][0] * face[0] + v[1][1] * face[1] + v[1][2] * face[2], 0);
    return dot < 0 ? [t[0], t[2], t[1]] : t;
  });

// ---------- Lettering ----------

// The atlas: the word, the fin's "t" and the registration, drawn as round-capped strokes.
const WORD = [736, 128];
const T = [736, 0, 128, 128];
const REG = [864, 0, 160, 48];
const WORD_METRES = [7, 1.5];
const GLYPHS = {
  t: [44, 'M10 -130 L10 -26 Q10 0 38 0 M0 -96 L40 -96'],
  r: [42, 'M0 -100 L0 0 M0 -60 Q6 -103 42 -97'],
  a: [62, 'M62 -100 L62 0 M62 -50 C62 -116 0 -116 0 -50 C0 16 62 16 62 -50'],
  n: [62, 'M0 -100 L0 0 M0 -62 C0 -112 62 -112 62 -62 L62 0'],
  s: [54, 'M50 -90 C38 -106 2 -104 3 -76 C4 -52 54 -54 54 -26 C54 4 12 8 0 -10'],
  v: [66, 'M0 -100 L33 0 L66 -100'],
  i: [0, 'M0 -100 L0 0 M0 -138 L0 -137'],
  F: [50, 'M50 -100 L0 -100 L0 0 M0 -52 L40 -52'],
  '-': [30, 'M2 -48 L28 -48'],
  H: [56, 'M0 -100 L0 0 M56 -100 L56 0 M0 -50 L56 -50'],
  X: [58, 'M0 -100 L58 0 M58 -100 L0 0'],
  S: [54, 'M50 -88 C38 -106 2 -104 3 -76 C4 -52 54 -54 54 -26 C54 4 12 8 0 -12'],
  A: [62, 'M0 0 L31 -100 L62 0 M12 -34 L50 -34'],
};
function text(word, gap, stroke, colour) {
  let x = 0;
  const paths = [...word].map((letter) => {
    const [width, d] = GLYPHS[letter];
    const path = `<path transform="translate(${x} 0)" d="${d}"/>`;
    x += width + stroke + gap;
    return path;
  });
  return { width: x - stroke - gap, group: `<g fill="none" stroke="${colour}" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round">${paths.join('')}</g>` };
}

function atlas() {
  const green = srgb(GREEN);
  const word = text('transavia', 9, 25, green);
  // Pixels per metre differ across and down, so the letters are scaled to stay true on the hull.
  const perMetre = [WORD[0] / WORD_METRES[0], WORD[1] / WORD_METRES[1]];
  // The tallest letters with their round ends are 175 units.
  const metres = Math.min((WORD_METRES[0] - 0.3) / (word.width + 25), (WORD_METRES[1] - 0.08) / 175);
  const [sx, sy] = perMetre.map((p) => p * metres);
  const left = (WORD[0] - word.width * sx) / 2;
  const registration = text('F-HXSA', 12, 17, '#fff');
  const s = 136 / (registration.width + 17);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="128">
    <rect width="1024" height="128" fill="${green}"/>
    <rect width="${WORD[0]}" height="${WORD[1]}" fill="${srgb(WHITE)}"/>
    <g transform="translate(${left} ${64 + 69 * sy}) scale(${sx} ${sy})">${word.group}</g>
    <g transform="translate(${T[0] + 46} 108) scale(0.72)" fill="none" stroke="#fff" stroke-width="27" stroke-linecap="round"><path d="M14 -122 L14 -30 Q14 0 48 0 M-4 -86 L48 -86"/></g>
    <g transform="translate(${REG[0] + 80 - (registration.width * s) / 2} ${24 + 50 * s}) scale(${s})">${registration.group}</g>
  </svg>`;
  return sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toBuffer();
}

// uv of a place in an atlas cell: u to the reader's right, v down.
const uv = ([x, y, w, h], u, v) => [(x + 0.5 + u * (w - 1)) / 1024, (y + 0.5 + v * (h - 1)) / 128];

function lettering(side) {
  const white = [1, 1, 1];
  // Seen from the +z side the reader's right is +x; from the other it is -x.
  const along = (x0, x1, u) => (side > 0 ? x0 + (x1 - x0) * u : x1 - (x1 - x0) * u);
  const curved = (x0, x1, y0, y1, cell, columns) => {
    const top = angleAt(x0, y1);
    const bottom = angleAt(x0, y0);
    // In the cabin section the panel breaks where the hull does; on the taper it takes even rows and more lift.
    const flat = x0 > 0;
    const angles = flat
      ? [top, ...between((x0 + x1) / 2).b.ring.map((p) => p.angle).filter((a) => a > top + 0.02 && a < bottom - 0.02), bottom]
      : Array.from({ length: 6 }, (_, i) => top + ((bottom - top) * i) / 5);
    return grid(columns, angles.length - 1, (u, v) => {
      const angle = angles[Math.round(v * (angles.length - 1))];
      const p = skin(along(x0, x1, u), angle, side, flat ? 0.018 : 0.035);
      return [p.position, p.normal, uv(cell, u, (angle - top) / (bottom - top)), white];
    });
  };
  // Tail surfaces lean in towards the top; the offset follows them.
  const fin = grid(1, 1, (u, v) => {
    const y = 9.3 - 2.3 * v;
    return [[along(-24.3, -22, u), y, side * (0.222 - ((y - 5.9) / 4.85) * 0.13)], [0, 0, side], uv(T, u, v), white];
  });
  return outward([...curved(4.8, 11.8, 5.08, 6.22, [0, 0, ...WORD], 1), ...curved(-21.9, -20, 5.4, 5.88, REG, 2), ...fin]);
}

// The A320's six panes, three a side: x of the fore and aft edge at the top and at the bottom, angles from the top in degrees.
const PANES = [
  { top: 3, bottom: 30, fore: [20.25, 20.35], aft: [19.25, 19.35] },
  { top: 33, bottom: 54, fore: [20.25, 20.0], aft: [19.3, 19.05] },
  { top: 57, bottom: 72, fore: [19.9, 19.55], aft: [19.0, 18.95] },
];
const panes = () =>
  outward(
    [1, -1].flatMap((side) =>
      PANES.flatMap((pane) =>
        grid(3, 3, (u, v) => {
          const aft = pane.aft[0] + (pane.aft[1] - pane.aft[0]) * v;
          const fore = pane.fore[0] + (pane.fore[1] - pane.fore[0]) * v;
          const p = skin(aft + (fore - aft) * u, ((pane.top + (pane.bottom - pane.top) * v) * Math.PI) / 180, side, 0.035);
          return [p.position, p.normal, [0, 0], PANE];
        }),
      ),
    ),
  );

// ---------- Paint ----------

// Green aft of a line that sweeps up and forward from the belly to the root of the fin.
const sweep = (x, y) => x - (-23.6 + 6.2 * Math.min(1, Math.max(0, (y - 2.4) / 4.1)) ** 1.5);

for (const name of ['hull', 'hull-top']) {
  const [paint] = primitives(name);
  // The old cheatlines go.
  let triangles = read(paint).filter((t) => !t.every((v) => is(v[3], TEAL) || is(v[3], ORANGE)));
  const nose = new Set();
  triangles = triangles.map((t) =>
    t.map(([position, normal, coords, colour]) => {
      if (position[0] <= 17 || !is(colour, WHITE)) return [position, normal, coords, colour];
      const moved = rounder(position);
      nose.add(moved.join());
      return [moved, normal, coords, colour];
    }),
  );
  // Smooth normals again where the nose moved.
  const sums = new Map();
  for (const t of triangles) {
    const [p, q, r] = t.map((v) => v[0]);
    const u = q.map((v, i) => v - p[i]);
    const w = r.map((v, i) => v - p[i]);
    const face = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const area = Math.hypot(...face) || 1;
    // Weighted by each corner's angle, so long thin triangles do not tilt the shading.
    t.forEach(([position], i) => {
      const [e, f] = [1, 2].map((k) => t[(i + k) % 3][0].map((v, j) => v - position[j]));
      const angle = Math.acos(Math.min(1, Math.max(-1, (e[0] * f[0] + e[1] * f[1] + e[2] * f[2]) / (Math.hypot(...e) * Math.hypot(...f) || 1))));
      const key = position.join();
      sums.set(key, (sums.get(key) ?? [0, 0, 0]).map((v, j) => v + (face[j] / area) * angle));
    });
  }
  triangles = triangles.map((t) =>
    t.map((v) => {
      if (!nose.has(v[0].join())) return v;
      const sum = sums.get(v[0].join());
      // The two halves of the hull meet at a seam; its normals keep to the plane of symmetry.
      if (Math.abs(v[0][2]) < 0.001) sum[2] = 0;
      // The loft's winding is not one way round; the old normal says which side is out.
      const length = (Math.hypot(...sum) || 1) * (sum[0] * v[1][0] + sum[1] * v[1][1] + sum[2] * v[1][2] < 0 ? -1 : 1);
      return [v[0], sum.map((n) => n / length), v[2], v[3]];
    }),
  );
  triangles = paintWhere(triangles, ([x, y]) => sweep(x, y), GREEN);
  // The bare tail cone.
  triangles = paintWhere(triangles, ([x]) => x + 24.7, GREY);
  write(paint, triangles);
}

for (const name of ['wings', 'engines']) {
  const from = name === 'wings' ? TEAL : WHITE;
  const [paint] = primitives(name);
  const triangles = read(paint)
    .filter((t) => !t.every((v) => is(v[3], ORANGE)))
    .map((t) => {
      // Only the nacelles' outer skin is painted: the ducts, lips and the wall behind each fan stay grey.
      const duct = name === 'engines' && t.reduce((sum, [[, y, z], [, ny, nz]]) => sum + ny * (y - 1.95) + nz * (z - Math.sign(z) * 6), 0) < 0.3;
      return t.map(([p, n, c, colour]) => [p, n, c, is(colour, from) ? (duct ? GREY : GREEN) : colour]);
    });
  write(paint, triangles);
}

// A dark wall behind each fan, so the painted skin does not show through from inside.
const metal = primitives('engines').find((p) => material(p) === 'metal');
const walls = [-6, 6].flatMap((z) =>
  Array.from({ length: 12 }, (_, i) => {
    const corner = (y, dz) => [[3.22, y, dz], [1, 0, 0], [0, 0], [0.042, 0.05, 0.061]];
    const rim = (k) => corner(1.95 + 0.8 * Math.cos((k * Math.PI) / 6), z + 0.8 * Math.sin((k * Math.PI) / 6));
    return [corner(1.95, z), rim(i), rim(i + 1)];
  }),
);
write(metal, [...read(metal), ...outward(walls)]);

const image = await atlas();
const livery = primitives('hull-top').filter((p) => material(p).startsWith('livery'));
const old = document.getRoot().listTextures();
const texture = document.createTexture('tx_livery').setMimeType('image/png').setImage(image);
for (const primitive of livery) {
  primitive.getMaterial().setBaseColorTexture(texture);
  write(primitive, lettering(material(primitive) === 'liveryTrue' ? 1 : -1));
}
for (const unused of old) unused.dispose();
write(primitives('hull-top').find((p) => material(p) === 'metal'), panes());

asset.extras = { ...asset.extras, livery: 'transavia' };
await io.write(file, document);
