import * as THREE from 'three';
import { groundTexture } from './groundTextures';
import { HEIGHT_BASE, HEIGHT_SPAN, type SoukLight } from './soukLightmap';
import { paintSheet, SHEET_COLUMNS } from './soukSheet';
import { painted, type Paint } from './soukPaint';

export type SoukMaterialName = 'plaster' | 'paving' | 'stone' | 'wood' | 'fabric' | 'art' | 'plain' | 'metal' | 'glass' | 'pierced' | 'glow' | 'decal' | 'puddle';

export interface SoukMaterials {
  get(name: SoukMaterialName): THREE.MeshStandardMaterial;
  // Lights any material the souk draws from the baked plan.
  patch(material: THREE.Material): void;
  setNight(on: boolean): void;
  night: { value: number };
  lightTexture: THREE.DataTexture;
}

// Metres of world a tiled picture covers.
export const TILE: Partial<Record<SoukMaterialName, number>> = { plaster: 3.2, paving: 1.7, stone: 1.6, wood: 1.1, fabric: 0.9 };

const grain = (base: string, spots: readonly string[], density: number): Paint => (c, s, r) => {
  c.fillStyle = base;
  c.fillRect(0, 0, s, s);
  for (let i = 0; i < s * s * density; i++) {
    c.fillStyle = spots[Math.floor(r() * spots.length)]!;
    c.fillRect(r() * s, r() * s, 1 + r() * 2, 1 + r() * 2);
  }
};

// Lime render: broad soft patches, trowel grain, a few cracks and places where it has flaked.
const plaster: Paint = (c, s, r) => {
  grain('#e9e2da', ['rgba(120,100,80,0.10)', 'rgba(255,255,255,0.16)'], 0.14)(c, s, r);
  const wrap = (x: number, y: number, draw: (x: number, y: number) => void) => {
    for (const dx of [-s, 0, s]) for (const dy of [-s, 0, s]) draw(x + dx, y + dy);
  };
  for (let i = 0; i < 46; i++) {
    const radius = s * (0.05 + r() * 0.16);
    const tone = r() < 0.55 ? '110,88,70' : '255,250,240';
    wrap(r() * s, r() * s, (x, y) => {
      const soft = c.createRadialGradient(x, y, 0, x, y, radius);
      soft.addColorStop(0, `rgba(${tone},0.16)`);
      soft.addColorStop(1, `rgba(${tone},0)`);
      c.fillStyle = soft;
      c.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    });
  }
  c.strokeStyle = 'rgba(90,70,55,0.28)';
  c.lineWidth = Math.max(1, s / 400);
  for (let i = 0; i < 7; i++) {
    let x = r() * s;
    let y = r() * s;
    c.beginPath();
    c.moveTo(x, y);
    for (let k = 0; k < 9; k++) c.lineTo((x += (r() - 0.5) * s * 0.06), (y += r() * s * 0.04));
    c.stroke();
  }
  for (let i = 0; i < 5; i++) {
    const x = s * (0.1 + r() * 0.8);
    const y = s * (0.1 + r() * 0.8);
    c.fillStyle = 'rgba(160,110,80,0.22)';
    c.beginPath();
    for (let k = 0; k < 12; k++) c.lineTo(x + Math.cos(k / 1.91) * s * 0.04 * (0.5 + r()), y + Math.sin(k / 1.91) * s * 0.03 * (0.5 + r()));
    c.fill();
  }
};

const planks: Paint = (c, s, r) => {
  const w = s / 5;
  for (let i = 0; i < 5; i++) {
    const tone = 0.82 + r() * 0.3;
    c.fillStyle = `rgb(${196 * tone},${160 * tone},${124 * tone})`;
    c.fillRect(i * w, 0, w, s);
    for (let k = 0; k < 34; k++) {
      c.fillStyle = `rgba(70,45,25,${0.1 + r() * 0.25})`;
      c.fillRect(i * w + r() * w, r() * s, 1, 10 + r() * s * 0.3);
    }
    c.fillStyle = 'rgba(40,25,12,0.7)';
    c.fillRect(i * w, 0, 2, s);
  }
};

