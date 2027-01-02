import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { ARRIVAL_FURNITURE, ARRIVAL_OPENINGS, ARRIVAL_ROUTES, ARRIVAL_WALL_BOXES, LOUNGE_FLOOR, TERMINAL, getCourse, type Box } from '@lodgy/shared';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { lightPack } from '../arrivalLight';
import { placementsOf } from '../arrivalScene';
import { cameraPlacement } from '../shoulderCamera';
import { TERMINAL_MODEL_NAMES, TERMINAL_TEXTURE_FILES, type TerminalAssets } from './terminalAssets';
import { ARRIVAL_CAMERA_CEILING } from './terminalCamera';
import { DRESSING, HUNG } from './terminalDressing';
import { PIECE_KINDS } from './terminalPieces';
import { createTerminal, type Terminal } from './terminalScene';
import { SIGNS, arrowOf } from './terminalSigns';
import { BURST, DROPPED } from './terminalStaging';
import { ZONE_NAMES, sees, zoneAt } from './terminalZones';

// The terminal's share on a desktop, all round the player, from the worst point of the routes.
const DESKTOP_TRIANGLES = 400_000;
const PUBLIC = join(import.meta.dirname, '../../../public');

// A model file without its pictures, which need a browser to decode.
async function bare(name: string): Promise<THREE.Object3D> {
  const bytes = readFileSync(join(PUBLIC, 'models', `${name}.glb`));
  const length = bytes.readUInt32LE(12);
  const json = JSON.parse(bytes.subarray(20, 20 + length).toString('utf8'));
  delete json.images;
  delete json.textures;
  delete json.samplers;
  for (const material of json.materials ?? []) {
    delete material.normalTexture;
    delete material.occlusionTexture;
    delete material.emissiveTexture;
    delete material.pbrMetallicRoughness?.baseColorTexture;
    delete material.pbrMetallicRoughness?.metallicRoughnessTexture;
  }
  const text = Buffer.from(JSON.stringify(json));
  const padded = Buffer.alloc(Math.ceil(text.length / 4) * 4, 0x20);
  text.copy(padded);
  const rest = bytes.subarray(20 + length);
  const head = Buffer.from(bytes.subarray(0, 20));
  head.writeUInt32LE(20 + padded.length + rest.length, 8);
  head.writeUInt32LE(padded.length, 12);
  const file = Buffer.concat([head, padded, rest]);
  return (await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), '')).scene;
}

let terminal: Terminal;
// All of it in full.
let whole = 0;
const triangles = () => {
  let sum = 0;
  terminal.group.traverseVisible((o) => {
    const { geometry } = o as THREE.Mesh;
    if (geometry) sum += Math.min(geometry.drawRange.count, geometry.index!.count) / 3;
  });
  return sum;
};
// Vertices of everything but the soft shadows, by the metre square they stand in.
const squares = new Map<string, THREE.Vector3[]>();

beforeAll(async () => {
  const models = new Map(await Promise.all(TERMINAL_MODEL_NAMES.map(async (name) => [name, await bare(`terminal/${name}`)] as const)));
  const assets: TerminalAssets = { model: (name) => models.get(name) ?? null, textures: {} };
  terminal = createTerminal({ lite: false, game: () => new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial()) });
  terminal.build(assets, lightPack(await bare('arrival/light')));
  whole = triangles();
  terminal.group.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh || mesh.name.endsWith(':blob')) return;
    const position = mesh.geometry.getAttribute('position');
    for (let i = 0; i < position.count; i++) {
      const point = new THREE.Vector3().fromBufferAttribute(position, i);
      const key = `${Math.floor(point.x)},${Math.floor(point.z)}`;
      let list = squares.get(key);
      if (!list) squares.set(key, (list = []));
      list.push(point);
    }
  });
}, 120_000);

const boundsOfBox = (box: Box): THREE.Box3 => {
  const { center: c, halfExtents: h, rot } = box;
  const quaternion = new THREE.Quaternion(rot.x, rot.y, rot.z, rot.w);
  const out = new THREE.Box3();
  for (const x of [-h.x, h.x]) for (const y of [-h.y, h.y]) for (const z of [-h.z, h.z]) out.expandByPoint(new THREE.Vector3(x, y, z).applyQuaternion(quaternion).add(new THREE.Vector3(c.x, c.y, c.z)));
  return out;
};

function drawnIn(bounds: THREE.Box3): boolean {
  for (let x = Math.floor(bounds.min.x); x <= Math.floor(bounds.max.x); x++) {
    for (let z = Math.floor(bounds.min.z); z <= Math.floor(bounds.max.z); z++) {
      if (squares.get(`${x},${z}`)?.some((p) => bounds.containsPoint(p))) return true;
    }
  }
  return false;
}

