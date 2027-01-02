import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { LaneBatch } from '../trolley/laneBatch';
import { TerminalBatch } from './terminalBatch';
import { ball, tube } from './terminalShapes';

const PLAIN = { key: 'plain', kind: 'baked', map: null } as const;
const triangles = (batch: TerminalBatch) => {
  for (const shape of [() => ball({ batch, group: 'shell', zone: 'hall' }, PLAIN, 1, 1, 1, 0.5), () => tube({ batch, group: 'shell', zone: 'hall' }, PLAIN, 1, 1, 1, 0.5, 1, 0xffffff, 12)]) shape();
  return batch.build({ shadows: false }).get('shell')!.children.reduce((sum, mesh) => sum + (mesh as THREE.Mesh).geometry.index!.count / 3, 0);
};

describe('the terminal\'s shapes', () => {
  const once = (new THREE.SphereGeometry(1, 8, 6).index!.count + new THREE.CylinderGeometry(1, 1, 1, 12).index!.count) / 3;

  it('are poured once in a batch that does not tell near from far, as the trolley run\'s', () => {
    expect(triangles(new TerminalBatch())).toBe(once);
    expect(triangles(new LaneBatch())).toBe(once);
  });

  it('have simpler versions beside them in the arrival\'s', () => {
    expect(triangles(new TerminalBatch({ detailed: true }))).toBeGreaterThan(once);
  });
});
