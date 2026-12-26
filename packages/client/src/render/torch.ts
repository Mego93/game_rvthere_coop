import * as THREE from 'three';

export const TORCH_INTENSITY = 38;
export const TORCH_RANGE = 20;
export const TORCH_ANGLE = 0.62;
// m above the feet the phone is held, and how far down it is tipped from the look.
export const TORCH_HEIGHT = 1.25;
export const TORCH_TIP = 0.22;

export interface TorchBearer {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface Torches {
  group: THREE.Group;
  // `self` is the local player's feet and aim; `others` the friends seen with their phones lit.
  update(args: { self: (TorchBearer & { pitch: number }) | null; others: readonly TorchBearer[]; on: boolean }): void;
  dispose(): void;
}

// The way a torch points: yaw 0 is -z, a positive pitch looks up.
export function torchDirection(yaw: number, pitch: number, out = new THREE.Vector3()): THREE.Vector3 {
  const tipped = Math.max(-1.2, Math.min(0.5, pitch - TORCH_TIP));
  return out.set(-Math.sin(yaw) * Math.cos(tipped), Math.sin(tipped), -Math.cos(yaw) * Math.cos(tipped));
}

// A soft round fall-off in the vertex colours, lying flat.
function pool(radius: number): THREE.BufferGeometry {
  const geometry = new THREE.RingGeometry(0.001, radius, 24, 4);
  const at = geometry.getAttribute('position');
  const shade = new Float32Array(at.count * 3);
  for (let i = 0; i < at.count; i++) {
    const fade = Math.max(0, 1 - Math.hypot(at.getX(i), at.getY(i)) / radius) ** 1.5;
    shade.set([fade, 0.95 * fade, 0.82 * fade], i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(shade, 3));
  return geometry.rotateX(-Math.PI / 2);
}

const OTHERS = 5;

// A round soft dot, so that a point is not drawn as a square. Data, so it needs no page.
function dot(): THREE.DataTexture {
  const size = 32;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const fade = Math.max(0, 1 - Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) / (size / 2));
      data.set([255, 255, 255, Math.round(255 * fade)], (y * size + x) * 4);
    }
  const texture = new THREE.DataTexture(data, size, size);
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

// One real light, for one's own phone; the others' are soft glows on the ground and a bright point at the phone.
export function createTorches(): Torches {
  const group = new THREE.Group();
  group.name = 'torches';
  // Always in the scene, dimmed when off, so that no shader is built in the middle of play.
  const light = new THREE.SpotLight(0xfff1d6, 0, TORCH_RANGE, TORCH_ANGLE, 0.75, 1.1);
  group.add(light, light.target);
  const disc = pool(1);
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, opacity: 0.22, depthWrite: false });
  const pools = new THREE.InstancedMesh(disc, glow, OTHERS);
  pools.frustumCulled = false;
  pools.count = 0;
  pools.renderOrder = 3;
  group.add(pools);
  const points = new THREE.BufferGeometry();
  points.setAttribute('position', new THREE.BufferAttribute(new Float32Array(OTHERS * 3), 3));
  const round = dot();
  const spark = new THREE.PointsMaterial({ color: 0xfff6dc, size: 0.24, map: round, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
  const phones = new THREE.Points(points, spark);
  phones.frustumCulled = false;
  group.add(phones);
  const direction = new THREE.Vector3();
  const matrix = new THREE.Matrix4();
  const turn = new THREE.Quaternion();
  const place = new THREE.Vector3();
  const size = new THREE.Vector3();

  return {
    group,
    update({ self, others, on }) {
      light.intensity = on && self ? TORCH_INTENSITY : 0;
      if (self) {
        torchDirection(self.yaw, self.pitch, direction);
        light.position.set(self.x - Math.sin(self.yaw) * 0.35, self.y + TORCH_HEIGHT, self.z - Math.cos(self.yaw) * 0.35);
        light.target.position.copy(light.position).add(direction);
      }
      const shown = on ? others.slice(0, OTHERS) : [];
      shown.forEach((bearer, i) => {
        const [fx, fz] = [-Math.sin(bearer.yaw), -Math.cos(bearer.yaw)];
        turn.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, bearer.yaw);
        pools.setMatrixAt(i, matrix.compose(place.set(bearer.x + fx * 2.2, bearer.y + 0.07, bearer.z + fz * 2.2), turn, size.set(1.2, 1, 2.2)));
        points.getAttribute('position').setXYZ(i, bearer.x + fx * 0.4, bearer.y + TORCH_HEIGHT, bearer.z + fz * 0.4);
      });
      pools.count = shown.length;
      pools.visible = shown.length > 0;
      pools.instanceMatrix.needsUpdate = true;
      points.setDrawRange(0, shown.length);
      points.getAttribute('position').needsUpdate = true;
      phones.visible = shown.length > 0;
    },
    dispose() {
      pools.dispose();
      disc.dispose();
      glow.dispose();
      points.dispose();
      spark.dispose();
      round.dispose();
      light.dispose();
    },
  };
}
