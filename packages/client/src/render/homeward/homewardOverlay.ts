import { CHARACTER_IDS, CHARACTER_NAMES, CHAT_MAX_LENGTH, EMOTES, PLAYER_COLOURS, type CharacterId, type Emote } from '@lodgy/shared';
import { beatIndex, type BeatPress } from '../../../../shared/src/story/beat';
import { BEAT_WINDOW } from '../../../../shared/src/story/constants';
import { EMOTE_LABELS } from '../../ui/emoteWheel';
import {
  LAST_PHRASES, LUIZ_THINGS, METRO_DOORS_SECONDS, TAXI_LINE, TURBULENCE_BEATS, TURBULENCE_LEAD, TURBULENCE_PERIOD, cardLine,
  type FlightView, type LastWord, type LuizThing, type MetroView, type WeekCard,
} from './shared';

// What is written over the flight and over Line 14.

export interface HomewardOverlay {
  flight(view: FlightView, seconds: number): void;
  metro(view: MetroView, card: WeekCard | null): void;
  hit(result: 'good' | 'miss'): void;
  // A strip of speech, shown for a few seconds.
  say(text: string): void;
  white(amount: number): void;
  hide(): void;
  dispose(): void;
}

export interface HomewardOverlayOptions {
  me: CharacterId;
  onBeat(press: BeatPress): void;
  onLeave(): void;
  onLastWord(word: LastWord): void;
}

const RING_WIDE = 0.8;
const FADE_IN_SECONDS = 0.9;
const FADE_OUT_SECONDS = 0.7;
const TAXI_SECONDS = 6;
const SAY_SECONDS = 6;
const HIT_SECONDS = 0.3;

const beatTime = (beat: number) => TURBULENCE_LEAD + beat * TURBULENCE_PERIOD;
const clamp = (v: number) => Math.min(1, Math.max(0, v));

// The ring at `t` s into the turbulence: the beat it closes on (null once all have passed), its size, and whether a press counts.
export function ringAt(t: number): { beat: number | null; scale: number; open: boolean } {
  const beat = Math.max(0, Math.ceil((t - BEAT_WINDOW - TURBULENCE_LEAD) / TURBULENCE_PERIOD - 1e-9));
  if (beat >= TURBULENCE_BEATS) return { beat: null, scale: 1, open: false };
  const until = beatTime(beat) - t;
  return { beat, scale: 1 + clamp(until / TURBULENCE_PERIOD) * RING_WIDE, open: Math.abs(until) <= BEAT_WINDOW + 1e-9 };
}

export function pressAt(t: number): BeatPress | null {
  const beat = beatIndex(TURBULENCE_LEAD, TURBULENCE_PERIOD, t);
  return beat === null || beat >= TURBULENCE_BEATS ? null : { beat, off: Math.round((t - beatTime(beat)) * 1000) / 1000 };
}

const HOLD: Readonly<Record<LuizThing, string>> = { water: 'Water!', blanket: 'Blanket!', bag: 'Bag!' };
export const holdLabel = (thing: LuizThing): string => HOLD[thing];

export const captionOpacity = (through: number, each: number): number =>
  Math.min(clamp((through * each) / FADE_IN_SECONDS), clamp(((1 - through) * each) / FADE_OUT_SECONDS));

const EMOTE_LINES: Readonly<Record<Emote, string>> = { sixSeven: 'says 6-7', dab: 'does one last dab', wave: 'waves goodbye', dance: 'dances' };
export const emoteLine = (name: string, emote: Emote): string => `${name} ${EMOTE_LINES[emote]}.`;
export const wordLine = (name: string, word: LastWord): string => (word.kind === 'emote' ? emoteLine(name, word.emote) : `${name}: “${word.text}”`);

export const taxiShown = (view: Pick<MetroView, 'taxi' | 'phase' | 'stopsDone' | 't'>): boolean =>
  view.taxi && view.phase === 'ride' && view.stopsDone === 0 && view.t < TAXI_SECONDS;