const weave: Paint = (c, s, r) => {
  grain('#e8e4dc', ['rgba(80,70,60,0.14)', 'rgba(255,255,255,0.3)'], 0.2)(c, s, r);
  c.fillStyle = 'rgba(80,65,50,0.12)';
  for (let y = 0; y < s; y += 4) c.fillRect(0, y, s, 1);
  for (let x = 0; x < s; x += 4) c.fillRect(x, 0, 1, s);
  for (let i = 0; i < 4; i++) {
    c.fillStyle = 'rgba(90,60,40,0.10)';
    c.fillRect(0, (i * s) / 4 + 6, s, s / 24);
  }
};

// Flagstones of uneven size in offset courses, worn smooth in places.
const flags: Paint = (c, s, r) => {
  c.fillStyle = '#6d5a48';
  c.fillRect(0, 0, s, s);
  const rows = 5;
  const h = s / rows;
  for (let j = 0; j < rows; j++) {
    let x = -r() * h;
    while (x < s) {
      const w = h * (0.7 + r() * 0.9);
      const tone = 0.84 + r() * 0.26;
      const stone = (ox: number) => {
        c.fillStyle = `rgb(${190 * tone},${163 * tone},${134 * tone})`;
        c.beginPath();
        c.roundRect(ox + 2, j * h + 2, w - 4, h - 4, h * 0.16);
        c.fill();
      };
      stone(x);
      if (x < 0) stone(x + s);
      for (let k = 0; k < 90; k++) {
        c.fillStyle = r() < 0.5 ? 'rgba(90,70,50,0.14)' : 'rgba(255,240,215,0.12)';
        c.fillRect(((x + r() * w) % s + s) % s, j * h + 3 + r() * (h - 8), 1 + r() * 3, 1 + r() * 2);
      }
      x += w;
    }
  }
};

// Brass pierced with a pattern of small holes; `holes` paints only the light that comes through.
const pierced = (holes: boolean): Paint => (c, s) => {
  c.fillStyle = holes ? '#161008' : '#a9813e';
  c.fillRect(0, 0, s, s);
  c.fillStyle = holes ? '#ffffff' : '#ffe9b0';
  const step = s / 8;
  for (let j = 0; j < 8; j++) {
    for (let i = 0; i < 8; i++) {
      const x = (i + (j % 2) * 0.5 + 0.25) * step;
      const y = (j + 0.5) * step;
      c.beginPath();
      c.arc(x, y, step * ((i + j) % 3 === 0 ? 0.3 : 0.17), 0, Math.PI * 2);
      c.fill();
    }
  }
  c.strokeStyle = holes ? '#161008' : '#6e5022';
  c.lineWidth = s / 40;
  for (let y = 0; y <= s; y += s / 2) {
    c.beginPath();
    c.moveTo(0, y);
    c.lineTo(s, y);
    c.stroke();
  }
};

const LAMP = 'vec3(1.0, 0.60, 0.28) * 1.4';

