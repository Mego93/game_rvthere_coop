import { CHARACTER_IDS, CLOTHES, DRESSING_PLACES, type Thing } from '@lodgy/shared';
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { thingGeometry } from './fridayShapes';
import { createFridayThings, litThings, thingSpot, type Holder } from './fridayThings';

const lying = (kind: Thing['kind'], place: number, owner: Thing['owner'] = 'huu'): Thing => ({ owner, kind, at: { place } });
const bounds = (geometry: THREE.BufferGeometry) => {
  geometry.computeBoundingBox();
  return geometry.boundingBox!;
};

describe('the clothes as models', () => {
  test('each lies flat on its surface, at the size of clothes, with finite points', () => {
    for (const kind of CLOTHES) {
      const geometry = thingGeometry(kind, '#336699');
      const box = bounds(geometry);
      expect(box.min.y, kind).toBeGreaterThanOrEqual(-0.01);
      expect(box.max.y, kind).toBeLessThan(0.2);
      const long = Math.max(box.max.x - box.min.x, box.max.z - box.min.z);
      expect(long, kind).toBeGreaterThan(0.25);
      expect(long, kind).toBeLessThan(1);
      expect([...geometry.getAttribute('position').array].every(Number.isFinite), kind).toBe(true);
      expect(geometry.getAttribute('position').count / 3, kind).toBeLessThan(3000);
    }
  });

  test('a shirt is wider than long trousers are, and the shoes are a pair', () => {
    const width = (kind: Thing['kind'] & (typeof CLOTHES)[number]) => bounds(thingGeometry(kind, '#000000')).getSize(new THREE.Vector3()).x;
    expect(width('top')).toBeGreaterThan(width('trousers'));
    const [left, right] = [bounds(thingGeometry('shoeLeft', '#000000')), bounds(thingGeometry('shoeRight', '#000000'))];
    expect(right.min.x).toBeCloseTo(-left.max.x, 5);
    expect(right.max.z).toBeCloseTo(left.max.z, 5);
  });

  test('a lying thing is at its place, or on the floor where it was dropped, and nowhere while carried', () => {
    expect(thingSpot(lying('top', 3))).toEqual(DRESSING_PLACES[3]);
    expect(thingSpot({ owner: 'huu', kind: 'top', at: { floor: { x: 1, y: 0.05, z: 2 } } })).toMatchObject({ x: 1, y: 0.05, z: 2 });
    expect(thingSpot({ owner: 'huu', kind: 'top', at: { held: 'luiz' } })).toBeNull();
  });

  test('a name shows within 3 m in front, or close behind, and three at most', () => {
    const floor = (x: number, z: number): Thing => ({ owner: 'huu', kind: 'top', at: { floor: { x, y: 0, z } } });
    const feet = { x: 0, y: 0, z: 0 };
    // Yaw 0 faces -z.
    expect(litThings([floor(0, -2), floor(0, -3.5), floor(0, 2), floor(0, 1), floor(0, -1), floor(1, -1.5)], feet, 0)).toEqual([3, 4, 5]);
    expect(litThings([floor(0, -3.5), floor(0, 2)], feet, 0)).toEqual([]);
  });

  test('draws what lies as one mesh, and a held or thrown thing by itself', () => {
    const things = createFridayThings();
    const holders = new Map<Thing['owner'], Holder>(CHARACTER_IDS.map((id, i) => [id, { x: i * 3, y: 0, z: 0, yaw: 0 }]));
    const shown = (list: Thing[], now: number) => {
      things.update({ things: list, holders, viewer: null, self: null, now });
      return things.group.children.filter((child) => child instanceof THREE.Mesh && child.visible) as THREE.Mesh[];
    };
    expect(shown([lying('top', 0), lying('jacket', 1)], 0)).toHaveLength(1);
    const held: Thing = { owner: 'huu', kind: 'top', at: { held: 'luiz' } };
    const two = shown([held, lying('jacket', 1)], 1);
    expect(two).toHaveLength(2);
    expect(two[1]!.position.x).toBeCloseTo(holders.get('luiz')!.x, 1);
    // Thrown to its owner: in the air on the way, then gone into what he wears.
    const worn: Thing = { owner: 'huu', kind: 'top', at: { worn: 'huu' } };
    shown([worn, lying('jacket', 1)], 2);
    const air = shown([worn, lying('jacket', 1)], 2.27);
    expect(air).toHaveLength(2);
    expect(air[1]!.position.y).toBeGreaterThan(1.5);
    expect(shown([worn, lying('jacket', 1)], 3)).toHaveLength(1);
    things.dispose();
  });
});

test('cloth is shaded smoothly, not facet by facet', () => {
  const geometry = thingGeometry('jacket', '#556677');
  const at = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const seen = new Map<string, THREE.Vector3>();
  let shared = 0;
  let sharp = 0;
  for (let i = 0; i < at.count; i++) {
    const key = [at.getX(i), at.getY(i), at.getZ(i)].map((v) => v.toFixed(4)).join();
    const own = new THREE.Vector3().fromBufferAttribute(normal, i);
    const first = seen.get(key);
    if (!first) seen.set(key, own);
    else {
      shared++;
      if (own.angleTo(first) > 0.05) sharp++;
    }
  }
  expect(shared).toBeGreaterThan(500);
  expect(sharp / shared).toBeLessThan(0.3);
});

test('on a phone thirty things cost under 15,000 triangles', () => {
  const triangles = CLOTHES.reduce((sum, kind) => sum + thingGeometry(kind, '#556677', 1, true).getAttribute('position').count / 3, 0);
  expect(triangles * CHARACTER_IDS.length).toBeLessThan(15_000);
});
