import type { CharacterId } from '../../characters';
import { TICK_DT } from '../../constants';
import { HANDLE_REACH, PUSHER_BACK } from './constants';
import { LANE_PITS, floorAt } from './lane';
import type { LaneInput, LaneWorld } from './laneWorld';
import { botLean } from './luiz';
import { nextObstacle } from './run';

const NEUTRAL: LaneInput = { move: 0, jump: false, crouch: false, sprint: false, use: false };

// Friends who play the run by themselves, for tests and for the page that shows it: the first two push, the others open the way; one alone does both.
export function createScriptedGroup(world: LaneWorld, without: readonly CharacterId[] = []): { inputs(): Partial<Record<CharacterId, LaneInput>> } {
  const held = new Map<CharacterId, { use: boolean; jump: boolean; stuck: number; x: number; tick: number }>();
  const press = (now: boolean, before: boolean) => now && !before;

  const walkTo = (id: CharacterId, x: number): LaneInput => {
    const me = world.friend(id)!;
    const memory = held.get(id)!;
    const away = x - me.x;
    if (Math.abs(away) < 0.12) return NEUTRAL;
    const way = Math.sign(away);
    // Something in the way: jump at it; under a shutter: crouch.
    memory.stuck = Math.abs(me.x - memory.x) < 0.01 ? memory.stuck + TICK_DT : 0;
    memory.x = me.x;
    const shutter = [196, 214, 232].find((s, i) => !world.run.obstacles[`shutter-${i + 1}`]!.open && Math.abs(s - me.x) < 1.2);
    const pit = !world.run.obstacles.belts!.open && LANE_PITS.some((p) => (way > 0 ? me.x > p.x0 - 0.7 && me.x < p.x0 : me.x < p.x1 + 0.7 && me.x > p.x1));
    const low = me.y < floorAt(me.x) - 0.3;
    return { ...NEUTRAL, move: Math.abs(away) < 0.6 ? way * 0.4 : way, crouch: shutter !== undefined, jump: shutter === undefined && me.grounded && (memory.stuck > 0.08 || pit || low) };
  };

  return {
    inputs() {
      const { run } = world;
      const out: Partial<Record<CharacterId, LaneInput>> = {};
      const friends = world.friends().filter((f) => !without.includes(f.id));
      const next = nextObstacle(run);
      for (const id of world.present()) if (!held.has(id)) held.set(id, { use: false, jump: false, stuck: 0, x: 0, tick: 0 });
      const runners = friends.length === 1 ? friends : friends.slice(2);
      const openers = runners.length > 0 ? runners : friends.slice(1);
      const door = run.toilet ? ({ 'toilet-1': 22, 'toilet-2': 77, 'toilet-3': 121.5, 'toilet-4': 208.4, 'toilet-5': 247 } as Record<string, number>)[run.toilet]! : null;
      for (const f of friends) {
        const memory = held.get(f.id)!;
        const pushing = run.pushers.includes(f.id);
        const opens = openers.includes(f) && door === null && next !== null && (friends.length > 2 || run.trolley.x > next.x0 - 4);
        let input: LaneInput = NEUTRAL;
        if (opens) {
          const control = next.kind === 'case' ? run.cases[next.id]!.x + (f.x < run.cases[next.id]!.x ? -0.75 : 0.75) : next.control;
          if (pushing) input = { ...NEUTRAL, use: true };
          else {
            input = walkTo(f.id, control);
            // The bridge's suitcases have to have come down first.
            const at = Math.abs(f.x - control) < 0.4 && (next.kind !== 'case' || !run.cases[next.id]!.rolling);
            if (at) input = { ...NEUTRAL, use: true };
          }
        } else if (openers.includes(f) && friends.length > 2) input = walkTo(f.id, Math.min(292, run.trolley.x + 5 + openers.indexOf(f)));
        else if (!pushing) {
          input = walkTo(f.id, run.trolley.x - PUSHER_BACK);
          if (Math.abs(f.x - (run.trolley.x - PUSHER_BACK)) < HANDLE_REACH * 0.7 && f.grounded && run.staff === 'none') input = { ...NEUTRAL, use: true };
        } else {
          const way = door === null ? 1 : Math.sign(door - run.trolley.x);
          input = { ...NEUTRAL, move: way };
        }
        // Keys are let go between two presses, but a hold is held.
        const holdsOpen = opens && next!.hold > 0;
        const use = holdsOpen ? input.use : press(input.use, memory.use);
        const jump = press(input.jump, memory.jump);
        memory.use = use;
        memory.jump = jump;
        out[f.id] = { ...input, use, jump };
      }
      if (world.present().includes('luiz') && !without.includes('luiz')) {
        const memory = held.get('luiz')!;
        memory.tick += 1;
        out.luiz = { ...NEUTRAL, move: botLean(run.balance), use: memory.tick % 20 === 0 };
      }
      return out;
    },
  };
}
