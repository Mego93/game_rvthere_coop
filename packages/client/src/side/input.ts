import { NEUTRAL_INPUT, clamp, type InputFields } from '@lodgy/shared';

// What the large buttons of a side stage hold down.
export interface SidePressed {
  jump: boolean;
  crouch: boolean;
  use: boolean;
}

// A stick this near its edge sprints, sideways.
const STICK_EDGE = 0.95;

export function sideFields(read: InputFields, arrows: -1 | 0 | 1, pressed: SidePressed, frozen: boolean, stick = false): InputFields {
  if (frozen) return NEUTRAL_INPUT;
  const jump = read.jump || pressed.jump;
  return {
    ...NEUTRAL_INPUT,
    moveX: clamp(read.moveX + arrows, -1, 1),
    jump,
    // E and F, or the phone's one button.
    use: read.use === true || read.interact === true || pressed.use,
    ...(read.sprint || (stick && Math.abs(read.moveX) >= STICK_EDGE) ? { sprint: true } : {}),
    ...(read.crouch || pressed.crouch ? { crouch: true } : {}),
  };
}

export interface ArrowKeys {
  axis(): -1 | 0 | 1;
  dispose(): void;
}

// The arrows, which only a side stage walks with.
export function createArrowKeys(target: EventTarget): ArrowKeys {
  const down = new Set<string>();
  const mine = (event: Event) => {
    const { code, ctrlKey, metaKey, altKey } = event as KeyboardEvent;
    const field = ['INPUT', 'SELECT', 'TEXTAREA'].includes((event.target as { tagName?: string } | null)?.tagName?.toUpperCase() ?? '');
    return (code === 'ArrowLeft' || code === 'ArrowRight') && !ctrlKey && !metaKey && !altKey && !field ? code : null;
  };
  const onDown = (event: Event) => {
    const code = mine(event);
    if (!code) return;
    event.preventDefault();
    down.add(code);
  };
  const onUp = (event: Event) => void down.delete((event as KeyboardEvent).code);
  const onBlur = () => down.clear();
  target.addEventListener('keydown', onDown);
  target.addEventListener('keyup', onUp);
  target.addEventListener('blur', onBlur);
  return {
    axis: () => ((down.has('ArrowRight') ? 1 : 0) - (down.has('ArrowLeft') ? 1 : 0)) as -1 | 0 | 1,
    dispose() {
      down.clear();
      target.removeEventListener('keydown', onDown);
      target.removeEventListener('keyup', onUp);
      target.removeEventListener('blur', onBlur);
    },
  };
}
