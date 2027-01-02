import type { ZoneName } from '@lodgy/shared';
import * as THREE from 'three';
import { EVERY, FAR, FULL, MID } from '../arrivalDetail';
import type { LightPack } from '../arrivalLight';
import type { GroupName, Surface, SurfaceKind } from './terminalBatch';
import type { TerminalBatch } from './terminalBatch';
import type { Cell, PictureSheet } from './terminalSheet';
import type { Surfaces } from './terminalSurfaces';

// Pours a loaded model into the batch: its colours become vertex colours, its pictures get a surface each.

export interface Pour {
  batch: TerminalBatch;
  s: Surfaces;
  textured: Map<string, Surface>;
  // The simpler versions of the models, once they are in.
  light?: LightPack | null;
  // The small pictures of the models put together; null draws each with its own.
  sheet?: PictureSheet | null;
}

function surfaceFor(p: Pour, material: THREE.MeshStandardMaterial, outdoors: boolean, twoSided: boolean): { surface: Surface; colour: number; gain?: number; cell?: Cell } {
  const colour = material.color.getHex();
  const map = material.map;
  if (!map && material.transparent && material.opacity < 0.6) return { surface: p.s.glass, colour: 0xbfe0ea };
  const glows = material.name === 'glow' || (material.emissive && material.emissive.getHex() !== 0);
  // A pierced or cut-out picture keeps its holes.
  const cutout = map !== null && material.transparent;
  if (!map) {
    // What glows keeps its own colour: the cabin's windows are sky blue, its strips warm.
    if (glows) return { surface: p.s.glow, colour };
    return { surface: outdoors ? (twoSided ? p.s.shell : p.s.lit) : p.s.plain, colour };
  }
  const kind: SurfaceKind = glows || cutout ? 'glow' : outdoors ? 'lit' : 'baked';
  const cell = p.sheet?.cellOf(map) ?? undefined;
  if (cell) return { surface: { key: `sheet:${kind}`, kind, map: p.sheet!.texture }, colour, cell };
  const key = `tex:${map.uuid}:${kind}`;
  let surface = p.textured.get(key);
  if (!surface) p.textured.set(key, (surface = { key, kind, map, cutout, doubleSide: cutout }));
  return { surface, colour, gain: cutout ? 1.5 : undefined };
}

export interface PourOptions {
  outdoors?: boolean;
  // Draws both faces of the parts outdoors, for a skin that is seen from either side.
  twoSided?: boolean;
  gain?: number;
  // The model's file, for its simpler versions.
  name?: string;
  // A model of the game's manifest: its file hangs under a root of its own, which sizes it.
  sized?: boolean;
  // Chooses the group and whether a part is outdoors by the name of the node it hangs under.
  route?: (names: readonly string[]) => { group: GroupName; zone: ZoneName; outdoors: boolean } | null;
}

export function pourModel(p: Pour, root: THREE.Object3D, matrix: THREE.Matrix4, group: GroupName, zone: ZoneName, options: PourOptions = {}): void {
  root.updateMatrixWorld(true);
  const light = options.name === undefined ? null : (p.light?.(options.name) ?? null);
  const file = options.sized ? (root.children[0] ?? root) : root;
  const world = new THREE.Matrix4();
  let i = 0;
  p.batch.one(() =>
    root.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      const names: string[] = [];
      for (let o: THREE.Object3D | null = mesh; o; o = o.parent) names.push(o.name);
      const where = options.route?.(names) ?? { group, zone, outdoors: options.outdoors === true };
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const material = materials[0] as THREE.MeshStandardMaterial;
      const parts = [light?.mid[i], light?.far[i]];
      const levels = [mesh.geometry, ...parts.map((part) => part?.geometry)];
      const alone = levels.some((geometry) => geometry && p.sheet && !p.sheet.fitted(geometry));
      const { surface, colour, gain, cell } = surfaceFor(alone ? { ...p, sheet: null } : p, material, where.outdoors, options.twoSided === true);
      const add = (geometry: THREE.BufferGeometry, place: THREE.Matrix4, level: number) =>
        p.batch.add(where.group, where.zone, surface, cell ? p.sheet!.fitted(geometry)! : geometry, { matrix: place, colour, gain: (gain ?? 1) * (options.gain ?? 1), levels: level, cell });
      const [mid, far] = parts;
      i++;
      add(mesh.geometry, world.multiplyMatrices(matrix, mesh.matrixWorld), mid && far ? FULL : EVERY);
      if (!mid || !far) return;
      for (const [part, level] of [[mid, MID], [far, FAR]] as const) add(part.geometry, world.multiplyMatrices(matrix, file.matrixWorld).multiply(part.matrix), level);
    }),
  );
}

export function boundsOf(root: THREE.Object3D): THREE.Box3 {
  root.updateMatrixWorld(true);
  return new THREE.Box3().setFromObject(root);
}
