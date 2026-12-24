import { CHARACTER_IDS, GLASSES_CHOICES, HAT_CHOICES, PLAYER_HEIGHT, SKIN_CHOICES, TOP_CHOICES, defaultAppearance, type Appearance } from '@lodgy/shared';
import * as THREE from 'three';
import { beforeAll, describe, expect, test, vi } from 'vitest';
import { CHARACTER_LOOKS, SKIN_TONES } from './characterLooks';
import { conditionsLook } from './conditions';
import { FAR_DISTANCE, FIGURE_LIGHT_LIMIT, HUMAN_BONES, figureMaterial, createFigureClock, createHuman, disposeHuman, lookFor, setLiteHumans, type Human, type HumanLook, type HumanPart } from './humanRig';
import { loadHumanSources } from './modelTestHelper';
import type { HumanSources } from './models';

const loaded = vi.hoisted(() => ({ sources: null as unknown }));
vi.mock('./models', async (original) => ({ ...(await original<typeof import('./models')>()), humanSources: () => loaded.sources as HumanSources | null }));

beforeAll(async () => {
  loaded.sources = await loadHumanSources();
});

const meshes = (human: Human) => human.root.children.filter((child) => (child as THREE.SkinnedMesh).isSkinnedMesh) as THREE.SkinnedMesh[];
const partsOf = (human: Human) => meshes(human).flatMap((mesh) => mesh.geometry.userData.parts as HumanPart[]);
const names = (human: Human) => [...new Set(partsOf(human).map((part) => part.part))].sort();
const triangles = (human: Human) => meshes(human).reduce((sum, mesh) => sum + mesh.geometry.index!.count / 3, 0);
const colourOf = (human: Human, part: string, material: string) => partsOf(human).find((entry) => entry.part === part && entry.material === material)?.colour;

const OWN: Record<(typeof CHARACTER_IDS)[number], string[]> = {
  sounile: ['body', 'hair-short', 'moustache', 'outfit-halfzip', 'shoes', 'trousers'],
  rafael: ['beard', 'body', 'glasses-round', 'outfit-jacket', 'shoes', 'trousers'],
  nandan: ['body', 'hair-wavy', 'outfit-sweater', 'shoes', 'trousers'],
  alexander: ['body', 'hair-short', 'outfit-cardigan', 'shoes', 'trousers'],
  luiz: ['body', 'hair-swept', 'outfit-hoodie', 'shoes', 'trousers'],
  huu: ['body', 'glasses-round', 'hair-long', 'outfit-tee', 'shoes', 'trousers'],
};

describe('the light on a figure', () => {
  // A night light stands inside the friend it follows: without a limit it burns their skin and shirt white.
  test('direct light is held to a share of the figure\'s own colour, so skin keeps its tone', () => {
    const shader = { fragmentShader: '#include <lights_fragment_end>' };
    const material = figureMaterial();
    material.onBeforeCompile(shader as never, undefined as never);
    expect(shader.fragmentShader).toContain(`reflectedLight.directDiffuse = min( reflectedLight.directDiffuse, material.diffuseColor * ${FIGURE_LIGHT_LIMIT} )`);
    // Above what the strongest sun gives a face turned to it, so the day looks as it did.
    const sun = Math.max(...(['dawn', 'midday', 'sunset', 'night'] as const).map((time) => conditionsLook(time, 'clear').sunIntensity));
    expect(FIGURE_LIGHT_LIMIT).toBeGreaterThan(sun / Math.PI);
  });
});

describe('lookFor', () => {
  test.each([...CHARACTER_IDS])('%s wears their own look by default', (id) => {
    const own = CHARACTER_LOOKS[id];
    expect(lookFor(defaultAppearance(id))).toMatchObject({
      skin: own.skin, top: own.top, trousers: own.trousers, hair: own.hair, facial: own.facial, outfit: own.outfit, glasses: own.glasses, hat: 'none', face: CHARACTER_IDS.indexOf(id),
    });
  });

  test('every choice changes only what it says', () => {
    const base = defaultAppearance('nandan');
    for (const skin of SKIN_CHOICES) expect(lookFor({ ...base, skin }).skin).toBe(skin === 'default' ? CHARACTER_LOOKS.nandan.skin : SKIN_TONES[skin]);
    for (const glasses of GLASSES_CHOICES) expect(lookFor({ ...base, glasses }).glasses).toBe(glasses === 'default' ? 'none' : glasses);
    for (const hat of HAT_CHOICES) expect(lookFor({ ...base, hat }).hat).toBe(hat);
    for (const top of TOP_CHOICES) expect(lookFor({ ...base, top }).outfit).toBe(top === 'default' ? 'sweater' : top);
    expect(lookFor({ ...base, top: 'suit' }).top).toBe('#2b2f3a');
    expect(lookFor({ ...base, top: 'sweatshirt' }).top).toBe('#8a8f98');
  });

  test('the accents of the looks', () => {
    expect(lookFor(defaultAppearance('alexander')).trim).toBe(CHARACTER_LOOKS.alexander.trim);
    expect(lookFor(defaultAppearance('rafael')).under).toBe(CHARACTER_LOOKS.rafael.under);
  });
});

