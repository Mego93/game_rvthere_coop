import { JAM_DOOR, JAM_RIAD } from '@lodgy/shared';
import * as THREE from 'three';
import { fitted, hasModel, instantiate, shadowed, type FitSize } from './models';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mergeStatic } from './mergeStatic';
import { Kit, painted, type Paint } from './villaKit';

// The riad's front on the pavement and the courtyard glimpsed behind its open door. Built facing +z with the door at the origin, then turned to the street.

export const RIAD_SIGN = 'Riad Aïe Aïe';
// The door's opening: its half width, where the arch springs and how high it goes.
export const RIAD_DOOR = { half: 1.2, spring: 2.35, crown: 3.75 } as const;
const HALF = (JAM_RIAD.z1 - JAM_RIAD.z0) / 2;
const DEEP = JAM_RIAD.x1 - JAM_RIAD.x0;
const HIGH = JAM_RIAD.h;
const WALL = 0.42;
const COURT = { half: 3.6, deep: 10 };
// The room left behind the arcade, and the pool: its half width and its near and far edges.
const BEYOND = 2.6;
const POOL = { half: 1.35, z0: -2.3, z1: -5.9 };
const GALLERY = 3.45;
const ARCHES = [
  { x: -2.45, half: 0.8, spring: 1.9, crown: 2.75 },
  { x: 0, half: 1.25, spring: 2.15, crown: 3.2 },
  { x: 2.45, half: 0.8, spring: 1.9, crown: 2.75 },
] as const;
const LEAF_OPEN = 1.52;

export interface RiadFront {
  group: THREE.Group;
  // Moves the pool's light on the walls; `now` in seconds.
  update(now: number): void;
  dispose(): void;
}

// Polished lime plaster: soft clouds of a warm sand pink.
export const plaster: Paint = (c, s, r) => {
  c.fillStyle = '#d9a184';
  c.fillRect(0, 0, s, s);
  for (let i = 0; i < 260; i++) {
    const [x, y, size] = [r() * s, r() * s, s * (0.03 + r() * 0.13)];
    const soft = c.createRadialGradient(x, y, 0, x, y, size);
    const tone = r() < 0.5 ? '176,104,82' : '244,200,170';
    soft.addColorStop(0, `rgba(${tone},0.2)`);
    soft.addColorStop(1, `rgba(${tone},0)`);
    c.fillStyle = soft;
    c.fillRect(x - size, y - size, size * 2, size * 2);
  }
};

const star = (c: CanvasRenderingContext2D, x: number, y: number, outer: number, inner: number, points = 8) => {
  c.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = (i / (points * 2)) * Math.PI * 2;
    const r = i % 2 ? inner : outer;
    c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  c.closePath();
};

// Carved plaster: interlaced stars, each lit from above.
export const stucco: Paint = (c, s) => {
  c.fillStyle = '#e8d8bc';
  c.fillRect(0, 0, s, s);
  const step = s / 4;
  for (let j = 0; j <= 4; j++) {
    for (let i = 0; i <= 4; i++) {
      for (const [dx, dy, size] of [[0, 0, 0.52], [0.5, 0.5, 0.3]] as const) {
        const [x, y] = [(i + dx) * step, (j + dy) * step];
        for (const [off, ink] of [[2.5, 'rgba(120,90,60,0.75)'], [0, '#f6ecd6']] as const) {
          c.strokeStyle = ink;
          c.lineWidth = s / 90;
          star(c, x + off * 0.5, y + off, step * size, step * size * 0.6);
          c.stroke();
          star(c, x + off * 0.5, y + off, step * size * 0.4, step * size * 0.2);
          c.stroke();
        }
      }
    }
  }
};

// Cedar carved in panels of stars and lozenges.
export const cedar: Paint = (c, s, r) => {
  c.fillStyle = '#7a3f1f';
  c.fillRect(0, 0, s, s);
  for (let i = 0; i < 500; i++) {
    c.fillStyle = r() < 0.5 ? 'rgba(46,20,8,0.22)' : 'rgba(196,122,66,0.2)';
    c.fillRect(r() * s, r() * s, 1 + r() * 2, 8 + r() * 46);
  }
  const step = s / 4;
  for (let j = 0; j <= 4; j++) {
    for (let i = 0; i <= 4; i++) {
      for (const [off, ink] of [[2.5, 'rgba(30,12,4,0.85)'], [-1, 'rgba(226,158,96,0.7)']] as const) {
        c.strokeStyle = ink;
        c.lineWidth = s / 110;
        star(c, i * step + off, j * step + off, step * 0.48, step * 0.29);
        c.stroke();
        star(c, i * step + off, j * step + off, step * 0.2, step * 0.1);
        c.stroke();
        star(c, (i + 0.5) * step + off, (j + 0.5) * step + off, step * 0.27, step * 0.11, 4);
        c.stroke();
      }
    }
  }
};

