import { INTERPOLATION_DELAY, type CharacterId, type Emote, type InputFields } from '@lodgy/shared';
import type * as THREE from 'three';
import { createViewBuffer } from './buffer';
import { STORY_TOAST_SECONDS } from '../ui/hud/eventToast';
import { createArrowKeys, sideFields, type SidePressed } from './input';
import { createOwnedPress } from '../ui/ownedPress';

// A stage seen from the side, as the client runs it: the place draws itself, this feeds it views and reads the controls.

export interface SideControls {
  jump: boolean;
  crouch: boolean;
  // What the third button says, or null to leave it out.
  use: string | null;
  // Luiz's button for complaining.
  moan?: boolean;
}

export interface SideShown {
  controls: SideControls;
  // The keys, on a computer.
  hint: string;
  // The words that close the stage, or null while it goes on.
  end: string | null;
}

export interface SidePlace<V> {
  scene: THREE.Scene;
  camera: THREE.Camera;
  // The renderer's, 1 when absent.
  exposure?: number;
  // Fetches its files and builds; never rejects.
  load(): Promise<void>;
  blend(a: V, b: V, t: number): V;
  // The own friend's input as sent, and what the server then answered: moving him ahead of the views.
  record(seq: number, input: InputFields): void;
  correct(view: V, ackSeq: number): void;
  // The world stands still: nothing is moved ahead until the next answer.
  pause(): void;
  ahead(view: V, dt: number, alpha: number): V;
  // The view as it should be drawn now.
  draw(view: V, seconds: number, now: number, aspect: number): SideShown;
  // What happened on the server, as it arrives.
  happened(effects: readonly unknown[]): void;
  say(id: CharacterId, text: string): void;
  emote(id: CharacterId, emote: Emote): void;
  // The place's own buttons, added to what is sent.
  // The friends who are no longer here, for the faces.
  off?(): readonly CharacterId[];
  amend?(fields: InputFields): InputFields;
  // Another stage is waiting: true once the picture may go. Without it, at once.
  leave?(): boolean;
  // Nobody is left to see or to talk to.
  alone?(): boolean;
  dispose(): void;
}

export interface SideStageOptions<V> {
  doc: Document;
  // Where the keys are heard.
  keys: EventTarget;
  // The place draws its own words into this.
  parent: HTMLElement;
  place: SidePlace<V>;
  touch: boolean;
  // Called once, when the place is built and drawn.
  ready(): void;
  complain(): void;
  // The colour shown until the place is drawn.
  cover?: string;
}

export interface SideStage<V> {
  readonly scene: THREE.Scene;
  readonly camera: THREE.Camera;
  readonly exposure: number;
  push(view: V, ackSeq: number, effects: readonly unknown[], now: number): void;
  // The input to send for what the keys, the stick and the buttons say now.
  fields(read: InputFields, frozen: boolean): InputFields;
  record(seq: number, fields: InputFields): void;
  pause(): void;
  frame(seconds: number, now: number, alpha: number, aspect: number): void;
  say(id: CharacterId, text: string): void;
  emote(id: CharacterId, emote: Emote): void;
  leave(): boolean;
  alone(): boolean;
  off(): readonly CharacterId[];
  // A line from the server to everyone, on the clock `frame` is given.
  toast(text: string, now: number): void;
  dispose(): void;
}

