import * as THREE from 'three';
import { hash, merged, noise, type Part } from '../campGeometry';
import { balloonMaterial, farBalloon } from './balloonShapes';
import { CLOTH_DESIGNS, clothAtlas } from './cloth';
import { SUN_AZIMUTH } from './dawnSky';
import { duneAt, fastNoise, FIELDS_Z, fieldDistance, GROUND_Y, GROVES, heightAt, LAND, plotAt, riverAt, smooth, trackAt, VILLAGES } from './landShape';

// The Agafay under the flight: stony hills, dry beds, tracks, groves, plots and earth villages, the Atlas under the sun, and far balloons.

const APRON = { from: 250, to: 900, sink: 7 };

type Rgb = [number, number, number];
const rgb = (hex: number): Rgb => [hex >> 16, (hex >> 8) & 0xff, hex & 0xff];
const EARTH = rgb(0xb28a66);
const PALE = rgb(0xd3b48c);
const GREY = rgb(0x978070);
const RUST = rgb(0x9c6244);
const BED = rgb(0xdcc6a2);
const BANK = rgb(0x7d5a42);
const SCRUB = rgb(0x7a7650);
const TRACK = rgb(0xe6cfa8);
const SAND = rgb(0xdcb98a);
const GROVE = rgb(0x776340);
const DUNE_LIT = rgb(0xecc58c);
const DUNE_SHADE = rgb(0x8a5744);
const SHADOW = rgb(0x4a3040);
const CROPS: readonly Rgb[] = [rgb(0x8a9040), rgb(0xc7a254), rgb(0xa06040), rgb(0x6f8a48)];

const blend = (out: Rgb, to: Rgb, amount: number) => {
  for (let i = 0; i < 3; i++) out[i] = out[i]! + (to[i]! - out[i]!) * amount;
};

// Where a palm stands: the same for the tree and for its shadow.
function palmSpots(count: number): { x: number; z: number; size: number; tall: number; yaw: number }[] {
  const which: number[] = GROVES.flatMap((g, i) => Array.from({ length: Math.floor(g.share * count) }, () => i));
  return which.map((grove, i) => {
    const g = GROVES[grove]!;
    const a = hash(i, 5) * Math.PI * 2;
    const r = Math.sqrt(hash(i, 6));
    const size = 0.75 + 0.6 * hash(i, 7);
    return { x: g.x + Math.cos(a) * r * g.rx, z: g.z + Math.sin(a) * r * g.rz, size, tall: size * (0.85 + 0.35 * hash(i, 8)), yaw: hash(i, 9) * Math.PI * 2 };
  });
}

interface Shade {
  x: number;
  z: number;
  // m along the way from the sun, and across it.
  along: number;
  across: number;
}

// The long shadows of a low sun: each palm's thin trunk with its crown at the end, and the houses' in the villages.
function shades(palmCount: number, sunX: number, sunZ: number): Shade[] {
  const out: Shade[] = [];
  const away = (x: number, z: number, at: number, along: number, across: number) => out.push({ x: x - sunX * at, z: z - sunZ * at, along, across });
  for (const p of palmSpots(palmCount)) {
    away(p.x, p.z, p.tall * 5, p.tall * 5, 0.7);
    away(p.x, p.z, p.tall * 11, p.size * 3.6, p.size * 2.2);
  }
  for (const v of VILLAGES) {
    for (let c = 0; c < v.houses / 3; c++) {
      const a = c * 2.4 + v.turn;
      const r = 9.5 * Math.sqrt(c);
      away(v.x + Math.cos(a) * r * 1.25, v.z + Math.sin(a) * r, 8, 9, 4);
    }
  }
  return out;
}

