import type { BuiltCourse } from '@lodgy/shared';

// Whether (x, z) is inside a wall box that reaches the height y.
export type WallLookup = (x: number, z: number, y: number) => boolean;

interface Wall {
  x: number;
  z: number;
  hx: number;
  hz: number;
  low: number;
  high: number;
  cos: number;
  sin: number;
}

const CELL = 4;
// Widens each wall's bounds so rounding at a cell's border can never drop it.
const SLACK = 1e-6;

const cache = new WeakMap<BuiltCourse, WallLookup>();

const keyOf = (i: number, j: number) => i * 65536 + j;

function build(course: BuiltCourse): WallLookup {
  const grid = new Map<number, Wall[]>();
  for (const box of course.walls) {
    const { center, halfExtents: h, rot } = box;
    const yaw = 2 * Math.atan2(rot.y, rot.w);
    const wall: Wall = { x: center.x, z: center.z, hx: h.x, hz: h.z, low: center.y - h.y - 0.02, high: center.y + h.y, cos: Math.cos(yaw), sin: Math.sin(yaw) };
    const ex = Math.abs(wall.cos) * h.x + Math.abs(wall.sin) * h.z + SLACK;
    const ez = Math.abs(wall.sin) * h.x + Math.abs(wall.cos) * h.z + SLACK;
    for (let i = Math.floor((center.x - ex) / CELL); i <= Math.floor((center.x + ex) / CELL); i++) {
      for (let j = Math.floor((center.z - ez) / CELL); j <= Math.floor((center.z + ez) / CELL); j++) {
        const list = grid.get(keyOf(i, j));
        if (list) list.push(wall);
        else grid.set(keyOf(i, j), [wall]);
      }
    }
  }
  return (x, z, y) => {
    const list = grid.get(keyOf(Math.floor(x / CELL), Math.floor(z / CELL)));
    if (!list) return false;
    for (const w of list) {
      if (y < w.low || y > w.high) continue;
      const dx = x - w.x;
      const dz = z - w.z;
      if (Math.abs(w.cos * dx - w.sin * dz) <= w.hx && Math.abs(w.sin * dx + w.cos * dz) <= w.hz) return true;
    }
    return false;
  };
}

export function wallsOf(course: BuiltCourse): WallLookup {
  let lookup = cache.get(course);
  if (!lookup) cache.set(course, (lookup = build(course)));
  return lookup;
}
