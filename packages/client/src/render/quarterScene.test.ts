import { ATTENDANT_SIGNALS, getCourse, QUARTER_BLOCKS, QUARTER_PAVEMENTS, QUARTER_ROUNDABOUTS, QUARTER_SIGNS, QUARTER_SOLIDS, QUARTER_WORKS, quarterBlockBox, quarterInside, quarterSolidBox } from '@lodgy/shared';
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { SIDES, faceOf, stretches } from './quarterBuildings';
import { QuarterKit, showQuarterDetail, type TagBounds } from './quarterKit';
import { bakeQuarterLight, lampGlows } from './quarterLight';
import { ARMS, ATTENDANT, beats, givesWay } from './quarterPeople';
import { buildQuarter, createQuarterScene } from './quarterScene';
import { createTrafficView, pickFor } from './trafficView';

const build = buildQuarter();
const bounds = [...build.kit.bounds.values()];
const of = (rule: string) => bounds.filter((b) => (b as TagBounds & { rule: string }).rule === rule) as (TagBounds & { rule: string; id: string })[];

type Box = ReturnType<typeof quarterBlockBox>;
const asBox3 = (b: Box) => new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(b.center.x, b.center.y, b.center.z), new THREE.Vector3(b.halfExtents.x * 2, b.halfExtents.y * 2, b.halfExtents.z * 2));
const nth = (key: string, i: number) => QUARTER_SOLIDS.filter((s) => s.key === key)[i]!;

// The layout's box a tag answers to.
function boxOf(id: string): THREE.Box3 {
  const block = QUARTER_BLOCKS.find((b) => b.id === id);
  if (block) return asBox3(quarterBlockBox(block));
  const [, kind, rest] = /^(lamp|palm|tree|sign|works|island|tower|furniture)-(.+)$/.exec(id)!;
  if (kind === 'lamp' || kind === 'palm' || kind === 'tree') return asBox3(quarterSolidBox(nth(`quarter.${kind}`, Number(rest))));
  if (kind === 'furniture') return asBox3(quarterSolidBox(QUARTER_SOLIDS.filter((s) => ['quarter.bench', 'quarter.hedge', 'quarter.kiosk'].includes(s.key))[Number(rest)]!));
  if (kind === 'works') return asBox3(quarterSolidBox(nth('quarter.works.fence', Number(rest))));
  if (kind === 'tower') return asBox3(quarterSolidBox(nth('quarter.tower', 0)));
  if (kind === 'sign') {
    const sign = QUARTER_SIGNS.find((s) => s.id === rest)!;
    return asBox3(quarterSolidBox(QUARTER_SOLIDS.find((s) => s.key === 'quarter.signPole' && s.x === sign.x && s.z === sign.z)!));
  }
  // The island's octagon is four turned slabs; its square holds them.
  const r = QUARTER_ROUNDABOUTS.find((o) => o.id === rest)!;
  return new THREE.Box3(new THREE.Vector3(r.x - r.island / Math.cos(Math.PI / 8), -5, r.z - r.island / Math.cos(Math.PI / 8)), new THREE.Vector3(r.x + r.island / Math.cos(Math.PI / 8), 10, r.z + r.island / Math.cos(Math.PI / 8)));
}

