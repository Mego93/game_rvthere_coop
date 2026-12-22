import { deepFreeze, type CharacterId, type SkinChoice } from '@lodgy/shared';

export const HAIR_STYLES = ['bald', 'short', 'wavy', 'swept', 'long'] as const;
export const FACIAL_STYLES = ['none', 'moustache', 'beard'] as const;
export const OUTFITS = ['halfzip', 'jacket', 'sweater', 'cardigan', 'hoodie', 'tee'] as const;

export type HairStyle = (typeof HAIR_STYLES)[number];
export type FacialStyle = (typeof FACIAL_STYLES)[number];
export type Outfit = (typeof OUTFITS)[number];

// Colours are lowercase `#rrggbb`. Facial hair takes the hair colour.
export interface Look {
  // The main garment on torso and arms.
  top: string;
  trousers: string;
  hair: { style: HairStyle; colour: string };
  facial: FacialStyle;
  outfit: Outfit;
  // Accent on the outfit (cardigan edge).
  trim?: string;
  // The garment seen beneath an open outer layer: the collared shirt, the tee under the jacket.
  under?: string;
  // The character's own glasses; the `default` choice resolves to this.
  glasses: 'none' | 'round';
  // The colour the `default` skin choice gives this friend.
  skin: string;
}

// The tones of the skin choices; `default` is replaced by the friend's own `skin` (CHARACTER_LOOKS), and its value here is the lightest of those.
export const SKIN_TONES: Readonly<Record<SkinChoice, string>> = deepFreeze({ default: '#f6d1a5', tan: '#d9a877', brown: '#a56b43', dark: '#6b4429' });

const DARK_HAIR = '#2a211c';
const OLIVE = '#6b6f3a';
const BEIGE = '#c8b48f';
const BLACK = '#1b1b1f';

export const CHARACTER_LOOKS: Readonly<Record<CharacterId, Look>> = deepFreeze({
  sounile: { top: BLACK, trousers: '#9db8d8', hair: { style: 'short', colour: DARK_HAIR }, facial: 'moustache', outfit: 'halfzip', glasses: 'none', skin: '#d9a877' },
  rafael: { top: '#2a2e36', trousers: OLIVE, hair: { style: 'bald', colour: DARK_HAIR }, facial: 'beard', outfit: 'jacket', under: '#121214', glasses: 'round', skin: '#f6d1a5' },
  nandan: { top: '#1f2a44', trousers: BEIGE, hair: { style: 'wavy', colour: DARK_HAIR }, facial: 'none', outfit: 'sweater', under: '#e8e6df', glasses: 'none', skin: '#a56b43' },
  alexander: { top: '#ece3c8', trousers: OLIVE, hair: { style: 'short', colour: DARK_HAIR }, facial: 'none', outfit: 'cardigan', trim: '#b3262e', glasses: 'none', skin: '#f6d1a5' },
  luiz: { top: BLACK, trousers: BEIGE, hair: { style: 'swept', colour: '#d9bf86' }, facial: 'none', outfit: 'hoodie', glasses: 'none', skin: '#f6d1a5' },
  // The roadmap gives no trousers for huu; dark grey-blue is a placeholder for the owner to confirm.
  huu: { top: BLACK, trousers: '#2b2f3a', hair: { style: 'long', colour: DARK_HAIR }, facial: 'none', outfit: 'tee', glasses: 'round', skin: '#d9a877' },
});
