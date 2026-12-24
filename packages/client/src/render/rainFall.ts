import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { conditionsLook, type Look } from './conditions';
import { seeded } from './villaKit';

// Rain that can be seen: streaks falling round the camera, rings where they land and, where asked, an overcast sky.

export const DROPS = { full: 2200, lite: 800 } as const;
const SPLASHES = { full: 150, lite: 60 } as const;
// The box of rain that goes about with the camera, metres.
const BOX = new THREE.Vector3(26, 14, 26);
const FALL = 11;
const DRIFT = 1.4;

export interface Dry {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  top: number;
}

export interface RainFall {
  group: THREE.Group;
  update(camera: THREE.Camera, now: number): void;
  dispose(): void;
}

// Wednesday's light: the sun all but gone behind the cloud, a cold grey that closes the distance in.
export function rainyLook(): Look {
  const look = conditionsLook('midday', 'rain');
  return {
    ...look,
    // The page's own dots of rain stay off: the streaks here replace them, and indoors a near one is a grey square.
    rain: false,
    sunColour: 0xbccbe0,
    sunIntensity: look.sunIntensity * 0.35,
    ambient: look.ambient * 0.85,
    environmentIntensity: look.environmentIntensity * 0.62,
    backgroundIntensity: look.backgroundIntensity * 0.65,
    fog: { colour: 0x7f8a96, near: 25, far: 230 },
    exposure: look.exposure * 0.95,
  };
}

// Its night, without the page's dots either, and without the lamps a night room hangs on its players.
export function wetNightLook(): Look {
  return { ...conditionsLook('night', 'rain'), rain: false, headlights: false, playerLights: false };
}

const DROP_VERTEX = `
attribute vec3 seed;
attribute vec2 corner;
uniform float time;
uniform vec3 box;
uniform vec4 dryX;
uniform float dryTop;
varying float vAlong;
void main() {
  vec3 fall = vec3(${DRIFT.toFixed(2)}, -${FALL.toFixed(2)}, 0.0) * time;
  vec3 at = (fract(seed + (fall - cameraPosition) / box) - 0.5) * box + cameraPosition;
  vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), cameraPosition - at));
  vec3 p = at + side * corner.x * 0.009 + vec3(-${(DRIFT / FALL).toFixed(3)}, 1.0, 0.0) * corner.y * 0.6;
  // Nothing falls inside the house.
  float dry = step(dryX.x, at.x) * step(at.x, dryX.y) * step(dryX.z, at.z) * step(at.z, dryX.w) * step(at.y, dryTop);
  vAlong = (1.0 - corner.y) * (1.0 - dry);
  // A drop at the camera's nose would be a bar across the picture.
  vAlong *= smoothstep(1.0, 3.0, distance(at, cameraPosition));
  gl_Position = projectionMatrix * viewMatrix * vec4(mix(p, at, dry), 1.0);
}`;

const DROP_FRAGMENT = `
varying float vAlong;
void main() {
  gl_FragColor = vec4(0.72, 0.8, 0.9, 0.55 * vAlong);
  #include <colorspace_fragment>
}`;

const SKY_VERTEX = `
varying vec3 vWay;
void main() {
  vWay = position;
  vec4 at = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
  // At the far plane: it fills only what nothing else does.
  gl_Position = at.xyww;
}`;

const SKY_FRAGMENT = `
uniform float time;
varying vec3 vWay;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y);
}
void main() {
  vec3 way = normalize(vWay);
  vec2 p = way.xz / (max(way.y, 0.0) + 0.22) + time * vec2(0.012, 0.004);
  float cloud = noise(p * 1.3) * 0.55 + noise(p * 3.1) * 0.3 + noise(p * 7.7) * 0.15;
  vec3 colour = mix(vec3(0.075, 0.095, 0.13), vec3(0.33, 0.37, 0.43), smoothstep(0.28, 0.75, cloud));
  // The horizon is lost in the grey of the fog.
  colour = mix(vec3(0.21, 0.25, 0.30), colour, smoothstep(0.02, 0.32, way.y));
  gl_FragColor = vec4(colour, 1.0);
  #include <colorspace_fragment>
}`;

