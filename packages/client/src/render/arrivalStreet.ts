import { ARRIVAL_STREET, ROAD_SIGN_AT, ROAD_SIGN_WIDTH, type Box, type BuiltCourse, type StreetItem, type StreetKind } from '@lodgy/shared';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { groundYAt, type PropPlacement } from './dressMap';
import type { ModelKey } from './modelManifest';
import { CAR_PAINTS, gardenHedges, gardenShrubs } from './arrivalYards';
import { textSignTexture } from './signTexture';

// The street outside the terminal, drawn from the shared list: a model for what the game has one of, and painted shapes built here for the rest.

export interface StreetModel {
  key: ModelKey;
  // Added to the item's turn to lay the model along the item's width.
  turn: number;
  scale: number;
  // Where the model's middle is from its origin, along its own x and z, before scaling.
  off?: readonly [number, number];
  // A further stretch of the model's own axes, for a thing whose shape may give.
  stretch?: readonly [number, number, number];
}

const QUARTER = Math.PI / 2;
const model = (key: ModelKey, turn = 0, scale = 1, more: Pick<StreetModel, 'off' | 'stretch'> = {}): StreetModel => ({ key, turn, scale, ...more });

export const STREET_MODELS: Partial<Record<StreetKind, StreetModel>> = {
  bollard: model('airport.bollard'),
  palm: model('airport.palmTall'),
  hedge: model('airport.hedge', 0, 0.8, { stretch: [1, 1.3, 1.39] }),
  fountain: model('airport.fountain', 0, 0.72),
  flag: model('airport.flagPole', 0, 0.7, { off: [0, 0.48] }),
  lamp: model('airport.lampPost', 0, 1, { off: [0.52, 0] }),
  bench: model('airport.bench'),
  cafe: model('airport.cafeTerrace', 0, 0.8),
  bin: model('airport.bin'),
  'bus-shelter': model('airport.busStopShelter', QUARTER),
  'taxi-shelter': model('airport.busStopShelter', QUARTER),
  totem: model('airport.wayfindingTotem', 0, 1.7),
  booth: model('airport.boothGuard', 0, 0.9),
  taxi: model('airport.taxiYellow', -QUARTER),
  sedan: model('airport.carSedan', QUARTER, 0.75),
  hatch: model('airport.carHatch', -QUARTER, 0.72),
  cart: model('airport.baggageCart', QUARTER),
};

// The wall boxes of the course that are the street's: the last of the list.
export const streetBoxes = (course: BuiltCourse): ReadonlySet<Box> => new Set(course.walls.slice(course.walls.length - ARRIVAL_STREET.length));

const floorOf = (course: BuiltCourse, i: number): number => {
  const box = course.walls[course.walls.length - ARRIVAL_STREET.length + i]!;
  return box.center.y - box.halfExtents.y;
};

export function streetPlacements(course: BuiltCourse): PropPlacement[] {
  const out: PropPlacement[] = [];
  const add = (key: ModelKey, x: number, y: number, z: number, yaw: number, scale: number, more: Pick<PropPlacement, 'paint' | 'stretch'> = {}) => out.push({ key, role: 'roadside', x, y, z, yaw, scale, ...more });
  ARRIVAL_STREET.forEach((s, i) => {
    const drawn = STREET_MODELS[s.kind];
    const y = floorOf(course, i);
    const paint = s.kind === 'sedan' || s.kind === 'hatch' ? CAR_PAINTS[(i * 5 + Math.floor(i / 7)) % CAR_PAINTS.length] : undefined;
    if (drawn) {
      const yaw = s.yaw + drawn.turn;
      const [ox, oz] = drawn.off ?? [0, 0];
      const x = s.x - (ox * Math.cos(yaw) + oz * Math.sin(yaw)) * drawn.scale;
      const z = s.z - (oz * Math.cos(yaw) - ox * Math.sin(yaw)) * drawn.scale;
      add(drawn.key, x, y, z, yaw, drawn.scale, { ...(paint === undefined ? {} : { paint }), ...(drawn.stretch ? { stretch: drawn.stretch } : {}) });
    }
    // Three trolleys stand in each shelter.
    if (s.kind === 'trolley-shelter') for (const dx of [-1.1, 0, 1.1]) add('airport.luggageTrolley', s.x + dx * Math.cos(s.yaw), y, s.z - dx * Math.sin(s.yaw), s.yaw, 0.75);
  });
  return out;
}

