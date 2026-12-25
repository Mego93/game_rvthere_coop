import { readFileSync } from 'node:fs';
import { ALBUM_LIST_PATH, ALBUM_PHOTO_PATH, SOCKET_PATH } from '@lodgy/shared';
import { expect, test } from 'vitest';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
interface Config {
  main: string;
  assets: { binding: string; run_worker_first: string[]; not_found_handling: string };
  durable_objects: { bindings: { name: string; class_name: string }[] };
  migrations: { tag: string; new_sqlite_classes: string[] }[];
  r2_buckets?: { binding: string; bucket_name: string }[];
}

// Strings are kept whole: "/album/*" is not the start of a comment.
const parse = (jsonc: string) =>
  JSON.parse(jsonc.replace(/("(?:\\.|[^"\\])*")|\/\/.*$|\/\*[\s\S]*?\*\//gm, '$1').replace(/,(\s*[}\]])/g, '$1')) as Config;

const raw = read('../wrangler.jsonc');
const config = parse(raw);

test('the Worker runs first for the socket and the album only', () => {
  expect(config.assets.run_worker_first).toEqual([SOCKET_PATH, '/album/*']);
  for (const path of [ALBUM_LIST_PATH, ALBUM_PHOTO_PATH]) expect(path.startsWith('/album/')).toBe(true);
  expect(config.assets.not_found_handling).toBe('single-page-application');
});

test('binding and class names match the code', () => {
  const source = read('./index.ts');
  const routing = read('./route.ts');
  const [binding] = config.durable_objects.bindings;
  expect(source).toContain(`export class ${binding!.class_name} `);
  expect(routing).toMatch(new RegExp(`env\\.${binding!.name}\\.`));
  expect(routing).toContain(`env.${config.assets.binding}.fetch`);
  expect(config.migrations.flatMap((m) => m.new_sqlite_classes)).toContain(binding!.class_name);
  expect(config.main).toBe('src/index.ts');
});

test('the album gate binding and class match the code', () => {
  const source = read('./index.ts');
  const routing = read('./route.ts');
  const gate = config.durable_objects.bindings[1]!;
  expect(gate).toEqual({ name: 'ALBUM_GATE', class_name: 'AlbumGate' });
  expect(source).toContain(`export class ${gate.class_name} `);
  expect(routing).toContain(`env.${gate.name}`);
  expect(config.migrations.map((m) => [m.tag, m.new_sqlite_classes])).toEqual([
    ['v1', ['GameRoom']],
    ['v2', ['AlbumGate']],
  ]);
});

// The owner switches the line on once the bucket exists, so both states pass.
test('the bucket line gives a valid binding, switched on or not', () => {
  const uncommented = parse(raw.replace(/^(\s*)\/\/ *(?="r2_buckets")/m, '$1'));
  expect(uncommented.r2_buckets).toEqual([{ binding: 'ALBUM', bucket_name: 'lodgy-album' }]);
  const source = read('./index.ts');
  expect(source).toContain('ALBUM?: R2Bucket');
  expect(read('./route.ts')).toContain('env.ALBUM');
});
