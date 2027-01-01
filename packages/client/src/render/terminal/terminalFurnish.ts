import { ARRIVAL_DECOR, ARRIVAL_FURNITURE, ARRIVAL_STRUCTURES, ARRIVAL_WALL_BOXES, CABIN, LOUNGE_FLOOR, ROOM_HEIGHT, type ArrivalPlacement, type Furniture, type FurnitureKind, type ZoneName } from '@lodgy/shared';
import * as THREE from 'three';
import { lightName } from '../arrivalLight';
import { MODEL_MANIFEST, type ModelKey } from '../modelManifest';
import type { TerminalAssets, TerminalModelName } from './terminalAssets';
import { boundsOf, pourModel, type Pour } from './terminalModels';
import { buildPiece } from './terminalPieces';
import { posterCell, type SignSurfaces } from './terminalSigns';
import { at, ball, block, panel, tube, type Brush } from './terminalShapes';
import { CEILING, PALETTE, wallFaces } from './terminalShell';
import { zoneAt } from './terminalZones';

// What stands in the layout's furniture boxes, the big structures and the small fittings.

export interface Sources {
  assets: TerminalAssets;
  // A model the game already has, by its manifest key.
  game(key: ModelKey): THREE.Object3D | null;
}

// Which file draws each kind; the kinds left out are built in code or borrowed from the game.
export const OWN_MODELS: Partial<Record<FurnitureKind, TerminalModelName>> = {
  'info-desk': 'info-desk', 'cafe-counter': 'cafe-counter', 'cafe-table': 'cafe-table', 'flight-board': 'flight-board',
  'potted-palm': 'potted-palm', 'vending-machine': 'vending-machine', 'passport-booth': 'passport-booth', 'xray-belt': 'xray-belt',
  'baggage-belt': 'baggage-belt', 'shelf-goods': 'shelf-goods', 'shelf-bottles': 'shelf-bottles', 'dutyfree-display': 'dutyfree-display',
  'book-rack': 'book-rack', 'sweets-stand': 'sweets-stand', 'lounge-sofa': 'lounge-sofa', 'lounge-chesterfield': 'lounge-chesterfield',
  'lounge-armchair': 'lounge-armchair', 'plane-seats': 'plane-seats', galley: 'galley', 'baggage-tug': 'baggage-tug', 'fuel-truck': 'fuel-truck', floodlight: 'floodlight',
};
export const GAME_MODELS: Partial<Record<FurnitureKind, ModelKey>> = { 'seats-row': 'airport.seatsRow', 'luggage-trolley': 'airport.luggageTrolley', 'baggage-cart': 'airport.baggageCart' };

// How a model of the game's manifest is poured with its simpler versions.
export const ofGame = (key: ModelKey) => ({ name: lightName(MODEL_MANIFEST[key].file), sized: true });

const zoneOf = (f: Furniture): ZoneName => zoneAt(f.center.x, f.center.y - f.size.y / 2 + 0.2, f.center.z);
const outdoorsIn = (zone: ZoneName) => zone === 'apron' || zone === 'outside';

function ownModel(p: Pour, sources: Sources, f: Furniture, name: TerminalModelName): void {
  const model = sources.assets.model(name);
  if (!model) return;
  const zone = zoneOf(f);
  const bounds = boundsOf(model);
  // A palm keeps its trunk on the box; everything else is centred on it.
  const offset = f.kind === 'potted-palm' ? at(0, 0, 0) : at(-(bounds.min.x + bounds.max.x) / 2, 0, -(bounds.min.z + bounds.max.z) / 2);
  const matrix = at(f.center.x, f.center.y - f.size.y / 2, f.center.z, f.yaw).multiply(offset);
  pourModel(p, model, matrix, zone, zone, { outdoors: outdoorsIn(zone), name });
}

// The game's own models come in their own sizes: stretched to the box, turned a quarter where their long side lies the other way.
function gameModel(p: Pour, sources: Sources, f: Furniture, key: ModelKey): void {
  const model = sources.game(key);
  if (!model) return;
  const zone = zoneOf(f);
  const bounds = boundsOf(model);
  const size = bounds.getSize(new THREE.Vector3());
  const turned = size.x > size.z !== f.size.x > f.size.z;
  const scale = new THREE.Matrix4().makeScale(f.size.x / (turned ? size.z : size.x), f.size.y / size.y, f.size.z / (turned ? size.x : size.z));
  const centre = at(-(bounds.min.x + bounds.max.x) / 2, -bounds.min.y, -(bounds.min.z + bounds.max.z) / 2);
  const matrix = at(f.center.x, f.center.y - f.size.y / 2, f.center.z, f.yaw).multiply(scale).multiply(at(0, 0, 0, turned ? Math.PI / 2 : 0)).multiply(centre);
  pourModel(p, model, matrix, zone, zone, { outdoors: outdoorsIn(zone), ...ofGame(key) });
}

