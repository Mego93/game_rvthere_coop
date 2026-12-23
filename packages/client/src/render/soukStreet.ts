import { SOUK_ALLEYS, SOUK_AREAS, SOUK_BOUNDS, SOUK_BUILDINGS, SOUK_OPEN, SOUK_PASSAGES, SOUK_ROOF, SOUK_SHOP, SOUK_WALL_HEIGHT } from '@lodgy/shared';
import * as THREE from 'three';
import { conicalBasket, hat, minaret, olive, wovenLamp } from './soukCraft';
import { awnings, decals, lamps, paveHeight, seeded, strings, wallRuns, type Awning, type Hung, type WallRun } from './soukDressing';
import { DYES, jar, lantern, pick, roll, type Souk } from './soukGoods';

export function buildStreet(souk: Souk): void {
  paving(souk);
  roofWay(souk);
  for (const awning of awnings()) shade(souk, awning);
  strings().forEach((line, i) => hung(souk, line, i));
  wallLamps(souk);
  ground(souk);
  gates(souk);
  shopRoof(souk);
  skyline(souk);
  cables(souk);
  // North of the map, on the line of the spine: seen from the entrance through the gate.
  minaret(souk, -5, 7, -68);
}

// Thick black cables thrown across the alleys, above everything one reaches.
function cables(souk: Souk): void {
  const random = seeded(8812);
  for (const r of [...SOUK_ALLEYS, ...SOUK_PASSAGES]) {
    const alongX = r.x1 - r.x0 >= r.z1 - r.z0;
    const [from, to] = alongX ? [r.x0, r.x1] : [r.z0, r.z1];
    for (let at = from + 2 + random() * 4; at < to - 3; at += 7 + random() * 6) {
      const skew = 1 + random() * 2.5;
      const [a, b] = random() < 0.5 ? [at, at + skew] : [at + skew, at];
      const ends: [number, number][] = alongX ? [[a, r.z0], [b, r.z1]] : [[r.x0, a], [r.x1, b]];
      const [y0, y1, sag] = [4.6 + random() * 0.8, 4.4 + random() * 0.6, 0.25 + random() * 0.35];
      const point = (t: number): [number, number, number] => [ends[0]![0] + (ends[1]![0] - ends[0]![0]) * t, y0 + (y1 - y0) * t - sag * 4 * t * (1 - t), ends[0]![1] + (ends[1]![1] - ends[0]![1]) * t];
      souk.kit.softly(() => {
        for (let i = 0; i < 6; i++) souk.kit.rod('metal', 0x100c0a, point(i / 6), point((i + 1) / 6), 0.024);
      });
    }
  }
}

// The paving in the terrain's own metre cells, so that what is seen is what is stood on.
function paving(souk: Souk): void {
  const tones = [0xecd8be, 0xddc6a8, 0xf0dec4, 0xcdb498];
  const squares = new Map<string, { at: number[]; tone: number[] }>();
  const { x0, x1, z0, z1 } = SOUK_BOUNDS;
  const random = seeded(17);
  const colour = new THREE.Color();
  for (let z = z0; z < z1; z++) {
    for (let x = x0; x < x1; x++) {
      const tone = tones[Math.floor(random() * tones.length)]!;
      if (!SOUK_OPEN.some((r) => r.id !== 'roof' && x < r.x1 && x + 1 > r.x0 && z < r.z1 && z + 1 > r.z0)) continue;
      const key = `${Math.floor(x / souk.kit.cell)},${Math.floor(z / souk.kit.cell)}`;
      let found = squares.get(key);
      if (!found) squares.set(key, (found = { at: [], tone: [] }));
      for (const [dx, dz] of [[0, 0], [0, 1], [1, 0], [1, 1], [1, 0], [0, 1]] as const) {
        found.at.push(x + dx, paveHeight(x + dx, z + dz), z + dz);
        found.tone.push(tone);
      }
    }
  }
  for (const { at, tone } of squares.values()) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    geometry.computeVertexNormals();
    souk.kit.add('paving', geometry, 0xffffff);
  }
  // A worn gutter down the middle of each alley.
  for (const r of [...SOUK_ALLEYS, ...SOUK_PASSAGES]) {
    const alongX = r.x1 - r.x0 >= r.z1 - r.z0;
    const [from, to] = alongX ? [r.x0, r.x1] : [r.z0, r.z1];
    const mid = alongX ? (r.z0 + r.z1) / 2 : (r.x0 + r.x1) / 2;
    draped(souk, 'stone', 0x9a8068, alongX ? (from + to) / 2 : mid, alongX ? mid : (from + to) / 2, alongX ? to - from : 0.24, alongX ? 0.24 : to - from, 0.012);
  }
}