describe('what stands in the quarter', () => {
  test('everything drawn as solid lies within 10 cm of its box', () => {
    for (const tag of of('solid')) {
      const box = boxOf(tag.id).expandByScalar(0.1 + 1e-6);
      // A post's foot may stand a little into the ground.
      box.min.y -= 0.1;
      expect(box.containsBox(tag.box), `${tag.id} ${tag.box.min.toArray().map((n) => n.toFixed(2))} ${tag.box.max.toArray().map((n) => n.toFixed(2))} in ${box.min.toArray().map((n) => n.toFixed(2))} ${box.max.toArray().map((n) => n.toFixed(2))}`).toBe(true);
    }
  });

  test('every block is drawn up to its top, and every post, tree and fence of the layout is drawn', () => {
    const solid = new Map(of('solid').map((t) => [t.id, t]));
    const kit = new QuarterKit();
    const seen = QUARTER_BLOCKS.filter((block) => SIDES.some((side) => {
      const { face, length } = faceOf(kit, block, side);
      return stretches(block, side, face, length).some((s) => s.open && s.u1 - s.u0 > 0.5);
    }));
    expect(seen.length).toBeGreaterThan(100);
    for (const block of seen) {
      const drawn = solid.get(block.id);
      expect(drawn, block.id).toBeDefined();
      expect(drawn!.box.max.y, block.id).toBeGreaterThanOrEqual(block.floor + block.h - 0.15);
    }
    for (const kind of ['lamp', 'palm', 'tree'] as const) QUARTER_SOLIDS.filter((s) => s.key === `quarter.${kind}`).forEach((_, i) => expect(solid.has(`${kind}-${i}`), `${kind}-${i}`).toBe(true));
    for (const sign of QUARTER_SIGNS) expect(solid.has(`sign-${sign.id}`), sign.id).toBe(true);
    for (const id of ['works-0', 'works-1', 'tower-foot', ...QUARTER_ROUNDABOUTS.map((r) => `island-${r.id}`)]) expect(solid.has(id), id).toBe(true);
  });

  test('what has no box lies flat on the ground', () => {
    expect(of('flat').length).toBeGreaterThan(5);
    for (const tag of of('flat')) expect(tag.above, tag.id).toBeLessThanOrEqual(0.45);
  });

  test('what hangs over the way is above head height', () => {
    for (const tag of of('over')) expect(tag.under, tag.id).toBeGreaterThanOrEqual(2.2);
  });

  test('what is beyond reach stays within a block, an island or the closed works', () => {
    for (const tag of of('closed')) {
      const box = tag.id === 'works' ? new THREE.Box3(new THREE.Vector3(QUARTER_WORKS.x0, -5, QUARTER_WORKS.z0), new THREE.Vector3(QUARTER_WORKS.x1, 20, QUARTER_WORKS.z1)) : boxOf(tag.id);
      box.expandByScalar(0.1 + 1e-6);
      for (const axis of ['x', 'z'] as const) {
        expect(tag.box.min[axis], `${tag.id} ${axis}`).toBeGreaterThanOrEqual(box.min[axis]);
        expect(tag.box.max[axis], `${tag.id} ${axis}`).toBeLessThanOrEqual(box.max[axis]);
      }
    }
  });
});

describe('budgets', () => {
  const group = new THREE.Group();
  const material = new THREE.MeshBasicMaterial();
  const fresh = buildQuarter();
  fresh.kit.flush(group, () => material);
  const drawn = () => {
    let triangles = 0;
    for (const mesh of group.children as THREE.BatchedMesh[]) {
      for (const { id } of mesh.userData.items as { id: number }[]) if (mesh.getVisibleAt(id)) triangles += mesh.getGeometryRangeAt(mesh.getGeometryIdAt(id))!.count / 3;
    }
    return triangles;
  };

  test('the standing world is one batch a material', () => {
    expect(group.children.length).toBeLessThanOrEqual(16);
  });

  // Counted all round the eye, before anything out of view is dropped.
  test.each([[false, 700_000], [true, 345_000]])('lite %s keeps the standing triangles under %i everywhere', (lite, limit) => {
    let most = 0;
    for (let x = -260; x <= 300; x += 40) {
      for (let z = -300; z <= 320; z += 40) {
        showQuarterDetail(group, x, z, lite);
        most = Math.max(most, drawn());
      }
    }
    expect(most).toBeLessThanOrEqual(limit);
  });
});

