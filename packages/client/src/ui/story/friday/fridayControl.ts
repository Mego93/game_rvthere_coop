import type { CharacterId, ClientMessage, StoryStateMessage } from '@lodgy/shared';
import { bugClock, fridayCues, fridayKey, fridayModel, heardLine, type FridayAction, type FridayCue, type FridayModel } from './fridayModel';
import type { FridayUi } from './fridayUi';

export interface FridayControlDeps {
  ui: FridayUi;
  send(message: ClientMessage): void;
  play(sound: FridayCue): void;
  // s, on this device's own clock.
  now(): number;
}

export interface FridayScreen {
  me: CharacterId;
  present: readonly CharacterId[];
  touch: boolean;
  playing: boolean;
  // The game is paused: the world stands still.
  halted?: boolean;
}

// The phones ring again every so often until the minute is this far gone.
const RING_EVERY = 2;
const RING_UNTIL = 55;

export function createFridayControl({ ui, send, play, now }: FridayControlDeps) {
  const clock = bugClock();
  let before: StoryStateMessage | null = null;
  let model: FridayModel | null = null;
  let playing = false;
  let rang = -Infinity;

  return {
    frame(state: StoryStateMessage | null, screen: FridayScreen): FridayModel | null {
      model = state ? fridayModel(state, screen.me, screen.present, screen.touch) : null;
      playing = screen.playing;
      const time = now();
      clock.see(state?.demo?.bug?.id ?? null, time, screen.halted);
      if (state) {
        const cues = fridayCues(before, state);
        const dressing = state.dressing;
        if (dressing && (dressing.waiting || dressing.left > RING_UNTIL) && time - rang >= RING_EVERY && !cues.includes('alarm')) cues.push('alarm');
        if (playing) for (const cue of cues) play(cue);
        if (cues.includes('alarm')) rang = time;
      }
      before = state;
      ui.update(model);
      ui.setVisible(playing);
      return model;
    },
    press(action: FridayAction): void {
      if (!playing) return;
      send(action.type === 'excuse' ? { ...action, took: clock.took(now()) } : action);
    },
    key(code: string): boolean {
      const action = playing ? fridayKey(code, model) : null;
      if (action) this.press(action);
      return action !== null;
    },
    heard(kind: string, name: string | undefined): void {
      const line = before ? heardLine(kind, name, before) : null;
      if (line) ui.caption(line);
    },
    takeDrop: (): boolean => ui.takeDrop() && playing,
    dispose: () => ui.dispose(),
  };
}
