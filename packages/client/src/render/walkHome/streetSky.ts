import * as THREE from 'three';
import { hash } from './streetBays';

// What stands behind the street: the dawn sky with its last stars, and the far roofs in three layers.

const PERIOD = 31.2;
const SKY_Z = -125;

const VERTEX = `
varying vec3 vAt;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vAt = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

const FRAGMENT = `
uniform float dawn;
varying vec3 vAt;
float rand(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(rand(i), rand(i + vec2(1, 0)), f.x), mix(rand(i + vec2(0, 1)), rand(i + 1.0), f.x), f.y);
}
vec3 srgb(float r, float g, float b) { return pow(vec3(r, g, b) / 255.0, vec3(2.2)); }
void main() {
  // How far above the eye, as a slope.
  float up = (vAt.y - cameraPosition.y) / (cameraPosition.z - vAt.z);
  vec3 low = mix(srgb(236., 190., 178.), srgb(255., 205., 152.), dawn);
  vec3 mid = mix(srgb(176., 160., 198.), srgb(240., 185., 182.), dawn);
  vec3 high = mix(srgb(88., 104., 164.), srgb(132., 164., 214.), dawn);
  vec3 sky = mix(low, mid, smoothstep(0.0, 0.055, up));
  sky = mix(sky, high, smoothstep(0.04, 0.16, up));
  // The sun is coming up ahead, to the right.
  float sun = exp(-pow((vAt.x - cameraPosition.x - 34.0) / 34.0, 2.0) - pow(up / 0.07, 2.0));
  sky += srgb(255., 170., 110.) * sun * (0.22 + 0.2 * dawn);
  // Thin clouds, lit from below.
  vec2 p = vec2(vAt.x * 0.035, vAt.y * 0.27);
  float cloud = noise(p) * 0.62 + noise(p * 2.7 + 5.0) * 0.38;
  cloud = smoothstep(0.56, 0.82, cloud) * smoothstep(0.015, 0.06, up) * (1.0 - smoothstep(0.13, 0.19, up));
  sky = mix(sky, mix(srgb(255., 196., 188.), srgb(255., 222., 188.), dawn), cloud * 0.7);
  // The last stars.
  vec2 cell = floor(vAt.xy * 1.1);
  vec2 inside = fract(vAt.xy * 1.1) - 0.5;
  float star = step(0.975, rand(cell)) * smoothstep(0.14, 0.02, length(inside)) * smoothstep(0.08, 0.15, up);
  sky += vec3(0.85) * star * clamp(1.0 - dawn * 1.7, 0.0, 1.0);
  // Against banding.
  sky += (rand(gl_FragCoord.xy) - 0.5) / 220.0 * sqrt(sky + 0.02);
  gl_FragColor = vec4(sky, 1.0);
  #include <colorspace_fragment>
}`;

interface Layer {
  z: number;
  low: number;
  high: number;
  colour: number;
  roof: number;
  lit: number;
}

const LAYERS: readonly Layer[] = [
  { z: -62, low: 4.6, high: 8.2, colour: 0xab9bb6, roof: 0x9b91b2, lit: 0 },
  { z: -38, low: 3.6, high: 6.6, colour: 0x938dae, roof: 0x7d7ea4, lit: 0.04 },
  { z: -26, low: 2.4, high: 4.8, colour: 0x80809f, roof: 0x666d91, lit: 0.07 },
];

function roofs(layer: Layer, number: number): THREE.BufferGeometry {
  const positions: number[] = [];
  const colours: number[] = [];
  const tint = new THREE.Color();
  const quad = (points: readonly (readonly [number, number])[], colour: number, lift = 0) => {
    tint.setHex(colour, THREE.SRGBColorSpace);
    for (let k = 1; k + 1 < points.length; k++) {
      for (const [x, y] of [points[0]!, points[k]!, points[k + 1]!]) {
        positions.push(x, y, lift);
        colours.push(tint.r, tint.g, tint.b);
      }
    }
  };
  const box = (x0: number, x1: number, y0: number, y1: number, colour: number, lift = 0) => quad([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], colour, lift);
  for (let turn = -3; turn <= 2; turn++) {
    const from = turn * PERIOD;
    let x = 0;
    let k = 0;
    while (x < PERIOD) {
      const w = Math.min(PERIOD - x, 2.6 + hash(number, k, 1) * 3.6);
      const h = layer.low + hash(number, k, 2) * (layer.high - layer.low);
      const [a, b] = [from + x, from + x + w];
      box(a, b, -2, h, layer.colour);
      // A zinc roof with its slopes, and chimneys with their pots.
      const rise = 0.55 + hash(number, k, 3) * 0.7;
      quad([[a, h], [b, h], [b - 0.35, h + rise], [a + 0.35, h + rise]], layer.roof);
      box(a, b, h - 0.08, h + 0.02, layer.colour, 0.05);
      for (let c = 0; c < 2; c++) {
        const cx = a + 0.5 + hash(number, k, 4 + c) * Math.max(0, w - 1);
        box(cx, cx + 0.45, h + rise - 0.3, h + rise + 0.45, layer.colour, 0.02);
        for (let p = 0; p < 3; p++) box(cx + 0.04 + p * 0.14, cx + 0.12 + p * 0.14, h + rise + 0.45, h + rise + 0.68, layer.roof, 0.02);
      }
      if (layer.lit > 0) {
        for (let wx = a + 0.4; wx < b - 0.5; wx += 0.85) {
          for (let wy = h - 0.9; wy > 0.6; wy -= 1.15) box(wx, wx + 0.34, wy, wy + 0.6, hash(number, Math.round(wx * 7), Math.round(wy * 7)) < layer.lit ? 0xffd09a : layer.roof, 0.04);
        }
      }
      x += w;
      k += 1;
    }
  }
  if (number === 0) {
    // A dome and a steeple, once in a long while.
    const dome: [number, number][] = [];
    for (let i = 0; i <= 12; i++) dome.push([9 + Math.cos(Math.PI - (i / 12) * Math.PI) * 2.2, 8 + Math.sin((i / 12) * Math.PI) * 2.6]);
    quad(dome, layer.roof, -0.1);
    box(6.8, 11.2, -2, 8, layer.colour, -0.1);
    quad([[8.7, 10.4], [9.3, 10.4], [9, 12.2]], layer.roof, -0.1);
    quad([[-20.5, 6], [-19.3, 6], [-19.9, 12.5]], layer.roof, -0.1);
    box(-20.6, -19.2, -2, 7.4, layer.colour, -0.1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  geometry.computeBoundingSphere();
  return geometry;
}

export interface Sky {
  group: THREE.Group;
  update(middle: number, dawn: number): void;
  dispose(): void;
}

export function createSky(): Sky {
  const group = new THREE.Group();
  group.name = 'walk-sky';
  const sky = new THREE.ShaderMaterial({ uniforms: { dawn: { value: 0 } }, vertexShader: VERTEX, fragmentShader: FRAGMENT, depthWrite: false });
  const dome = new THREE.Mesh(new THREE.PlaneGeometry(320, 90), sky);
  dome.name = 'sky';
  dome.position.set(0, 25, SKY_Z);
  dome.renderOrder = -2;
  group.add(dome);
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: false });
  const layers = LAYERS.map((layer, k) => {
    const mesh = new THREE.Mesh(roofs(layer, k), material);
    mesh.name = `far-${k}`;
    mesh.position.z = layer.z;
    group.add(mesh);
    return mesh;
  });
  const cool = new THREE.Color(0.93, 0.93, 1.04);
  const warm = new THREE.Color(1.16, 0.98, 0.86);

  return {
    group,
    update(middle, dawn) {
      dome.position.x = middle;
      for (const layer of layers) layer.position.x = Math.round(middle / PERIOD) * PERIOD;
      sky.uniforms.dawn!.value = dawn;
      material.color.copy(cool).lerp(warm, dawn);
    },
    dispose() {
      for (const mesh of [dome, ...layers]) mesh.geometry.dispose();
      sky.dispose();
      material.dispose();
      group.clear();
    },
  };
}
