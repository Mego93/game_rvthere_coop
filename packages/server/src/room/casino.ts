import {
  CASINO_PLACES,
  CASINO_REACH,
  CASINO_TABLE,
  CHARACTER_IDS,
  TICK_DT,
  casinoView,
  goalDone,
  newCasino,
  payCashThenBank,
  withMoment,
  placeBet,
  ready,
  stepCasino,
  type Bet,
  type CasinoEffect,
  type CasinoView,
  type CharacterId,
  type World,
} from '@lodgy/shared';
import type { EveningContext } from './story';

export const CASINO_ID = 'casino';

// The roulette: the spins run in the shared module; here are the places, the reach of the table and the money.
export function createCasino(ctx: EveningContext) {
  const { host } = ctx;
  let casino = newCasino();
  // Players who have had their place at the table.
  const placed = new Set<string>();
  let shown = '';
  // What each friend is up or down on the night.
  const net = new Map<CharacterId, number>();
  const record = (id: CharacterId, change: number) => {
    const total = (net.get(id) ?? 0) + change;
    net.set(id, total);
    const moment = { day: 'tuesday' as const, kind: total > 0 ? ('casinoWon' as const) : ('casinoLost' as const), friends: [id], numbers: { dh: Math.abs(total) } };
    ctx.setWeek(withMoment(ctx.week(), moment, (old) => (old.kind === 'casinoWon' || old.kind === 'casinoLost') && old.friends[0] === id));
  };

  const present = (): CharacterId[] => host.connected().map((player) => player.characterId);
  const characterOf = (playerId: string) => host.connected().find((player) => player.playerId === playerId)?.characterId;
  const money = (id: CharacterId) => ctx.week().friends[id].cash + ctx.week().friends[id].bank;

  const place = (world: World) => {
    for (const player of host.connected()) {
      if (placed.has(player.playerId)) continue;
      placed.add(player.playerId);
      world.teleportPlayer(player.playerId, CASINO_PLACES[CHARACTER_IDS.indexOf(player.characterId)]!);
    }
  };

  // On foot and near enough to reach the cloth.
  const atTable = (world: World, playerId: string): boolean => {
    const snap = world.snapshot().players.find((entry) => entry.playerId === playerId);
    if (!snap || snap.seat !== null) return false;
    const dx = Math.max(0, Math.abs(snap.pos.x - CASINO_TABLE.x) - CASINO_TABLE.w / 2);
    const dz = Math.max(0, Math.abs(snap.pos.z - CASINO_TABLE.z) - CASINO_TABLE.d / 2);
    return Math.hypot(dx, dz) <= CASINO_REACH + 1e-6;
  };

  const apply = (effect: CasinoEffect): boolean => {
    switch (effect.kind) {
      case 'stake': {
        const week = payCashThenBank(ctx.week(), effect.id, effect.own);
        // A bet is spending, chips or not.
        week.friends[effect.id].lastSpend = week.clock;
        ctx.setWeek(week);
        record(effect.id, -effect.own);
        break;
      }
      case 'pay':
        ctx.week().friends[effect.id].cash += effect.cash;
        record(effect.id, effect.cash);
        break;
      case 'happiness': {
        const friend = ctx.week().friends[effect.id];
        friend.happiness = Math.max(0, Math.min(100, friend.happiness + effect.amount));
        break;
      }
      case 'win':
        host.event('win', host.connected().find((player) => player.characterId === effect.id)?.playerId);
        break;
      case 'ballDrop':
        host.event('ballDrop');
        break;
      case 'board': {
        const goal = ctx.day().goals.find((entry) => entry.kind === 'casino');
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
      casino = newCasino();
      placed.clear();
      net.clear();
      shown = '';
    },

    // Every tick at the casino. True when the evening is over.
    step(world: World): boolean {
      place(world);
      const effects = stepCasino(casino, TICK_DT, present(), host.random, money);
      let done = false;
      for (const effect of effects) done = apply(effect) || done;
      const view = casinoView(casino);
      const key = JSON.stringify({ ...view, left: 0 });
      if (effects.length > 0 || key !== shown) {
        shown = key;
        ctx.changed();
      }
      return done;
    },

    view: (): CasinoView => casinoView(casino),

    left(playerId: string) {
      placed.delete(playerId);
    },

    bet(world: World, playerId: string, bet: Bet | null): boolean {
      const id = characterOf(playerId);
      if (!id || !atTable(world, playerId) || !placeBet(casino, id, bet, money(id))) return false;
      ctx.changed();
      return true;
    },

    ready(playerId: string, on: boolean) {
      const id = characterOf(playerId);
      if (id && ready(casino, id, on)) ctx.changed();
    },
  };
}
