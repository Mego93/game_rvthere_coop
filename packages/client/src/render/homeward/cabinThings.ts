import * as THREE from 'three';
import { canvasTexture } from '../signTexture';
import { at, createPen, HomewardBatch, pour, rod, sheet, soft, turned, type Brush, type LightFn, type Surface } from './homewardKit';

// The small things of the cabin: Luiz's glass, blanket, bag and coffee, and what flies about in the turbulence.

const daylight: LightFn = (_p, n) => {
  const k = 0.72 + 0.22 * Math.max(0, n.y) + 0.16 * Math.max(0, n.z) - 0.1 * Math.max(0, -n.y);
  return [k * 1.03, k, k * 0.95];
};

// One mesh made of several pieces.
export function thing(name: string, build: (pen: Brush) => void): THREE.Mesh {
  const batch = new HomewardBatch(daylight);
  build(createPen(batch));
  const mesh = batch.group(name).children[0] as THREE.Mesh;
  mesh.name = name;
  return mesh;
}

const CLOTH: Surface = { key: 'plain', kind: 'baked', map: null, doubleSide: true };

const ring = (pen: Brush, x: number, y: number, z: number, radius: number, thick: number, colour: number, arc = Math.PI * 2, turn = 0) => pour(pen, CLOTH, new THREE.TorusGeometry(radius, thick, 8, 20, arc), at(x, y, z).multiply(new THREE.Matrix4().makeRotationZ(turn)), colour);

export const glassOfWater = () => thing('glass', (pen) => {
  turned(pen, CLOTH, 0, 0, 0, [[0, 0], [0.052, 0], [0.066, 0.17], [0.059, 0.17], [0.052, 0.12], [0, 0.12]], 0xcfeaf5);
  turned(pen, CLOTH, 0, 0.02, 0, [[0, 0], [0.056, 0], [0.063, 0.1], [0, 0.1]], 0x58b6e8);
  rod(pen, CLOTH, [0.01, 0.06, 0], [0.06, 0.24, 0.01], 0.008, 0xe4572e);
});

// A blanket draped along a side profile of [forward, height] points, in the figure's own frame: +z is where he faces.
function drape(name: string, profile: readonly (readonly [number, number])[], half: number) {
  return thing(name, (pen) => {
    const curve = new THREE.CatmullRomCurve3(profile.map(([z, y]) => new THREE.Vector3(0, y, z)));
    const point = (u: number, v: number): [number, number, number] => {
      const at = curve.getPoint(v);
      const side = u * 2 - 1;
      const fold = Math.sin(u * Math.PI * 5 + v * 3) * 0.016;
      // The sides fall away from the middle, and the far end spreads wider.
      return [side * half * (0.82 + 0.28 * v), at.y - side * side * 0.07 + fold, at.z + fold - side * side * 0.03];
    };
    const stripe = (u: number, v: number) => (Math.abs(v - 0.84) < 0.035 || Math.abs(v - 0.72) < 0.02 || Math.abs(v - 0.05) < 0.035 ? 0xf2cf8f : Math.sin(u * Math.PI * 5 + v * 3) > 0.35 ? 0xd4634a : 0xbd4c37);
    sheet(pen, CLOTH, 20, 28, point, stripe);
    for (const v of [0, 1]) for (let i = 0; i < 14; i++) rod(pen, CLOTH, point(i / 14, v), point((i + 1) / 14, v), 0.022, v === 0 ? 0xf2cf8f : 0xbd4c37, 6);
  });
}

// Over his knees.
export const lapBlanket = () => drape('blanket', [[-0.08, 0.6], [0.08, 0.6], [0.24, 0.58], [0.33, 0.47], [0.36, 0.3]], 0.22);

export const paperBag = () => thing('bag', (pen) => {
  turned(pen, CLOTH, 0, -0.13, 0, [[0, 0], [0.078, 0], [0.09, 0.1], [0.074, 0.19], [0.1, 0.24], [0.088, 0.245], [0.066, 0.19], [0, 0.17]], 0xd3a770, 10);
});