// A flat piece laid on the paving, following it.
export function draped(souk: Souk, name: 'stone' | 'decal' | 'art', tint: number, x: number, z: number, w: number, d: number, lift: number, tile?: string, turn = 0): void {
  const geometry = new THREE.PlaneGeometry(w, d, Math.max(1, Math.ceil(w / 0.2)), Math.max(1, Math.ceil(d / 0.2)));
  geometry.rotateX(-Math.PI / 2);
  geometry.rotateY(turn);
  geometry.translate(x, 0, z);
  const at = geometry.getAttribute('position');
  for (let i = 0; i < at.count; i++) at.setY(i, paveHeight(at.getX(i), at.getZ(i)) + lift);
  geometry.computeVertexNormals();
  souk.kit.add(name, geometry, tint, 0, 0, 0, undefined, tile);
}

function ground(souk: Souk): void {
  for (const d of decals()) {
    if (d.x > SOUK_ROOF.passage.x0 && d.x < SOUK_ROOF.passage.x1 && d.z > SOUK_ROOF.passage.z0 && d.z < SOUK_ROOF.passage.z1) continue;
    if (d.kind === 'puddle') {
      const geometry = new THREE.CircleGeometry(0.5, 18);
      const at = geometry.getAttribute('position');
      for (let i = 1; i < at.count; i++) {
        // Low waves round the rim, so that it reads as water and not as a splash.
        const a = ((i - 1) / 18) * Math.PI * 2;
        const k = 0.8 + 0.12 * Math.sin(2 * a + d.x) + 0.08 * Math.sin(3 * a + d.z);
        at.setXY(i, at.getX(i) * k, at.getY(i) * k);
      }
      geometry.scale(d.w, d.d, 1);
      geometry.rotateX(-Math.PI / 2);
      geometry.translate(d.x, 0, d.z);
      for (let i = 0; i < at.count; i++) at.setY(i, paveHeight(at.getX(i), at.getZ(i)) + 0.02);
      souk.kit.add('puddle', geometry, 0x8a7866);
    } else {
      const tile = d.kind === 'drain' ? 'drain' : d.kind === 'mat' ? `mat${d.variant % 2}` : `stain${d.variant}`;
      draped(souk, 'decal', 0xffffff, d.x, d.z, d.w, d.d, d.kind === 'mat' ? 0.028 : 0.022, tile, d.turn);
    }
  }
}

