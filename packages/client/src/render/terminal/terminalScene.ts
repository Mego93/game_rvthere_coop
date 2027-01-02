import { TERMINAL } from '@lodgy/shared';
import * as THREE from 'three';
import type { DetailMesh, DetailSteps, Gaze } from '../arrivalDetail';
import type { LightPack } from '../arrivalLight';
import type { ModelKey } from '../modelManifest';
import { instantiate } from '../models';
import { buildApron, contactShadows } from './terminalApron';
import { TERMINAL_MODEL_NAMES, type TerminalAssets } from './terminalAssets';
import { TerminalBatch, type Built, type GroupName } from './terminalBatch';
import { buildDressing } from './terminalDressing';
import { GAME_MODELS, cabinEnds, furnish, type Sources } from './terminalFurnish';
import { LAMPS } from './terminalLight';
import { BEACONS, buildStaging } from './terminalStaging';
import type { Pour } from './terminalModels';
import { CEILING, buildShell } from './terminalShell';
import { buildSigns, signSurfaces } from './terminalSigns';
import { pictureSheet, type PictureSheet } from './terminalSheet';
import { createSurfaces } from './terminalSurfaces';
import { inSight, sightFrom } from './terminalSight';
import { zoneAt } from './terminalZones';

// The terminal inside and out behind its front wall, built over the shared layout. The building is there at once; the furniture arrives with its files.

export interface TerminalOptions {
  // Touch or software GL: no small goods, no real lamps.
  lite: boolean;
  // Where the camera looks: what is behind it is left out. Not for a scene with shadows, which fall forward from there.
  gaze?: Gaze;
  // Where the game's own models come from; the loaded ones unless a test gives its own.
  game?: (key: ModelKey) => THREE.Object3D | null;
}

export interface Terminal {
  group: THREE.Group;
  // Draws everything again with the files that loaded; null draws the bare building.
  build(assets: TerminalAssets | null, light?: LightPack | null): void;
  // The patches the sun lays through the lattice.
  setSun(shines: boolean): void;
  // Whether anything of a group is drawn.
  shows(group: GroupName): boolean;
  // Leaves out what the camera cannot see through the building's openings, and draws what is far off more simply; the zone the player stands in is always drawn.
  update(camera: { x: number; y?: number; z: number }, player?: { x: number; y: number; z: number }): void;
  dispose(): void;
}

// The real lamps follow the camera from lantern to lantern and light only the characters: the building carries its light in its colours.
// The front wall, the outer walls and the glass are seen from either side.
const SHELL = ['hall', 'lounge', 'baggage', 'outside', 'apron'] as const;
const REAL_LAMPS = 4;
const LAMP_INTENSITY = 5;
// How big a thing looks (its radius over its distance) when it is drawn in full, in between, and at all.
export const TERMINAL_STEPS: Record<'phone' | 'desktop', DetailSteps> = { phone: { full: 0.2, mid: 0.055, gone: 0.006 }, desktop: { full: 0.12, mid: 0.032, gone: 0.003 } };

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
  let pieces: Built['pieces'] | null = null;
  let drawn: DetailMesh[] = [];
  const steps = TERMINAL_STEPS[options.lite ? 'phone' : 'desktop'];
  let sheet: PictureSheet | null = null;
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
    if (last) update(last);
  };

  const update = (camera: { x: number; y?: number; z: number }, player?: { x: number; y: number; z: number }) => {
    last = camera;
    const y = camera.y ?? 2;
    const eye = { x: camera.x, y, z: camera.z };
    const zone = zoneAt(eye.x, y, eye.z);
    const own = player ? zoneAt(player.x, player.y + 1, player.z) : null;
    const sight = sightFrom(eye);
    pieces?.choose(eye, steps, (group, bounds) => {
      if (options.gaze?.sees(eye, bounds) === false) return false;
      if (group === own) return true;
      if (group === 'roof') return y < CEILING && (inSight(sight, 'hall', bounds) || inSight(sight, 'lounge', bounds));
      if (group === 'shell') return SHELL.some((side) => inSight(sight, side, bounds));
      return inSight(sight, group, bounds);
    });
    for (const mesh of drawn) {
      mesh.refresh();
      if (mesh.name === 'terminal:sun') mesh.visible = sun && mesh.geometry.drawRange.count > 0;
    }
    beacons.visible = sight.has('baggage');
    amber.color.setHex(Math.floor(performance.now() / 500) % 2 ? 0xffa21f : 0x5a3a10);
    if (lamps.length === 0) return;
    const indoors = zone !== 'outside' && zone !== 'apron';
    const near = indoors ? LAMPS.filter((l) => sight.has(l.zone)).sort((a, b) => Math.hypot(a.x - camera.x, a.y - y, a.z - camera.z) - Math.hypot(b.x - camera.x, b.y - y, b.z - camera.z)) : [];
    lamps.forEach((light, i) => {
      const lamp = near[i];
      light.intensity = lamp ? LAMP_INTENSITY : 0;
      if (lamp) light.position.set(lamp.x, lamp.y, lamp.z);
    });
  };

  const build = (assets: TerminalAssets | null, light: LightPack | null = null) => {
    if (disposed) return;
    clear();
    textured.clear();
    surfaces.zellige.map = assets?.textures.zellige ?? null;
    const batch = new TerminalBatch({ detailed: true });
    const game = options.game ?? instantiate;
    sheet?.texture.dispose();
    const pictured = assets ? [...TERMINAL_MODEL_NAMES.map((name) => assets.model(name)), ...Object.values(GAME_MODELS).map((key) => game(key)), game('airport.bin')] : [];
    sheet = pictureSheet(pictured.filter((root) => root !== null));
    const pour: Pour = { batch, s: surfaces, textured, light, sheet };
    const sources: Sources | null = assets ? { assets, game } : null;
    buildShell(batch, surfaces);
    buildSigns(batch, surfaces, signs);
    // The rest is poured once, with the files: they come a moment later, or are given up on.
    if (assets) {
      furnish(pour, sources, options.lite, signs);
      buildStaging(pour, options.lite, signs);
      cabinEnds(pour);
      buildDressing(pour, game, options.lite, signs);
      buildApron(pour);
      contactShadows(pour);
    }
    const built = batch.meshes({ shadows: !options.lite });
    pieces = built.pieces;
    drawn = built.meshes;
    for (const mesh of drawn) {
      mesh.gaze = options.gaze ?? null;
      meshes.add(mesh);
    }
    if (last) update(last);
  };

  build(null);
  return {
    group,
    build,
    shows: (group) => pieces?.list.some((piece, i) => piece.group === group && pieces!.levels[i]! >= 0) === true,
    setSun,
    update,
    dispose: () => {
      disposed = true;
      sheet?.texture.dispose();
      bulb.dispose();
      amber.dispose();
    },
  };
}