export function createSoukMaterials(lite: boolean, light: SoukLight): SoukMaterials {
  const size = lite ? 256 : 512;
  const night = { value: 0 };
  const lightTexture = new THREE.DataTexture(light.data, light.width, light.height, THREE.RGBAFormat);
  lightTexture.magFilter = lightTexture.minFilter = THREE.LinearFilter;
  lightTexture.needsUpdate = true;
  const area = { value: new THREE.Vector4(light.x0, light.z0, light.w, light.d) };
  const uniforms = { soukNight: night, soukLight: { value: lightTexture }, soukArea: area };
  const patched = new WeakSet<THREE.Material>();

  const patch = (material: THREE.Material) => {
    if (patched.has(material)) return;
    patched.add(material);
    const kind = material.userData.souk as string | undefined;
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vSoukPos;\nvarying vec3 vSoukNormal;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvec4 soukVertex = vec4(transformed, 1.0);\nvec3 soukFacing = objectNormal;\n#ifdef USE_BATCHING\nsoukVertex = batchingMatrix * soukVertex;\nsoukFacing = mat3(batchingMatrix) * soukFacing;\n#endif\nvSoukPos = (modelMatrix * soukVertex).xyz;\nvSoukNormal = mat3(modelMatrix) * soukFacing;');
      let fragment = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vSoukPos;\nvarying vec3 vSoukNormal;\nuniform float soukNight;\nuniform sampler2D soukLight;\nuniform vec4 soukArea;')
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
vec4 soukAt = texture2D(soukLight, (vSoukPos.xz + vSoukNormal.xz * 0.3 - soukArea.xy) / soukArea.zw);
float soukAbove = vSoukPos.y - (soukAt.b * ${HEIGHT_SPAN.toFixed(1)} + (${HEIGHT_BASE.toFixed(1)}));
diffuseColor.rgb *= 1.0 - (1.0 - soukAt.a) * (1.0 - smoothstep(0.1, 1.5, soukAbove));
diffuseColor.rgb *= mix(1.0, mix(0.8, 1.1, soukAt.g), (1.0 - soukNight) * (1.0 - smoothstep(3.6, 4.6, soukAbove)));${
            kind === 'plaster'
              ? `
float soukLine = 0.7 + 0.14 * sin(vSoukPos.x * 2.9 + vSoukPos.z * 2.3) * sin(vSoukPos.x * 1.3 - vSoukPos.z * 3.7);
diffuseColor.rgb *= mix(vec3(0.66, 0.54, 0.5), vec3(1.0), smoothstep(soukLine - 0.05, soukLine + 0.05, soukAbove));`
              : ''
          }`,
        )
        .replace('#include <opaque_fragment>', `outgoingLight += (1.0 - soukNight) * diffuseColor.rgb * vec3(0.16, 0.11, 0.06) * soukAt.r * (1.0 - smoothstep(2.9, 5.4, soukAbove));
outgoingLight += soukNight * diffuseColor.rgb * (${LAMP} * soukAt.r * soukAt.r * (1.0 - smoothstep(2.9, 5.4, soukAbove)) + vec3(0.015, 0.03, 0.09));\n#include <opaque_fragment>`);
      // Glowing parts shine in their own colour: by day a little, after dark fully.
      if (kind === 'glow' || kind === 'pierced') fragment = fragment.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vColor.rgb * mix(${kind === 'glow' ? '0.06, 1.5' : '0.45, 2.6'}, soukNight);`);
      shader.fragmentShader = fragment;
    };
    material.customProgramCacheKey = () => `souk-${kind ?? 'lit'}`;
  };

  let seed = 300;
  const paint = (p: Paint, s = size, repeat = true) => painted(s, ++seed, p, repeat);
  const copyOfGround = () => {
    const found = groundTexture('paving-pavers', 'normal');
    if (!found || lite) return null;
    const copy = found.clone();
    copy.userData = {};
    return copy;
  };
  const made = new Map<SoukMaterialName, THREE.MeshStandardMaterial>();
  let art: THREE.Texture | null | undefined;
  const sheet = () => (art === undefined ? (art = paint(paintSheet, (lite ? 128 : 256) * SHEET_COLUMNS, false)) : art);
  const make: Record<SoukMaterialName, () => THREE.MeshStandardMaterialParameters> = {
    plaster: () => ({ map: paint(plaster), roughness: 0.95 }),
    paving: () => ({ map: paint(flags), normalMap: copyOfGround(), roughness: 0.88 }),
    stone: () => ({ map: paint(flags, size / 2), roughness: 0.85 }),
    wood: () => ({ map: paint(planks, size / 2), roughness: 0.75 }),
    fabric: () => ({ map: paint(weave, size / 2), roughness: 1, side: THREE.DoubleSide, forceSinglePass: true }),
    art: () => ({ map: sheet(), roughness: 0.85, alphaTest: 0.4 }),
    plain: () => ({ roughness: 0.82 }),
    metal: () => ({ roughness: 0.32, metalness: 0.72 }),
    glass: () => ({ roughness: 0.04, metalness: 0.3, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }),
    pierced: () => ({ map: paint(pierced(false), 128), emissive: 0xffffff, emissiveMap: paint(pierced(true), 128), roughness: 0.45, metalness: 0.4 }),
    glow: () => ({ emissive: 0xffffff, roughness: 0.7 }),
    decal: () => ({ map: sheet(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, roughness: 0.9 }),
    puddle: () => ({ roughness: 0.03, metalness: 0.55, transparent: true, opacity: 0.45, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }),
  };
  const get = (name: SoukMaterialName) => {
    let material = made.get(name);
    if (!material) {
      const params = make[name]();
      // three warns for an undefined or null map given to the constructor.
      for (const key of Object.keys(params) as (keyof typeof params)[]) if (params[key] === null) delete params[key];
      material = new THREE.MeshStandardMaterial({ ...params, vertexColors: true });
      material.name = name;
      material.userData.souk = name;
      patch(material);
      made.set(name, material);
    }
    return material;
  };
  return { get, patch, night, lightTexture, setNight: (on) => (night.value = on ? 1 : 0) };
}