// What stays of the usual screen: the friends' faces, the chat and the menu.
const STYLE = `
body.side-stage #touch-actions, body.side-stage #touch-slots, body.side-stage #touch-view, body.side-stage #story-needs, body.side-stage #story-goals-btn, body.side-stage #story-phone-btn, body.side-stage #story-complain-btn, body.side-stage #saturday-ui, body.side-stage #hud > :not(#hud-team):not(style) { display: none !important; }
body.side-stage #hud-team .centre { visibility: hidden; }
#side-cover { transition: opacity 0.4s, visibility 0s 0.4s; }
#side-cover.gone { opacity: 0; visibility: hidden; }
@media (prefers-reduced-motion: reduce) { #side-cover { transition: none; } #side-cover.gone { transition: none; } }
#side-ui { position: fixed; inset: 0; z-index: 9; pointer-events: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; color: var(--on-glass); font: 600 14px/1.2 var(--font-text); }
#side-ui [hidden] { display: none; }
body.side-quiet #touch-menu { visibility: hidden; }
body.side-alone #side-toast, body.side-stage:has(.hw-mine:not([hidden])) #side-toast, body.side-alone #hud-team, body.side-alone #touch-chat, body.side-alone #touch-emote, body.side-alone #chat-toasts, body.side-alone #chat-panel { display: none !important; }
#side-cover { position: absolute; inset: 0; display: grid; place-items: center; background: #f3dcc0; color: #2a1d14; font: 700 clamp(20px, 3vw, 28px)/1.3 var(--font-display); }
/* One row in the corner: the lane's floor is drawn above it. */
#side-buttons { position: absolute; right: calc(12px + var(--safe-right)); bottom: calc(8px + var(--safe-bottom)); display: flex; gap: 10px; }
#side-buttons button { width: 64px; height: 64px; pointer-events: auto; touch-action: none; -webkit-tap-highlight-color: transparent; border-radius: 50%; border: 2px solid var(--glass-line-strong); background: var(--glass-strong); color: var(--on-glass); font: inherit; font-size: 15px; padding: 0; text-shadow: var(--glass-text-shadow); }
#side-buttons button.long { font-size: 12.5px; }
#side-buttons button.down { background: var(--glass-press); }
#side-hint { position: absolute; left: calc(12px + var(--safe-left)); bottom: calc(8px + var(--safe-bottom)); padding: 5px 10px; border-radius: 9px; background: var(--glass); font-weight: 500; font-size: 13px; text-shadow: var(--glass-text-shadow); }
/* On a phone the clock and the stomach stand in the left corner, under nothing. */
body.side-touch .lane-top { top: calc(8px + var(--safe-top)); left: calc(8px + var(--safe-left)); transform: none; flex-direction: column; gap: 6px; }
body.side-touch .lane-stomach { min-width: 128px; }
body.side-touch .lane-say { top: calc(var(--lane-below, 0px) + 8px); max-width: calc(100vw - 2 * (166px + var(--safe-left))); }
body.side-touch .lane-tilt { width: min(240px, 36vw); }
/* Between the faces and the emote, chat and menu buttons. */
body.side-touch .hw-top { width: min(400px, calc(100% - 320px)); }
/* Line 14's card takes the faces' place, and one's own last word stands where the chat's lines show. */
body.side-stage:has(.hw-card:not([hidden])) #hud-team { visibility: hidden; }
body.side-stage:has(.hw-mine:not([hidden])) #chat-toasts { display: none !important; }
/* Clear of the buttons under them. */
body.side-touch .lane-arrow { margin-top: -30px; }
/* What the server tells everyone: at the bottom, clear of the clock and the stomach, between the hint and the buttons. */
#side-toast { position: absolute; left: 50%; bottom: calc(8px + var(--safe-bottom)); transform: translateX(-50%); width: max-content; max-width: calc(100vw - 2 * (236px + var(--safe-right))); padding: 7px 14px; border-radius: 10px; background: var(--glass-strong); text-align: center; text-shadow: var(--glass-text-shadow); }
#side-end { position: absolute; left: 50%; top: 45%; transform: translate(-50%, -50%); padding: 16px 30px; border-radius: 16px; border: 2px solid var(--glass-accent); background: var(--glass-strong); font: 700 clamp(20px, 3.4vw, 32px)/1.25 var(--font-display); text-align: center; width: max-content; max-width: calc(100vw - 32px); text-shadow: var(--glass-text-shadow); }
`;

