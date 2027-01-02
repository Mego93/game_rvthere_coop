import { BUZZ_SECONDS, DARK_SECONDS, GROUP_SECONDS, LAST_WORDS, WORDS_SECONDS, type WalkPhase } from '@lodgy/shared';

// The phone, the black and the last words; all of it follows from the phase and its time, so a pause or a reconnect shows the right thing.

// Until then the man himself is seen taking it out.
const RISE_AT = 1.3;
const RISE = 0.45;
const WAKE = 0.4;
const GROW = 0.5;
const LOWER = 0.6;
const BUZZES = [1.55, 2.1] as const;
const BUZZ_LENGTH = 0.3;

const unit = (value: number) => Math.max(0, Math.min(1, value));
const ease = (value: number) => unit(value) * unit(value) * (3 - 2 * unit(value));

export function overlayLook(phase: WalkPhase, seconds: number, reducedMotion: boolean) {
  const s = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
  // lift: hidden to in view. grow: small to full height. shake: -1 to 1.
  const look = { lift: 0, grow: 0, photo: 0, glow: 0, shake: 0, buzzing: false, black: 0, words: 0 };
  if (phase === 'buzz') {
    const start = BUZZES.find((at) => s >= at && s < at + BUZZ_LENGTH);
    look.lift = ease((s - RISE_AT) / RISE);
    look.buzzing = start !== undefined;
    look.glow = s < BUZZES[0] || s >= BUZZ_SECONDS ? 0 : 0.55 + 0.45 * Math.cos(((s - BUZZES[0]) / (BUZZES[1] - BUZZES[0])) * Math.PI * 2);
    if (start !== undefined && !reducedMotion) look.shake = Math.sin((s - start) * Math.PI * 44) * Math.sin(((s - start) / BUZZ_LENGTH) * Math.PI);
  } else if (phase === 'group') {
    look.lift = ease((GROUP_SECONDS - s) / LOWER);
    look.grow = ease(s / GROW);
    look.photo = unit(s / WAKE);
  } else if (phase === 'dark') {
    look.black = unit(s / DARK_SECONDS);
  } else if (phase === 'words' || phase === 'done') {
    look.black = 1;
    if (phase === 'words') look.words = ease(Math.min(s / 1.4, (WORDS_SECONDS - s) / 1.2));
  }
  return look;
}

const ROOT = 'position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:5';
const HOLDER =
  'position:absolute;container-type:size;display:flex;align-items:center;justify-content:center;top:max(2.5vh,env(safe-area-inset-top));bottom:max(2.5vh,env(safe-area-inset-bottom));left:max(2vw,env(safe-area-inset-left));right:max(2vw,env(safe-area-inset-right))';
const PHONE =
  'position:relative;flex:none;box-sizing:border-box;width:min(100cqw,210cqh);height:100cqh;padding:2.2cqh 2.6cqh;border-radius:9cqh;background:linear-gradient(150deg,#3a3c41,#121316 22%,#0b0c0e 80%,#2c2e33);border:1px solid #6b6e75;box-shadow:0 0 0 0.5cqh #15161a,0 3cqh 8cqh rgba(0,0,0,.55)';
const SCREEN = 'position:relative;width:100%;height:100%;overflow:hidden;border-radius:6.8cqh;background:#05060a';
const CANVAS = 'position:absolute;inset:0;width:100%;height:100%';
const GLOW = 'position:absolute;inset:0;background:radial-gradient(60% 55% at 50% 38%,rgba(126,160,255,.55),rgba(60,80,160,.16) 55%,transparent 75%)';
const NOTE = 'position:absolute;left:28%;right:28%;top:26%;height:17%;border-radius:4cqh;background:rgba(235,240,255,.9);box-shadow:0 0 6cqh rgba(150,180,255,.8)';
const BAR = 'position:absolute;left:5%;height:13%;border-radius:2cqh;background:#6d7590';
const BLACK = 'position:absolute;inset:0;background:#000';
const WORDS =
  'position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:0 6vw;text-align:center;color:#fff;font:500 clamp(24px,5vw,56px)/1.3 "Rubik Variable",system-ui,sans-serif;letter-spacing:.02em';