// The land's colours from above, painted once: finer than its triangles can show.
function paintLand(lite: boolean, palmCount: number): THREE.DataTexture {
  const width = lite ? 320 : 512;
  const height = lite ? 768 : 1280;
  const data = new Uint8Array(width * height * 4);
  const dx = (LAND.halfX * 2) / width;
  const dz = (LAND.to - LAND.from) / height;
  const sunX = Math.sin(SUN_AZIMUTH);
  const sunZ = -Math.cos(SUN_AZIMUTH);
  const cast = shades(palmCount, sunX, sunZ);
  // Small gullies, drawn lit from the sun's side.
  const crease = (x: number, z: number) => Math.abs(fastNoise(x + fastNoise(x, z, 27) * 16, z + fastNoise(z, x, 31) * 16, 19) - 0.5) * 2;
  for (let j = 0; j < height; j++) {
    const z = LAND.from + (j + 0.5) * dz;
    const groves = GROVES.filter((g) => Math.abs(g.z - z) < g.rz * 1.3);
    const villages = VILLAGES.filter((v) => Math.abs(v.z - z) < 40);
    const near = cast.filter((c) => Math.abs(c.z - z) < c.along + c.across);
    for (let i = 0; i < width; i++) {
      const x = -LAND.halfX + (i + 0.5) * dx;
      const colour: Rgb = [...EARTH];
      blend(colour, PALE, smooth(0.45, 0.72, fastNoise(x, z, 63)));
      blend(colour, GREY, smooth(0.5, 0.75, fastNoise(x + 400, z, 44)));
      blend(colour, RUST, smooth(0.6, 0.8, fastNoise(x - 300, z + 90, 71)) * 0.75);
      blend(colour, BANK, smooth(0.34, 0, crease(x, z)) * 0.24 * smooth(0.35, 0.65, fastNoise(x, z + 70, 29)));
      blend(colour, PALE, smooth(0.55, 0.9, crease(x + 4 * sunX, z + 4 * sunZ)) * 0.25);

      const river = riverAt(x, z) + (fastNoise(x, z, 9) - 0.5) * 7;
      if (river < 26) {
        blend(colour, BANK, smooth(17, 9, river) * 0.75);
        blend(colour, BED, smooth(9, 5.5, river));
        blend(colour, PALE, smooth(5.5, 0, river) * smooth(0.55, 0.3, fastNoise(x, z, 6)) * 0.6);
      }
      // How thick the scrub grows, for the shader's bushes: clumps along the beds, a few in the open.
      let scrub = smooth(0.5, 0.75, fastNoise(x + 90, z, 33)) * 0.14 + 0.02;
      scrub += smooth(21, 13, river) * smooth(3, 8, river) * smooth(0.32, 0.6, fastNoise(x, z, 17)) * 0.85;
      blend(colour, SCRUB, smooth(0.3, 0.9, scrub) * 0.28);

      for (const g of groves) {
        const d = Math.hypot((x - g.x) / g.rx, (z - g.z) / g.rz) + (fastNoise(x, z, 13) - 0.5) * 0.7;
        blend(colour, GROVE, smooth(1.15, 0.75, d) * 0.85);
        scrub += smooth(1.2, 0.7, d) * 0.45;
      }
      const dune = duneAt(x, z);
      if (dune) {
        // Pale and rising on the windward side, a sharp crest, and the slip face in shadow.
        const { share, phase } = dune;
        blend(colour, DUNE_LIT, share * (0.45 + 0.5 * smooth(0.1, 0.7, phase)) * smooth(0.76, 0.7, phase));
        blend(colour, DUNE_SHADE, share * smooth(0.7, 0.76, phase) * smooth(1, 0.8, phase) * 0.85);
        scrub *= 1 - share;
      }
      const plot = plotAt(x, z);
      if (plot) {
        // Some lie fallow.
        if (plot.kind > 0.2) {
          const crop: Rgb = [...CROPS[Math.floor(plot.kind * 97) % CROPS.length]!];
          blend(crop, EARTH, 0.15 + 0.3 * fastNoise(x, z, 4));
          blend(colour, crop, smooth(0.3, 1.1, plot.bank));
        }
        // A thin bank of earth round each.
        blend(colour, BANK, smooth(1.2, 0.4, plot.bank) * 0.8);
        scrub = Math.min(scrub, 0.02) + smooth(1, 0.2, plot.bank) * 0.12;
      }
      for (const v of villages) blend(colour, TRACK, smooth(34, 16, Math.hypot(x - v.x, z - v.z) + (fastNoise(x, z, 8) - 0.5) * 14) * 0.7);

      const track = trackAt(x, z) + (fastNoise(x, z, 11) - 0.5) * 1.2;
      blend(colour, TRACK, smooth(2.6, 1.1, track) * 0.85);
      // A pair of ruts.
      blend(colour, BANK, smooth(0.7, 0.1, Math.abs(track - 1)) * 0.3);

      const field = fieldDistance(x, z) + (fastNoise(x, z, 9) - 0.5) * 11;
      if (field < 34) {
        const sand: Rgb = [...SAND];
        blend(sand, PALE, smooth(0.4, 0.75, fastNoise(x, z, 6)));
        blend(colour, sand, smooth(34, 20, field) * 0.92);
      }
      scrub *= smooth(2, 4, track) * smooth(26, 40, field) * smooth(3, 7, river);
      let shade = 0;
      for (const c of near) {
        const u = (x - c.x) * sunX + (z - c.z) * sunZ;
        const v = (z - c.z) * sunX - (x - c.x) * sunZ;
        shade = Math.max(shade, smooth(1.3, 0.7, Math.hypot(u / c.along, v / Math.max(c.across, dx * 0.8))));
      }
      blend(colour, SHADOW, shade * 0.55);
      const o = (j * width + i) * 4;
      data[o] = colour[0];
      data[o + 1] = colour[1];
      data[o + 2] = colour[2];
      data[o + 3] = Math.min(1, scrub) * 255;
    }
  }
  const texture = new THREE.DataTexture(data, width, height, THREE.RGBAFormat);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = lite ? 2 : 8;
  // The plain beyond repeats the land, turned over at each edge.
  texture.wrapS = texture.wrapT = THREE.MirroredRepeatWrapping;
  texture.needsUpdate = true;
  return texture;
}

