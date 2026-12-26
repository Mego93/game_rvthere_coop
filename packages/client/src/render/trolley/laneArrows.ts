import * as THREE from 'three';

// Where the trolley and the friends out of the picture are: an arrow at the left or right edge for each.

export interface ArrowTarget {
  id: string;
  x: number;
  // The feet.
  y: number;
}

export interface EdgeArrow {
  id: string;
  side: 'left' | 'right';
  // 0 at the picture's top, 1 at its bottom.
  top: number;
  metres: number;
}

// He is out once his whole body is: half a metre past the edge.
const BODY = 0.5;
const LOWEST = 0.76;
const APART = 0.125;
const point = new THREE.Vector3();

export function edgeArrows(camera: THREE.Camera, targets: readonly ArrowTarget[]): EdgeArrow[] {
  const out: EdgeArrow[] = [];
  const middle = camera.position.x;
  for (const t of targets) {
    const side = t.x < middle ? 'left' : 'right';
    const inner = point.set(t.x + (side === 'left' ? BODY : -BODY), t.y + 0.8, 0).project(camera).x;
    if (Math.abs(inner) <= 1) continue;
    out.push({ id: t.id, side, top: 0, metres: Math.round(Math.abs(t.x - middle)) });
  }
  // The nearest stands at his own height by the floor, the others above him.
  for (const side of ['left', 'right'] as const) {
    out.filter((a) => a.side === side).sort((a, b) => a.metres - b.metres).forEach((a, i) => (a.top = LOWEST - i * APART));
  }
  return out;
}
