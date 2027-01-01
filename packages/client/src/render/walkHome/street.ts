import * as THREE from 'three';
import { CARD_SIZE, drawCard } from './cardArt';
import type { CreditCard } from './creditCards';
import { createBuilder, type Bay, type Builder } from './streetBays';
import type { createStreetPictures } from './streetPictures';
import { BAY, bayX } from '@lodgy/shared';

// Only the bays about the picture are there: one is built a frame as he walks on, and the ones left behind are thrown away.

export interface StreetOptions {
  seed: number;
  cards: readonly CreditCard[];
  pictures: Pick<ReturnType<typeof createStreetPictures>, 'want'>;
}

export interface Street {
  group: THREE.Group;
  builder: Builder;
  // The files' models; every bay is built again with them.
  furnish(models: { fountain: THREE.Object3D | null; tree: THREE.Object3D | null }): void;
  // `middle` and `reach` are the picture's, metres; `all` builds every missing bay at once.
  update(middle: number, reach: number, door: number | null, all: boolean): void;
  bay(index: number): Bay | undefined;
  dispose(): void;
}

const FONTS = ['600 40px "Rubik Variable"', '700 40px "Rubik Variable"'];

interface Painted {
  texture: THREE.CanvasTexture;
  paint(): void;
}

export function createStreet(options: StreetOptions): Street {
  const group = new THREE.Group();
  group.name = 'walk-street';
  const builder = createBuilder();
  const bays = new Map<number, { bay: Bay; free(): void }>();
  const painted = new Set<Painted>();
  let models: { fountain: THREE.Object3D | null; tree: THREE.Object3D | null } = { fountain: null, tree: null };
  let lettered = typeof document === 'undefined' || !document.fonts?.load;
  let gone = false;

  if (!lettered) {
    void Promise.all(FONTS.map((font) => document.fonts.load(font))).then(
      () => {
        lettered = true;
        for (const card of painted) card.paint();
      },
      () => {},
    );
  }

  const paintCard = (card: CreditCard): Painted | null => {
    const canvas = typeof document === 'undefined' ? null : document.createElement('canvas');
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return null;
    canvas.width = CARD_SIZE.w;
    canvas.height = CARD_SIZE.h;
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    const paint = () => {
      drawCard(context, CARD_SIZE.w, CARD_SIZE.h, card);
      texture.needsUpdate = true;
    };
    paint();
    return { texture, paint };
  };

  const add = (index: number, door: boolean) => {
    const bay = builder.build({ index, seed: options.seed, door, ...models });
    group.add(bay.group);
    let release = () => {};
    let card: Painted | null = null;
    if ((bay.kind === 'shop' || bay.kind === 'poster' || bay.kind === 'shelter') && bay.n >= 0) release = options.pictures.want(bay.n, (p) => bay.hang(p.texture, p.aspect));
    const said = bay.kind === 'credit' ? options.cards[bay.n] : undefined;
    if (said && (card = paintCard(said))) {
      bay.card(card.texture);
      if (!lettered) painted.add(card);
    }
    bays.set(index, {
      bay,
      free: () => {
        release();
        if (card) {
          painted.delete(card);
          card.texture.dispose();
        }
        bay.dispose();
      },
    });
  };

  const remove = (index: number) => {
    bays.get(index)?.free();
    bays.delete(index);
  };

  return {
    group,
    builder,
    furnish(next) {
      models = next;
      for (const index of [...bays.keys()]) remove(index);
    },
    update(middle, reach, door, all) {
      if (gone) return;
      for (const [index, { bay }] of bays) {
        if (Math.abs(bayX(index) - middle) > reach + BAY || (bay.kind === 'door') !== (index === door)) remove(index);
      }
      const missing: number[] = [];
      for (let i = Math.ceil((middle - reach) / BAY); i <= Math.floor((middle + reach) / BAY); i++) if (!bays.has(i)) missing.push(i);
      missing.sort((a, b) => Math.abs(bayX(a) - middle) - Math.abs(bayX(b) - middle));
      for (const i of all ? missing : missing.slice(0, 1)) add(i, i === door);
    },
    bay: (index) => bays.get(index)?.bay,
    dispose() {
      gone = true;
      for (const index of [...bays.keys()]) remove(index);
      builder.dispose();
    },
  };
}