describe('createHuman with the real files', () => {
  test.each([...CHARACTER_IDS])('%s shows exactly their own parts in the right colours, within budget', (id) => {
    const look = lookFor(defaultAppearance(id));
    const human = createHuman(look)!;
    expect(names(human)).toEqual(OWN[id]);
    expect(colourOf(human, 'body', 'skin')).toBe(look.skin);
    expect(colourOf(human, 'body', 'hair')).toBe(look.hair.colour);
    expect(colourOf(human, 'trousers', 'trousers')).toBe(look.trousers);
    expect(colourOf(human, `outfit-${look.outfit}`, 'top')).toBe(look.top);
    expect(triangles(human)).toBeLessThanOrEqual(8000);
    expect(meshes(human).length).toBeLessThanOrEqual(6);
  });

  test('every appearance stays within 8,000 triangles and 6 draw calls', () => {
    for (const id of CHARACTER_IDS) {
      for (const top of TOP_CHOICES) {
        for (const hat of HAT_CHOICES) {
          const human = createHuman(lookFor({ ...defaultAppearance(id), top, hat, glasses: 'round' }))!;
          expect(triangles(human), `${id} ${top} ${hat}`).toBeLessThanOrEqual(8000);
          expect(meshes(human).length).toBeLessThanOrEqual(6);
          expect(names(human)).toContain(top === 'default' ? `outfit-${CHARACTER_LOOKS[id].outfit}` : `outfit-${top}`);
          expect(names(human).includes(`hat-${hat}`)).toBe(hat !== 'none');
        }
      }
    }
  });

  test('the vertex colours are the material colour times the shading of the file', () => {
    const human = createHuman(lookFor(defaultAppearance('luiz')))!;
    const [solid] = meshes(human);
    const part = (solid!.geometry.userData.parts as HumanPart[]).find((entry) => entry.part === 'trousers')!;
    const tint = new THREE.Color(part.colour);
    const colour = solid!.geometry.getAttribute('color');
    let brightest = 0;
    for (let i = part.start; i < part.start + part.count; i++) {
      expect(colour.getX(i)).toBeLessThanOrEqual(tint.r + 1e-6);
      brightest = Math.max(brightest, colour.getX(i));
    }
    expect(brightest).toBeCloseTo(tint.r, 1);
  });

  test('the face morph and the hat morph are baked into the geometry', () => {
    const base = lookFor(defaultAppearance('luiz'));
    const points = (look: HumanLook, part: string) => {
      const human = createHuman(look)!;
      for (const mesh of meshes(human)) {
        const found = (mesh.geometry.userData.parts as HumanPart[]).find((entry) => entry.part === part);
        if (found) return Array.from(mesh.geometry.getAttribute('position').array.slice(found.start * 3, (found.start + found.count) * 3));
      }
      return [];
    };
    expect(points(base, 'body')).not.toEqual(points({ ...base, face: 0 }, 'body'));
    expect(points(base, 'hair-swept')).not.toEqual(points({ ...base, hat: 'cap' }, 'hair-swept'));
  });

  test('a robe replaces the outfit and the trousers; a bandana and a turban are added', () => {
    const human = createHuman({ ...lookFor(defaultAppearance('rafael')), glasses: 'none', robe: '#f0ece0', hat: 'turban', bandana: '#8f2b26' })!;
    expect(names(human)).toEqual(['bandana', 'beard', 'body', 'robe', 'shoes', 'turban']);
    expect(colourOf(human, 'robe', 'robe')).toBe('#f0ece0');
  });

  test('stands 1.8 m tall before HUMAN_SCALE, feet at the origin', () => {
    const human = createHuman(lookFor(defaultAppearance('rafael')))!;
    human.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(human.root);
    expect(box.min.y).toBeCloseTo(0, 1);
    expect(box.max.y).toBeCloseTo(PLAYER_HEIGHT, 1);
  });

  test('every bone the code uses is found, and each figure has its own skeleton on shared geometry', () => {
    const look = lookFor(defaultAppearance('huu'));
    const a = createHuman(look)!;
    const b = createHuman(look)!;
    for (const [key, name] of Object.entries(HUMAN_BONES)) expect(a.bones[key as keyof typeof HUMAN_BONES].name).toBe(name);
    expect(a.bones.head).not.toBe(b.bones.head);
    expect(meshes(a)[0]!.skeleton).not.toBe(meshes(b)[0]!.skeleton);
    expect(meshes(a)[0]!.geometry).toBe(meshes(b)[0]!.geometry);
    expect(meshes(a)[0]!.material).toBe(meshes(b)[0]!.material);
    a.bones.head.rotation.x = 1;
    expect(b.bones.head.rotation.x).toBeCloseTo(0, 9);
    expect(a.actions.size).toBe(25);
  });

  test('disposing frees the skeleton and leaves the shared geometry and material', () => {
    const human = createHuman(lookFor(defaultAppearance('sounile')))!;
    const skeleton = vi.spyOn(meshes(human)[0]!.skeleton, 'dispose');
    const geometry = vi.spyOn(meshes(human)[0]!.geometry, 'dispose');
    const material = vi.spyOn(meshes(human)[0]!.material as THREE.Material, 'dispose');
    disposeHuman(human);
    expect(skeleton).toHaveBeenCalled();
    expect(geometry).not.toHaveBeenCalled();
    expect(material).not.toHaveBeenCalled();
    expect(meshes(human)[0]!.geometry.userData.shared).toBe(true);
  });

  test('rule 12: phones cast no shadow from hair, glasses or eyes, and the figure is not culled when it lies', () => {
    const look = lookFor(defaultAppearance('huu'));
    expect(meshes(createHuman(look)!).map((mesh) => mesh.castShadow)).toEqual([true, true]);
    setLiteHumans(true);
    const [solid, detail] = meshes(createHuman(look)!);
    setLiteHumans(false);
    expect([solid!.castShadow, detail!.castShadow]).toEqual([true, false]);
    expect((detail!.geometry.userData.parts as HumanPart[]).map((part) => part.material).sort()).toEqual(['face', 'glasses', 'hair', 'hair']);
    expect(solid!.boundingSphere!.radius).toBeGreaterThanOrEqual(2);
  });

  test('rule 12: a distant figure on a phone moves every third frame and loses no time', () => {
    const near = createFigureClock();
    const far = createFigureClock();
    expect(far(0.1, FAR_DISTANCE + 1)).toBe(0.1);
    setLiteHumans(true);
    expect(near(0.1, FAR_DISTANCE)).toBe(0.1);
    const given = [1, 2, 3, 4, 5, 6].map(() => far(0.1, FAR_DISTANCE + 1));
    setLiteHumans(false);
    expect(given.map((seconds) => (seconds === null ? null : Number(seconds.toFixed(3))))).toEqual([null, null, 0.3, null, null, 0.3]);
  });

  test('null when the files did not load', () => {
    const sources = loaded.sources;
    loaded.sources = null;
    expect(createHuman(lookFor(defaultAppearance('huu')))).toBeNull();
    loaded.sources = sources;
  });

  test('a choice of appearance that is not default keeps the friend\'s face', () => {
    const appearance: Appearance = { ...defaultAppearance('alexander'), top: 'suit' };
    expect(lookFor(appearance).face).toBe(3);
  });
});

