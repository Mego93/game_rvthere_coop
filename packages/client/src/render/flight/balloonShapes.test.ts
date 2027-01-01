import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { clothAtlas, CLOTH_DESIGNS } from './cloth';
import { balloonMaterial, BURNERS, farBalloon, groupBalloon, strangerBalloon } from './balloonShapes';
import { DECK_HALF, GROUP_PROFILE, HIGH_PROFILE, LOW_PROFILE, radiusAt, TOP_RADIUS } from './shared';

const triangles = (g: THREE.BufferGeometry) => g.index!.count / 3;
const bounds = (g: THREE.BufferGeometry) => new THREE.Box3().setFromBufferAttribute(g.getAttribute('position') as THREE.BufferAttribute);
const vertices = (g: THREE.BufferGeometry) => {
  const p = g.getAttribute('position');
  const n = g.getAttribute('normal');
  const sway = g.getAttribute('sway');
  return Array.from({ length: p.count }, (_, i) => ({ x: p.getX(i), y: p.getY(i), z: p.getZ(i), sway: sway.getX(i), length: Math.hypot(n.getX(i), n.getY(i), n.getZ(i)) }));
};

const all = () =>
  [true, false].flatMap((lite) => [
    { name: 'group', lite, geometry: groupBalloon(lite), profile: GROUP_PROFILE, budget: 14_000 },
    ...(['low', 'high'] as const).map((kind) => ({ name: kind, lite, geometry: strangerBalloon(kind, 3, lite), profile: kind === 'low' ? LOW_PROFILE : HIGH_PROFILE, budget: lite ? 4000 : 7000 })),
  ]);

describe('the balloons', () => {
  it('are one indexed geometry each, within their budget of triangles', () => {
    for (const b of all()) {
      expect(triangles(b.geometry), `${b.name} ${b.lite}`).toBeLessThanOrEqual(b.budget);
      for (const name of ['position', 'normal', 'uv', 'color', 'sway', 'heat']) expect(b.geometry.getAttribute(name), name).toBeDefined();
    }
  });

  it('end at the crown of their profile and stay within its width', () => {
    for (const b of all()) {
      const box = bounds(b.geometry);
      const top = b.profile[b.profile.length - 1]![1];
      expect(box.max.y).toBeGreaterThan(top - 0.01);
      expect(box.max.y).toBeLessThan(top + 0.15);
      expect(box.min.y).toBeGreaterThan(b.profile[0]![1] - 0.15);
      const widest = Math.max(...b.profile.map(([r]) => r));
      expect(Math.max(box.max.x, -box.min.x, box.max.z, -box.min.z)).toBeLessThanOrEqual(widest + 0.12);
      for (const v of vertices(b.geometry)) if (v.sway > 0.05) expect(Math.hypot(v.x, v.z)).toBeLessThan(radiusAt(b.profile, v.y) + 0.6);
    }
  });

  it('hold still within 1 m of all that a friend stands on', () => {
    for (const b of all()) {
      const half = b.name === 'high' ? DECK_HALF : b.name === 'low' ? TOP_RADIUS : 2;
      for (const v of vertices(b.geometry)) {
        const over = b.name === 'low' ? Math.hypot(v.x, v.z) <= half + 1 : Math.abs(v.x) <= half + 1 && Math.abs(v.z) <= half + 1;
        if (over && Math.abs(v.y) <= 1) expect(v.sway, `${b.name} ${v.x} ${v.y} ${v.z}`).toBe(0);
      }
      expect(Math.max(...vertices(b.geometry).map((v) => v.sway))).toBeGreaterThan(0.9);
    }
  });

  it('have whole normals and shared corners on the cloth, so nothing shows facets', () => {
    for (const b of all()) {
      for (const v of vertices(b.geometry)) expect(v.length).toBeCloseTo(1, 2);
      expect(b.geometry.getAttribute('position').count).toBeLessThan(triangles(b.geometry) * 1.6);
    }
  });

  it('leave a flat place to stand: the crown of a low one, the deck of a high one', () => {
    for (const kind of ['low', 'high'] as const) {
      const g = strangerBalloon(kind, 1, false);
      const ray = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0));
      const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
      const reach = kind === 'low' ? 1.3 : 0.8;
      for (const [x, z] of [[0.05, 0.07], [reach, 0.3], [-0.4, -reach]] as const) {
        ray.ray.origin.set(x, 1.5, z);
        expect(ray.intersectObject(mesh)[0]!.point.y).toBeCloseTo(0, 2);
      }
    }
  });

  it('come in every design', () => {
    const uv = (design: number) => Array.from(strangerBalloon('high', design, true).getAttribute('uv').array.slice(0, 2)).join();
    expect(new Set(Array.from({ length: CLOTH_DESIGNS }, (_, i) => uv(i))).size).toBe(CLOTH_DESIGNS);
  });

  it('have a light one for the far sky', () => {
    expect(triangles(farBalloon(2))).toBeLessThan(500);
    expect(bounds(farBalloon(2)).max.y).toBeCloseTo(15, 0);
  });

  it('share a material with the wind, the calm and the burner\'s glow', () => {
    const material = balloonMaterial(clothAtlas(true));
    expect(Object.keys(material.uniforms).sort()).toEqual(['calm', 'glow', 'time']);
    expect(material.map).not.toBeNull();
  });

  it('says where each burner stands', () => {
    expect(BURNERS.group.y).toBeGreaterThan(2);
    expect(BURNERS.high.y).toBeGreaterThan(2);
    expect(BURNERS.low.y).toBeLessThan(-11.8);
  });
});