// A service counter in the furniture's own frame: a body with a dark front strip, a white top and a steel foot rail.
function counter(pen: Brush, p: Pour, f: Furniture, body: number, slats: boolean): { put: (x: number, y: number, z: number) => [number, number, number] } {
  const base = f.center.y - f.size.y / 2;
  const cos = Math.cos(f.yaw);
  const sin = Math.sin(f.yaw);
  const put = (x: number, y: number, z: number): [number, number, number] => [f.center.x + x * cos + z * sin, base + y, f.center.z - x * sin + z * cos];
  const { s } = p;
  const w = f.size.x;
  const d = f.size.z;
  const h = f.size.y;
  const part = (surface: (typeof s)['plain'], x: number, y: number, z: number, bw: number, bh: number, bd: number, colour?: number) => {
    const [wx, wy, wz] = put(x, y, z);
    block(pen, surface, wx, wy, wz, bw, bh, bd, colour, f.yaw);
  };
  part(s.plain, 0, 0.05, 0, w - 0.12, 0.1, d - 0.16, PALETTE.frame);
  part(slats ? s.wood : s.plain, 0, (h - 0.1) / 2 + 0.05, 0, w - 0.04, h - 0.18, d - 0.1, body);
  part(s.plain, 0, h - 0.04, 0, w, 0.08, d, PALETTE.white);
  part(s.plain, 0, h - 0.11, 0, w - 0.02, 0.04, d - 0.04, PALETTE.steel);
  for (const side of [-1, 1]) {
    part(s.plain, 0, h * 0.45, side * (d / 2 - 0.045), w - 0.2, 0.3, 0.02, PALETTE.slate);
    part(s.plain, 0, 0.2, side * (d / 2 - 0.02), w - 0.1, 0.035, 0.035, PALETTE.steel);
  }
  return { put };
}

function screen(pen: Brush, p: Pour, x: number, y: number, z: number, yaw: number): void {
  block(pen, p.s.plain, x, y + 0.03, z, 0.18, 0.06, 0.14, PALETTE.frame, yaw);
  block(pen, p.s.plain, x, y + 0.24, z, 0.46, 0.32, 0.05, PALETTE.frame, yaw);
  panel(pen, p.s.glow, x + Math.sin(yaw) * 0.028, y + 0.24, z + Math.cos(yaw) * 0.028, 0.4, 0.26, yaw, { colour: 0x7fc4d8 });
}

const BOTTLES = [0x2f6e4f, 0x8c3b30, 0x2b4a7a, 0xd9a23c, 0x6b3a6e, 0x2a7d7a];

function codeBuilt(p: Pour, f: Furniture): void {
  const zone = zoneOf(f);
  const pen: Brush = { batch: p.batch, group: zone, zone };
  const { s } = p;
  if (f.kind === 'check-in-desk') {
    const { put } = counter(pen, p, f, PALETTE.teal, false);
    for (let i = 0; i < 4; i++) {
      const x = -f.size.x / 2 + 1 + i * 2;
      screen(pen, p, ...put(x + 0.35, f.size.y, -0.15), f.yaw);
      block(pen, s.plain, ...put(x - 0.4, f.size.y + 0.04, 0.1), 0.5, 0.06, 0.4, PALETTE.frame, f.yaw);
      // A post between the desks with its number lamp.
      tube(pen, s.plain, ...put(x + 0.98, f.size.y + 0.22, 0), 0.025, 0.44, PALETTE.steel, 6);
      ball(pen, s.glow, ...put(x + 0.98, f.size.y + 0.48, 0), 0.07, 0xffd27a);
    }
  } else if (f.kind === 'till') {
    const { put } = counter(pen, p, f, 0x9a6a44, true);
    screen(pen, p, ...put(-0.5, f.size.y, 0), f.yaw);
    block(pen, s.plain, ...put(0.05, f.size.y + 0.07, 0), 0.34, 0.14, 0.3, PALETTE.frame, f.yaw);
    for (const [x, colour] of [[0.5, 0xd9a23c], [0.72, PALETTE.teal]] as const) block(pen, s.plain, ...put(x, f.size.y + 0.15, 0.05), 0.18, 0.3, 0.12, colour, f.yaw);
  } else if (f.kind === 'bar') {
    const { put } = counter(pen, p, f, 0xb99a80, true);
    for (let i = 0; i < 9; i++) {
      const x = -1.5 + i * 0.16;
      const colour = BOTTLES[i % BOTTLES.length]!;
      tube(pen, s.plain, ...put(x, f.size.y + 0.13, 0.22), 0.05, 0.26, colour, 8);
      tube(pen, s.plain, ...put(x, f.size.y + 0.31, 0.22), 0.018, 0.1, colour, 6);
    }
    for (let i = 0; i < 5; i++) tube(pen, s.plain, ...put(0.35 + i * 0.22, f.size.y + 0.07, -0.18), 0.035, 0.14, 0xcfe6ea, 8, 0.05);
    // A brass samovar.
    tube(pen, s.plain, ...put(1.35, f.size.y + 0.18, 0.1), 0.13, 0.36, PALETTE.brass, 10, 0.09);
    ball(pen, s.plain, ...put(1.35, f.size.y + 0.4, 0.1), 0.08, PALETTE.brass);
  } else if (f.kind === 'gate-desk') {
    const { put } = counter(pen, p, f, PALETTE.teal, false);
    screen(pen, p, ...put(-0.5, f.size.y, 0), f.yaw);
    screen(pen, p, ...put(0.5, f.size.y, 0), f.yaw);
  } else if (f.kind === 'toilet-block') {
    const box = ARRIVAL_WALL_BOXES.furniture[ARRIVAL_FURNITURE.indexOf(f)]!;
    wallFaces(p, box);
    block(pen, s.plain, f.center.x, f.center.y + f.size.y / 2 + 0.1, f.center.z, f.size.x + 0.16, 0.2, f.size.z + 0.16, PALETTE.white);
  } else if (f.kind === 'scanner-post') {
    block(pen, s.plain, f.center.x, f.center.y, f.center.z, f.size.x * 0.7, f.size.y, f.size.z * 0.7, 0x9aa3a8);
    block(pen, s.glow, f.center.x, f.center.y + f.size.y / 2 - 0.12, f.center.z, f.size.x * 0.72, 0.08, f.size.z * 0.72, 0x7fd8a0);
  }
}

