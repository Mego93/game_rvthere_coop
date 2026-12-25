import { existsSync } from 'node:fs';
import { readdir, readFile, realpath, stat } from 'node:fs/promises';
import { extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import decodeHeic from 'heic-decode';
import sharp from 'sharp';

// Copies of packages/shared/src/album.ts, which a script cannot import; a test keeps them equal.
export const ALBUM_MAX_PHOTOS = 40;
export const ALBUM_GROUP = 'group.jpg';
export const ALBUM_NAME = /^[a-z0-9][a-z0-9_-]{0,79}\.jpg$/;
export const compareAlbumNames = (a, b) => a.localeCompare(b, 'en', { numeric: true }) || (a < b ? -1 : a > b ? 1 : 0);

const BUCKET = 'lodgy-album';
const LONG_SIDE = 1600;
const TYPES = new Set(['.jpg', '.jpeg', '.png', '.webp', '.heic', '.heif', '.avif', '.tif', '.tiff']);
const ICC_CHUNK = 65519;
const USAGE = 'Usage: npm run album -- <folder> [--dry-run]';

export function parseAlbumArgs(argv, env) {
  const folders = argv.filter((arg) => !arg.startsWith('--'));
  const unknown = argv.some((arg) => arg.startsWith('--') && arg !== '--dry-run');
  if (unknown || folders.length !== 1 || !folders[0]) return { error: USAGE };
  // Without "--", npm keeps --dry-run to itself; it must still upload nothing.
  return { folder: folders[0], dryRun: argv.includes('--dry-run') || env.npm_config_dry_run === 'true' };
}

export async function checkFolder(folder, repoRoot) {
  const real = await realpath(folder).catch(() => {
    throw new Error(`The folder does not exist: ${folder}`);
  });
  if (!(await stat(real)).isDirectory()) throw new Error(`This is not a folder: ${folder}`);
  const path = relative(await realpath(repoRoot), real);
  const outside = path === '..' || path.startsWith(`..${sep}`) || isAbsolute(path);
  if (!outside) throw new Error('The folder is inside the repository. Keep your photos outside it.');
  return real;
}

export function storedName(file) {
  const stem = file
    .slice(0, file.length - extname(file).length)
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '-')
    .replace(/^[-_]+/, '')
    .slice(0, 80)
    .replace(/[-_]+$/, '');
  return stem ? `${stem}.jpg` : null;
}

export function planAlbum(files) {
  const byName = new Map();
  const skipped = [];
  for (const file of [...files].sort()) {
    if (file.startsWith('.')) continue;
    if (!TYPES.has(extname(file).toLowerCase())) {
      skipped.push(file);
      continue;
    }
    const name = storedName(file);
    if (!name) throw new Error(`No letter or digit is left in the name "${file}". Rename it.`);
    const other = byName.get(name);
    if (other) throw new Error(`"${other}" and "${file}" would both be stored as ${name}. Rename one.`);
    byName.set(name, file);
  }
  if (byName.size === 0) throw new Error('No photo found at the top level of the folder.');
  const entries = [...byName].map(([name, file]) => ({ file, name })).sort((a, b) => compareAlbumNames(a.name, b.name));
  const photos = entries.filter((entry) => entry.name !== ALBUM_GROUP);
  if (photos.length > ALBUM_MAX_PHOTOS) {
    throw new Error(`${photos.length} photos; the album holds at most ${ALBUM_MAX_PHOTOS} besides the group photo.`);
  }
  return { photos, group: entries.find((entry) => entry.name === ALBUM_GROUP) ?? null, skipped };
}

export function withIccProfile(jpeg, icc) {
  const count = Math.ceil(icc.length / ICC_CHUNK);
  const segments = Array.from({ length: count }, (_, i) => {
    const chunk = icc.subarray(i * ICC_CHUNK, (i + 1) * ICC_CHUNK);
    const head = Buffer.concat([Buffer.from([0xff, 0xe2, 0, 0]), Buffer.from('ICC_PROFILE\0'), Buffer.from([i + 1, count])]);
    head.writeUInt16BE(head.length - 2 + chunk.length, 2);
    return Buffer.concat([head, chunk]);
  });
  return Buffer.concat([jpeg.subarray(0, 2), ...segments, jpeg.subarray(2)]);
}

// sharp cannot decode HEVC, so the pixels come from libheif and the profile is put back for sharp to convert.
async function fromHeic(input, icc) {
  const { data, width, height } = await decodeHeic({ buffer: input });
  const jpeg = await sharp(Buffer.from(data.buffer, data.byteOffset, data.byteLength), { raw: { width, height, channels: 4 } })
    .flatten({ background: '#ffffff' })
    .jpeg({ quality: 100, chromaSubsampling: '4:4:4' })
    .toBuffer();
  return { source: icc ? withIccProfile(jpeg, icc) : jpeg, width, height };
}