const CSS = `
.hw{position:absolute;inset:0;z-index:5;pointer-events:none;overflow:hidden;font-family:var(--font-text,"Inter Variable",system-ui,sans-serif);color:#fff;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;
--sl:env(safe-area-inset-left,0px);--sr:env(safe-area-inset-right,0px);--st:env(safe-area-inset-top,0px);--sb:env(safe-area-inset-bottom,0px);--glow:var(--hud,#ffb84a);--dark:var(--glass-strong,rgba(20,16,12,.82))}
.hw [hidden]{display:none!important}
.hw button,.hw input{font-family:inherit;pointer-events:auto}
.hw button{touch-action:manipulation;-webkit-tap-highlight-color:transparent;cursor:pointer;box-sizing:border-box;min-width:44px;min-height:44px}
.hw button:focus-visible,.hw input:focus-visible{outline:3px solid var(--glow);outline-offset:3px}
.hw-beat{position:absolute;left:calc(50% - 60px);bottom:calc(30px + var(--sb));width:120px;height:120px;border-radius:50%;border:3px solid rgba(255,255,255,.75);background:var(--dark);color:#fff;font:700 21px/1.1 var(--font-display,"Rubik Variable",system-ui,sans-serif);padding:0;display:grid;place-content:center;justify-items:center;gap:4px;touch-action:none}
.hw-beat i{position:absolute;inset:-3px;border:5px solid var(--glow);border-radius:50%;pointer-events:none;will-change:transform}
.hw-beat kbd{font:600 11px/1 ui-monospace,Menlo,monospace;border:1px solid rgba(255,255,255,.6);border-radius:4px;padding:2px 6px;opacity:.8}
.hw-beat.open{border-color:var(--glass-good,#7ee28a)}.hw-beat.open i{border-color:var(--glass-good,#7ee28a)}
.hw-beat.good{background:#1f7a45}.hw-beat.miss{background:#8f3827}
.hw-result{position:absolute;left:-30px;right:-30px;bottom:calc(100% + 56px);text-align:center;font:700 20px/1 var(--font-display,"Rubik Variable",system-ui,sans-serif);text-shadow:0 2px 6px #000;opacity:0}
.hw-result.on{opacity:1}
@media (pointer:coarse),(max-height:480px){.hw-beat{left:auto;right:calc(46px + var(--sr));bottom:calc(46px + var(--sb));width:112px;height:112px}.hw-beat kbd{display:none}}
.hw-caption{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(14px + var(--sb));width:min(760px,calc(100% - 32px - var(--sl) - var(--sr)));text-align:center}
.hw-caption p{margin:0 0 10px;font:600 clamp(20px,3.6vh,30px)/1.3 var(--font-display,"Rubik Variable",system-ui,sans-serif);color:#fff4df;text-shadow:0 1px 3px #000,0 0 14px rgba(0,0,0,.85);text-wrap:balance}
.hw-dots{display:flex;justify-content:center;gap:7px}
.hw-dots i{width:7px;height:7px;border-radius:50%;background:#fff;opacity:.35;box-shadow:0 0 4px #000}
.hw-dots i.on{opacity:1;transform:scale(1.35)}
.hw-top{position:absolute;top:calc(10px + var(--st));left:50%;transform:translateX(-50%);width:min(440px,calc(100% - 24px - var(--sl) - var(--sr)));display:flex;flex-direction:column;align-items:center;gap:8px}
.hw-strip{box-sizing:border-box;max-width:100%;background:rgba(255,246,228,.96);color:#2a1d14;border-radius:14px;padding:8px 16px;font-size:16px;line-height:1.35;text-align:center;overflow-wrap:anywhere;box-shadow:0 3px 12px rgba(0,0,0,.3)}
.hw-card{box-sizing:border-box;width:100%;background:var(--dark);border-radius:14px;border-top:4px solid var(--who);padding:8px 16px 10px;text-align:center;box-shadow:0 3px 14px rgba(0,0,0,.35)}
.hw-name{display:flex;align-items:center;justify-content:center;gap:8px;font:700 14px/1.2 var(--font-display,"Rubik Variable",system-ui,sans-serif);color:var(--who)}
.hw-name i{width:11px;height:11px;border-radius:50%;background:var(--who)}
.hw-card h2{margin:4px 0 2px;font:700 22px/1.2 var(--font-display,"Rubik Variable",system-ui,sans-serif);text-wrap:balance}
.hw-number{font-size:15px;color:#f3e3cc}
.hw-time{display:flex;align-items:center;gap:10px;margin-top:8px}
.hw-time b{font:700 15px/1 var(--font-display,"Rubik Variable",system-ui,sans-serif);min-width:3.2ch;font-variant-numeric:tabular-nums}
.hw-time span{flex:1;height:6px;border-radius:3px;background:rgba(255,255,255,.2);overflow:hidden}
.hw-time i{display:block;height:100%;background:var(--who);transform-origin:left}
.hw-mine{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(10px + var(--sb));box-sizing:border-box;width:min(620px,calc(100% - 24px - var(--sl) - var(--sr)));display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px 12px;background:var(--dark);border-radius:16px;border-top:4px solid var(--who);padding:10px 12px;pointer-events:auto}
.hw-mine button{border:2px solid rgba(255,255,255,.4);border-radius:10px;background:rgba(255,255,255,.1);color:#fff;font-weight:600;font-size:15px;padding:4px 10px}
.hw-mine button.on{border-color:var(--glow);background:rgba(255,184,74,.28)}
.hw-ways{display:flex;flex-direction:column;gap:8px;min-width:0}
.hw-mine .hw-phrase{font-weight:500;line-height:1.3;text-align:left}
.hw-row{display:flex;gap:6px}
.hw-row button{flex:1}
.hw-row input{flex:1;min-width:0;min-height:44px;box-sizing:border-box;border-radius:10px;border:2px solid rgba(255,255,255,.4);background:#fff8ea;color:#1d1a17;font-size:16px;padding:6px 10px;-webkit-user-select:text;user-select:text}
.hw-row form{display:contents}
.hw-row form button{flex:0 0 auto}
.hw-mine .hw-off{grid-column:2;grid-row:1;align-self:stretch;width:124px;background:var(--glow);border-color:var(--glow);color:#1c1712;font:700 22px/1.15 var(--font-display,"Rubik Variable",system-ui,sans-serif)}
.hw-off small{display:block;font:600 12px/1.6 var(--font-text,system-ui,sans-serif)}
@media (max-height:480px){.hw-top{top:calc(6px + var(--st));gap:5px;width:min(400px,calc(100% - 24px - var(--sl) - var(--sr)))}.hw-card{padding:5px 14px 7px}.hw-card h2{font-size:18px;margin:2px 0 0}.hw-number{font-size:13px}.hw-time{margin-top:5px}.hw-strip{font-size:14px;padding:5px 12px}.hw-mine{padding:7px 10px;gap:6px 10px;bottom:calc(6px + var(--sb))}.hw-ways{gap:6px}.hw-mine .hw-phrase{font-size:14px}}
@media (max-width:600px){.hw-mine{grid-template-columns:minmax(0,1fr)}.hw-mine .hw-off{grid-column:1;grid-row:auto;width:auto;min-height:52px}.hw-row{flex-wrap:wrap}}
.hw-white{position:absolute;inset:0;background:#fff;opacity:0}
`;

