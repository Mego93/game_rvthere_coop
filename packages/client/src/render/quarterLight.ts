import { QUARTER_BOUNDS, QUARTER_DOOR, QUARTER_SOLIDS, QUARTER_TOWER, quarterHeight, type QuarterSolid } from '@lodgy/shared';

// The night's light baked over the plan of the quarter, in colour: what every lamp and lit front throws on the ground and the walls near it.
export interface QuarterGlow {
  x: number;
  z: number;
  radius: number;
  // 0..1 each.
  colour: readonly [number, number, number];
  strength: number;
}

export interface QuarterLight {
  data: Uint8Array;
  width: number;
  height: number;
  x0: number;
  z0: number;
  w: number;
  d: number;
}

export const LIGHT_TEXEL = 1.25;
// The alpha channel holds the ground's height, from HEIGHT_BASE over HEIGHT_SPAN metres.
export const HEIGHT_BASE = -1;
export const HEIGHT_SPAN = 8;

const LAMP = [1, 0.68, 0.34] as const;

export const lampGlows = (solids: readonly QuarterSolid[] = QUARTER_SOLIDS): QuarterGlow[] =>
  solids.filter((s) => s.key === 'quarter.lamp').map((s) => ({ x: s.x, z: s.z, radius: 17, colour: LAMP, strength: 1.25 }));

// The casino's front, the restaurant's door and the tower's floodlights; the scene adds its hotel doors and garden lanterns.
export const landmarkGlows = (): QuarterGlow[] => [
  { x: -205, z: -92, radius: 14, colour: [1, 0.25, 0.3], strength: 1.3 },
  { x: -205, z: -78, radius: 14, colour: [0.3, 1, 0.55], strength: 1.2 },
  { x: QUARTER_DOOR.x - 3, z: QUARTER_DOOR.z + 1, radius: 11, colour: [0.15, 0.35, 1], strength: 1.5 },
  { x: QUARTER_DOOR.x + 3, z: QUARTER_DOOR.z + 1, radius: 11, colour: [1, 0.12, 0.1], strength: 1.5 },
  { x: QUARTER_TOWER.x - 6, z: QUARTER_TOWER.z + 6, radius: 18, colour: [1, 0.72, 0.4], strength: 1.4 },
  { x: QUARTER_TOWER.x + 6, z: QUARTER_TOWER.z - 6, radius: 18, colour: [1, 0.72, 0.4], strength: 1.4 },
];

export function bakeQuarterLight(glows: readonly QuarterGlow[]): QuarterLight {
  const { x0, x1, z0, z1 } = QUARTER_BOUNDS;
  const w = x1 - x0;
  const d = z1 - z0;
  const width = Math.round(w / LIGHT_TEXEL);
  const height = Math.round(d / LIGHT_TEXEL);
  const lit = new Float32Array(width * height * 3);
  for (const glow of glows) {
    const i0 = Math.max(0, Math.floor((glow.x - glow.radius - x0) / LIGHT_TEXEL));
    const i1 = Math.min(width - 1, Math.ceil((glow.x + glow.radius - x0) / LIGHT_TEXEL));
    const j0 = Math.max(0, Math.floor((glow.z - glow.radius - z0) / LIGHT_TEXEL));
    const j1 = Math.min(height - 1, Math.ceil((glow.z + glow.radius - z0) / LIGHT_TEXEL));
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const far = Math.hypot(x0 + (i + 0.5) * LIGHT_TEXEL - glow.x, z0 + (j + 0.5) * LIGHT_TEXEL - glow.z) / glow.radius;
        if (far >= 1) continue;
        const reach = glow.strength * (1 - far * far) ** 2;
        for (let c = 0; c < 3; c++) lit[(j * width + i) * 3 + c]! += reach * glow.colour[c]!;
      }
    }
  }
  const data = new Uint8Array(width * height * 4);
  const byte = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 255);
  for (let j = 0; j < height; j++) {
    const floor = byte((quarterHeight(z0 + (j + 0.5) * LIGHT_TEXEL) - HEIGHT_BASE) / HEIGHT_SPAN);
    for (let i = 0; i < width; i++) {
      const k = j * width + i;
      for (let c = 0; c < 3; c++) data[k * 4 + c] = byte(1 - Math.exp(-lit[k * 3 + c]! * 1.2));
      data[k * 4 + 3] = floor;
    }
  }
  return { data, width, height, x0, z0, w, d };
}