interface Part {
  geometry: THREE.BufferGeometry;
  colour: number;
}

const CONCRETE = 0xc9c3b4;
const METAL = 0x4a5560;
// The canopy and its posts are white, as the front behind them is.
const CANOPY_WHITE = 0xf4f3ee;
const DARK = 0x23282e;
const WOOD = 0xa9793f;
const WHITE = 0xf1ede2;
const TILES = [0x1f6f78, 0xd59a2b, 0x2c4a7c, 0x1f6f78, 0xa8432f];
const CONTAINERS = [0x2f6f7a, 0xb4552d, 0x41587f, 0x8a8f94];
export const OCHRE = 0xd99a2b;

const block = (colour: number, w: number, h: number, d: number, x = 0, y = 0, z = 0): Part => ({ geometry: new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z), colour });
const wheel = (x: number, z: number, radius: number): Part => ({ geometry: new THREE.CylinderGeometry(radius, radius, 0.3, 10).rotateX(QUARTER).translate(x, radius, z), colour: DARK });

// What is built in code, in the item's own frame: standing on y 0, its width along x.
export const STREET_BUILDERS: Partial<Record<StreetKind, (item: StreetItem, index: number) => Part[]>> = {
  'canopy-post': (s) => [block(CANOPY_WHITE, 0.16, s.h, 0.16), block(CONCRETE, s.w, 0.5, s.d)],
  'zellige-wall': (s) => {
    const parts = [block(CONCRETE, s.w, 0.16, s.d), block(WHITE, s.w - 0.06, s.h - 0.28, s.d - 0.1, 0, 0.16), block(CONCRETE, s.w, 0.12, s.d, 0, s.h - 0.12)];
    const count = Math.floor((s.w - 0.2) / 0.34);
    for (let i = 0; i < count; i++) {
      const x = (i - (count - 1) / 2) * 0.34;
      for (const side of [-1, 1]) {
        parts.push(block(TILES[i % TILES.length]!, 0.26, 0.26, 0.03, x, 0.42, side * (s.d / 2 - 0.045)));
        parts.push(block(TILES[(i + 2) % TILES.length]!, 0.12, 0.12, 0.03, x + 0.17, 0.22, side * (s.d / 2 - 0.045)));
      }
    }
    return parts;
  },
  'sign-post': (s) => [block(METAL, s.w, s.h, s.d)],
  'trolley-shelter': (s) => [
    ...[-1, 1].flatMap((x) => [-1, 1].map((z) => block(METAL, 0.1, 2.2, 0.1, x * (s.w / 2 - 0.05), 0, z * (s.d / 2 - 0.05)))),
    block(0x2c6e75, s.w + 0.3, 0.12, s.d + 0.3, 0, 2.2),
    ...[-1, 1].map((x) => block(METAL, 0.06, 0.08, s.d, x * (s.w / 2 - 0.05), 0.9)),
  ],
  'ticket-post': (s) => [
    block(0xd8a426, s.w, s.h, s.d),
    block(DARK, 0.26, 0.2, 0.05, 0, 0.75, s.d / 2),
    // The arm is left up.
    { geometry: new THREE.BoxGeometry(0.12, 3.2, 0.12).translate(0, 1.6, 0).rotateZ(-0.35).translate(0, s.h - 0.1, 0), colour: WHITE },
    { geometry: new THREE.BoxGeometry(0.13, 0.5, 0.13).translate(0, 2.2, 0).rotateZ(-0.35).translate(0, s.h - 0.1, 0), colour: 0xb8322a },
  ],
  'taxi-door': (s) => [block(OCHRE, s.w, 0.6, s.d, 0, 0.3), block(DARK, s.w * 0.8, 0.4, s.d * 0.6, -0.06, 0.9), block(OCHRE, s.w * 0.86, 0.06, s.d, -0.06, 1.3)],
  fence: (s) => {
    const parts = [block(METAL, s.w, 0.07, 0.06, 0, s.h - 0.07), block(METAL, s.w, 0.05, 0.05, 0, 0.18)];
    for (let x = -s.w / 2 + 0.05; x <= s.w / 2; x += 0.4) parts.push(block(METAL, 0.04, s.h, 0.04, x));
    return parts;
  },
  pallets: (s, i) => {
    const parts: Part[] = [];
    for (let k = 0; k < 2; k++) {
      parts.push(block(WOOD, s.w, 0.14, s.d, 0, k * 0.6));
      const colour = k === 1 && i % 2 === 0 ? 0x41587f : 0xb59a6a;
      parts.push(block(colour, s.w - 0.16, 0.44, s.d - 0.16, k * 0.04, k * 0.6 + 0.14), block(0xd8d2c0, 0.16, 0.46, s.d - 0.14, k * 0.04, k * 0.6 + 0.14));
    }
    return parts;
  },
  container: (s, i) => {
    const colour = CONTAINERS[i % CONTAINERS.length]!;
    const parts = [block(colour, s.w - 0.1, s.h - 0.16, s.d - 0.1, 0, 0.08), block(DARK, s.w, 0.1, s.d), block(DARK, s.w, 0.1, s.d, 0, s.h - 0.1)];
    for (let x = -s.w / 2 + 0.3; x < s.w / 2; x += 0.45) for (const side of [-1, 1]) parts.push(block(colour, 0.16, s.h - 0.24, 0.05, x, 0.12, side * (s.d / 2 - 0.03)));
    for (const x of [-s.w / 2, s.w / 2]) for (const z of [-s.d / 2 + 0.05, s.d / 2 - 0.05]) parts.push(block(DARK, 0.1, s.h, 0.1, x * 0.99, 0, z));
    return parts;
  },
  tractor: (s) => [
    block(OCHRE, s.w, 0.55, s.d * 0.8, 0, 0.35),
    block(OCHRE, s.w * 0.32, 0.55, s.d * 0.76, -s.w * 0.27, 0.9),
    block(DARK, 0.5, 0.45, 0.5, s.w * 0.2, 0.9),
    block(METAL, 0.06, 0.7, 0.06, s.w * 0.02, 0.9, -s.d * 0.3),
    block(0xffb020, 0.2, 0.12, 0.2, -s.w * 0.27, 1.45),
    ...[-1, 1].flatMap((x) => [-1, 1].map((z) => wheel(x * s.w * 0.3, z * s.d * 0.42, 0.34))),
  ],
};

