import type { Vec3 } from '@lodgy/shared';
import * as THREE from 'three';
import { hash } from './campGeometry';
import { CAMP_RAIN_FOG } from './campLook';

// The camp's clear night: a dome from the horizon's haze up to deep blue, brighter round the moon, and the stars with the moon among them in one draw.

const RADIUS = 720;
const LOW = new THREE.Color(0x3d5078);
const HIGH = new THREE.Color(0x0c1431);
const MOONLIT = new THREE.Color(0x6f8fce);
const MOON_PIXELS = 46;

// 1 under a clear sky, 0 where rain or a sandstorm hides it: the fog says which.
export const clearness = (fogFar: number): number => THREE.MathUtils.smoothstep(fogFar, CAMP_RAIN_FOG, CAMP_RAIN_FOG + 180);

function dome(moon: THREE.Vector3): THREE.BufferGeometry {
  const geometry = new THREE.SphereGeometry(RADIUS + 20, 32, 14, 0, Math.PI * 2, 0, Math.PI * 0.56);
  const position = geometry.getAttribute('position');
  const colours = new Float32Array(position.count * 3);
  const at = new THREE.Vector3();
  const colour = new THREE.Color();
  for (let i = 0; i < position.count; i++) {
    at.fromBufferAttribute(position, i).normalize();
    colour.copy(LOW).lerp(HIGH, THREE.MathUtils.smoothstep(at.y, -0.05, 0.6));
    colour.lerp(MOONLIT, 0.42 * Math.max(0, at.dot(moon)) ** 10);
    colour.toArray(colours, i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  return geometry;
}

const vertexShader = /* glsl */ `
attribute float size;
attribute float bright;
varying float vBright;
varying float vMoon;
uniform float screen;
void main() {
  vBright = bright;
  vMoon = step(20.0, size);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = size * screen;
}
`;
const fragmentShader = /* glsl */ `
varying float vBright;
varying float vMoon;
uniform float clear;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float d = length(p);
  float star = smoothstep(1.0, 0.2, d) * vBright;
  // The moon: a crisp disc with its grey seas, in a soft ring of light.
  float seas = smoothstep(0.16, 0.05, length(p - vec2(-0.1, -0.12))) + smoothstep(0.13, 0.04, length(p - vec2(0.1, 0.02))) + smoothstep(0.1, 0.03, length(p - vec2(-0.06, 0.16)));
  float disc = smoothstep(0.36, 0.33, d) * (1.0 - 0.17 * min(1.0, seas));
  float ring = pow(max(0.0, 1.0 - d), 2.5) * 0.45;
  vec3 colour = mix(vec3(0.82, 0.88, 1.0) * star, vec3(1.0, 0.98, 0.9) * disc + vec3(0.5, 0.62, 0.95) * ring, vMoon);
  gl_FragColor = vec4(colour * clear, 1.0);
}
`;

export interface CampSky {
  dome: THREE.Mesh;
  stars: THREE.Points;
}

export function createCampSky(moonDirection: Vec3, options: { stars: number }): CampSky {
  const moon = new THREE.Vector3(moonDirection.x, moonDirection.y, moonDirection.z).normalize();
  const domeMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, transparent: true, depthWrite: false });
  const sky = new THREE.Mesh(dome(moon), domeMaterial);
  sky.name = 'camp-sky';
  sky.renderOrder = -20;
  sky.frustumCulled = false;

  const count = options.stars + 1;
  const position = new Float32Array(count * 3);
  const size = new Float32Array(count);
  const bright = new Float32Array(count);
  for (let i = 0; i < options.stars; i++) {
    const y = 0.04 + 0.95 * hash(i, 61);
    const angle = hash(i, 62) * Math.PI * 2;
    const flat = Math.sqrt(1 - y * y);
    position.set([Math.cos(angle) * flat * RADIUS, y * RADIUS, Math.sin(angle) * flat * RADIUS], i * 3);
    const rare = hash(i, 63) ** 5;
    size[i] = 2 + 2.6 * rare;
    // Fainter in the haze over the hills.
    bright[i] = (0.3 + 0.7 * rare) * THREE.MathUtils.smoothstep(y, 0.02, 0.3);
  }
  position.set(moon.clone().multiplyScalar(RADIUS).toArray(), options.stars * 3);
  size[options.stars] = MOON_PIXELS * 3;
  bright[options.stars] = 1;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('size', new THREE.BufferAttribute(size, 1));
  geometry.setAttribute('bright', new THREE.BufferAttribute(bright, 1));
  const uniforms = { screen: { value: 1 }, clear: { value: 1 } };
  const stars = new THREE.Points(geometry, new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  stars.name = 'camp-stars';
  stars.renderOrder = -19;
  stars.frustumCulled = false;

  const buffer = new THREE.Vector2();
  const clearOf = (scene: THREE.Object3D) => clearness((scene as THREE.Scene).fog instanceof THREE.Fog ? ((scene as THREE.Scene).fog as THREE.Fog).far : Infinity);
  sky.onBeforeRender = (_, scene) => {
    domeMaterial.opacity = clearOf(scene);
  };
  stars.onBeforeRender = (renderer, scene) => {
    uniforms.clear.value = clearOf(scene);
    // The sizes are for a picture 1080 pixels high.
    uniforms.screen.value = renderer.getDrawingBufferSize(buffer).y / 1080;
  };
  return { dome: sky, stars };
}
