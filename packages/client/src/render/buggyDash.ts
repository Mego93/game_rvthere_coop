import * as THREE from 'three';
import { DIAL_CELLS, DIAL_SHEET, type DialPart } from './buggyDials';
import { bent, cylinder, lump, merged, turned, type Part } from './campGeometry';

// The shapes of the buggy's cockpit, in the model file's frame: metres, the ground at y 0, the nose to -z.

// 7 cm up the column from the model's plain wheel, which nearly touches the nose: the hands need the room.
export const WHEEL_AT = new THREE.Vector3(-0.45, 1.282, -0.99);
export const WHEEL_RADIUS = 0.166;
const RIM = 0.0165;
// The wheel's own frame: x to the right, y up the wheel, z along the column to the driver.
const COLUMN = new THREE.Vector3(0, 0.53, 0.85).normalize();
export const WHEEL_FRAME = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3().crossVectors(COLUMN, new THREE.Vector3(1, 0, 0)), COLUMN));

const HALF_WIDTH = 0.688;
const SKIN = 0x24262a;
const FACE = 0x33363b;
const UNDER = 0x141518;
const TRIM = 0x9aa1a8;
const DARK = 0x0d0e10;
const LIME = 0xc9e31c;
const CYAN = 0x2cc3e6;
const RED = 0xc4261d;

export const SCREEN = { x: 0.06, y: 1.186, w: 0.17, h: 0.106 };

const hill = (x: number, middle: number, half: number) => Math.exp(-(((x - middle) / half) ** 4));
// The crest: a hood over the driver's dials.
export const crestAt = (x: number) => 1.31 + 0.06 * hill(x, WHEEL_AT.x, 0.2);
// The dash stands out towards the seats everywhere but round the dials.
const podAt = (x: number) => 0.1 * (1 - hill(x, WHEEL_AT.x, 0.23)) + 0.022 * hill(x, SCREEN.x, 0.17);

// The dash's side profile at x as [y, z, colour], from the nose over the crest and down the face to the floor. Below 1.22 it stays behind -1.04, where the model's nose ends.
function profile(x: number): [number, number, number][] {
  const top = crestAt(x);
  const pod = podAt(x);
  return [
    [1.14, -1.37, SKIN], [top - 0.055, -1.34, SKIN], [top - 0.012, -1.3 + pod * 0.3, SKIN], [top, -1.255 + pod * 0.7, SKIN], [top - 0.005, -1.215 + pod, SKIN], [top - 0.02, -1.2 + pod, SKIN], [top - 0.036, -1.212 + pod, DARK],
    [top - 0.042, -1.215 + pod, FACE], [1.238, -1.155 + pod, FACE], [1.22, -1.04 + pod * 0.2, FACE], [1.04, -1.0 + pod * 0.2, FACE], [1.005, -0.985 + pod * 0.2, SKIN], [0.965, -0.99 + pod * 0.2, SKIN], [0.925, -1.03 + pod * 0.1, UNDER], [0.64, -1.036, UNDER],
  ];
}

