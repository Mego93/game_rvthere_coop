import { ARRIVAL_STREET, type StreetKind } from '@lodgy/shared';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { STREET_BUILDERS, STREET_MODELS } from './arrivalStreet';
import { loadManifestModel } from './modelTestHelper';

// What reaches out of its box above this height: crowns, arms, a jet, a parasol, a roof, a raised barrier.
const OVERHANGS: Partial<Record<StreetKind, number>> = { palm: 2, lamp: 2, flag: 2, fountain: 1, cafe: 1, 'trolley-shelter': 2, 'ticket-post': 1 };
const TOLERANCE = 0.1;
// Drawn by another item's model.
const PART_OF: Partial<Record<StreetKind, StreetKind>> = { 'flag-base': 'flag' };

// The drawn thing's points in its item's frame.
async function points(kind: StreetKind): Promise<THREE.Vector3[]> {
  const item = ARRIVAL_STREET.find((s) => s.kind === kind)!;
  const out: THREE.Vector3[] = [];
  const drawn = STREET_MODELS[kind];
  if (drawn) {
    const model = await loadManifestModel(drawn.key);
    const [ox, oz] = drawn.off ?? [0, 0];
    const [sx, sy, sz] = drawn.stretch ?? [1, 1, 1];
    const turn = new THREE.Matrix4()
      .makeRotationY(drawn.turn)
      .multiply(new THREE.Matrix4().makeScale(drawn.scale * sx, drawn.scale * sy, drawn.scale * sz))
      .multiply(new THREE.Matrix4().makeTranslation(-ox / sx, 0, -oz / sz));
    model.updateMatrixWorld(true);
    model.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      const at = mesh.geometry.getAttribute('position');
      for (let i = 0; i < at.count; i++) out.push(new THREE.Vector3().fromBufferAttribute(at, i).applyMatrix4(mesh.matrixWorld).applyMatrix4(turn));
    });
  }
  for (const { geometry } of STREET_BUILDERS[kind]?.(item, 0) ?? []) {
    const at = geometry.getAttribute('position');
    for (let i = 0; i < at.count; i++) out.push(new THREE.Vector3().fromBufferAttribute(at, i));
  }
  return out;
}

describe('the street\'s models and their boxes', () => {
  const kinds = [...new Set(ARRIVAL_STREET.map((s) => s.kind))];

  it.each(kinds)('%s: drawn and box agree within 10 cm', async (kind) => {
    const item = ARRIVAL_STREET.find((s) => s.kind === kind)!;
    if (PART_OF[kind]) {
      const foot = (await points(PART_OF[kind])).filter((p) => p.y > 0.2 && p.y < item.h + 0.05);
      const box = new THREE.Box3().setFromPoints(foot);
      expect(Math.max(Math.abs(box.min.x + item.w / 2), Math.abs(box.max.x - item.w / 2), Math.abs(box.min.z + item.d / 2), Math.abs(box.max.z - item.d / 2))).toBeLessThanOrEqual(TOLERANCE);
      return;
    }
    const all = await points(kind);
    const clear = OVERHANGS[kind];
    const low = clear === undefined ? all : all.filter((p) => p.y < clear && (kind !== 'flag' || p.y > 0.7));
    const box = new THREE.Box3().setFromPoints(low);
    const faces: [string, number][] = [['-x', box.min.x + item.w / 2], ['+x', box.max.x - item.w / 2], ['-z', box.min.z + item.d / 2], ['+z', box.max.z - item.d / 2]];
    for (const [face, over] of faces) expect(Math.abs(over), `${face} by ${over.toFixed(2)}`).toBeLessThanOrEqual(TOLERANCE);
    if (clear === undefined) expect(Math.abs(box.max.y - item.h), `top ${box.max.y.toFixed(2)} for ${item.h}`).toBeLessThanOrEqual(TOLERANCE);
  }, 60_000);
});