export function createWalkOverlay(
  parent: HTMLElement,
  options: { reducedMotion?: boolean } = {},
): { setGroup(picture: { image: CanvasImageSource; width: number; height: number } | null): void; update(phase: WalkPhase, seconds: number): void; dispose(): void } {
  const reduced = options.reducedMotion ?? false;
  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, css: string, ...children: HTMLElement[]) => {
    const element = document.createElement(tag);
    element.style.cssText = css;
    element.append(...children);
    return element;
  };
  const canvas = make('canvas', CANVAS);
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'The group photo');
  // A notification with no words and no app: a lit card with two bars.
  const note = make('div', NOTE, make('div', `${BAR};width:46%;top:24%`), make('div', `${BAR};width:78%;top:58%`));
  const glow = make('div', GLOW);
  const phone = make('div', PHONE, make('div', SCREEN, canvas, glow, note));
  const holder = make('div', HOLDER, phone);
  const black = make('div', BLACK);
  const words = make('div', WORDS);
  words.setAttribute('role', 'status');
  const root = make('div', ROOT, holder, black, words);
  parent.append(root);

  let group: { image: CanvasImageSource; width: number; height: number } | null = null;
  let drawn = '';
  const small = document.createElement('canvas');

  function paint(): void {
    const ratio = Math.min(2, typeof devicePixelRatio === 'number' ? devicePixelRatio : 1);
    const width = Math.round(canvas.clientWidth * ratio);
    const height = Math.round(canvas.clientHeight * ratio);
    if (!width || !height || drawn === `${width}x${height}`) return;
    drawn = `${width}x${height}`;
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context || !group) return;
    const fitted = (w: number, h: number, pick: (a: number, b: number) => number) => {
      const scale = pick(w / group!.width, h / group!.height);
      const [dw, dh] = [group!.width * scale, group!.height * scale];
      return [(w - dw) / 2, (h - dh) / 2, dw, dh] as const;
    };
    // A blur that every Safari has: down to a few pixels and up again.
    small.width = 40;
    small.height = Math.max(1, Math.round((40 * height) / width));
    const tiny = small.getContext('2d');
    if (tiny) {
      tiny.drawImage(group.image, ...fitted(small.width, small.height, Math.max));
      context.drawImage(small, 0, 0, width, height);
      context.fillStyle = 'rgba(0,0,0,.5)';
      context.fillRect(0, 0, width, height);
    }
    context.drawImage(group.image, ...fitted(width, height, Math.min));
  }

  function update(phase: WalkPhase, seconds: number): void {
    const look = overlayLook(phase, seconds, reduced);
    holder.style.visibility = look.lift > 0 ? 'visible' : 'hidden';
    // Small, it sits in the lower part of the screen; grown, it fills it.
    const scale = 0.5 + 0.5 * look.grow;
    const down = (1 - look.lift) * 110 + (1 - look.grow) * 22;
    phone.style.transform = `translate(${(look.shake * 6).toFixed(2)}px,${down.toFixed(2)}%) rotate(${(-1.2 + look.shake * 1.4).toFixed(2)}deg) scale(${scale.toFixed(3)})`;
    const lit = phase === 'buzz' ? look.glow : 0;
    glow.style.opacity = String(lit);
    note.style.opacity = String(lit);
    canvas.style.opacity = String(look.photo);
    black.style.opacity = String(look.black);
    words.style.opacity = String(look.words);
    const said = phase === 'words' ? LAST_WORDS : '';
    if (words.textContent !== said) words.textContent = said;
    if (phase === 'group') paint();
  }

  update('street', 0);

  return {
    setGroup(picture) {
      group = picture;
      drawn = '';
    },
    update,
    dispose() {
      root.remove();
      small.width = small.height = canvas.width = canvas.height = 0;
      group = null;
    },
  };
}
