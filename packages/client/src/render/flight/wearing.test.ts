import { CHARACTER_IDS } from '@lodgy/shared';
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { CHARACTER_LOOKS } from '../characterLooks';
import { createHuman, type HumanLook } from '../humanRig';
import { loadHumanSources } from '../modelTestHelper';
import type { HumanSources } from '../models';
import { garmentColour } from './garments';
import type { Garment, MissingThing } from './shared';
import { createWardrobe, ownClothes, touristLook } from './wearing';

const loaded = vi.hoisted(() => ({ sources: null as unknown }));
vi.mock('../models', async (original) => ({ ...(await original<typeof import('../models')>()), humanSources: () => loaded.sources as HumanSources | null }));
beforeAll(async () => {
  loaded.sources = await loadHumanSources();
});

const base: HumanLook = { skin: '#a56b43', top: '#00ff00', trousers: '#0000ff', shoes: '#222222', hair: { style: 'short', colour: '#111111' }, facial: 'none', outfit: 'tee', glasses: 'none', hat: 'none', face: 1 };
const thing = (garment: Garment, owner: MissingThing['owner'] = 'alexander'): MissingThing => ({ id: `${owner}-${garment}`, owner, garment });

describe('what a tourist wears', () => {
  it('takes the colours of the owner’s top, trousers and jacket, on the tourist’s own cut', () => {
    const look = touristLook(base, [thing('top'), thing('trousers', 'nandan')]);
    expect(look).toMatchObject({ top: CHARACTER_LOOKS.alexander.top, outfit: 'tee', trim: CHARACTER_LOOKS.alexander.trim, trousers: CHARACTER_LOOKS.nandan.trousers, skin: base.skin, face: 1 });
    const jacket = touristLook(base, [thing('top'), thing('jacket', 'huu')]);
    expect(jacket.top).toBe(`#${garmentColour('huu', 'jacket').toString(16).padStart(6, '0')}`);
    expect(jacket.under).toBe(CHARACTER_LOOKS.alexander.top);
    expect(touristLook(base, [])).toEqual(base);
  });

  it('recolours a copy of the clothes that is the tourist’s own, and gives the colours back', () => {
    const human = createHuman(base, { whole: true })!;
    const mesh = human.root.children.find((o) => (o as THREE.SkinnedMesh).isSkinnedMesh) as THREE.SkinnedMesh;
    const shared = mesh.geometry;
    const before = Float32Array.from(shared.getAttribute('color').array);
    const clothes = ownClothes(human);
    expect(mesh.geometry).not.toBe(shared);
    expect(mesh.geometry.userData.shared).toBeFalsy();
    clothes.paint(touristLook(base, [thing('trousers', 'nandan')]));
    expect(Array.from(mesh.geometry.getAttribute('color').array)).not.toEqual(Array.from(before));
    expect(Array.from(shared.getAttribute('color').array)).toEqual(Array.from(before));
    clothes.paint(base);
    mesh.geometry.getAttribute('color').array.forEach((v, i) => expect(v).toBeCloseTo(before[i]!, 4));
    const freed = vi.fn();
    mesh.geometry.addEventListener('dispose', freed);
    clothes.dispose();
    expect(freed).toHaveBeenCalled();
  });

  it('hangs the small things on his bones and takes them off again', () => {
    const human = createHuman(base, { whole: true })!;
    const wardrobe = createWardrobe(human);
    const worn = () => {
      const out: string[] = [];
      human.root.traverse((o) => { if (o.name.startsWith('worn-')) out.push(o.name); });
      return out.sort();
    };
    wardrobe.wear([thing('scarf'), thing('glove'), thing('sock'), thing('leftShoe'), thing('top')]);
    expect(worn()).toEqual(['worn-glove', 'worn-leftShoe', 'worn-scarf', 'worn-sock']);
    human.root.updateMatrixWorld(true);
    const at = (name: string) => new THREE.Box3().setFromObject(human.root.getObjectByName(name)!).getCenter(new THREE.Vector3());
    expect(at('worn-scarf').y).toBeGreaterThan(0.9);
    expect(at('worn-leftShoe').y).toBeLessThan(0.2);
    wardrobe.wear([thing('scarf')]);
    expect(worn()).toEqual(['worn-scarf']);
    wardrobe.wear([]);
    expect(worn()).toEqual([]);
  });

  it('holds a second one of the same in his hand', () => {
    const human = createHuman(base, { whole: true })!;
    const wardrobe = createWardrobe(human);
    wardrobe.wear(CHARACTER_IDS.slice(0, 2).map((id) => thing('scarf', id)));
    expect(human.root.getObjectByName('worn-held')).toBeDefined();
  });
});
