import { ENDING_STAGES } from './constants';

export type WalkStage = 'street' | 'buzz' | 'photo' | 'inside' | 'light' | 'dark' | 'words' | 'done';
export type EndingStage = Exclude<WalkStage, 'street'>;

export function endingStart(stage: EndingStage): number {
  let start = 0;
  for (const [name, length] of ENDING_STAGES) {
    if (name === stage) break;
    start += length;
  }
  return start;
}

export function endingAt(seconds: number): { stage: EndingStage; into: number; length: number } {
  let into = seconds > 0 ? seconds : 0;
  for (const [stage, length] of ENDING_STAGES) {
    if (into < length) return { stage, into, length };
    into -= length;
  }
  return { stage: 'done', into, length: 0 };
}
