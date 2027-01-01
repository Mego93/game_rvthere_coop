import type { ItemKind } from '@lodgy/shared';
import { JOYSTICK_RADIUS } from '../input/touchConfig';
import type { TouchButtonName, TouchControls } from '../input/touch';
import { createOwnedPress } from './ownedPress';
import { labelWithIcon } from './touchIcons';
import type { TouchView } from './touchView';
import { changedFields } from './touchViewDiff';

export interface TouchUi {
  update(view: TouchView): void;
  setJoystick(state: { origin: { x: number; y: number }; point: { x: number; y: number } } | null): void;
  setVisible(visible: boolean): void;
  // The corner button that opens the run menu.
  onMenu(handler: () => void): void;
  // The button that opens the chat panel.
  onChat(handler: () => void): void;
  // The button that opens the emote wheel.
  onEmote(handler: () => void): void;
  // The button that switches between first and third person.
  onView(handler: () => void): void;
  // Shows a dot on the chat button while there are unread lines.
  setChatUnread(unread: boolean): void;
  // The fire button's label: "Shoot" in PrimeGolf, "Fire" otherwise.
  setFireLabel(label: string): void;
  setSlotsShown(shown: boolean): void;
}

const STYLE = `
#touch-ui { position: fixed; inset: 0; z-index: 10; pointer-events: none; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; font: 600 14px/1 var(--font-text); }
#touch-ui[hidden], #touch-ui [hidden] { display: none; }
#touch-ui button { pointer-events: auto; touch-action: none; -webkit-tap-highlight-color: transparent; color: var(--on-glass); background: var(--glass); border: 2px solid var(--glass-line-strong); border-radius: 50%; font: inherit; padding: 0; text-shadow: var(--glass-text-shadow); transition: background-color 0.12s var(--ease); }
#touch-ui button svg { display: block; width: 26px; height: 26px; margin: auto; }
#touch-ui #touch-menu svg, #touch-ui #touch-chat svg, #touch-ui #touch-emote svg, #touch-ui #touch-view svg { width: 22px; height: 22px; }
#touch-ui button.down { background: var(--glass-press); }
#touch-ui button.on { border-color: var(--glass-accent); box-shadow: 0 0 0 2px var(--glass-accent); }
/* Every button has its own cell, so that none moves when another comes or goes. */
#touch-actions { position: absolute; right: calc(12px + var(--safe-right)); bottom: calc(12px + var(--safe-bottom)); display: grid; grid-template-columns: repeat(2, 64px); grid-template-rows: repeat(4, 64px); gap: 10px; }
#touch-actions button { width: 64px; height: 64px; }
#touch-actions #touch-fire { width: 56px; height: 56px; justify-self: center; align-self: center; }
#touch-reel-out { grid-area: 1 / 1; }
#touch-reset { grid-area: 1 / 2; }
#touch-reel-in { grid-area: 2 / 1; }
#touch-use { grid-area: 2 / 2; }
#touch-sprint { grid-area: 3 / 1; }
#touch-interact { grid-area: 3 / 2; }
#touch-jump { grid-area: 4 / 1; }
#touch-fire { grid-area: 4 / 2; }
/* Four rows of 64 reach under Emote and Menu on a screen this short. */
@media (max-height: 360px) {
  #touch-actions { grid-template-columns: repeat(2, 56px); grid-template-rows: repeat(4, 56px); gap: 8px; }
  #touch-actions button { width: 56px; height: 56px; }
}
#touch-ui #touch-menu, #touch-ui #touch-chat, #touch-ui #touch-emote { position: absolute; top: calc(8px + var(--safe-top)); width: 44px; height: 44px; border-radius: 12px; font-size: 11px; }
#touch-menu { right: calc(12px + var(--safe-right)); }
#touch-chat { right: calc(12px + 52px + var(--safe-right)); }
#touch-emote { right: calc(12px + 2 * 52px + var(--safe-right)); }
/* Right of the middle: a thumb on the left half is the stick's. */
#touch-ui #touch-view { position: absolute; right: calc(12px + 148px + var(--safe-right)); top: calc(60px + var(--safe-top)); width: 44px; height: 44px; border-radius: 12px; font-size: 11px; }
#touch-slots { position: absolute; left: 50%; bottom: calc(12px + var(--safe-bottom)); transform: translateX(-50%); display: flex; gap: 8px; }
#touch-ui #touch-slots button { width: 56px; height: 56px; border-radius: 12px; font-size: 12px; }
#touch-slots button.selected { border-color: var(--glass-accent); box-shadow: 0 0 0 2px var(--glass-accent); }
#touch-joystick { position: absolute; border: 2px solid var(--glass-line-strong); border-radius: 50%; background: var(--glass-faint); pointer-events: none; }
#touch-joystick-knob { position: absolute; left: 50%; top: 50%; width: 44px; height: 44px; margin: -22px 0 0 -22px; border-radius: 50%; background: var(--glass-line-strong); }
#rotate-prompt { position: absolute; inset: 0; display: none; place-items: center; padding: 24px; text-align: center; font: 600 22px/1.3 var(--font-display); color: var(--on-glass); background: var(--teal); pointer-events: auto; touch-action: none; }
@media (orientation: portrait) { #rotate-prompt { display: grid; } }
@media (prefers-reduced-motion: reduce) { #touch-ui button { transition: none; } }
`;