// A smooth sheet of the profile over the car's width.
function skin(lite: boolean): THREE.BufferGeometry {
  const cols = lite ? 26 : 64;
  const position: number[] = [];
  const colour: number[] = [];
  const index: number[] = [];
  const tint = new THREE.Color();
  const rows = profile(0).length;
  for (let i = 0; i <= cols; i++) {
    const x = -HALF_WIDTH + (2 * HALF_WIDTH * i) / cols;
    for (const [y, z, hex] of profile(x)) {
      position.push(x, y, z);
      tint.setHex(hex, THREE.SRGBColorSpace).toArray(colour, colour.length);
    }
  }
  for (let i = 0; i < cols; i++) {
    for (let r = 0; r + 1 < rows; r++) {
      const a = i * rows + r;
      const b = a + rows;
      index.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

// The dash's face at a place, `lift` metres off it: x along the car's width, y up the face, z out to the driver.
export function onFace(x: number, y: number, lift = 0): THREE.Matrix4 {
  const line = profile(x).slice(7, 12);
  let k = 0;
  while (k + 2 < line.length && y < line[k + 1]![0]) k++;
  const [y0, z0] = line[k]!;
  const [y1, z1] = line[k + 1]!;
  const up = new THREE.Vector3(0, y0 - y1, z0 - z1).normalize();
  const right = new THREE.Vector3(1, 0, 0);
  const out = new THREE.Vector3().crossVectors(right, up);
  const z = z0 + ((y - y0) / (y1 - y0)) * (z1 - z0);
  return new THREE.Matrix4().makeBasis(right, up, out).setPosition(new THREE.Vector3(x, y, z).addScaledVector(out, lift));
}

const put = (parts: Part[], matrix: THREE.Matrix4): Part[] => {
  for (const part of parts) part.geometry.applyMatrix4(matrix);
  return parts;
};
// Shapes made round y are turned to stand out along z.
const facing = (parts: Part[]): Part[] => put(parts, new THREE.Matrix4().makeRotationX(Math.PI / 2));

function rounded(w: number, h: number, r: number): THREE.Shape {
  const shape = new THREE.Shape();
  const [x, y] = [w / 2, h / 2];
  shape.moveTo(-x + r, -y).lineTo(x - r, -y).absarc(x - r, -y + r, r, -Math.PI / 2, 0, false);
  shape.lineTo(x, y - r).absarc(x - r, y - r, r, 0, Math.PI / 2, false);
  shape.lineTo(-x + r, y).absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false);
  shape.lineTo(-x, -y + r).absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5, false);
  return shape;
}
const plate = (colour: number, shape: THREE.Shape, depth: number, lite: boolean, bevel = 0.003): Part => ({
  geometry: new THREE.ExtrudeGeometry(shape, { depth, curveSegments: lite ? 2 : 6, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: lite ? 1 : 3 }),
  colour,
});

export const DIAL_RADIUS = 0.05;
export const DIALS = { speed: { x: WHEEL_AT.x - 0.058, y: 1.284 }, revs: { x: WHEEL_AT.x + 0.058, y: 1.284 } };

function toggle(lite: boolean, colour: number): Part[] {
  const sides = lite ? 6 : 10;
  return facing([cylinder(TRIM, 0.009, 0.0105, 0.006, 0, 0, 0, sides), cylinder(colour, 0.0048, 0.003, 0.021, 0, 0.005, 0, sides), lump(colour, 0.0056, 0.0056, 0.0056, 0, 0.027, 0, lite ? 0 : 1)]);
}

// A round air vent: its ring, a dark mouth and its slats.
function vent(lite: boolean): Part[] {
  const sides = lite ? 14 : 28;
  return [
    { geometry: new THREE.TorusGeometry(0.027, 0.0045, lite ? 5 : 8, sides), colour: DARK },
    { geometry: new THREE.TorusGeometry(0.0225, 0.0014, 4, sides), colour: CYAN },
    { geometry: new THREE.CircleGeometry(0.026, sides).translate(0, 0, 0.001), colour: 0x060607 },
    ...[-0.012, 0, 0.012].map((y) => put([plate(0x2b2d31, rounded(2 * Math.sqrt(0.0225 ** 2 - y * y), 0.006, 0.0028), 0.002, true, 0.001)], new THREE.Matrix4().makeRotationX(-0.5).setPosition(0, y, 0.003))[0]!),
  ];
}

export function dashGeometry(lite: boolean): THREE.BufferGeometry {
  const parts: Part[] = [];
  const add = (made: Part[], x: number, y: number, lift = 0) => parts.push(...put(made, onFace(x, y, lift)));
  const sides = lite ? 20 : 40;
  // The dials' cups, their metal rings and the plate they stand in.
  for (const { x, y } of Object.values(DIALS)) {
    add([
      { geometry: new THREE.TorusGeometry(DIAL_RADIUS + 0.002, 0.0045, lite ? 6 : 10, sides), colour: TRIM },
      { geometry: new THREE.TorusGeometry(DIAL_RADIUS + 0.007, 0.004, 5, sides), colour: DARK },
    ], x, y, 0.004);
    add(facing([cylinder(TRIM, 0.004, 0.006, 0.006, 0, 0, 0, 10)]), x, y, 0.0045);
  }
  add([plate(DARK, rounded(0.105, 0.026, 0.011), 0.002, lite)], WHEEL_AT.x, 1.195);
  // The trail screen and its keys.
  add([plate(DARK, rounded(SCREEN.w + 0.026, SCREEN.h + 0.022, 0.014), 0.036, lite)], SCREEN.x, SCREEN.y, -0.02);
  // The switches, one under its red guard, and the start button.
  for (let i = 0; i < 6; i++) {
    const x = -0.058 + i * 0.047;
    if (i === 5) {
      add([{ geometry: new THREE.TorusGeometry(0.0145, 0.0028, 6, sides / 2), colour: TRIM }, ...facing([turned(RED, [[0.012, 0], [0.012, 0.004], [0.009, 0.008], [0.001, 0.009]], lite ? 10 : 18)])], x, 1.066, 0.002);
    } else {
      add(toggle(lite, i === 0 ? RED : TRIM), x, 1.066);
      if (i === 0) add([plate(RED, rounded(0.02, 0.009, 0.003), 0.018, lite, 0.001)], x, 1.087, 0.001);
    }
  }
  add([plate(DARK, rounded(0.3, 0.048, 0.012), 0.0005, lite, 0.0015)], 0.06, 1.068, -0.002);
  for (const x of [0.33, 0.6]) add(vent(lite), x, 1.264, 0.004);
  // The glove box: a raised lid with its latch, and the rider's grab handle over it.
  add([plate(0x2a2c31, rounded(0.3, 0.092, 0.02), 0.006, lite, 0.004)], 0.465, 1.095, 0.002);
  add([plate(TRIM, rounded(0.036, 0.011, 0.005), 0.005, lite, 0.0015)], 0.465, 1.064, 0.01);
  const grab: [number, number, number][] = [[-0.115, 0, 0], [-0.112, 0, 0.032], [-0.085, 0, 0.05], [0, 0, 0.053], [0.085, 0, 0.05], [0.112, 0, 0.032], [0.115, 0, 0]];
  add([bent(DARK, grab, 0.0105, lite ? 6 : 10), ...[-0.115, 0.115].flatMap((x) => facing([cylinder(TRIM, 0.016, 0.018, 0.005, x, 0, 0, lite ? 8 : 16)]))], 0.465, 1.186);
  // A lime seam along the crest, and the steering column's cover.
  const seam = Array.from({ length: lite ? 13 : 22 }, (_, i, all = lite ? 12 : 21) => {
    const x = -HALF_WIDTH + 0.012 + ((2 * HALF_WIDTH - 0.024) * i) / all;
    return [x, crestAt(x) - 0.002, -1.225 + podAt(x) * 0.92] as [number, number, number];
  });
  parts.push(bent(LIME, seam, 0.0028, 4));
  const column = new THREE.Matrix4().compose(WHEEL_AT, WHEEL_FRAME, new THREE.Vector3(1, 1, 1));
  parts.push(...put(facing([turned(DARK, [[0.05, -0.15], [0.044, -0.07], [0.036, -0.03], [0.03, -0.022]], lite ? 10 : 20)]), column));
  for (const side of [-1, 1]) {
    // The lever each side of it.
    parts.push(...put([bent(DARK, [[side * 0.03, 0.004, -0.06], [side * 0.07, 0.02, -0.056], [side * 0.112, 0.036, -0.05]], 0.0055, 6), lump(DARK, 0.017, 0.0085, 0.008, side * 0.118, 0.038, -0.049, lite ? 1 : 2)], column.clone()));
  }
  const things = merged(parts);
  const shell = skin(lite).toNonIndexed();
  const out = join(shell, things);
  shell.dispose();
  things.dispose();
  return out;
}

function join(...list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'color']) {
    const arrays = list.map((geometry) => geometry.getAttribute(name).array as Float32Array);
    const all = new Float32Array(arrays.reduce((sum, array) => sum + array.length, 0));
    let at = 0;
    for (const array of arrays) {
      all.set(array, at);
      at += array.length;
    }
    out.setAttribute(name, new THREE.BufferAttribute(all, 3));
  }
  return out;
}

