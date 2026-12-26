import * as THREE from 'three';
import { canvasTexture } from '../signTexture';
import { CABIN, WINDOW_X } from './cabinSet';

// The one long picture outside the six windows: cloud, the week's pictures cross-fading, Paris before dawn and the runway.

// The picture covers exactly what the six windows span, as seen on the wall: window i shows the slice centred at (i + 0.5) / 6.
export const OUTSIDE_SIZE = { width: CABIN.pitch * 6, height: CABIN.windowH } as const;
const BEHIND = 0.24;
const MIDDLE = (WINDOW_X[0]! + WINDOW_X[5]!) / 2;
export const OUTSIDE_ASPECT = OUTSIDE_SIZE.width / OUTSIDE_SIZE.height;

type Draw = (context: CanvasRenderingContext2D, w: number, h: number) => void;

// A repeatable scatter.
const noise = (i: number, k: number) => {
  const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

export const drawCloud: Draw = (c, w, h) => {
  const sky = c.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#0b1030');
  sky.addColorStop(0.6, '#1d2752');
  sky.addColorStop(1, '#353f6e');
  c.fillStyle = sky;
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 50; i++) {
    c.fillStyle = `rgba(220,230,255,${0.3 + noise(i, 1) * 0.5})`;
    c.fillRect(noise(i, 2) * w, noise(i, 3) * h * 0.45, 2, 2);
  }
  const puff = (x: number, y: number, r: number, colour: string) => {
    // Drawn again one width over, so the picture wraps without a seam.
    for (const off of [-w, 0, w]) {
      const g = c.createRadialGradient(x + off, y - r * 0.25, r * 0.1, x + off, y, r);
      g.addColorStop(0, colour);
      g.addColorStop(0.6, colour.replace(/[\d.]+\)$/, '0.55)'));
      g.addColorStop(1, colour.replace(/[\d.]+\)$/, '0)'));
      c.fillStyle = g;
      c.beginPath();
      c.arc(x + off, y, r, 0, Math.PI * 2);
      c.fill();
    }
  };
  for (const [count, base, spread, size, colour] of [[46, 0.52, 0.3, 0.2, 'rgba(98,108,158,0.85)'], [52, 0.76, 0.28, 0.22, 'rgba(63,72,122,0.95)'], [40, 0.98, 0.22, 0.26, 'rgba(34,40,82,1)']] as const) {
    for (let i = 0; i < count; i++) puff(noise(i, base * 10) * w, h * (base + (noise(i, base * 20) - 0.5) * spread), h * size * (0.5 + noise(i, base * 30) * 0.8), colour);
  }
};