// The kinds whose shapes follow the model too: the shelter's trolleys are placed apart.
export const drawnKinds = (): StreetKind[] => [...Object.keys(STREET_MODELS), ...Object.keys(STREET_BUILDERS), 'flag-base'] as StreetKind[];

function coloured(parts: readonly Part[], matrix: THREE.Matrix4): THREE.BufferGeometry[] {
  const tint = new THREE.Color();
  return parts.map(({ geometry, colour }) => {
    geometry.deleteAttribute('uv');
    geometry.applyMatrix4(matrix);
    const count = geometry.getAttribute('position').count;
    const colours = new Float32Array(count * 3);
    tint.setHex(colour, THREE.SRGBColorSpace);
    for (let i = 0; i < count; i++) tint.toArray(colours, i * 3);
    geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
    return geometry;
  });
}

// Flower beds, shrubs and stones on the gravel gardens: all low enough to step through. x, z, width, depth.
export const BEDS: readonly (readonly [number, number, number, number])[] = [
  [-52, -41, 5, 2], [-44, -41, 5, 2], [-36, -41, 5, 2], [-28, -41, 5, 2], [-52, -54, 5, 2], [-44, -54, 5, 2], [-36, -54, 5, 2], [-22, -48, 2, 6],
  [22, -37, 5, 1.6], [30, -58, 5, 2], [37, -57, 3, 2], [-58, -50, 2, 8],
];
const tuft = (colour: number, size: number, x: number, y: number, z: number): Part => ({ geometry: new THREE.IcosahedronGeometry(size, 0).translate(x, y, z), colour });

