import { getCourse } from '@lodgy/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const files = vi.hoisted(() => ({ light: (_: null) => {}, asked: [] as string[] }));
vi.mock('./arrivalLight', async (original) => ({
  ...(await original<typeof import('./arrivalLight')>()),
  loadLightPack: () => {
    files.asked.push('light');
    return new Promise((done) => (files.light = done));
  },
}));
vi.mock('./terminal/terminalAssets', async (original) => ({
  ...(await original<typeof import('./terminal/terminalAssets')>()),
  loadTerminalAssets: () => {
    files.asked.push('terminal');
    return Promise.resolve({ model: () => null, textures: {} });
  },
}));

const { createArrivalScene } = await import('./arrivalScene');
const settle = () => new Promise((done) => setTimeout(done, 20));

describe('the arrival\'s files', () => {
  beforeEach(() => {
    files.asked = [];
    vi.stubGlobal('window', {});
  });
  afterEach(() => vi.unstubAllGlobals());

  it('are asked for together, and what stands outside comes with the simpler models, before the furniture', async () => {
    const scene = createArrivalScene(getCourse('arrival'), { lite: true });
    const build = vi.spyOn(scene.terminal, 'build');
    expect(files.asked.sort()).toEqual(['light', 'terminal']);
    scene.update({ x: 0, y: 2, z: -15 });
    await settle();
    expect(scene.outdoors).toBeNull();
    expect(build).not.toHaveBeenCalled();
    files.light(null);
    await settle();
    expect(scene.outdoors).not.toBeNull();
    expect(build).toHaveBeenCalledTimes(1);
  });

  it('build nothing in a scene that is gone', async () => {
    const scene = createArrivalScene(getCourse('arrival'), { lite: true });
    const build = vi.spyOn(scene.terminal, 'build');
    scene.dispose();
    files.light(null);
    await settle();
    expect(scene.outdoors).toBeNull();
    expect(build).not.toHaveBeenCalled();
  });
});