// Round bushes of two sizes, each with its shadow, where the land's alpha says scrub grows: crisp from the ground or the air.
const BUSHES = /* glsl */ `
vec3 bushHash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.103, 0.0973));
  q += dot(q, q.yxz + 33.33);
  return fract((q.xxy + q.yzz) * q.zyx);
}
vec3 bushes(vec3 ground, vec2 at, float cell, float density) {
  vec2 id = floor(at / cell);
  vec3 h = bushHash(id);
  vec2 p = at - (id + 0.32 + 0.36 * h.yz) * cell;
  float blur = max(length(fwidth(at)) * 0.7, 0.05);
  float r = cell * (0.1 + 0.2 * fract(h.x * 13.7));
  float here = step(h.x, density);
  // The shadow lies away from the low sun.
  float shade = here * smoothstep(r + blur, r - blur, length((p + vec2(0.57, -0.82) * r * 0.8) * vec2(1.0, 1.25)));
  float leaf = here * smoothstep(r + blur, r - blur, length(p) * (1.0 + 0.16 * sin(atan(p.y, p.x) * 5.0 + h.y * 30.0)));
  vec3 green = fract(h.x * 29.0) < 0.4 ? vec3(0.085, 0.11, 0.045) : fract(h.x * 29.0) < 0.75 ? vec3(0.17, 0.17, 0.11) : vec3(0.13, 0.12, 0.05);
  green *= 1.0 + 0.55 * dot(p / r, vec2(0.57, -0.82)) * step(length(p), r);
  vec3 near = mix(mix(ground, ground * 0.55, shade), green, leaf);
  // Too small to draw: their share of the colour.
  return mix(near, mix(ground, vec3(0.12, 0.13, 0.07), density * 0.13), smoothstep(cell * 0.18, cell * 0.55, blur));
}
`;

// Grain and small stones, tiling; 0.5 is no change.
function paintGrain(): THREE.DataTexture {
  const size = 256;
  const data = new Uint8Array(size * size * 4);
  // Value noise that meets itself at the edges.
  const tiled = (x: number, y: number, cells: number) => {
    const u = (x / size) * cells;
    const v = (y / size) * cells;
    const i = Math.floor(u);
    const j = Math.floor(v);
    const a = smooth(0, 1, u - i);
    const b = smooth(0, 1, v - j);
    const at = (p: number, q: number) => hash((p % cells) + cells * 3, (q % cells) + 1);
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const grain = 0.5 + (tiled(x, y, 17) - 0.5) * 0.24 + (tiled(x, y, 71) - 0.5) * 0.22 + (tiled(x, y, 5) - 0.5) * 0.14;
      // Pale stones, each with its shadow.
      const stone = smooth(0.7, 0.8, tiled(x, y, 37));
      const shadow = smooth(0.7, 0.8, tiled(x - 3, y + 3, 37)) * (1 - stone);
      const value = Math.min(1, Math.max(0, grain + stone * 0.2 - shadow * 0.22));
      data.set([value * 255, value * 255, value * 255, 255], (y * size + x) * 4);
    }
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.needsUpdate = true;
  return texture;
}

// The haze over the ground, violet in the middle distance and the sky's own at the far end.
const HAZE = /* glsl */ `
#ifdef USE_FOG
  float haze = smoothstep(fogNear, fogFar, vFogDepth);
  vec3 veil = mix(fogColor * vec3(0.72, 0.68, 0.92), fogColor, smoothstep(0.25, 0.8, haze));
  gl_FragColor.rgb = mix(gl_FragColor.rgb, veil, max(haze, extraHaze));
#endif
`;

// A Lambert material with violet in its shadows and the flight's haze for fog.
function dawnMaterial(params: THREE.MeshLambertMaterialParameters, extra: (shader: THREE.WebGLProgramParametersWithUniforms) => void = () => {}): THREE.MeshLambertMaterial {
  const material = new THREE.MeshLambertMaterial(params);
  material.onBeforeCompile = (shader) => {
    extra(shader);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * vec3(0.09, 0.065, 0.17);\n#include <opaque_fragment>')
      .replace('#include <fog_fragment>', shader.fragmentShader.includes('float extraHaze') ? HAZE : `float extraHaze = 0.0;\n${HAZE}`);
  };
  material.customProgramCacheKey = () => `flight-${extra.toString()}`;
  return material;
}

// Columns close together under the flight, wider apart to the sides.
function columns(step: number, growth: number): number[] {
  const out = [0];
  for (let x = 0, s = step; x < LAND.halfX; ) {
    if (x >= 80) s *= growth;
    x = Math.min(LAND.halfX, x + s);
    out.push(x);
  }
  return [...out.slice(1).reverse().map((x) => -x), ...out];
}

function ground(lite: boolean): THREE.BufferGeometry[] {
  const xs = columns(lite ? 10 : 6, lite ? 1.28 : 1.2);
  const step = lite ? 10 : 5.5;
  const tiles = 6;
  const rows = Math.ceil((LAND.to - LAND.from) / step / tiles);
  const dz = (LAND.to - LAND.from) / (rows * tiles);
  return Array.from({ length: tiles }, (_, tile) => {
    const position: number[] = [];
    const normal: number[] = [];
    const index: number[] = [];
    const n = new THREE.Vector3();
    for (let j = 0; j <= rows; j++) {
      const z = LAND.from + (tile * rows + j) * dz;
      for (const x of xs) {
        position.push(x, heightAt(x, z), z);
        // From the shape itself, so that the tiles meet without a seam.
        n.set(heightAt(x - 2, z) - heightAt(x + 2, z), 4, heightAt(x, z - 2) - heightAt(x, z + 2)).normalize();
        normal.push(n.x, n.y, n.z);
      }
    }
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < xs.length - 1; i++) {
        const a = j * xs.length + i;
        const c = a + xs.length;
        index.push(a, c, a + 1, a + 1, c, c + 1);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
    geometry.setIndex(index);
    geometry.computeBoundingSphere();
    return geometry;
  });
}