// Cut tiles set in stars: blue, green, ochre and white.
export const zellige: Paint = (c, s) => {
  c.fillStyle = '#efe7d3';
  c.fillRect(0, 0, s, s);
  const step = s / 4;
  const inks = ['#1c5a86', '#1f7a5c', '#c08a2c', '#21324e'];
  for (let j = 0; j <= 4; j++) {
    for (let i = 0; i <= 4; i++) {
      c.fillStyle = inks[((i % 4) + (j % 4) * 3) % 4]!;
      star(c, i * step, j * step, step * 0.5, step * 0.34);
      c.fill();
      c.fillStyle = inks[((i % 4) * 3 + (j % 4) + 1) % 4]!;
      star(c, (i + 0.5) * step, (j + 0.5) * step, step * 0.26, step * 0.15, 4);
      c.fill();
      c.fillStyle = '#efe7d3';
      star(c, i * step, j * step, step * 0.18, step * 0.1);
      c.fill();
    }
  }
};

const plaque: Paint = (c, s) => {
  c.fillStyle = '#123b4a';
  c.fillRect(0, 0, s, s);
  c.strokeStyle = '#e0b354';
  c.lineWidth = s / 40;
  // The picture is squeezed to a board four times as wide as it is high.
  c.strokeRect(s * 0.02, s * 0.07, s * 0.96, s * 0.86);
  c.save();
  c.translate(s / 2, s / 2);
  c.scale(1, 4);
  c.fillStyle = '#f6dfa4';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = `700 ${s * 0.13}px Georgia, serif`;
  c.fillText(RIAD_SIGN, 0, 0, s * 0.86);
  c.restore();
};

// The bright net that water throws on a wall: wobbling rings crossing each other.
export const caustic: Paint = (c, s, r) => {
  c.fillStyle = '#000000';
  c.fillRect(0, 0, s, s);
  c.lineCap = 'round';
  for (let n = 0; n < 22; n++) {
    const [x, y, size] = [r() * s, r() * s, s * (0.08 + r() * 0.12)];
    const wobble = [r() * 6, r() * 6];
    c.strokeStyle = `rgba(255,255,255,${0.14 + r() * 0.3})`;
    c.lineWidth = 1 + r() * 2.2;
    // Drawn again across each edge, so that the picture repeats.
    for (const dx of [-s, 0, s]) {
      for (const dy of [-s, 0, s]) {
        c.beginPath();
        for (let i = 0; i <= 24; i++) {
          const a = (i / 24) * Math.PI * 2;
          const reach = size * (1 + 0.28 * Math.sin(a * 3 + wobble[0]!) + 0.18 * Math.sin(a * 5 + wobble[1]!));
          c[i ? 'lineTo' : 'moveTo'](x + dx + Math.cos(a) * reach, y + dy + Math.sin(a) * reach * 0.7);
        }
        c.stroke();
      }
    }
  }
};

export const glowSpot: Paint = (c, s) => {
  const soft = c.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  soft.addColorStop(0, '#ffffff');
  soft.addColorStop(0.35, '#6a6a6a');
  soft.addColorStop(1, '#000000');
  c.fillStyle = soft;
  c.fillRect(0, 0, s, s);
};

// The door's arch from its right foot over the crown to its left foot, pointed and drawn in at the springing.
export function archPoints(half: number, spring: number, crown: number, steps = 14): THREE.Vector2[] {
  const side = (sign: number) =>
    Array.from({ length: steps + 1 }, (_, i) => {
      const t = i / steps;
      const a = t * (Math.PI / 2);
      return new THREE.Vector2(sign * half * Math.cos(a) ** 0.82 * (1 + 0.06 * Math.sin(Math.PI * Math.min(1, t * 3))), spring + (crown - spring) * Math.sin(a) ** 1.15);
    });
  return [...side(1), ...side(-1).reverse().slice(1)];
}

