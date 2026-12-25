import { CHARACTER_IDS, CHARACTER_NAMES } from '@lodgy/shared';

export interface CreditCard {
  title: string;
  lines: readonly string[];
}

// The owner still has to confirm the real names, so no person and no company is named as maker.
export const MADE_BY = 'Six friends who were there';
const TOOLS = ['Three.js', 'Rapier', 'Vite', 'TypeScript', 'MakeHuman'];
const PER_CARD = 8;
const LONGEST = 24;

// The shapes CREDITS.md names a maker in: a quoted work, a Poly Haven texture, the skies.
const MAKERS = [
  /"[^"\n]*"(?: \([^)\n]*\))? by (.+?)(?= \(|\. Source:|, )/g,
  /Poly Haven `[^`\n]*` \([^)\n]*\), by (.+?)(?= \(|\. )/g,
  /Photography by ([^,\n]+), sky edits by ([^.\n]+)\./g,
];

function makers(text: string): string[] {
  const found = MAKERS.flatMap((shape) => [...text.matchAll(shape)])
    .sort((a, b) => a.index - b.index)
    .flatMap((match) => match.slice(1))
    .flatMap((name) => name.split(' and '))
    .map((name) => name.trim())
    .filter((name) => /\p{L}/u.test(name) && !name.includes('://'))
    .map((name) => (name.length > LONGEST ? `${name.slice(0, LONGEST - 1).trimEnd()}…` : name));
  return [...new Set(found)];
}

export function creditCards(text: string | null): CreditCard[] {
  const friends = CHARACTER_IDS.map((id) => CHARACTER_NAMES[id]!);
  const cards: CreditCard[] = [
    { title: 'The friends', lines: friends.slice(0, 3) },
    { title: 'And', lines: friends.slice(3, 6) },
    { title: 'Made by', lines: [MADE_BY] },
    { title: 'Made with', lines: TOOLS },
  ];
  const artists = makers(text ?? '');
  if (!artists.length) cards.push({ title: 'With work by', lines: ['The full list', 'is in the menu'] });
  for (let i = 0; i < artists.length; i += PER_CARD) cards.push({ title: 'With work by', lines: artists.slice(i, i + PER_CARD) });
  return cards;
}