// The stairs and the deck of the way over the roofs: stone treads with bright noses, tiled risers and a hand rope.
function roofWay(souk: Souk): void {
  const { kit } = souk;
  const { deck, height, stairs, passage } = SOUK_ROOF;
  const mid = (passage.z0 + passage.z1) / 2;
  const width = passage.z1 - passage.z0;
  for (const stair of stairs) {
    const tread = (stair.x1 - stair.x0) / stair.steps;
    const rise = Math.abs(stair.to - stair.from) / stair.steps;
    const up = stair.to > stair.from;
    for (let k = 0; k < stair.steps; k++) {
      const x = stair.x0 + (k + 0.5) * tread;
      const top = up ? stair.from + (k + 1) * rise : stair.from - k * rise;
      kit.box('stone', k % 2 ? 0xd9b890 : 0xcfac86, tread, top + 0.1, width, x, -0.1, mid);
      const face = up ? x - tread / 2 : x + tread / 2;
      const turn = new THREE.Euler(0, up ? -Math.PI / 2 : Math.PI / 2, 0);
      for (let i = 0; i < 10; i++) kit.add('art', new THREE.PlaneGeometry(width / 10, rise - 0.035), 0xffffff, face + (up ? -0.004 : 0.004), top - rise / 2 - 0.018, passage.z0 + ((i + 0.5) * width) / 10, turn, `zellige${(k + i) % 2}`);
      kit.box('wood', 0x9a6b40, 0.07, 0.035, width, face + (up ? 0.035 : -0.035), top - 0.033, mid);
    }
  }
  kit.box('stone', 0xd9b890, deck.x1 - deck.x0, height + 0.1, width, (deck.x0 + deck.x1) / 2, -0.1, mid);
  kit.lay('art', 0xffffff, 3.6, 1.8, (deck.x0 + deck.x1) / 2, height + 0.012, mid, 'rug1');
  for (const z of [passage.z0 + 0.05, passage.z1 - 0.05]) {
    const points: [number, number, number][] = [[passage.x0 + 0.1, 1, z], [deck.x0, height + 0.95, z], [deck.x1, height + 0.95, z], [passage.x1 - 0.1, 1, z]];
    for (let i = 0; i + 1 < points.length; i++) kit.rod('wood', 0x7a4a28, points[i]!, points[i + 1]!, 0.035);
    for (const [x, y] of points) kit.cylinder('metal', 0xd9ae58, 0.03, 0.045, 0.1, x, y - 0.1, z, 6);
  }
  // Pots at the far end of the deck's walls mark the way from below.
  for (const x of [passage.x0 + 0.25, passage.x1 - 0.25]) for (const z of [passage.z0 + 0.02, passage.z1 - 0.02]) lantern(souk, x, 2.9 + 0.4, z, 0.4, 1, 1);
}

// An awning over an alley, seen from below: striped cloth, reed or slats.
function shade(souk: Souk, a: Awning): void {
  const { kit } = souk;
  const long = a.alongX ? a.x1 - a.x0 : a.z1 - a.z0;
  const span = a.alongX ? a.z1 - a.z0 : a.x1 - a.x0;
  const cx = (a.x0 + a.x1) / 2;
  const cz = (a.z0 + a.z1) / 2;
  // In the awning's frame local x runs along the alley.
  kit.with(cx, a.y, cz, a.alongX ? 0 : -Math.PI / 2, () => kit.softly(() => {
    for (const end of [-long / 2, long / 2]) kit.rod('wood', 0x6f4a2c, [end, 0.02, -span / 2], [end, 0.02, span / 2], 0.035);
    if (a.kind === 'cloth') {
      const colours = [[0xb4432f, 0xf0dcb0], [0x2f6a7a, 0xf0dcb0], [0xc98a2c, 0x8f2a20], [0x45603a, 0xe8d8b0], [0xf0dcb8, 0xd9b98a]][a.variant]!;
      const n = Math.max(2, Math.round(long / 0.42));
      for (let i = 0; i < n; i++) {
        const w = long / n;
        const geometry = new THREE.PlaneGeometry(w, span, 1, 6);
        // Facing down, sagging across the alley.
        geometry.rotateX(Math.PI / 2);
        const at = geometry.getAttribute('position');
        for (let k = 0; k < at.count; k++) at.setY(k, -0.22 * (1 - ((2 * at.getZ(k)) / span) ** 2));
        geometry.computeVertexNormals();
        kit.add('plain', geometry, colours[i % 2]!, -long / 2 + (i + 0.5) * w, 0, 0);
      }
    } else if (a.kind === 'reed') {
      for (let x = -long / 2 + 0.1; x < long / 2; x += souk.kit.lite ? 0.42 : 0.21) kit.box('wood', Math.floor(x * 10) % 3 ? 0xc9a468 : 0xa98448, 0.085, 0.025, span, x, 0.04, 0);
      for (const z of [-span / 3, span / 3]) kit.rod('wood', 0x6f4a2c, [-long / 2, 0.03, z], [long / 2, 0.03, z], 0.03);
    } else {
      for (let x = -long / 2 + 0.2; x < long / 2; x += 0.8) kit.box('wood', 0x7a5030, 0.34, 0.07, span, x, 0.02, 0);
    }
  }));
}