const ITEM_LABELS: Record<ItemKind, string> = { jerrycan: 'Fuel', toolbox: 'Tools', healthKit: 'Heal', tajine: 'Tajine', treedent: 'Gum', fromageBlanc: 'Shield', kokeZero: 'Koke', ammo: 'Ammo', gun: 'Gun' };
const slotLabel = (kind: ItemKind | null) => (kind === null ? '' : (ITEM_LABELS[kind] ?? kind));

export function createTouchUi(root: HTMLElement): TouchUi & TouchControls & { dispose(): void } {
  let buttonHandler: (name: TouchButtonName, down: boolean) => void = () => {};
  let slotHandler: (slot: 0 | 1 | 2, down: boolean) => void = () => {};
  let cancelHandler: () => void = () => {};
  let menuHandler: () => void = () => {};
  let chatHandler: () => void = () => {};
  let emoteHandler: () => void = () => {};
  let viewHandler: () => void = () => {};
  const releases = new Set<() => void>();
  const releaseOf = new WeakMap<HTMLElement, () => void>();

  root.id = 'touch-ui';
  root.hidden = true;
  const style = document.createElement('style');
  style.textContent = STYLE;

  const press = (element: HTMLElement, onChange: (down: boolean) => void) => {
    const owned = createOwnedPress();
    const release = () => {
      if (!owned.cancel()) return;
      element.classList.remove('down');
      onChange(false);
    };
    releases.add(release);
    const swallow = (event: Event) => {
      event.preventDefault();
      event.stopPropagation();
    };
    element.addEventListener(
      'touchstart',
      (event) => {
        swallow(event);
        const first = (event as TouchEvent).changedTouches[0];
        if (!first || !owned.start(first.identifier)) return;
        element.classList.add('down');
        onChange(true);
      },
      { passive: false },
    );
    element.addEventListener(
      'touchend',
      (event) => {
        swallow(event);
        const ids = Array.from((event as TouchEvent).changedTouches, (touch) => touch.identifier);
        if (owned.end(ids)) {
          element.classList.remove('down');
          onChange(false);
        }
      },
      { passive: false },
    );
    element.addEventListener(
      'touchcancel',
      (event) => {
        swallow(event);
        // A system gesture took the touches; nothing may stay held.
        releaseAll();
        cancelHandler();
      },
      { passive: false },
    );
    return release;
  };

  // The Sprint toggle: a latched level the source reads; every release (cancel, hidden page, boarding, downed) turns it off.
  let sprintOn = false;
  const setSprint = (on: boolean) => {
    if (sprintOn === on) return;
    sprintOn = on;
    sprint.classList.toggle('on', on);
    sprint.setAttribute('aria-pressed', String(on));
    buttonHandler('sprint', on);
  };
  const releaseAll = () => {
    for (const release of releases) release();
    setSprint(false);
  };
  const make = (id: string, label: string, onChange: (down: boolean) => void) => {
    const element = document.createElement('button');
    element.type = 'button';
    element.id = id;
    labelWithIcon(element, label);
    releaseOf.set(element, press(element, onChange));
    return element;
  };

  const actions = document.createElement('div');
  actions.id = 'touch-actions';
  const interact = make('touch-interact', 'Act', (down) => buttonHandler('interact', down));
  const use = make('touch-use', 'Use', (down) => buttonHandler('use', down));
  const jump = make('touch-jump', 'Jump', (down) => buttonHandler('jump', down));
  const reelIn = make('touch-reel-in', 'Reel in', (down) => buttonHandler('reelIn', down));
  const reelOut = make('touch-reel-out', 'Reel out', (down) => buttonHandler('reelOut', down));
  const reset = make('touch-reset', 'Reset', (down) => buttonHandler('reset', down));
  const sprint = make('touch-sprint', 'Sprint', (down) => down && setSprint(!sprintOn));
  sprint.setAttribute('aria-pressed', 'false');
  const fire = make('touch-fire', 'Fire', (down) => buttonHandler('fire', down));
  fire.hidden = true;
  use.hidden = true;
  reset.hidden = true;
  reelIn.hidden = true;
  reelOut.hidden = true;
  actions.append(sprint, reset, reelIn, reelOut, use, interact, jump, fire);

  const menu = make('touch-menu', 'Menu', (down) => down && menuHandler());

  // Opens on touchend, inside the touch's own gesture, so iOS shows the keyboard for the input the handler focuses; a cancel opens nothing.
  const chat = make('touch-chat', 'Chat', () => {});
  let chatTouch: number | null = null;
  chat.addEventListener('touchstart', (event) => (chatTouch = (event as TouchEvent).changedTouches[0]?.identifier ?? null), { passive: false });
  chat.addEventListener('touchend', (event) => {
    const ended = Array.from((event as TouchEvent).changedTouches, (touch) => touch.identifier);
    if (chatTouch === null || !ended.includes(chatTouch)) return;
    chatTouch = null;
    chatHandler();
  });
  chat.addEventListener('touchcancel', () => (chatTouch = null));

  const emote = make('touch-emote', 'Emote', (down) => down && emoteHandler());
  const viewButton = make('touch-view', 'View', (down) => down && viewHandler());

  const slotBox = document.createElement('div');
  slotBox.id = 'touch-slots';
  const slotButtons = ([0, 1, 2] as const).map((index) => {
    const element = make(`touch-slot-${index}`, '', (down) => slotHandler(index, down));
    element.removeAttribute('aria-label');
    element.setAttribute('aria-pressed', 'false');
    return element;
  });
  slotBox.append(...slotButtons);

  const ring = document.createElement('div');
  ring.id = 'touch-joystick';
  ring.hidden = true;
  const knob = document.createElement('div');
  knob.id = 'touch-joystick-knob';
  ring.append(knob);
  ring.style.width = ring.style.height = `${JOYSTICK_RADIUS * 2}px`;

  const rotate = document.createElement('div');
  rotate.id = 'rotate-prompt';
  rotate.textContent = 'Rotate your phone to landscape';

  root.append(style, ring, actions, slotBox, menu, chat, emote, viewButton, rotate);

  let shown: TouchView | null = null;
  let joystickKey = '';
  // A button that disappears while held must not stay down.
  const hide = (element: HTMLElement, hidden: boolean) => {
    element.hidden = hidden;
    if (hidden) releaseOf.get(element)?.();
  };

  return {
    onButton: (handler) => (buttonHandler = handler),
    onSlot: (handler) => (slotHandler = handler),
    onCancel: (handler) => (cancelHandler = handler),
    releaseAll,
    onMenu: (handler) => (menuHandler = handler),
    onChat: (handler) => (chatHandler = handler),
    onEmote: (handler) => (emoteHandler = handler),
    onView: (handler) => (viewHandler = handler),
    setChatUnread: (unread) => chat.classList.toggle('on', unread),
    setFireLabel: (label) => labelWithIcon(fire, label),
    setSlotsShown: (shown) => slotButtons.forEach((button) => button.hidden === shown && hide(button, !shown)),
    update(view) {
      const changed = changedFields(shown, view);
      if (changed.size === 0) return;
      if (changed.has('seated')) labelWithIcon(jump, view.seated ? 'Brake' : 'Jump');
      if (changed.has('useVisible')) hide(use, !view.useVisible);
      if (changed.has('noAct')) hide(interact, view.noAct === true);
      if (changed.has('noBrake')) hide(jump, view.noBrake === true);
      if (changed.has('reelVisible')) {
        hide(reelIn, !view.reelVisible);
        hide(reelOut, !view.reelVisible);
      }
      if (changed.has('resetVisible')) hide(reset, !view.resetVisible);
      if (changed.has('fireVisible')) hide(fire, !view.fireVisible);
      if (changed.has('sprintVisible')) {
        hide(sprint, !view.sprintVisible);
        if (!view.sprintVisible) setSprint(false);
      }
      if (changed.has('slots')) view.slots.forEach((kind, index) => (slotButtons[index]!.textContent = slotLabel(kind)));
      if (changed.has('slots') || changed.has('selected')) {
        slotButtons.forEach((element, index) => {
          const selected = index === view.selected;
          element.classList.toggle('selected', selected);
          element.setAttribute('aria-pressed', String(selected));
        });
      }
      shown = { ...view, slots: [...view.slots] };
    },
    setJoystick(state) {
      const key = state ? `${state.origin.x},${state.origin.y},${state.point.x},${state.point.y}` : '';
      if (key === joystickKey) return;
      joystickKey = key;
      ring.hidden = state === null;
      if (!state) return;
      ring.style.left = `${state.origin.x - JOYSTICK_RADIUS}px`;
      ring.style.top = `${state.origin.y - JOYSTICK_RADIUS}px`;
      const dx = state.point.x - state.origin.x;
      const dy = state.point.y - state.origin.y;
      const distance = Math.hypot(dx, dy);
      const reach = distance > JOYSTICK_RADIUS ? JOYSTICK_RADIUS / distance : 1;
      knob.style.transform = `translate(${dx * reach}px, ${dy * reach}px)`;
    },
    setVisible(visible) {
      root.hidden = !visible;
      if (!visible) {
        releaseAll();
        ring.hidden = true;
        joystickKey = '';
      }
    },
    dispose() {
      releaseAll();
      root.replaceChildren();
    },
  };
}
