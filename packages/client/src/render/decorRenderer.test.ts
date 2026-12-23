import * as THREE from 'three';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { createDecorRenderer, DECOR_UPDATE_SECONDS } from './decorRenderer';
import type { DecorPlacement } from './decorScatter';
import { disposeScene } from './disposeScene';

const shared = {
  tall: { geometry: new THREE.BoxGeometry(1, 1, 1), material: new THREE.MeshStandardMaterial() },
  low: { geometry: new THREE.BoxGeometry(1, 1, 1), material: new THREE.MeshStandardMaterial() },
};
for (const { geometry, material } of Object.values(shared)) {
  geometry.userData.shared = true;
  material.userData.shared = true;
}

const farShape = { geometry: new THREE.BoxGeometry(1, 1, 1), material: new THREE.MeshStandardMaterial() };

vi.mock('./models', () => ({
  // Only the broadleaf has a far version here.
  instantiateFar: (key: string) => {
    if (key !== 'decor.broadleaf' && key !== 'decor.tree.olive') return null;
    const root = new THREE.Group();
    root.add(new THREE.Mesh(farShape.geometry, farShape.material));
    return root;
  },
  hasModel: (key: string) => key !== 'decor.palm.e',
  instantiate: (key: string) => {
    if (key === 'decor.palm.e') return null;
    const { geometry, material } = key === 'decor.palm.a' ? shared.tall : shared.low;
    const mesh = new THREE.Mesh(geometry, material);
    mesh.scale.setScalar(key === 'decor.palm.a' ? 6 : 0.5);
    mesh.position.y = key === 'decor.palm.a' ? 3 : 0.25;
    const root = new THREE.Group();
    root.add(mesh);
    return root;
  },
}));

const p = (model: string, x: number, z: number): DecorPlacement => ({ model: model as DecorPlacement['model'], x, y: 0, z, yaw: 0, scale: 1 });
const route: [number, number][] = [
  [0, 0],
  [0, -1000],
];
const plain = [p('decor.building.a', 20, -10)];
const placements = [p('decor.palm.a', 20, -10), p('decor.scrub', 5, -20), p('decor.palm.e', 5, -30), p('decor.scrub', 30, -800)];
const meshes = (group: THREE.Group) => group.children as THREE.InstancedMesh[];