function hung(souk: Souk, line: Hung, index: number): void {
  const { kit } = souk;
  const random = seeded(5000 + index);
  const at = (t: number): [number, number, number] => [line.x0 + (line.x1 - line.x0) * t, line.y - line.sag * 4 * t * (1 - t), line.z0 + (line.z1 - line.z0) * t];
  for (let i = 0; i < 4; i++) kit.softly(() => kit.rod('metal', 0x3a2e24, at(i / 4), at((i + 1) / 4), 0.009));
  if (line.kind === 'lanterns') {
    const count = kit.lite ? Math.ceil(line.count * 0.65) : line.count;
    for (let i = 0; i < count; i++) {
      const t = (i + 0.6 + random() * 0.4 - 0.2) / (count + 0.4);
      const [x, y, z] = at(t);
      const size = 0.24 + random() * Math.max(0.05, line.drop - 0.34);
      const down = Math.max(0, random() * (line.drop - size));
      kit.softly(() => kit.rod('metal', 0x3a2e24, [x, y, z], [x, y - down, z], 0.006));
      lantern(souk, x, y - down, z, size, Math.floor(random() * 4), Math.floor(random() * 9));
    }
  } else if (line.kind === 'washing') {
    const yaw = Math.atan2(-(line.z1 - line.z0), line.x1 - line.x0);
    for (let i = 0; i < line.count; i++) {
      const [x, y, z] = at((i + 0.5) / line.count);
      const w = 0.3 + random() * 0.3;
      const h = 0.35 + random() * 0.35;
      const colour = pick(DYES, random);
      kit.softly(() => kit.with(x, y - h - 0.02, z, yaw, () => {
        kit.panel('fabric', colour, w, h, 0, 0, 0);
        // Sleeves make some of them shirts.
        if (random() < 0.5) for (const side of [-1, 1]) kit.add('fabric', new THREE.PlaneGeometry(0.13, h * 0.55), colour, side * (w / 2 + 0.05), h * 0.66, 0, new THREE.Euler(0, 0, side * 0.5));
      }));
    }
  }
}

const nearestOnRun = (run: WallRun, x: number, z: number) => {
  const u = Math.max(0.5, Math.min(run.length - 0.5, (x - run.x0) * run.tx + (z - run.z0) * run.tz));
  const px = run.x0 + run.tx * u;
  const pz = run.z0 + run.tz * u;
  return { x: px, z: pz, far: Math.hypot(px - x, pz - z) };
};

// A lantern on a bracket where the nearest wall is, for each place that is lit.
function wallLamps(souk: Souk): void {
  const { kit } = souk;
  const runs = wallRuns().filter((run) => run.length > 1.2 && run.theme !== 'shop');
  const hungAt: { x: number; z: number }[] = [];
  lamps().forEach((lamp, i) => {
    let best: { x: number; z: number; far: number; run: WallRun } | null = null;
    for (const run of runs) {
      const found = nearestOnRun(run, lamp.x, lamp.z);
      if (!best || found.far < best.far) best = { ...found, run };
    }
    if (!best || best.far > 3.6 || hungAt.some((p) => Math.hypot(p.x - best!.x, p.z - best!.z) < 3)) return;
    hungAt.push(best);
    const { run } = best;
    const floor = paveHeight(best.x + run.nx * 0.1, best.z + run.nz * 0.1);
    kit.with(best.x, floor, best.z, run.yaw, () => {
      kit.rod('metal', 0x2a2018, [0, 3.42, 0], [0, 3.42, 0.3], 0.018);
      kit.rod('metal', 0x2a2018, [0, 3.14, 0], [0, 3.42, 0.22], 0.012);
      if (i % 3 === 2) wovenLamp(souk, 0, 3.4, 0.3, 0.46);
      else lantern(souk, 0, 3.4, 0.3, 0.52, i, i % 3);
    });
  });
}