describe('an outfit from the tailor', () => {
  const base = defaultAppearance('nandan');
  const pick = { jacket: 'blazer', shirt: 'oxford', trousers: 'chinos', colour: 'emerald' };

  test('takes the place of the top, whatever it was, in the chosen colour', () => {
    const look = lookFor({ ...base, top: 'sweatshirt', outfit: pick });
    expect(look).toEqual(lookFor({ ...base, outfit: pick }));
    expect(look.top).toBe('#136b4f');
    expect(look.under).toBeDefined();
  });

  test('every jacket, shirt and trousers looks different', () => {
    const differ = (key: 'jacket' | 'shirt' | 'trousers', ids: string[]) => expect(new Set(ids.map((id) => JSON.stringify(lookFor({ ...base, outfit: { ...pick, [key]: id } })))).size).toBe(ids.length);
    differ('jacket', ['blazer', 'bomber', 'velvet']);
    differ('shirt', ['oxford', 'linen', 'silk']);
    differ('trousers', ['chinos', 'tailored']);
  });

  test('keeps the friend\'s own head', () => {
    const look = lookFor({ ...base, outfit: pick });
    const own = lookFor(base);
    expect([look.skin, look.hair, look.face, look.facial, look.glasses, look.hat]).toEqual([own.skin, own.hair, own.face, own.facial, own.glasses, own.hat]);
  });
});
