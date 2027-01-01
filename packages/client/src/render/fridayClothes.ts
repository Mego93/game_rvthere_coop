import { CHARACTER_IDS, type CharacterId, type ClothingKind, type Thing } from '@lodgy/shared';
import type { HumanLook } from './humanRig';

// What each friend pulls on at five in the morning. No two of a kind share a colour, so a thing on the floor names its owner.
export interface Clothes {
  top: string;
  trousers: string;
  jacket: string;
  shoes: string;
  pyjamas: string;
  // 1 is an ordinary size.
  size: number;
}

export const FRIDAY_CLOTHES: Readonly<Record<CharacterId, Clothes>> = {
  sounile: { top: '#1d1d22', trousers: '#8fb2dc', jacket: '#d8602c', shoes: '#f1efe8', pyjamas: '#a9cdea', size: 0.98 },
  rafael: { top: '#c43b35', trousers: '#6b6f3a', jacket: '#2b3550', shoes: '#4a3226', pyjamas: '#b8d8b0', size: 1.12 },
  nandan: { top: '#e8e6df', trousers: '#c8b48f', jacket: '#1f6f6a', shoes: '#8a5a32', pyjamas: '#f2e2b0', size: 1.02 },
  alexander: { top: '#efe3c0', trousers: '#4d5f2e', jacket: '#8c1f2c', shoes: '#b9bec6', pyjamas: '#f0bdb8', size: 1.06 },
  luiz: { top: '#f2b134', trousers: '#b39a72', jacket: '#7a7f89', shoes: '#c22f4e', pyjamas: '#c9bbe8', size: 0.94 },
  huu: { top: '#6a4fb3', trousers: '#2b2f3a', jacket: '#2f8f4a', shoes: '#222226', pyjamas: '#bfe3e0', size: 0.9 },
};

export const thingColour = (owner: CharacterId, kind: ClothingKind): string =>
  FRIDAY_CLOTHES[owner][kind === 'shoeLeft' || kind === 'shoeRight' ? 'shoes' : kind];

// The clothes on a friend, by kind. Of two of a kind, somebody else's is the one that shows.
export function wornBy(things: readonly Thing[], id: CharacterId): Partial<Record<ClothingKind, CharacterId>> {
  const worn: Partial<Record<ClothingKind, CharacterId>> = {};
  for (const { owner, kind, at } of things) if ('worn' in at && at.worn === id && (worn[kind] === undefined || owner !== id)) worn[kind] = owner;
  return worn;
}

// The figure as dressed so far: pyjamas and bare feet wherever nothing has been put on. Shoes are drawn on the feet apart (fridayThings), one at a time.
export function morningLook(base: HumanLook, id: CharacterId, things: readonly Thing[]): HumanLook {
  const worn = wornBy(things, id);
  const own = FRIDAY_CLOTHES[id];
  const colour = (kind: 'top' | 'trousers' | 'jacket') => (worn[kind] === undefined ? undefined : thingColour(worn[kind]!, kind));
  const [top, trousers, jacket] = [colour('top'), colour('trousers'), colour('jacket')];
  const stripes: HumanLook['pyjama'] = { top: !top && !jacket, trousers: !trousers };
  const look: HumanLook = {
    skin: base.skin,
    hair: base.hair,
    facial: base.facial,
    glasses: base.glasses,
    face: base.face,
    hat: 'none',
    shoes: base.skin,
    outfit: jacket ? 'jacket' : top ? 'tee' : 'sweater',
    top: jacket ?? top ?? own.pyjamas,
    under: top ?? own.pyjamas,
    trousers: trousers ?? own.pyjamas,
  };
  if (stripes.top || stripes.trousers) look.pyjama = stripes;
  if (!jacket && !top) look.trim = '#f7f4ea';
  return look;
}

// Changes when anything a figure wears does.
export const morningKey = (things: readonly Thing[], id: CharacterId): string =>
  Object.entries(wornBy(things, id)).map(([kind, owner]) => `${kind}${CHARACTER_IDS.indexOf(owner)}`).sort().join();