describe('createDecorRenderer', () => {
  beforeEach(() => vi.clearAllMocks());

  test('one instanced mesh per model primitive, skipping models that failed to load', () => {
    const decor = createDecorRenderer(placements, route, { touch: false, softwareGl: false });
    expect(meshes(decor.group).length).toBe(2);
    decor.update({ x: 0, z: 0 }, 1);
    expect(meshes(decor.group).map((m) => m.count).sort()).toEqual([1, 1]);
  });

  test('shows only the cells near the camera', () => {
    const decor = createDecorRenderer(placements, route, { touch: false, softwareGl: false });
    decor.update({ x: 0, z: -800 }, 1);
    const counts = meshes(decor.group).map((m) => (m.visible ? m.count : 0));
    expect(counts.reduce((a, b) => a + b, 0)).toBe(1);
  });

  test('touch has the smaller radius', () => {
    const far = [p('decor.scrub', 0, -300)];
    const desktop = createDecorRenderer(far, route, { touch: false, softwareGl: false });
    const phone = createDecorRenderer(far, route, { touch: true, softwareGl: false });
    desktop.update({ x: 0, z: 0 }, 1);
    phone.update({ x: 0, z: 0 }, 1);
    expect(meshes(desktop.group)[0]!.count).toBe(1);
    expect(meshes(phone.group)[0]!.count).toBe(0);
  });

  test('software GL has the smallest radius', () => {
    const near = [p('decor.scrub', 0, -150)];
    const soft = createDecorRenderer(near, route, { touch: false, softwareGl: true });
    const phone = createDecorRenderer(near, route, { touch: true, softwareGl: false });
    soft.update({ x: 0, z: 0 }, 1);
    phone.update({ x: 0, z: 0 }, 1);
    expect(meshes(soft.group)[0]!.count).toBe(0);
    expect(meshes(phone.group)[0]!.count).toBe(1);
  });

  test('updates at most once per interval and only when the visible cells change', () => {
    const decor = createDecorRenderer(placements, route, { touch: false, softwareGl: false });
    const mesh = meshes(decor.group)[0]!;
    decor.update({ x: 0, z: 0 }, 1);
    const version = mesh.instanceMatrix.version;
    decor.update({ x: 0, z: -900 }, 1 + DECOR_UPDATE_SECONDS / 2);
    expect(mesh.instanceMatrix.version).toBe(version);
    decor.update({ x: 5, z: -5 }, 1 + DECOR_UPDATE_SECONDS + 0.1);
    expect(mesh.instanceMatrix.version).toBe(version);
    // The palm is out of sight there: the mesh empties, and an empty mesh has nothing to upload.
    decor.update({ x: 0, z: -900 }, 3);
    expect(mesh.visible).toBe(false);
    expect(meshes(decor.group).some((m) => m.visible && m.instanceMatrix.version > 0)).toBe(true);
  });

  test('only tall models cast shadows, never on touch or software GL', () => {
    const cast = (options: { touch: boolean; softwareGl: boolean }) => meshes(createDecorRenderer(placements, route, options).group).filter((m) => m.castShadow).length;
    expect(cast({ touch: false, softwareGl: false })).toBe(1);
    expect(cast({ touch: true, softwareGl: false })).toBe(0);
    expect(cast({ touch: false, softwareGl: true })).toBe(0);
  });

  test('instances share the loaded geometry and disposeScene leaves it alone', () => {
    const decor = createDecorRenderer(plain, route, { touch: false, softwareGl: false });
    const scene = new THREE.Scene();
    scene.add(decor.group);
    const geometryDispose = vi.spyOn(shared.low.geometry, 'dispose');
    const materialDispose = vi.spyOn(shared.low.material, 'dispose');
    expect(meshes(decor.group).some((m) => m.geometry === shared.low.geometry && m.material === shared.low.material)).toBe(true);
    decor.dispose();
    disposeScene(scene);
    expect(geometryDispose).not.toHaveBeenCalled();
    expect(materialDispose).not.toHaveBeenCalled();
  });
});

describe('far versions, sway and tint (43c)', () => {
  const desktop = { touch: false, softwareGl: false };
  const trees = [10, 50, 58, 64, 90].map((x) => p('decor.broadleaf', x, 0));
  const xs = (mesh: THREE.InstancedMesh) => Array.from({ length: mesh.count }, (_, i) => mesh.instanceMatrix.array[i * 16 + 12]!).sort((a, b) => a - b);
  const material = (mesh: THREE.InstancedMesh) => mesh.material as THREE.MeshStandardMaterial;
  const compiled = (mesh: THREE.InstancedMesh) => {
    const shader = { uniforms: {} as Record<string, { value: number }>, vertexShader: '#include <common>\n#include <project_vertex>', fragmentShader: '#include <common>\n#include <clipping_planes_fragment>' };
    material(mesh).onBeforeCompile(shader as never, undefined as never);
    return shader;
  };

  test('6: each distance draws its own version, both inside the fading band', () => {
    const decor = createDecorRenderer(trees, route, desktop);
    decor.update({ x: 0, z: 0 }, 1);
    const [near, far] = meshes(decor.group);
    expect(xs(near!)).toEqual([10, 50, 58, 64]);
    expect(xs(far!)).toEqual([58, 64, 90]);
    expect(far!.castShadow).toBe(false);
    expect(compiled(near!).uniforms.decorFade!.value).toBe(60);
    expect(compiled(far!).fragmentShader).toContain('discard');
    expect(material(near!).customProgramCacheKey()).not.toBe(material(far!).customProgramCacheKey());
  });

  test('6: the switch follows the camera between cell updates', () => {
    const decor = createDecorRenderer(trees, route, desktop);
    decor.update({ x: 0, z: 0 }, 1);
    const [near] = meshes(decor.group);
    decor.update({ x: 30, z: 0 }, 1.01);
    expect(xs(near!)).toEqual([10, 50, 58, 64, 90]);
    const version = near!.instanceMatrix.version;
    decor.update({ x: 31, z: 0 }, 1.02);
    expect(near!.instanceMatrix.version).toBe(version);
  });

  test('the town people and parked vans are not drawn far off, and the olives turn to cards sooner', () => {
    const models = ['decor.town.man', 'decor.town.van', 'decor.tree.olive'];
    const decor = createDecorRenderer(models.flatMap((model) => [30, 120, 200].map((x) => p(model, x, 0))), route, { ...desktop, theme: 'mountain' });
    decor.update({ x: 0, z: 0 }, 1);
    const [man, van, near, far] = meshes(decor.group);
    expect(xs(man!)).toEqual([30]);
    expect(xs(van!)).toEqual([30, 120]);
    expect(xs(near!)).toEqual([30]);
    expect(xs(far!)).toEqual([120, 200]);
  });

  test('6: phones switch at 35 m', () => {
    const decor = createDecorRenderer(trees, route, { touch: true, softwareGl: false });
    decor.update({ x: 0, z: 0 }, 1);
    const [near, far] = meshes(decor.group);
    expect(xs(near!)).toEqual([10]);
    expect(xs(far!)).toEqual([50, 58, 64, 90]);
  });

  test('rule 4: plants sway on a desktop only, and time runs every frame', () => {
    const decor = createDecorRenderer(trees, route, desktop);
    decor.update({ x: 0, z: 0 }, 1);
    const shader = compiled(meshes(decor.group)[0]!);
    expect(shader.vertexShader).toContain('decorTime');
    decor.update({ x: 0, z: 0 }, 1.1);
    expect(shader.uniforms.decorTime!.value).toBe(1.1);
    for (const options of [{ touch: true, softwareGl: false }, { touch: false, softwareGl: true }]) {
      const still = createDecorRenderer(trees, route, options);
      expect(compiled(meshes(still.group)[0]!).vertexShader).not.toContain('decorTime');
    }
  });

  test('rule 5: plants and rocks take the course\'s tint on copies; buildings keep the loaded material', () => {
    const colour = (theme: string | undefined) => material(meshes(createDecorRenderer([p('decor.rock.large.a', 40, 0)], route, { ...desktop, theme }).group)[0]!).color.getHex();
    expect(colour('valley')).not.toBe(colour('mountain'));
    expect(shared.low.material.color.getHex()).toBe(0xffffff);
    expect(meshes(createDecorRenderer(plain, route, desktop).group)[0]!.material).toBe(shared.low.material);
  });
});

