import * as THREE from 'three';

// The fire-eater's breath: one tongue of flame from the torch, drawn as a ribbon that always faces the eye.
const vertexShader = /* glsl */ `
uniform vec3 uFrom;
uniform vec3 uAlong;
uniform float uWide;
varying vec2 vUv;
void main() {
  vUv = vec2(position.x, position.y);
  // It curls upwards as it goes.
  vec3 at = uFrom + uAlong * position.x + vec3(0.0, position.x * position.x * 0.22, 0.0);
  vec3 side = normalize(cross(uAlong, cameraPosition - at));
  at += side * position.y * uWide;
  gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
}
`;
const fragmentShader = /* glsl */ `
uniform float uTime;
uniform float uStrength;
varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main() {
  float u = vUv.x;
  float n = noise(vec2(u * 5.0 - uTime * 9.0, vUv.y * 2.5)) * 0.65 + noise(vec2(u * 11.0 - uTime * 17.0, vUv.y * 5.0)) * 0.35;
  // Narrow at the lips, full past the middle, torn at the tip.
  float wide = pow(u, 0.7) * pow(max(1.0 - u, 0.0), 0.55) * 1.5 + 0.05;
  float v = abs(vUv.y + (n - 0.5) * 0.7 * u);
  float body = smoothstep(wide, wide * 0.2, v) * smoothstep(1.0, 0.55, u + (n - 0.5) * 0.6);
  float core = smoothstep(wide * 0.45, 0.0, v) * smoothstep(0.65, 0.05, u);
  vec3 colour = mix(vec3(1.0, 0.45, 0.06), vec3(0.75, 0.09, 0.01), smoothstep(0.35, 0.95, u)) * body * (0.3 + 1.0 * n) + vec3(1.0, 0.82, 0.42) * core * 0.85;
  gl_FragColor = vec4(colour * uStrength, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export interface FireTongue {
  mesh: THREE.Mesh;
  // From the torch along `along`, its length; a strength of 0 puts it out.
  set(from: { x: number; y: number; z: number }, along: { x: number; y: number; z: number }, strength: number, seconds: number): void;
  dispose(): void;
}

export function createFireTongue(): FireTongue {
  const geometry = new THREE.PlaneGeometry(1, 2, 16, 4).translate(0.5, 0, 0);
  const uniforms = { uFrom: { value: new THREE.Vector3() }, uAlong: { value: new THREE.Vector3(0, 0, 1) }, uWide: { value: 0.3 }, uTime: { value: 0 }, uStrength: { value: 0 } };
  const material = new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'fire-tongue';
  mesh.userData.soft = true;
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  mesh.visible = false;
  return {
    mesh,
    set(from, along, strength, seconds) {
      mesh.visible = strength > 0.01;
      uniforms.uFrom.value.set(from.x, from.y, from.z);
      uniforms.uAlong.value.set(along.x, along.y, along.z);
      uniforms.uWide.value = 0.08 + uniforms.uAlong.value.length() * 0.15;
      uniforms.uStrength.value = strength;
      uniforms.uTime.value = (uniforms.uTime.value + seconds) % 600;
    },
    dispose() {
      mesh.removeFromParent();
      geometry.dispose();
      material.dispose();
    },
  };
}
