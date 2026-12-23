import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { SOUK_ROOF, SOUK_SOLIDS, getCourse, soukInside, soukSolidBox } from '@lodgy/shared';
import * as THREE from 'three';
import { beforeAll, describe, expect, test } from 'vitest';
import { courseModelKeys, isCourseModel } from './courseModels';
import { OVERHEAD_CLEARANCE, lamps, soukOpen, walkHeight } from './soukDressing';
import { createSouk, type Souk } from './soukGoods';
import { SoukKit } from './soukKit';
import { bakeLight } from './soukLightmap';
import { soukLook } from './soukLook';
import { createSoukMaterials } from './soukMaterials';
import { SOUK_MODELS, SOUK_MODEL_NAMES } from './soukModels';
import { createSoukScene, propKey } from './soukScene';
import { buildStreet } from './soukStreet';
import { buildThings } from './soukThings';
import { buildWalls } from './soukWalls';
import { MODEL_MANIFEST, modelFile, type ModelKey } from './modelManifest';
import { conditionsLook } from './conditions';

const PUBLIC = resolve(__dirname, '../../public');
const ROOT = resolve(__dirname, '../../../..');
// m, how far a solid thing may stand out of its box or its wall.
const SLACK = 0.1;
const WALL_PROUD = 0.2;
const HEAD = 2.2;

let souk: Souk;
const built = new THREE.Group();

beforeAll(() => {
  const kit = new SoukKit(createSoukMaterials(false, bakeLight(lamps())), false, true);
  souk = createSouk(kit);
  buildWalls(souk);
  buildStreet(souk);
  buildThings(souk);
  kit.flush(built);
}, 60_000);

// Triangles switched on; the frame's own counts are measured by scripts/perf/soukBaseline.mjs.
const FULL_ON = 1_500_000;
const LITE_ON = 750_000;
function switchedOn(group: THREE.Group): number {
  let total = 0;
  group.traverse((object) => {
    const mesh = object as THREE.BatchedMesh;
    if (mesh.isBatchedMesh) {
      for (const { id } of mesh.userData.items as { id: number }[]) if (mesh.getVisibleAt(id)) total += mesh.getGeometryRangeAt(mesh.getGeometryIdAt(id))!.count / 3;
    } else if (mesh.isMesh) total += mesh.geometry.getAttribute('position').count / 3;
  });
  return total;
}

const solids = SOUK_SOLIDS.map((s) => ({ ...s, box: soukSolidBox(s) }));
const inSolid = (x: number, z: number, grow: number) => solids.some((s) => Math.abs(x - s.x) <= s.w / 2 + grow && Math.abs(z - s.z) <= s.d / 2 + grow);
// Open ground that a player's middle can be above, more than `proud` out from any building.
const inPath = (x: number, z: number, proud: number) => [[0, 0], [proud, 0], [-proud, 0], [0, proud], [0, -proud]].every(([dx, dz]) => soukOpen(x + dx!, z + dz!)) && !inSolid(x, z, SLACK);

function* vertices(soft: boolean): Generator<[THREE.Vector3, string]> {
  const point = new THREE.Vector3();
  for (const mesh of built.children as THREE.Mesh[]) {
    if (!soft && mesh.userData.soft) continue;
    const at = mesh.geometry.getAttribute('position');
    for (let i = 0; i < at.count; i++) yield [point.fromBufferAttribute(at, i), mesh.name];
  }
}

describe('what is drawn and what is solid', () => {
  test('S1: nothing hard stands in the paths without a box', () => {
    const found = new Set<string>();
    for (const [p, name] of vertices(false)) {
      // The stairs and the deck are ground of the course itself.
      if (!inPath(p.x, p.z, WALL_PROUD) || soukInside({ ...SOUK_ROOF.passage, x0: SOUK_ROOF.passage.x0 - 0.05, x1: SOUK_ROOF.passage.x1 + 0.05 }, p.x, p.z)) continue;
      const above = p.y - walkHeight(p.x, p.z);
      // Flat things lie on the paving; heads pass under the rest.
      if (above > 0.12 && above < HEAD) found.add(`${name} at ${p.x.toFixed(3)}, ${p.z.toFixed(3)}, ${above.toFixed(2)} up, y ${p.y.toFixed(2)}`);
    }
    expect([...found].slice(0, 12)).toEqual([]);
  });

  test('S2: no model stands in the paths without a box, but for the cats', () => {
    const position = new THREE.Vector3();
    const stray = souk.props.filter((prop) => {
      if (prop.model === 'cat' || prop.model === 'cat-asleep') return false;
      position.setFromMatrixPosition(prop.matrix);
      const above = position.y - walkHeight(position.x, position.z);
      return inPath(position.x, position.z, WALL_PROUD) && above > 0.12 && above < OVERHEAD_CLEARANCE;
    });
    expect(stray.map((p) => `${p.model} ${position.setFromMatrixPosition(p.matrix).toArray().map((v) => v.toFixed(1))}`)).toEqual([]);
  });

  test('S3: every solid box is filled over its footprint', () => {
    const STEP = 0.25;
    const bare: string[] = [];
    // Each solid's surface points, gathered in one pass over the triangles.
    const points = new Map<(typeof solids)[number], THREE.Vector3[]>(solids.map((s) => [s, []]));
    const triangle = new THREE.Triangle();
    for (const mesh of built.children as THREE.Mesh[]) {
      const at = mesh.geometry.getAttribute('position');
      for (let i = 0; i + 2 < at.count; i += 3) {
        triangle.setFromAttributeAndIndices(at as THREE.BufferAttribute, i, i + 1, i + 2);
        const { a: p, b: q, c: r } = triangle;
        const [low, high] = [Math.min(p.y, q.y, r.y), Math.max(p.y, q.y, r.y)];
        const [x0, x1, z0, z1] = [Math.min(p.x, q.x, r.x), Math.max(p.x, q.x, r.x), Math.min(p.z, q.z, r.z), Math.max(p.z, q.z, r.z)];
        for (const solid of solids) {
          if (x0 > solid.x + solid.w / 2 || x1 < solid.x - solid.w / 2 || z0 > solid.z + solid.d / 2 || z1 < solid.z - solid.d / 2 || low > solid.floor + 1.2 || high < solid.floor + 0.15) continue;
          const near = points.get(solid)!;
          for (let u = 0; u <= 1; u += 0.1) for (let v = 0; u + v <= 1; v += 0.1) near.push(new THREE.Vector3().addScaledVector(p, u).addScaledVector(q, v).addScaledVector(r, 1 - u - v));
        }
      }
    }
    for (const solid of solids) {
      const covered = new Set<string>();
      const near = points.get(solid)!;
      let cells = 0;
      for (let x = solid.x - solid.w / 2 + STEP / 2; x < solid.x + solid.w / 2; x += STEP) {
        for (let z = solid.z - solid.d / 2 + STEP / 2; z < solid.z + solid.d / 2; z += STEP) {
          cells++;
          if (near.some((p) => Math.abs(p.x - x) <= STEP / 2 + 0.06 && Math.abs(p.z - z) <= STEP / 2 + 0.06)) covered.add(`${x},${z}`);
        }
      }
      if (covered.size < cells * 0.85) bare.push(`${solid.key} at ${solid.x}, ${solid.z}: ${covered.size}/${cells}`);
    }
    expect(bare).toEqual([]);
  }, 60_000);
});

