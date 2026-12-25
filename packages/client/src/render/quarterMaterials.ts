import * as THREE from 'three';
import { groundTexture, type TextureSet } from './groundTextures';
import type { QuarterMaterial } from './quarterKit';
import { HEIGHT_BASE, HEIGHT_SPAN, type QuarterLight } from './quarterLight';
import { painted, type Paint } from './soukPaint';

export interface QuarterMaterials {
  get(name: QuarterMaterial): THREE.MeshStandardMaterial;
  // Lights any material the quarter draws from the baked plan.
  patch(material: THREE.Material): void;
  dispose(): void;
}

// Columns and rows of the windows' sheet.
export const WINDOW_COLUMNS = 4;
export const WINDOW_ROWS = 2;

const grain: Paint = (c, s, r) => {
  c.fillStyle = '#e8e2da';
  c.fillRect(0, 0, s, s);
  for (let i = 0; i < 60; i++) {
    const x = r() * s;
    const y = r() * s;
    const radius = s * (0.04 + r() * 0.14);
    const soft = c.createRadialGradient(x, y, 0, x, y, radius);
    const tone = r() < 0.55 ? '120,92,72' : '255,250,240';
    soft.addColorStop(0, `rgba(${tone},0.2)`);
    soft.addColorStop(1, `rgba(${tone},0)`);
    c.fillStyle = soft;
    c.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
  for (let i = 0; i < s * s * 0.12; i++) {
    c.fillStyle = r() < 0.5 ? 'rgba(110,88,70,0.16)' : 'rgba(255,255,255,0.2)';
    c.fillRect(r() * s, r() * s, 1 + r() * 2, 1 + r() * 2);
  }
};

// Cut stones in courses.
const ashlar: Paint = (c, s, r) => {
  c.fillStyle = '#8d7d6c';
  c.fillRect(0, 0, s, s);
  const rows = 6;
  const h = s / rows;
  for (let j = 0; j < rows; j++) {
    for (let x = -r() * h; x < s; ) {
      const w = h * (1.2 + r() * 1.2);
      const tone = 200 + r() * 45;
      c.fillStyle = `rgb(${tone},${tone * 0.95},${tone * 0.88})`;
      for (const ox of [0, x < 0 ? s : 0]) c.fillRect(x + ox + 1.5, j * h + 1.5, w - 3, h - 3);
      x += w;
    }
  }
};

// Glazed tiles set in eight-pointed stars.
const zellige: Paint = (c, s, r) => {
  c.fillStyle = '#e9e1cd';
  c.fillRect(0, 0, s, s);
  const n = 4;
  const step = s / n;
  const inks = ['#1d5f8a', '#1f7a5c', '#b5862c', '#8c2f2a', '#22344f'];
  for (let j = 0; j <= n; j++) {
    for (let i = 0; i <= n; i++) {
      for (const [dx, dy, size] of [[0, 0, 0.44], [0.5, 0.5, 0.22]] as const) {
        const x = (i + dx) * step;
        const y = (j + dy) * step;
        c.fillStyle = inks[(i % n) * 2 % inks.length === 0 ? (j % n) % inks.length : ((i % n) + (j % n) * 2) % inks.length]!;
        for (const turn of [0, Math.PI / 4]) {
          c.save();
          c.translate(x, y);
          c.rotate(turn);
          c.fillRect(-step * size * 0.7, -step * size * 0.7, step * size * 1.4, step * size * 1.4);
          c.restore();
        }
        c.fillStyle = '#efe8d6';
        c.beginPath();
        c.arc(x, y, step * size * 0.3, 0, Math.PI * 2);
        c.fill();
      }
    }
  }
  for (let i = 0; i < 300; i++) {
    c.fillStyle = `rgba(255,255,255,${r() * 0.12})`;
    c.fillRect(r() * s, r() * s, 2, 2);
  }
};

// Rooms behind their windows: a sheet of eight, each drawn differently, with frame and glazing bars.
const windows: Paint = (c, s, r) => {
  const w = s / WINDOW_COLUMNS;
  const h = s / WINDOW_ROWS;
  for (let j = 0; j < WINDOW_ROWS; j++) {
    for (let i = 0; i < WINDOW_COLUMNS; i++) {
      const k = j * WINDOW_COLUMNS + i;
      const x = i * w;
      const y = j * h;
      const room = c.createLinearGradient(x, y, x, y + h);
      const dark = k >= 6;
      room.addColorStop(0, dark ? '#1c2740' : '#fff0c4');
      room.addColorStop(0.5, dark ? '#0d1424' : k === 3 ? '#8fb4ff' : '#f2b661');
      room.addColorStop(1, dark ? '#070a12' : '#7a4a22');
      c.fillStyle = room;
      c.fillRect(x, y, w, h);
      if (!dark) {
        // A lamp, and what stands before it.
        const lamp = c.createRadialGradient(x + w * (0.3 + r() * 0.4), y + h * 0.3, 0, x + w * 0.5, y + h * 0.35, w * 0.6);
        lamp.addColorStop(0, 'rgba(255,248,220,0.85)');
        lamp.addColorStop(1, 'rgba(255,220,150,0)');
        c.fillStyle = lamp;
        c.fillRect(x, y, w, h);
      }
      if (k === 0 || k === 4) {
        // Curtains drawn back.
        c.fillStyle = k === 0 ? '#9a2f24' : '#e8d9b8';
        for (const side of [0, 1]) {
          c.beginPath();
          const at = x + side * w;
          const inward = side ? -1 : 1;
          c.moveTo(at, y);
          c.lineTo(at + inward * w * 0.42, y);
          c.quadraticCurveTo(at + inward * w * 0.1, y + h * 0.55, at + inward * w * 0.3, y + h);
          c.lineTo(at, y + h);
          c.fill();
        }
      } else if (k === 1) {
        // A lattice of turned wood.
        c.strokeStyle = 'rgba(70,35,12,0.85)';
        c.lineWidth = w / 40;
        for (let a = -h; a < w + h; a += w / 7) {
          c.beginPath();
          c.moveTo(x + a, y);
          c.lineTo(x + a + h, y + h);
          c.moveTo(x + a + h, y);
          c.lineTo(x + a, y + h);
          c.save();
          c.stroke();
          c.restore();
        }
      } else if (k === 2) {
        // A plant and somebody at the table.
        c.fillStyle = 'rgba(40,28,14,0.75)';
        for (let n = 0; n < 22; n++) {
          c.beginPath();
          c.ellipse(x + w * 0.25 + (r() - 0.5) * w * 0.3, y + h * 0.72 - r() * h * 0.25, w * 0.07, w * 0.025, r() * Math.PI, 0, Math.PI * 2);
          c.fill();
        }
        c.beginPath();
        c.arc(x + w * 0.7, y + h * 0.6, w * 0.09, 0, Math.PI * 2);
        c.fill();
        c.fillRect(x + w * 0.58, y + h * 0.68, w * 0.24, h * 0.32);
      } else if (k === 5) {
        // Slatted shutters, half open.
        c.fillStyle = 'rgba(30,60,70,0.9)';
        for (let n = 0; n < 9; n++) c.fillRect(x, y + (n * h) / 9, w * 0.45, h / 14);
      } else if (dark) {
        c.fillStyle = 'rgba(160,190,255,0.14)';
        c.beginPath();
        c.moveTo(x + w * 0.1, y + h);
        c.lineTo(x + w * 0.55, y);
        c.lineTo(x + w * 0.75, y);
        c.lineTo(x + w * 0.3, y + h);
        c.fill();
      }
      c.fillStyle = '#3a2718';
      for (const [bx, by, bw, bh] of [[0, 0, w, h * 0.04], [0, h * 0.96, w, h * 0.04], [0, 0, w * 0.05, h], [w * 0.95, 0, w * 0.05, h], [w * 0.475, 0, w * 0.05, h], [0, h * 0.27, w, h * 0.028]] as const) c.fillRect(x + bx, y + by, bw, bh);
    }
  }
};

// One leaf, pointed at both ends, with its midrib.
function blade(c: CanvasRenderingContext2D, x: number, y: number, long: number, turn: number, tone: number): void {
  const [dx, dy] = [(Math.cos(turn) * long) / 2, (Math.sin(turn) * long) / 2];
  const [wx, wy] = [-dy * 0.62, dx * 0.62];
  c.fillStyle = `rgb(${tone},${tone},${tone * 0.94})`;
  c.beginPath();
  c.moveTo(x - dx, y - dy);
  c.quadraticCurveTo(x + wx, y + wy, x + dx, y + dy);
  c.quadraticCurveTo(x - wx, y - wy, x - dx, y - dy);
  c.fill();
  c.strokeStyle = `rgb(${tone * 0.6},${tone * 0.6},${tone * 0.56})`;
  c.lineWidth = Math.max(1, long * 0.05);
  c.beginPath();
  c.moveTo(x - dx, y - dy);
  c.lineTo(x + dx, y + dy);
  c.stroke();
}

// A clump of leaves with holes between them and a lobed, ragged edge, so that a card never reads as a disc or a square; drawn pale, so that the tint makes it green, olive or flower-red.
const leaves: Paint = (c, s, r) => {
  c.clearRect(0, 0, s, s);
  const lobes = [r() * 6.3, r() * 6.3];
  for (let i = 0; i < 300; i++) {
    const a = r() * Math.PI * 2;
    // Full enough within to hold its shape far off, where the picture is drawn small.
    const edge = s * (0.34 + 0.07 * Math.sin(a * 3 + lobes[0]!) + 0.04 * Math.sin(a * 5 + lobes[1]!));
    const d = Math.sqrt(r()) * edge;
    blade(c, s / 2 + Math.cos(a) * d, s / 2 + Math.sin(a) * d, s * (0.085 + r() * 0.055), a + (r() - 0.5) * 2.4, 140 + r() * 115);
  }
};

// The leaves of a garden seen from above, where the ground has no picture of its own.
const undergrowth: Paint = (c, s, r) => {
  c.fillStyle = 'rgb(120,126,110)';
  c.fillRect(0, 0, s, s);
  for (let i = 0; i < 420; i++) {
    const [x, y, long, turn, tone] = [r() * s, r() * s, s * (0.05 + r() * 0.05), r() * Math.PI * 2, 100 + r() * 155];
    // Drawn over the far edge too, so that the picture repeats without a seam.
    for (const ox of [-s, 0, s]) for (const oy of [-s, 0, s]) blade(c, x + ox, y + oy, long, turn, tone);
  }
};

// Wet patches on the asphalt that catch the lamps, and a faint shine all over it.
const SHEEN = `
float quarterWet = smoothstep(0.56, 0.74, quarterNoise(vQuarterPos.xz * 0.16) * 0.65 + quarterNoise(vQuarterPos.xz * 0.61) * 0.35);
outgoingLight += quarterAt.rgb * (0.045 + 0.2 * quarterWet) + vec3(0.01, 0.014, 0.035) * quarterWet;
`;

const NOISE = `
float quarterHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float quarterNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(quarterHash(i), quarterHash(i + vec2(1.0, 0.0)), f.x), mix(quarterHash(i + vec2(0.0, 1.0)), quarterHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
`;

// By night the lamps and a blue fill do the lighting; by day the sun does, and the lamps only warm what is near them.
const lamplight = (day: boolean) => `
vec4 quarterAt = texture2D(quarterLight, (vQuarterPos.xz + vQuarterNormal.xz * 0.6 - quarterArea.xy) / quarterArea.zw);
float quarterAbove = vQuarterPos.y - (quarterAt.a * ${HEIGHT_SPAN.toFixed(1)} + (${HEIGHT_BASE.toFixed(1)}));
outgoingLight += diffuseColor.rgb * (quarterAt.rgb * ${day ? '0.55' : '2.9'} * (1.0 - 0.8 * smoothstep(3.0, 10.0, quarterAbove))${day ? '' : ' + vec3(0.075, 0.08, 0.15)'});
`;

// By day in the rain: the asphalt and the paving darkened by the water, and puddles that give the grey sky back.
const soaked = (dark: number, mirror: number) => `
float quarterWet = smoothstep(0.55, 0.6, quarterNoise(vQuarterPos.xz * 0.3) * 0.62 + quarterNoise(vQuarterPos.xz * 0.95) * 0.38);
vec3 quarterWay = normalize(vQuarterPos - cameraPosition);
float quarterGlance = pow(1.0 - clamp(-quarterWay.y, 0.0, 1.0), 4.0);
outgoingLight = mix(outgoingLight * ${dark.toFixed(2)}, vec3(0.2, 0.25, 0.32), 0.45 * quarterGlance * ${mirror.toFixed(2)});
// A puddle gives back the sky, and under it the dark fronts of the houses with their lit windows.
float quarterTurn = atan(quarterWay.z, quarterWay.x);
// Rings where the drops land, each square of ground in its own time.
vec2 quarterCell = vQuarterPos.xz * 2.6;
float quarterDrop = quarterHash(floor(quarterCell));
float quarterAge = fract(quarterTime * 1.5 + quarterDrop * 7.0);
float quarterRing = (1.0 - smoothstep(0.0, 0.07, abs(length(fract(quarterCell) - 0.5) - quarterAge * 0.45))) * (1.0 - quarterAge);
float quarterUp = -quarterWay.y + (quarterNoise(vQuarterPos.xz * 3.1) - 0.5) * 0.025 + quarterRing * 0.09;
float quarterRoofs = 0.07 + 0.3 * quarterNoise(vec2(quarterTurn * 7.0, 3.0));
float quarterGlint = step(0.74, quarterNoise(vec2(quarterTurn * 34.0, quarterUp * 26.0))) * step(quarterUp, quarterRoofs);
vec3 quarterSeen = mix(vec3(0.1, 0.055, 0.04), vec3(0.13, 0.17, 0.235), smoothstep(quarterRoofs - 0.02, quarterRoofs + 0.02, quarterUp));
quarterSeen += vec3(0.55, 0.33, 0.12) * quarterGlint;
// Looked straight down at, water is dark and clear; only far off is it a mirror.
float quarterMirror = 0.16 + 0.74 * pow(1.0 - clamp(-quarterWay.y, 0.0, 1.0), 3.0);
quarterSeen *= 0.75 + 0.5 * quarterNoise(vec2(quarterTurn * 5.0, quarterUp * 7.0));
outgoingLight = mix(outgoingLight, outgoingLight * 0.55 * (1.0 - quarterMirror) + quarterSeen * quarterMirror, quarterWet);
outgoingLight += vec3(0.09, 0.12, 0.16) * quarterRing * quarterWet;
outgoingLight += quarterAt.rgb * (0.015 + 0.035 * quarterWet);
`;

// A sign's plate is drawn thinner as the eye comes to it, and not at all right before it.
export const SIGN_FADE = [2, 3.2] as const;
const NEAR_SIGN = `
if (smoothstep(${SIGN_FADE[0].toFixed(1)}, ${SIGN_FADE[1].toFixed(1)}, distance(vQuarterPos, cameraPosition)) <= fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard;
`;

// Seconds, for the rings on the wet ground.
export const quarterRainTime = { value: 0 };

export function createQuarterMaterials(lite: boolean, flat: boolean, light: QuarterLight, signs: THREE.Texture | null, day = false): QuarterMaterials {
  const size = lite ? 256 : 512;
  const lightTexture = new THREE.DataTexture(light.data, light.width, light.height, THREE.RGBAFormat);
  lightTexture.magFilter = lightTexture.minFilter = THREE.LinearFilter;
  lightTexture.needsUpdate = true;
  const uniforms = { quarterLight: { value: lightTexture }, quarterArea: { value: new THREE.Vector4(light.x0, light.z0, light.w, light.d) } };
  const patched = new WeakSet<THREE.Material>();
  const own: THREE.Texture[] = [];

  const patch = (material: THREE.Material) => {
    if (patched.has(material)) return;
    patched.add(material);
    const kind = material.userData.quarter as string | undefined;
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vQuarterPos;\nvarying vec3 vQuarterNormal;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvec4 quarterVertex = vec4(transformed, 1.0);\nvec3 quarterFacing = objectNormal;\n#ifdef USE_BATCHING\nquarterVertex = batchingMatrix * quarterVertex;\nquarterFacing = mat3(batchingMatrix) * quarterFacing;\n#endif\n#ifdef USE_INSTANCING\nquarterVertex = instanceMatrix * quarterVertex;\nquarterFacing = mat3(instanceMatrix) * quarterFacing;\n#endif\nvQuarterPos = (modelMatrix * quarterVertex).xyz;\nvQuarterNormal = normalize(mat3(modelMatrix) * quarterFacing);');
      let fragment = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vQuarterPos;\nvarying vec3 vQuarterNormal;\nuniform sampler2D quarterLight;\nuniform vec4 quarterArea;')
        .replace('#include <opaque_fragment>', `${lamplight(day)}${day ? (kind === 'road' ? soaked(0.34, 0.6) : kind === 'pave' ? soaked(0.52, 0.4) : '') : kind === 'road' ? SHEEN : ''}#include <opaque_fragment>`);
      if (kind === 'road' || (day && kind === 'pave')) fragment = fragment.replace('uniform sampler2D quarterLight;', `uniform sampler2D quarterLight;${day ? 'uniform float quarterTime;' : ''}${NOISE}`);
      if (day) shader.uniforms.quarterTime = quarterRainTime;
      if (kind === 'sign') fragment = fragment.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>${NEAR_SIGN}`);
      // What shines does so in its own colour.
      const shine = kind === 'glow' ? (day ? '0.9' : '1.5') : kind === 'window' ? (day ? '0.22' : '1.25') : kind === 'sign' ? (day ? '0.12' : '0.75') : kind === 'water' ? (day ? '0.1' : '0.5') : null;
      if (shine) fragment = fragment.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vColor.rgb * ${shine};`);
      shader.fragmentShader = fragment;
    };
    material.customProgramCacheKey = () => `quarter-${kind ?? 'lit'}${day ? '-day' : ''}`;
  };

  let seed = 900;
  // Painted at every quality: without its picture a card of leaves is a solid square.
  const paint = (p: Paint, s = size, repeat = true) => {
    const texture = painted(s, ++seed, p, repeat);
    if (texture) own.push(texture);
    return texture;
  };
  const ground = (set: TextureSet) => (flat ? null : groundTexture(set, 'diffuse'));
  const bumps = (set: TextureSet) => (flat || lite ? null : groundTexture(set, 'normal'));
  const make: Record<QuarterMaterial, () => THREE.MeshStandardMaterialParameters> = {
    render: () => ({ map: paint(grain), roughness: 0.95 }),
    stone: () => ({ map: paint(ashlar, size / 2), roughness: 0.85 }),
    tile: () => ({ map: paint(zellige, size / 2), roughness: 0.3, metalness: 0.1 }),
    wood: () => ({ roughness: 0.7 }),
    metal: () => ({ roughness: 0.4, metalness: 0.55 }),
    window: () => {
      const sheet = paint(windows, size * 2, false);
      return { map: sheet, emissive: 0xffffff, emissiveMap: sheet, roughness: 0.2 };
    },
    glow: () => ({ emissive: 0xffffff, roughness: 0.7 }),
    leaf: () => ({ map: paint(leaves, size / 2, false), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 1 }),
    sign: () => ({ map: signs, emissive: 0xffffff, emissiveMap: signs, roughness: 0.6, alphaTest: 0.5 }),
    decal: () => ({ roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    road: () => ({ map: ground('asphalt'), normalMap: bumps('asphalt'), roughness: 0.75 }),
    pave: () => ({ map: ground('paving-pavers'), normalMap: bumps('paving-pavers'), roughness: 0.85 }),
    soil: () => ({ map: ground('red-earth'), roughness: 1 }),
    grass: () => ({ map: ground('grass') ?? paint(undergrowth, size / 2), roughness: 1 }),
    water: () => ({ emissive: 0xffffff, roughness: 0.08, metalness: 0.5 }),
  };
  const made = new Map<QuarterMaterial, THREE.MeshStandardMaterial>();
  return {
    get(name) {
      let material = made.get(name);
      if (!material) {
        const params = make[name]();
        // three warns for an undefined or null map given to the constructor.
        for (const key of Object.keys(params) as (keyof typeof params)[]) if (params[key] === null) delete params[key];
        material = new THREE.MeshStandardMaterial({ ...params, vertexColors: true });
        material.name = name;
        material.userData.quarter = name;
        patch(material);
        made.set(name, material);
      }
      return material;
    },
    patch,
    dispose() {
      lightTexture.dispose();
      for (const texture of own) texture.dispose();
      for (const material of made.values()) material.dispose();
    },
  };
}
