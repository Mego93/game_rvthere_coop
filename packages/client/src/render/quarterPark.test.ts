import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { QuarterKit } from './quarterKit';
import { furniture } from './quarterPark';

describe('park furniture', () => {
  test.each([...(['quarter.bench', 'quarter.hedge'] as const).flatMap((key) => [[key, 2.4, 0.7, 0.9], [key, 0.7, 2.4, 1.1]] as const), ['quarter.kiosk', 3, 3, 3] as const])('%s %f by %f by %f stays within 10 cm of its box and fills it', (key, w, d, h) => {
    const build = { kit: new QuarterKit(), halos: [], plants: [], glows: [] };
    furniture(build, { key, x: -30, z: -190, w, d, h, floor: 3.4 }, 0);
    const drawn = [...build.kit.bounds.values()];
    expect(drawn).toHaveLength(1);
    const box = new THREE.Box3(new THREE.Vector3(-30 - w / 2, 3.4, -190 - d / 2), new THREE.Vector3(-30 + w / 2, 3.4 + h, -190 + d / 2));
    expect(box.clone().expandByScalar(0.1 + 1e-6).containsBox(drawn[0]!.box)).toBe(true);
    for (const axis of ['x', 'z'] as const) expect(drawn[0]!.box.max[axis] - drawn[0]!.box.min[axis]).toBeGreaterThan((axis === 'x' ? w : d) - 0.2);
    expect(drawn[0]!.box.max.y).toBeGreaterThan(3.4 + h - 0.2);
  });
});
