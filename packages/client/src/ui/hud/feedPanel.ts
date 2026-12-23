import { el, type Writer } from './dom';
import { FEED_LINES, type FeedLine, type FeedName } from './feed';

export function createFeedPanel(parent: HTMLElement, write: Writer, max: number) {
  const root = el('div', parent, 'hud-feed');
  const rows = Array.from({ length: Math.min(max, FEED_LINES) }, () => {
    const node = el('div', root, undefined, 'line');
    node.hidden = true;
    return { node, left: el('span', node), mark: el('span', node, undefined, 'mark'), right: el('span', node) };
  });
  const name = (node: HTMLElement, value: FeedName | null) => {
    write.toggle(node, value === null);
    write.text(node, value?.name ?? '');
    write.flag(node, 'enemy', value?.tone === 'enemy');
    write.flag(node, 'friend', value?.tone === 'friend');
  };
  return {
    update(lines: readonly FeedLine[]): void {
      const from = Math.max(0, lines.length - rows.length);
      rows.forEach((row, i) => {
        const line = lines[from + i];
        write.toggle(row.node, !line);
        if (!line) return;
        name(row.left, line.left);
        write.text(row.mark, line.mark);
        name(row.right, line.right);
      });
    },
  };
}