describe('the terminal over the shared layout', () => {
  it('draws something in every solid box of the layout', () => {
    const missing = Object.entries(ARRIVAL_WALL_BOXES).flatMap(([group, boxes]) =>
      // A wing is a few large faces: its corners stand well away from the boxes that stop a body under it.
      boxes.filter((box) => !drawnIn(boundsOfBox(box).expandByScalar(group === 'plane' ? 2 : 0.25))).map((box) => `${group} ${JSON.stringify(box.center)}`),
    );
    expect(missing).toEqual([]);
  });

  it('stands on each piece of furniture something that fills at least half its height', () => {
    const low = ARRIVAL_FURNITURE.filter((f, i) => {
      const bounds = boundsOfBox(ARRIVAL_WALL_BOXES.furniture[i]!).expandByScalar(0.25);
      bounds.min.y = f.center.y;
      return !drawnIn(bounds);
    }).map((f) => `${f.kind} ${f.center.x},${f.center.z}`);
    expect(low).toEqual([]);
  });

  it('knows every kind of furniture it builds in code', () => {
    const kinds = new Set<string>(ARRIVAL_FURNITURE.map((f) => f.kind));
    expect(PIECE_KINDS.filter((kind) => !kinds.has(kind))).toEqual([]);
  });

  it('lays the small goods on a floor or on a piece of furniture', () => {
    const floating = DRESSING.filter((item) => {
      if (HUNG.includes(item.kind) || item.y === 0 || item.y === LOUNGE_FLOOR) return false;
      return !ARRIVAL_FURNITURE.some((f) => {
        const floor = f.center.y - f.size.y / 2;
        const reach = Math.hypot(f.size.x, f.size.z) / 2;
        return Math.hypot(item.x - f.center.x, item.z - f.center.z) <= reach && item.y > floor && item.y <= floor + f.size.y + 0.2;
      });
    });
    expect(floating).toEqual([]);
    for (const [, y] of [...DROPPED, ...BURST]) expect([0, LOUNGE_FLOOR]).toContain(y);
  });

  it('shows only what can be seen: the table is symmetric and joins the two sides of every opening', () => {
    for (const a of ZONE_NAMES) for (const b of ZONE_NAMES) expect(sees(a, b)).toBe(sees(b, a));
    for (const o of ARRIVAL_OPENINGS) expect(sees(o.between[0], o.between[1]), o.id).toBe(true);
    expect(sees('cabin' as never, 'duty-free')).toBe(false);
    expect(sees('bridge+cabin', 'passport')).toBe(false);
  });

  it('does not take a camera under the lounge\'s slab for one in the lounge', () => {
    expect(zoneAt(0, 3.55, 15)).toBe('passport');
    expect(zoneAt(26, 3.45, 15)).toBe('duty-free');
    expect(zoneAt(0, 3.9, 15)).toBe('lounge');
  });

  it('keeps the player\'s room drawn wherever the third-person camera goes', () => {
    const course = getCourse('arrival');
    const boxes = [...course.ground, ...course.walls, ARRIVAL_CAMERA_CEILING];
    const gone: string[] = [];
    for (const [room, x] of [['passport', 0], ['baggage', -20], ['duty-free', 20]] as const) {
      for (const z of [6, 15, 24]) {
        for (const eye of [0.9, 1.6, 2.6, 3.4]) {
          for (let yaw = 0; yaw < Math.PI * 2; yaw += 0.5) {
            for (const pitch of [-1.5, -0.9, -0.3, 0.4]) {
              const { position } = cameraPlacement({ x, y: eye, z }, yaw, pitch, boxes);
              terminal.update(position, { x, y: 0, z });
              if (!terminal.shows(room)) gone.push(`${room} ${z} ${eye} ${yaw} ${pitch}`);
            }
          }
        }
      }
    }
    expect(gone).toEqual([]);
  });

  it('draws the player\'s zone even when the camera\'s cannot see it', () => {
    terminal.update({ x: 0, y: 5, z: 15 }, { x: 20, y: 0, z: 15 });
    expect(terminal.shows('duty-free')).toBe(true);
  });

  it('leaves out the rooms no opening shows, and draws much less of it from far out', () => {
    const { shows } = terminal;
    terminal.update({ x: 93, y: 9, z: -30 });
    expect([shows('hall'), shows('duty-free'), shows('lounge')]).toEqual([true, false, false]);
    terminal.update({ x: 0, y: 2, z: 10 });
    expect([shows('passport'), shows('lounge')]).toEqual([true, false]);
    terminal.update({ x: 0, y: 2, z: TERMINAL.z1 - 3 });
    expect([shows('hall'), shows('passport')]).toEqual([true, true]);
    terminal.update({ x: 0, y: 2, z: TERMINAL.z1 - 20 });
    expect(shows('hall')).toBe(true);
    expect(triangles()).toBeLessThan(whole * 0.6);
  });

  it('takes the sun\'s patches away in rain and lays them again after it, with the camera still', () => {
    const patches = terminal.group.getObjectByName('terminal:sun')!;
    const step = (shines: boolean) => {
      terminal.setSun(shines);
      terminal.update({ x: 0, y: 2, z: -15 });
      return patches.visible;
    };
    expect([true, false, true].map(step)).toEqual([true, false, true]);
  });

  it('stays light all along the three routes', () => {
    let most = 0;
    for (const route of ARRIVAL_ROUTES) {
      for (const { x, y, z } of route.points) {
        terminal.update({ x, y: y + 1.6, z }, { x, y, z });
        most = Math.max(most, triangles());
      }
    }
    expect(most).toBeLessThanOrEqual(DESKTOP_TRIANGLES);
  });

  it('draws the whole terminal seen from any zone in at most 45 meshes', () => {
    for (const [x, y, z] of [[0, 2, -10], [0, 2, 15], [-26, 2, 15], [26, 2, 15], [0, 6, 15], [7.5, 5, 40], [0, 2, 70], [0, 2, -50]] as const) {
      terminal.update({ x, y, z });
      let meshes = 0;
      terminal.group.traverseVisible((o) => (meshes += (o as THREE.Mesh).isMesh ? 1 : 0));
      expect(meshes, `${x},${y},${z}`).toBeLessThanOrEqual(45);
    }
  });

  it('keeps the district rules out of the building, the bridge, the plane and the apron', () => {
    const course = getCourse('arrival');
    const inside = placementsOf(course).filter((p) => zoneAt(p.x, p.y + 1, p.z) !== 'outside');
    expect(inside).toEqual([]);
  });

  it('keeps the third-person camera under the roof and within the walls', () => {
    const course = getCourse('arrival');
    const boxes = [...course.ground, ...course.walls, ARRIVAL_CAMERA_CEILING];
    const outside: string[] = [];
    for (const [x, y, z] of [[0, 1.4, 22], [-38, 1.4, 25], [39, 1.4, -10], [0, 5.4, 25], [-39, 5.4, 10], [20, 1.4, 25]] as const) {
      for (let yaw = 0; yaw < Math.PI * 2; yaw += 0.4) {
        for (const pitch of [-1, -0.3, 0.5]) {
          const { position: p } = cameraPlacement({ x, y, z }, yaw, pitch, boxes);
          if (Math.abs(p.x) > TERMINAL.x1 || p.z > TERMINAL.z0 || p.z < TERMINAL.z1 || p.y > TERMINAL.height) outside.push(`${x},${y},${z} ${yaw} ${pitch}`);
        }
      }
    }
    expect(outside).toEqual([]);
  });
});