export const drawParis: Draw = (c, w, h) => {
  const horizon = h * 0.56;
  const sky = c.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, '#101a45');
  sky.addColorStop(0.45, '#33407c');
  sky.addColorStop(0.75, '#8a6a99');
  sky.addColorStop(0.92, '#e8967c');
  sky.addColorStop(1, '#ffc596');
  c.fillStyle = sky;
  c.fillRect(0, 0, w, horizon + 1);
  for (let i = 0; i < 40; i++) {
    c.fillStyle = `rgba(255,255,255,${0.25 + noise(i, 4) * 0.45})`;
    c.fillRect(noise(i, 5) * w, noise(i, 6) * horizon * 0.45, 2, 2);
  }
  for (let i = 0; i < 9; i++) {
    c.fillStyle = 'rgba(122,86,130,0.35)';
    c.beginPath();
    c.ellipse(noise(i, 7) * w, horizon * (0.62 + noise(i, 8) * 0.28), 60 + noise(i, 9) * 130, 4 + noise(i, 10) * 7, 0, 0, Math.PI * 2);
    c.fill();
  }
  // The iron tower, far off and unlit: four legs' curve, two decks, a mast.
  const tower = (x: number, base: number, tall: number) => {
    c.fillStyle = '#3a2d55';
    c.beginPath();
    c.moveTo(x - tall * 0.2, base);
    c.quadraticCurveTo(x - tall * 0.05, base - tall * 0.34, x - tall * 0.012, base - tall);
    c.lineTo(x + tall * 0.012, base - tall);
    c.quadraticCurveTo(x + tall * 0.05, base - tall * 0.34, x + tall * 0.2, base);
    c.lineTo(x + tall * 0.11, base);
    c.quadraticCurveTo(x, base - tall * 0.24, x - tall * 0.11, base);
    c.fill();
    c.fillRect(x - tall * 0.095, base - tall * 0.31, tall * 0.19, tall * 0.035);
    c.fillRect(x - tall * 0.05, base - tall * 0.57, tall * 0.1, tall * 0.028);
    c.fillRect(x - 1, base - tall * 1.08, 2, tall * 0.1);
  };
  tower(w * 0.69, horizon + h * 0.05, h * 0.38);
  // Layers of roofs, nearer ones darker and larger.
  const layer = (base: number, size: number, colour: string, seed: number, lit: number) => {
    let x = -10;
    for (let i = 0; x < w; i++) {
      const wide = size * (0.8 + noise(i, seed) * 1.3);
      const tall = size * (0.35 + noise(i, seed + 1) * 0.6);
      const top = base - tall;
      c.fillStyle = colour;
      c.fillRect(x, top, wide + 1, h - top);
      c.beginPath();
      c.moveTo(x, top);
      c.quadraticCurveTo(x + wide * 0.04, top - size * 0.3, x + wide * 0.18, top - size * 0.34);
      c.lineTo(x + wide * 0.82, top - size * 0.34);
      c.quadraticCurveTo(x + wide * 0.96, top - size * 0.3, x + wide, top);
      c.fill();
      for (let k = 0; k < 2; k++) if (noise(i * 3 + k, seed + 2) > 0.45) c.fillRect(x + wide * (0.25 + k * 0.4), top - size * 0.48, size * 0.09, size * 0.16);
      for (let wx = x + size * 0.12; wx < x + wide - size * 0.14; wx += size * 0.24) {
        for (let row = 0; row < 2; row++) {
          if (noise(wx + row * 17, seed + 3) > lit) continue;
          c.fillStyle = noise(wx, seed + 4 + row) > 0.3 ? '#ffc870' : '#ffe8b8';
          c.fillRect(wx, top + size * (0.08 + row * 0.24), size * 0.075, size * 0.13);
        }
      }
      x += wide + size * 0.04;
    }
  };
  layer(horizon + h * 0.04, h * 0.055, '#4b3a66', 20, 0.16);
  layer(horizon + h * 0.11, h * 0.08, '#33294f', 40, 0.2);
  // The river, holding the sky's colour, cut by the lamps' reflections.
  const water = c.createLinearGradient(0, horizon + h * 0.11, 0, horizon + h * 0.2);
  water.addColorStop(0, '#c98a86');
  water.addColorStop(1, '#4a4478');
  c.fillStyle = water;
  c.fillRect(0, horizon + h * 0.11, w, h * 0.09);
  for (let i = 0; i < 90; i++) {
    c.fillStyle = `rgba(255,${200 + Math.floor(noise(i, 50) * 40)},150,${0.25 + noise(i, 51) * 0.55})`;
    c.fillRect(noise(i, 52) * w, horizon + h * (0.115 + noise(i, 53) * 0.075), 8 + noise(i, 54) * 26, 2);
  }
  layer(horizon + h * 0.27, h * 0.1, '#231c3b', 60, 0.24);
  layer(h * 1.02, h * 0.13, '#161128', 80, 0.2);
};

const vertex = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const fragment = `
uniform sampler2D mapA;
uniform sampler2D mapB;
uniform float hasA;
uniform float hasB;
uniform vec3 colourA;
uniform vec3 colourB;
uniform vec4 viewA;
uniform vec4 viewB;
uniform float blend;
uniform float flash;
uniform float runway;
uniform float roll;
uniform float stretch;
uniform float aspect;
varying vec2 vUv;
vec3 side(sampler2D map, float has, vec3 colour, vec4 view) {
  vec2 p = (vUv - 0.5) * view.xy + 0.5 + view.zw;
  return mix(colour * (0.75 + 0.5 * vUv.y), texture2D(map, p).rgb, has);
}
void main() {
  vec3 colour = mix(side(mapA, hasA, colourA, viewA), side(mapB, hasB, colourB, viewB), blend);
  colour += flash * vec3(0.55, 0.62, 0.85) * smoothstep(0.1, 1.0, vUv.y);
  if (runway > 0.0) {
    float ground = smoothstep(0.46, 0.42, vUv.y);
    vec3 tar = mix(vec3(0.012, 0.012, 0.03), vec3(0.07, 0.05, 0.09), vUv.y / 0.44);
    float x = vUv.x * aspect;
    float lights = 0.0;
    vec3 glow = vec3(0.0);
    for (int i = 0; i < 3; i++) {
      float k = float(i);
      float row = 0.36 - k * k * 0.07 - k * 0.06;
      float gap = 0.55 + k * 0.45;
      float along = (fract((x + roll * (0.7 + k * 0.8)) / gap) - 0.5) * gap;
      vec2 d = vec2(along / (1.0 + stretch * (1.0 + k)), (vUv.y - row) * 1.0);
      float l = smoothstep(0.02 + k * 0.007, 0.0, length(d));
      glow += l * (i == 1 ? vec3(1.0, 0.95, 0.8) : vec3(1.0, 0.62, 0.2)) * (1.0 + k * 0.3);
    }
    colour = mix(colour, tar + glow, ground * runway);
  }
  gl_FragColor = vec4(colour, 1.0);
  #include <colorspace_fragment>
}`;