export const coffeeCup = () => thing('coffee', (pen) => {
  turned(pen, CLOTH, 0, -0.08, 0, [[0, 0], [0.05, 0], [0.068, 0.15], [0.072, 0.165], [0, 0.17]], 0xf6f1e8);
  turned(pen, CLOTH, 0, -0.035, 0, [[0, 0], [0.058, 0], [0.064, 0.06], [0, 0.06]], 0xb0703f);
  turned(pen, CLOTH, 0, 0.085, 0, [[0, 0], [0.074, 0], [0.066, 0.025], [0, 0.03]], 0x4a3a34);
});

// The little table in front of Luiz's seat.
export const trayTable = () => thing('tray', (pen) => {
  soft(pen, CLOTH, 0, 0, 0, 0.34, 0.035, 0.34, 0xded5c4, { radius: 0.016 });
  rod(pen, CLOTH, [0.15, -0.01, 0], [0.24, -0.3, 0], 0.018, 0x8a847c);
});

// Drawn up to the chin while he sleeps.
export const sleepBlanket = () => drape('sleep-blanket', [[0.03, 0.86], [0.13, 0.76], [0.15, 0.64], [0.24, 0.62], [0.35, 0.52], [0.4, 0.3], [0.41, 0.14]], 0.25);

const FLYERS: readonly (() => THREE.Mesh)[] = [
  () => thing('cups', (pen) => {
    turned(pen, CLOTH, 0, -0.09, 0, [[0, 0], [0.065, 0], [0.095, 0.18], [0.082, 0.18], [0.06, 0.04], [0, 0.04]], 0xf6f1e8);
    ring(pen, 0, -0.01, 0, 0.001, 0.001, 0xf6f1e8);
    turned(pen, CLOTH, 0, -0.035, 0, [[0, 0], [0.079, 0], [0.087, 0.05], [0, 0.05]], 0xe4572e);
  }),
  () => thing('napkins', (pen) => {
    soft(pen, CLOTH, 0, 0, 0, 0.24, 0.018, 0.24, 0xfff9ee, { radius: 0.008 });
    soft(pen, CLOTH, 0.02, 0.016, 0.01, 0.17, 0.014, 0.17, 0xf0e6d4, { radius: 0.006 });
  }),
  () => thing('pillows', (pen) => {
    soft(pen, CLOTH, 0, 0, 0, 0.42, 0.15, 0.3, 0x8fb8d8, { radius: 0.072, smooth: 3 });
    soft(pen, CLOTH, 0, 0, 0, 0.1, 0.155, 0.31, 0xf4ecdd, { radius: 0.04 });
  }),
  () => thing('shoes', (pen) => {
    soft(pen, CLOTH, 0.02, -0.05, 0, 0.36, 0.06, 0.15, 0xf4ecdd, { radius: 0.028 });
    soft(pen, CLOTH, 0.07, 0.005, 0, 0.24, 0.1, 0.14, 0xc0473a, { radius: 0.048 });
    soft(pen, CLOTH, -0.09, 0.03, 0, 0.15, 0.14, 0.14, 0xc0473a, { radius: 0.065 });
    ring(pen, -0.09, 0.1, 0, 0.045, 0.014, 0x6d231c);
  }),
  () => thing('headphones', (pen) => {
    ring(pen, 0, 0, 0, 0.15, 0.022, 0x3a3f4d, Math.PI);
    for (const x of [-0.15, 0.15]) {
      soft(pen, CLOTH, x, -0.035, 0, 0.09, 0.14, 0.12, 0x3a3f4d, { radius: 0.043 });
      soft(pen, CLOTH, x * 0.72, -0.035, 0, 0.04, 0.11, 0.1, 0xe4572e, { radius: 0.019 });
    }
  }),
  () => thing('magazines', (pen) => {
    soft(pen, CLOTH, 0, 0, 0, 0.3, 0.035, 0.38, 0x17a2a6, { radius: 0.014 });
    soft(pen, CLOTH, 0, 0.022, -0.09, 0.24, 0.012, 0.09, 0xfff2d6, { radius: 0.005 });
    soft(pen, CLOTH, 0.01, 0.022, 0.07, 0.2, 0.012, 0.14, 0xffc914, { radius: 0.005 });
  }),
  () => thing('peanuts', (pen) => {
    for (const [x, y, z] of [[0, 0, 0], [0.12, 0.07, 0.02], [-0.11, 0.05, -0.02], [0.03, -0.11, 0.03], [-0.07, -0.08, 0]] as const) {
      soft(pen, CLOTH, x, y, z, 0.085, 0.055, 0.055, 0xdba45c, { radius: 0.026, yaw: x * 9 });
    }
  }),
];

