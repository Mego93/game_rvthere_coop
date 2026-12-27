import {
  PALAIS_DANCES,
  PALAIS_LUIZ,
  PALAIS_SEATS,
  INVITE_SECONDS,
  DINNER_PARTS,
  TICK_DT,
  TIP_PRICE,
  answerInvite,
  chooseGesture,
  clapBeat,
  danceBeat,
  dinnerSeat,
  dinnerView,
  finaleBeat,
  freeMeal,
  goalDone,
  newDinner,
  payCashThenBank,
  withMoment,
  sayPhrase,
  stepDinner,
  type BeatPress,
  type CharacterId,
  type DinnerEffect,
  type DinnerView,
  type RoomPlace,
  type TipGesture,
  type World,
} from '@lodgy/shared';
import type { EveningContext } from './story';

export const PALAIS_ID = 'palais';

// Luiz's birthday dinner: the timeline runs in the shared module; here are the chairs, the week and the messages.
export function createDinner(ctx: EveningContext) {
  const { host } = ctx;
  let dinner = newDinner(host.random);
  // Where each player is held.
  const held = new Map<string, RoomPlace>();
  let shown = '';

  const present = (): CharacterId[] => host.connected().map((player) => player.characterId);
  const playerOf = (id: CharacterId) => host.connected().find((player) => player.characterId === id)?.playerId;
  const characterOf = (playerId: string) => host.connected().find((player) => player.playerId === playerId)?.characterId;

  const placeOf = (id: CharacterId): RoomPlace | null => {
    const part = DINNER_PARTS[dinner.part]!;
    // The group walks in; whoever is not at his chair at the end is put there.
    if (part === 'arrival') return null;
    if (part === 'finale' && id === 'luiz') return PALAIS_LUIZ.finale;
    const wave = dinner.wave;
    if (wave && wave.t >= INVITE_SECONDS - 1e-6 && wave.accepted.includes(id)) return PALAIS_DANCES[wave.invited.indexOf(id) % PALAIS_DANCES.length]!.friend;
    return PALAIS_SEATS.find((seat) => seat.id === dinnerSeat(id))!.seat;
  };

  const seat = (world: World) => {
    for (const player of host.connected()) {
      const place = placeOf(player.characterId);
      if (!place || held.get(player.playerId) === place) continue;
      world.pin(player.playerId, place);
      held.set(player.playerId, place);
    }
  };

  const happier = (id: CharacterId, amount: number) => {
    const friend = ctx.week().friends[id];
    friend.happiness = Math.max(0, Math.min(100, friend.happiness + amount));
  };

  const apply = (effect: DinnerEffect): boolean => {
    switch (effect.kind) {
      case 'meal':
        ctx.setWeek(freeMeal(ctx.week(), present(), 'tajine'));
        break;
      case 'happiness':
        happier(effect.id, effect.amount);
        break;
      case 'tipPaid': {
        ctx.setWeek(payCashThenBank(ctx.week(), effect.id, TIP_PRICE));
        const tipped = ctx.week().moments.find((m) => m.kind === 'tipsPaid' && m.friends[0] === effect.id)?.numbers.dh ?? 0;
        ctx.setWeek(withMoment(ctx.week(), { day: 'tuesday', kind: 'tipsPaid', friends: [effect.id], numbers: { dh: tipped + TIP_PRICE } }));
        const playerId = playerOf(effect.id);
        host.event('tipPaid', playerId);
        // Huu says it by himself, and it counts.
        if (effect.id === 'huu' && playerId) {
          const said = sayPhrase(ctx.week(), 'huu', ctx.week().clock);
          if (said.ok) ctx.setWeek(said.week);
          host.say(playerId, 'Le mal est fait');
        }
        break;
      }
      case 'invited':
      case 'tipDodged':
      case 'laugh':
        host.event(effect.kind, playerOf(effect.id));
        break;
      case 'flash':
      case 'cake':
        host.event(effect.kind);
        break;
      case 'complain': {
        const playerId = playerOf('luiz');
        if (playerId) ctx.complain(playerId);
        break;
      }
      case 'board': {
        const goal = ctx.day().goals.find((entry) => entry.kind === 'dinner');
        if (goal) ctx.setWeek(goalDone(ctx.week(), goal.id, present()));
        break;
      }
      case 'done':
        return true;
    }
    return false;
  };

  return {
    newEvening() {
      dinner = newDinner(host.random);
      held.clear();
      shown = '';
    },

    // Every tick at the table. True when the evening moves on.
    step(world: World): boolean {
      const effects = stepDinner(dinner, TICK_DT, present());
      seat(world);
      let done = false;
      for (const effect of effects) done = apply(effect) || done;
      const view = dinnerView(dinner, present());
      const key = JSON.stringify({ ...view, left: 0, wave: view.wave && { ...view.wave, beatStartIn: 0 }, tip: view.tip && { ...view.tip, left: 0 }, finale: view.finale && { ...view.finale, beatStartIn: 0 } });
      if (effects.length > 0 || key !== shown) {
        shown = key;
        ctx.changed();
      }
      return done;
    },

    view: (): DinnerView => dinnerView(dinner, present()),

    left(playerId: string) {
      held.delete(playerId);
    },

    answer(playerId: string, accept: boolean) {
      const id = characterOf(playerId);
      if (id && answerInvite(dinner, id, accept)) ctx.changed();
    },

    // One button: the dance for who is up, the clap for the others, and the finale for all.
    beat(playerId: string, press: BeatPress) {
      const id = characterOf(playerId);
      if (!id) return;
      if (!finaleBeat(dinner, id, press) && !danceBeat(dinner, id, press)) clapBeat(dinner, id, press);
    },

    gesture(playerId: string, choice: TipGesture, took: number) {
      const id = characterOf(playerId);
      if (id && chooseGesture(dinner, id, choice, took)) ctx.changed();
    },
  };
}