// Horseshoe gateways where the alleys open onto the entrance square.
function gates(souk: Souk): void {
  const { kit } = souk;
  const mouths = [
    { x: -2, z: 24.02, w: 4, yaw: 0, sign: 'sign13' },
    { x: -15.8, z: 29.9, w: 3.6, yaw: 0, sign: 'sign7' },
    { x: 14.05, z: 25.5, w: 3, yaw: -Math.PI / 2, sign: 'sign12' },
  ];
  for (const { x, z, w, yaw, sign } of mouths) {
    kit.with(x, 0, z, yaw, () => {
      const half = w / 2;
      const shape = new THREE.Shape();
      shape.moveTo(-half, 2.65);
      shape.quadraticCurveTo(-half * 0.95, 3.6, 0, 3.95);
      shape.quadraticCurveTo(half * 0.95, 3.6, half, 2.65);
      shape.lineTo(half, 5.3);
      shape.lineTo(-half, 5.3);
      const body = new THREE.ExtrudeGeometry(shape, { depth: 0.36, bevelEnabled: false, curveSegments: 10 });
      body.translate(0, 0, -0.18);
      kit.add('plaster', body, 0xe09a70);
      for (let i = 0; i < Math.round(w / 0.3); i++) {
        const u = -half + 0.15 + i * 0.3;
        for (const [face, turn] of [[0.186, 0], [-0.186, Math.PI]] as const) kit.add('art', new THREE.PlaneGeometry(0.3, 0.3), 0xffffff, u, 4.5, face, new THREE.Euler(0, turn, 0), `zellige${i % 2 ? 1 : 3}`);
      }
      for (let i = -3; i <= 3; i++) kit.turned('plaster', 0xf1d2a8, [[0.14, 0], [0.14, 0.22], [0.001, 0.4]], (i * w) / 7, 5.3, 0, 4);
      for (const [face, turn] of [[0.2, 0], [-0.2, Math.PI]] as const) kit.add('art', new THREE.PlaneGeometry(w * 0.6, 0.42), 0xffffff, 0, 4.95, face, new THREE.Euler(0, turn, 0), sign);
      lantern(souk, 0, 3.7, 0, 0.6, 2, 1);
      kit.rod('metal', 0x2a2018, [0, 3.7, 0], [0, 3.95, 0], 0.012);
    });
  }
}

function shopRoof(souk: Souk): void {
  const { kit } = souk;
  const { x0, x1, z0, z1 } = SOUK_SHOP;
  kit.add('wood', new THREE.PlaneGeometry(x1 - x0, z1 - z0), 0xc99a66, (x0 + x1) / 2, 3.7, (z0 + z1) / 2, new THREE.Euler(Math.PI / 2, 0, 0));
  kit.softly(() => {
    for (let x = x0 + 1; x < x1; x += 1.6) kit.box('wood', 0x6f4426, 0.18, 0.16, z1 - z0, x, 3.54, (z0 + z1) / 2);
    for (const [i, x] of [19, 22.5, 26].entries()) for (const z of [31.5, 36.5]) {
      kit.rod('metal', 0x2a2018, [x, 3.55, z], [x, 3.3, z], 0.008);
      lantern(souk, x, 3.3, z, 0.55, i + (z > 34 ? 1 : 0), 0);
    }
  });
}