describe('the terminal signs', () => {
  it('name every place in French, English and Arabic', () => {
    const english = SIGNS.map((s) => s.en).join(' · ');
    for (const word of ['Arrivals', 'Baggage', 'Passport control', 'Gate 2', 'Duty Free', 'Coffee', 'Lounge', 'Exit', 'Toilets']) expect(english).toContain(word);
    for (const s of SIGNS) expect(s.ar, s.id).toMatch(/[\u0600-\u06ff]/);
  });

  // Each sign's backing slab reaches 6 cm behind its face.
  it('hides no face behind the slab of the sign hung back to back with it', () => {
    for (const s of SIGNS.filter((s) => s.id.startsWith('checkin-back'))) {
      const front = SIGNS.find((other) => other.id === s.id.replace('-back', ''))!;
      expect(front.z - s.z, s.id).toBeGreaterThan(0.06);
    }
  });

  it('never points back at the reader', () => {
    expect(SIGNS.filter((s) => arrowOf(s) === 'down').map((s) => s.id)).toEqual([]);
  });
});

describe('the terminal files', () => {
  it('stay within 10 MB, their own budget: they load only with the arrival and are left out of the general download budget', () => {
    const files = [...TERMINAL_MODEL_NAMES.map((n) => `models/terminal/${n}.glb`), ...Object.values(TERMINAL_TEXTURE_FILES).map((f) => `textures/${f}`)];
    const bytes = files.reduce((sum, file) => sum + statSync(join(PUBLIC, file)).size, 0);
    expect(bytes).toBeLessThanOrEqual(10 * 1024 * 1024);
    const shipped = readdirSync(join(PUBLIC, 'models/terminal')).filter((f) => f.endsWith('.glb'));
    expect(shipped.sort()).toEqual(TERMINAL_MODEL_NAMES.map((n) => `${n}.glb`).sort());
  });

  it('are each credited, or the project\'s own', () => {
    const credits = readFileSync(join(PUBLIC, 'CREDITS.md'), 'utf8');
    const licence = readFileSync(join(PUBLIC, 'models/terminal/License.txt'), 'utf8');
    for (const name of ['lounge-chesterfield', 'lounge-armchair', 'lantern']) {
      const line = credits.split('\n').find((l) => l.startsWith('- ') && l.includes(`\`${name}.glb\``));
      expect(line, name).toContain('Licence: CC BY 4.0');
      expect(licence).toContain(`File: ${name}.glb`);
    }
    expect(credits).toContain("The other models of the folder are the project's own");
  });
});
