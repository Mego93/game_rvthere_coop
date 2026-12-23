import type { ItemKind } from '@lodgy/shared';

// Flat one-colour shapes drawn for this game, on a 64 x 44 grid; they take the text colour.
const svg = (body: string) => `<svg viewBox="0 0 64 44" fill="currentColor" fill-rule="evenodd" aria-hidden="true">${body}</svg>`;

export const SILHOUETTES: Readonly<Record<ItemKind, string>> = {
  gun: svg('<path d="M4 7h3V5h3v2h43V5h3v2h4v10h-4v2H36c0 5-2 8-7 8h-5l-4 14H8l5-16c-3-2-4-4-3-6H4zm23 12c0 4-1 5-3 5h4c2 0 3-2 3-5zM40 9v5h2V9zm5 0v5h2V9zm5 0v5h2V9z"/>'),
  jerrycan: svg('<path d="M19 9l6-6h17a3 3 0 0 1 3 3v33a3 3 0 0 1-3 3H22a3 3 0 0 1-3-3zm9-2v4h11V7zm-2 10l-3 3 7 8-7 8 3 3 7-8 7 8 3-3-7-8 7-8-3-3-7 8zM12 6l5-4 4 4-5 5z"/>'),
  toolbox: svg('<path d="M23 5h18a3 3 0 0 1 3 3v6h12a3 3 0 0 1 3 3v8H39v-3H25v3H5v-8a3 3 0 0 1 3-3h12V8a3 3 0 0 1 3-3zm2 5v4h14v-4zM5 28h20v3h14v-3h20v11a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3z"/>'),
  healthKit: svg('<path d="M24 3h16a3 3 0 0 1 3 3v4h11a4 4 0 0 1 4 4v24a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4V14a4 4 0 0 1 4-4h11V6a3 3 0 0 1 3-3zm2 5v2h12V8zm2 9v6h-6v7h6v6h8v-6h6v-7h-6v-6z"/>'),
  tajine: svg('<path d="M29 4h6l1 5h-8zM29 11h6c3 9 9 15 19 19H10c10-4 16-10 19-19zM5 33h54c-3 6-10 9-16 9H21c-6 0-13-3-16-9z"/>'),
  treedent: svg('<path d="M14 6h36a3 3 0 0 1 3 3v26a3 3 0 0 1-3 3H14a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3zm2 8v4h32v-4zm4 9l-3 5 3 5h5l3-5-3-5zm14 1v3h13v-3zm0 6v3h13v-3z"/>'),
  fromageBlanc: svg('<path d="M16 8h32v6H16zM18 16h28l-4 24a3 3 0 0 1-3 2H25a3 3 0 0 1-3-2zm4 6l1 8h18l1-8zM20 3h24v3H20z"/>'),
  kokeZero: svg('<path d="M25 3h14l1 4a5 5 0 0 1 2 4v26a5 5 0 0 1-3 4l-1 1H26l-1-1a5 5 0 0 1-3-4V11a5 5 0 0 1 2-4zm-3 13v4c8-3 12 8 20 3v-4c-8 5-12-6-20-3z"/>'),
  ammo: svg('<path d="M17 17c0-9 2-13 4-14 2 1 4 5 4 14zm11 0c0-9 2-13 4-14 2 1 4 5 4 14zm11 0c0-9 2-13 4-14 2 1 4 5 4 14zM13 20h38v19a3 3 0 0 1-3 3H16a3 3 0 0 1-3-3zm6 6v3h26v-3z"/>'),
};

export const SHIELD_SILHOUETTE = '<svg viewBox="0 0 24 24" fill="currentColor" fill-rule="evenodd" aria-hidden="true"><path d="M12 2l9 3v7c0 5-4 8.5-9 10-5-1.500-9-5-9-10V5zm-1.500 6v3h-3v3h3v3h3v-3h3v-3h-3V8z"/></svg>';

// An eight-pointed star in a ring; the middle holds a dot, or the gear while riding.
export const EMBLEM_RING = '<circle class="disc" cx="42" cy="42" r="39"/>';
export const EMBLEM_STAR = '<path class="star" d="M42 11l8 12 14-3-3 14 12 8-12 8 3 14-14-3-8 12-8-12-14 3 3-14-12-8 12-8-3-14 14 3z"/><circle class="dot" cx="42" cy="42" r="7"/>';
