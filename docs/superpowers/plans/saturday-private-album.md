# Saturday: the private album

Spec: `docs/superpowers/specs/2026-12-24-saturday-design.md`, "The private album". This is the first piece of Saturday's part 2, built alone: storage, word, command and client module. Nothing in the game uses it yet; the last section lists what must be connected.

Not touched: `game.ts`, `story.ts`, `packages/client/src/ui`, `ROADMAP.md`. Nothing is deployed or created on Cloudflare. Every picture in a test is made by code, and the owner's word is never written anywhere.

## Shared (`packages/shared/src/album.ts`, exported from the index)

- `ALBUM_LIST_PATH = '/album/list'`, `ALBUM_PHOTO_PATH = '/album/photo'`, `ALBUM_MAX_PHOTOS = 40`, `ALBUM_MAX_WORD = 200` (characters), `ALBUM_GROUP = 'group.jpg'`.
- `ALBUM_NAME`: `/^[a-z0-9][a-z0-9_-]{0,79}\.jpg$/`, the only names stored or served.
- `compareAlbumNames(a, b)`: natural order (`2.jpg` before `10.jpg`), `localeCompare(b, 'en', { numeric: true })`, ties by code unit.
- `interface AlbumList { photos: string[]; group: string | null }`.

## Task 1: the server (`packages/worker`)

`src/album.ts`: `albumResponse(request, deps): Promise<Response>`, with `deps = { word: string | undefined; bucket: AlbumBucket | undefined; attempt: (right: boolean) => Promise<number> }`. `AlbumBucket` is the part of an R2 bucket used: `list({ cursor? })` and `get(key)`. `attempt` returns the seconds to wait, 0 when the try was accepted.

