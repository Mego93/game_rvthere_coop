import type { SoukKind } from '@lodgy/shared';

const picture = (body: string) => `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

const PICTURES: Readonly<Record<SoukKind, string>> = {
  sneakers: picture('<path d="M5 32v-10l9-4 6 7 11 3c7 1 12 3 12 7v2H5z"/><path d="M5 32h38M20 25l3-4M25 27l3-4"/>'),
  bags: picture('<path d="M9 18h30l3 22H6z"/><path d="M17 22v-7a7 7 0 0 1 14 0v7"/>'),
  watches: picture('<circle cx="24" cy="24" r="11"/><path d="M18 15l2-11h8l2 11M18 33l2 11h8l2-11M24 18v6l5 3"/>'),
  clothes: picture('<path d="M17 7l-12 7 5 9 5-3v21h18V20l5 3 5-9-12-7a7 7 0 0 1-14 0z"/>'),
  perfume: picture('<rect x="11" y="19" width="26" height="24" rx="6"/><path d="M19 19v-7h10v7M20 6h8M34 11l6-3M34 15h7"/>'),
  lanterns: picture('<path d="M24 3v6M16 15l8-6 8 6M16 15l-3 13 7 10h8l7-10-3-13zM20 38l-2 6h12l-2-6M24 16v21"/>'),
  spices: picture('<path d="M9 26h30c0 10-7 17-15 17S9 36 9 26z"/><path d="M14 26c3-9 7-19 10-19s7 10 10 19"/>'),
  slippers: picture('<path d="M5 33c4-12 14-17 24-13l14 9c3 3 1 8-4 8H10c-4 0-6-1-5-4z"/><path d="M29 20c-2 8 4 11 12 8"/>'),
};

export const itemPicture = (kind: SoukKind): string => PICTURES[kind];
