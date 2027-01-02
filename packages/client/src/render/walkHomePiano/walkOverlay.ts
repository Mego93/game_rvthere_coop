import type { WalkView } from '@lodgy/shared';

// What is laid over the street: the one prompt, the phone with the group's picture, the dark and the last words. It takes no input.

export const LAST_WORDS = 'Le mal est fait.';

export interface WalkOverlay {
  // `use` is what the prompt calls the use button: a key or a word.
  update(view: WalkView, use: string): void;
  // The group's picture, as an address the page can show; null shows the phone's own light.
  setGroup(url: string | null): void;
  dispose(): void;
}

export interface WalkCurtain {
  // The phone buzzing in his pocket, the picture on it, the black over everything and the words on it: 0 to 1.
  phone: number;
  photo: number;
  dark: number;
  words: number;
}

const FADE = 0.6;
const rise = (into: number, seconds: number) => Math.min(1, Math.max(0, into / seconds));

export function curtainAt({ stage, into, length }: Pick<WalkView, 'stage' | 'into' | 'length'>): WalkCurtain {
  const none = { phone: 0, photo: 0, dark: 0, words: 0 };
  const both = Math.min(rise(into, FADE), rise(length - into, FADE));
  if (stage === 'buzz') return { ...none, phone: rise(into, 0.3) };
  if (stage === 'photo') return { ...none, phone: 1 - rise(into, FADE), photo: both };
  if (stage === 'dark') return { ...none, dark: rise(into, length - 0.4) };
  if (stage === 'words') return { ...none, dark: 1, words: both };
  if (stage === 'done') return { ...none, dark: 1 };
  return none;
}

const CSS = `
.walk-overlay{position:absolute;inset:0;pointer-events:none;overflow:hidden;color:#fff;font-family:"Inter Variable",system-ui,sans-serif}
.walk-overlay>*{position:absolute;opacity:0}
.walk-prompt{left:50%;bottom:max(26px,env(safe-area-inset-bottom));transform:translateX(-50%);display:flex;gap:9px;align-items:center;padding:8px 15px 8px 9px;border-radius:14px;background:rgba(24,19,26,.74);font-size:15px;white-space:nowrap;transition:opacity .35s}
.walk-prompt kbd{min-width:26px;box-sizing:border-box;padding:4px 8px;border-radius:7px;background:#f6ecd9;color:#2a1d14;font:700 14px/1.2 "Rubik Variable",system-ui,sans-serif;text-align:center}
.walk-phone{right:max(7vw,env(safe-area-inset-right));bottom:-10px;width:clamp(84px,17vh,150px);aspect-ratio:9/16;border-radius:16px 16px 0 0;background:linear-gradient(160deg,#fff3d8,#e8b48a 60%,#a86f7c);border:6px solid #17141a;border-bottom:0;box-shadow:0 0 60px rgba(255,214,160,.55);display:grid;place-items:center}
.walk-phone svg{width:46%;fill:none;stroke:#3a2430;stroke-width:1.7;stroke-linejoin:round;stroke-linecap:round}
.walk-phone.buzz{animation:walk-buzz .09s linear infinite}
@keyframes walk-buzz{0%,100%{transform:translateX(-2px) rotate(-.7deg)}50%{transform:translateX(2px) rotate(.7deg)}}
.walk-photo{inset:0;background:#0d0b10}
.walk-photo img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}
.walk-photo img.back{object-fit:cover;filter:blur(26px) brightness(.45);transform:scale(1.12)}
.walk-dark{inset:0;background:#000}
.walk-words{inset:0;display:grid;place-items:center;font:500 clamp(24px,4.4vh,46px)/1.2 "Rubik Variable",system-ui,sans-serif;letter-spacing:.02em}
@media (prefers-reduced-motion:reduce){.walk-phone.buzz{animation:none}.walk-prompt{transition:none}}
`;

const PICTURE_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4.5" width="18" height="15" rx="2.5"/><circle cx="8.5" cy="9.5" r="1.6"/><path d="M4 17l5-4.5 3.5 3 3-2.5L20 17"/></svg>';

export function createWalkOverlay(parent: HTMLElement): WalkOverlay {
  const root = document.createElement('div');
  root.className = 'walk-overlay';
  const style = document.createElement('style');
  style.textContent = CSS;
  const part = (name: string) => {
    const element = document.createElement('div');
    element.className = name;
    root.append(element);
    return element;
  };
  const prompt = part('walk-prompt');
  const key = document.createElement('kbd');
  const say = document.createElement('span');
  say.textContent = 'Play the piano';
  prompt.append(key, say);
  const phone = part('walk-phone');
  phone.innerHTML = PICTURE_ICON;
  const photo = part('walk-photo');
  const [back, face] = ['back', 'face'].map((name) => {
    const image = document.createElement('img');
    image.className = name;
    image.alt = '';
    image.hidden = true;
    photo.append(image);
    return image;
  }) as [HTMLImageElement, HTMLImageElement];
  const dark = part('walk-dark');
  const words = part('walk-words');
  words.textContent = LAST_WORDS;
  parent.append(style, root);

  return {
    update(view, use) {
      key.textContent = use;
      prompt.style.opacity = view.canSit && !view.seated ? '1' : '0';
      const now = curtainAt(view);
      phone.style.opacity = String(now.phone);
      phone.classList.toggle('buzz', view.stage === 'buzz' && (view.into < 0.6 || (view.into > 0.9 && view.into < 1.5)));
      photo.style.opacity = String(now.photo);
      dark.style.opacity = String(now.dark);
      words.style.opacity = String(now.words);
    },
    setGroup(url) {
      for (const image of [back, face]) {
        image.hidden = url === null;
        if (url === null) image.removeAttribute('src');
        else image.src = url;
      }
    },
    dispose() {
      root.remove();
      style.remove();
    },
  };
}