// A flat shape with pictures laid by the metre.
const extrude = (shape: THREE.Shape, depth: number) => new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 10 });

export function createRiadFront(opts: { lite: boolean }): RiadFront {
  const { lite } = opts;
  const group = new THREE.Group();
  group.name = 'riad-front';
  const size = lite ? 256 : 512;
  const textures: THREE.Texture[] = [];
  const materials: THREE.Material[] = [];
  let seed = 40;
  const picture = (paint: Paint, s = size, repeat = true) => {
    const texture = painted(s, ++seed, paint, repeat);
    if (texture) textures.push(texture);
    return texture;
  };
  const make = (name: string, colour: number, more: THREE.MeshStandardMaterialParameters & { tile?: number; noShadow?: boolean } = {}) => {
    const { tile, noShadow, ...params } = more;
    if (params.map === null) delete params.map;
    const material = new THREE.MeshStandardMaterial({ color: params.map ? 0xffffff : colour, roughness: 0.85, ...params });
    material.name = name;
    if (tile && params.map) material.userData.tile = tile;
    if (noShadow) material.userData.noShadow = true;
    materials.push(material);
    return material;
  };
  const m = {
    wall: make('riad-wall', 0xd9a184, { map: picture(plaster), roughness: 0.55, tile: 4 }),
    trim: make('riad-trim', 0xf0dcc4, { roughness: 0.8 }),
    stucco: make('riad-stucco', 0xe8d8bc, { map: picture(stucco), tile: 1.2 }),
    zellige: make('riad-zellige', 0x3a6a7a, { map: picture(zellige, size / 2), roughness: 0.25, metalness: 0.1, tile: 0.8 }),
    cedar: make('riad-cedar', 0x7a3f1f, { map: picture(cedar), roughness: 0.55, tile: 1.1 }),
    darkWood: make('riad-darkWood', 0x3c1f10, { roughness: 0.6 }),
    brass: make('riad-brass', 0xd1a552, { roughness: 0.3, metalness: 0.85 }),
    iron: make('riad-iron', 0x2a2624, { roughness: 0.5, metalness: 0.7 }),
    greenTile: make('riad-greenTile', 0x2f7a55, { roughness: 0.2, metalness: 0.2 }),
    clay: make('riad-clay', 0xa8552f, { roughness: 0.8 }),
    // Inside the court the daylight comes only from above: its walls are deeper than the front's.
    tadelakt: make('riad-tadelakt', 0x8a4a36, { roughness: 0.5, emissive: 0x1c0a06 }),
    deep: make('riad-deep', 0x3a1f18, { roughness: 0.7, emissive: 0x140804, noShadow: true }),
    glow: make('riad-glow', 0xffe2a8, { emissive: 0xffb050, emissiveIntensity: 1.4, noShadow: true }),
    pool: make('riad-pool', 0x04344a, { emissive: 0x05506e, emissiveIntensity: 0.75, roughness: 0.05, noShadow: true }),
    floor: make('riad-floor', 0x5a5048, { map: picture(zellige, size / 2), color: 0x55606a, roughness: 0.2, tile: 1.6 }),
    towel: make('riad-towel', 0xf4efe6, { side: THREE.DoubleSide, roughness: 1 }),
    towelBlue: make('riad-towelBlue', 0x2b62b8, { side: THREE.DoubleSide, roughness: 1 }),
    towelRed: make('riad-towelRed', 0xc04a38, { side: THREE.DoubleSide, roughness: 1 }),
    sign: make('riad-sign', 0x123b4a, { map: picture(plaque, size, false), roughness: 0.35, emissive: 0x151008 }),
  };
  const kit = new Kit(lite);
  const sides = lite ? 8 : 14;
  const { half, spring, crown } = RIAD_DOOR;

  // The front wall with the doorway cut out of its foot.
  const front = new THREE.Shape();
  front.moveTo(-HALF, 0);
  front.lineTo(-half, 0);
  for (const p of archPoints(half, spring, crown).reverse()) front.lineTo(p.x, p.y);
  front.lineTo(half, 0);
  front.lineTo(HALF, 0);
  front.lineTo(HALF, HIGH);
  front.lineTo(-HALF, HIGH);
  kit.add(m.wall, extrude(front, WALL), 0, 0, -WALL);
  // The other three sides.
  for (const side of [-1, 1]) kit.box(m.wall, 0.3, HIGH, DEEP - WALL, side * (HALF - 0.15), 0, -WALL - (DEEP - WALL) / 2);
  kit.box(m.wall, HALF * 2, HIGH, 0.3, 0, 0, -DEEP + 0.15);
  // Coping and stepped merlons along the top.
  kit.box(m.trim, HALF * 2 + 0.1, 0.18, WALL + 0.2, 0, HIGH - 0.02, -WALL / 2, 0.06);
  for (let x = -HALF + 0.55; x < HALF - 0.4; x += 1.1) {
    for (const [w, h, y] of [[0.7, 0.22, 0], [0.48, 0.2, 0.22], [0.24, 0.2, 0.42]] as const) kit.box(m.wall, w, h, 0.34, x, HIGH + 0.16 + y, -WALL / 2, 0.04);
  }
  // A dado of cut tiles, a band of carving over it and another under the parapet.
  for (const [x0, x1] of [[-HALF, -half - 0.42], [half + 0.42, HALF]] as const) {
    kit.box(m.zellige, x1 - x0, 1.15, 0.05, (x0 + x1) / 2, 0, 0.02);
    kit.box(m.trim, x1 - x0, 0.09, 0.09, (x0 + x1) / 2, 1.15, 0.03, 0.02);
  }
  kit.box(m.stucco, HALF * 2, 0.55, 0.06, 0, HIGH - 0.95, 0.02);

  // The carved surround: a band following the arch, in a tall frame.
  const band = new THREE.Shape();
  const outer = archPoints(half + 0.42, spring, crown + 0.5);
  const inner = archPoints(half, spring, crown);
  band.moveTo(half + 0.42, 0);
  for (const p of outer) band.lineTo(p.x, p.y);
  band.lineTo(-half - 0.42, 0);
  band.lineTo(-half, 0);
  for (const p of [...inner].reverse()) band.lineTo(p.x, p.y);
  band.lineTo(half, 0);
  kit.add(m.stucco, extrude(band, 0.14), 0, 0, -0.02);
  for (const p of inner.filter((_, i) => i % 2 === 0)) kit.ball(m.brass, 0.03, p.x * 1.07, p.y + 0.05, 0.13);
  const frame = half + 0.62;
  for (const side of [-1, 1]) kit.box(m.zellige, 0.2, crown + 0.75, 0.07, side * frame, 0, 0.03);
  kit.box(m.zellige, frame * 2 + 0.2, 0.2, 0.07, 0, crown + 0.75, 0.03);
  // The spandrels between the arch and the frame.
  const spandrel = new THREE.Shape();
  spandrel.moveTo(frame - 0.1, spring);
  spandrel.lineTo(frame - 0.1, crown + 0.75);
  spandrel.lineTo(-frame + 0.1, crown + 0.75);
  spandrel.lineTo(-frame + 0.1, spring);
  spandrel.lineTo(-half - 0.42, spring);
  for (const p of [...outer].reverse()) spandrel.lineTo(p.x, p.y);
  spandrel.lineTo(half + 0.42, spring);
  kit.add(m.stucco, extrude(spandrel, 0.06), 0, 0, -0.01);
  // A stone step.
  kit.box(m.trim, half * 2 + 0.5, 0.06, 0.55, 0, 0, 0.2, 0.02);

  // The name, and over it a canopy of green glazed tiles on carved brackets.
  kit.add(m.sign, new THREE.PlaneGeometry(3.3, 0.82), 0, crown + 1.45, 0.065);
  kit.box(m.darkWood, 3.46, 0.94, 0.05, 0, crown + 0.98, 0.025, 0.02);
  const eaves = crown + 2.15;
  kit.box(m.cedar, 4.4, 0.14, 0.5, 0, eaves, 0.25, 0.03);
  for (const side of [-1, 1]) for (let k = 0; k < 3; k++) kit.box(m.cedar, 0.16, 0.14, 0.42 - k * 0.12, side * 1.95, eaves - 0.14 * (k + 1), (0.42 - k * 0.12) / 2, 0.03);
  for (let x = -2.2; x <= 2.2001; x += 0.22) kit.add(m.greenTile, new THREE.CylinderGeometry(0.085, 0.1, 0.7, lite ? 6 : 9).rotateX(1.2), x, eaves + 0.28, 0.28);
  kit.add(m.greenTile, new THREE.CylinderGeometry(0.09, 0.09, 4.6, 8).rotateZ(Math.PI / 2), 0, eaves + 0.42, 0.04);

  // High windows behind turned-wood lattices.
  for (const x of [-6.4, -3.7, 3.7, 6.4]) {
    const y = 5.6;
    kit.box(m.darkWood, 1.05, 1.5, 0.06, x, y, 0.01);
    kit.box(m.glow, 0.86, 1.3, 0.02, x, y + 0.1, 0.045);
    for (let i = -3; i <= 3; i++) kit.box(m.cedar, 0.035, 1.32, 0.03, x + i * 0.13, y + 0.09, 0.08);
    for (let j = 1; j < 9; j++) kit.box(m.cedar, 0.9, 0.03, 0.03, x, y + 0.09 + j * 0.145, 0.085);
    kit.box(m.trim, 1.3, 0.1, 0.2, x, y - 0.12, 0.09, 0.03);
    const lintel = new THREE.Shape();
    for (const [i, p] of archPoints(0.62, 0, 0.5, 8).entries()) lintel[i ? 'lineTo' : 'moveTo'](p.x, p.y);
    kit.add(m.stucco, extrude(lintel, 0.08), x, y + 1.5, 0);
    kit.box(m.iron, 0.04, 1.5, 0.04, x, y, 0.13);
  }

  // Two lanterns of brass and lit glass on their arms.
  for (const side of [-1, 1]) {
    const x = side * (half + 1.15);
    kit.box(m.iron, 0.06, 0.06, 0.42, x, 3.12, 0.21);
    kit.rod(m.iron, 0.01, [x, 3.12, 0.4], [x, 2.98, 0.4]);
    kit.cyl(m.brass, 0.03, 0.19, 0.18, x, 2.8, 0.4, 6);
    kit.cyl(m.glow, 0.17, 0.12, 0.34, x, 2.46, 0.4, 6);
    kit.cyl(m.brass, 0.13, 0.05, 0.12, x, 2.34, 0.4, 6);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      kit.rod(m.brass, 0.009, [x + Math.cos(a) * 0.175, 2.8, 0.4 + Math.sin(a) * 0.175], [x + Math.cos(a) * 0.125, 2.46, 0.4 + Math.sin(a) * 0.125], 4);
    }
    kit.ball(m.brass, 0.035, x, 2.3, 0.4);
    // The pot of an olive tree.
    const pot = new THREE.LatheGeometry([[0, 0], [0.24, 0], [0.34, 0.25], [0.38, 0.48], [0.33, 0.6], [0.4, 0.66], [0.33, 0.67], [0, 0.6]].map(([r, y]) => new THREE.Vector2(r, y)), sides);
    kit.add(m.clay, pot, side * 3.5, 0, 0.55);
    kit.add(m.brass, new THREE.TorusGeometry(0.372, 0.018, 5, sides).rotateX(Math.PI / 2), side * 3.5, 0.46, 0.55);
  }
  // The two leaves of the door, standing open inwards on their hinges.
  for (const side of [-1, 1]) {
    kit.with(side * half, 0.06, -0.1, -side * LEAF_OPEN, () => {
    const arch = archPoints(half, spring - 0.08, crown - 0.1);
    const shape = new THREE.Shape();
    // Drawn from the hinge, reaching toward the middle.
    const inward = arch.filter((p) => p.x * side >= -1e-6).map((p) => new THREE.Vector2(p.x - side * half, p.y));
    if (side < 0) inward.reverse();
    shape.moveTo(0, 0);
    for (const p of inward) shape.lineTo(p.x, p.y);
    shape.lineTo(-side * half, 0);
    kit.add(m.cedar, extrude(shape, 0.09), 0, 0, -0.045);
    const middle = (-side * half) / 2;
    for (const z of [0.052, -0.052]) {
      for (const [w, h, x, y] of [[half - 0.08, 0.09, middle, 0.08], [half - 0.08, 0.09, middle, 1.05], [half - 0.08, 0.09, middle, 2.15], [0.08, 2.3, -side * 0.08, 0.08], [0.08, 2.3, -side * (half - 0.07), 0.08]] as const) kit.box(m.darkWood, w, h, 0.03, x, y, z, 0.012);
      for (let i = 0; i < 6; i++) for (const y of [0.125, 1.095, 2.195]) kit.ball(m.brass, 0.024, -side * (0.14 + i * ((half - 0.28) / 5)), y, z + Math.sign(z) * 0.02);
      kit.add(m.brass, new THREE.TorusGeometry(0.085, 0.014, 6, 16), -side * (half - 0.28), 1.45, z + Math.sign(z) * 0.035);
      kit.ball(m.brass, 0.05, -side * (half - 0.28), 1.54, z + Math.sign(z) * 0.02, 1, 1, 0.6);
    }
    });
  }

  // The courtyard seen through the door: the lit pool, an arcade with room behind it, a gallery's iron rail with towels, one lantern.
  // One kit for the front and the court, so that each material is drawn once.
  const court = kit;
  const back = -WALL - COURT.deep;
  const mid = -WALL - COURT.deep / 2;
  court.box(m.floor, COURT.half * 2, 0.05, COURT.deep, 0, 0, mid);
  for (const side of [-1, 1]) {
    court.box(m.tadelakt, 0.15, 6, COURT.deep, side * COURT.half, 0, mid);
    court.box(m.zellige, 0.06, 1.1, COURT.deep, side * (COURT.half - 0.1), 0, mid);
  }
  court.box(m.deep, COURT.half * 2, 6, 0.15, 0, 0, back);

  // The arcade, two metres and more before the far wall.
  const arcade = back + BEYOND;
  const wall = new THREE.Shape();
  wall.moveTo(-COURT.half, 0);
  for (const { x, half: w, spring: from, crown: to } of ARCHES) {
    wall.lineTo(x - w, 0);
    for (const p of archPoints(w, from, to, 10).reverse()) wall.lineTo(x + p.x, p.y);
    wall.lineTo(x + w, 0);
  }
  wall.lineTo(COURT.half, 0);
  wall.lineTo(COURT.half, GALLERY);
  wall.lineTo(-COURT.half, GALLERY);
  court.add(m.tadelakt, extrude(wall, 0.34), 0, 0, arcade - 0.34);
  for (const { x, half: w, spring: from, crown: to } of ARCHES) {
    const trim = new THREE.Shape();
    const outer = archPoints(w + 0.16, from, to + 0.19, 10);
    const inner = archPoints(w, from, to, 10);
    outer.forEach((p, i) => trim[i ? 'lineTo' : 'moveTo'](p.x, p.y));
    for (const p of [...inner].reverse()) trim.lineTo(p.x, p.y);
    court.add(m.stucco, extrude(trim, 0.06), x, 0, arcade);
    for (const side of [-1, 1]) {
      court.cyl(m.trim, 0.085, 0.085, from - 0.35, x + side * (w + 0.02), 0.15, arcade + 0.06, sides);
      court.box(m.trim, 0.26, 0.15, 0.26, x + side * (w + 0.02), 0, arcade + 0.06, 0.03);
      court.box(m.stucco, 0.3, 0.22, 0.28, x + side * (w + 0.02), from - 0.2, arcade + 0.04, 0.03);
    }
  }
  // Behind it: a lit niche, a low table and a bench with cushions.
  const niche = new THREE.Shape();
  niche.moveTo(-0.5, 0);
  for (const p of archPoints(0.5, 1.1, 1.75, 8).reverse()) niche.lineTo(p.x, p.y);
  niche.lineTo(0.5, 0);
  court.add(m.glow, extrude(niche, 0.04), 0.35, 0.55, back + 0.08);
  for (let i = -3; i <= 3; i++) court.box(m.darkWood, 0.03, 1.7, 0.03, 0.35 + i * 0.13, 0.55, back + 0.14);
  court.box(m.cedar, 3.4, 0.4, 0.7, 0, 0, back + 0.55, 0.05);
  for (const [x, material] of [[-1.25, m.towelRed], [-0.45, m.towelBlue], [1.2, m.towel]] as const) court.box(material, 0.6, 0.42, 0.22, x, 0.4, back + 0.36, 0.09);
  court.cyl(m.brass, 0.34, 0.34, 0.03, -0.75, 0.48, back + 1.35, sides + 4);
  court.cyl(m.darkWood, 0.05, 0.16, 0.48, -0.75, 0, back + 1.35, sides);

  // The pool between its edges.
  const poolZ = (POOL.z0 + POOL.z1) / 2;
  const long = POOL.z0 - POOL.z1;
  court.box(m.pool, POOL.half * 2, 0.03, long, 0, 0.06, poolZ);
  for (const x of [-1, 1]) court.box(m.trim, 0.2, 0.14, long + 0.4, x * (POOL.half + 0.1), 0.02, poolZ, 0.04);
  for (const z of [POOL.z0 + 0.1, POOL.z1 - 0.1]) court.box(m.trim, POOL.half * 2 + 0.4, 0.14, 0.2, 0, 0.02, z, 0.04);

  // The gallery over the arcade, its wrought-iron rail and the towels hung over it.
  court.box(m.cedar, COURT.half * 2, 0.16, 0.8, 0, GALLERY, arcade + 0.06, 0.03);
  const rail = arcade + 0.42;
  const top = GALLERY + 0.98;
  for (const y of [GALLERY + 0.24, top]) court.rod(m.iron, 0.028, [-COURT.half, y, rail], [COURT.half, y, rail], 6);
  for (let x = -COURT.half + 0.15; x < COURT.half; x += 0.26) {
    court.rod(m.iron, 0.014, [x, GALLERY + 0.16, rail], [x, top, rail], 4);
    court.add(m.iron, new THREE.TorusGeometry(0.085, 0.011, 4, 10), x + 0.13, GALLERY + 0.62, rail);
  }
  for (const [x, material, drop] of [[-1.15, m.towelRed, 0.9], [0.15, m.towel, 1.05], [1.3, m.towelBlue, 0.95]] as const) {
    for (const [dz, fall] of [[0.06, drop], [-0.06, drop * 0.55]] as const) {
      const cloth = new THREE.PlaneGeometry(0.72, fall, 10, 6);
      const at = cloth.getAttribute('position');
      for (let i = 0; i < at.count; i++) at.setZ(i, Math.sin(at.getX(i) * 17 + x) * 0.04 * (0.5 - at.getY(i) / fall));
      cloth.computeVertexNormals();
      court.add(material, cloth, x, top + 0.05 - fall / 2, rail + dz);
    }
    court.cyl(material, 0.065, 0.065, 0.72, x + 0.36, top + 0.01, rail, 10, new THREE.Euler(0, 0, Math.PI / 2));
  }
  // Doors of the rooms upstairs, one with its light on.
  for (const x of [-1.7, 0, 1.7]) {
    const door = new THREE.Shape();
    door.moveTo(-0.42, 0);
    for (const p of archPoints(0.42, 1.25, 1.75, 8).reverse()) door.lineTo(p.x, p.y);
    door.lineTo(0.42, 0);
    court.add(x === 0 ? m.glow : m.darkWood, extrude(door, 0.05), x, GALLERY + 0.16, back + 0.08);
  }
  // The one lantern, hung from a chain before the middle arch.
  const hanging = kit;
  const [lx, ly, lz] = [0.42, 2.25, arcade + 0.9];
  hanging.rod(m.iron, 0.012, [lx, ly + 0.66, lz], [lx, 5.2, lz]);
  hanging.cyl(m.brass, 0.03, 0.2, 0.22, lx, ly + 0.44, lz, 6);
  hanging.cyl(m.glow, 0.18, 0.13, 0.38, lx, ly + 0.06, lz, 6);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    hanging.rod(m.brass, 0.01, [lx + Math.cos(a) * 0.19, ly + 0.45, lz + Math.sin(a) * 0.19], [lx + Math.cos(a) * 0.14, ly + 0.05, lz + Math.sin(a) * 0.14], 4);
  }
  hanging.cyl(m.brass, 0.14, 0.04, 0.14, lx, ly - 0.08, lz, 6);
  hanging.ball(m.brass, 0.04, lx, ly - 0.12, lz);
  kit.flush(group);

  // What the light does: a warm halo at the lantern, and the pool's blue moving over the floor and the walls.
  const shine = (name: string, paint: Paint, colour: number, opacity: number, repeat = true) => {
    const map = painted(128, ++seed, paint, repeat);
    if (map) textures.push(map);
    const material = new THREE.MeshBasicMaterial({ map, color: colour, transparent: true, opacity: map ? opacity : 0, blending: THREE.AdditiveBlending, depthWrite: false });
    material.name = name;
    materials.push(material);
    return material;
  };
  const owned: THREE.BufferGeometry[] = [];
  const lay = (target: THREE.Group, material: THREE.Material, w: number, h: number, x: number, y: number, z: number, turn: THREE.Euler, tile: number) => {
    const geometry = new THREE.PlaneGeometry(w, h);
    const uv = geometry.getAttribute('uv');
    if (tile) for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / tile, (uv.getY(i) * h) / tile);
    owned.push(geometry);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.rotation.copy(turn);
    mesh.renderOrder = 2;
    target.add(mesh);
    return mesh;
  };
  const poolLight = new THREE.Group();
  poolLight.name = 'pool-light';
  const waves = [shine('ripple', caustic, 0x3fd8ff, 0.75), shine('ripple2', caustic, 0x57b8ff, 0.55)];
  for (const [i, ripple] of waves.entries()) {
    const sheets = new THREE.Group();
    for (const side of [-1, 1]) lay(sheets, ripple, COURT.deep - BEYOND, 2.6, side * (COURT.half - 0.14 - i * 0.004), 1.3, (arcade - WALL) / 2, new THREE.Euler(0, -side * Math.PI / 2, 0), 2.1);
    lay(sheets, ripple, COURT.half * 2, 2.2, 0, 1.1, back + 0.17 + i * 0.004, new THREE.Euler(), 2.1);
    lay(sheets, ripple, POOL.half * 2, long, 0, 0.082 + i * 0.002, poolZ, new THREE.Euler(-Math.PI / 2, 0, 0), 1.5);
    const parts = sheets.children.map((child) => {
      const mesh = child as THREE.Mesh;
      mesh.updateMatrix();
      return mesh.geometry.applyMatrix4(mesh.matrix);
    });
    const one = mergeGeometries(parts);
    owned.push(one);
    const mesh = new THREE.Mesh(one, ripple);
    mesh.renderOrder = 2;
    poolLight.add(mesh);
  }
  group.add(poolLight);
  const halo = shine('halo', glowSpot, 0xffa850, 0.75, false);
  lay(group, halo, 1.7, 1.7, lx, ly + 0.25, lz + 0.22, new THREE.Euler(), 0).name = 'court-lantern';
  lay(group, shine('pool-glow', glowSpot, 0x1aa6d8, 0.2, false), POOL.half * 2 + 2, long + 2, 0, 0.17, poolZ, new THREE.Euler(-Math.PI / 2, 0, 0), 0);

  const plants = new THREE.Group();
  const stand = (key: string, x: number, y: number, z: number, fit: FitSize, yaw: number) => {
    const model = hasModel(key) ? instantiate(key) : null;
    if (!model) return;
    const root = fitted(model, fit, yaw);
    root.position.set(x, y, z);
    plants.add(shadowed(root));
  };
  stand('wed.banana', -1.75, 0.05, -3.9, { y: 3.3 }, 0.7);
  stand('wed.banana', 1.85, 0.05, -6.3, { y: 2.3 }, 2.6);
  for (const side of [-1, 1]) stand('decor.tree.olive', side * 3.5, 0.58, 0.55, { y: 1.9 }, side * 1.3);

  group.add(plants);
  mergeStatic(group, [plants]);

  group.position.set(JAM_DOOR.x, JAM_DOOR.y, JAM_DOOR.z);
  group.rotation.y = -Math.PI / 2;
  return {
    group,
    update(now) {
      waves.forEach((wave, i) => wave.map?.offset.set((now * (i ? -0.045 : 0.06)) % 1, (Math.sin(now * (i ? 0.7 : 0.9)) * 0.06)));
      halo.opacity = halo.map ? 0.72 + 0.05 * Math.sin(now * 7) * Math.sin(now * 3.1) : 0;
    },
    dispose() {
      // The models' geometry and materials are shared; only what was made here is freed.
      group.traverse((object) => {
        if (object instanceof THREE.Mesh && object.name.startsWith('villa-')) object.geometry.dispose();
      });
      for (const geometry of owned) geometry.dispose();
      for (const material of materials) material.dispose();
      for (const texture of textures) texture.dispose();
      group.removeFromParent();
    },
  };
}
