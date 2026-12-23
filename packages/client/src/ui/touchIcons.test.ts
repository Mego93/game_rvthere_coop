import { describe, expect, it } from 'vitest';
import { iconParts, TOUCH_ICONS } from './touchIcons';
import { TUTORIAL_STEPS, tutorialText } from './tutorial';

describe('step 46: a button named in a help text shows its sign', () => {
  it('splits a sentence after each word that names an icon button', () => {
    expect(iconParts('Tap Jump to jump. Tap Act too.')).toEqual([{ text: 'Tap Jump', icon: 'Jump' }, { text: ' to jump. Tap Act too.', icon: null }]);
    expect(iconParts('Tap Menu')).toEqual([{ text: 'Tap Menu', icon: 'Menu' }]);
    expect(iconParts('')).toEqual([]);
  });
  it('loses no text, and every icon the touch tutorial names is found', () => {
    const found = new Set<string>();
    for (const step of TUTORIAL_STEPS) {
      const parts = iconParts(tutorialText(step, true));
      expect(parts.map((part) => part.text).join('')).toBe(tutorialText(step, true));
      for (const part of parts) if (part.icon) found.add(part.icon);
    }
    expect([...found].sort()).toEqual(['Chat', 'Emote', 'Jump', 'Menu', 'Sprint', 'Use']);
    for (const word of found) expect(TOUCH_ICONS).toHaveProperty(word);
  });
});
