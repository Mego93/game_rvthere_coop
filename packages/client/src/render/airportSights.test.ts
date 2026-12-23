import { getCourse } from '@lodgy/shared';
import { expect, it } from 'vitest';
import { BOARD_LATERAL, POSTERS, billboards, createAirportSights } from './airportSights';
import { routeDistance } from './terrain';

const course = getCourse('airport-road');

it('stands its billboards off the drivable strip, taking the posters in turn', () => {
  const boards = billboards(course);
  expect(boards.length).toBeGreaterThanOrEqual(3);
  for (const [i, b] of boards.entries()) {
    expect(routeDistance(course, b.x, b.z).distance).toBeGreaterThanOrEqual(BOARD_LATERAL - 2);
    if (i > 0) expect(b.poster).not.toBe(boards[i - 1]!.poster);
    expect(b.poster).toBeLessThan(POSTERS.length);
  }
});

it('puts the terminal beyond the end of the road', () => {
  const hall = createAirportSights(course).group.getObjectByName('terminal')!;
  expect(routeDistance(course, hall.position.x, hall.position.z).distance).toBeGreaterThan(100);
});