// Everything above the walls and beyond them.
function skyline(souk: Souk): void {
  const { kit } = souk;
  const random = seeded(771);
  const tones = [0xc06c48, 0xd08c60, 0xac5a3c, 0xd89c70, 0x984c34];
  const H = SOUK_WALL_HEIGHT;
  for (const r of SOUK_BUILDINGS) {
    const w = r.x1 - r.x0;
    const d = r.z1 - r.z0;
    kit.lay('stone', 0xc08a66, w, d, (r.x0 + r.x1) / 2, H - 0.005, (r.z0 + r.z1) / 2);
    if (w < 3.4 || d < 3.4) continue;
    const nearRoof = r.x1 > -22 && r.x0 < -3 && r.z1 > -1 && r.z0 < 9;
    for (let x = r.x0 + 0.6; x + 2.4 < r.x1; x += 5 + random() * 4) {
      for (let z = r.z0 + 0.6; z + 2.4 < r.z1; z += 5 + random() * 4) {
        const bw = Math.min(2.2 + random() * 3, r.x1 - 0.5 - x);
        const bd = Math.min(2.2 + random() * 3, r.z1 - 0.5 - z);
        const pickKind = random();
        const cx = x + bw / 2;
        const cz = z + bd / 2;
        if (pickKind < (nearRoof ? 0.2 : 0.55)) upperStorey(souk, cx, H, cz, bw, 1.4 + random() * 2.2, bd, pick(tones, random), random);
        else if (pickKind < 0.75) roofThings(souk, cx, H, cz, random);
      }
    }
  }
  // The town outside: a ground to stand it on, houses, palms.
  const { x0, x1, z0, z1 } = SOUK_BOUNDS;
  for (const [cx, cz, w, d] of [[0, z0 - 70, 320, 139], [0, z1 + 70, 320, 139], [x0 - 70, 0, 139, z1 - z0], [x1 + 70, 0, 139, z1 - z0]] as const) kit.lay('plain', 0xa9714e, w, d, cx, -1.6, cz);
  for (let ring = 0; ring < 2; ring++) {
    const out = 6 + ring * 15;
    const count = 40 + ring * 8;
    for (let i = 0; i < count; i++) {
      const t = (i + random() * 0.5) / count;
      const around = t * 4;
      const side = Math.floor(around);
      const f = around - side;
      const x = side === 0 ? x0 - out + f * (x1 - x0 + 2 * out) : side === 1 ? x1 + out : side === 2 ? x1 + out - f * (x1 - x0 + 2 * out) : x0 - out;
      const z = side === 0 ? z0 - out : side === 1 ? z0 - out + f * (z1 - z0 + 2 * out) : side === 2 ? z1 + out : z1 + out - f * (z1 - z0 + 2 * out);
      const w = 5 + random() * 6;
      upperStorey(souk, x, -1.6, z, w, 6.5 + random() * 4 + ring * 2.5, 5 + random() * 4, pick(tones, random), random);
      if (ring === 0 && random() < 0.22) souk.put('palm', x + w * 0.7, -1.6, z + 1.5, random() * 6.28, { scale: 1.2 + random() * 0.5 });
    }
  }
  terrace(souk, -36, SOUK_WALL_HEIGHT, -37.5);
  terrace(souk, 0, SOUK_WALL_HEIGHT, 50);
  for (const [x, y, z, size] of [[-47.5, H, -30.5, 1], [-25.5, H, -30.5, 0.85], [-19, H, 21, 0.9], [8, H, 22, 0.8], [19, H, 45, 1.1], [52, H, -30, 1]] as const) olive(souk, x, y, z, size, random);
  for (const area of SOUK_AREAS) if (area.id === 'spice' || area.id === 'shoe') souk.put('palm', area.x0 - 1.4, H, area.z0 - 1.4, random() * 6, { scale: 0.75 });
}

