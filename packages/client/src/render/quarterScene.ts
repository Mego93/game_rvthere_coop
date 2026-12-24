import { JAM_BLOCKS, QUARTER_BAY, QUARTER_KERB, QUARTER_SOLIDS, QUARTER_TOWER, QUARTER_WORKS, quarterHeight, type AttendantSignal, type BuiltCourse } from '@lodgy/shared';
import * as THREE from 'three';
import { fitted, instantiate } from './models';
import { buildBlocks, type Planting, type QuarterBuild } from './quarterBuildings';
import { createHalos } from './quarterHalos';
import { batchOf, partsOf, type Batch } from './quarterInstances';
import { JAM_LITE_NEAR, QuarterKit, showQuarterDetail } from './quarterKit';
import { bakeQuarterLight, lampGlows, landmarkGlows } from './quarterLight';
import { createQuarterMaterials } from './quarterMaterials';
import { createStrollers, type PlayerCar } from './quarterPeople';
import { signTexture, signUv } from './quarterSigns';
import { SKY_FOG, createQuarterSky } from './quarterSky';
import { buildStreet, streetPlan } from './quarterStreet';
import { stackTower } from './quarterTower';

export const PLANT_RANGE = { full: 120, lite: 60 } as const;
export const PLANT_CAPACITY = { full: 36, lite: 14 } as const;
const PLANT_KEYS: Record<Planting['kind'], string> = { palm: 'airport.palmTall', slimPalm: 'airport.palmSlim', olive: 'decor.tree.olive', broadleaf: 'decor.broadleaf', poplar: 'decor.tree.poplarA', sage: 'decor.bush.sage' };
const REFRESH = 4;

export interface QuarterScene {
  group: THREE.Group;
  // `car` lets the walkers step out of the players' way.
  update(args: { camera: THREE.Camera; now: number; parked: boolean; signal: AttendantSignal | null }, car?: PlayerCar | null): void;
  dispose(): void;
}

// Everything that stands still, without a model or a picture: what the tests measure.
export function buildQuarter(jam = false): QuarterBuild {
  const build: QuarterBuild = { kit: new QuarterKit(), halos: [], plants: [], glows: [] };
  buildBlocks(build, jam ? JAM_BLOCKS : undefined);
  buildStreet(build, streetPlan(jam));
  return build;
}

