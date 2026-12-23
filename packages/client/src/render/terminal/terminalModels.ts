import type { ZoneName } from '@lodgy/shared';
import * as THREE from 'three';
import type { GroupName, Surface, SurfaceKind } from './terminalBatch';
import type { TerminalBatch } from './terminalBatch';
import type { Surfaces } from './terminalSurfaces';

// Pours a loaded model into the batch: its colours become vertex colours, its pictures get a surface each.

export interface Pour {
  batch: TerminalBatch;
  s: Surfaces;
  textured: Map<string, Surface>;
}

function surfaceFor(p: Pour, material: THREE.MeshStandardMaterial, outdoors: boolean, twoSided: boolean): { surface: Surface; colour: number; gain?: number } {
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
  // Chooses the group and whether a part is outdoors by the name of the node it hangs under.
  route?: (names: readonly string[]) => { group: GroupName; zone: ZoneName; outdoors: boolean } | null;
}

export function pourModel(p: Pour, root: THREE.Object3D, matrix: THREE.Matrix4, group: GroupName, zone: ZoneName, options: PourOptions = {}): void {
  root.updateMatrixWorld(true);
  const world = new THREE.Matrix4();
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    const names: string[] = [];
    for (let o: THREE.Object3D | null = mesh; o; o = o.parent) names.push(o.name);
    const where = options.route?.(names) ?? { group, zone, outdoors: options.outdoors === true };
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const { surface, colour, gain } = surfaceFor(p, materials[0] as THREE.MeshStandardMaterial, where.outdoors, options.twoSided === true);
    world.multiplyMatrices(matrix, mesh.matrixWorld);
    p.batch.add(where.group, where.zone, surface, mesh.geometry, { matrix: world, colour, gain: (gain ?? 1) * (options.gain ?? 1) });
  });
}

export function boundsOf(root: THREE.Object3D): THREE.Box3 {
  root.updateMatrixWorld(true);
  return new THREE.Box3().setFromObject(root);
}
