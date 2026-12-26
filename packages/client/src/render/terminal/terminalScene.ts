import { TERMINAL } from '@lodgy/shared';
import * as THREE from 'three';
import type { ModelKey } from '../modelManifest';
import { instantiate } from '../models';
import { buildApron, contactShadows } from './terminalApron';
import type { TerminalAssets } from './terminalAssets';
import { TerminalBatch, type GroupName } from './terminalBatch';
import { buildDressing } from './terminalDressing';
import { cabinEnds, furnish, type Sources } from './terminalFurnish';
import { LAMPS } from './terminalLight';
import { BEACONS, buildStaging } from './terminalStaging';
import type { Pour } from './terminalModels';
import { CEILING, buildShell } from './terminalShell';
import { buildSigns, signSurfaces } from './terminalSigns';
import { createSurfaces } from './terminalSurfaces';
import { sees, zoneAt } from './terminalZones';

// The terminal inside and out behind its front wall, built over the shared layout. The building is there at once; the furniture arrives with its files.

export interface TerminalOptions {
  // Touch or software GL: no small goods, no real lamps.
  lite: boolean;
  // Where the game's own models come from; the loaded ones unless a test gives its own.
  game?: (key: ModelKey) => THREE.Object3D | null;
}

export interface Terminal {
  group: THREE.Group;
  // Draws everything again with the files that loaded; null draws the building alone.
  build(assets: TerminalAssets | null): void;
  // The patches the sun lays through the lattice.
  setSun(shines: boolean): void;
  // Hides what cannot be seen from the zone the camera is in; the zone the player stands in is always drawn.
  update(camera: { x: number; y?: number; z: number }, player?: { x: number; y: number; z: number }): void;
  dispose(): void;
}

// The real lamps follow the camera from lantern to lantern and light only the characters: the building carries its light in its colours.
const REAL_LAMPS = 4;
const FAR_FRONT = 8;
const LAMP_INTENSITY = 5;

export function createTerminal(options: TerminalOptions): Terminal {
  const group = new THREE.Group();
  group.name = 'terminal';
  const meshes = new THREE.Group();
  group.add(meshes);
  const lamps: THREE.PointLight[] = [];
  if (!options.lite) {
    for (let i = 0; i < REAL_LAMPS; i++) {
      const light = new THREE.PointLight(0xfff2e0, 0, 9, 1.6);
      light.name = 'terminal-lamp';
      lamps.push(light);
      group.add(light);
    }
  }
  // The belts' warning lamps blink.
  const beacons = new THREE.Group();
  beacons.name = 'terminal-beacons';
  const amber = new THREE.MeshBasicMaterial({ color: 0xffa21f, toneMapped: false });
  const bulb = new THREE.SphereGeometry(0.09, 10, 8);
  for (const [x, y, z] of BEACONS) {
    const mesh = new THREE.Mesh(bulb, amber);
    mesh.position.set(x, y, z);
    beacons.add(mesh);
  }
  group.add(beacons);
  const surfaces = createSurfaces(null);
  const signs = signSurfaces();
  const textured: Pour['textured'] = new Map();
  let groups = new Map<GroupName, THREE.Group>();
  let disposed = false;
  let sun = true;
  let last: { x: number; y?: number; z: number } | null = null;

  const clear = () => {
    const materials = new Set<THREE.Material>();
    meshes.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.geometry.dispose();
      materials.add(mesh.material as THREE.Material);
    });
    for (const material of materials) material.dispose();
    meshes.clear();
  };

  const setSun = (shines: boolean) => {
    sun = shines;
    for (const child of groups.values()) for (const mesh of child.children) if (mesh.name.endsWith(':sun')) mesh.visible = shines;
  };

  const update = (camera: { x: number; y?: number; z: number }, player?: { x: number; y: number; z: number }) => {
    last = camera;
    const y = camera.y ?? 2;
    const zone = zoneAt(camera.x, y, camera.z);
    // A camera above the building (the admin's flight) sees all of it.
    const above = y > TERMINAL.height;
    // Well away from the building nothing behind the hall can be made out through the glass.
    const far = zone === 'outside' && (camera.z < TERMINAL.z1 - FAR_FRONT || Math.abs(camera.x) > TERMINAL.x1 + FAR_FRONT);
    const own = player ? zoneAt(player.x, player.y + 1, player.z) : null;
    for (const [name, child] of groups) child.visible = name === 'shell' || name === own || (name === 'roof' ? y < CEILING : far ? name === 'hall' : above || sees(zone, name));
    beacons.visible = sees(zone, 'baggage');
    amber.color.setHex(Math.floor(performance.now() / 500) % 2 ? 0xffa21f : 0x5a3a10);
    if (lamps.length === 0) return;
    const indoors = zone !== 'outside' && zone !== 'apron';
    const near = indoors ? LAMPS.filter((l) => sees(zone, l.zone)).sort((a, b) => Math.hypot(a.x - camera.x, a.y - y, a.z - camera.z) - Math.hypot(b.x - camera.x, b.y - y, b.z - camera.z)) : [];
    lamps.forEach((light, i) => {
      const lamp = near[i];
      light.intensity = lamp ? LAMP_INTENSITY : 0;
      if (lamp) light.position.set(lamp.x, lamp.y, lamp.z);
    });
  };

  const build = (assets: TerminalAssets | null) => {
    if (disposed) return;
    clear();
    textured.clear();
    surfaces.zellige.map = assets?.textures.zellige ?? null;
    const batch = new TerminalBatch();
    const pour: Pour = { batch, s: surfaces, textured };
    const game = options.game ?? instantiate;
    const sources: Sources | null = assets ? { assets, game } : null;
    buildShell(batch, surfaces);
    furnish(pour, sources, options.lite, signs);
    buildStaging(pour, options.lite, signs);
    cabinEnds(pour);
    buildSigns(batch, surfaces, signs);
    buildDressing(pour, assets ? game : null, options.lite, signs);
    buildApron(pour);
    contactShadows(pour);
    groups = batch.build({ shadows: !options.lite });
    for (const child of groups.values()) meshes.add(child);
    setSun(sun);
    if (last) update(last);
  };

  build(null);
  return {
    group,
    build,
    setSun,
    update,
    dispose: () => {
      disposed = true;
      bulb.dispose();
      amber.dispose();
    },
  };
}

