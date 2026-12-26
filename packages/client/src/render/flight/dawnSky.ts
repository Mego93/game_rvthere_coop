import * as THREE from 'three';
import { mixColour, type Look } from '../conditions';
import { hash } from '../campGeometry';
import { vec3, type FlightPart } from './shared';

// Dawn over the Atlas, from deep blue with a pink line (d 0) to the sun well over the ridge (d 1).

// The sun rises ahead and to the right, in radians from -z.
export const SUN_AZIMUTH = 0.62;
const RADIUS = 700;

interface Key {
  d: number;
  zenith: number;
  mid: number;
  horizon: number;
  glow: number;
  sun: number;
  intensity: number;
  ambient: number;
  exposure: number;
  elevation: number;
  stars: number;
}

const KEYS: readonly Key[] = [
  { d: 0, zenith: 0x0d1440, mid: 0x25275c, horizon: 0x67466f, glow: 0xe0607e, sun: 0x8c86d0, intensity: 0.45, ambient: 1.5, exposure: 0.9, elevation: -3.5, stars: 1 },
  { d: 0.2, zenith: 0x1c2a66, mid: 0x55498a, horizon: 0xb46d86, glow: 0xff7a62, sun: 0xd98aa6, intensity: 0.9, ambient: 1.7, exposure: 0.92, elevation: 0, stars: 0.6 },
  { d: 0.45, zenith: 0x35569c, mid: 0x9a7cae, horizon: 0xeb9d8a, glow: 0xffa446, sun: 0xffa264, intensity: 2.3, ambient: 1.9, exposure: 0.95, elevation: 4, stars: 0.12 },
  { d: 0.75, zenith: 0x4a7fc4, mid: 0xb6a0c6, horizon: 0xf3bc9c, glow: 0xffcf74, sun: 0xffbd7c, intensity: 2.8, ambient: 2, exposure: 0.95, elevation: 9, stars: 0 },
  { d: 1, zenith: 0x5d9ddb, mid: 0xb6c7e2, horizon: 0xf4d2b4, glow: 0xffe4a2, sun: 0xffd4a2, intensity: 3, ambient: 2.1, exposure: 0.95, elevation: 13.5, stars: 0 },
];

function keyAt(d: number): Key {
  const at = Math.min(1, Math.max(0, d));
  const i = Math.max(0, KEYS.findIndex((key) => key.d >= at) - 1);
  const from = KEYS[i]!;
  const to = KEYS[i + 1]!;
  const t = (at - from.d) / (to.d - from.d);
  const out = { ...from, d: at };
  for (const name of ['zenith', 'mid', 'horizon', 'glow', 'sun'] as const) out[name] = mixColour(from[name], to[name], t);
  for (const name of ['intensity', 'ambient', 'exposure', 'elevation', 'stars'] as const) out[name] = from[name] + (to[name] - from[name]) * t;
  return out;
}

// Radians of the sun's disc over the flat horizon.
export const sunElevation = (d: number): number => (keyAt(d).elevation * Math.PI) / 180;

const direction = (elevation: number) => vec3(Math.sin(SUN_AZIMUTH) * Math.cos(elevation), Math.sin(elevation), -Math.cos(SUN_AZIMUTH) * Math.cos(elevation));

export function dawnLook(d: number): Look {
  const key = keyAt(d);
  return {
    sky: key.horizon,
    // The light never comes from under the ground.
    sunDirection: direction((Math.max(3, key.elevation + 3) * Math.PI) / 180),
    sunColour: key.sun,
    sunIntensity: key.intensity,
    ambient: key.ambient,
    fog: { colour: key.horizon, near: 90, far: 1000 },
    exposure: key.exposure,
    environmentIntensity: 0.25,
    backgroundIntensity: 1,
    hdriBackground: false,
    rain: false,
    headlights: false,
    playerLights: false,
  };
}

// Where each part begins and ends, and over how many seconds.
const PARTS: Record<FlightPart, readonly [from: number, to: number, seconds: number]> = {
  takeoff: [0, 0.45, 30],
  stop1: [0.45, 0.53, 70],
  ride1: [0.53, 0.56, 15],
  stop2: [0.56, 0.64, 70],
  ride2: [0.64, 0.67, 15],
  stop3: [0.67, 0.74, 70],
  ride3: [0.74, 0.76, 15],
  stop4: [0.76, 0.8, 70],
  sunrise: [0.8, 1, 45],
  board: [1, 1, 1],
};

export function dawnAt(part: FlightPart, t: number): number {
  const [from, to, seconds] = PARTS[part];
  return from + (to - from) * Math.min(1, Math.max(0, t / seconds));
}

const vertexShader = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
  // Behind everything, whatever the camera's far plane.
  gl_Position = p.xyww;
}
`;

// The colours are the screen's own, so that the horizon is exactly the fog's colour.
const fragmentShader = /* glsl */ `
varying vec3 vDir;
uniform vec3 zenith;
uniform vec3 mid;
uniform vec3 horizon;
uniform vec3 glow;
uniform vec3 sun;
uniform float time;
uniform float day;

float hash3(vec3 p) {
  return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453);
}
float noise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1, 0, 0)), f.x), mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x), mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fbm(vec3 p) {
  float sum = 0.0;
  float weight = 0.55;
  for (int i = 0; i < OCTAVES; i++) {
    sum += noise3(p) * weight;
    p = p * 2.13 + 7.3;
    weight *= 0.5;
  }
  return sum;
}

