// Who the game's own credits file names, each once and in its order.

const LONGEST = 24;

// The shapes CREDITS.md names a maker in: a quoted work, a Poly Haven texture, the skies.
const MAKERS = [
  /"[^"\n]*"(?: \([^)\n]*\))? by (.+?)(?= \(|\. Source:|, )/g,
  /Poly Haven `[^`\n]*` \([^)\n]*\), by (.+?)(?= \(|\. )/g,
  /Photography by ([^,\n]+), sky edits by ([^.\n]+)\./g,
];

export function creditMakers(text: string): string[] {
  const found = MAKERS.flatMap((shape) => [...text.matchAll(shape)])
    .sort((a, b) => a.index - b.index)
    .flatMap((match) => match.slice(1))
    .flatMap((name) => name.split(' and '))
    .map((name) => name.trim())
    .filter((name) => /\p{L}/u.test(name) && !name.includes('://'))
    .map((name) => (name.length > LONGEST ? `${name.slice(0, LONGEST - 1).trimEnd()}…` : name));
  return [...new Set(found)];
}
