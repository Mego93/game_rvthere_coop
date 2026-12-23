// Simple one-colour signs for the touch buttons whose meaning a picture carries; drawn for this game, in the text colour.
const svg = (body: string) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

export const TOUCH_ICONS = {
  Jump: svg('<path d="M12 15V4M6.500 9.500L12 4l5.500 5.500M5 20h14"/>'),
  Fire: svg('<circle cx="12" cy="12" r="6.500"/><path d="M12 2v6M12 16v6M2 12h6M16 12h6"/>'),
  Sprint: svg('<path d="M5 6l6 6-6 6M13 6l6 6-6 6"/>'),
  Use: svg('<path d="M8 12V6a1.500 1.500 0 0 1 3 0v5V4.500a1.500 1.500 0 0 1 3 0V11V6a1.500 1.500 0 0 1 3 0v8a7 7 0 0 1-7 7c-3 0-4.500-2-7-6.500-1-2 1.500-3 3-1l1 1.500z"/>'),
  Menu: svg('<path d="M4 7h16M4 12h16M4 17h16"/>'),
  Chat: svg('<path d="M4 5h16v11H11l-5 4v-4H4z"/>'),
  Emote: svg('<circle cx="12" cy="12" r="9"/><path d="M8 14.500a5 5 0 0 0 8 0M9 9.500v.01M15 9.500v.01"/>'),
  View: svg('<path d="M2 12s3.500-6.500 10-6.500S22 12 22 12s-3.500 6.500-10 6.500S2 12 2 12z"/><circle cx="12" cy="12" r="2.800"/>'),
} as const;

// A button or keycap shows the sign where there is one and keeps the word as its name; otherwise it shows the word.
export function labelWithIcon(element: Element, word: string): void {
  const icon = (TOUCH_ICONS as Record<string, string | undefined>)[word];
  element.setAttribute('aria-label', word);
  if (icon) element.innerHTML = icon;
  else element.textContent = word;
}

export interface IconPart {
  text: string;
  icon: keyof typeof TOUCH_ICONS | null;
}

// A sentence cut after each word that names a button drawn as a sign, so the sign can follow the word.
export function iconParts(sentence: string): IconPart[] {
  const parts: IconPart[] = [];
  const words = new RegExp(`\\b(${Object.keys(TOUCH_ICONS).join('|')})\\b`, 'g');
  let from = 0;
  for (const match of sentence.matchAll(words)) {
    const to = match.index + match[0].length;
    parts.push({ text: sentence.slice(from, to), icon: match[0] as keyof typeof TOUCH_ICONS });
    from = to;
  }
  if (from < sentence.length) parts.push({ text: sentence.slice(from), icon: null });
  return parts;
}