export function createSideStage<V>({ doc, keys, parent, place, touch, ready, complain, cover: colour }: SideStageOptions<V>): SideStage<V> {
  const root = doc.createElement('div');
  root.id = 'side-ui';
  const style = doc.createElement('style');
  style.textContent = STYLE;
  const words = doc.createElement('div');
  const cover = doc.createElement('div');
  cover.id = 'side-cover';
  cover.setAttribute('role', 'status');
  cover.textContent = 'Loading…';
  if (colour) {
    cover.style.background = colour;
    // Words on the cover stay readable on the white one and the dark ones.
    cover.style.color = colour === '#fff' ? '#2b2017' : '#fff4df';
  }
  const hint = doc.createElement('div');
  hint.id = 'side-hint';
  const end = doc.createElement('div');
  end.id = 'side-end';
  end.setAttribute('role', 'status');
  end.hidden = true;
  const toast = doc.createElement('div');
  toast.id = 'side-toast';
  toast.setAttribute('role', 'status');
  toast.hidden = true;
  let toastUntil = 0;
  const buttons = doc.createElement('div');
  buttons.id = 'side-buttons';
  buttons.hidden = !touch;

  const pressed: SidePressed = { jump: false, crouch: false, use: false };
  // A tap shorter than a tick still counts.
  const tapped: SidePressed = { jump: false, crouch: false, use: false };
  const releases: (() => void)[] = [];
  const button = (name: keyof SidePressed, label: string) => {
    const element = doc.createElement('button');
    element.type = 'button';
    element.id = `side-${name}`;
    element.textContent = label;
    const owned = createOwnedPress();
    const set = (down: boolean) => {
      pressed[name] = down;
      if (down) tapped[name] = true;
      element.classList.toggle('down', down);
    };
    const release = () => {
      if (owned.cancel()) set(false);
    };
    releases.push(release);
    element.addEventListener('touchstart', (event) => {
      event.preventDefault();
      const first = event.changedTouches[0];
      if (first && owned.start(first.identifier)) set(true);
    }, { passive: false });
    element.addEventListener('touchend', (event) => {
      event.preventDefault();
      if (owned.end(Array.from(event.changedTouches, (t) => t.identifier))) set(false);
    }, { passive: false });
    element.addEventListener('touchcancel', release);
    buttons.append(element);
    return element;
  };
  const jump = button('jump', 'Jump');
  const crouch = button('crouch', 'Crouch');
  const use = button('use', 'Use');
  // Jump in the corner, under the thumb.
  buttons.append(use, crouch, jump);
  const moan = doc.createElement('button');
  moan.type = 'button';
  moan.id = 'side-moan';
  moan.textContent = 'Moan';
  moan.hidden = true;
  moan.addEventListener('touchstart', (event) => {
    event.preventDefault();
    complain();
  }, { passive: false });
  buttons.append(moan);
  const releaseAll = () => releases.forEach((release) => release());
  const onHidden = () => {
    if (doc.visibilityState === 'hidden') releaseAll();
  };
  doc.addEventListener('visibilitychange', onHidden);

  root.append(style, words, hint, buttons, toast, end, cover);
  parent.append(root);
  doc.body.classList.add('side-stage');
  doc.body.classList.toggle('side-touch', touch);

  const arrows = createArrowKeys(keys);
  const views = createViewBuffer<V>(place.blend, INTERPOLATION_DELAY);
  let loaded = false;
  let drawn = 0;
  let below = -1;
  let gone = false;
  void place.load().then(() => {
    loaded = true;
  });

  // The place's own words go under the friends' faces.
  const clearFaces = () => {
    const bottom = Math.round(doc.getElementById('hud-team')?.getBoundingClientRect().bottom ?? 0);
    if (bottom !== below) parent.style.setProperty('--lane-below', `${(below = bottom)}px`);
  };

  // The server's line stands above whatever a place has at the bottom.
  const liftToast = () => {
    let top = Infinity;
    for (const low of parent.querySelectorAll?.('[data-low]') ?? []) if (low.getClientRects().length > 0) top = Math.min(top, low.getBoundingClientRect().top);
    const lifted = top < Infinity;
    toast.style.bottom = lifted ? `${Math.round((doc.defaultView?.innerHeight ?? 0) - top + 8)}px` : '';
    toast.style.maxWidth = lifted ? 'min(520px, 90vw)' : '';
  };

  const show = (button: HTMLButtonElement, shown: boolean, index: number) => {
    button.hidden = !shown;
    if (!shown) releases[index]!();
  };

  return {
    exposure: place.exposure ?? 1,
    get scene() {
      return place.scene;
    },
    // A place may only have its camera once it is loaded.
    get camera() {
      return place.camera;
    },
    push(view, ackSeq, effects, now) {
      views.push(view, now);
      place.correct(view, ackSeq);
      place.happened(effects);
    },
    fields(read, frozen) {
      const held = { jump: pressed.jump || tapped.jump, crouch: pressed.crouch || tapped.crouch, use: pressed.use || tapped.use };
      tapped.jump = tapped.crouch = tapped.use = false;
      const fields = sideFields(read, arrows.axis(), held, frozen, touch);
      return frozen || !place.amend ? fields : place.amend(fields);
    },
    record: (seq, fields) => place.record(seq, fields),
    pause() {
      releaseAll();
      place.pause();
    },
    frame(seconds, now, alpha, aspect) {
      if (gone) return;
      // The server sends nothing until it hears that the place is loaded.
      if (loaded && drawn < 3 && ++drawn === 3) ready();
      toast.hidden = now >= toastUntil;
      const view = views.sample(now);
      if (!view) return;
      const shown = place.draw(place.ahead(view, seconds, alpha), seconds, now, aspect);
      clearFaces();
      show(jump, shown.controls.jump, 0);
      show(crouch, shown.controls.crouch, 1);
      show(use, shown.controls.use !== null, 2);
      if (shown.controls.use !== null && use.textContent !== shown.controls.use) use.textContent = shown.controls.use;
      use.classList.toggle('long', (shown.controls.use?.length ?? 0) > 6);
      buttons.classList.toggle('alone', !shown.controls.jump);
      hint.hidden = shown.hint === '' || shown.end !== null;
      if (hint.textContent !== shown.hint) hint.textContent = shown.hint;
      end.hidden = shown.end === null;
      if (shown.end !== null && end.textContent !== shown.end) end.textContent = shown.end;
      moan.hidden = shown.controls.moan !== true;
      if (toast.textContent === shown.end) toast.hidden = true;
      if (loaded) cover.classList.add('gone');
      if (!toast.hidden) liftToast();
    },
    say: (id, text) => place.say(id, text),
    toast(text, now) {
      toast.textContent = text;
      toastUntil = now + STORY_TOAST_SECONDS;
    },
    emote: (id, emote) => place.emote(id, emote),
    leave: () => place.leave?.() ?? true,
    alone: () => place.alone?.() ?? false,
    off: () => place.off?.() ?? [],
    dispose() {
      if (gone) return;
      gone = true;
      releaseAll();
      arrows.dispose();
      doc.removeEventListener('visibilitychange', onHidden);
      place.dispose();
      root.remove();
      doc.body.classList.remove('side-stage', 'side-touch');
    },
  };
}
