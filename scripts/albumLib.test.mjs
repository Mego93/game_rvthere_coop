import { EventEmitter } from 'node:events';
import { mkdir, mkdtemp, readdir, rm, stat, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { PassThrough } from 'node:stream';
import { fileURLToPath } from 'node:url';
import decodeHeic from 'heic-decode';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as shared from '../packages/shared/src/album.ts';
import { HEIC_SAMPLE } from './albumHeicSample.mjs';
import * as lib from './albumLib.mjs';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
let temp;
beforeAll(async () => {
  temp = await mkdtemp(join(tmpdir(), 'album-test-'));
});
afterAll(async () => {
  await rm(temp, { recursive: true, force: true });
});

const picture = (width = 40, height = 30, background = { r: 10, g: 120, b: 200 }) =>
  sharp({ create: { width, height, channels: 3, background } });
const jpeg = (width, height) => picture(width, height).jpeg().toBuffer();

async function folderOf(files) {
  const folder = await mkdtemp(join(temp, 'f-'));
  for (const [name, data] of Object.entries(files)) await writeFile(join(folder, name), data);
  return folder;
}

const pixel = async (data, x, y) => {
  const { data: raw, info } = await sharp(data).raw().toBuffer({ resolveWithObject: true });
  const at = (y * info.width + x) * info.channels;
  return [...raw.subarray(at, at + 3)];
};

const segment = (marker, body) => {
  const head = Buffer.from([0xff, marker, 0, 0]);
  head.writeUInt16BE(body.length + 2, 2);
  return Buffer.concat([head, body]);
};
const withSegment = (data, marker, body) => Buffer.concat([data.subarray(0, 2), segment(marker, body), data.subarray(2)]);

async function run(argv, runner) {
  const lines = [];
  const calls = [];
  const code = await lib.runAlbum({
    argv,
    repoRoot,
    cwd: temp,
    env: {},
    log: (line) => lines.push(line),
    error: (line) => lines.push(line),
    run: runner ?? (async (args, input) => calls.push({ args, input })),
  });
  return { code, calls, text: lines.join('\n') };
}

describe('agreement with the shared package', () => {
  it('has the same limits, group name and pattern', () => {
    expect(lib.ALBUM_MAX_PHOTOS).toBe(shared.ALBUM_MAX_PHOTOS);
    expect(lib.ALBUM_GROUP).toBe(shared.ALBUM_GROUP);
    expect(lib.ALBUM_NAME.source).toBe(shared.ALBUM_NAME.source);
    expect(lib.ALBUM_NAME.flags).toBe(shared.ALBUM_NAME.flags);
  });
  it('orders names the same way', () => {
    const names = ['10.jpg', '2.jpg', 'b.jpg', 'a-1.jpg', 'a_1.jpg', '02.jpg', 'a10.jpg', 'a9.jpg'];
    expect([...names].sort(lib.compareAlbumNames)).toEqual([...names].sort(shared.compareAlbumNames));
  });
});

describe('parseAlbumArgs', () => {
  it('reads the folder and --dry-run', () => {
    expect(lib.parseAlbumArgs(['x'], {})).toEqual({ folder: 'x', dryRun: false });
    expect(lib.parseAlbumArgs(['--dry-run', 'x'], {})).toEqual({ folder: 'x', dryRun: true });
  });
  it('keeps a dry run that npm swallowed', () => {
    expect(lib.parseAlbumArgs(['x'], { npm_config_dry_run: 'true' })).toEqual({ folder: 'x', dryRun: true });
  });
  it('rejects no folder, two folders and unknown options', () => {
    for (const bad of [[], ['--dry-run'], ['a', 'b'], ['a', '--dryrun'], ['']]) {
      expect(lib.parseAlbumArgs(bad, {})).toHaveProperty('error');
    }
  });
});

describe('the folder', () => {
  it('must exist and be a folder', async () => {
    await expect(lib.checkFolder(join(temp, 'absent'), repoRoot)).rejects.toThrow('does not exist');
    const folder = await folderOf({ 'a.jpg': 'x' });
    await expect(lib.checkFolder(join(folder, 'a.jpg'), repoRoot)).rejects.toThrow('not a folder');
  });
  it('must not be the repository or inside it, links followed', async () => {
    await expect(lib.checkFolder(repoRoot, repoRoot)).rejects.toThrow('inside the repository');
    await expect(lib.checkFolder(join(repoRoot, 'scripts'), repoRoot)).rejects.toThrow('inside the repository');
    const link = join(temp, 'link-in');
    await symlink(join(repoRoot, 'scripts'), link, 'junction');
    await expect(lib.checkFolder(link, repoRoot)).rejects.toThrow('inside the repository');
  });
  it('accepts a sibling whose name starts like the repository', async () => {
    const repo = join(temp, 'repo');
    await mkdir(repo);
    await mkdir(`${repo}-photos`);
    await mkdir(join(repo, '..inner'));
    await expect(lib.checkFolder(`${repo}-photos`, repo)).resolves.toContain(`${basename(repo)}-photos`);
    await expect(lib.checkFolder(join(repo, '..inner'), repo)).rejects.toThrow('inside the repository');
  });
});

describe('storedName', () => {
  it('cleans the name', () => {
    expect(lib.storedName('Été à la Plage (2).JPEG')).toBe('ete-a-la-plage-2.jpg');
    expect(lib.storedName('IMG_1234.heic')).toBe('img_1234.jpg');
    expect(lib.storedName('  --_a - b._ .png')).toBe('a-b.jpg');
    expect(lib.storedName(`${'a'.repeat(79)} bcd.png`)).toBe(`${'a'.repeat(79)}.jpg`);
    expect(lib.storedName(`${'a'.repeat(100)}.png`)).toBe(`${'a'.repeat(80)}.jpg`);
  });
  it('gives null when nothing is left', () => {
    expect(lib.storedName('___ ().jpg')).toBeNull();
    expect(lib.storedName('日本.jpg')).toBeNull();
  });
  it('only gives names the server accepts', () => {
    for (const name of ['Été.jpg', '_x_.png', `${'é '.repeat(90)}.tif`]) {
      expect(lib.storedName(name)).toMatch(shared.ALBUM_NAME);
    }
  });
});

describe('planAlbum', () => {
  it('takes the picture types in any case, skips the rest, ignores hidden files', () => {
    const types = ['a.JPG', 'b.jpeg', 'c.Png', 'd.webp', 'e.HEIC', 'f.heif', 'g.avif', 'h.tif', 'i.TIFF'];
    const plan = lib.planAlbum([...types, 'notes.txt', 'film.mov', '.DS_Store', '._a.jpg']);
    expect(plan.photos.map((photo) => photo.file)).toEqual(types);
    expect(plan.skipped).toEqual(['film.mov', 'notes.txt']);
    expect(plan.group).toBeNull();
  });
  it('orders by stored name and sets the group photo apart', () => {
    const plan = lib.planAlbum(['10.jpg', '2.png', 'Group.HEIC']);
    expect(plan.photos.map((photo) => photo.name)).toEqual(['2.jpg', '10.jpg']);
    expect(plan.group).toEqual({ file: 'Group.HEIC', name: 'group.jpg' });
  });
  it('refuses two files with one stored name', () => {
    expect(() => lib.planAlbum(['Été.jpg', 'ete.png'])).toThrow(/Été\.jpg.*ete\.png|ete\.png.*Été\.jpg/);
    expect(() => lib.planAlbum(['group.jpg', 'group.png', 'a.jpg'])).toThrow('group.jpg');
  });
  it('refuses a name with nothing left', () => {
    expect(() => lib.planAlbum(['().jpg'])).toThrow('().jpg');
  });
  it('allows 40 photos besides the group photo, not 41', () => {
    const forty = Array.from({ length: 40 }, (_, i) => `${i}.jpg`);
    expect(lib.planAlbum([...forty, 'group.jpg']).photos).toHaveLength(40);
    expect(() => lib.planAlbum([...forty, '40.jpg'])).toThrow('40');
  });
  it('refuses no photo at all', () => {
    expect(() => lib.planAlbum(['a.txt', '.hidden.jpg'])).toThrow('No photo');
  });
});

describe('preparePhoto', () => {
  const clean = async (data) => {
    const meta = await sharp(data).metadata();
    expect(meta.format).toBe('jpeg');
    for (const key of ['exif', 'xmp', 'iptc', 'icc']) expect(meta[key]).toBeUndefined();
    expect(meta.hasProfile).toBe(false);
    expect(data.includes('Exif')).toBe(false);
    expect(data.includes('MADE-UP')).toBe(false);
    return meta;
  };

  it('removes the place, date and camera', async () => {
    const input = await picture()
      .withExif({
        IFD0: { Make: 'MADE-UP-CAMERA' },
        IFD2: { DateTimeOriginal: '2001:02:03 04:05:06' },
        IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '1/1 2/1 3/1' },
      })
      .jpeg()
      .toBuffer();
    expect((await sharp(input).metadata()).exif).toBeDefined();
    const output = await lib.preparePhoto(input);
    await clean(output);
    expect(output.includes('2001:02:03')).toBe(false);
  });
  it('removes XMP and a comment', async () => {
    const xmp = '<?xpacket begin=""?><x:xmpmeta xmlns:x="adobe:ns:meta/">MADE-UP-PLACE</x:xmpmeta>';
    const input = withSegment(await picture().withXmp(xmp).jpeg().toBuffer(), 0xfe, Buffer.from('MADE-UP-COMMENT'));
    expect((await sharp(input).metadata()).xmp).toBeDefined();
    await clean(await lib.preparePhoto(input));
  });
  it('turns the picture upright', async () => {
    const half = await picture(30, 40, '#ff0000').png().toBuffer();
    // Stored 60 x 40 with red on the left; orientation 6 shows it as 40 x 60 with red on top.
    const input = await picture(60, 40, '#0000ff')
      .composite([{ input: await sharp(half).resize(30, 40).toBuffer(), left: 0, top: 0 }])
      .withMetadata({ orientation: 6 })
      .jpeg()
      .toBuffer();
    const output = await lib.preparePhoto(input);
    const meta = await clean(output);
    expect([meta.width, meta.height]).toEqual([40, 60]);
    expect((await pixel(output, 20, 5))[0]).toBeGreaterThan(200);
    expect((await pixel(output, 20, 55))[2]).toBeGreaterThan(200);
  });
  it('shrinks to 1600 px on the long side', async () => {
    const meta = await clean(await lib.preparePhoto(await jpeg(4000, 3000)));
    expect([meta.width, meta.height]).toEqual([1600, 1200]);
  });
  it('never enlarges', async () => {
    const meta = await clean(await lib.preparePhoto(await jpeg(40, 30)));
    expect([meta.width, meta.height]).toEqual([40, 30]);
  });
  it('makes transparent parts white', async () => {
    const input = await sharp({ create: { width: 20, height: 20, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .png()
      .toBuffer();
    expect(await pixel(await lib.preparePhoto(input), 10, 10)).toEqual([255, 255, 255]);
  });
  it('takes webp, tiff, avif and grey pictures', async () => {
    for (const input of [
      await picture().webp().toBuffer(),
      await picture().tiff().toBuffer(),
      await picture().avif().toBuffer(),
      await picture().toColourspace('b-w').jpeg().toBuffer(),
    ]) {
      const meta = await clean(await lib.preparePhoto(input));
      expect(meta.space).toBe('srgb');
    }
  });
  it('writes quality 82', async () => {
    const noisy = await sharp({ create: { width: 64, height: 64, channels: 3, noise: { type: 'gaussian', mean: 128, sigma: 40 } } })
      .png()
      .toBuffer();
    const expected = await sharp(noisy).jpeg({ quality: 82 }).toBuffer();
    expect((await lib.preparePhoto(noisy)).equals(expected)).toBe(true);
  });
  it('decodes HEIC and converts its Display P3 colours to sRGB', async () => {
    const { data, width } = await decodeHeic({ buffer: HEIC_SAMPLE });
    const stored = [...data.subarray((8 * width + 16) * 4, (8 * width + 16) * 4 + 3)];
    const linear = (v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
    const encoded = (v) => {
      const c = Math.min(1, Math.max(0, v));
      return Math.round(255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055));
    };
    const [r, g, b] = stored.map(linear);
    const expected = [
      encoded(1.22494 * r - 0.22494 * g),
      encoded(-0.04206 * r + 1.04206 * g),
      encoded(-0.01964 * r - 0.07864 * g + 1.09827 * b),
    ];
    expect(expected[0] - stored[0]).toBeGreaterThan(10);

    const output = await lib.preparePhoto(HEIC_SAMPLE);
    const meta = await clean(output);
    expect([meta.width, meta.height]).toEqual([32, 64]);
    const top = await pixel(output, 16, 8);
    top.forEach((value, i) => expect(Math.abs(value - expected[i])).toBeLessThanOrEqual(6));
    const bottom = await pixel(output, 16, 56);
    expect(bottom[2]).toBeGreaterThan(bottom[0] + 100);
  });
  it('splits a large colour profile over several segments', async () => {
    const icc = Buffer.alloc(65519 * 2 + 5, 7);
    const tagged = lib.withIccProfile(await jpeg(8, 8), icc);
    expect((await sharp(tagged).metadata()).icc.equals(icc)).toBe(true);
  });
  it('refuses a broken file', async () => {
    await expect(lib.preparePhoto(Buffer.from('not a picture'))).rejects.toThrow();
  });
});

describe('checkClean', () => {
  it('accepts a bare JPEG of the right size', async () => {
    await expect(lib.checkClean(await jpeg(40, 30), 40, 30)).resolves.toBeUndefined();
  });
  it('refuses metadata, a profile, a comment, another format and another size', async () => {
    const bare = await jpeg(40, 30);
    const bad = [
      await picture().withExif({ IFD0: { Make: 'x' } }).jpeg().toBuffer(),
      await picture().withXmp('<?xpacket begin=""?><x:xmpmeta xmlns:x="adobe:ns:meta/"/>').jpeg().toBuffer(),
      await picture().withIccProfile('p3').jpeg().toBuffer(),
      withSegment(bare, 0xed, Buffer.from('Photoshop 3.0\0')),
      withSegment(bare, 0xfe, Buffer.from('hello')),
      await picture().png().toBuffer(),
    ];
    for (const data of bad) await expect(lib.checkClean(data, 40, 30)).rejects.toThrow();
    await expect(lib.checkClean(bare, 30, 40)).rejects.toThrow('size');
    await expect(lib.checkClean(await jpeg(1700, 100), 1700, 100)).rejects.toThrow('size');
  });
});

describe('the command', () => {
  it('uploads each prepared photo in order, the group photo too', async () => {
    const folder = await folderOf({ '10.jpg': await jpeg(), '2.png': await picture().png().toBuffer(), 'group.jpg': await jpeg(), 'x.txt': 'x' });
    const before = await Promise.all((await readdir(folder)).map(async (name) => [name, (await stat(join(folder, name))).mtimeMs]));
    const { code, calls, text } = await run([folder]);
    expect(code).toBe(0);
    expect(calls.map((call) => call.args)).toEqual(
      ['2.jpg', '10.jpg', 'group.jpg'].map((name) => [
        'r2', 'object', 'put', `lodgy-album/${name}`, '--pipe', '--remote', '--content-type', 'image/jpeg',
      ]),
    );
    for (const call of calls) expect((await sharp(call.input).metadata()).format).toBe('jpeg');
    expect(text).toContain('x.txt');
    expect(text).toContain('wrangler r2 object delete lodgy-album/');
    const after = await Promise.all((await readdir(folder)).map(async (name) => [name, (await stat(join(folder, name))).mtimeMs]));
    expect(after).toEqual(before);
  });
  it('takes a relative folder, and says there is no group photo', async () => {
    const folder = await folderOf({ 'a.jpg': await jpeg() });
    const { code, calls, text } = await run([basename(folder)]);
    expect(code).toBe(0);
    expect(calls).toHaveLength(1);
    expect(text).toContain('No group photo');
  });
  it('uploads nothing on a dry run, but still prepares', async () => {
    const folder = await folderOf({ 'a.jpg': await jpeg() });
    const good = await run([folder, '--dry-run']);
    expect([good.code, good.calls.length]).toEqual([0, 0]);
    expect(good.text).toContain('a.jpg');
    await writeFile(join(folder, 'b.jpg'), 'broken');
    expect((await run([folder, '--dry-run'])).code).toBe(1);
  });
  it('uploads nothing when one photo is bad, and names it', async () => {
    const folder = await folderOf({ 'a.jpg': await jpeg(), 'z-bad.jpg': 'broken' });
    const { code, calls, text } = await run([folder]);
    expect([code, calls.length]).toEqual([1, 0]);
    expect(text).toContain('z-bad.jpg');
  });
  it('stops at a failed upload, says which, and that running again is safe', async () => {
    const folder = await folderOf({ 'a.jpg': await jpeg(), 'b.jpg': await jpeg(), 'c.jpg': await jpeg() });
    let count = 0;
    const { code, text } = await run([folder], async () => {
      if (++count === 2) throw new Error('wrangler exited with code 1');
    });
    expect([code, count]).toEqual([1, 2]);
    expect(text).toContain('b.jpg');
    expect(text).toContain('safe');
  });
  it('fails with the usage without a folder', async () => {
    const { code, text } = await run([]);
    expect(code).toBe(1);
    expect(text).toContain('npm run album');
  });
});

describe('wranglerRunner', () => {
  const fake = (finish) => {
    const seen = {};
    const spawn = (command, args, options) => {
      const child = new EventEmitter();
      child.stdin = new PassThrough();
      const chunks = [];
      child.stdin.on('data', (chunk) => chunks.push(chunk));
      Object.assign(seen, { command, args, options, chunks });
      setImmediate(() => finish(child));
      return child;
    };
    return { seen, spawn };
  };

  it('runs the wrangler of the repository without a shell and pipes the picture', async () => {
    const { seen, spawn } = fake((child) => child.emit('close', 0, null));
    await lib.wranglerRunner(repoRoot, spawn)(['r2'], Buffer.from('picture'));
    expect(seen.command).toBe(process.execPath);
    expect(seen.args).toEqual([join(repoRoot, 'node_modules', 'wrangler', 'bin', 'wrangler.js'), 'r2']);
    expect(seen.options.shell).toBeFalsy();
    expect(seen.options.env.WRANGLER_SEND_METRICS).toBe('false');
    expect(Buffer.concat(seen.chunks).toString()).toBe('picture');
  });
  it('fails on a bad exit, a signal and a start error', async () => {
    for (const finish of [
      (child) => child.emit('close', 1, null),
      (child) => child.emit('close', null, 'SIGINT'),
      (child) => child.emit('error', new Error('nope')),
    ]) {
      await expect(lib.wranglerRunner(repoRoot, fake(finish).spawn)([], Buffer.from('x'))).rejects.toThrow();
    }
  });
  it('survives a closed pipe and reports the failure', async () => {
    const closed = (code) =>
      fake((child) => {
        child.stdin.emit('error', Object.assign(new Error('write EPIPE'), { code: 'EPIPE' }));
        child.emit('close', code, null);
      }).spawn;
    await expect(lib.wranglerRunner(repoRoot, closed(1))([], Buffer.from('x'))).rejects.toThrow('code 1');
    await expect(lib.wranglerRunner(repoRoot, closed(0))([], Buffer.from('x'))).rejects.toThrow('EPIPE');
  });
});
