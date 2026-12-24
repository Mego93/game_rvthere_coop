import {
  RIAD_BOUNDS, RIAD_DOOR, RIAD_HEIGHTS, RIAD_POOL, RIAD_SOLIDS, RIAD_TABLES, RIAD_TABLE_SIZE,
  SONG_SECONDS, riadFloorAt, type CharacterId, type MassageView, type SongMove,
} from '@lodgy/shared';
import * as THREE from 'three';
import type { Look } from './conditions';
import { mergeStatic } from './mergeStatic';
import { fitted, hasModel, instantiate, type FitSize } from './models';
import { archPoints, caustic, cedar, glowSpot, plaster, stucco, zellige } from './riadFront';
import { masseurSide } from './riadActing';
import { createRiadPeople, type RiadFriend } from './riadPeople';
import { Kit, painted, seeded, type Paint } from './villaKit';

export type { RiadFriend } from './riadPeople';
export { LANE_COLOURS } from './riadActing';

export interface RiadView {
  camera: THREE.Camera;
  seconds: number;
  now: number;
  massage: MassageView | null;
  // The song and the s of it gone by on this screen; null outside the song.
  song: readonly SongMove[];
  songTime: number | null;
  friends: readonly RiadFriend[];
}

export interface RiadScene {
  group: THREE.Group;
  update(view: RiadView): void;
  yell(id: CharacterId, now: number): void;
  coldWater(id: CharacterId, now: number): void;
  calm(now: number): void;
  dispose(): void;
}

export const BREATH = { from: 175, to: 190 } as const;
const GOLD_SECONDS = 2.4;
const FLICKER_SECONDS = 0.9;

// From beside the friend's own table, so that his back and the hands on it stand in the upper half, clear of the lanes.
export function massageCamera(table: number): { position: THREE.Vector3; target: THREE.Vector3; fov: number } {
  const at = RIAD_TABLES[table]!;
  const side = -masseurSide(at.x);
  return {
    position: new THREE.Vector3(at.x + side * 1.28, at.y + 1.62, at.z - 0.95),
    target: new THREE.Vector3(at.x - side * 0.3, at.y + 0.66, at.z - 0.02),
    fov: 62,
  };
}

// Indoors: the place brings its own light, and the rain stays on the glass.
export function riadLook(look: Look): Look {
  return {
    ...look, sky: 0x1b2236, sunColour: 0xffe2c0, sunIntensity: 0.12, ambient: 0.25, environmentIntensity: 0.18, backgroundIntensity: 0.1, hdriBackground: false, exposure: 1, rain: false, headlights: false, playerLights: false,
    fog: { colour: 0x1b1520, near: 40, far: 120 },
  };
}

const painting: Paint = (c, s, r) => {
  const inks = ['#d8542e', '#f0b429', '#1f6f8b', '#2a9d68', '#7a2e8e', '#f4e3c1', '#16324f'];
  c.fillStyle = inks[Math.floor(r() * inks.length)]!;
  c.fillRect(0, 0, s, s);
  for (let i = 0; i < 16; i++) {
    c.fillStyle = inks[Math.floor(r() * inks.length)]!;
    c.beginPath();
    if (i % 3 === 0) c.arc(r() * s, r() * s, s * (0.06 + r() * 0.2), 0, Math.PI * (1 + r()));
    else if (i % 3 === 1) c.rect(r() * s, r() * s, s * (0.05 + r() * 0.3), s * (0.05 + r() * 0.3));
    else {
      c.moveTo(r() * s, r() * s);
      c.lineTo(r() * s, r() * s);
      c.lineTo(r() * s, r() * s);
    }
    c.fill();
  }
};

// A knotted rug: a deep red field, bordered, with diamonds down the middle.
const carpet: Paint = (c, s, r) => {
  const inks = ['#8c2f26', '#1f3a6e', '#d9a441', '#efe0bd'];
  c.fillStyle = inks[0]!;
  c.fillRect(0, 0, s, s);
  for (const [inset, ink, wide] of [[0.04, 1, 0.07], [0.13, 2, 0.02], [0.17, 3, 0.012]] as const) {
    c.strokeStyle = inks[ink]!;
    c.lineWidth = s * wide;
    c.strokeRect(s * inset, s * inset, s * (1 - 2 * inset), s * (1 - 2 * inset));
  }
  for (let j = 0; j < 4; j++) {
    for (const [reach, ink] of [[0.13, 1], [0.09, 2], [0.045, 0]] as const) {
      const y = s * (0.27 + j * 0.155);
      c.fillStyle = inks[ink]!;
      c.beginPath();
      c.moveTo(s / 2, y - s * reach * 0.62);
      c.lineTo(s / 2 + s * reach * 1.5, y);
      c.lineTo(s / 2, y + s * reach * 0.62);
      c.lineTo(s / 2 - s * reach * 1.5, y);
      c.fill();
    }
  }
  for (let i = 0; i < 2200; i++) {
    c.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.14)' : 'rgba(255,230,190,0.1)';
    c.fillRect(r() * s, r() * s, 2, 2);
  }
};

