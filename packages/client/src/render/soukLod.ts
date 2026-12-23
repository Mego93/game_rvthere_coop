import * as THREE from 'three';

// The souk in two details: near its full shapes, far the same silhouettes with a fraction of the triangles.
// Each material is one BatchedMesh, so that squares out of view are left out without more draw calls.

// Metres of the squares that change detail together.
export const SOUK_CHUNK = 10;
// Metres from the eye to a square: full detail within `near`, nothing small beyond `sight`.
export const SOUK_DETAIL = { full: { near: 30, sight: 95 }, lite: { near: 14, sight: 60 } };
export const NEAR = 0;
export const FAR = 1;
export const BOTH = 2;

export interface LodPart {
  level: number;
  chunk: readonly [number, number];
  geometry: THREE.BufferGeometry;
}

export interface LodItem {
  id: number;
  level: number;
  chunk: readonly [number, number];
}

const size = new THREE.Vector3();

// A simpler shape of the same outline, or null when it is too small or thin to be seen from afar.
export function farOf(geometry: THREE.BufferGeometry): THREE.BufferGeometry | null {
  geometry.computeBoundingBox();
  const box = geometry.boundingBox!;
  const sides = box.getSize(size).toArray().sort((a, b) => b - a);
  if (sides[0]! < 0.1 || (sides[1]! < 0.045 && sides[0]! < 1.6) || sides[1]! < 0.02) return null;
  const p = (geometry as THREE.BufferGeometry & { parameters?: Record<string, never> }).parameters as never;
  switch (geometry.type) {
    case 'CylinderGeometry': {
      const c = p as THREE.CylinderGeometry['parameters'];
      return new THREE.CylinderGeometry(c.radiusTop, c.radiusBottom, c.height, Math.max(c.radiusTop, c.radiusBottom) < 0.12 ? 4 : 5, 1, c.openEnded || Math.min(c.radiusTop, c.radiusBottom) < 0.05, c.thetaStart, c.thetaLength);
    }
    case 'LatheGeometry': {
      const l = p as THREE.LatheGeometry['parameters'];
      const points = l.points.filter((_, i) => i % 2 === 0 || i === l.points.length - 1);
      return new THREE.LatheGeometry(points, Math.max(4, Math.round(l.segments * 0.5)), l.phiStart, l.phiLength);
    }
    case 'SphereGeometry': {
      const s = p as THREE.SphereGeometry['parameters'];
      return new THREE.SphereGeometry(s.radius, 5, 3, s.phiStart, s.phiLength, s.thetaStart, s.thetaLength);
    }
    case 'TorusGeometry': {
      const t = p as THREE.TorusGeometry['parameters'];
      return t.tube < 0.025 ? null : new THREE.TorusGeometry(t.radius, t.tube, 3, 6, t.arc);
    }
    case 'CircleGeometry': {
      const c = p as THREE.CircleGeometry['parameters'];
      return new THREE.CircleGeometry(c.radius, 6, c.thetaStart, c.thetaLength);
    }
    case 'RingGeometry': {
      const r = p as THREE.RingGeometry['parameters'];
      return new THREE.RingGeometry(r.innerRadius, r.outerRadius, 6, 1);
    }
    case 'IcosahedronGeometry':
      return new THREE.IcosahedronGeometry((p as { radius: number }).radius, 0);
    case 'RoundedBoxGeometry':
    case 'ExtrudeGeometry': {
      const centre = box.getCenter(new THREE.Vector3());
      const whole = box.getSize(new THREE.Vector3());
      return new THREE.BoxGeometry(whole.x, whole.y, whole.z).translate(centre.x, centre.y, centre.z);
    }
    default:
      return geometry.clone();
  }
}

// One mesh holding every square's shapes of a material; takes the geometries over.
export function batched(parts: readonly LodPart[], material: THREE.Material): THREE.BatchedMesh {
  const vertices = parts.reduce((sum, p) => sum + p.geometry.getAttribute('position').count, 0);
  const indices = parts.reduce((sum, p) => sum + (p.geometry.index?.count ?? 0), 0);
  const mesh = new THREE.BatchedMesh(parts.length, vertices, Math.max(1, indices), material);
  mesh.sortObjects = false;
  mesh.userData.items = parts.map(({ level, chunk, geometry }): LodItem => {
    const id = mesh.addInstance(mesh.addGeometry(geometry));
    geometry.dispose();
    mesh.setVisibleAt(id, level !== NEAR);
    return { id, level, chunk };
  });
  mesh.computeBoundingBox();
  mesh.computeBoundingSphere();
  return mesh;
}

// Picks each square's detail for an eye at (x, z).
export function showDetail(root: THREE.Object3D, x: number, z: number, lite: boolean): void {
  const { near, sight } = SOUK_DETAIL[lite ? 'lite' : 'full'];
  root.traverse((object) => {
    const mesh = object as THREE.BatchedMesh;
    if (!mesh.isBatchedMesh) return;
    for (const { id, level, chunk } of mesh.userData.items as LodItem[]) {
      if (level === BOTH) continue;
      const away = Math.hypot(Math.max(0, chunk[0] * SOUK_CHUNK - x, x - (chunk[0] + 1) * SOUK_CHUNK), Math.max(0, chunk[1] * SOUK_CHUNK - z, z - (chunk[1] + 1) * SOUK_CHUNK));
      const seen = level === NEAR ? away < near : away >= near && away < sight;
      if (mesh.getVisibleAt(id) !== seen) mesh.setVisibleAt(id, seen);
    }
  });
}

export interface LodMesh {
  level: number;
  chunk: readonly [number, number];
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  matrix: THREE.Matrix4;
}

const layout = (g: THREE.BufferGeometry): string => `${g.index ? 'i' : ''}${Object.entries(g.attributes).map(([name, a]) => `${name}${a.itemSize}${a.array.constructor.name}${a.normalized}`).sort().join()}`;

// Placed copies of shapes, one BatchedMesh a material; a shape placed many times is stored once.
export function batchedCopies(copies: readonly LodMesh[]): THREE.BatchedMesh[] {
  const groups = new Map<string, LodMesh[]>();
  for (const copy of copies) {
    const key = `${copy.material.uuid} ${layout(copy.geometry)}`;
    const found = groups.get(key);
    if (found) found.push(copy);
    else groups.set(key, [copy]);
  }
  return [...groups.values()].map((list) => {
    const shapes = [...new Set(list.map((c) => c.geometry))];
    const vertices = shapes.reduce((sum, g) => sum + g.getAttribute('position').count, 0);
    const indices = shapes.reduce((sum, g) => sum + (g.index?.count ?? 0), 0);
    const mesh = new THREE.BatchedMesh(list.length, vertices, Math.max(1, indices), list[0]!.material);
    mesh.sortObjects = false;
    const ids = new Map(shapes.map((g) => [g, mesh.addGeometry(g)]));
    mesh.userData.items = list.map(({ level, chunk, geometry, matrix }): LodItem => {
      const id = mesh.addInstance(ids.get(geometry)!);
      mesh.setMatrixAt(id, matrix);
      mesh.setVisibleAt(id, level !== NEAR);
      return { id, level, chunk };
    });
    mesh.computeBoundingBox();
    mesh.computeBoundingSphere();
    return mesh;
  });
}

export const chunkAt = (x: number, z: number): [number, number] => [Math.floor(x / SOUK_CHUNK), Math.floor(z / SOUK_CHUNK)];