describe('what the renderer frees and uploads', () => {
  const faded = [p('decor.broadleaf', 0, -20), p('decor.broadleaf', 3, -120), p('decor.scrub', 5, -20)];

  test('every geometry it made is disposed once per renderer, and the model keeps its buffers', () => {
    let modelDisposals = 0;
    const note = () => modelDisposals++;
    for (const shape of [shared.tall.geometry, shared.low.geometry, farShape.geometry]) shape.addEventListener('dispose', note);
    for (let run = 0; run < 3; run++) {
      const decor = createDecorRenderer(faded, route, { touch: false, softwareGl: false });
      const made = meshes(decor.group).map((m) => m.geometry).filter((g) => g.getAttribute('instancePlace'));
      expect(made.length).toBeGreaterThan(0);
      const gone = new Map(made.map((g) => [g, 0]));
      for (const g of made) g.addEventListener('dispose', () => gone.set(g, gone.get(g)! + 1));
      decor.dispose();
      expect([...gone.values()].every((n) => n === 1)).toBe(true);
      // The borrowed buffers are taken off first, so freeing the copy cannot free the model's.
      for (const g of made) expect([g.index, Object.keys(g.attributes)]).toEqual([null, ['instancePlace']]);
    }
    expect(modelDisposals).toBe(0);
    expect(farShape.geometry.getAttribute('position')).toBeDefined();
  });

  test('uploads only the kept instances, and nothing when the kept set is the same', () => {
    const decor = createDecorRenderer(faded, route, { touch: false, softwareGl: false });
    decor.update({ x: 0, z: 0 }, 1);
    const shown = meshes(decor.group).filter((m) => m.count > 0);
    for (const mesh of shown) expect(mesh.instanceMatrix.updateRanges).toEqual([{ start: 0, count: mesh.count * 16 }]);
    const versions = meshes(decor.group).map((m) => m.instanceMatrix.version);
    decor.update({ x: 0, z: -5 }, 2);
    expect(meshes(decor.group).map((m) => m.instanceMatrix.version)).toEqual(versions);
    decor.dispose();
  });
});
