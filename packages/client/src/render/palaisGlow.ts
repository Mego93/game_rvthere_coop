import * as THREE from 'three';

// Flames, halos and points of light as pictures that face the eye: all of a room's in one draw, and no real light.
export type GlowKind = 'flame' | 'halo' | 'point';
export interface Glow {
  kind: GlowKind;
  // A flame's foot; the middle of a halo or a point.
  x: number;
  y: number;
  z: number;
  // Metres high.
  size: number;
  colour: number;
  strength: number;
}
const KINDS: Record<GlowKind, number> = { flame: 0, halo: 1, point: 2 };

const vertexShader = /* glsl */ `
attribute vec4 iAt;
attribute vec4 iTone;
uniform float uTime;
varying vec2 vUv;
varying vec4 vTone;
varying float vSeed;
void main() {
  vUv = position.xy;
  vTone = iTone;
  vSeed = fract(sin(dot(iAt.xz, vec2(12.98, 78.23))) * 43758.5);
  vec3 at = iAt.xyz;
  vec3 toEye = normalize(cameraPosition - at);
  vec3 side = normalize(vec3(toEye.z, 0.0, -toEye.x));
  vec3 rise = vec3(0.0, 1.0, 0.0);
  if (iTone.w < 0.5) {
    at += side * position.x * abs(iAt.w) * 0.5 + rise * (position.y + 0.72) * 0.5 * iAt.w;
  } else {
    // Out of the lamp it belongs to, so that the lamp does not cut it.
    float s = iAt.w;
    at += toEye * s * 0.25 + (side * position.x + cross(toEye, side) * position.y) * s * 0.5;
  }
  gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
  // One that the camera is about to pass through fades, so its edge never shows.
  if (iTone.w > 0.5) vTone.rgb *= smoothstep(0.45, 0.95, distance(cameraPosition, iAt.xyz) / abs(iAt.w));
}
`;
const fragmentShader = /* glsl */ `
uniform float uTime;
varying vec2 vUv;
varying vec4 vTone;
varying float vSeed;
void main() {
  vec3 colour;
  if (vTone.w < 0.5) {
    float t = uTime * (5.0 + vSeed * 3.0) + vSeed * 40.0;
    float up = (vUv.y + 0.72) / 1.5;
    float sway = (sin(t) * 0.09 + sin(t * 2.3 + vUv.y * 3.0) * 0.06) * max(up, 0.0);
    float x = (vUv.x + sway) * (2.7 + 0.25 * sin(t * 1.7));
    float wide = up < 0.0 ? 0.0 : sqrt(up) * (1.0 - up) * 2.1;
    float body = smoothstep(wide, wide * 0.35, abs(x)) * step(0.0, up) * smoothstep(1.0, 0.75, up);
    float core = smoothstep(wide * 0.65, 0.0, abs(x)) * smoothstep(0.75, 0.1, up);
    float halo = exp(-dot(vUv + vec2(0.0, 0.25), vUv + vec2(0.0, 0.25)) * 7.0) * 0.16 * (1.0 + 0.2 * sin(t * 1.3));
    colour = vTone.rgb * (body * 0.9 + halo) + vec3(1.0, 0.85, 0.55) * core * body * 1.6 * length(vTone.rgb);
    colour *= smoothstep(1.0, 0.8, max(abs(vUv.x), abs(vUv.y)));
  } else {
    float r = length(vUv);
    float soft = vTone.w < 1.5 ? pow(max(1.0 - r, 0.0), 2.6) * (0.93 + 0.07 * sin(uTime * 3.0 + vSeed * 30.0)) : smoothstep(0.5, 0.0, r) + pow(max(1.0 - r, 0.0), 3.0) * 0.4;
    colour = vTone.rgb * soft;
  }
  gl_FragColor = vec4(colour, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export interface GlowDraw {
  mesh: THREE.Mesh;
  set(index: number, glow: Glow, mirror?: number): void;
  show(count: number): void;
  update(seconds: number): void;
  dispose(): void;
}

const colour = new THREE.Color();

export function createGlows(most: number): GlowDraw {
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const at = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, most) * 4), 4);
  const tone = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, most) * 4), 4);
  geometry.setAttribute('iAt', at);
  geometry.setAttribute('iTone', tone);
  geometry.instanceCount = 0;
  const material = new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { uTime: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'glows';
  mesh.userData.soft = true;
  mesh.frustumCulled = false;
  return {
    mesh,
    // `mirror` is the height of the floor that shows it upside down.
    set(index, glow, mirror) {
      const { x, y, z, size, strength } = glow;
      if (mirror === undefined) at.setXYZW(index, x, y, z, size);
      else at.setXYZW(index, x, 2 * mirror - y, z, -size);
      colour.setHex(glow.colour).multiplyScalar(strength);
      tone.setXYZW(index, colour.r, colour.g, colour.b, KINDS[glow.kind]);
      at.needsUpdate = tone.needsUpdate = true;
    },
    show: (count) => void (geometry.instanceCount = count),
    update: (seconds) => void (material.uniforms.uTime!.value = (material.uniforms.uTime!.value + seconds) % 3600),
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