// Three lengths of belt on their posts and one post to end them.
function queue(p: Pour, sources: Sources, f: Furniture): void {
  const model = sources.assets.model('queue-post');
  if (!model) return;
  const zone = zoneOf(f);
  const root = at(f.center.x, f.center.y - f.size.y / 2, f.center.z, f.yaw);
  for (let i = 0; i < 3; i++) pourModel(p, model, root.clone().multiply(at(-f.size.x / 2 + i * 1.5, 0, 0)), zone, zone, { name: 'queue-post' });
  const pen: Brush = { batch: p.batch, group: zone, zone };
  const end = new THREE.Vector3(f.size.x / 2, 0, 0).applyMatrix4(root);
  tube(pen, p.s.plain, end.x, end.y + 0.5, end.z, 0.03, 1, 0xaeb4b8, 8);
  tube(pen, p.s.plain, end.x, end.y + 0.02, end.z, 0.17, 0.04, 0xaeb4b8, 12);
}

export const furniture = (): readonly Furniture[] => ARRIVAL_FURNITURE;

export function furnish(p: Pour, sources: Sources | null, lite: boolean, signs: SignSurfaces): void {
  for (const [n, f] of furniture().entries()) {
    p.batch.one(() => furnishOne(p, sources, f, n, signs));
  }
  if (sources) structures(p, sources);
  decor(p, sources, lite);
}

function furnishOne(p: Pour, sources: Sources | null, f: Furniture, n: number, signs: SignSurfaces): void {
  const zone = zoneOf(f);
  if (buildPiece(f.kind, f, n, { batch: p.batch, group: zone, zone }, p.s, signs, posterCell)) return;
  const own = OWN_MODELS[f.kind];
  const game = GAME_MODELS[f.kind];
  if (own) {
    if (sources) ownModel(p, sources, f, own);
  } else if (game) {
    if (sources) gameModel(p, sources, f, game);
  } else if (f.kind === 'queue-belt') {
    if (sources) queue(p, sources, f);
  } else codeBuilt(p, f);
}

const CABIN_NODES = ['cabin-ceiling', 'cabin-floor', 'cabin-liner', 'bins'];
const BRIDGE_OUTSIDE = ['roof', 'support'];

function structures(p: Pour, sources: Sources): void {
  for (const placement of ARRIVAL_STRUCTURES) {
    const model = sources.assets.model(placement.kind as TerminalModelName);
    if (!model) continue;
    const { pos, yaw, kind } = placement;
    const matrix = at(pos.x, pos.y, pos.z, yaw);
    if (kind === 'airliner') {
      pourModel(p, model, matrix, 'apron', 'apron', {
        twoSided: true,
        route: (names) => (names.some((n) => CABIN_NODES.includes(n)) ? { group: 'bridge+cabin', zone: 'bridge+cabin', outdoors: false } : { group: 'apron', zone: 'apron', outdoors: true }),
      });
    } else if (kind === 'jetbridge') {
      pourModel(p, model, matrix, 'bridge+cabin', 'bridge+cabin', {
        name: kind,
        route: (names) => (names.some((n) => BRIDGE_OUTSIDE.includes(n)) ? { group: 'apron', zone: 'apron', outdoors: true } : { group: 'bridge+cabin', zone: 'bridge+cabin', outdoors: false }),
      });
    } else if (kind === 'aircraft-stair') pourModel(p, model, matrix, 'apron', 'apron', { outdoors: true, name: kind });
    else {
      const zone: ZoneName = pos.z > 10 ? 'baggage' : pos.z < 4 && Math.abs(pos.x) > 20 ? 'hall' : 'passport';
      pourModel(p, model, matrix, zone, zone, { name: kind });
    }
  }
}