// The plain past the painted land, sunk under it; it rises to the mountains' feet as the balloon climbs.
function apron(): THREE.BufferGeometry {
  return new THREE.RingGeometry(APRON.from, APRON.to, 72, 10).rotateX(-Math.PI / 2).translate(0, -APRON.sink, 0);
}

// rise lifts the plain's outer rim alone.
function groundMaterial(map: THREE.Texture, grain: THREE.Texture, uniforms: { travel: { value: number }; rise: { value: number } }): THREE.MeshLambertMaterial {
  return dawnMaterial({}, (shader) => {
    Object.assign(shader.uniforms, uniforms, { landMap: { value: map }, grainMap: { value: grain } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float travel;\nuniform float rise;\nvarying vec2 vLand;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        transformed.y += rise * smoothstep(${APRON.from + 100}.0, ${APRON.to}.0, length(position.xz));
        vec4 at = modelMatrix * vec4(transformed, 1.0);
        vLand = vec2(at.x, at.z - travel);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D landMap;\nuniform sampler2D grainMap;\nvarying vec2 vLand;' + BUSHES)
      .replace(
        '#include <map_fragment>',
        `vec4 painted = texture2D(landMap, (vLand - vec2(${-LAND.halfX}.0, ${LAND.from}.0)) / vec2(${LAND.halfX * 2}.0, ${LAND.to - LAND.from}.0));
        vec3 land = painted.rgb;
        float fine = texture2D(grainMap, vLand / 6.5).r - 0.5;
        float broad = texture2D(grainMap, vLand / 41.0).r - 0.5;
        land *= 1.0 + fine * 0.9 + broad * 0.55;
        land = bushes(land, vLand, 4.3, painted.a * 0.8);
        diffuseColor.rgb = bushes(land, mat2(0.8, 0.6, -0.6, 0.8) * vLand, 2.3, painted.a * 0.7);`,
      );
  });
}

function palm(lite: boolean): THREE.BufferGeometry {
  const parts: Part[] = [];
  const trunk = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.25, 2.6, 0.1), new THREE.Vector3(0.75, 5.6, 0.15)]);
  const stem = new THREE.TubeGeometry(trunk, lite ? 4 : 5, 0.2, lite ? 5 : 6);
  parts.push({ geometry: stem, colour: 0x7a5a3c });
  const fronds = lite ? 7 : 9;
  const joints = lite ? 4 : 5;
  for (let k = 0; k < fronds; k++) {
    const a = (k / fronds) * Math.PI * 2 + hash(k, 3);
    const lift = 0.9 + 0.9 * (k % 3);
    const position: number[] = [];
    const index: number[] = [];
    for (let i = 0; i <= joints; i++) {
      const t = i / joints;
      const out = t * 3.4;
      const y = 5.65 + lift * t - (1.5 + lift) * t * t;
      // Leaflets to either side of the rib, hanging a little.
      const wide = 0.6 * Math.sin(Math.PI * Math.min(0.96, t * 0.85 + 0.1)) * (i % 2 === 0 ? 1 : 0.72);
      for (const side of [-1, 0, 1]) {
        position.push(0.75 + Math.cos(a) * out - Math.sin(a) * wide * side, y - Math.abs(side) * wide * 0.45, 0.15 + Math.sin(a) * out + Math.cos(a) * wide * side);
      }
    }
    for (let i = 0; i < joints; i++) {
      for (const s of [0, 1]) {
        const p = i * 3 + s;
        index.push(p, p + 3, p + 1, p + 1, p + 3, p + 4);
      }
    }
    const frond = new THREE.BufferGeometry();
    frond.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    frond.setIndex(index);
    frond.computeVertexNormals();
    parts.push({ geometry: frond, colour: k % 3 === 0 ? 0x4c6b2c : 0x5f7f34 });
  }
  return merged(parts);
}

function scatter(mesh: THREE.InstancedMesh, at: (i: number) => { x: number; z: number; scale: [number, number, number]; yaw: number; y?: number }): THREE.InstancedMesh {
  const matrix = new THREE.Matrix4();
  const turn = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < mesh.count; i++) {
    const p = at(i);
    matrix.compose(new THREE.Vector3(p.x, heightAt(p.x, p.z) + (p.y ?? 0), p.z), turn.setFromAxisAngle(up, p.yaw), new THREE.Vector3(...p.scale));
    mesh.setMatrixAt(i, matrix);
  }
  mesh.computeBoundingSphere();
  return mesh;
}

// Each grove gets its share of the palms.
function palms(geometry: THREE.BufferGeometry, material: THREE.Material, count: number): THREE.InstancedMesh {
  const spots = palmSpots(count);
  return scatter(new THREE.InstancedMesh(geometry, material, spots.length), (i) => {
    const { x, z, size, tall, yaw } = spots[i]!;
    return { x, z, scale: [size, tall, size], yaw, y: -0.2 };
  });
}

// Stones or tufts round the two fields, where they are seen from the ground.
function strewn(geometry: THREE.BufferGeometry, material: THREE.Material, count: number, seed: number, size: number, near: number, far: number): THREE.InstancedMesh {
  return scatter(new THREE.InstancedMesh(geometry, material, count), (i) => {
    const a = hash(i, seed) * Math.PI * 2;
    const r = near + (far - near) * hash(i, seed + 1) ** 1.5;
    const s = size * (0.35 + hash(i, seed + 2) ** 3 * 1.8);
    return { x: Math.cos(a) * r, z: FIELDS_Z[i % 2]! + Math.sin(a) * r, scale: [s, s * (0.6 + 0.4 * hash(i, seed + 3)), s], yaw: a * 7 };
  });
}