void main() {
  vec3 d = normalize(vDir);
  float up = max(d.y, 0.0);
  float toward = dot(normalize(d.xz + 1e-5), normalize(sun.xz));
  float near = pow(max(toward, 0.0), 3.0);
  vec3 sky = mix(horizon, mid, smoothstep(0.0, 0.24, up));
  sky = mix(sky, zenith, smoothstep(0.14, 0.75, up));
  // The pink belt over the earth's shadow, opposite the sun.
  float away = smoothstep(0.2, -0.8, toward) * (1.0 - day);
  sky = mix(sky, vec3(0.82, 0.52, 0.62), away * 0.5 * exp(-pow((up - 0.11) * 13.0, 2.0)));
  sky = mix(sky, mid * 0.72, away * 0.6 * smoothstep(0.07, 0.0, up));
  // The gold low over the sunrise.
  sky = mix(sky, glow, near * exp(-up * 7.5) * 0.92);
  float angle = acos(clamp(dot(d, sun), -1.0, 1.0));
  sky += glow * (exp(-angle * 3.6) * 0.24 + exp(-angle * 16.0) * 0.45) * smoothstep(-0.06, 0.02, d.y);
  // Thin streaks of cloud, lit from below.
  vec3 at = vec3(d.x * 2.6 + time * 0.004, d.y * 21.0, d.z * 2.6);
  float streak = fbm(at + fbm(at * 0.7) * 1.1);
  float cloud = smoothstep(0.5, 0.76, streak) * smoothstep(0.015, 0.08, up) * smoothstep(0.55, 0.18, up);
  float lit = smoothstep(-0.2, 1.0, toward);
  vec3 cloudColour = mix(mix(mid, horizon, 0.6), glow + vec3(0.1, 0.06, 0.02), lit * exp(-up * 3.0));
  cloudColour = mix(cloudColour, mid * 0.78, smoothstep(0.66, 0.9, streak) * (1.0 - lit));
  sky = mix(sky, cloudColour, cloud * 0.85);
  // The sun itself: nothing round it is as bright, or the disc would read as a shadow in its own glow.
  sky = min(sky, vec3(0.96, 0.91, 0.82));
  float disc = smoothstep(0.0235, 0.0205, angle);
  sky = mix(sky, vec3(1.0, 0.995, 0.94), disc * smoothstep(-0.004, 0.004, d.y) * (1.0 - cloud * 0.25));
  // A little grain keeps the long gradients from banding.
  sky += (hash3(vec3(gl_FragCoord.xy, 1.0)) - 0.5) / 190.0;
  gl_FragColor = vec4(mix(sky, horizon, smoothstep(0.0, -0.03, d.y)), 1.0);
}
`;

const starVertex = /* glsl */ `
attribute float size;
uniform float screen;
void main() {
  gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0)).xyww;
  gl_PointSize = size * screen;
}
`;
const starFragment = /* glsl */ `
uniform float stars;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  gl_FragColor = vec4(vec3(0.85, 0.88, 1.0) * smoothstep(1.0, 0.2, d) * stars, 1.0);
}
`;

export interface DawnSky {
  group: THREE.Group;
  set(d: number, seconds?: number): void;
  dispose(): void;
}

export function createDawnSky(lite: boolean): DawnSky {
  const group = new THREE.Group();
  group.name = 'dawn-sky';
  const colour = () => ({ value: new THREE.Vector3() });
  const uniforms = { zenith: colour(), mid: colour(), horizon: colour(), glow: colour(), sun: { value: new THREE.Vector3() }, time: { value: 0 }, day: { value: 0 } };
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(RADIUS, 32, 20),
    new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, side: THREE.BackSide, depthWrite: false, defines: { OCTAVES: lite ? 3 : 5 } }),
  );
  const count = lite ? 90 : 220;
  const position = new Float32Array(count * 3);
  const size = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const y = 0.25 + 0.74 * hash(i, 71);
    const a = hash(i, 72) * Math.PI * 2;
    const flat = Math.sqrt(1 - y * y);
    position.set([Math.cos(a) * flat * RADIUS, y * RADIUS, Math.sin(a) * flat * RADIUS], i * 3);
    size[i] = 1.2 + 2.4 * hash(i, 73) ** 4;
  }
  const starGeometry = new THREE.BufferGeometry();
  starGeometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  starGeometry.setAttribute('size', new THREE.BufferAttribute(size, 1));
  const starUniforms = { stars: { value: 1 }, screen: { value: 1 } };
  const stars = new THREE.Points(starGeometry, new THREE.ShaderMaterial({ uniforms: starUniforms, vertexShader: starVertex, fragmentShader: starFragment, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
  const buffer = new THREE.Vector2();
  stars.onBeforeRender = (renderer) => {
    starUniforms.screen.value = Math.max(1, renderer.getDrawingBufferSize(buffer).y / 720);
  };
  dome.renderOrder = -20;
  stars.renderOrder = -19;
  dome.frustumCulled = stars.frustumCulled = false;
  group.add(dome, stars);
  const screen = (out: THREE.Vector3, hex: number) => out.set((hex >> 16) / 255, ((hex >> 8) & 0xff) / 255, (hex & 0xff) / 255);
  const set = (d: number, seconds = 0) => {
    const key = keyAt(d);
    screen(uniforms.zenith.value, key.zenith);
    screen(uniforms.mid.value, key.mid);
    screen(uniforms.horizon.value, key.horizon);
    screen(uniforms.glow.value, key.glow);
    const sun = direction(sunElevation(d));
    uniforms.sun.value.set(sun.x, sun.y, sun.z);
    uniforms.time.value = seconds;
    uniforms.day.value = key.d;
    starUniforms.stars.value = key.stars;
    stars.visible = key.stars > 0;
  };
  set(0);
  return {
    group,
    set,
    dispose() {
      for (const item of [dome, stars]) {
        item.geometry.dispose();
        (item.material as THREE.Material).dispose();
      }
    },
  };
}
