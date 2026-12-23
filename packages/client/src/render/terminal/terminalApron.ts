import { TERMINAL } from '@lodgy/shared';
import * as THREE from 'three';
import { furniture } from './terminalFurnish';
import type { Pour } from './terminalModels';
import { at, block, slab, shape, tube, type Brush } from './terminalShapes';
import { PALETTE } from './terminalShell';
import { zoneAt } from './terminalZones';

// Outside behind the terminal: the concrete stand with its paint, the fuel hose, the wheel chocks and the back of the building.

export const APRON_AREA = { x0: -110, x1: 110, z0: TERMINAL.z0 + 0.16, z1: 100 };

const HOSE: readonly (readonly [number, number])[] = [[-20.6, 45.5], [-18.5, 46.5], [-16.5, 49], [-14, 49.6], [-11.6, 51.4], [-10.6, 53]];

function facade(pen: Brush, p: Pour): void {
  const { s } = p;
  const z = TERMINAL.z0 + 0.18;
  // Arched windows along the ground floor, clear of the staff door.
  for (let x = -37; x <= 37; x += 4.6) {
    if (x > -33.5 && x < -26.5) continue;
    for (const [grow, colour, depth] of [[0.14, PALETTE.cream, 0.04], [0, PALETTE.night, 0.08]] as const) {
      const w = 1.1 + grow;
      const outline = new THREE.Shape();
      outline.moveTo(-w, 0.95 - grow);
      outline.lineTo(w, 0.95 - grow);
      outline.lineTo(w, 2.4);
      outline.quadraticCurveTo(w, 3.1 + grow, 0, 3.35 + grow);
      outline.quadraticCurveTo(-w, 3.1 + grow, -w, 2.4);
      shape(pen, s.lit, outline, depth, at(x, 0, z), colour);
    }
    block(pen, s.lit, x, 2.1, z + 0.05, 0.07, 2.3, 0.03, PALETTE.cream);
  }
  // Frames and piers on the lounge's wall of glass, and the roof's edge.
  for (let x = TERMINAL.x0; x <= TERMINAL.x1; x += 8) block(pen, s.lit, x, 4, z + 0.05, 0.5, 8, 0.24, PALETTE.ochre);
  block(pen, s.lit, 0, 4.15, z + 0.08, 80, 0.5, 0.2, PALETTE.cream);
  block(pen, s.lit, 0, 8.05, z + 0.05, 80.6, 0.5, 0.4, PALETTE.clay);
}

export function buildApron(p: Pour): void {
  const pen: Brush = { batch: p.batch, group: 'apron', zone: 'apron' };
  const { s } = p;
  const a = APRON_AREA;
  slab(pen, s.concrete, a.x0, a.x1, a.z0, a.z1, 0.05, 0xcfccc4, false, 12);
  const line = (x0: number, x1: number, z0: number, z1: number, colour: number) => slab(pen, s.paint, x0, x1, z0, z1, 0.062, colour, false, 12);
  // The lead-in line to the nose, with its stop bar.
  line(-16, 42, 57.9, 58.1, 0xf2c230);
  line(14.6, 14.9, 55.5, 60.5, 0xf2c230);
  // The stand's red safety line round the aircraft, and the white service road past it.
  for (const [x0, x1, z0, z1] of [[-37, 19, 36, 36.25], [-37, 19, 79.75, 80], [-37, -36.75, 36.25, 79.75], [18.75, 19, 36.25, 79.75]] as const) line(x0, x1, z0, z1, 0xc7462f);
  for (const z of [29.6, 33.4]) for (let x = -100; x < 100; x += 6) line(x, x + 3, z, z + 0.14, 0xf1eee4);
  for (let x = 22; x < 34; x += 1.6) line(x, x + 0.7, 39.5, 44, 0xf1eee4);
  // The fuel hose lying from the truck to under the wing.
  for (let i = 1; i < HOSE.length; i++) {
    const [ax, az] = HOSE[i - 1]!;
    const [bx, bz] = HOSE[i]!;
    const length = Math.hypot(bx - ax, bz - az);
    const geometry = new THREE.CylinderGeometry(0.06, 0.06, length + 0.06, 6);
    geometry.rotateX(Math.PI / 2);
    p.batch.add('apron', 'apron', s.lit, geometry, { matrix: at((ax + bx) / 2, 0.08, (az + bz) / 2, Math.atan2(bx - ax, bz - az)), colour: 0x23262a });
    geometry.dispose();
  }
  // Chocks at the main wheels.
  for (const z of [55.6, 60.4]) for (const x of [-10, -8]) block(pen, s.lit, x, 0.1, z, 0.28, 0.2, 0.6, 0xe0b23c);
  // Ground power unit beside the baggage carts is left to the carts; bollards mark the staff door.
  for (const x of [-31.6, -28.4]) tube(pen, s.lit, x, 0.45, 26.45, 0.09, 0.9, 0xf2c230, 8);
  facade(pen, p);
}

// Soft shadows under the furniture, the aircraft and the vehicles.
export function contactShadows(p: Pour): void {
  const shadow = (x: number, y: number, z: number, w: number, d: number, yaw: number, zone: Brush['zone']) => {
    const geometry = new THREE.PlaneGeometry(w, d);
    geometry.rotateX(-Math.PI / 2);
    p.batch.add(zone, zone, p.s.blob, geometry, { matrix: at(x, y, z, yaw) });
    geometry.dispose();
  };
  for (const f of furniture()) {
    if (f.kind === 'flight-board') continue;
    const floor = f.center.y - f.size.y / 2;
    const zone = zoneOfFurniture(f.center.x, floor, f.center.z);
    shadow(f.center.x, floor + (floor < 1 && f.center.z > TERMINAL.z0 ? 0.068 : 0.045), f.center.z, f.size.x * 1.45 + 0.2, f.size.z * 1.45 + 0.2, f.yaw, zone);
  }
  shadow(-7, 0.068, 58, 44, 7, 0, 'apron');
  shadow(-9, 0.068, 58, 9, 36, 0, 'apron');
}

function zoneOfFurniture(x: number, floor: number, z: number): Brush['zone'] {
  return zoneAt(x, floor + 0.2, z);
}