const FLOWERS = [0xc8456b, 0xe08a2c, 0xf1e4c0, 0x8a4fb0];

function bedParts(course: BuiltCourse): Part[] {
  const parts: Part[] = [];
  BEDS.forEach(([x, z, w, d], k) => {
    const floor = (px: number, pz: number) => groundYAt(course, px, pz) ?? 0;
    for (let i = 0; i < Math.round(w / 0.5); i++) {
      for (let j = 0; j < Math.round(d / 0.5); j++) {
        const px = x - w / 2 + 0.25 + i * 0.5;
        const pz = z - d / 2 + 0.25 + j * 0.5;
        const y = floor(px, pz) - 0.05;
        const edge = i === 0 || j === 0 || i === Math.round(w / 0.5) - 1 || j === Math.round(d / 0.5) - 1;
        parts.push(block(edge ? 0xb5623a : 0x4f7a35, 0.5, edge ? 0.2 : 0.14, 0.5, px, y, pz));
        if (!edge && (i * 3 + j) % 2 === 0) parts.push(tuft(FLOWERS[(k + i) % FLOWERS.length]!, 0.13, px, y + 0.2, pz));
        else if (!edge && (i + j * 5) % 3 === 0) parts.push(tuft(0x3f6a2c, 0.2, px, y + 0.18, pz));
      }
    }
  });
  return parts;
}

// Low shrubs of the gardens, lumps of leaves half in the ground.
const LEAVES = [0x4c7a37, 0x6d8c3f, 0x3c6436, 0x8a8f45];

function shrubParts(course: BuiltCourse): Part[] {
  const hedges = gardenHedges().map(({ x, z, turn }, i) => ({
    geometry: new THREE.BoxGeometry(1.8, 0.5, 0.45).rotateY(turn).translate(x, (groundYAt(course, x, z) ?? 0) + 0.2, z),
    colour: LEAVES[(i % 2) * 2]!,
  }));
  return [...hedges, ...gardenShrubs().map(({ x, z, size }, i) => ({
    geometry: new THREE.IcosahedronGeometry(size, 0).scale(1, 0.75, 1).translate(x, (groundYAt(course, x, z) ?? 0) + size * 0.35, z),
    colour: LEAVES[i % LEAVES.length]!,
  }))];
}

// A yellow band along the top of the deck's parapets.
const stripeParts = (parapets: readonly Box[]): Part[] =>
  parapets.map((b) => ({
    geometry: new THREE.BoxGeometry(2 * b.halfExtents.x + 0.03, 0.16, 2 * b.halfExtents.z + 0.03).translate(b.center.x, b.center.y + b.halfExtents.y - 0.2, b.center.z),
    colour: 0xd8a426,
  }));

// The canopy along the front: its roof of glass, the fascia and the beams; over heads, nothing to walk into.
// It stops at each exit, so that the signs over the doors stay readable from the forecourt.
export const CANOPY = { z0: -24.1, z1: -28.6, y: 4, spans: [[-39.5, -35], [-25, -5], [5, 25], [35, 39.5]] as const };
// The blade signs over the road signs' posts, and the welcome sign on the canopy's fascia.
export const WELCOME = { text: 'Marhaba · Bienvenue à Marrakech', x: 15, y: 4.55, z: CANOPY.z1 - 0.12, w: 11, h: 1.05 };
export const ROAD_SIGNS: Readonly<Record<string, string>> = {
  '-30': '↑ Taxis · Bus',
  '7.5': '← Taxis   Car rental →',
  '37.5': '↑ Parking · Car rental',
};

function signMesh(text: string, width: number, height: number): THREE.Mesh | null {
  const map = textSignTexture(text, { width: 1024, height: Math.round((1024 * height) / width), background: '#123f48', foreground: '#ffffff', border: '#d9a441' });
  if (!map) return null;
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map, toneMapped: false }));
}

