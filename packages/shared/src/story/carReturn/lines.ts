import { RETURN_WRECK_TOTAL } from './constants';
import type { ReturnBill } from './cost';

export type ReturnResult = 'perfect' | 'fuel' | 'dents' | 'both' | 'wreck';

export function returnResult(bill: ReturnBill): ReturnResult {
  if (bill.free) return 'perfect';
  if (bill.total >= RETURN_WRECK_TOTAL) return 'wreck';
  if (bill.condition === 0) return 'fuel';
  return bill.fuel === 0 ? 'dents' : 'both';
}

export const INSPECTION_LINES = {
  greet: ['Good morning. Nobody touch the vehicle. I have already started.', 'Ah. You are the Lodgy. We have talked about you.', 'Please stand behind the line. There is no line. Imagine one.'],
  tyreFrontLeft: ['Hm. Round. We will note it as round.', 'This tyre has seen things.'],
  bonnetFree: ['I see my face in it. I look disappointed.', 'Clean. Suspiciously clean.'],
  bonnetCost: ['This was one piece when it left.', 'Interesting. The bonnet is now also on the side.'],
  tyreFrontRight: ['*sigh*', 'The other one was rounder.'],
  fuelFree: ['Seventy per cent or more. I had a speech ready.', 'Enough fuel. My morning is ruined.'],
  fuelCost: ['This is not a tank. This is a souvenir of a tank.', 'You returned it with the smell of fuel. We charge for the rest.'],
  bootFree: ['There is sand. It was here before. I remember the sand.', 'One olive. I will let the olive pass.'],
  bootCost: ['It opens. It was not supposed to open like that.', 'Half of the Agafay is in here.'],
  scratch: ['And THIS scratch… was already there. Still. I wanted you to see that I saw it.', 'One scratch. It is ours. I made it. We do not talk about it.'],
  perfect: ['Nothing to pay. In nineteen years this has never happened. I need to sit down.', 'Perfect. I will tell my wife. She will not believe me.'],
  fuel: ['The car is fine. The tank is a feeling. Sign here.', 'You brought back everything except the fuel.'],
  dents: ['Full tank, for a car nobody will want to drive.', 'It has character now. Character is extra.'],
  both: ['I will need a second page.', 'Fuel, dents, my trust. The first two are on the bill.'],
  wreck: ['I gave you a car. You have given me a story.', 'Which one of you was driving? No. Do not tell me. I want to imagine it.'],
} as const satisfies Record<string, readonly string[]>;