// The printed faces: what is on the dials' sheet, each on its place.
export function facesGeometry(lite: boolean): THREE.BufferGeometry {
  const position: number[] = [];
  const normal: number[] = [];
  const uv: number[] = [];
  const add = (part: DialPart, geometry: THREE.BufferGeometry, x: number, y: number, lift: number) => {
    const flat = geometry.toNonIndexed().applyMatrix4(onFace(x, y, lift));
    const cell = DIAL_CELLS[part];
    position.push(...flat.getAttribute('position').array);
    normal.push(...flat.getAttribute('normal').array);
    const own = flat.getAttribute('uv');
    // The canvas's top is the picture's v = 1.
    for (let i = 0; i < own.count; i++) uv.push((cell.x + own.getX(i) * cell.w) / DIAL_SHEET.width, 1 - (cell.y + (1 - own.getY(i)) * cell.h) / DIAL_SHEET.height);
    geometry.dispose();
    flat.dispose();
  };
  const disc = () => new THREE.CircleGeometry(DIAL_RADIUS, lite ? 20 : 40);
  add('speed', disc(), DIALS.speed.x, DIALS.speed.y, 0.0035);
  add('revs', disc(), DIALS.revs.x, DIALS.revs.y, 0.0035);
  add('screen', new THREE.PlaneGeometry(SCREEN.w, SCREEN.h), SCREEN.x, SCREEN.y, 0.0195);
  add('plate', new THREE.PlaneGeometry(0.13, 0.0325), 0.465, 1.112, 0.0125);
  add('lights', new THREE.PlaneGeometry(0.088, 0.022), WHEEL_AT.x, 1.195, 0.0055);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return geometry;
}

