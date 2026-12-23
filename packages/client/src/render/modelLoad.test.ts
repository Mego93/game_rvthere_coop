import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { MODEL_MANIFEST, type ModelEntry } from './modelManifest';

const asked: string[] = [];
vi.mock('three/examples/jsm/loaders/GLTFLoader.js', () => ({
  GLTFLoader: class {
    async loadAsync(url: string) {
      asked.push(url);
      if (url.includes('cactus-tall')) throw new Error('offline');
      const scene = new THREE.Group();
      const name = url.includes('/race/') && url.includes('house') ? 'kit' : '';
      scene.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ name, map: new THREE.Texture() })));
      return { scene, animations: [] };
    }
  },
}));

const { hasModel, haveModels, instantiate, instantiateFar, loadModels, preloadAssets, withModels } = await import('./models');
const url = (key: keyof typeof MODEL_MANIFEST) => `/models/${MODEL_MANIFEST[key].file}`;

describe('loading per course (43c rule 1)', () => {
  it('fetches the scenery only when a course asks, each file once, and never rejects', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await preloadAssets(false);
    expect(hasModel('decor.bush.dry')).toBe(false);
    expect(asked).not.toContain(url('decor.bush.dry'));
    expect(haveModels(['decor.bush.dry'])).toBe(false);
    const before = asked.length;
    const keys = ['decor.bush.dry', 'decor.cactus.tall', 'decor.bush.dry', 'anchor.boulder'] as const;
    await Promise.all([loadModels(keys), loadModels(keys)]);
    expect(asked.slice(before)).toEqual([url('decor.bush.dry'), url('decor.cactus.tall'), `/models/${(MODEL_MANIFEST['decor.cactus.tall'] as ModelEntry).far}`]);
    expect(hasModel('decor.bush.dry')).toBe(true);
    expect(hasModel('decor.cactus.tall')).toBe(false);
    // A failed file counts as settled: nothing waits for it again.
    expect(haveModels(keys)).toBe(true);
    expect(instantiateFar('decor.bush.dry')).toBeNull();
  });
});

describe('building once the models are in', () => {
  it('runs at once when they are, later when they are not, and never once the run has stopped', async () => {
    const built: string[] = [];
    withModels(['decor.bush.dry'], () => false, () => built.push('now'));
    expect(built).toEqual(['now']);
    withModels(['decor.grass.dry'], () => false, () => built.push('later'));
    withModels(['decor.grass.green'], () => true, () => built.push('stopped'));
    expect(built).toEqual(['now']);
    await loadModels(['decor.grass.dry', 'decor.grass.green']);
    await Promise.resolve();
    expect(built).toEqual(['now', 'later']);
  });
});

describe('the shared house atlas', () => {
  it('draws every house with one material per texture size, near and far apart', async () => {
    const keys = ['decor.house.ochreA', 'decor.house.ochreB'] as const;
    await loadModels(keys);
    const material = (object: THREE.Object3D | null) => {
      let found: THREE.Material | undefined;
      object!.traverse((node) => { if (node instanceof THREE.Mesh) found = node.material as THREE.Material; });
      return found;
    };
    expect(material(instantiate(keys[0]))).toBe(material(instantiate(keys[1])));
    expect(material(instantiateFar(keys[0]))).toBe(material(instantiateFar(keys[1])));
    expect(material(instantiate(keys[0]))).not.toBe(material(instantiateFar(keys[0])));
  });
});