1. Any path that starts with `/album/` is the album's; `/album` alone stays a page (a room may have that name). `route` handles it before the page's files.
2. No bucket, or a word that is missing or blank: 404, always, before anything else. The game runs as today.
3. Only `POST` (405 otherwise) with `Content-Type: application/json` (415 otherwise; this also stops another website from using up a visitor's tries). The word travels in the body only: never in an address or a header, which are logged. Nothing is logged with a word in it.
4. Body: at most 2,048 bytes, counted while reading; JSON `{ word, name? }` with `word` a string of 1 to `ALBUM_MAX_WORD` characters that is not blank. Otherwise 400, which is not a try.
5. The word is compared without regard to capitals, accents' encoding (NFC), extra spaces, curly apostrophes and long dashes, because phones change them; both sides are hashed with SHA-256 and the hashes compared in constant time.
6. Every well-formed request goes through `attempt` before anything is read from the storage. Wait above 0: 429 with `Retry-After`. Wrong: 403. If `attempt` or the storage throws: 503, never the photo. No refusal says anything about the album: its body is only a fixed short text.
7. List: 200 JSON `AlbumList`. All pages of the storage are read; names not matching `ALBUM_NAME` are left out; `group.jpg` is given apart; the rest in `compareAlbumNames` order, at most 40. An empty storage gives an empty list. An unknown album path: 404 after the checks.
8. Photo: `name` must match `ALBUM_NAME` (400 otherwise) and exist (404). 200, `Content-Type: image/jpeg`, the stored bytes. A photo removed from the storage is refused at the next request.
9. Every answer of the album has `Cache-Control: no-store`, `X-Content-Type-Options: nosniff` and `Cross-Origin-Resource-Policy: same-origin`.

`src/albumGate.ts`: `ALBUM_TRIES = 5`, `ALBUM_WAIT = 600` s, `createAlbumGate(storage, now)` with `attempt(right): Promise<number>` and `alarm(): Promise<void>`. One Durable Object (`AlbumGate`, binding `ALBUM_GATE`, migration `v2`) per address.

10. While waiting, every try, right or wrong, returns the seconds left (rounded up, at least 1) and does not lengthen the wait. A right try clears the count and returns 0. A wrong try counts and returns 0; the fifth starts the wait, so the sixth is refused.
11. A count whose last wrong try is 10 minutes old is forgotten. An alarm then deletes the Object's storage.
12. Many tries at the same instant cannot pass more than five: state is read once and changed synchronously. The state is stored before the answer, so a restarted Object still waits.
13. `addressGroup(address)` in `address.ts`: IPv4 as it is, IPv4-mapped IPv6 as its IPv4, other IPv6 by its first 64 bits, since one visitor owns all of those.

`index.ts`: `Env` gets `ALBUM?: R2Bucket`, `ALBUM_WORD?: string`, `ALBUM_GATE`. `wrangler.jsonc`: `run_worker_first` becomes `["/ws", "/album/*"]`, the `ALBUM_GATE` binding and migration `v2` are added, and the `r2_buckets` block (`binding` `ALBUM`, `bucket_name` `lodgy-album`) is there **commented out**: wrangler creates or refuses a missing bucket at deploy, so the owner switches it on after making the bucket. `.gitignore` gets `.dev.vars*`.

Existing tests to change: `config.test.ts` (the worker-first paths; the first binding is still `ROOM`). `route.test.ts` keeps passing, with new cases added.

## Task 2: the command (`scripts/album.mjs`, `scripts/albumLib.mjs`, `npm run album -- <folder> [--dry-run]`)

14. The folder is required, must exist, and must not be inside the repository, links followed. Only its top level is read; it is never written to.
15. Taken: `.jpg .jpeg .png .webp .heic .heif .avif .tif .tiff`, any case. Hidden files are ignored; others are listed as skipped.
16. Stored name: the file's name without its extension, accents removed, lower case, every run of other characters turned into `-`, trimmed, at most 80 characters, plus `.jpg`. Two files with one stored name, a name with nothing left, more than 40 photos besides the group photo, or no photo at all: an error before anything is prepared. `group.*` is the group photo; without one the command says so and goes on.
17. Each photo: turned upright, at most 1600 px on the long side, never enlarged, sRGB, transparent parts white, JPEG quality 82. HEIC and HEIF go through `heic-decode` (already upright), keeping their colour profile for the conversion.
18. Nothing hidden is left: the result is read back and refused if it has any EXIF, XMP, IPTC or colour profile, a comment, or is not a JPEG of the right size.
19. All photos are prepared in memory before the first upload; one bad photo stops everything with its name. No temporary file is written.
20. Upload: `wrangler r2 object put lodgy-album/<name> --pipe --remote --content-type image/jpeg`, one after the other. A failure stops, says which photo, and that running again is safe. `--dry-run` prepares and lists, and uploads nothing. The command says that photos already stored under other names stay, and how to remove one.

## Task 3: the client (`packages/client/src/net/album.ts`)

`createAlbum({ fetch, store, timeout? })`, where `store` is the local storage or null.

- `status(): AlbumStatus`: `closed` (no word), `open`, `wrong`, `wait`, `none` (the server has no album), `offline`. `waitSeconds(): number`.
- `check(word?): Promise<AlbumStatus>`: with a word, tries it; without, tries the remembered one. No word: `closed`, and no request at all.
- `load(): Promise<void>`: loads the photos into memory. `photos(): readonly (Blob | null)[]`, `group(): Blob | null`, `forget()`.

21. The word is kept under `lodgy.album` only once the server has accepted it, and removed when the server says it is wrong. A blank word is no word. Storage that throws is the same as none.
22. 200 with a valid list: `open`. 403: `wrong`. 429: `wait` with `Retry-After`. 404, 405, or an answer that is not the album's: `none`. No network, a timeout (20 s) or 5xx: `offline`. No method ever rejects.
23. `load` checks first when the album is not open, asks for the group photo first, then the others, 3 at a time. `photos()` has one place per listed photo, in order, null until loaded or when it failed; the caller puts a game picture there. A second `load` during the first shares it; after it, only the missing photos are asked for again.
24. A 403 or 429 stops the loading; what is loaded stays. Every request uses `cache: 'no-store'`; an answer that is not `image/jpeg` or is empty is a failure. Nothing is written to the browser's caches or storage except the word.
25. `forget()` empties the word and the photos, and what was still loading is dropped.

## Task 4: guide and checks

A section "The private album" in `docs/hosting-cloudflare.md`. The whole flow run on the local Workers runtime with made-up pictures and a word drawn at random. All checks, then one Opus review of the branch.

## To connect later (in the pull request)

The word's field in the lobby and the menu, the owner-only status, loading during the flight, the street and the door, the change to the photo rule in `ROADMAP.md`.
