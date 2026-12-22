import { el } from './dom';
import type { ScoreboardView } from './scoreboardView';

export interface ScoreboardData extends ScoreboardView {
  title: string;
  // The line under the goals: money and keys.
  note: string;
}

const COLUMNS = ['Player', 'Health', 'Knockouts', 'Revives', 'Downs', 'Cash', 'Ping'];

export function createScoreboard(parent: HTMLElement, touch: boolean) {
  const root = el('div', parent, 'scoreboard');
  root.hidden = true;
  const title = el('h2', root);
  const table = el('div', root, undefined, 'table');
  const goals = el('ul', root);
  const note = el('div', root, undefined, 'note');
  let drawn = '';

  // Player names go in as text, never as markup.
  const line = (className: string, cells: string[]) => {
    const node = el('div', table, undefined, className);
    for (const value of cells) el('span', node).textContent = value;
  };

  return {
    update(data: ScoreboardData | null): void {
      root.hidden = data === null;
      if (!data) return;
      const key = JSON.stringify(data);
      if (key === drawn) return;
      drawn = key;
      title.textContent = data.title;
      table.replaceChildren();
      table.classList.toggle('no-cash', !data.showCash);
      const cells = (all: string[]) => all.filter((_, i) => data.showCash || i !== 5);
      line('row head', cells(touch ? ['Player', 'HP', 'KO', 'Rev', 'Down', 'Cash', 'Ping'] : COLUMNS));
      for (const row of data.rows) line(row.self ? 'row self' : 'row', cells([row.name, row.health, String(row.knockouts), String(row.revives), String(row.downs), row.cash ?? '–', row.ping]));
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