// The café and the lounge keep a cluster of brass lanterns as their accent; elsewhere the lamp is a flat round light.
const keepsLanterns = (x: number, y: number, z: number) => y > LOUNGE_FLOOR || (x > 12 && z < 4);

function roundLight(pen: Brush, p: Pour, x: number, y: number, z: number, roof: number): void {
  tube(pen, p.s.plain, x, (y + roof) / 2, z, 0.012, Math.max(0.02, roof - y), PALETTE.steel, 5);
  tube(pen, p.s.plain, x, y + 0.05, z, 0.7, 0.08, PALETTE.white, 24);
  tube(pen, p.s.glow, x, y, z, 0.62, 0.03, 0xfffaf0, 24);
}

// A cluster of three brass lanterns on their chains, the middle one where the layout puts it.
function lanterns(p: Pour, sources: Sources | null, d: ArrivalPlacement): void {
  const { x, y, z } = d.pos;
  const zone = zoneAt(x, y, z);
  const pen: Brush = { batch: p.batch, group: zone, zone };
  const roof = zone === 'hall' || zone === 'lounge' ? CEILING : ROOM_HEIGHT;
  if (!keepsLanterns(x, y, z)) {
    roundLight(pen, p, x, Math.min(y + 0.6, roof - 0.2), z, roof);
    return;
  }
  const model = sources?.assets.model('lantern') ?? null;
  const low = roof < 5;
  const cluster = [[0, 0, 0, low ? 0.8 : 1.45], [0.75, low ? 0.15 : 0.7, 0.35, low ? 0.55 : 0.95], [-0.6, low ? 0.25 : 0.35, -0.55, low ? 0.6 : 1.1]] as const;
  for (const [dx, dy, dz, scale] of cluster) {
    const top = Math.min(roof - 0.05, y + dy + 0.85 * scale);
    const bottom = top - 0.85 * scale;
    tube(pen, p.s.plain, x + dx, (top + roof) / 2, z + dz, 0.012, Math.max(0.02, roof - top), PALETTE.brass, 5);
    ball(pen, p.s.glow, x + dx, bottom + 0.36 * scale, z + dz, 0.17 * scale, 0xffcf73);
    if (model) pourModel(p, model, at(x + dx, bottom, z + dz, dx).multiply(new THREE.Matrix4().makeScale(scale, scale, scale)), zone, zone, { name: 'lantern' });
  }
}

function decor(p: Pour, sources: Sources | null, lite: boolean): void {
  for (const d of ARRIVAL_DECOR) {
    const { x, y, z } = d.pos;
    if (d.kind === 'lantern') p.batch.one(() => lanterns(p, sources, d));
    else if (d.kind === 'cone') {
      const model = sources?.game('airport.trafficCone');
      if (model) pourModel(p, model, at(x, y, z), 'apron', 'apron', { outdoors: true, ...ofGame('airport.trafficCone') });
    } else if (sources && !(lite && d.kind === 'coffee-machine')) {
      const model = sources.assets.model(d.kind as TerminalModelName);
      const zone = zoneAt(x, y, z);
      // The café counter carries its own machine already.
      if (model && !(d.kind === 'coffee-machine' && y < LOUNGE_FLOOR)) pourModel(p, model, at(x, y, z, d.yaw), zone, zone, { name: d.kind });
    }
  }
}

export const cabinEnds = (p: Pour): void => {
  const pen: Brush = { batch: p.batch, group: 'bridge+cabin', zone: 'bridge+cabin' };
  for (const [x, yaw] of [[CABIN.x0 + 0.01, Math.PI / 2], [CABIN.x1 - 0.01, -Math.PI / 2]] as const) {
    panel(pen, p.s.plain, x, (CABIN.floor + CABIN.ceiling) / 2, 58, CABIN.z1 - CABIN.z0, CABIN.ceiling - CABIN.floor, yaw, { colour: 0xdfe3e6 });
    panel(pen, p.s.plain, x + Math.sin(yaw) * 0.01, CABIN.floor + 1.0, 58, 0.9, 1.95, yaw, { colour: 0x2f4f6e });
  }
};

