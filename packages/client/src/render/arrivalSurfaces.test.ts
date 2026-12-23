import { getCourse } from '@lodgy/shared';
import { describe, expect, it } from 'vitest';
import { coverPieces, palms } from './arrivalLayout';
import { arrivalSurfaces, createSurfaceMeshes, SURFACE_LIFT, type SurfaceRect } from './arrivalSurfaces';
import { groundYAt } from './dressMap';

const arrival = getCourse('arrival');
const rects = arrivalSurfaces(arrival);
const area = (kind: string) => rects.filter((r) => r.kind === kind).reduce((sum, r) => sum + (r.x1 - r.x0) * (r.z1 - r.z0), 0);
const overlap = (a: SurfaceRect, b: SurfaceRect) => a.x0 < b.x1 - 1e-9 && b.x0 < a.x1 - 1e-9 && a.z0 < b.z1 - 1e-9 && b.z0 < a.z1 - 1e-9;

describe('arrival surfaces (D1)', () => {
  it('lays paving, large slabs, concrete and grass, each over a real area', () => {
    expect(area('pavers')).toBeGreaterThan(300);
    expect(area('large')).toBeGreaterThan(100);
    expect(area('concrete')).toBeGreaterThan(150);
    expect(area('grass')).toBeGreaterThan(40);
  });

  it('lies on flat ground at the ground height, never on a wall box or on the gravel mounds, and no two rectangles overlap', () => {
    for (const r of rects) {
      for (const [x, z] of [[r.x0 + 0.01, r.z0 + 0.01], [r.x1 - 0.01, r.z0 + 0.01], [r.x0 + 0.01, r.z1 - 0.01], [r.x1 - 0.01, r.z1 - 0.01], [(r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2]] as const) {
        expect(groundYAt(arrival, x, z), `${r.kind} at ${x}, ${z}`).toBeCloseTo(r.y, 1);
        for (const w of arrival.walls) {
          const yaw = 2 * Math.atan2(w.rot.y, w.rot.w);
          const lx = Math.cos(yaw) * (x - w.center.x) - Math.sin(yaw) * (z - w.center.z);
          const lz = Math.sin(yaw) * (x - w.center.x) + Math.cos(yaw) * (z - w.center.z);
          const inside = Math.abs(lx) < w.halfExtents.x && Math.abs(lz) < w.halfExtents.z && r.y + 0.05 < w.center.y + w.halfExtents.y && r.y + 0.05 > w.center.y - w.halfExtents.y;
          expect(inside, `${r.kind} at ${x}, ${z} in a wall box`).toBe(false);
        }
      }
    }
    rects.forEach((a, i) => rects.slice(i + 1).forEach((b) => expect(overlap(a, b), `${a.kind} and ${b.kind} overlap`).toBe(false)));
  });

  it('puts the slabs on the terrace and along the terminal front, grass round the palms and the planters, concrete on the rental apron', () => {
    const at = (x: number, z: number) => rects.find((r) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1)?.kind;
    expect(at(0.2, -43.3)).toBe('large');
    expect(at(-18.2, -27.3)).toBe('large');
    // The drop-off lane is road.
    expect(at(-18.2, -32.3)).toBeUndefined();
    expect(at(-11.2, -45.3)).toBe('pavers');
    expect(at(-14.2, -43.3)).toBe('grass');
    expect(at(65.2, -110.3)).toBe('concrete');
    const palm = palms().find((p) => Math.abs(p.x) < 18 && p.z < -50)!;
    expect(at(palm.x + 1.2, palm.z + 0.7)).toBe('grass');
    const planter = coverPieces(arrival).find((p) => p.kind === 'planter' && p.box.center.z === -56)!;
    expect(at(planter.box.center.x, planter.box.center.z + 1.4)).toBe('grass');
    expect(at(-8, 0)).toBeUndefined();
  });

  it('builds one mesh a texture on a desktop and two on a phone, a hair over the ground, with the texture\'s scale in its uvs', () => {
    const desktop = createSurfaceMeshes(arrival, { phone: false });
    expect(desktop.group.children.map((c) => c.name).sort()).toEqual(['ground-concrete', 'ground-grass', 'ground-large', 'ground-pavers']);
    const phone = createSurfaceMeshes(arrival, { phone: true });
    expect(phone.group.children.map((c) => c.name).sort()).toEqual(['ground-grass', 'ground-pavers']);
    expect(phone.drawCalls).toBe(2);
    const pavers = desktop.group.children.find((c) => c.name === 'ground-pavers') as import('three').Mesh;
    const positions = pavers.geometry.getAttribute('position');
    const uvs = pavers.geometry.getAttribute('uv');
    const first = rects.find((r) => r.kind === 'pavers')!;
    expect(positions.getY(0)).toBeCloseTo(first.y + SURFACE_LIFT, 9);
    expect(uvs.getX(0)).toBeCloseTo(positions.getX(0) / 2, 9);
    // On a phone the slabs and the apron are drawn in the pavers' mesh at their own, larger scale.
    const merged = phone.group.children.find((c) => c.name === 'ground-pavers') as import('three').Mesh;
    expect(merged.geometry.getAttribute('position').count).toBeGreaterThan(pavers.geometry.getAttribute('position').count);
    const material = pavers.material as import('three').MeshStandardMaterial;
    expect(material.polygonOffset).toBe(true);
    expect(material.polygonOffsetFactor).toBeLessThan(0);
  });
});
