import * as THREE from 'three';
import { conditionsLook, mixColour, type Look } from './conditions';

// The sky of the search: stars, then deep blue, then pink behind the mountains in the east. `dawn` is 0 to 100.

interface Hour {
  at: number;
  zenith: number;
  horizon: number;
  // The band low in the east.
  east: number;
  mountain: number;
  stars: number;
  fog: number;
  ambient: number;
  light: number;
  lightColour: number;
  exposure: number;
}

const HOURS: readonly Hour[] = [
  { at: 0, zenith: 0x03040d, horizon: 0x101a36, east: 0x172345, mountain: 0x070912, stars: 1, fog: 0x0e1630, ambient: 0.56, light: 0.4, lightColour: 0x8fa6e0, exposure: 0.85 },
  { at: 45, zenith: 0x0b1540, horizon: 0x2b4585, east: 0x55588f, mountain: 0x101431, stars: 0.6, fog: 0x2a3b6c, ambient: 0.68, light: 0.42, lightColour: 0x9fb4ea, exposure: 0.88 },
  { at: 75, zenith: 0x223a7c, horizon: 0x8679a8, east: 0xf08f7c, mountain: 0x2e2a55, stars: 0.2, fog: 0x6f6a96, ambient: 0.8, light: 0.45, lightColour: 0xd9a6c4, exposure: 0.92 },
  { at: 100, zenith: 0x5a82c4, horizon: 0xf2b0a4, east: 0xffc27a, mountain: 0x5d4a70, stars: 0, fog: 0xc99aa2, ambient: 1.05, light: 0.75, lightColour: 0xffb391, exposure: 0.95 },
];

export function lanesHour(dawn: number): Hour {
  const d = Math.max(0, Math.min(100, dawn));
  const i = Math.max(1, HOURS.findIndex((hour) => hour.at >= d));
  const [a, b] = [HOURS[i - 1]!, HOURS[i]!];
  const t = (d - a.at) / (b.at - a.at);
  const n = (key: 'stars' | 'ambient' | 'light' | 'exposure') => a[key] + (b[key] - a[key]) * t;
  const c = (key: 'zenith' | 'horizon' | 'east' | 'mountain' | 'fog' | 'lightColour') => mixColour(a[key], b[key], t);
  return { at: d, zenith: c('zenith'), horizon: c('horizon'), east: c('east'), mountain: c('mountain'), stars: n('stars'), fog: c('fog'), ambient: n('ambient'), light: n('light'), lightColour: c('lightColour'), exposure: n('exposure') };
}

// The lights and fog of that moment, for the page's own sun and ambient light.
export function lanesLook(dawn: number): Look {
  const hour = lanesHour(dawn);
  return {
    ...conditionsLook('night', 'clear'),
    sky: hour.horizon,
    // Low in the east.
    sunDirection: { x: 0.86, y: 0.42, z: 0.29 },
    sunColour: hour.lightColour,
    sunIntensity: hour.light,
    ambient: hour.ambient,
    fog: { colour: hour.fog, near: 18, far: 190 },
    exposure: hour.exposure,
    environmentIntensity: 0.05,
    backgroundIntensity: 1,
    hdriBackground: false,
    headlights: false,
    playerLights: false,
  };
}

export interface LanesSky {
  mesh: THREE.Mesh;
  update(dawn: number, eye: THREE.Vector3): void;
  dispose(): void;
}

export function createLanesSky(): LanesSky {
  const uniforms = {
    zenith: { value: new THREE.Color() },
    horizon: { value: new THREE.Color() },
    east: { value: new THREE.Color() },
    mountain: { value: new THREE.Color() },
    stars: { value: 1 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: 'varying vec3 way;\nvoid main() {\n  way = position;\n  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);\n}',
    // Colours are given as they are to show: no tone mapping, which would crush the dark.
    fragmentShader: `uniform vec3 zenith, horizon, east, mountain;
uniform float stars;
varying vec3 way;
float hash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
void main() {
  vec3 d = normalize(way);
  float up = max(d.y, 0.0);
  float toEast = max(dot(normalize(d.xz + 1e-5), vec2(1.0, 0.0)), 0.0);
  vec3 low = mix(horizon, east, pow(toEast, 2.0));
  vec3 colour = mix(low, zenith, pow(up, 0.5));
  vec3 cell = floor(d * 170.0);
  float pick = hash(cell);
  float dot_ = 1.0 - smoothstep(0.18, 0.5, length(fract(d * 170.0) - 0.5));
  if (pick > 0.987) colour += vec3(0.9, 0.93, 1.0) * dot_ * stars * smoothstep(0.02, 0.2, up) * (0.35 + 0.65 * fract(pick * 91.0));
  float band = smoothstep(0.34, 0.0, abs(dot(d, normalize(vec3(0.5, 0.45, 0.74)))));
  colour += vec3(0.05, 0.055, 0.09) * band * stars * (0.75 + 0.25 * sin(d.x * 23.0 + sin(d.z * 17.0) * 2.0) * sin(d.y * 29.0 + d.z * 11.0));
  float a = atan(d.z, d.x);
  float ridge = 0.075 + 0.05 * sin(a * 3.0 + 1.0) + 0.022 * sin(a * 7.0) + 0.012 * sin(a * 19.0 + 2.0) + 0.006 * sin(a * 43.0);
  float peak = ridge * (0.45 + 0.55 * smoothstep(-1.0, 0.6, cos(a)));
  if (d.y < peak) colour = mix(mountain, low, smoothstep(peak, -0.02, d.y) * 0.45);
  gl_FragColor = vec4(colour, 1.0);
  #include <colorspace_fragment>
}`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(450, 32, 16), material);
  mesh.name = 'lanes-sky';
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  return {
    mesh,
    update(dawn, eye) {
      const hour = lanesHour(dawn);
      for (const key of ['zenith', 'horizon', 'east', 'mountain'] as const) uniforms[key].value.setHex(hour[key]);
      uniforms.stars.value = hour.stars;
      mesh.position.copy(eye);
    },
    dispose() {
      mesh.geometry.dispose();
      material.dispose();
    },
  };
}