export interface OutsideLayer {
  map: THREE.Texture | null;
  colour: number;
  // Sideways and upward shift, in parts of the picture, and how much of it is shown.
  shift: number;
  rise?: number;
  zoom?: number;
}

export interface Outside {
  mesh: THREE.Mesh;
  cloud: THREE.Texture | null;
  paris: THREE.Texture | null;
  show(a: OutsideLayer, b: OutsideLayer, blend: number, extra?: { flash?: number; runway?: number; roll?: number; stretch?: number }): void;
  // Keeps the plane behind the wall exactly under the windows as seen from `eye`.
  follow(eye: THREE.Vector3): void;
  dispose(): void;
}

export function createOutside(): Outside {
  const cloud = canvasTexture(2048, 342, drawCloud);
  const paris = canvasTexture(2048, 640, drawParis);
  if (cloud) cloud.wrapS = THREE.RepeatWrapping;
  if (paris) paris.wrapS = THREE.MirroredRepeatWrapping;
  const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  blank.needsUpdate = true;
  const uniforms = {
    mapA: { value: blank as THREE.Texture }, mapB: { value: blank as THREE.Texture }, hasA: { value: 0 }, hasB: { value: 0 },
    colourA: { value: new THREE.Color() }, colourB: { value: new THREE.Color() },
    viewA: { value: new THREE.Vector4(1, 1, 0, 0) }, viewB: { value: new THREE.Vector4(1, 1, 0, 0) },
    blend: { value: 0 }, flash: { value: 0 }, runway: { value: 0 }, roll: { value: 0 }, stretch: { value: 0 }, aspect: { value: OUTSIDE_ASPECT },
  };
  const material = new THREE.ShaderMaterial({ uniforms, vertexShader: vertex, fragmentShader: fragment });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(OUTSIDE_SIZE.width, OUTSIDE_SIZE.height), material);
  mesh.name = 'outside';
  mesh.position.set(MIDDLE, CABIN.windowY, CABIN.wall - BEHIND);

  // The part of the picture that covers the plane without stretching it.
  const view = (into: THREE.Vector4, layer: OutsideLayer) => {
    const image = layer.map?.image as { width?: number; height?: number } | undefined;
    const ratio = image?.width && image.height ? image.width / image.height : OUTSIDE_ASPECT;
    const zoom = layer.zoom ?? 1;
    into.set(Math.min(1, OUTSIDE_ASPECT / ratio) * zoom, Math.min(1, ratio / OUTSIDE_ASPECT) * zoom, layer.shift, layer.rise ?? 0);
  };

  return {
    mesh,
    cloud,
    paris,
    show(a, b, blend, extra = {}) {
      uniforms.mapA.value = a.map ?? blank;
      uniforms.mapB.value = b.map ?? blank;
      uniforms.hasA.value = a.map ? 1 : 0;
      uniforms.hasB.value = b.map ? 1 : 0;
      uniforms.colourA.value.setHex(a.colour);
      uniforms.colourB.value.setHex(b.colour);
      view(uniforms.viewA.value, a);
      view(uniforms.viewB.value, b);
      uniforms.blend.value = blend;
      uniforms.flash.value = extra.flash ?? 0;
      uniforms.runway.value = extra.runway ?? 0;
      uniforms.roll.value = extra.roll ?? 0;
      uniforms.stretch.value = extra.stretch ?? 0;
    },
    follow(eye) {
      const k = 1 + BEHIND / (eye.z - CABIN.wall);
      mesh.scale.set(k, k, 1);
      mesh.position.x = eye.x + (MIDDLE - eye.x) * k;
      mesh.position.y = eye.y + (CABIN.windowY - eye.y) * k;
    },
    dispose() {
      mesh.geometry.dispose();
      material.dispose();
      blank.dispose();
      cloud?.dispose();
      paris?.dispose();
    },
  };
}
