import { FEW_FRIENDS, FLIGHT_CALLS, FLIGHT_SECONDS, FLIGHT_SECONDS_FEW, LATE_CALL_EVERY } from './constants';

// The plane waits: when it leaves, and what the loudspeaker says.

export const flightSeconds = (present: number): number => (present <= FEW_FRIENDS ? FLIGHT_SECONDS_FEW : FLIGHT_SECONDS);

// The calls due after `before` s and up to `after` s, as the seconds left; 0 and below once the plane should have gone.
export function callsBetween(before: number, after: number, limit: number): number[] {
  const due = (left: number) => limit - left > before && limit - left <= after;
  const calls = FLIGHT_CALLS.filter(due);
  for (let late = 0; limit + late <= after; late += LATE_CALL_EVERY) if (due(-late)) calls.push(late === 0 ? 0 : -late);
  return calls;
}

export const CALL_LINES: readonly string[] = Object.freeze([
  'Boarding at gate 2. Two minutes left for Luiz and his friends.',
  'Last call for Luiz and his friends. One minute. We know you are in the duty-free.',
  'Thirty seconds, Luiz. The captain is looking at his watch.',
  'Luiz, the plane should be in the air. It is waiting for you.',
  'Luiz, row 12 asks whether you are all right. Row 14 does not.',
  'To the friends of Luiz: a luggage trolley is not a sport.',
  'Luiz, the captain has now told all his jokes. Twice.',
  'Luiz, your mother rang the airport. She says hurry up, and drink some water.',
  'Luiz, we are sending somebody. Stay where you are. Actually, no: move.',
]);

const ORDER = [...FLIGHT_CALLS, 0];

export function callLine(left: number): string {
  const i = left >= 0 ? ORDER.indexOf(left) : ORDER.length - 1 + Math.round(-left / LATE_CALL_EVERY);
  return CALL_LINES[Math.min(CALL_LINES.length - 1, Math.max(0, i))]!;
}