// `jam` is Wednesday: the same streets by day in the rain, the works finished and the riad's place left empty.
export function createQuarterScene(_course: BuiltCourse, opts: { lite: boolean; flat: boolean; jam?: boolean }): QuarterScene {
  const { lite, flat, jam = false } = opts;
  const group = new THREE.Group();
  group.name = 'quarter';
  const build = buildQuarter(jam);
  const signs = flat ? null : signTexture(lite);
  const materials = createQuarterMaterials(lite, flat, bakeQuarterLight([...lampGlows(), ...landmarkGlows(), ...build.glows]), signs, jam);
  const statics = new THREE.Group();
  build.kit.flush(statics, (name) => materials.get(name));
  group.add(statics);

  const own: (() => void)[] = [];
  // A model's instance with its own lit copies of the materials.
  const dressed = (key: string, change: (material: THREE.MeshStandardMaterial) => void = () => {}): THREE.Group | null => {
    const model = instantiate(key);
    model?.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      const material = (mesh.material as THREE.MeshStandardMaterial).clone();
      material.userData = { ...material.userData, shared: false };
      change(material);
      materials.patch(material);
      mesh.material = material;
      own.push(() => material.dispose());
    });
    return model;
  };
  const stand = (object: THREE.Object3D, name: string, x: number, y: number, z: number, yaw = 0) => {
    object.name = name;
    object.position.set(x, y, z);
    object.rotation.y = yaw;
    group.add(object);
    return object;
  };

  // The two fine cars either side of the space, filling their boxes, under their made-up plates.
  QUARTER_SOLIDS.filter((s) => s.key.startsWith('quarter.parked.')).forEach((s) => {
    const west = s.key.endsWith('west');
    const model = dressed(west ? 'quarter.coupe' : 'quarter.limousine', (m) => {
      m.roughness = 0.25;
      m.metalness = 0.35;
    });
    if (!model) return;
    // The car's own nose is at -z; the box is long from east to west.
    stand(fitted(model, { x: s.d, y: s.h, z: s.w }), s.key, s.x, s.floor, s.z, QUARTER_BAY.yaw);
    const plate = west ? 'plate-coupe' : 'plate-limousine';
    for (const end of [-1, 1]) {
      const g = new THREE.PlaneGeometry(0.62, 0.31);
      const uv = g.getAttribute('uv');
      const [bl, br, tr, tl] = signUv(plate);
      [tl, tr, bl, br].forEach((p, i) => uv.setXY(i, p![0], p![1]));
      g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(12).fill(1), 3));
      stand(new THREE.Mesh(g, materials.get('sign')), `plate-${s.key}`, s.x + end * (s.w / 2 + 0.03), s.floor + 0.55, s.z, (end * Math.PI) / 2);
      own.push(() => g.dispose());
    }
  });

  // The mosque's tower, seen from outside only, lit from below.
  const tower = dressed('quarter.tower', (m) => {
    if (jam) return;
    m.emissive.set(0xd8aa78);
    m.emissiveMap = m.map;
    m.fog = false;
  });
  // The floodlights at its foot.
  if (!jam) for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) build.halos.push({ x: QUARTER_TOWER.x + (dx * QUARTER_TOWER.size) / 2, y: quarterHeight(QUARTER_TOWER.z) + 4.4, z: QUARTER_TOWER.z + (dz * QUARTER_TOWER.size) / 2, size: 3, colour: 0xffd9a0 });
  if (tower) {
    const stacked = new THREE.Group();
    for (const part of partsOf(tower)) {
      for (const geometry of stackTower(part.geometry, QUARTER_TOWER.size, QUARTER_TOWER.height)) {
        stacked.add(new THREE.Mesh(geometry, part.material));
        own.push(() => geometry.dispose());
      }
      part.geometry.dispose();
    }
    stand(stacked, 'tower', QUARTER_TOWER.x, quarterHeight(QUARTER_TOWER.z) + QUARTER_KERB, QUARTER_TOWER.z);
  }

  // Plant and machinery behind the hoarding.
  const works = (key: string, name: string, dx: number, z: number, yaw: number) => {
    const model = jam ? null : dressed(key);
    if (model) stand(model, name, (QUARTER_WORKS.x0 + QUARTER_WORKS.x1) / 2 + dx, quarterHeight(z), z, yaw);
  };
  works('decor.works.digger', 'works-digger', 1, 4, 0.6);
  works('decor.works.gravel', 'works-gravel', -4, 18, 0.3);
  works('decor.works.gravel', 'works-gravel', 3, -12, 2.1);
  for (let i = 0; i < 6; i++) works('decor.works.cone', 'works-cone', -5 + i * 2, 31 - (i % 2) * 0.6, i);
  for (let i = 0; i < 5; i++) works('decor.works.cone', 'works-cone', 5 - i * 2.2, -16 - (i % 2) * 0.5, i);
  for (const [dx, z] of [[-3, 27], [3, 27], [0, -19]] as const) works('decor.works.barrier', 'works-barrier', dx, z, 0);
  for (const [dx, z] of [[-6, 24], [6, -6], [-6, 8]] as const) works('decor.works.light', 'works-light', dx, z, 0);

  const range = PLANT_RANGE[lite ? 'lite' : 'full'];
  const batches = new Map<Planting['kind'], { batch: Batch; height: number }>();
  const plantBatch = (kind: Planting['kind']) => {
    let found = batches.get(kind);
    if (!found) {
      const batch = batchOf(PLANT_KEYS[kind], PLANT_CAPACITY[lite ? 'lite' : 'full'], (m) => materials.patch(m));
      if (!batch) return null;
      const box = new THREE.Box3();
      for (const mesh of batch.meshes) box.union(mesh.geometry.boundingBox!);
      group.add(...batch.meshes);
      batches.set(kind, (found = { batch, height: Math.max(0.1, box.max.y) }));
    }
    return found;
  };
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const plant = (x: number, z: number) => {
    const near = build.plants.map((p) => ({ p, far: Math.hypot(p.x - x, p.z - z) })).filter((e) => e.far < range).sort((a, b) => a.far - b.far);
    for (const { batch } of batches.values()) batch.clear();
    for (const { p } of near) {
      const found = plantBatch(p.kind);
      if (!found) continue;
      const s = p.height / found.height;
      found.batch.add(matrix.compose(new THREE.Vector3(p.x, p.y, p.z), quaternion.setFromAxisAngle(up, p.yaw), new THREE.Vector3(s, s, s)));
    }
    for (const { batch } of batches.values()) batch.commit();
  };

  const halos = createHalos(build.halos.length);
  // Lamps left burning in the rain glow small.
  build.halos.forEach((halo, i) => halos.set(i, jam ? { ...halo, size: halo.size * 0.4 } : halo));
  halos.count(build.halos.length);
  group.add(halos.points);

  // By day the sky is the game's own overcast.
  const sky = jam ? null : createQuarterSky(lite);
  if (sky) group.add(sky.group);

  const people = createStrollers({ lite, jam });
  group.add(people.group);

  let at: { x: number; z: number } | null = null;
  return {
    group,
    update({ camera, now, parked, signal }, car = null) {
      // The game's own night fades to brown; the quarter's to its blue.
      const fog = (group.parent as THREE.Scene | null)?.fog;
      if (!jam) fog?.color.setHex(SKY_FOG);
      const eye = camera.position;
      if (!at || Math.hypot(eye.x - at.x, eye.z - at.z) > REFRESH) {
        at = { x: eye.x, z: eye.z };
        showQuarterDetail(statics, eye.x, eye.z, lite, jam && lite ? JAM_LITE_NEAR : undefined);
        plant(eye.x, eye.z);
      }
      people.update({ camera, now, parked, signal, car });
    },
    dispose() {
      people.dispose();
      sky?.dispose();
      halos.dispose();
      for (const { batch } of batches.values()) batch.dispose();
      for (const undo of own) undo();
      statics.traverse((object) => (object as THREE.BatchedMesh).isBatchedMesh && (object as THREE.BatchedMesh).dispose());
      materials.dispose();
      signs?.dispose();
      group.removeFromParent();
    },
  };
}
