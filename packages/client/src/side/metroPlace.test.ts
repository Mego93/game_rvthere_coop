import { CHARACTER_IDS, metroView, newMetro, type MetroSideView } from '@lodgy/shared';
import { describe, expect, it, vi } from 'vitest';
import { createMetroPlace } from './metroPlace';

const scene = { camera: {}, root: { isObject3D: true }, white: 0, react: () => {}, update: () => {}, emote: () => {}, dispose: () => {} };
vi.mock('../render/models', () => ({ preloadAssets: () => Promise.resolve(), loadModels: () => Promise.resolve() }));
vi.mock('../render/homeward/metroScene', () => ({ createMetroScene: () => ({ ...scene, root: new (require('three').Group)() }) }));
vi.mock('../render/homeward/homewardOverlay', () => ({ createHomewardOverlay: () => ({ metro: () => {}, hide: () => {}, white: () => {}, dispose: () => {} }) }));

const make = () => createMetroPlace({ parent: {} as HTMLElement, me: 'huu', appearances: {}, lite: true, touch: false, reducedMotion: false, sounds: { play: () => {}, loop: () => {} }, lastWord: () => {} });
const view = (aboard: MetroSideView['metro']['aboard']): MetroSideView => ({ kind: 'metro', metro: { ...metroView(newMetro({ seed: 1, present: CHARACTER_IDS })), aboard }, figures: [] });

describe('leaving line 14', () => {
  it('goes at once when the cut comes before the first view', async () => {
    const place = make();
    await place.load();
    expect(place.leave!()).toBe(true);
  });

  it('waits for the white once the carriage has been seen', async () => {
    const place = make();
    await place.load();
    place.draw(view(['huu']), 0.1, 0, 2);
    expect(place.leave!()).toBe(false);
  });

  it('says who is off the train, for the faces', async () => {
    const place = make();
    await place.load();
    expect(place.off!()).toEqual([]);
    place.draw(view(['huu', 'luiz']), 0.1, 0, 2);
    expect(place.off!()).toEqual(['sounile', 'rafael', 'nandan', 'alexander']);
  });
});
