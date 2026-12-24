import { getCourse, getCourseDef, routeFrame } from '@lodgy/shared';
import * as THREE from 'three';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { DESKTOP_DECOR, TOUCH_DECOR } from './decorChunks';
import { createDecorRenderer, DECOR_UPDATE_SECONDS } from './decorRenderer';
import type { DecorPlacement } from './decorScatter';
import { disposeScene } from './disposeScene';
import { decorFor } from './warm';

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

  test('looks for new stretches at most once per interval, and uploads only when what is shown changes', () => {
    const decor = createDecorRenderer(placements, route, { touch: false, softwareGl: false });
    const mesh = meshes(decor.group)[0]!;
    decor.update({ x: 0, z: 0 }, 1);
    const version = mesh.instanceMatrix.version;
    decor.update({ x: 5, z: -5 }, 1 + DECOR_UPDATE_SECONDS + 0.1);
    expect(mesh.instanceMatrix.version).toBe(version);
    // Within the interval nothing new comes in, however far the camera went.
    decor.update({ x: 0, z: -900 }, 1 + DECOR_UPDATE_SECONDS * 1.5);
    expect(meshes(decor.group).every((m) => !m.visible)).toBe(true);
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
    expect(meshes(decor.group).some((m) => m.geometry.getAttribute('position') === shared.low.geometry.getAttribute('position'))).toBe(true);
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
    // One program for both: which pixels each keeps is a uniform.
    expect(material(near!).customProgramCacheKey()).toBe(material(far!).customProgramCacheKey());
    expect(compiled(near!).uniforms.decorNear!.value).toBe(1);
    expect(compiled(far!).uniforms.decorNear!.value).toBe(0);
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

  test('plants that sway by different amounts share one program, each with its own amount', () => {
    const decor = createDecorRenderer([p('decor.broadleaf', 10, 0), p('decor.bush.sage', 10, 0), p('decor.town.van', 10, 0)], route, desktop);
    const [tree, far, bush, van] = meshes(decor.group);
    const all = [tree!, far!, bush!, van!];
    expect(new Set(all.map((m) => material(m).customProgramCacheKey())).size).toBe(1);
    expect(new Set(all.map((m) => compiled(m).vertexShader)).size).toBe(1);
    expect(new Set(all.map((m) => compiled(m).fragmentShader)).size).toBe(1);
    expect(all.map((m) => compiled(m).uniforms.decorSway!.value)).toEqual([0.12, 0.12, 0.04, 0]);
    expect(compiled(tree!).vertexShader).toContain('* decorSway *');
    expect(compiled(tree!).fragmentShader).toContain('decorNear');
  });

  test('one coloured placement gives every mesh a colour buffer, white where it has none, so that all share their programs', () => {
    const tinted = createDecorRenderer([p('decor.scrub', 5, 0), { ...p('decor.broadleaf', 10, 0), tint: 0xff0000 }], route, desktop);
    tinted.update({ x: 0, z: 0 }, 1);
    const [scrub, tree] = meshes(tinted.group);
    expect(Array.from(scrub!.instanceColor!.array)).toEqual([1, 1, 1]);
    expect(Array.from(tree!.instanceColor!.array)).toEqual([1, 0, 0]);
    expect(meshes(createDecorRenderer([p('decor.scrub', 5, 0)], route, desktop).group)[0]!.instanceColor).toBeNull();
  });

  test('rule 5: plants and rocks take the course\'s tint; buildings keep the loaded colour', () => {
    const colour = (theme: string | undefined) => material(meshes(createDecorRenderer([p('decor.rock.large.a', 40, 0)], route, { ...desktop, theme }).group)[0]!).color.getHex();
    expect(colour('valley')).not.toBe(colour('mountain'));
    expect(shared.low.material.color.getHex()).toBe(0xffffff);
    expect(material(meshes(createDecorRenderer(plain, route, { ...desktop, theme: 'valley' }).group)[0]!).color.getHex()).toBe(0xffffff);
  });
});

describe('one shader program for the decor', () => {
  test('a model without a texture or colours of its own gets plain white ones, so that it draws with the program of those that have them', () => {
    const texture = new THREE.Texture();
    shared.tall.material.map = texture;
    const decor = createDecorRenderer([p('decor.palm.a', 20, -10), p('decor.building.a', 20, -10)], route, { touch: true, softwareGl: false });
    const [tall, low] = meshes(decor.group).map((mesh) => ({ geometry: mesh.geometry, material: mesh.material as THREE.MeshStandardMaterial }));
    shared.tall.material.map = null;
    expect(tall!.material.map).toBe(texture);
    const pixel = low!.material.map as THREE.DataTexture;
    expect([...(pixel.image.data as Uint8Array)]).toEqual([255, 255, 255, 255]);
    for (const { geometry, material } of [tall!, low!]) {
      expect(material.vertexColors).toBe(true);
      const colour = geometry.getAttribute('color') as THREE.InstancedBufferAttribute;
      expect([colour.getX(0), colour.getY(0), colour.getZ(0)]).toEqual([1, 1, 1]);
      // The one white serves every instance there can be.
      expect(colour.meshPerAttribute).toBeGreaterThan(1e6);
    }
    expect(shared.low.geometry.getAttribute('color')).toBeUndefined();
    expect(shared.low.material.vertexColors).toBe(false);
  });
});

