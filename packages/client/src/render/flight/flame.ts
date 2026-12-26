import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// The burner's flame: two soft tongues and a halo, added to what is behind them. Its origin is at the coils.

const vertex = /* glsl */ `
attribute float core;
varying float vCore;
varying float vUp;
varying float vFace;
uniform float time;
uniform float strength;
void main() {
  vCore = core;
  float up = position.y / 2.6;
  vUp = up;
  vec3 p = position;
  p.y *= 0.55 + 0.45 * strength + 0.07 * sin(time * 23.0) + 0.05 * sin(time * 37.0 + 1.7);
  p.x += up * up * 0.13 * sin(time * 17.0 + p.y * 4.0);
  p.z += up * up * 0.11 * sin(time * 13.0 + p.y * 5.0);
  vec4 view = modelViewMatrix * vec4(p, 1.0);
  vFace = abs(dot(normalize(normalMatrix * normal), normalize(-view.xyz)));
  gl_Position = projectionMatrix * view;
}
`;
const fragment = /* glsl */ `
varying float vCore;
varying float vUp;
varying float vFace;
uniform float strength;
void main() {
  float soft = pow(vFace, mix(2.2, 1.4, vCore)) * smoothstep(1.0, 0.35, vUp) * smoothstep(-0.02, 0.08, vUp);
  vec3 outer = mix(vec3(1.0, 0.56, 0.1), vec3(0.95, 0.2, 0.03), vUp);
  vec3 inner = mix(mix(vec3(0.35, 0.55, 1.0), vec3(1.0, 0.95, 0.72), smoothstep(0.02, 0.2, vUp)), vec3(1.0, 0.7, 0.2), vUp);
  gl_FragColor = vec4(mix(outer, inner, vCore) * soft * strength * 1.1, 1.0);
}
`;

const haloVertex = /* glsl */ `
varying vec2 vAt;
uniform float strength;
void main() {
  vAt = position.xy;
  vec4 view = modelViewMatrix * vec4(0.0, 0.9, 0.0, 1.0);
  // Drawn a little toward the camera, so that the burner does not cut it.
  view.xyz += normalize(-view.xyz) * 0.6;
  view.xy += position.xy * (1.2 + 1.4 * strength);
  gl_Position = projectionMatrix * view;
}
`;
const haloFragment = /* glsl */ `
varying vec2 vAt;
uniform float strength;
void main() {
  float d = length(vAt);
  float glow = pow(max(0.0, 1.0 - d), 2.2) * 0.55;
  gl_FragColor = vec4(vec3(1.0, 0.52, 0.16) * glow * strength, 1.0);
}
`;

function tongue(radius: number, height: number, core: number): THREE.BufferGeometry {
  const points = Array.from({ length: 13 }, (_, i) => {
    const t = i / 12;
    return new THREE.Vector2(radius * Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.07)) ** 0.8 * (1 - t * 0.55) * (i === 12 ? 0 : 1), t * height);
  });
  const geometry = new THREE.LatheGeometry(points, 20);
  geometry.setAttribute('core', new THREE.BufferAttribute(new Float32Array(geometry.getAttribute('position').count).fill(core), 1));
  return geometry;
}

export interface Flame {
  group: THREE.Group;
  set(strength: number): void;
  dispose(): void;
}

// A still one does not flicker, for reduced motion.
export function createFlame(still = false): Flame {
  const group = new THREE.Group();
  group.name = 'flame';
  const parts = [tongue(0.36, 2.6, 0), tongue(0.17, 1.7, 1)];
  const geometry = mergeGeometries(parts)!;
  for (const part of parts) part.dispose();
  const uniforms = { time: { value: 0 }, strength: { value: 0 } };
  const shared = { uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide };
  const material = new THREE.ShaderMaterial({ ...shared, vertexShader: vertex, fragmentShader: fragment });
  const flame = new THREE.Mesh(geometry, material);
  flame.onBeforeRender = () => {
    uniforms.time.value = still ? 0 : performance.now() / 1000;
  };
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ ...shared, vertexShader: haloVertex, fragmentShader: haloFragment }));
  halo.frustumCulled = false;
  group.add(flame, halo);
  group.visible = false;
  return {
    group,
    set(strength) {
      uniforms.strength.value = strength;
      group.visible = strength > 0.001;
    },
    dispose() {
      for (const mesh of [flame, halo]) {
        mesh.geometry.dispose();
        (mesh.material as THREE.Material).dispose();
      }
    },
  };
}