const HTML = `
<div class="hw-caption" hidden><p></p><div class="hw-dots" aria-hidden="true"></div></div>
<div class="hw-top"><div class="hw-card" hidden><div class="hw-name"><i></i><span></span></div><h2></h2><div class="hw-number"></div><div class="hw-time"><span><i></i></span><b></b></div></div>
<div class="hw-strip hw-word" role="status" hidden></div><div class="hw-strip hw-said" role="status" hidden></div><div class="hw-strip hw-taxi" hidden></div></div>
<button type="button" class="hw-beat" hidden><i></i><span></span><kbd>Space</kbd><em class="hw-result" style="font-style:normal" aria-live="polite"></em></button>
<div class="hw-mine" role="group" aria-label="Your last word" hidden><div class="hw-ways"><button type="button" class="hw-phrase"></button><div class="hw-row hw-emotes"></div><div class="hw-row"><form><input type="text" aria-label="Your last words" placeholder="Say something" autocomplete="off" enterkeyhint="send"><button type="submit">Say</button></form></div></div><button type="button" class="hw-off">Get off<small>the train</small></button></div>
<div class="hw-white"></div>`;

export function createHomewardOverlay(parent: HTMLElement, options: HomewardOverlayOptions): HomewardOverlay {
  const doc = parent.ownerDocument;
  const style = doc.createElement('style');
  style.textContent = CSS;
  const root = doc.createElement('div');
  root.className = 'hw';
  root.innerHTML = HTML;
  root.prepend(style);
  parent.append(root);
  const find = <T extends HTMLElement = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const caption = find('.hw-caption');
  const captionText = find('.hw-caption p');
  const dots = find('.hw-dots');
  const beat = find<HTMLButtonElement>('.hw-beat');
  const ring = find('.hw-beat i');
  const beatText = find('.hw-beat span');
  const result = find('.hw-result');
  const card = find('.hw-card');
  const cardName = find('.hw-name span');
  const cardTitle = find('.hw-card h2');
  const cardNumber = find('.hw-number');
  const time = find('.hw-time');
  const timeBar = find('.hw-time i');
  const timeText = find('.hw-time b');
  const word = find('.hw-word');
  const said = find('.hw-said');
  const taxi = find('.hw-taxi');
  const mine = find('.hw-mine');
  const emotes = find('.hw-emotes');
  const form = find<HTMLFormElement>('form');
  const input = find<HTMLInputElement>('input');
  const veil = find('.hw-white');

  input.maxLength = CHAT_MAX_LENGTH;
  taxi.textContent = TAXI_LINE;
  mine.style.setProperty('--who', PLAYER_COLOURS[CHARACTER_IDS.indexOf(options.me)]!);
  find('.hw-phrase').textContent = `“${LAST_PHRASES[options.me]}”`;
  find('.hw-phrase').addEventListener('click', () => options.onLastWord({ kind: 'phrase', text: LAST_PHRASES[options.me] }));
  for (const emote of EMOTES) {
    const button = doc.createElement('button');
    button.type = 'button';
    button.textContent = EMOTE_LABELS[emote];
    button.dataset.emote = emote;
    button.addEventListener('click', () => options.onLastWord({ kind: 'emote', emote }));
    emotes.append(button);
  }
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const text = input.value.trim();
    if (text) options.onLastWord({ kind: 'chat', text });
    input.value = '';
    input.blur();
  });
  find('.hw-off').addEventListener('click', () => options.onLeave());

  const written = new Map<HTMLElement, string>();
  const text = (element: HTMLElement, value: string) => {
    if (element.textContent !== value) element.textContent = value;
  };
  const show = (element: HTMLElement, on: boolean) => {
    if (element.hidden === on) element.hidden = !on;
  };
  const styled = (element: HTMLElement, key: 'transform' | 'opacity', value: string) => {
    const id = `${key}:${value}`;
    if (written.get(element) === id) return;
    written.set(element, id);
    element.style[key] = value;
  };

  // The turbulence's clock at the last frame, and when that frame was, so that a press is timed on this device.
  let turbulence: { t: number; at: number } | null = null;
  let spent = -1;
  let hitTimer: ReturnType<typeof setTimeout> | undefined;
  let sayTimer: ReturnType<typeof setTimeout> | undefined;

  const hit = (kind: 'good' | 'miss') => {
    beat.classList.toggle('good', kind === 'good');
    beat.classList.toggle('miss', kind === 'miss');
    text(result, kind === 'good' ? 'Held!' : 'Missed');
    result.classList.add('on');
    clearTimeout(hitTimer);
    hitTimer = setTimeout(() => {
      beat.classList.remove('good', 'miss');
      result.classList.remove('on');
    }, HIT_SECONDS * 1000);
  };
  const press = () => {
    if (!turbulence || beat.hidden) return;
    const made = pressAt(turbulence.t + (performance.now() - turbulence.at) / 1000);
    if (!made) return hit('miss');
    if (made.beat === spent) return;
    spent = made.beat;
    options.onBeat(made);
  };
  beat.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    press();
  });
  // A pointer has already been counted above; this is Enter on the focused button.
  beat.addEventListener('click', (event) => {
    if (event.detail === 0) press();
  });
  const key = (event: KeyboardEvent) => {
    if (event.code !== 'Space' || beat.hidden || event.target === input) return;
    event.preventDefault();
    if (event.type === 'keydown' && !event.repeat) press();
  };
  doc.defaultView?.addEventListener('keydown', key);
  doc.defaultView?.addEventListener('keyup', key);

  const flightOff = () => {
    turbulence = null;
    show(beat, false);
    show(caption, false);
  };
  const metroOff = () => {
    for (const element of [card, word, taxi, mine]) show(element, false);
  };

  return {
    flight(view) {
      metroOff();
      const rough = view.part === 'turbulence' && !view.done;
      const shape = rough ? ringAt(view.t) : null;
      turbulence = rough ? { t: view.t, at: performance.now() } : null;
      show(beat, shape?.beat != null);
      if (shape?.beat != null) {
        text(beatText, holdLabel(LUIZ_THINGS[shape.beat % LUIZ_THINGS.length]!));
        styled(ring, 'transform', `scale(${shape.scale.toFixed(2)})`);
        styled(ring, 'opacity', shape.scale > 1.79 && view.t < TURBULENCE_LEAD - TURBULENCE_PERIOD ? '0.35' : '1');
        beat.classList.toggle('open', shape.open);
      }
      const picture = view.part === 'lookback' && !view.done && view.picture !== null ? view.pictures[view.picture] : undefined;
      show(caption, picture !== undefined);
      if (!picture) return;
      text(captionText, picture.caption);
      styled(captionText, 'opacity', captionOpacity(view.through, (view.t + view.left) / view.pictures.length).toFixed(2));
      while (dots.childElementCount > view.pictures.length) dots.lastElementChild!.remove();
      while (dots.childElementCount < view.pictures.length) dots.append(doc.createElement('i'));
      Array.from(dots.children).forEach((dot, i) => dot.classList.toggle('on', i === view.picture));
    },
    metro(view, held) {
      flightOff();
      show(taxi, taxiShown(view));
      const current = view.phase === 'open' || view.phase === 'walking' || view.phase === 'closing' ? view.current : null;
      const shown = current !== null && held !== null && held.friend === current;
      show(card, shown);
      if (shown) {
        card.style.setProperty('--who', PLAYER_COLOURS[CHARACTER_IDS.indexOf(current)]!);
        text(cardName, current === options.me ? `${CHARACTER_NAMES[current]} (you)` : CHARACTER_NAMES[current]);
        text(cardTitle, held.title);
        text(cardNumber, cardLine(held));
        show(time, view.phase === 'open');
        text(timeText, `${Math.ceil(view.left)} s`);
        styled(timeBar, 'transform', `scaleX(${clamp(view.left / METRO_DOORS_SECONDS).toFixed(2)})`);
      }
      const last = current !== null ? view.lastWord : null;
      show(word, last !== null);
      if (last) text(word, wordLine(CHARACTER_NAMES[current!], last));
      const myTurn = view.phase === 'open' && view.current === options.me;
      if (!myTurn && !mine.hidden) input.blur();
      show(mine, myTurn);
      if (!myTurn) input.value = '';
      for (const button of emotes.children) button.classList.toggle('on', myTurn && view.lastWord?.kind === 'emote' && view.lastWord.emote === (button as HTMLElement).dataset.emote);
    },
    hit,
    say(line) {
      text(said, line);
      show(said, true);
      clearTimeout(sayTimer);
      sayTimer = setTimeout(() => show(said, false), SAY_SECONDS * 1000);
    },
    white(amount) {
      styled(veil, 'opacity', clamp(amount).toFixed(2));
    },
    hide() {
      flightOff();
      metroOff();
      clearTimeout(sayTimer);
      show(said, false);
      input.value = '';
      spent = -1;
      styled(veil, 'opacity', '0.00');
    },
    dispose() {
      clearTimeout(hitTimer);
      clearTimeout(sayTimer);
      doc.defaultView?.removeEventListener('keydown', key);
      doc.defaultView?.removeEventListener('keyup', key);
      root.remove();
    },
  };
}
