import { JAM_DOOR, JAM_RIAD } from '@lodgy/shared';
import * as THREE from 'three';
import { fitted, hasModel, instantiate, shadowed, type FitSize } from './models';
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
const COURT = { half: 4.2, deep: 6 };
const LEAF_OPEN = 1.25;

export interface RiadFront {
  group: THREE.Group;
  dispose(): void;
}

// Polished lime plaster: soft clouds of a warm sand pink.
const plaster: Paint = (c, s, r) => {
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
const stucco: Paint = (c, s) => {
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
const cedar: Paint = (c, s, r) => {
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
const zellige: Paint = (c, s) => {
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

// The door's arch from its right foot over the crown to its left foot, pointed and drawn in at the springing.
function archPoints(half: number, spring: number, crown: number, steps = 14): THREE.Vector2[] {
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
    glow: make('riad-glow', 0xffe2a8, { emissive: 0xffb050, emissiveIntensity: 1.4, noShadow: true }),
    pool: make('riad-pool', 0x2fd0e0, { emissive: 0x17a8d8, emissiveIntensity: 0.95, roughness: 0.05, noShadow: true }),
    blueWall: make('riad-blueWall', 0x2e6a86, { emissive: 0x0a4a70, emissiveIntensity: 0.55, noShadow: true }),
    floor: make('riad-floor', 0xcdb79a, { map: picture(zellige, size / 2), color: 0x9fb4bc, roughness: 0.2, tile: 1.6 }),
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

  kit.flush(group);

  // The courtyard seen through the door: a lit pool, a banana tree, towels over a gallery's rail.
  const court = new Kit(lite);
  const back = -WALL - COURT.deep;
  court.box(m.floor, COURT.half * 2, 0.05, COURT.deep, 0, 0, -WALL - COURT.deep / 2);
  for (const side of [-1, 1]) court.box(m.wall, 0.15, 5.6, COURT.deep, side * COURT.half, 0, -WALL - COURT.deep / 2);
  court.box(m.blueWall, COURT.half * 2, 5.6, 0.15, 0, 0, back);
  // Arches in the far wall, lit from inside.
  for (const x of [-2.7, 0, 2.7]) {
    const niche = new THREE.Shape();
    niche.moveTo(-0.75, 0);
    for (const p of archPoints(0.75, 1.6, 2.5, 8).reverse()) niche.lineTo(p.x, p.y);
    niche.lineTo(0.75, 0);
    court.add(x === 0 ? m.glow : m.darkWood, extrude(niche, 0.05), x, 0.05, back + 0.07);
    court.add(m.trim, new THREE.TorusGeometry(0.8, 0.05, 4, 14, Math.PI), x, 1.65, back + 0.12);
  }
  // The pool between its edges.
  court.box(m.pool, 3.0, 0.03, 2.8, 0, 0.06, -3);
  for (const x of [-1.6, 1.6]) court.box(m.trim, 0.2, 0.14, 3.2, x, 0.02, -3, 0.04);
  for (const z of [-1.5, -4.5]) court.box(m.trim, 3.8, 0.14, 0.2, 0, 0.02, z, 0.04);
  // The gallery and its rail of turned wood, with the towels hung over it.
  court.box(m.cedar, COURT.half * 2, 0.18, 1.1, 0, 3.0, back + 0.6, 0.03);
  const rail = back + 1.15;
  court.box(m.cedar, COURT.half * 2, 0.09, 0.09, 0, 4.05, rail, 0.02);
  for (let x = -COURT.half + 0.2; x < COURT.half; x += 0.24) court.cyl(m.darkWood, 0.028, 0.038, 0.87, x, 3.18, rail, 6);
  for (const [x, material, long] of [[-1.25, m.towelRed, 1.3], [0.1, m.towel, 1.55], [1.35, m.towelBlue, 1.4]] as const) {
    for (const [dz, drop] of [[0.075, long], [-0.075, long * 0.55]] as const) {
      const cloth = new THREE.PlaneGeometry(0.8, drop, 10, 6);
      const at = cloth.getAttribute('position');
      for (let i = 0; i < at.count; i++) at.setZ(i, Math.sin(at.getX(i) * 17 + x) * 0.035 * (0.5 - at.getY(i) / drop));
      cloth.computeVertexNormals();
      court.add(material, cloth, x, 4.14 - drop / 2, rail + dz);
    }
    court.cyl(material, 0.075, 0.075, 0.8, x + 0.4, 4.11, rail, 10, new THREE.Euler(0, 0, Math.PI / 2));
  }
  // A second rail low by the pool, with one more towel, in sight from the street.
  court.rod(m.brass, 0.025, [1.25, 1.05, -1.3], [1.25, 1.05, -2.9], 6);
  for (const z of [-1.3, -2.9]) court.rod(m.brass, 0.025, [1.25, 0.05, z], [1.25, 1.05, z], 6);
  const hung = new THREE.PlaneGeometry(0.9, 0.75, 10, 5);
  const fold = hung.getAttribute('position');
  for (let i = 0; i < fold.count; i++) fold.setZ(i, Math.sin(fold.getX(i) * 15) * 0.04 * (0.5 - fold.getY(i)));
  hung.computeVertexNormals();
  court.add(m.towelBlue, hung, 1.23, 0.7, -2.1, new THREE.Euler(0, -Math.PI / 2, 0));
  court.flush(group);

  const plants = new THREE.Group();
  const stand = (key: string, x: number, y: number, z: number, fit: FitSize, yaw: number) => {
    const model = hasModel(key) ? instantiate(key) : null;
    if (!model) return;
    const root = fitted(model, fit, yaw);
    root.position.set(x, y, z);
    plants.add(shadowed(root));
  };
  stand('wed.banana', -1.35, 0.05, -2.4, { y: 2.9 }, 0.7);
  for (const side of [-1, 1]) stand('decor.tree.olive', side * 3.5, 0.58, 0.55, { y: 1.9 }, side * 1.3);

  group.add(plants);
  mergeStatic(group, [plants]);

  group.position.set(JAM_DOOR.x, JAM_DOOR.y, JAM_DOOR.z);
  group.rotation.y = -Math.PI / 2;
  return {
    group,
    dispose() {
      // The models' geometry and materials are shared; only what was made here is freed.
      group.traverse((object) => {
        if (object instanceof THREE.Mesh && object.name.startsWith('villa-')) object.geometry.dispose();
      });
      for (const material of materials) material.dispose();
      for (const texture of textures) texture.dispose();
      group.removeFromParent();
    },
  };
}
