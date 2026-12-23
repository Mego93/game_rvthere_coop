import { courseIds, getCourse, getCourseDef } from '@lodgy/shared';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { scatterDecor, seedFromId } from './decorScatter';
import { STOP_BUILDING, stopBuildingBox } from './stopBuilding';

describe('stop buildings', () => {
  it.each(courseIds())('%s: nothing of the scatter stands inside one', (id) => {
    const course = getCourse(id);
    const placed = scatterDecor(course, getCourseDef(id), seedFromId(id));
    let inside = 0;
    for (const stop of course.stops) {
      const box = stopBuildingBox(stop);
      const back = new THREE.Quaternion(box.rot.x, box.rot.y, box.rot.z, box.rot.w).invert();
      for (const p of placed) {
        const local = new THREE.Vector3(p.x - box.center.x, 0, p.z - box.center.z).applyQuaternion(back);
        if (Math.abs(local.x) <= STOP_BUILDING.depth / 2 + 0.5 && Math.abs(local.z) <= STOP_BUILDING.width / 2 + 0.5) inside++;
      }
    }
    expect(inside).toBe(0);
  }, 30_000);
});
