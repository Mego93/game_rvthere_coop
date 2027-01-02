import { getCourse, type BuiltCourse } from '@lodgy/shared';
import { describe, expect, it } from 'vitest';
import { arrivalKerbs, arrivalMarkings } from './arrivalMarkings';
import { arrivalSurfaces } from './arrivalSurfaces';
import { wallsOf } from './arrivalWalls';

const arrival = getCourse('arrival');

function brute(course: BuiltCourse, x: number, z: number, y: number): boolean {
  for (const w of course.walls) {
    if (y < w.center.y - w.halfExtents.y - 0.02 || y > w.center.y + w.halfExtents.y) continue;
    const yaw = 2 * Math.atan2(w.rot.y, w.rot.w);
    const dx = x - w.center.x;
    const dz = z - w.center.z;
    const lx = Math.cos(yaw) * dx - Math.sin(yaw) * dz;
    const lz = Math.sin(yaw) * dx + Math.cos(yaw) * dz;
    if (Math.abs(lx) <= w.halfExtents.x && Math.abs(lz) <= w.halfExtents.z) return true;
  }
  return false;
}

// FNV-1a over the JSON, so that any changed digit changes the pin.
const hash = (value: unknown): string => {
  let h = 0x811c9dc5;
  for (const c of JSON.stringify(value)) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193);
  return (h >>> 0).toString(16);
};

describe('arrival wall lookup', () => {
  it('answers as a walk over every wall does, over the course and beyond its edges', () => {
    const index = wallsOf(arrival);
    const wrong: string[] = [];
    for (let x = -150; x <= 150; x += 1.37) {
      for (let z = -200; z <= 90; z += 1.91) {
        for (const y of [-1, 0.05, 0.2, 1.3, 4.2, 8, 30]) if (index(x, z, y) !== brute(arrival, x, z, y)) wrong.push(`${x},${z},${y}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it('agrees on and just off every wall\'s corners, edges and heights, rotated walls among them', () => {
    const index = wallsOf(arrival);
    expect(arrival.walls.some((w) => Math.abs(w.rot.y) > 0.01 && Math.abs(Math.abs(w.rot.y) - Math.SQRT1_2) > 0.01)).toBe(true);
    const wrong: string[] = [];
    let hits = 0;
    for (const w of arrival.walls) {
      const yaw = 2 * Math.atan2(w.rot.y, w.rot.w);
      const h = w.halfExtents;
      for (const su of [-1.0001, -1, -0.9999, 0, 0.9999, 1, 1.0001]) {
        for (const sv of [-1.0001, -1, -0.9999, 0, 0.9999, 1, 1.0001]) {
          const x = w.center.x + Math.cos(yaw) * su * h.x + Math.sin(yaw) * sv * h.z;
          const z = w.center.z - Math.sin(yaw) * su * h.x + Math.cos(yaw) * sv * h.z;
          for (const y of [w.center.y - h.y - 0.02, w.center.y - h.y - 0.021, w.center.y, w.center.y + h.y, w.center.y + h.y + 1e-6]) {
            const expected = brute(arrival, x, z, y);
            if (expected) hits++;
            if (index(x, z, y) !== expected) wrong.push(`${x},${z},${y}`);
          }
        }
      }
    }
    expect(wrong).toEqual([]);
    expect(hits).toBeGreaterThan(1000);
  });

  it('is built once a course', () => {
    expect(wallsOf(arrival)).toBe(wallsOf(arrival));
  });

  it('leaves the surfaces, the markings and the kerbs exactly as they were', () => {
    const surfaces = arrivalSurfaces(arrival);
    const marks = arrivalMarkings(arrival, 4301);
    const other = arrivalMarkings(arrival, 7);
    const kerbs = arrivalKerbs(arrival);
    expect([surfaces.length, hash(surfaces), marks.length, hash(marks), other.length, hash(other), kerbs.length, hash(kerbs)]).toEqual(PINNED);
  });
});

const PINNED = [114, '25f78011', 1239, 'd83ee6a7', 1239, '21bb0b04', 59, 'eb436cc7'];
