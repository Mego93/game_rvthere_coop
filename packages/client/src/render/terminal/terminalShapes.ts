import type { ZoneName } from '@lodgy/shared';
import * as THREE from 'three';
import { EVERY, FAR, FULL, MID } from '../arrivalDetail';
import type { AddOptions, GroupName, Surface, TerminalBatch } from './terminalBatch';

// The simple solids everything built in code is made of.

export interface Brush {
  batch: TerminalBatch;
  group: GroupName;
  zone: ZoneName;
}

const Y = new THREE.Vector3(0, 1, 0);

export const at = (x: number, y: number, z: number, yaw = 0): THREE.Matrix4 => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(Y, yaw), new THREE.Vector3(1, 1, 1));

function pour(brush: Brush, surface: Surface, geometry: THREE.BufferGeometry, options: AddOptions): void {
  brush.batch.add(brush.group, brush.zone, surface, geometry, options);
  geometry.dispose();
}

const cells = (size: number, step: number) => Math.max(1, Math.min(96, Math.ceil(size / step)));

// A box by its middle, cut finely enough along its long sides to hold the light's pools.
export function block(brush: Brush, surface: Surface, x: number, y: number, z: number, w: number, h: number, d: number, colour?: number, yaw = 0, gain?: number): void {
  const step = Math.max(w, h, d) > 3 ? 1.5 : 100;
  pour(brush, surface, new THREE.BoxGeometry(w, h, d, cells(w, step), cells(h, step), cells(d, step)), { matrix: at(x, y, z, yaw), colour, gain });
}

export function tube(brush: Brush, surface: Surface, x: number, y: number, z: number, radius: number, height: number, colour?: number, segments = 10, top = radius, gain?: number): void {
  const far = Math.max(5, Math.ceil(segments / 2));
  const levels = brush.batch.detailed && far < segments ? FULL | MID : EVERY;
  pour(brush, surface, new THREE.CylinderGeometry(top, radius, height, segments), { matrix: at(x, y, z), colour, gain, levels });
  if (levels !== EVERY) pour(brush, surface, new THREE.CylinderGeometry(top, radius, height, far, 1), { matrix: at(x, y, z), colour, gain, levels: FAR });
}

export function ball(brush: Brush, surface: Surface, x: number, y: number, z: number, radius: number, colour?: number, gain?: number): void {
  for (const [across, down, levels] of brush.batch.detailed ? ([[8, 6, FULL], [7, 5, MID], [5, 4, FAR]] as const) : ([[8, 6, EVERY]] as const)) pour(brush, surface, new THREE.SphereGeometry(radius, across, down), { matrix: at(x, y, z), colour, gain, levels });
}

// A flat rectangle facing up (or down), cut into cells of about `step` metres.
export function slab(brush: Brush, surface: Surface, x0: number, x1: number, z0: number, z1: number, y: number, colour?: number, down = false, step = 1.4): void {
  const geometry = new THREE.PlaneGeometry(x1 - x0, z1 - z0, cells(x1 - x0, step), cells(z1 - z0, step));
  geometry.rotateX(down ? Math.PI / 2 : -Math.PI / 2);
  pour(brush, surface, geometry, { matrix: at((x0 + x1) / 2, y, (z0 + z1) / 2), colour });
}

// An upright rectangle facing (sin yaw, cos yaw), with the whole map or the given cell of it on it.
export function panel(brush: Brush, surface: Surface, x: number, y: number, z: number, w: number, h: number, yaw: number, options: { colour?: number; cell?: readonly [number, number, number, number]; gain?: number } = {}): void {
  const geometry = new THREE.PlaneGeometry(w, h, cells(w, 1.4), cells(h, 1.4));
  if (options.cell) {
    const [u0, v0, u1, v1] = options.cell;
    const uv = geometry.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0));
  }
  pour(brush, surface, geometry, { matrix: at(x, y, z, yaw), colour: options.colour, gain: options.gain });
}

export function ring(brush: Brush, surface: Surface, x: number, y: number, z: number, radius: number, thick: number, colour?: number, arc = Math.PI * 2, turn = 0): void {
  const geometry = new THREE.TorusGeometry(radius, thick, 6, 18, arc);
  geometry.rotateX(-Math.PI / 2);
  pour(brush, surface, geometry, { matrix: at(x, y, z, turn), colour });
}

export function shape(brush: Brush, surface: Surface, outline: THREE.Shape, depth: number, matrix: THREE.Matrix4, colour?: number): void {
  const geometry = new THREE.ExtrudeGeometry(outline, { depth, bevelEnabled: false, curveSegments: 10 });
  geometry.translate(0, 0, -depth / 2);
  pour(brush, surface, geometry, { matrix, colour });
}
