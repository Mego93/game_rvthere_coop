import * as THREE from 'three';
import type { Halo } from './quarterBuildings';

// The soft light round lamps and windows: points that add to what is behind them, all in one draw.

const vertex = `
attribute float size;
attribute vec3 tint;
varying vec3 vTint;
uniform float screen;
#include <fog_pars_vertex>
void main() {
  vTint = tint;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  // Toward the eye, so that the wall it hangs on does not cut it in half.
  float towards = min(size * 0.5, -mvPosition.z * 0.5);
  vec4 near = projectionMatrix * vec4(mvPosition.xyz * (1.0 - towards / max(0.001, -mvPosition.z)), 1.0);
  gl_Position.z = near.z / near.w * gl_Position.w;
  gl_PointSize = min(size * screen * projectionMatrix[1][1] / max(0.001, -mvPosition.z), screen * 0.35);
  #include <fog_vertex>
}
`;

const fragment = `
varying vec3 vTint;
#include <fog_pars_fragment>
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float glow = pow(max(0.0, 1.0 - d), 2.2) * 0.75 + smoothstep(0.22, 0.05, d) * 0.6;
  gl_FragColor = vec4(vTint * glow, 1.0);
  #ifdef USE_FOG
    gl_FragColor.rgb *= 1.0 - smoothstep(fogNear, fogFar, vFogDepth) * 0.8;
  #endif
  #include <colorspace_fragment>
}
`;

export interface Halos {
  points: THREE.Points;
  set(index: number, halo: Halo): void;
  count(n: number): void;
  dispose(): void;
}

export function createHalos(capacity: number): Halos {
  const geometry = new THREE.BufferGeometry();
  const position = new THREE.BufferAttribute(new Float32Array(capacity * 3), 3);
  const size = new THREE.BufferAttribute(new Float32Array(capacity), 1);
  const tint = new THREE.BufferAttribute(new Float32Array(capacity * 3), 3);
  geometry.setAttribute('position', position);
  geometry.setAttribute('size', size);
  geometry.setAttribute('tint', tint);
  const screen = { value: 800 };
  const material = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]),
    vertexShader: vertex,
    fragmentShader: fragment,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    fog: true,
  });
  material.uniforms.screen = screen;
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  const buffer = new THREE.Vector2();
  points.onBeforeRender = (renderer) => {
    screen.value = renderer.getDrawingBufferSize(buffer).y / 2;
  };
  const colour = new THREE.Color();
  return {
    points,
    set(i, halo) {
      if (i >= capacity) return;
      position.setXYZ(i, halo.x, halo.y, halo.z);
      size.setX(i, halo.size);
      colour.set(halo.colour);
      tint.setXYZ(i, colour.r, colour.g, colour.b);
    },
    count(n) {
      geometry.setDrawRange(0, Math.min(n, capacity));
      position.needsUpdate = size.needsUpdate = tint.needsUpdate = true;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
