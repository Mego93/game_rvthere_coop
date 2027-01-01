import type { CharacterId } from '../../characters';
import { LOUNGE_ASK_EVERY, LOUNGE_FIRST_ASK, LOUNGE_LIGHT_X, LOUNGE_PICTURE_SPEED, LOUNGE_STAND_X, LOUNGE_WALK_SPEED } from './constants';
import { loungeView, type Lounge, type LoungeInput } from './lounge';

const ANSWER_AFTER = 0.5;
const LUIZ_AT = 8;
const towards = (from: number, to: number, speed: number) => Math.min(1, Math.max(-1, (to - from) / (speed * 0.1)));

export function loungeBotInputs(lounge: Lounge, present: readonly CharacterId[], except?: CharacterId): Partial<Record<CharacterId, LoungeInput>> {
  const view = loungeView(lounge);
  const inputs: Partial<Record<CharacterId, LoungeInput>> = {};
  for (const id of present) if (id !== except) inputs[id] = { move: 0, use: false };
  const video = view.phase === 'video' ? view.video : null;
  if (!video) return inputs;
  // A press counts only if use was up at the last step.
  const press = (id: CharacterId) => lounge.friends[id]?.useHeld !== true;
  const x = (id: CharacterId) => lounge.friends[id]?.x ?? 0;

  const star = inputs[video.star];
  if (star && view.asked) {
    const since = lounge.t - (LOUNGE_FIRST_ASK + view.asked.n * LOUNGE_ASK_EVERY);
    if (since >= ANSWER_AFTER) star.pose = { choice: view.asked.choice, took: since };
  }
  const luiz = inputs.luiz;
  if (luiz && video.star !== 'luiz' && !view.score.leaned) luiz.use = video.seconds >= LUIZ_AT && press('luiz');

  const helpers = present.filter((id) => id !== video.star && id !== 'luiz' && id !== except);
  const holds = (held: CharacterId | 'tripod' | 'stand' | null) => helpers.find((id) => id === held);
  const taken = view.picture.by !== 'stand' && view.picture.by !== 'tripod';
  const filmer = taken ? holds(view.picture.by) : helpers.find((id) => id !== view.light.by);
  if (filmer) {
    const input = inputs[filmer]!;
    if (taken) input.move = towards(view.picture.x, view.star!.x, LOUNGE_PICTURE_SPEED);
    else if (Math.abs(x(filmer) - LOUNGE_STAND_X) > 1) input.move = towards(x(filmer), LOUNGE_STAND_X, LOUNGE_WALK_SPEED);
    else input.use = press(filmer);
  }
  const lighter = view.light.by ? holds(view.light.by) : helpers.find((id) => id !== filmer);
  if (lighter) {
    const input = inputs[lighter]!;
    if (view.light.by) input.move = towards(x(lighter), view.star!.x + 1, LOUNGE_WALK_SPEED);
    else if (Math.abs(x(lighter) - LOUNGE_LIGHT_X) > 1) input.move = towards(x(lighter), LOUNGE_LIGHT_X, LOUNGE_WALK_SPEED);
    else input.use = press(lighter);
  }
  const stoppers = helpers.filter((id) => id !== filmer && id !== lighter);
  const coming = view.passers.filter((passer) => !passer.turnedBack && !passer.counted);
  for (const passer of coming) {
    if (stoppers.length === 0) break;
    const nearest = stoppers.reduce((best, id) => (Math.abs(x(id) - passer.x) < Math.abs(x(best) - passer.x) ? id : best));
    stoppers.splice(stoppers.indexOf(nearest), 1);
    inputs[nearest]!.move = towards(x(nearest), passer.x + passer.dir * 0.3, LOUNGE_WALK_SPEED);
  }
  return inputs;
}