// The rim's line at an angle from the right, counter-clockwise: round, cut flat at the bottom.
const FLAT = -0.86 * WHEEL_RADIUS;
export const rimAt = (angle: number): [number, number] => {
  const y = Math.sin(angle) * WHEEL_RADIUS;
  // The corners of the flat are eased over the last bit.
  return [Math.cos(angle) * WHEEL_RADIUS, y > FLAT + 0.02 ? y : FLAT + 0.02 - 0.02 * Math.tanh((FLAT + 0.02 - y) / 0.02)];
};

// The steering wheel in its own frame: a leather rim with thicker grips and a lime mark at the top, three drilled spokes and the boss.
export function wheelGeometry(lite: boolean): THREE.BufferGeometry {
  const parts: Part[] = [];
  const around = lite ? 40 : 96;
  const sides = lite ? 7 : 14;
  const position: number[] = [];
  const colour: number[] = [];
  const index: number[] = [];
  const tint = new THREE.Color();
  for (let i = 0; i <= around; i++) {
    const a = (i / around) * Math.PI * 2 + Math.PI / 2 - 0.1;
    const [x, y] = rimAt(a);
    const grip = Math.abs(Math.cos(a)) > 0.8 ? 1 : 0;
    const r = RIM * (1 + 0.12 * hill(Math.abs(Math.cos(a)), 1, 0.2));
    // The mark is a fifth of a radian wide.
    const mark = i * (Math.PI * 2 / around) < 0.2 || i === around;
    tint.setHex(mark ? LIME : grip ? 0x1b1c1f : 0x292b2f, THREE.SRGBColorSpace);
    for (let k = 0; k < sides; k++) {
      const t = (k / sides) * Math.PI * 2;
      position.push(x + Math.cos(a) * Math.cos(t) * r, y + Math.sin(a) * Math.cos(t) * r, Math.sin(t) * r * 1.12);
      tint.toArray(colour, colour.length);
    }
  }
  for (let i = 0; i < around; i++) {
    for (let k = 0; k < sides; k++) {
      const [a, b] = [i * sides + k, i * sides + ((k + 1) % sides)];
      index.push(a, a + sides, b, b, a + sides, b + sides);
    }
  }
  const rim = new THREE.BufferGeometry();
  rim.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  rim.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3));
  rim.setIndex(index);
  rim.computeVertexNormals();

  for (const angle of [0.1, Math.PI - 0.1, -Math.PI / 2]) {
    const reach = angle < 0 ? -FLAT : WHEEL_RADIUS;
    const spoke = new THREE.Shape();
    spoke.moveTo(0.025, -0.02).lineTo(reach * 0.6, -0.0125).lineTo(reach - 0.006, -0.019).lineTo(reach - 0.006, 0.019).lineTo(reach * 0.6, 0.0125).lineTo(0.025, 0.02);
    for (const [at, r] of [[0.066, 0.0072], [0.089, 0.0062], [0.11, 0.0055]] as const) spoke.holes.push(new THREE.Path().absarc(at, 0, r, 0, Math.PI * 2, true));
    parts.push(...put([plate(0x6d747b, spoke, 0.003, lite, 0.0012)], new THREE.Matrix4().makeRotationZ(angle).setPosition(0, 0, -0.004)));
  }
  const round = lite ? 16 : 32;
  parts.push(...facing([
    turned(DARK, [[0.03, -0.02], [0.043, -0.012], [0.045, 0.002], [0.041, 0.008], [0.028, 0.009]], round),
    turned(0x1c1d20, [[0.028, 0.008], [0.026, 0.0125], [0.016, 0.0155], [0.001, 0.0165]], round),
  ]));
  parts.push({ geometry: new THREE.TorusGeometry(0.0275, 0.0014, 4, round).translate(0, 0, 0.0095), colour: LIME });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.52;
    parts.push(...put(facing([cylinder(TRIM, 0.0026, 0.0028, 0.0025, 0, 0, 0, 6)]), new THREE.Matrix4().makeTranslation(Math.cos(a) * 0.0355, Math.sin(a) * 0.0355, 0.0085)));
  }
  // The thumb buttons at the spokes' ends.
  for (const [x, hex] of [[-0.128, RED], [0.128, CYAN]] as const) parts.push(...put(facing([turned(hex, [[0.0075, 0], [0.0075, 0.004], [0.005, 0.0062], [0.001, 0.0066]], lite ? 8 : 14)]), new THREE.Matrix4().makeTranslation(x, 0.013, 0.001)));
  const things = merged(parts);
  const flat = rim.toNonIndexed();
  const out = join(flat, things);
  for (const geometry of [rim, flat, things]) geometry.dispose();
  return out;
}

// One hand of a dial, pointing up its y from the middle.
export const needleGeometry = (): THREE.BufferGeometry => {
  const shape = new THREE.Shape().moveTo(-0.0022, -0.009).lineTo(0.0022, -0.009).lineTo(0.0006, 0.041).lineTo(-0.0006, 0.041);
  return new THREE.ShapeGeometry(shape);
};
