import type { ClientMessage } from '@lodgy/shared';
import { flightModel, type FlightContext, type FlightModel, type FlightState } from './flightModel';
import type { FlightUi } from './flightUi';

const HEARD: Record<string, string> = { burner: 'The burner roars', horn: 'A horn: the wind is coming', cloth: 'Cloth snaps: a parachute opens', flash: 'Click: the photo' };

export function createFlightControl({ ui, send }: { ui: FlightUi; send(message: ClientMessage): void }) {
  let model: FlightModel | null = null;
  let playing = false;
  // The friend being helped up, for as long as the key or the button is held.
  let helping: string | null = null;
  const letGo = () => {
    if (helping === null) return;
    helping = null;
    send({ type: 'flightHelp', id: null });
  };

  return {
    frame(view: FlightState | null, context: FlightContext, inPlay: boolean): FlightModel | null {
      model = view ? flightModel(view, context) : null;
      playing = inPlay;
      if (helping !== null && !(playing && model?.act?.kind === 'help' && model.act.who === helping)) letGo();
      ui.update(model);
      ui.setVisible(playing);
      return model;
    },
    // The contextual button or F, as it goes down and comes up; false when there is nothing to do with it.
    act(down: boolean): boolean {
      if (!down) {
        const held = helping !== null;
        letGo();
        return held;
      }
      const act = playing ? model?.act : null;
      if (!act) return false;
      if (act.kind === 'help') {
        helping = act.who;
        send({ type: 'flightHelp', id: act.who });
      } else if (act.kind === 'grab') send({ type: 'flightGrab', what: act.what });
      else send({ type: 'flightBurner', take: act.kind === 'burner' });
      return true;
    },
    burn(way: 1 | -1): boolean {
      const arrows = playing ? model?.burner : null;
      if (!arrows) return false;
      if (way > 0 ? arrows.up : arrows.down) send({ type: 'flightBurn', way });
      return true;
    },
    key(code: string, down: boolean): boolean {
      if (code === 'KeyF') return this.act(down);
      if (code !== 'ArrowUp' && code !== 'ArrowDown') return false;
      return down ? this.burn(code === 'ArrowUp' ? 1 : -1) : false;
    },
    heard(kind: string): void {
      if (HEARD[kind]) ui.caption(HEARD[kind]);
    },
    dispose(): void {
      letGo();
      ui.dispose();
    },
  };
}

export type FlightControl = ReturnType<typeof createFlightControl>;
