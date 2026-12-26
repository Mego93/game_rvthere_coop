import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { LANE_CHUNK, LaneBatch } from './laneBatch';
import { laneLight, moodAt } from './laneLight';
import { LANE_AREAS } from './shared';

const plain = { key: 'plain', kind: 'baked', map: null } as const;
const glow = { key: 'glow', kind: 'glow', map: null } as const;
const boxAt = (batch: LaneBatch, x: number, surface: Parameters<LaneBatch['add']>[2] = plain) => batch.add('hall', 'hall', surface, new THREE.BoxGeometry(1, 1, 1), { matrix: new THREE.Matrix4().makeTranslation(x, 1, -2), colour: 0x808080 });

describe('the light in the colours', () => {
  it('gives each area a mood of its own and no hard edge between two', () => {
    const middles = LANE_AREAS.map((a) => moodAt((a.x0 + a.x1) / 2));
    expect(new Set(middles.map((m) => m.warm.toFixed(2))).size).toBeGreaterThan(2);
    for (const a of LANE_AREAS.slice(1)) {
      const [l, r] = [moodAt(a.x0 - 0.05), moodAt(a.x0 + 0.05)];
      expect(Math.abs(l.warm - r.warm)).toBeLessThan(0.05);
      expect(Math.abs(l.level - r.level)).toBeLessThan(0.05);
    }
  });

  it('is neither black nor burnt out anywhere, and brighter on top than underneath', () => {
    for (let x = 0; x <= 300; x += 3.7) {
      const up = laneLight(x, 1, -1, 0, 1, 0);
      const down = laneLight(x, 1, -1, 0, -1, 0);
      expect(up[1]).toBeGreaterThan(down[1]);
      for (const c of [...up, ...down]) {
        expect(c).toBeGreaterThan(0.2);
        expect(c).toBeLessThan(1.7);
      }
    }
  });
});

describe('the lane\'s batch', () => {
  it('pours everything on one stretch with one surface into one mesh', () => {
    const batch = new LaneBatch();
    boxAt(batch, 3);
    boxAt(batch, 5);
    boxAt(batch, 5, glow);
    boxAt(batch, 3 + LANE_CHUNK * 2);
    const meshes = [...batch.build({ shadows: false }).values()].flatMap((g) => g.children) as THREE.Mesh[];
    expect(meshes).toHaveLength(3);
    // One material a surface, whatever the stretch.
    expect(new Set(meshes.map((m) => m.material)).size).toBe(2);
  });
});