export async function preparePhoto(input) {
  const meta = await sharp(input).metadata();
  const { source, width, height } =
    meta.compression === 'hevc' ? await fromHeic(input, meta.icc) : { source: input, width: meta.width, height: meta.height };
  const output = await sharp(source)
    .rotate()
    .resize({ width: LONG_SIDE, height: LONG_SIDE, fit: 'inside', withoutEnlargement: true })
    .flatten({ background: '#ffffff' })
    .toColourspace('srgb')
    .jpeg({ quality: 82 })
    .toBuffer();
  const long = Math.max(width, height);
  const short = Math.min(width, height);
  const expected = Math.min(long, LONG_SIDE);
  await checkClean(output, expected, Math.max(1, Math.round((short * expected) / long)));
  return output;
}

// APP0 is the plain JFIF header; every other application segment and comments may hide something.
function hasExtraSegment(jpeg) {
  let at = 2;
  while (at + 4 <= jpeg.length && jpeg[at] === 0xff) {
    const marker = jpeg[at + 1];
    if (marker === 0xda) return false;
    if (marker === 0xfe || (marker > 0xe0 && marker <= 0xef)) return true;
    at += 2 + jpeg.readUInt16BE(at + 2);
  }
  return true;
}

export async function checkClean(jpeg, long, short) {
  const meta = await sharp(jpeg).metadata();
  if (meta.format !== 'jpeg') throw new Error('the result is not a JPEG');
  if (meta.exif || meta.xmp || meta.iptc || meta.icc || meta.hasProfile || meta.comments?.length || hasExtraSegment(jpeg)) {
    throw new Error('the result still holds hidden information');
  }
  const sides = [meta.width, meta.height];
  if (Math.max(...sides) !== long || long > LONG_SIDE || Math.abs(Math.min(...sides) - short) > 1) {
    throw new Error('the result does not have the right size');
  }
}

export const putArgs = (name) => ['r2', 'object', 'put', `${BUCKET}/${name}`, '--pipe', '--remote', '--content-type', 'image/jpeg'];

export function wranglerRunner(repoRoot, spawn) {
  const wrangler = join(repoRoot, 'node_modules', 'wrangler', 'bin', 'wrangler.js');
  return (args, input) =>
    new Promise((done, fail) => {
      if (!existsSync(wrangler)) return fail(new Error('wrangler is not installed: run npm install'));
      const child = spawn(process.execPath, [wrangler, ...args], {
        cwd: repoRoot,
        stdio: ['pipe', 'inherit', 'inherit'],
        env: { ...process.env, WRANGLER_SEND_METRICS: 'false' },
      });
      let pipeError;
      child.stdin.on('error', (error) => {
        pipeError = error;
      });
      child.on('error', fail);
      child.on('close', (code, signal) => {
        if (code !== 0) fail(new Error(code === null ? `wrangler was stopped by ${signal}` : `wrangler exited with code ${code}`));
        else if (pipeError) fail(pipeError);
        else done();
      });
      child.stdin.end(input);
    });
}

async function prepareAll(folder, entries) {
  const prepared = [];
  for (const { file, name } of entries) {
    try {
      prepared.push({ file, name, data: await preparePhoto(await readFile(join(folder, file))) });
    } catch (error) {
      throw new Error(`Could not prepare "${file}": ${error.message}. Nothing was uploaded.`);
    }
  }
  return prepared;
}

export async function runAlbum({ argv, env, cwd, repoRoot, log, error, run }) {
  const parsed = parseAlbumArgs(argv, env);
  if ('error' in parsed) {
    error(parsed.error);
    return 1;
  }
  try {
    const folder = await checkFolder(resolve(cwd, parsed.folder), repoRoot);
    const entries = await readdir(folder, { withFileTypes: true });
    const hidden = (entry) => entry.name.startsWith('.');
    const plan = planAlbum(entries.filter((entry) => !entry.isDirectory()).map((entry) => entry.name));
    const skipped = [...plan.skipped, ...entries.filter((entry) => entry.isDirectory() && !hidden(entry)).map((entry) => `${entry.name}/`)];
    for (const name of skipped) log(`Skipped: ${name}`);
    if (!plan.group) log('No group photo (a file named "group"); going on without one.');
    const prepared = await prepareAll(folder, plan.group ? [...plan.photos, plan.group] : plan.photos);
    for (const { file, name, data } of prepared) log(`${file} -> ${name} (${Math.ceil(data.length / 1024)} KB)`);
    if (parsed.dryRun) {
      log('Dry run: nothing was uploaded.');
    } else {
      for (const [i, { file, name, data }] of prepared.entries()) {
        log(`Uploading ${name} (${i + 1} of ${prepared.length})`);
        try {
          await run(putArgs(name), data);
        } catch (cause) {
          throw new Error(`The upload of "${file}" (${name}) failed: ${cause.message}. Running the command again is safe.`);
        }
      }
      log(`Done: ${prepared.length} uploaded.`);
    }
    log('Photos already stored under other names stay in the album. To remove one:');
    log(`  npx wrangler r2 object delete ${BUCKET}/<name> --remote`);
    return 0;
  } catch (cause) {
    error(cause.message);
    return 1;
  }
}