export function createRainFall(opts: { lite: boolean; sky: boolean; ground: (x: number, z: number) => number; dry?: Dry }): RainFall {
  const { lite, ground, dry } = opts;
  const group = new THREE.Group();
  group.name = 'rain-fall';
  const random = seeded(404);
  const time = { value: 0 };

  const count = DROPS[lite ? 'lite' : 'full'];
  const position = new Float32Array(count * 4 * 3);
  const seed = new Float32Array(count * 4 * 3);
  const corner = new Float32Array(count * 4 * 2);
  const index: number[] = [];
  for (let i = 0; i < count; i++) {
    const s = [random(), random(), random()];
    for (const [k, [x, y]] of ([[-1, 0], [1, 0], [1, 1], [-1, 1]] as const).entries()) {
      seed.set(s, (i * 4 + k) * 3);
      corner.set([x, y], (i * 4 + k) * 2);
    }
    index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('seed', new THREE.BufferAttribute(seed, 3));
  geometry.setAttribute('corner', new THREE.BufferAttribute(corner, 2));
  geometry.setIndex(index);
  const material = new THREE.ShaderMaterial({
    uniforms: {
      time,
      box: { value: BOX },
      dryX: { value: new THREE.Vector4(dry?.x0 ?? 1, dry?.x1 ?? 0, dry?.z0 ?? 1, dry?.z1 ?? 0) },
      dryTop: { value: dry?.top ?? 0 },
    },
    vertexShader: DROP_VERTEX,
    fragmentShader: DROP_FRAGMENT,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const drops = new THREE.Mesh(geometry, material);
  drops.name = 'rain-drops';
  drops.frustumCulled = false;
  drops.renderOrder = 6;
  group.add(drops);

  const many = SPLASHES[lite ? 'lite' : 'full'];
  // A ring and the crown of water thrown up inside it.
  const ring = new THREE.RingGeometry(0.72, 1, 10).rotateX(-Math.PI / 2);
  const crown = new THREE.CylinderGeometry(0.5, 0.28, 0.55, 8, 1, true).translate(0, 0.27, 0);
  const splashShape = mergeGeometries([ring, crown]);
  const splashLook = new THREE.MeshBasicMaterial({ color: 0xbfd0e4, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const splashes = new THREE.InstancedMesh(splashShape, splashLook, many);
  splashes.name = 'rain-splashes';
  splashes.frustumCulled = false;
  splashes.renderOrder = 5;
  group.add(splashes);
  const phases = Array.from({ length: many }, () => ({ at: random(), rate: 1.8 + random() * 1.4 }));

  let skyShape: THREE.BufferGeometry | null = null;
  let skyLook: THREE.ShaderMaterial | null = null;
  if (opts.sky) {
    skyShape = new THREE.SphereGeometry(1, 24, 12);
    skyLook = new THREE.ShaderMaterial({ uniforms: { time }, vertexShader: SKY_VERTEX, fragmentShader: SKY_FRAGMENT, side: THREE.BackSide, depthWrite: false });
    const sky = new THREE.Mesh(skyShape, skyLook);
    sky.name = 'rain-sky';
    sky.frustumCulled = false;
    // Drawn after the other solid things, over the pixels they left.
    sky.renderOrder = 4;
    group.add(sky);
  }

  const matrix = new THREE.Matrix4();
  const colour = new THREE.Color();
  const way = new THREE.Vector3();
  return {
    group,
    update(camera, now) {
      time.value = now;
      const eye = camera.position;
      camera.getWorldDirection(way);
      const reach = Math.hypot(way.x, way.z) || 1;
      // Gathered ahead of the camera, where they are seen.
      const [cx, cz] = [eye.x + (way.x / reach) * 7, eye.z + (way.z / reach) * 7];
      phases.forEach(({ at, rate }, i) => {
        const t = now * rate + at;
        const turn = Math.floor(t);
        const life = t - turn;
        // A new place at each of its turns, worked out from the turn's number.
        const where = seeded(i * 977 + turn * 131 + 5);
        const x = cx + (where() - 0.5) * 20;
        const z = cz + (where() - 0.5) * 20;
        const under = dry && x > dry.x0 && x < dry.x1 && z > dry.z0 && z < dry.z1;
        const size = under ? 0 : 0.025 + life * 0.085;
        matrix.makeScale(size, size * (1 - life) * 1.6, size).setPosition(x, ground(x, z) + 0.02, z);
        splashes.setMatrixAt(i, matrix);
        splashes.setColorAt(i, colour.setScalar(0.38 * (1 - life)));
      });
      splashes.instanceMatrix.needsUpdate = true;
      if (splashes.instanceColor) splashes.instanceColor.needsUpdate = true;
    },
    dispose() {
      for (const thing of [geometry, material, ring, crown, splashShape, splashLook, skyShape, skyLook]) thing?.dispose();
      splashes.dispose();
      group.removeFromParent();
    },
  };
}