// Rain seen from below on a glass roof: rings and runs.
const raindrops: Paint = (c, s, r) => {
  c.clearRect(0, 0, s, s);
  c.strokeStyle = 'rgba(225,240,255,0.55)';
  for (let i = 0; i < 90; i++) {
    const [x, y] = [r() * s, r() * s];
    c.lineWidth = 1 + r();
    c.beginPath();
    if (i % 3) c.ellipse(x, y, 2 + r() * 6, 2 + r() * 6, 0, 0, Math.PI * 2);
    else {
      c.moveTo(x, y);
      c.lineTo(x + r() * 4 - 2, y + 10 + r() * 24);
    }
    c.stroke();
  }
};

export function createRiadScene(opts: { lite: boolean }): RiadScene {
  const { lite } = opts;
  const group = new THREE.Group();
  group.name = 'riad';
  const size = lite ? 256 : 512;
  const textures: THREE.Texture[] = [];
  const materials: THREE.Material[] = [];
  const geometries: THREE.BufferGeometry[] = [];
  let seed = 70;
  const picture = (paint: Paint, s = size, repeat = true) => {
    const texture = painted(s, ++seed, paint, repeat);
    if (texture) textures.push(texture);
    return texture;
  };
  const make = (name: string, colour: number, more: THREE.MeshStandardMaterialParameters & { tile?: number } = {}) => {
    const { tile, ...params } = more;
    if (params.map === null) delete params.map;
    const material = new THREE.MeshStandardMaterial({ color: params.map ? 0xffffff : colour, roughness: 0.85, ...params });
    material.name = name;
    if (tile && params.map) material.userData.tile = tile;
    material.userData.noShadow = true;
    materials.push(material);
    return material;
  };
  const m = {
    wall: make('riad-wall', 0xd9a184, { map: picture(plaster), roughness: 0.35, tile: 4, emissive: 0x2a140c }),
    trim: make('riad-trim', 0xf0dcc4, { emissive: 0x2a2014 }),
    stucco: make('riad-stucco', 0xe8d8bc, { map: picture(stucco), tile: 1.2, emissive: 0x2a2014 }),
    zellige: make('riad-zellige', 0x3a6a7a, { map: picture(zellige, size / 2), roughness: 0.2, tile: 0.8 }),
    floor: make('riad-floor', 0x9a8578, { map: picture(plaster), color: 0x9d8476, roughness: 0.22, metalness: 0.1, tile: 3 }),
    cedar: make('riad-cedar', 0x7a3f1f, { map: picture(cedar), roughness: 0.5, tile: 1.1 }),
    darkWood: make('riad-darkWood', 0x3c1f10, { roughness: 0.55 }),
    iron: make('riad-iron', 0x14110f, { roughness: 0.45, metalness: 0.6 }),
    brass: make('riad-brass', 0xd1a552, { roughness: 0.3, metalness: 0.85, emissive: 0x2a1c06 }),
    leather: make('riad-leather', 0x1d5960, { roughness: 0.55, emissive: 0x041416 }),
    water: make('riad-water', 0x2a86c8, { roughness: 0.08, emissive: 0x0a3a66 }),
    petal: make('riad-petal', 0xd23a5a, { roughness: 0.8, emissive: 0x300814, side: THREE.DoubleSide }),
    amberOil: make('riad-oil', 0xd8901c, { roughness: 0.15, metalness: 0.3, emissive: 0x3a2000 }),
    greenOil: make('riad-oil-green', 0x4a7a2a, { roughness: 0.15, metalness: 0.3, emissive: 0x102000 }),
    silver: make('riad-silver', 0xd8dce0, { roughness: 0.18, metalness: 0.9 }),
    velvet: make('riad-velvet', 0x1d3f9e, { roughness: 1, emissive: 0x050c26 }),
    white: make('riad-white', 0xf2ede2, { roughness: 1 }),
    stripe: make('riad-stripe', 0xc8452e, { roughness: 1 }),
    towel: make('riad-towel', 0xf4efe6, { roughness: 1, side: THREE.DoubleSide, emissive: 0x1a1810 }),
    leaf: make('riad-leaf', 0x3f7a3a, { roughness: 0.8, side: THREE.DoubleSide }),
    clay: make('riad-clay', 0xa8552f),
    orange: make('riad-orange', 0xf08a1c, { emissive: 0x2a1400 }),
    glow: make('riad-glow', 0xffe2a8, { emissive: 0xffb050, emissiveIntensity: 1.5 }),
    niche: make('riad-niche', 0x35a9b0, { map: picture(zellige, size / 2), emissive: 0x2a8088, emissiveIntensity: 0.8, tile: 0.5 }),
    pool: make('riad-pool', 0x0a52a0, { emissive: 0x0b50c8, emissiveIntensity: 1, roughness: 0.05 }),
  };
  const kit = new Kit(lite);
  const sides = lite ? 8 : 14;
  const { x0, x1, z0, z1 } = RIAD_BOUNDS;
  const { walls: H, gallery: G } = RIAD_HEIGHTS;
  const [wide, deep] = [x1 - x0, z1 - z0];
  const P = RIAD_POOL;

  // The floor round the pool, and the pool sunk into it.
  for (const [ax, bx, az, bz] of [[x0, x1, z0, P.z0], [x0, x1, P.z1, z1], [x0, P.x0, P.z0, P.z1], [P.x1, x1, P.z0, P.z1]] as const) kit.box(m.floor, bx - ax, 0.3, bz - az, (ax + bx) / 2, -0.3, (az + bz) / 2);
  kit.box(m.pool, P.x1 - P.x0, 0.05, P.z1 - P.z0, 0, -0.3, 0);
  for (const [w, d, x, z] of [[P.x1 - P.x0 + 0.5, 0.25, 0, P.z0 - 0.12], [P.x1 - P.x0 + 0.5, 0.25, 0, P.z1 + 0.12], [0.25, P.z1 - P.z0, P.x0 - 0.12, 0], [0.25, P.z1 - P.z0, P.x1 + 0.12, 0]] as const) kit.box(m.zellige, w, 0.08, d, x, -0.02, z, 0.03);

  // The four walls, each drawn along its own run: a run goes left to right as seen from inside.
  const runs = [
    { x: 0, z: z0, yaw: 0, long: wide },
    { x: 0, z: z1, yaw: Math.PI, long: wide },
    { x: x0, z: 0, yaw: Math.PI / 2, long: deep },
    { x: x1, z: 0, yaw: -Math.PI / 2, long: deep },
  ];
  const arch = (material: THREE.Material, half: number, spring: number, crown: number, x: number, y: number, out: number) => {
    const shape = new THREE.Shape();
    shape.moveTo(-half, 0);
    for (const p of archPoints(half, spring, crown, 9).reverse()) shape.lineTo(p.x, p.y);
    shape.lineTo(half, 0);
    kit.add(material, new THREE.ExtrudeGeometry(shape, { depth: 0.04, bevelEnabled: false }), x, y, out);
  };
  const band = (half: number, spring: number, crown: number, x: number, y: number, out: number) => {
    const shape = new THREE.Shape();
    const outer = archPoints(half + 0.16, spring, crown + 0.2, 9);
    outer.forEach((p, i) => shape[i ? 'lineTo' : 'moveTo'](p.x, p.y));
    for (const p of archPoints(half, spring, crown, 9).reverse()) shape.lineTo(p.x, p.y);
    kit.add(m.stucco, new THREE.ExtrudeGeometry(shape, { depth: 0.09, bevelEnabled: false }), x, y, out);
  };
  const pictures = [0, 1, 2, 3].map((i) => make(`riad-painting-${i}`, [0xd8542e, 0x1f6f8b, 0xf0b429, 0x2a9d68][i]!, { map: picture(painting, 256, false), emissive: 0x181818 }));
  runs.forEach((run, side) => {
    kit.with(run.x, 0, run.z, run.yaw, () => {
      const L = run.long;
      // Behind everything, the wall itself; downstairs a dado of tiles.
      kit.box(m.wall, L, H, 0.3, 0, 0, -0.16);
      kit.box(m.zellige, L, 0.9, 0.05, 0, 0, 0.02);
      kit.box(m.trim, L, 0.08, 0.1, 0, 0.9, 0.04, 0.02);
      // The gallery: its floor, the arches of the rooms behind, iron railings with towels over them.
      kit.box(m.cedar, L, 0.22, 0.9, 0, G - 0.22, 0.44, 0.03);
      kit.box(m.stucco, L, 0.4, 0.05, 0, G - 0.62, 0.03);
      const bays = Math.round(L / 3.2);
      const bay = L / bays;
      for (let i = 0; i < bays; i++) {
        const x = -L / 2 + (i + 0.5) * bay;
        const lit = (i + side) % 3 === 0;
        arch(lit ? m.glow : m.darkWood, 0.8, 1.7, 2.6, x, G, 0.02);
        band(0.8, 1.7, 2.6, x, G, 0.01);
        for (let k = -2; k <= 2; k++) kit.box(m.cedar, 0.03, 2.1, 0.02, x + k * 0.27, G, 0.08);
        for (const edge of [-bay / 2, bay / 2]) kit.cyl(m.trim, 0.09, 0.11, 2.3, x + edge, G, 0.55, sides);
        band(bay / 2 - 0.2, 2.2, 3, x, G, 0.5);
        if ((i + side) % 2 === 0) {
          const drop = 0.7 + ((i * 7 + side) % 3) * 0.14;
          kit.box(m.towel, 0.72, drop, 0.05, x + 0.3, G + 1.02 - drop, 0.92, 0.02);
          kit.box(m.towel, 0.72, 0.07, 0.16, x + 0.3, G + 0.98, 0.86, 0.02);
        }
      }
      for (const y of [G + 0.14, G + 1]) kit.rod(m.iron, 0.03, [-L / 2, y, 0.86], [L / 2, y, 0.86], 6);
      for (let x = -L / 2 + 0.14; x < L / 2; x += lite ? 0.42 : 0.24) {
        kit.rod(m.iron, 0.014, [x, G, 0.86], [x, G + 1, 0.86], 4);
        if (!lite) kit.add(m.iron, new THREE.TorusGeometry(0.09, 0.012, 4, 10), x + 0.12, G + 0.58, 0.86);
      }
      // Downstairs, tiled niches lit from inside and our own paintings between them.
      const spots = Math.floor(L / 3.4);
      for (let i = 0; i < spots; i++) {
        const x = -L / 2 + ((i + 0.5) * L) / spots;
        if (side === 2 && Math.abs(x) < 2) continue;
        if ((i + side) % 2 === 0) {
          arch(m.niche, 0.42, 0.8, 1.25, x, 1.15, 0.02);
          band(0.42, 0.8, 1.25, x, 1.15, 0.01);
          kit.cyl(m.brass, 0.05, 0.11, 0.3, x, 1.15, 0.14, 8);
          kit.box(m.trim, 1.2, 0.08, 0.22, x, 1.07, 0.1, 0.02);
        } else {
          kit.box(m.darkWood, 1.3, 1.3, 0.05, x, 1.2, 0.03, 0.02);
          kit.add(pictures[(i + side) % pictures.length]!, new THREE.PlaneGeometry(1.14, 1.14), x, 1.85, 0.065);
        }
      }
      // The door from the street.
      if (side === 2) {
        const { width, height } = RIAD_DOOR;
        arch(m.cedar, width / 2, height - 0.7, height, 0, 0, 0.03);
        band(width / 2, height - 0.7, height, 0, 0, 0.02);
        for (let k = 0; k < 5; k++) for (const x of [-0.25, 0.25]) kit.ball(m.brass, 0.035, x, 0.4 + k * 0.45, 0.09);
      }
    });
  });

  // What stands about, on the layout's own places.
  const floorOf = (x: number, z: number) => riadFloorAt(x, z) ?? 0;
  const standing = new THREE.Group();
  group.add(standing);
  const stand = (key: string, x: number, z: number, fit: FitSize, yaw: number): boolean => {
    const model = hasModel(key) ? instantiate(key) : null;
    if (!model) return false;
    const root = fitted(model, fit, yaw);
    root.position.set(x, floorOf(x, z), z);
    root.traverse((object) => (object.castShadow = false));
    standing.add(root);
    return true;
  };
  const rand = seeded(11);
  const lantern = (x: number, y: number, z: number, r: number) => {
    kit.ball(m.glow, r, x, y, z);
    // Pierced brass: the light shows between its ribs and hoops.
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      kit.add(m.brass, new THREE.TorusGeometry(r * 1.03, r * 0.05, 4, 16).rotateY(a), x, y, z);
    }
    for (const h of [-0.6, 0, 0.6]) kit.add(m.brass, new THREE.TorusGeometry(r * 1.03 * Math.sqrt(1 - h * h), r * 0.05, 4, 20).rotateX(Math.PI / 2), x, y + h * r, z);
    kit.cyl(m.brass, r * 0.2, r * 0.45, r * 0.35, x, y + r * 0.9, z, 8);
  };
  RIAD_SOLIDS.forEach((s) => {
    const y = floorOf(s.x, s.z);
    kit.with(s.x, y, s.z, s.yaw, () => {
      if (s.key === 'riad.column') {
        kit.cyl(m.trim, 0.13, 0.15, s.h - 0.45, 0, 0.18, 0, sides);
        kit.box(m.zellige, s.w, 0.18, s.d, 0, 0, 0, 0.03);
        kit.box(m.stucco, s.w * 1.25, 0.28, s.d * 1.25, 0, s.h - 0.28, 0, 0.04);
      } else if (s.key === 'riad.cactus') {
        kit.cyl(m.clay, 0.28, 0.2, 0.4, 0, 0, 0, sides);
        for (const [dx, dz, h] of [[0, 0, s.h], [0.17, 0.05, s.h * 0.62], [-0.15, -0.08, s.h * 0.45]] as const) {
          kit.cyl(m.leaf, 0.085, 0.095, h - 0.35, dx, 0.35, dz, 8);
          kit.ball(m.leaf, 0.085, dx, h, dz);
          for (let k = 0; k < 6; k++) kit.rod(m.leaf, 0.012, [dx + Math.cos(k) * 0.09, 0.4, dz + Math.sin(k) * 0.09], [dx + Math.cos(k) * 0.09, h, dz + Math.sin(k) * 0.09], 3);
        }
      } else if (s.key === 'riad.lantern') {
        kit.cyl(m.brass, 0.1, 0.2, 0.55, 0, 0, 0, 8);
        lantern(0, 0.85, 0, 0.3);
      } else if (s.key === 'riad.towelShelf') {
        for (const x of [-s.w / 2 + 0.05, s.w / 2 - 0.05]) kit.box(m.darkWood, 0.07, s.h, s.d, x, 0, 0);
        for (const h of [0.1, 0.55, 1, s.h - 0.04]) kit.box(m.darkWood, s.w, 0.04, s.d, 0, h, 0);
        for (const h of [0.14, 0.59, 1.04]) for (let i = 0; i < 5; i++) kit.add(i % 3 === 2 ? m.stripe : m.towel, new THREE.CylinderGeometry(0.13, 0.13, s.d * 0.8, 10).rotateX(Math.PI / 2), -s.w / 2 + 0.25 + i * 0.33, h + 0.13, 0);
      } else if (s.key === 'riad.table') {
        const { w, d, h } = RIAD_TABLE_SIZE;
        // Turned legs, a shelf of rolled towels, a deep carved apron studded with brass under a leather top.
        for (const x of [-w / 2 + 0.07, w / 2 - 0.07]) for (const z of [-d / 2 + 0.1, d / 2 - 0.1]) {
          kit.cyl(m.cedar, 0.045, 0.03, h - 0.2, x, 0, z, sides);
          for (const y of [0.12, 0.4]) kit.ball(m.cedar, 0.055, x, y, z, 1, 0.8, 1);
        }
        kit.box(m.cedar, w - 0.1, 0.04, d - 0.3, 0, 0.2, 0, 0.01);
        for (const z of [-0.45, 0, 0.45]) kit.add(m.white, new THREE.CylinderGeometry(0.09, 0.09, w - 0.3, 10).rotateZ(Math.PI / 2), 0, 0.33, z);
        kit.box(m.cedar, w + 0.04, 0.15, d + 0.04, 0, h - 0.23, 0, 0.015);
        for (const x of [-w / 2 - 0.024, w / 2 + 0.024]) {
          for (let z = -d / 2 + 0.1; z <= d / 2 - 0.09; z += 0.2) {
            kit.add(m.darkWood, new THREE.TorusGeometry(0.05, 0.012, 4, 8), x, h - 0.155, z, new THREE.Euler(0, Math.PI / 2, 0));
            kit.ball(m.brass, 0.014, x, h - 0.155, z + 0.1);
          }
        }
        for (const y of [h - 0.23, h - 0.095]) kit.box(m.brass, w + 0.055, 0.012, d + 0.055, 0, y, 0);
        kit.box(m.leather, w - 0.02, 0.085, d - 0.02, 0, h - 0.08, 0, 0.035);
        // The cushion his face rests in, and rolled towels below.
        kit.add(m.towel, new THREE.TorusGeometry(0.12, 0.05, 8, 18).rotateX(Math.PI / 2), 0, h + 0.03, -d / 2 + 0.14);
      } else if (s.key === 'riad.chair') {
        kit.box(m.velvet, 0.55, 0.14, 0.52, 0, 0.32, 0, 0.06);
        kit.box(m.velvet, 0.55, 0.5, 0.12, 0, 0.42, 0.23, 0.06);
        for (const x of [-0.29, 0.29]) kit.box(m.velvet, 0.09, 0.2, 0.46, x, 0.42, 0.02, 0.04);
        for (const x of [-0.22, 0.22]) for (const z of [-0.19, 0.19]) kit.cyl(m.brass, 0.025, 0.015, 0.32, x, 0, z, 6);
      } else if (s.key === 'riad.teaTable') {
        kit.cyl(m.cedar, 0.62, 0.62, 0.06, 0, 0.39, 0, sides + 6);
        kit.cyl(m.darkWood, 0.14, 0.3, 0.39, 0, 0, 0, sides);
        kit.cyl(m.silver, 0.36, 0.36, 0.02, 0, 0.45, 0, sides + 6);
        for (let i = 0; i < 6; i++) kit.cyl(m.silver, 0.035, 0.025, 0.08, Math.cos(i) * 0.25, 0.47, Math.sin(i) * 0.25, 8);
        // The silver teapot.
        kit.add(m.silver, new THREE.LatheGeometry([[0, 0], [0.07, 0], [0.1, 0.05], [0.11, 0.1], [0.06, 0.16], [0.035, 0.2], [0.05, 0.22], [0.012, 0.27], [0, 0.29]].map(([r, h]) => new THREE.Vector2(r, h)), sides), 0, 0.47, 0);
        kit.rod(m.silver, 0.012, [0.09, 0.54, 0], [0.2, 0.67, 0], 6);
        kit.add(m.silver, new THREE.TorusGeometry(0.06, 0.012, 5, 12), -0.11, 0.57, 0);
        kit.cyl(m.niche, 0.17, 0.09, 0.09, 0.05, 0.45, 0.4, sides);
        for (let i = 0; i < 6; i++) kit.ball(m.orange, 0.055, 0.05 + (rand() - 0.5) * 0.18, 0.56 + (i > 3 ? 0.06 : 0), 0.4 + (rand() - 0.5) * 0.18);
      } else if (s.key === 'riad.divan') {
        kit.box(m.cedar, s.w, 0.3, s.d, 0, 0, 0, 0.04);
        kit.box(m.white, s.w - 0.1, 0.18, s.d - 0.1, 0, 0.3, 0, 0.07);
        kit.box(m.white, s.w, 0.4, 0.22, 0, 0.46, s.d / 2 - 0.12, 0.09);
        for (const x of [-0.9, 0, 0.9]) kit.box(m.stripe, 0.5, 0.02, s.d - 0.08, x, 0.485, 0);
        for (const x of [-1.2, 1.2]) kit.box(m.velvet, 0.42, 0.4, 0.2, x, 0.46, s.d / 2 - 0.3, 0.09);
      } else if (s.key === 'riad.sideboard') {
        kit.box(m.cedar, s.w, s.h, s.d, 0, 0, 0, 0.03);
        for (let i = 0; i < 3; i++) kit.cyl(m.silver, 0.05, 0.09, 0.25, -s.w / 2 + 0.4 + i * 0.7, s.h, 0, 10);
      }
    });
    if (s.key === 'riad.bananaTree') stand('wed.banana', s.x, s.z, { y: s.h }, 0.8);
    if (s.key === 'riad.oliveTree') stand('decor.tree.olive', s.x, s.z, { y: s.h }, 2.1);
  });
  // By every table: a rug, a stool with oils, candles and a tray, a bowl of water, and petals on the floor.
  const rug = make('riad-rug', 0x8c2f26, { map: picture(carpet, 256, false), emissive: 0x140604 });
  const flames: [number, number, number][] = [];
  const candle = (x: number, y: number, z: number, high: number) => {
    kit.cyl(m.white, 0.032, 0.036, high, x, y, z, 8);
    kit.ball(m.glow, 0.018, x, y + high + 0.028, z, 0.8, 1.7, 0.8);
    flames.push([x, y + high + 0.04, z]);
  };
  for (const [i, t] of RIAD_TABLES.entries()) {
    const side = masseurSide(t.x);
    kit.add(rug, new THREE.PlaneGeometry(1.75, 2.7).rotateX(-Math.PI / 2), t.x, t.y + 0.006 + i * 0.0004, t.z);
    // The stool by his head, on the masseur's side.
    const [sx, sz] = [t.x + side * 0.72, t.z - 1.02];
    kit.with(sx, t.y, sz, 0, () => {
      for (const x of [-0.13, 0.13]) for (const z of [-0.13, 0.13]) kit.cyl(m.cedar, 0.025, 0.035, 0.5, x, 0, z, 8);
      kit.cyl(m.cedar, 0.23, 0.23, 0.045, 0, 0.5, 0, sides + 4);
      kit.cyl(m.brass, 0.21, 0.21, 0.014, 0, 0.545, 0, sides + 4);
      for (const [dx, dz, material, high] of [[-0.09, -0.06, m.amberOil, 0.17], [0.0, -0.11, m.greenOil, 0.13], [0.09, -0.03, m.amberOil, 0.11]] as const) {
        kit.cyl(material, 0.032, 0.04, high, dx, 0.56, dz, 10);
        kit.cyl(material, 0.012, 0.02, 0.04, dx, 0.56 + high, dz, 8);
        kit.ball(m.brass, 0.017, dx, 0.61 + high, dz);
      }
      kit.cyl(m.niche, 0.07, 0.04, 0.04, 0.02, 0.56, 0.08, 12);
    });
    candle(sx - side * 0.12, t.y + 0.56, sz + 0.11, 0.09);
    // Candles on the floor and a brass bowl of water with petals afloat, on the side the friend sees.
    const [bx, bz] = [t.x - side * 0.68, t.z - 0.55];
    kit.cyl(m.brass, 0.2, 0.12, 0.11, bx, t.y, bz, sides + 4);
    kit.cyl(m.water, 0.178, 0.178, 0.006, bx, t.y + 0.106, bz, sides + 4);
    for (let k = 0; k < 6; k++) kit.ball(m.petal, 0.026, bx + Math.cos(k * 2.3) * 0.1, t.y + 0.116, bz + Math.sin(k * 2.3) * 0.1, 1, 0.25, 0.7);
    candle(bx + 0.02, t.y, bz - 0.3, 0.16);
    candle(bx - side * 0.13, t.y, bz - 0.19, 0.09);
    for (let k = 0; k < (lite ? 16 : 34); k++) {
      const [x, z] = [t.x + (rand() < 0.5 ? -1 : 1) * (0.5 + rand() * 0.45), t.z - 1.25 + rand() * 2.4];
      kit.ball(m.petal, 0.028, x, t.y + 0.012, z, 1, 0.12, 0.65);
    }
  }

  // The banana's purple flower, hung where it can be seen, and the pots of both trees.
  for (const s of RIAD_SOLIDS.filter((s) => s.key === 'riad.bananaTree' || s.key === 'riad.oliveTree')) {
    kit.cyl(m.clay, 0.55, 0.4, 0.55, s.x, 0, s.z, sides);
    if (s.key !== 'riad.bananaTree') continue;
    kit.rod(m.leaf, 0.025, [s.x, 2.5, s.z], [s.x + 0.55, 2.2, s.z + 0.55], 5);
    kit.add(make('riad-flower', 0x7a1f6e, { emissive: 0x2a0626 }), new THREE.ConeGeometry(0.14, 0.42, 10).rotateX(Math.PI), s.x + 0.58, 1.98, s.z + 0.58);
    const fruit = make('riad-fruit', 0xd8c040);
    for (let i = 0; i < 9; i++) kit.ball(fruit, 0.055, s.x + 0.45 + Math.cos(i * 2) * 0.08, 2.18 + (i % 3) * 0.08, s.z + 0.45 + Math.sin(i * 2) * 0.08, 0.6, 1.5, 0.6);
  }
  // Great lanterns on chains from the roof.
  for (const [x, z, y] of [[-6.5, 2.5, 3], [0, 4.2, 3.4], [6.5, 0, 3], [-2.6, -1.2, 4.6], [2.8, 1.4, 5]] as const) {
    kit.rod(m.iron, 0.012, [x, y + 0.45, z], [x, H, z], 4);
    lantern(x, y, z, 0.34);
  }
  // The glass roof's frame.
  for (let x = x0; x <= x1 + 0.01; x += 2.2) kit.box(m.darkWood, 0.1, 0.14, deep, x, H, 0);
  for (let z = z0; z <= z1 + 0.01; z += 2.29) kit.box(m.darkWood, wide, 0.1, 0.09, 0, H + 0.04, z);
  kit.flush(group);
  mergeStatic(group, [standing]).forEach((mesh) => geometries.push(mesh.geometry));

  // The sky through the glass, and the rain running over it.
  const sheet = (w: number, h: number) => {
    const geometry = new THREE.PlaneGeometry(w, h);
    geometries.push(geometry);
    return geometry;
  };
  const skyMaterial = new THREE.MeshBasicMaterial({ color: 0x9fb0c4, side: THREE.DoubleSide, fog: false });
  const rainMap = picture(raindrops, 256);
  rainMap?.repeat.set(6, 4);
  const rainMaterial = new THREE.MeshBasicMaterial({ map: rainMap, transparent: true, opacity: rainMap ? 0.6 : 0, depthWrite: false, side: THREE.DoubleSide, fog: false });
  materials.push(skyMaterial, rainMaterial);
  for (const [name, material, y] of [['riad-sky', skyMaterial, H + 0.2], ['riad-roof-rain', rainMaterial, H + 0.13]] as const) {
    const mesh = new THREE.Mesh(sheet(wide, deep), material);
    mesh.name = name;
    mesh.rotation.x = Math.PI / 2;
    mesh.position.y = y;
    group.add(mesh);
  }

  // The pool's blue, moving over the floor round it, the walls and the ceiling under the gallery.
  const shine = (name: string, paint: Paint, colour: number, opacity: number, repeat: boolean) => {
    const map = picture(paint, 128, repeat);
    const material = new THREE.MeshBasicMaterial({ map, color: colour, transparent: true, opacity: map ? opacity : 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    material.name = name;
    materials.push(material);
    return material;
  };
  const lay = (material: THREE.Material, w: number, h: number, x: number, y: number, z: number, turnX: number, turnY: number, tile: number) => {
    const geometry = sheet(w, h);
    const uv = geometry.getAttribute('uv');
    if (tile) for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / tile, (uv.getY(i) * h) / tile);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.rotation.order = 'YXZ';
    mesh.rotation.set(turnX, turnY, 0);
    mesh.position.set(x, y, z);
    mesh.renderOrder = 2;
    group.add(mesh);
    return mesh;
  };
  const ripple = shine('riad-ripple', caustic, 0x2f8bff, 0.42, true);
  lay(ripple, P.x1 - P.x0, P.z1 - P.z0, 0, -0.23, 0, -Math.PI / 2, 0, 1.6);
  const wash = shine('riad-wash', caustic, 0x2456ff, 0.2, true);
  lay(wash, deep - 1, 2.6, x0 + 0.12, 1.5, 0, 0, Math.PI / 2, 3);
  lay(wash, deep - 1, 2.6, x1 - 0.12, 1.5, 0, 0, -Math.PI / 2, 3);
  lay(wash, wide - 1, 2.6, 0, 1.5, z0 + 0.12, 0, 0, 3);
  lay(wash, wide - 1, 2.6, 0, 1.5, z1 - 0.12, 0, Math.PI, 3);
  const halo = shine('riad-pool-glow', glowSpot, 0x1a5cff, 0.45, false);
  lay(halo, P.x1 - P.x0 + 5, P.z1 - P.z0 + 4.4, 0, 0.02, 0, -Math.PI / 2, 0, 0);
  const warm = shine('riad-lamp-glow', glowSpot, 0xff9a40, 0.3, false);
  for (const s of RIAD_SOLIDS.filter((s) => s.key === 'riad.lantern')) lay(warm, 2.6, 2.6, s.x, 0.025, s.z, -Math.PI / 2, 0, 0);
  const flame = shine('riad-flames', glowSpot, 0xff9c3a, 0.5, false);
  // One draw for every candle's glow.
  const halos = new THREE.PointsMaterial({ map: flame.map, color: 0xff9c3a, size: 0.22, transparent: true, opacity: flame.map ? 0.55 : 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const haloShape = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(flames.flat(), 3));
  materials.push(halos);
  geometries.push(haloShape);
  group.add(new THREE.Points(haloShape, halos));
  const gold = shine('riad-gold', glowSpot, 0xffc24a, 0, false);
  const golden = lay(gold, wide, deep, 0, 1.6, 0, -Math.PI / 2, 0, 0);
  golden.name = 'calm-gold';
  golden.visible = false;

  const lights = {
    sky: new THREE.HemisphereLight(0xffdcae, 0x2c3f8a, 1.25),
    pool: new THREE.PointLight(0x2f6bff, 14, 11, 1.6),
    west: new THREE.PointLight(0xffb45a, 14, 12, 1.6),
    east: new THREE.PointLight(0xffb45a, 14, 12, 1.6),
  };
  lights.pool.position.set(0, 0.5, 0);
  lights.west.position.set(-5, 3, 0.5);
  lights.east.position.set(5, 3, 0.5);
  group.add(...Object.values(lights));

  const people = createRiadPeople();
  group.add(people.group);

  const day = new THREE.Color(0x9fb0c4);
  const night = new THREE.Color(0x0d1526);
  const amber = new THREE.Color(0xffdcae);
  const goldLight = new THREE.Color(0xffb020);
  let calmAt = -Infinity;
  let flickerAt = -Infinity;

  return {
    group,
    update(view) {
      const { now, massage, songTime } = view;
      const time = massage?.part === 'tea' ? SONG_SECONDS : (songTime ?? 0);
      // Outside it gets dark during the song.
      skyMaterial.color.copy(day).lerp(night, Math.min(1, time / SONG_SECONDS));
      rainMap?.offset.set((now * 0.013) % 1, (now * 0.09) % 1);
      ripple.map?.offset.set((now * 0.05) % 1, (now * 0.031) % 1);
      wash.map?.offset.set((now * 0.018) % 1, Math.sin(now * 0.5) * 0.07);
      // In the breath the light softens.
      const soft = songTime === null ? 0 : THREE.MathUtils.smoothstep(songTime, BREATH.from - 1, BREATH.from + 3) - THREE.MathUtils.smoothstep(songTime, BREATH.to - 2, BREATH.to + 1);
      const since = now - calmAt;
      const calm = since < GOLD_SECONDS ? Math.sin((since / GOLD_SECONDS) * Math.PI) : 0;
      const flicker = now - flickerAt < FLICKER_SECONDS ? 0.45 + 0.55 * Math.abs(Math.sin((now - flickerAt) * 23)) : 1;
      lights.sky.color.copy(amber).lerp(goldLight, calm);
      lights.sky.intensity = (1.25 + calm * 0.7) * (1 - soft * 0.6);
      lights.west.intensity = lights.east.intensity = (14 + calm * 10) * (1 - soft * 0.75);
      lights.pool.intensity = 14 * flicker;
      halo.opacity = halo.map ? 0.45 * flicker : 0;
      golden.visible = calm > 0;
      gold.opacity = gold.map ? calm * 0.45 : 0;
      people.update({ seconds: view.seconds, now, friends: view.friends, song: view.song, songTime });
    },
    yell(id, now) {
      people.yell(id, now);
      flickerAt = now;
    },
    coldWater(id, now) {
      people.coldWater(id, now);
    },
    calm(now) {
      calmAt = now;
    },
    dispose() {
      people.dispose();
      group.traverse((object) => {
        const mesh = object as THREE.Mesh;
        if (mesh.isMesh && mesh.name.startsWith('villa-')) mesh.geometry.dispose();
      });
      for (const thing of [...geometries, ...materials, ...textures]) thing.dispose();
      group.removeFromParent();
    },
  };
}