describe('light and people', () => {
  test('the ground is lit under a lamp and dark far from every lamp', () => {
    const lamp = lampGlows()[0]!;
    const light = bakeQuarterLight([lamp]);
    const at = (x: number, z: number) => light.data[(Math.floor(((z - light.z0) / light.d) * light.height) * light.width + Math.floor(((x - light.x0) / light.w) * light.width)) * 4]!;
    expect(at(lamp.x, lamp.z)).toBeGreaterThan(40);
    expect(at(lamp.x + 40, lamp.z + 40)).toBe(0);
  });

  test('walkers keep to the pavement and walk into nothing', () => {
    const routes = beats();
    expect(routes.length).toBeGreaterThan(10);
    for (const b of routes) {
      const length = Math.hypot(b.bx - b.ax, b.bz - b.az);
      for (let s = 0; s <= length; s += 0.5) {
        const [x, z] = [b.ax + ((b.bx - b.ax) * s) / length, b.az + ((b.bz - b.az) * s) / length];
        expect(QUARTER_PAVEMENTS.some((r) => quarterInside(r, x, z)), `${x},${z}`).toBe(true);
        for (const solid of QUARTER_SOLIDS) expect(Math.abs(x - solid.x) < solid.w / 2 + 0.2 && Math.abs(z - solid.z) < solid.d / 2 + 0.2, `${solid.key} at ${x.toFixed(1)},${z.toFixed(1)}`).toBe(false);
      }
    }
  });

  test('walkers give way to the car, sooner the faster it comes, and without one only to the eye', () => {
    const eye = { x: 100, z: 100 };
    expect(givesWay(0, 0, eye, null)).toBe(false);
    expect(givesWay(0, 0, { x: 1, z: 0 }, null)).toBe(true);
    expect(givesWay(0, 0, eye, { x: 3, z: 0, speed: 0 })).toBe(true);
    expect(givesWay(0, 0, eye, { x: 8, z: 0, speed: 0 })).toBe(false);
    expect(givesWay(0, 0, eye, { x: 8, z: 0, speed: 12 })).toBe(true);
  });

  test('the attendant stands clear on the pavement and has a wave for every signal', () => {
    expect(QUARTER_PAVEMENTS.some((r) => quarterInside(r, ATTENDANT.x, ATTENDANT.z))).toBe(true);
    for (const solid of QUARTER_SOLIDS) expect(Math.abs(ATTENDANT.x - solid.x) < solid.w / 2 + 0.3 && Math.abs(ATTENDANT.z - solid.z) < solid.d / 2 + 0.3, solid.key).toBe(false);
    expect(Object.keys(ARMS).sort()).toEqual([...ATTENDANT_SIGNALS].sort());
  });
});

describe('the scene and the traffic without files', () => {
  test('the scene is built, updated and taken down', async () => {
    const scene = new THREE.Scene();
    const quarter = createQuarterScene(getCourse('quarter'), { lite: true, flat: true });
    scene.add(quarter.group);
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(20, 5, -30);
    for (const [now, signal] of [[1, null], [1.1, 'back'], [1.2, 'stop']] as const) quarter.update({ camera, now, parked: false, signal });
    expect(quarter.group.getObjectByName('quarter-render')).toBeDefined();
    quarter.dispose();
    expect(scene.children).toHaveLength(0);
  });

  test('a vehicle keeps its model and paint, and hooting brightens its lamps', () => {
    expect(pickFor('lane-a:0', 6)).toBe(pickFor('lane-a:0', 6));
    const scene = new THREE.Scene();
    const view = createTrafficView(scene, { lite: true });
    const car = { id: 'a', kind: 'car', x: 1, y: 2, z: 3, yaw: 0, speed: 5 } as const;
    view.update([car], 1);
    const points = scene.getObjectByProperty('type', 'Points') as THREE.Points;
    expect(points.geometry.drawRange.count).toBe(4);
    // The first lamp is ahead of the car, which faces -z.
    expect(points.geometry.getAttribute('position').getZ(0)).toBeLessThan(car.z);
    view.update([], 2);
    expect(points.geometry.drawRange.count).toBe(0);
    view.dispose();
    expect(scene.children).toHaveLength(0);
  });
});