// A low house's lit roof terrace.
function terrace(souk: Souk, x: number, y: number, z: number): void {
  const { kit } = souk;
  kit.box('plaster', 0xc9785a, 10, 0.9, 5, x, y, z, 0.15);
  for (let i = -5; i <= 5; i += 1.25) {
    for (const side of [-2.4, 2.4]) {
      kit.rod('metal', 0x221a14, [x + i, y + 0.9, z + side], [x + i, y + 2.3, z + side], 0.025);
      kit.add('glow', new THREE.SphereGeometry(0.1, 6, 5), 0xffd080, x + i, y + 2.34, z + side);
    }
  }
  for (const side of [-2.4, 2.4]) kit.box('wood', 0x7a3a24, 10, 0.08, 0.1, x, y + 1.6, z + side);
  for (const i of [-3, 0.5, 3.5]) {
    wovenLamp(souk, x + i, y + 2.6, z, 0.8);
    conicalBasket(souk, x + i + 0.8, y + 0.9, z - 1.8, 0.2, 1, 0x8f2a20);
    hat(souk, x + i - 0.6, y + 0.9, z + 1.6, 0, 0x22558c);
  }
}

// A block with a parapet and windows, some of them lit at night.
function upperStorey(souk: Souk, x: number, y: number, z: number, w: number, h: number, d: number, tone: number, random: () => number): void {
  const { kit } = souk;
  kit.box('plaster', tone, w, h, d, x, y, z, 0.18);
  kit.box('plaster', 0xf1d2a8, w + 0.14, 0.14, d + 0.14, x, y + h - 0.1, z, 0.06);
  for (const [dx, dz, turn, span] of [[0, d / 2, 0, w], [0, -d / 2, Math.PI, w], [w / 2, 0, Math.PI / 2, d], [-w / 2, 0, -Math.PI / 2, d]] as const) {
    for (let u = -span / 2 + 0.8; u < span / 2 - 0.6; u += 1.5) {
      for (let level = y + h - 1.35; level > y + 0.3 && level > H_FLOOR; level -= 1.7) {
        if (random() < 0.45) continue;
        const lit = random() < 0.3;
        const ox = dz === 0 ? dx + Math.sign(dx) * 0.012 : u;
        const oz = dz === 0 ? u : dz + Math.sign(dz) * 0.012;
        kit.add(lit ? 'glow' : 'art', new THREE.PlaneGeometry(0.5, 0.68), lit ? 0xffa850 : 0xffffff, x + ox, level + 0.34, z + oz, new THREE.Euler(0, turn, 0), lit ? undefined : 'lattice');
      }
    }
  }
}
const H_FLOOR = 1;

function roofThings(souk: Souk, x: number, y: number, z: number, random: () => number): void {
  const { kit } = souk;
  const what = random();
  if (what < 0.3) {
    kit.cylinder('metal', 0x777777, 0.03, 0.03, 0.7, x, y, z, 5);
    kit.add('plain', new THREE.SphereGeometry(0.45, 10, 4, 0, Math.PI * 2, 0, 0.9), 0xd9d6cc, x, y + 1.0, z, new THREE.Euler(-2.2, random() * 6, 0, 'YXZ'));
  } else if (what < 0.55) {
    for (let i = 0; i < 4; i++) jar(souk, x + i * 0.45, y, z + (i % 2) * 0.3, 0.35 + random() * 0.4, 0xb0603a);
  } else if (what < 0.75) {
    kit.turned('plaster', 0xf0d8b0, [[1.1, 0], [1.1, 0.35], [1.0, 0.8], [0.7, 1.2], [0.001, 1.45]], x, y, z, 14);
    kit.turned('metal', 0xd9ae58, [[0.08, 0], [0.13, 0.14], [0.02, 0.3], [0.08, 0.4], [0.001, 0.6]], x, y + 1.45, z, 8);
  } else {
    kit.rod('wood', 0x6f4a2c, [x - 1, y, z], [x - 1, y + 1.3, z], 0.04);
    kit.rod('wood', 0x6f4a2c, [x + 1, y, z], [x + 1, y + 1.3, z], 0.04);
    kit.rod('metal', 0x3a2e24, [x - 1, y + 1.25, z], [x + 1, y + 1.25, z], 0.01);
    for (let i = -1; i <= 1; i++) kit.panel('fabric', pick(DYES, random), 0.55, 0.7, x + i * 0.62, y + 0.53, z);
    roll(souk, x, y, z + 0.6, 1.5, 0.14, pick(DYES, random));
  }
}