function stone(): THREE.BufferGeometry {
  const geometry = new THREE.SphereGeometry(1, 10, 7);
  const p = geometry.getAttribute('position');
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    // The same push for the corners that share a place.
    v.multiplyScalar(0.82 + 0.36 * noise(v.x * 3 + v.y * 5 + 9, v.z * 3 - v.y * 2, 2.1));
    p.setXYZ(i, v.x, v.y * 0.7, v.z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

function tuft(): THREE.BufferGeometry {
  const parts: Part[] = [];
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2;
    const lean = 0.35 + 0.45 * hash(k, 41);
    const tall = 0.7 + 0.6 * hash(k, 42);
    parts.push({ geometry: new THREE.ConeGeometry(0.07, tall, 3, 1, true).translate(0, tall / 2, 0).rotateZ(lean).rotateY(a), colour: k % 2 ? 0x8a8a4a : 0xa99a58 });
  }
  return merged(parts);
}

// The outline of a room's walls: a rectangle with soft corners, anticlockwise seen from above.
function footprint(hx: number, hz: number, r: number, steps: number): [number, number][] {
  return [[1, -1, 0], [-1, -1, 1], [-1, 1, 2], [1, 1, 3]].flatMap(([sx, sz, q]) =>
    Array.from({ length: steps + 1 }, (_, i): [number, number] => {
      const a = (q! + i / steps) * (Math.PI / 2);
      return [sx! * (hx - r) + Math.cos(a) * r, sz! * (hz - r) - Math.sin(a) * r];
    }),
  );
}

// A wall leans in by this much for each metre it rises.
const LEAN = 0.075;
// Wall's inset from the footprint, height, and colour.
type Ring = readonly [inset: number, y: number, colour: THREE.Color];

// Rammed-earth houses joined into clusters, their parapets round sunk roofs, some about a courtyard; a tower and a few domes to each village.
function villages(lite: boolean): THREE.BufferGeometry {
  const position: number[] = [];
  const normal: number[] = [];
  const colour: number[] = [];
  const at = new THREE.Matrix4();
  const up = new THREE.Vector3(0, 1, 0);
  const add = (geometry: THREE.BufferGeometry, tones: number[]) => {
    geometry.applyMatrix4(at);
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    const index = geometry.index?.array;
    position.push(...(flat.getAttribute('position').array as Float32Array));
    normal.push(...(flat.getAttribute('normal').array as Float32Array));
    const count = flat.getAttribute('position').count;
    for (let i = 0; i < count; i++) {
      const v = index ? index[i]! : i;
      colour.push(tones[v * 3]!, tones[v * 3 + 1]!, tones[v * 3 + 2]!);
    }
    geometry.dispose();
    flat.dispose();
  };
  const shape = (points: number[], index: number[], tones: number[]) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    add(geometry, tones);
  };
  // Bands between the rings of one outline: outward going up, inward going down.
  const bands = (hx: number, hz: number, r: number, rings: readonly Ring[]) => {
    const points: number[] = [];
    const tones: number[] = [];
    const index: number[] = [];
    let n = 0;
    for (const [inset, y, tone] of rings) {
      const outline = footprint(hx - inset, hz - inset, Math.max(0.2, r - inset * 0.5), 2);
      n = outline.length;
      for (const [x, z] of outline) {
        points.push(x, y, z);
        tones.push(tone.r, tone.g, tone.b);
      }
    }
    for (let j = 0; j < rings.length - 1; j++) {
      for (let i = 0; i < n; i++) {
        const a = j * n + i;
        const b = j * n + ((i + 1) % n);
        index.push(a, b, b + n, a, b + n, a + n);
      }
    }
    shape(points, index, tones);
  };
  const lid = (hx: number, hz: number, r: number, y: number, tone: THREE.Color) => {
    const outline = footprint(hx, hz, r, 2);
    shape(
      [0, y, 0, ...outline.flatMap(([x, z]) => [x, y, z])],
      outline.flatMap((_, i) => [0, i + 1, ((i + 1) % outline.length) + 1]),
      Array.from({ length: outline.length + 1 }, () => [tone.r, tone.g, tone.b]).flat(),
    );
  };
  const dark = new THREE.Color(0x35231f);
  // A door or window on the face that looks along `face` quarter turns from +z, following the lean.
  const opening = (hx: number, hz: number, face: number, along: number, y: number, w: number, h: number, arched: boolean) => {
    const out = (face % 2 === 0 ? hz : hx) + 0.035;
    const turn = (face * Math.PI) / 2;
    const rim: [number, number][] = [[-w / 2, 0], [w / 2, 0], [w / 2, h]];
    if (arched) for (const k of [0.25, 0.5, 0.75]) rim.push([(w / 2) * Math.cos(Math.PI * k), h + (w / 2) * Math.sin(Math.PI * k)]);
    rim.push([-w / 2, h]);
    const points = rim.flatMap(([u, v]) => {
      const z = out - (y + v) * LEAN;
      return [Math.cos(turn) * (along + u) + Math.sin(turn) * z, y + v, -Math.sin(turn) * (along + u) + Math.cos(turn) * z];
    });
    shape(points, rim.slice(2).flatMap((_, i) => [0, i + 1, i + 2]), rim.flatMap(() => [dark.r, dark.g, dark.b]));
  };

  const earths = [0xc58158, 0xb5704c, 0xd29c6e, 0xa9674a, 0xd8ad80].map((hex) => new THREE.Color(hex));
  const tint = (tone: THREE.Color, k: number) => tone.clone().multiplyScalar(k);
  const house = (w: number, d: number, h: number, tone: THREE.Color, court: boolean, seed: number) => {
    const hx = w / 2;
    const hz = d / 2;
    const r = 0.55 + 0.45 * hash(seed, 1);
    const top = h * LEAN;
    const wall: Ring[] = [
      [0, -1.4, tint(tone, 0.7)],
      [0, 0, tint(tone, 0.74)],
      [h * 0.22 * LEAN, h * 0.22, tone],
      [top, h, tint(tone, 1.04)],
      // The parapet's rounded coping.
      [top + 0.1, h + 0.16, tint(tone, 1.22)],
      [top + 0.3, h + 0.1, tint(tone, 1.16)],
    ];
    bands(hx, hz, r, wall);
    const roof = tint(tone, 1.12);
    const inner = tint(tone, 0.62);
    const lip: Ring = [top + 0.3, h + 0.1, inner];
    const floor: Ring = [top + 0.34, h - 0.32, inner];
    bands(hx, hz, r, [lip, floor]);
    if (court) {
      const gap = Math.min(hx, hz) * 0.52;
      bands(hx, hz, r, [[top + 0.34, h - 0.32, roof], [gap, h - 0.32, roof]]);
      bands(hx, hz, r, [[gap, h - 0.32, inner], [gap, h - 0.05, tint(tone, 1.1)], [gap + 0.22, h - 0.05, tint(tone, 1.1)], [gap + 0.24, 0, tint(tone, 0.45)]]);
      lid(hx - gap - 0.2, hz - gap - 0.2, 0.3, 0.55, tint(tone, 0.55));
    } else {
      lid(hx - top - 0.34, hz - top - 0.34, Math.max(0.2, r - 0.3), h - 0.32, roof);
    }
    const door = Math.floor(hash(seed, 2) * 4);
    opening(hx, hz, door, 0, 0, 0.95, 1.45, true);
    for (let face = 0; face < 4; face++) {
      const room = (face % 2 === 0 ? hx : hz) - r;
      if (face === door || room < 0.8 || hash(seed, 3 + face) < (lite ? 0.45 : 0.25)) continue;
      for (const k of room > 1.8 ? [-0.55, 0.55] : [0]) opening(hx, hz, face, k * room, h - 1.25, 0.4, 0.55, false);
    }
  };

  VILLAGES.forEach((village, v) => {
    const count = Math.round(village.houses * (lite ? 0.55 : 0.95));
    let made = 0;
    for (let c = 0; made < count; c++) {
      const a = c * 2.4 + village.turn;
      const out = 9.5 * Math.sqrt(c);
      const cx = village.x + Math.cos(a) * out * 1.25;
      const cz = village.z + Math.sin(a) * out;
      const yaw = village.turn + (hash(v, c + 40) - 0.5) * 0.7;
      const base = heightAt(cx, cz) - 0.15;
      const court = c % 3 === 0;
      const w0 = court ? 8.5 + 2 * hash(v, c) : 4.6 + 2 * hash(v, c);
      const d0 = court ? 8 + 2 * hash(c, v) : 4.2 + 2 * hash(c, v);
      const size = 2 + Math.floor(hash(v + 9, c) * 3);
      for (let k = 0; k < size && made < count; k++, made++) {
        const seed = v * 97 + made;
        const w = k === 0 ? w0 : 2.8 + 2.6 * hash(seed, 11);
        const d = k === 0 ? d0 : 2.8 + 2.4 * hash(seed, 12);
        // The others lean against the first one's sides.
        const side = (k + c) % 4;
        const slide = (hash(seed, 13) - 0.5) * 2.4;
        const lx = k === 0 ? 0 : side % 2 === 0 ? (side === 0 ? 1 : -1) * ((w0 + w) / 2 - 0.55) : slide;
        const lz = k === 0 ? 0 : side % 2 === 1 ? (side === 1 ? 1 : -1) * ((d0 + d) / 2 - 0.55) : slide;
        const h = k === 0 ? (court ? 3.4 : 3.2 + 2.6 * hash(seed, 14)) : 2.2 + 2.8 * hash(seed, 14);
        at.makeRotationAxis(up, yaw).setPosition(cx + Math.cos(yaw) * lx + Math.sin(yaw) * lz, base, cz - Math.sin(yaw) * lx + Math.cos(yaw) * lz);
        const tone = earths[(v + c + (k % 2)) % earths.length]!;
        house(w, d, h, tone, k === 0 && court, seed);
        // A small whitewashed dome on a roof here and there.
        if (k === 1 && c % 3 === 1) {
          const r = Math.min(w, d) * 0.28;
          const dome = new THREE.SphereGeometry(r, lite ? 10 : 14, lite ? 3 : 5, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, h - 0.3, 0);
          const white = new THREE.Color(0xeee0c8);
          add(dome, Array.from({ length: dome.getAttribute('position').count }, () => [white.r, white.g, white.b]).flat());
        }
      }
    }
    // The village's tower: round, tapering, with a swelling parapet and a dome.
    const x = village.x + 5;
    const z = village.z + 4;
    at.makeTranslation(x, heightAt(x, z) - 0.4, z);
    const lathe = (profile: readonly (readonly [number, number])[], tone: THREE.Color) => {
      const geometry = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), lite ? 12 : 18);
      add(geometry, Array.from({ length: geometry.getAttribute('position').count }, () => [tone.r, tone.g, tone.b]).flat());
    };
    const tone = earths[v % earths.length]!;
    lathe([[1.75, 0], [1.55, 3], [1.35, 9.6]], tone);
    lathe([[1.35, 9.6], [1.6, 10], [1.62, 10.6], [1.4, 10.8], [1.15, 10.55]], tint(tone, 1.2));
    lathe([[1.15, 10.55], [1.05, 11.2], [0.85, 11.75], [0.5, 12.15], [0.08, 12.35], [0, 12.8]], new THREE.Color(0xeee0c8));
    for (const k of [0, 1, 2, 3]) {
      const turn = (k * Math.PI) / 2 + village.turn;
      at.makeRotationY(turn).setPosition(x, heightAt(x, z) - 0.4, z);
      opening(1.45, 1.45 + 8.2 * LEAN - 0.03, 0, 0, 8.2, 0.42, 0.7, true);
    }
  });

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3));
  geometry.computeBoundingSphere();
  return geometry;
}

