import { describe, expect, test } from 'vitest';
import { courseIds, getCourse } from './index';

// Two 32-bit FNV-1a hashes of the ground's JSON text.
function hash(text: string): string {
  let a = 0x811c9dc5;
  let b = 0x01000193;
  for (let i = 0; i < text.length; i++) {
    a = Math.imul(a ^ text.charCodeAt(i), 16777619);
    b = Math.imul(b ^ text.charCodeAt(i), 2246822519);
  }
  return `${(a >>> 0).toString(16)}-${(b >>> 0).toString(16)}`;
}

// The ground of every course as built without step 40b; only `mountain` may differ.
const BEFORE: Record<string, string> = {
  'desert': 'de52ccbd-70d53897',
  'valley': '1e60a401-af1753c7',
  'city': 'b09ffe99-cb30014b',
  'airport-road': 'c69c75ab-e121e5e5',
  'marrakech': '221c69dd-a84cb3ab',
  'test': '12794da9-960d080f',
  'segment-demo': 'c08b8292-420e5238',
  'airport': '95588c55-9e5c7b0f',
  'agafay': '750b0c1b-13c36731',
  'villa': '92b7b2b-f356fe6d',
  'camp': '43609e-314d3254',
  'primegolf': '774d945e-e90ac7fc',
  'arrival': '63d3d90e-52b57e98',
  'airport-home': 'a141c7a8-d8c38cba',
};

describe('step 40b leaves every other course as it was', () => {
  const ids = [...courseIds(), 'agafay', 'villa', 'camp', 'primegolf', 'arrival', 'airport-home'].filter((id) => id !== 'mountain');
  test('covers every course', () => {
    expect(Object.keys(BEFORE).sort()).toEqual([...ids].sort());
  });
  test.each(ids)('%s', (id) => {
    expect(hash(JSON.stringify(getCourse(id).ground))).toBe(BEFORE[id]);
  }, 120_000);
});
