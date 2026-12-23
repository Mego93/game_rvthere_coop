import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { MODEL_MANIFEST } from './modelManifest';

const asked: string[] = [];
vi.mock('three/examples/jsm/loaders/GLTFLoader.js', () => ({
  GLTFLoader: class {
    async loadAsync(url: string) {
      asked.push(url);
      if (url.includes('cactus_tall')) throw new Error('offline');
      const scene = new THREE.Group();
      scene.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()));
      return { scene, animations: [] };
    }
  },
}));

const { hasModel, haveModels, instantiateFar, loadModels, preloadAssets, withModels } = await import('./models');
const url = (key: keyof typeof MODEL_MANIFEST) => `/models/${MODEL_MANIFEST[key].file}`;

describe('loading per course (43c rule 1)', () => {
  it('fetches the scenery only when a course asks, each file once, and never rejects', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await preloadAssets(false);
    expect(hasModel('decor.scrub')).toBe(false);
    expect(asked).not.toContain(url('decor.scrub'));
    expect(haveModels(['decor.scrub'])).toBe(false);
    const before = asked.length;
    const keys = ['decor.scrub', 'decor.cactus.tall', 'decor.scrub', 'anchor.boulder'] as const;
    await Promise.all([loadModels(keys), loadModels(keys)]);
    expect(asked.slice(before)).toEqual([url('decor.scrub'), url('decor.cactus.tall')]);
    expect(hasModel('decor.scrub')).toBe(true);
    expect(hasModel('decor.cactus.tall')).toBe(false);
    // A failed file counts as settled: nothing waits for it again.
    expect(haveModels(keys)).toBe(true);
    expect(instantiateFar('decor.scrub')).toBeNull();
  });
});

describe('building once the models are in', () => {
  it('runs at once when they are, later when they are not, and never once the run has stopped', async () => {
    const built: string[] = [];
    withModels(['decor.scrub'], () => false, () => built.push('now'));
    expect(built).toEqual(['now']);
    withModels(['decor.grass.a'], () => false, () => built.push('later'));
    withModels(['decor.grass.large'], () => true, () => built.push('stopped'));
    expect(built).toEqual(['now']);
    await loadModels(['decor.grass.a', 'decor.grass.large']);
    await Promise.resolve();
    expect(built).toEqual(['now', 'later']);
  });
});