export interface Flyers {
  group: THREE.Group;
  // `count` things are wanted in the air; the others fall and go.
  update(count: number, seconds: number, now: number): void;
  dispose(): void;
}

export const FLYERS_MAX = 12;
const SLOTS = Array.from({ length: FLYERS_MAX }, (_, i) => ({
  kind: i % FLYERS.length,
  // Spread along the cabin so that the first ones are already far apart.
  x: [-2.8, 1.5, -0.7, 3.0, -4.0, 0.4, 2.3, -1.8, 4.1, -3.4, 1.0, -0.1][i]!,
  y: 1.62 + ((i * 5) % 7) * 0.095,
  z: 0.3 + ((i * 3) % 4) * 0.14,
  speed: 0.7 + ((i * 7) % 5) * 0.16,
  phase: i * 2.4,
}));

export function createFlyers(): Flyers {
  const group = new THREE.Group();
  group.name = 'flyers';
  const meshes = FLYERS.map((make, kind) => {
    const model = make();
    const room = SLOTS.filter((s) => s.kind === kind).length;
    const mesh = new THREE.InstancedMesh(model.geometry, model.material, room);
    mesh.name = model.name;
    mesh.frustumCulled = false;
    mesh.count = 0;
    group.add(mesh);
    return mesh;
  });
  const amount = SLOTS.map(() => 0);
  const fallen = SLOTS.map(() => 0);
  const matrix = new THREE.Matrix4();
  const place = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const size = new THREE.Vector3();
  return {
    group,
    update(count, seconds, now) {
      for (const mesh of meshes) mesh.count = 0;
      SLOTS.forEach((s, i) => {
        const wanted = i < count;
        // One after another, never all at once.
        if (wanted && amount[i] === 0 && SLOTS.slice(0, i).some((_, k) => k < count && amount[k]! < 0.25)) return;
        amount[i] = wanted ? Math.min(1, amount[i]! + seconds * 1.6) : amount[i]!;
        fallen[i] = wanted ? Math.max(0, fallen[i]! - seconds * 3) : amount[i]! > 0 ? fallen[i]! + seconds : 0;
        if (!wanted && fallen[i]! > 1.1) amount[i] = 0;
        const a = amount[i]!;
        if (a === 0) return;
        const t = now * s.speed + s.phase;
        const rise = 1 - (1 - a) ** 3;
        const drop = fallen[i]! * fallen[i]! * 3.2;
        const y = Math.max(0.12, 0.6 + (s.y - 0.6) * rise + Math.sin(t * 1.7) * 0.16 - drop);
        place.set(s.x + Math.sin(t * 0.8) * 0.45, y, s.z + Math.cos(t * 0.9) * 0.18);
        turn.setFromEuler(euler.set(Math.sin(t * 0.9) * 0.9, t * 0.7, Math.sin(t * 1.3) * 1.1));
        const mesh = meshes[s.kind]!;
        const gone = fallen[i]! > 0.8 ? 1 - (fallen[i]! - 0.8) / 0.3 : 1;
        mesh.setMatrixAt(mesh.count++, matrix.compose(place, turn, size.setScalar(1.2 * Math.min(1, a * 1.5) * Math.max(0, gone))));
      });
      for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      for (const mesh of meshes) {
        mesh.geometry.dispose();
        (mesh.material as THREE.Material).dispose();
        mesh.dispose();
      }
    },
  };
}

// A soft round light, or a letter, on a sprite; without a canvas it draws nothing but still counts as a draw.
export function glowTexture(): THREE.CanvasTexture | null {
  return canvasTexture(128, 128, (c, w) => {
    const g = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,0.9)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.45)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, w);
  });
}

export function zedTexture(): THREE.CanvasTexture | null {
  return canvasTexture(64, 64, (c) => {
    c.font = '800 46px system-ui, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineWidth = 8;
    c.lineJoin = 'round';
    c.strokeStyle = 'rgba(40,30,60,0.8)';
    c.strokeText('z', 32, 30);
    c.fillStyle = '#eaf2ff';
    c.fillText('z', 32, 30);
  });
}