export function createStreet(course: BuiltCourse, options: { shadows: boolean; parapets?: readonly Box[] }): THREE.Group {
  const group = new THREE.Group();
  group.name = 'street';
  // Two halves, so that the one behind the camera can be left out.
  const halves: THREE.BufferGeometry[][] = [[], []];
  const matrix = new THREE.Matrix4();
  const turn = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const one = new THREE.Vector3(1, 1, 1);
  ARRIVAL_STREET.forEach((s, i) => {
    const build = STREET_BUILDERS[s.kind];
    if (!build) return;
    matrix.compose(new THREE.Vector3(s.x, floorOf(course, i), s.z), turn.setFromAxisAngle(up, s.yaw), one);
    halves[s.x < 40 ? 0 : 1]!.push(...coloured(build(s, i), matrix));
  });
  const beams: Part[] = CANOPY.spans.flatMap(([x0, x1]) => {
    const w = x1 - x0;
    const cx = (x0 + x1) / 2;
    const count = Math.ceil(w / 5);
    return [
      block(CANOPY_WHITE, w, 0.36, 0.18, cx, CANOPY.y - 0.06, CANOPY.z1),
      block(METAL, w, 0.05, 0.2, cx, CANOPY.y - 0.1, CANOPY.z1),
      block(CANOPY_WHITE, w, 0.12, 0.12, cx, CANOPY.y + 0.18, CANOPY.z0),
      ...Array.from({ length: count + 1 }, (_, i) => block(CANOPY_WHITE, 0.08, 0.1, CANOPY.z0 - CANOPY.z1, x0 + (i * w) / count, CANOPY.y + 0.2, (CANOPY.z0 + CANOPY.z1) / 2)),
    ];
  });
  halves[0]!.push(...coloured(beams, matrix.identity()));
  halves[0]!.push(...coloured(bedParts(course), matrix));
  // The shrubs have no index, and a merge takes one sort only.
  halves[0]!.push(...coloured(shrubParts(course), matrix));
  halves[1]!.push(...coloured(stripeParts(options.parapets ?? []), matrix));
  for (const half of halves) for (let i = 0; i < half.length; i++) if (half[i]!.index) half[i] = half[i]!.toNonIndexed();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.05 });
  for (const parts of halves) {
    if (parts.length === 0) continue;
    const mesh = new THREE.Mesh(mergeGeometries(parts), material);
    for (const part of parts) part.dispose();
    mesh.name = 'street-built';
    mesh.castShadow = options.shadows;
    mesh.receiveShadow = options.shadows;
    group.add(mesh);
  }
  const panes = CANOPY.spans.map(([x0, x1]) => new THREE.PlaneGeometry(x1 - x0, CANOPY.z0 - CANOPY.z1).rotateX(-QUARTER).translate((x0 + x1) / 2, CANOPY.y + 0.27, (CANOPY.z0 + CANOPY.z1) / 2));
  const glass = new THREE.Mesh(
    mergeGeometries(panes),
    new THREE.MeshStandardMaterial({ color: 0xbfe3ea, transparent: true, opacity: 0.28, roughness: 0.2, metalness: 0, depthWrite: false, side: THREE.DoubleSide }),
  );
  for (const pane of panes) pane.dispose();
  glass.name = 'street-glass';
  group.add(glass);
  const welcome = signMesh(WELCOME.text, WELCOME.w, WELCOME.h);
  if (welcome) {
    welcome.position.set(WELCOME.x, WELCOME.y, WELCOME.z);
    // Turned north, to be read from the forecourt.
    welcome.rotation.y = Math.PI;
    group.add(welcome);
  }
  for (const [x, z] of ROAD_SIGN_AT) {
    const text = ROAD_SIGNS[String(x)];
    const sign = text ? signMesh(text, ROAD_SIGN_WIDTH + 0.8, 0.8) : null;
    if (!sign) continue;
    sign.position.set(x, (groundYAt(course, x, z) ?? 0) + 3.2, z + 0.1);
    group.add(sign);
  }
  return group;
}
