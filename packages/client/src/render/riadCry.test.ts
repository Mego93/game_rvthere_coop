import { RIAD_TABLES } from '@lodgy/shared';
import * as THREE from 'three';
import { expect, test } from 'vitest';
import { cryAt } from './riadActing';
import { massageCamera } from './riadScene';

test('a friend sees his own cry: by the pillow, in the upper half of his picture, over no lane', () => {
  RIAD_TABLES.forEach((table, i) => {
    const at = cryAt(table);
    // The pillow is at the table's north end.
    expect(at.distanceTo(new THREE.Vector3(table.x, table.y + 0.8, table.z - 0.8)), `table ${i}`).toBeLessThan(1.2);
    for (const aspect of [1280 / 720, 844 / 390, 667 / 375]) {
      const shot = massageCamera(i);
      const camera = new THREE.PerspectiveCamera(shot.fov, aspect, 0.1, 100);
      camera.position.copy(shot.position);
      camera.lookAt(shot.target);
      camera.updateMatrixWorld();
      const seen = at.clone().project(camera);
      expect(seen.z, `table ${i}`).toBeLessThan(1);
      expect(seen.y, `table ${i} at ${aspect.toFixed(2)}`).toBeGreaterThan(0.25);
      expect(seen.y).toBeLessThan(0.7);
      expect(Math.abs(seen.x), `table ${i} at ${aspect.toFixed(2)}`).toBeLessThan(0.45);
    }
  });
});
