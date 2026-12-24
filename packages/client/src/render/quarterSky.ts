import * as THREE from 'three';
import { seeded } from './soukDressing';

// The quarter's own night over the game's: deep blue above, the town's warm glow low down, and stars.
export const SKY_RADIUS = 420;
// The far things fade into the sky just above the roofs.
export const SKY_FOG = 0x2b2c52;

const vertex = `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
  // Behind everything, whatever the camera's far plane.
  gl_Position = p.xyww;
}
`;

const fragment = `
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float up = max(d.y, 0.0);
  vec3 sky = mix(vec3(0.125, 0.165, 0.345), vec3(0.022, 0.045, 0.165), smoothstep(0.05, 0.55, up));
  sky = mix(sky, vec3(0.43, 0.25, 0.27), 1.0 - smoothstep(0.0, 0.2, up));
  sky = mix(sky, vec3(0.64, 0.38, 0.22), 1.0 - smoothstep(-0.02, 0.07, d.y));
  gl_FragColor = vec4(sky, 1.0);
}
`;

const starVertex = `
attribute float size;
varying float vSize;
uniform float scale;
void main() {
  vSize = size;
  vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
  gl_Position = p.xyww;
  gl_PointSize = size * scale;
}
`;

const starFragment = `
varying float vSize;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float glow = smoothstep(1.0, 0.15, d) * clamp(vSize * 0.34, 0.45, 1.0);
  gl_FragColor = vec4(vec3(0.86, 0.9, 1.0) * glow, 1.0);
}
`;

export interface QuarterSky {
  group: THREE.Group;
  dispose(): void;
}

export function createQuarterSky(lite: boolean): QuarterSky {
  const group = new THREE.Group();
  group.name = 'quarter-sky';
  const domeGeometry = new THREE.SphereGeometry(SKY_RADIUS, 24, 16);
  const domeMaterial = new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, side: THREE.BackSide, depthWrite: false });
  const dome = new THREE.Mesh(domeGeometry, domeMaterial);
  const random = seeded(2027);
  const count = lite ? 450 : 900;
  const position = new Float32Array(count * 3);
  const size = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const a = random() * Math.PI * 2;
    const y = 0.14 + random() ** 1.3 * 0.86;
    const r = Math.sqrt(1 - y * y);
    position.set([Math.cos(a) * r * SKY_RADIUS, y * SKY_RADIUS, Math.sin(a) * r * SKY_RADIUS], i * 3);
    size[i] = random() < 0.06 ? 3.2 + random() * 1.4 : 1.2 + random() * 1.4;
  }
  const starGeometry = new THREE.BufferGeometry();
  starGeometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  starGeometry.setAttribute('size', new THREE.BufferAttribute(size, 1));
  const scale = { value: 1 };
  const starMaterial = new THREE.ShaderMaterial({ uniforms: { scale }, vertexShader: starVertex, fragmentShader: starFragment, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
  const stars = new THREE.Points(starGeometry, starMaterial);
  const buffer = new THREE.Vector2();
  stars.onBeforeRender = (renderer) => {
    scale.value = Math.max(1, renderer.getDrawingBufferSize(buffer).y / 720);
  };
  // The dome first of all the solid things, the stars first of the see-through ones.
  dome.renderOrder = stars.renderOrder = -10;
  dome.frustumCulled = stars.frustumCulled = false;
  group.add(dome, stars);
  return {
    group,
    dispose() {
      domeGeometry.dispose();
      domeMaterial.dispose();
      starGeometry.dispose();
      starMaterial.dispose();
    },
  };
}