describe('the souk scene', () => {
  test('S4: it builds, turns to night and frees what it made', () => {
    const scene = createSoukScene(getCourse('souk'), { lite: true });
    expect(scene.group.children.filter((o) => (o as THREE.BatchedMesh).isBatchedMesh).length).toBeGreaterThan(8);
    scene.update({ feet: { x: 10, y: 0, z: 41 }, night: true, now: 1 });
    expect(scene.group.getObjectByName('marker-souk-atm')!.visible).toBe(true);
    expect(scene.group.getObjectByName('souk-halos')!.visible).toBe(true);
    scene.dispose();
  }, 60_000);

  test('S5: from anywhere in the squares, few enough triangles are switched on', () => {
    // Everything switched on round the eye, in view or not: the frame culls a part of it.
    const most = (lite: boolean) => {
      const scene = createSoukScene(getCourse('souk'), { lite });
      return Math.max(...[[-36, -21], [39, -29], [3, 34], [-7, 30], [-2, 0], [44, 10]].map(([x, z]) => {
        scene.update({ feet: null, night: false, now: 0, eye: { x: x!, y: 2, z: z! } });
        return switchedOn(scene.group);
      }));
    };
    const [full, light] = [most(false), most(true)];
    expect(light).toBeLessThan(full * 0.85);
    expect(full).toBeLessThan(FULL_ON);
    expect(light).toBeLessThan(LITE_ON);
  }, 120_000);

  test('S6: the night is a blue dusk, and the day is left as it is', () => {
    const night = soukLook(conditionsLook('night', 'clear'), 'night');
    expect(night.sky & 0xff).toBeGreaterThan(0x60);
    expect(night.hdriBackground).toBe(false);
    // The game's night light sits inside a walker's body and burns it white; the lanterns light the souk.
    expect(night.playerLights).toBe(false);
    const day = conditionsLook('midday', 'clear');
    expect(soukLook(day, 'midday')).toBe(day);
  });
});

describe('the souk models', () => {
  const keys = courseModelKeys('souk', []);

  test('S7: every model drawn is one the souk loads', () => {
    for (const prop of souk.props) expect(keys).toContain(propKey(prop.model) as ModelKey);
    for (const name of SOUK_MODEL_NAMES) {
      expect(isCourseModel(`souk.${name}`)).toBe(true);
      expect(souk.props.some((p) => p.model === name)).toBe(true);
    }
  });

  test('S8: new files stay within 8 MB on desktop and 4 on phones, and are credited', () => {
    const size = (light: boolean) => Object.values(SOUK_MODELS).reduce((sum, entry) => {
      const file = resolve(PUBLIC, 'models', modelFile(entry, light));
      expect(existsSync(file)).toBe(true);
      return sum + statSync(file).size;
    }, 0);
    expect(size(false)).toBeLessThan(8 * 1024 * 1024);
    expect(size(true)).toBeLessThan(4 * 1024 * 1024);
    for (const credits of [resolve(PUBLIC, 'CREDITS.md'), resolve(ROOT, 'CREDITS.md')]) {
      const text = readFileSync(credits, 'utf8');
      for (const name of SOUK_MODEL_NAMES) expect(text).toContain(`souk/near/${name}.glb`);
    }
    expect(existsSync(resolve(PUBLIC, 'models/souk/License.txt'))).toBe(true);
    expect(Object.keys(MODEL_MANIFEST).filter((k) => k.startsWith('souk.')).length).toBe(SOUK_MODEL_NAMES.length);
  });
});
