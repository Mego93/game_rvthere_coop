import { CHARACTER_IDS, CHARACTER_NAMES, PLAYER_COLOURS, type CharacterId } from '@lodgy/shared';
import { creditCards } from '../walkHome/creditCards';

// What the walls say, in order: the six friends, who made the game, and everyone whose work is in it. The licences stay in CREDITS.md.

export interface CreditPanel {
  title: string;
  lines: readonly { text: string; colour?: string }[];
}

// Two columns of nine.
const PER_PANEL = 18;
// The first friend out of the metro, who walks longest, passes the whole list: no more panels of models than this.
const MODEL_PANELS = 11;

const panels = (title: string, names: readonly string[], per = PER_PANEL): CreditPanel[] =>
  Array.from({ length: Math.ceil(names.length / per) }, (_, i) => ({ title, lines: names.slice(i * per, (i + 1) * per).map((text) => ({ text })) }));

// What everybody passes first.
const FIRST: readonly CreditPanel[] = [
  { title: 'Six friends', lines: CHARACTER_IDS.map((id, i) => ({ text: CHARACTER_NAMES[id], colour: PLAYER_COLOURS[i]! })) },
  // The owner confirms the names to put here.
  { title: 'Made by', lines: [{ text: 'the friends, for the friends' }] },
  ...panels('Made with', ['Three.js', 'Rapier', 'Vite', 'TypeScript', 'Node.js', 'MakeHuman', 'Claude Code']),
  { title: 'Thank you', lines: [{ text: 'for playing' }, { text: 'and for the trip' }] },
];
const OTHERS: readonly CreditPanel[] = [
  ...panels('Fonts and sounds', ['Hubert & Fischer', 'Meir Sadan', 'Rasmus Andersson', 'Noto Project Authors', 'Kenney', 'bart', 'domasx2', 'BMacZero', 'Ylmir']),
  ...panels('Textures and skies', ['Rob Tuytel', 'Rico Cilliers', 'Greg Zaal', 'Jarod Guest', 'Poly Haven']),
  ...panels('Figures', ['Data Collection AB', 'Joel Palmius', 'Jonas Hauquier', 'Margaret Toigo', 'Elvaerwyn', 'culturalibre', 'RehmanPolanski', 'aethelraed', 'mindfront', 'wdg', 'Quaternius']),
];

// The authors of the models come from the game's own credits file, so that a new one appears by himself.
export function creditPanels(credits: string | null): readonly CreditPanel[] {
  const named = new Set(OTHERS.flatMap((panel) => panel.lines.map((line) => line.text)));
  const makers = creditCards(credits).filter((card) => card.title === 'With work by').flatMap((card) => card.lines);
  const modellers = makers.filter((name) => !named.has(name));
  return [...FIRST, ...OTHERS, ...panels('Models', modellers, Math.max(PER_PANEL, Math.ceil(modellers.length / MODEL_PANELS)))];
}

// Most walks are too short for all the artists: each friend starts at another place in the list, so that they do not all pass the same ones.
export function creditsFor(id: CharacterId, credits: string | null): (slot: number) => CreditPanel {
  const artists = creditPanels(credits).slice(FIRST.length);
  const start = Math.round((CHARACTER_IDS.indexOf(id) * artists.length) / CHARACTER_IDS.length);
  return (slot) => {
    const n = Math.max(0, Math.floor(slot));
    return n < FIRST.length ? FIRST[n]! : artists[(n - FIRST.length + start) % artists.length]!;
  };
}