describe('cut-out leaves', () => {
  const cutout = (touch: boolean) => {
    shared.low.material.alphaTest = 0.5;
    const decor = createDecorRenderer(plain, route, { touch, softwareGl: false });
    shared.low.material.alphaTest = 0;
    return meshes(decor.group)[0]!.material as THREE.Material;
  };

  test('a phone cuts them with a uniform, in the program of the solid models', () => {
    const material = cutout(true);
    expect(material.alphaTest).toBe(0);
    const shader = { uniforms: {} as Record<string, { value: number }>, vertexShader: '', fragmentShader: '#include <common>\n#include <alphatest_fragment>' };
    material.onBeforeCompile(shader as never, undefined as never);
    expect(shader.uniforms.decorCut!.value).toBe(0.5);
    expect(shader.fragmentShader).toContain('diffuseColor.a < decorCut');
  });

  test('a desktop leaves the cut to three.js, whose shadows follow it', () => {
    expect(cutout(false).alphaTest).toBe(0.5);
  });
});

describe('how far the decor is seen', () => {
  const xs = (mesh: THREE.InstancedMesh) => Array.from({ length: mesh.count }, (_, i) => -mesh.instanceMatrix.array[i * 16 + 14]!).sort((a, b) => a - b);

  test('a dense stretch hides nothing behind it: far things show at their distance however many plants stand nearer', () => {
    const plants = Array.from({ length: 1500 }, (_, i) => p('decor.bush.sage', 3, -(i % 90)));
    const decor = createDecorRenderer([...plants, p('decor.building.a', 5, -190)], route, { touch: true, softwareGl: false });
    decor.update({ x: 0, z: 0 }, 1);
    expect(xs(meshes(decor.group)[1]!)).toEqual([190]);
  });

  test('each thing dissolves in on its own at the edge, so a stretch that comes into reach shows nothing yet', () => {
    for (const [touch, reach] of [[false, 400], [true, 250]] as const) {
      const decor = createDecorRenderer([p('decor.palm.a', 0, -(reach - 100)), p('decor.palm.a', 0, -(reach + 90))], [[0, 0], [0, -90], [0, -1000]], { touch, softwareGl: false });
      decor.update({ x: 0, z: 0 }, 1);
      const [mesh] = meshes(decor.group);
      expect(xs(mesh!)).toEqual([reach - 100]);
      const shader = { uniforms: {} as Record<string, { value: number }>, vertexShader: '#include <common>\n#include <project_vertex>', fragmentShader: '#include <common>\n#include <clipping_planes_fragment>' };
      (mesh!.material as THREE.Material).onBeforeCompile(shader as never, undefined as never);
      expect(shader.uniforms.decorReach!.value).toBe(reach);
      expect(shader.fragmentShader).toContain('vDecorEdge > decorDither');
      // It comes in, still wholly dissolved, before the camera is near enough to show any of it.
      decor.update({ x: 0, z: -90 }, 2);
      expect(xs(mesh!)).toEqual([reach - 100, reach + 90]);
    }
  });

  test('at top speed a thing is dealt out before it starts to show, whenever the last look for new stretches was', () => {
    // 42 m/s at 60 frames a second, towards squares that come into reach at every phase of the interval.
    const line = Array.from({ length: 60 }, (_, i) => p('decor.palm.a', 0, -(420 + i * 17)));
    const decor = createDecorRenderer(line, [[0, 0], [0, -2000]], { touch: false, softwareGl: false });
    const [mesh] = meshes(decor.group);
    for (let frame = 0; frame < 1200; frame++) {
      const z = -frame * 0.7;
      decor.update({ x: 0, z }, 1 + frame / 60);
      const shown = xs(mesh!);
      for (const thing of line) if (Math.abs(thing.z - z) < 400 - 1) expect(shown, `at ${z}`).toContain(-thing.z);
    }
  });

  test('the skyline is seen from much further than what stands by the road, and a desktop shows buildings somewhat further', () => {
    for (const touch of [false, true]) {
      const decor = createDecorRenderer([p('decor.mountains', 700, -10), p('decor.cliffs', 340, -10), p('decor.cliff.b', 0, -340), p('decor.building.a', 660, -10), p('decor.building.a', 450, -10)], route, { touch, softwareGl: false });
      decor.update({ x: 0, z: 0 }, 1);
      const seen = meshes(decor.group).flatMap((mesh) => Array.from({ length: mesh.count }, (_, i) => mesh.instanceMatrix.array[i * 16 + 12]! || -mesh.instanceMatrix.array[i * 16 + 14]!));
      expect(seen.sort()).toEqual(touch ? [340, 340, 700] : [340, 340, 450, 700]);
    }
  });

  test('no race course draws more at once than its device may', () => {
    for (const id of ['mountain', 'desert', 'valley', 'city', 'airport-road', 'airport', 'agafay', 'marrakech']) {
      const course = getCourse(id);
      const frame = routeFrame(course);
      for (const [touch, cap] of [[false, DESKTOP_DECOR.cap], [true, TOUCH_DECOR.cap]] as const) {
        const decor = createDecorRenderer(decorFor(id), course.route, { touch, softwareGl: false, theme: getCourseDef(id)!.theme });
        for (let share = 0.02; share < 1; share += 0.04) {
          decor.update(frame.pointAt(share * frame.total), share * 100);
          expect(meshes(decor.group).reduce((sum, mesh) => sum + (mesh.visible ? mesh.count : 0), 0), `${id} ${share}`).toBeLessThan(cap);
        }
        decor.dispose();
      }
    }
  }, 60_000);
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
      for (const g of made) expect([g.index, Object.keys(g.attributes)]).toEqual([null, ['instancePlace', 'color']]);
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
