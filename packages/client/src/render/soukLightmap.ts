import { SOUK_BOUNDS, SOUK_BUILDINGS, soukInside } from '@lodgy/shared';
import { awnings, lamps, soukOpen, walkHeight, type Lamp } from './soukDressing';

// The souk's light baked over the plan: r the lamps at night, g the sun through the awnings by day, b the paving's height, a the shade at the foot of the walls.
export interface SoukLight {
  data: Uint8Array;
  width: number;
  height: number;
  // The rectangle it covers.
  x0: number;
  z0: number;
  w: number;
  d: number;
}

export const LIGHT_TEXELS = 6;
export const HEIGHT_BASE = -2;
export const HEIGHT_SPAN = 8;
const MARGIN = 2;
// Where the midday sun comes from, per metre of height.
const SUN = { x: 0.5, z: 0.33 };
const WALL = 4.5;
// Light still reaches this far into a wall, for the recesses.
const INTO_WALL = 1.1;

export function bakeLight(found: readonly Lamp[] = lamps()): SoukLight {
  const x0 = SOUK_BOUNDS.x0 - MARGIN;
  const z0 = SOUK_BOUNDS.z0 - MARGIN;
  const w = SOUK_BOUNDS.x1 - SOUK_BOUNDS.x0 + MARGIN * 2;
  const d = SOUK_BOUNDS.z1 - SOUK_BOUNDS.z0 + MARGIN * 2;
  const width = Math.round(w * LIGHT_TEXELS);
  const height = Math.round(d * LIGHT_TEXELS);
  const at = (i: number) => x0 + (i + 0.5) / LIGHT_TEXELS;
  const atZ = (j: number) => z0 + (j + 0.5) / LIGHT_TEXELS;
  const open = new Uint8Array(width * height);
  for (let j = 0; j < height; j++) for (let i = 0; i < width; i++) open[j * width + i] = soukOpen(at(i), atZ(j)) ? 1 : 0;
  const isOpen = (x: number, z: number) => {
    const i = Math.floor((x - x0) * LIGHT_TEXELS);
    const j = Math.floor((z - z0) * LIGHT_TEXELS);
    return i >= 0 && j >= 0 && i < width && j < height && open[j * width + i] === 1;
  };

  const lit = new Float32Array(width * height);
  for (const lamp of found) {
    const reach = lamp.radius * LIGHT_TEXELS;
    const ci = (lamp.x - x0) * LIGHT_TEXELS;
    const cj = (lamp.z - z0) * LIGHT_TEXELS;
    for (let j = Math.max(0, Math.floor(cj - reach)); j < Math.min(height, cj + reach); j++) {
      for (let i = Math.max(0, Math.floor(ci - reach)); i < Math.min(width, ci + reach); i++) {
        const x = at(i);
        const z = atZ(j);
        const far = Math.hypot(x - lamp.x, z - lamp.z);
        if (far >= lamp.radius) continue;
        let seen = true;
        for (let s = 0.4; s < far - INTO_WALL && seen; s += 0.4) seen = isOpen(lamp.x + ((x - lamp.x) * s) / far, lamp.z + ((z - lamp.z) * s) / far);
        if (seen) lit[j * width + i] = lit[j * width + i]! + lamp.strength * (1 - (far / lamp.radius) ** 2) ** 2;
      }
    }
  }

  const over = awnings();
  const data = new Uint8Array(width * height * 4);
  const byte = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 255);
  for (let j = 0; j < height; j++) {
    for (let i = 0; i < width; i++) {
      const x = at(i);
      const z = atZ(j);
      const k = j * width + i;
      const floor = walkHeight(x, z);
      let sun = 1;
      for (let h = 0.4; h < WALL - floor; h += 0.4) {
        const sx = x + SUN.x * h;
        const sz = z + SUN.z * h;
        if (!isOpen(sx, sz) && SOUK_BUILDINGS.some((r) => soukInside(r, sx, sz))) {
          sun = 0.25;
          break;
        }
      }
      for (const a of over) {
        const up = a.y - floor;
        const sx = x + SUN.x * up * 0.5;
        const sz = z + SUN.z * up * 0.5;
        if (sx < a.x0 || sx > a.x1 || sz < a.z0 || sz > a.z1) continue;
        const along = a.alongX ? sx : sz;
        const across = a.alongX ? sz : sx;
        if (a.kind === 'reed') sun = Math.min(sun, (along * 2.4 + across * 0.3) % 1 < 0 ? 0 : Math.abs((along * 2.4 + across * 0.3) % 1) < 0.42 ? 1 : 0.2);
        else if (a.kind === 'slats') sun = Math.min(sun, Math.abs((along * 1.25) % 1) < 0.5 ? 1 : 0.15);
        else sun = Math.min(sun, 0.3);
      }
      // Shade where a wall is near.
      let near = 0;
      if (open[k]) {
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          for (let s = 1; s <= 4; s++) {
            if (!isOpen(x + dx * s * 0.18, z + dz * s * 0.18)) {
              near = Math.max(near, 1 - (s - 1) / 4);
              break;
            }
          }
        }
      }
      data[k * 4] = byte(1 - Math.exp(-lit[k]! * 1.4));
      data[k * 4 + 1] = byte(sun);
      data[k * 4 + 2] = byte((floor - HEIGHT_BASE) / HEIGHT_SPAN);
      data[k * 4 + 3] = byte(1 - near * 0.45);
    }
  }
  return { data, width, height, x0, z0, w, d };
}
