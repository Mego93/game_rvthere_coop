import { el } from './dom';
import type { ScoreboardView } from './scoreboardView';

export interface ScoreboardData extends ScoreboardView {
  title: string;
  // The line under the goals: money and keys.
  note: string;
}

const COLUMNS = ['Player', 'Health', 'KOs', 'Revives', 'Downs', 'Cash', 'Ping'];

export function createScoreboard(parent: HTMLElement, touch: boolean) {
  const root = el('div', parent, 'scoreboard');
  root.hidden = true;
  const title = el('h2', root);
  const table = el('div', root, undefined, 'table');
  const goals = el('ul', root);
  const note = el('div', root, undefined, 'note');
  let drawn = '';
  let last: ScoreboardData | null = null;

  // Player names go in as text, never as markup.
  const line = (className: string, [first, ...cells]: string[], picture?: string | null) => {
    const node = el('div', table, undefined, className);
    const who = el('span', node, undefined, 'who');
    if (picture !== undefined) {
      const face = el('i', who);
      if (picture !== null) face.style.backgroundImage = `url("${picture}")`;
    }
    el('b', who).textContent = first!;
    for (const value of cells) el('span', node).textContent = value;
  };

  return {
    update(data: ScoreboardData | null, face: (playerId: string) => string | null): void {
      root.hidden = data === null;
      // The same object is the same board; a picture that arrives late comes with the next one.
      if (!data || data === last) return;
      last = data;
      const faces = data.rows.map((row) => face(row.id));
      const key = JSON.stringify([data, faces.map((url) => url?.length ?? 0)]);
      if (key === drawn) return;
      drawn = key;
      title.textContent = data.title;
      table.replaceChildren();
      table.classList.toggle('no-cash', !data.showCash);
      const cells = (all: string[]) => all.filter((_, i) => data.showCash || i !== 5);
      line('row head', cells(touch ? ['Player', 'HP', 'KO', 'Rev', 'Down', 'Cash', 'Ping'] : COLUMNS));
      data.rows.forEach((row, i) => line(row.self ? 'row self' : 'row', cells([row.name, row.health, String(row.knockouts), String(row.revives), String(row.downs), row.cash ?? '–', row.ping]), faces[i]));
      goals.replaceChildren();
      for (const goal of data.goals) {
        const item = el('li', goals, undefined, goal.status);
        item.textContent = `${goal.mark} ${goal.label}`;
      }
      note.textContent = data.note;
      note.hidden = data.note === '';
    },
  };
}
