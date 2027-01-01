import {
  COLD_HAPPINESS,
  MASSAGE_PRICE,
  MASSAGE_TIREDNESS,
  SCORE_BONUS,
  SCORE_FAIR,
  SCORE_GOOD,
  TICK_DT,
  goalDone,
  joinMassage,
  massageResult,
  massageView,
  newMassage,
  payCashThenBank,
  withMoment,
  pressMove,
  sayPhrase,
  stepMassage,
  type BeatPress,
  type CharacterId,
  type Lane,
  type MassageEffect,
  type MassageView,
  type RoomPlace,
  type World,
} from '@lodgy/shared';
import type { EveningContext } from './story';

export const RIAD_ID = 'riad';

const clamp = (v: number): number => Math.max(0, Math.min(100, v));

// The riad: the massage's rules run in the shared module; here are the tables, the week and the messages.
export function createMassage(ctx: EveningContext) {
  const { host } = ctx;
  let massage = newMassage(false);
  // Where each player is held.
  const held = new Map<string, RoomPlace>();
  let shown = '';

  const present = (): CharacterId[] => host.connected().map((player) => player.characterId);
  const playerOf = (id: CharacterId) => host.connected().find((player) => player.characterId === id)?.playerId;
  const friend = (id: CharacterId) => ctx.week().friends[id];

  // Health changes only by these rules: the module has it, the week and the world follow.
  const health = (world: World) => {
    const off = new Map<string, number>();
    for (const player of host.connected()) {
      const mine = massage.friends[player.characterId];
      if (!mine) continue;
      friend(player.characterId).health = mine.health;
      if (world.debugPlayerHealth(player.playerId) !== mine.health) off.set(player.playerId, mine.health);
    }
    if (off.size === 0) return;
    const carry = world.carryOut();
    world.applyCarry({ ...carry, players: carry.players.map((entry) => ({ ...entry, health: off.get(entry.id) ?? entry.health })) });
  };

  const seat = (world: World) => {
    const places = massage.part === 'song' ? world.course.riad!.tables : world.course.riad!.tea;
    for (const player of host.connected()) {
      const mine = massage.friends[player.characterId];
      const place = mine && places[mine.table];
      if (!place || held.get(player.playerId) === place) continue;
      world.pin(player.playerId, place);
      held.set(player.playerId, place);
    }
  };

  const join = () => {
    for (const id of present()) if (!massage.present.includes(id)) joinMassage(massage, id, friend(id).health);
  };

  // Who held the longest run, yelled the most and fainted the most; nobody for what nobody did.
  const record = () => {
    const results = Object.entries(massageResult(massage, present()).friends) as [CharacterId, { longest: number; yells: number; faints: number }][];
    for (const [kind, key, unit] of [['longestRun', 'longest', 'moves'], ['yells', 'yells', 'times'], ['faints', 'faints', 'times']] as const) {
      const [id, friend] = results.reduce((top, entry) => (entry[1][key] > top[1][key] ? entry : top));
      ctx.setWeek(withMoment(ctx.week(), { day: 'wednesday', kind, friends: [id], numbers: { [unit]: friend[key] } }));
    }
  };

  // The song is over: the score's happiness, the rest, and the goal.
  const songEnd = () => {
    const { score } = massageResult(massage, present());
    const bonus = score >= SCORE_GOOD ? SCORE_BONUS.good : score >= SCORE_FAIR ? SCORE_BONUS.fair : 0;
    for (const id of present()) {
      friend(id).happiness = clamp(friend(id).happiness + bonus);
      friend(id).tiredness = clamp(friend(id).tiredness + MASSAGE_TIREDNESS);
    }
    record();
    const goal = ctx.day().goals.find((entry) => entry.kind === 'massage');
    if (goal) ctx.setWeek(goalDone(ctx.week(), goal.id, present()));
  };

  const apply = (effect: MassageEffect) => {
    if (effect.kind === 'pay') ctx.setWeek(payCashThenBank(ctx.week(), effect.id, MASSAGE_PRICE));
    else if (effect.kind === 'songEnd') songEnd();
    else if (effect.kind === 'wake' && effect.penalty) friend(effect.id).happiness = clamp(friend(effect.id).happiness + COLD_HAPPINESS);
    else if (effect.kind === 'yell' && effect.id === 'huu') {
      // Huu says it by himself, and it counts.
      const playerId = playerOf('huu');
      const said = sayPhrase(ctx.week(), 'huu', ctx.week().clock);
      if (said.ok) ctx.setWeek(said.week);
      if (playerId) host.say(playerId, 'Le mal est fait');
    }
  };

  return {
    begin(world: World, late: boolean) {
      massage = newMassage(late);
      held.clear();
      shown = '';
      join();
      for (const effect of stepMassage(massage, present(), 0, host.random)) apply(effect);
      health(world);
      seat(world);
    },

    // Every tick at the riad. 'lost' loses the day, 'done' moves on.
    step(world: World): 'lost' | 'done' | null {
      join();
      const effects = stepMassage(massage, present(), TICK_DT, host.random);
      health(world);
      seat(world);
      for (const effect of effects) apply(effect);
      const view = massageView(massage);
      const key = JSON.stringify({ ...view, left: 0, time: 0 });
      if (effects.length > 0 || key !== shown) {
        shown = key;
        ctx.changed();
      }
      return effects.some((effect) => effect.kind === 'lost') ? 'lost' : massage.done ? 'done' : null;
    },

    view: (): MassageView => massageView(massage),

    left(playerId: string) {
      held.delete(playerId);
    },

    press(playerId: string, lane: Lane, press: BeatPress) {
      const id = host.connected().find((player) => player.playerId === playerId)?.characterId;
      if (id && pressMove(massage, id, lane, press)) ctx.changed();
    },
  };
}