// A range as an arc of slopes: its crest follows ridged noise, lowest just under the sun.
function range(radius: number, height: number, snowFrom: number, haze: number, seed: number, lite: boolean): { geometry: THREE.BufferGeometry; haze: number } {
  const across = lite ? 180 : 260;
  const up = 7;
  // Read round a circle, so that the range meets itself.
  const round = (angle: number, size: number, shift = 0) => noise(Math.cos(angle) * radius + shift, Math.sin(angle) * radius + seed * 37, size);
  const ridge = (angle: number, size: number, shift = 0) => 1 - Math.abs(round(angle, size, shift) * 2 - 1);
  const crest = (angle: number) => {
    const saddle = 1 - 0.45 * Math.exp(-(((angle - SUN_AZIMUTH) / 0.22) ** 2));
    // The high range stands toward the sun; behind, only low hills.
    const toward = 0.45 + 0.55 * smooth(-0.3, 0.8, Math.cos(angle - SUN_AZIMUTH));
    return height * toward * saddle * (0.35 + 0.35 * round(angle, 190) + 0.22 * ridge(angle, 75) + 0.09 * ridge(angle, 27));
  };
  const position: number[] = [];
  const colour: number[] = [];
  const index: number[] = [];
  const rock = new THREE.Color(0x6f5a72);
  const snow = new THREE.Color(0xf6eef4);
  const tone = new THREE.Color();
  for (let i = 0; i <= across; i++) {
    const angle = (i / across) * Math.PI * 2;
    const top = crest(angle);
    for (let j = 0; j <= up; j++) {
      const t = j / up;
      // Spurs come down the face toward the watcher.
      const spur = ridge(angle, 31, t * 30) * Math.sin(Math.PI * t) * 34;
      const r = radius - 75 * (1 - t) - spur;
      const y = -4 + (top + 4) * t ** 1.3 + (round(angle, 19, t * 90) - 0.5) * 6 * Math.sin(Math.PI * t);
      position.push(Math.sin(angle) * r, y, -Math.cos(angle) * r);
      const line = snowFrom + (round(angle, 13, t * 140) - 0.5) * 30 + (ridge(angle, 31, t * 30) - 0.5) * 22;
      tone.copy(rock).lerp(snow, smooth(line - 4, line + 4, y));
      colour.push(tone.r, tone.g, tone.b);
    }
  }
  for (let i = 0; i < across; i++) {
    for (let j = 0; j < up; j++) {
      const a = i * (up + 1) + j;
      const c = a + up + 1;
      index.push(a, c, a + 1, c, c + 1, a + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return { geometry, haze };
}

function mountains(lite: boolean): THREE.Mesh[] {
  const layers = [range(880, 118, 50, 0.4, 3, lite), range(720, 34, 999, 0.5, 8, lite)];
  return layers.map(({ geometry, haze }) => {
    const material = dawnMaterial({ vertexColors: true }, (shader) => {
      shader.uniforms.layerHaze = { value: haze };
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying float vHigh;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHigh = position.y;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float layerHaze;\nvarying float vHigh;')
        .replace(
          '#include <opaque_fragment>',
          `#if NUM_DIR_LIGHTS > 0
            // The first pink light on the snow, from the side the spurs turn to.
            vec3 side = normalize(cross(directionalLights[0].direction, vec3(viewMatrix * vec4(0.0, 1.0, 0.0, 0.0))));
            float snowy = smoothstep(0.55, 0.85, diffuseColor.r);
            outgoingLight += directionalLights[0].color * diffuseColor.rgb * max(0.0, dot(normal, side) + 0.15) * (0.05 + 0.22 * snowy);
          #endif
          float extraHaze = 0.0;
          #include <opaque_fragment>`,
        )
        .replace('#include <fog_fragment>', `extraHaze = layerHaze + (1.0 - layerHaze) * 0.55 * smoothstep(26.0, -4.0, vHigh);\ngl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor * mix(vec3(0.8, 0.74, 0.96), vec3(1.0), smoothstep(30.0, -4.0, vHigh)), extraHaze);`);
    });
    material.customProgramCacheKey = () => `flight-range-${haze}`;
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = 'land-range';
    mesh.frustumCulled = false;
    return mesh;
  });
}

// Where the far balloons hang: bearing from ahead (rad), m off, m over the ground, size and design.
const FAR: readonly (readonly [number, number, number, number, number])[] = [
  [-0.55, 230, 96, 1, 1], [0.28, 420, 130, 1, 2], [1.0, 300, 70, 1.1, 4], [-0.12, 520, 112, 1, 5], [-1.3, 380, 140, 1, 6], [0.72, 560, 160, 1, 7],
  [1.9, 260, 104, 1, 3], [-2.3, 330, 72, 1, 2], [2.7, 450, 120, 1, 1], [-0.85, 600, 75, 1, 4], [0.05, 340, 52, 0.9, 6], [-1.9, 520, 100, 1, 5],
  [1.35, 620, 145, 1, 1], [3.1, 300, 90, 1, 7],
];

function farBalloons(count: number): THREE.BufferGeometry {
  const parts = FAR.slice(0, count).map(([bearing, off, up, size, design]) => farBalloon(1 + (design % (CLOTH_DESIGNS - 1))).scale(size, size, size).translate(Math.sin(bearing) * off, up, -Math.cos(bearing) * off));
  const out = new THREE.BufferGeometry();
  for (const name of Object.keys(parts[0]!.attributes)) {
    const size = parts[0]!.getAttribute(name).itemSize;
    out.setAttribute(name, new THREE.Float32BufferAttribute(parts.flatMap((p) => Array.from(p.getAttribute(name).array)), size));
  }
  let base = 0;
  const index: number[] = [];
  for (const part of parts) {
    for (const i of part.index!.array) index.push(base + i);
    base += part.getAttribute('position').count;
    part.dispose();
  }
  out.setIndex(index);
  return out;
}

export interface FlightLand {
  group: THREE.Group;
  update(journey: { travel: number; climb: number }, seconds: number): void;
  dispose(): void;
}

export function createFlightLand(lite: boolean): FlightLand {
  const group = new THREE.Group();
  group.name = 'flight-land';
  const scroll = new THREE.Group();
  scroll.name = 'land-scroll';
  const palmCount = lite ? 54 : 82;
  const map = paintLand(lite, palmCount);
  const grain = paintGrain();
  const atlas = clothAtlas(true);
  const uniforms = { travel: { value: 0 }, rise: { value: 0 } };
  const rim = { value: 0 };
  const soil = groundMaterial(map, grain, uniforms);
  const far = groundMaterial(map, grain, { travel: uniforms.travel, rise: rim });
  const matt = dawnMaterial({ vertexColors: true });
  const leaves = dawnMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const rock = dawnMaterial({ color: 0xa4826a });
  const cloth = balloonMaterial(atlas);

  const terrain = new THREE.Group();
  terrain.name = 'land-ground';
  for (const geometry of ground(lite)) terrain.add(new THREE.Mesh(geometry, soil));
  const plain = new THREE.Mesh(apron(), far);
  plain.name = 'land-plain';
  plain.frustumCulled = false;
  const trees = palms(palm(lite), leaves, palmCount);
  trees.name = 'land-palms';
  const houses = new THREE.Mesh(villages(lite), matt);
  houses.name = 'land-villages';
  const stones = strewn(stone(), rock, lite ? 60 : 100, 51, 0.16, 6, 55);
  stones.name = 'land-stones';
  const tufts = strewn(tuft(), leaves, lite ? 110 : 230, 57, 0.55, 8, 70);
  tufts.name = 'land-tufts';
  scroll.add(terrain, trees, houses, stones, tufts);

  const ranges = mountains(lite);
  const sky = new THREE.Mesh(farBalloons(lite ? 8 : 14), cloth);
  sky.name = 'land-balloons';
  sky.frustumCulled = false;
  group.add(scroll, plain, ...ranges, sky);

  const update = (journey: { travel: number; climb: number }, seconds: number) => {
    const { travel, climb } = journey;
    scroll.position.set(0, GROUND_Y - climb, travel);
    plain.position.y = GROUND_Y - climb;
    uniforms.travel.value = travel;
    // Far things stay near the eye's level however high the balloon is, as a real horizon does.
    rim.value = climb * 0.85;
    for (const mesh of ranges) mesh.position.y = -climb * 0.15;
    sky.position.set(Math.sin(seconds * 0.021) * 6, -climb * 0.7, Math.cos(seconds * 0.017) * 6);
    cloth.uniforms.time.value = seconds;
  };
  update({ travel: 0, climb: 0 }, 0);

  return {
    group,
    update,
    dispose() {
      group.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        (object.geometry as THREE.BufferGeometry).dispose();
        if (object instanceof THREE.InstancedMesh) object.dispose();
      });
      for (const item of [soil, far, matt, leaves, rock, cloth, map, grain, atlas, ...ranges.map((m) => m.material as THREE.Material)]) item.dispose();
    },
  };
}
