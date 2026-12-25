# Hosting Lodgy Co-op on Cloudflare

The game runs on Cloudflare as one Worker (the page and the front door) plus one Durable Object per room (the simulation). It stays online without your computer. Rooms live in memory and end when everyone leaves, when Cloudflare restarts the room's object, or when you deploy a new version.

## What you need

- A Cloudflare account (you have one).
- The **Workers Paid** plan ($5 per month) is recommended. Durable Objects also work on the Free plan, but its daily quota (about 100,000 requests a day) is used up after roughly 1.5 hours of one busy 6-player room.
- Node 22.12 or later and a copy of this repository on your own computer.

## First deploy

```bash
git pull
npm install
npx wrangler login
npm run deploy:cf
```

`npx wrangler login` opens a browser so you can authorise your Cloudflare account. `npm run deploy:cf` builds the page, prepares the physics library for Workers, and deploys. When it finishes it prints an address like `https://lodgy-coop.<your-subdomain>.workers.dev`. Open it, create a room, and share the room's address with friends.

The first deploy asks you to choose a free `workers.dev` subdomain if you have none. A custom domain can be added later in the Cloudflare dashboard (Workers, your worker, Settings, Domains).

## Day to day

| What | Command |
|---|---|
| Deploy a new version (ends every running room) | `npm run deploy:cf` |
| Watch live logs | `cd packages/worker && npx wrangler tail` |
| Roll back to the previous version | `cd packages/worker && npx wrangler rollback` |
| Try it locally on the Cloudflare runtime | `npm run dev:worker` then open `http://localhost:8787/` |

## The private album

The photos of Saturday's ending live in private storage (Cloudflare R2) on your account. The storage has no public address. Only the game's server reads it, and it hands out a photo only to someone who gives the secret word. **All of this is optional:** without storage, without photos or without a word, the game runs as before and shows its own pictures.

Everyone recognisable in a photo should have agreed to it.

### Set it up (once, about 15 minutes)

Do this on your own computer, in the repository's folder (every command below runs from there), after `npm install` and `npx wrangler login`.

1. **Turn on R2.** In the Cloudflare dashboard, open Storage & databases, R2, Overview and complete the checkout for the R2 subscription. The free monthly allowance (10 GB, 1 million writes, 10 million reads) is far more than 41 small photos need.
2. **Create the private bucket:**

   ```bash
   npx wrangler r2 bucket create lodgy-album
   ```

   If wrangler offers to add the bucket to your configuration, answer no: step 4 does it.
3. **Check that it is private.** A new bucket is. This command must say that public access is disabled:

   ```bash
   npx wrangler r2 bucket dev-url get lodgy-album
   ```

   Never turn on "Public Development URL" for this bucket and never connect a domain to it: either one would let strangers read the photos without the word.
4. **Connect the bucket to the game.** In `packages/worker/wrangler.jsonc`, remove the `//` in front of the `"r2_buckets"` line, then commit and push that change (the GitHub action deploys what is on GitHub, not what is on your computer). Do this only after step 2: if the line is active and the bucket is missing, a deploy can fail or create the bucket by itself.
5. **Deploy:** `npm run deploy:cf`. If you deploy with the GitHub action instead and it is refused, add the account permission **Workers R2 Storage: Edit** to the token it uses.
6. **Choose the word and set it on the server:**

   ```bash
   npx wrangler secret put ALBUM_WORD --cwd packages/worker
   ```

   Type the word when it asks; it is not shown. It works at once, without another deploy, and nobody can read it back afterwards, not even you. Never put it in a file, in the command itself, in a room's name or in the game's chat.

   Use **three or four unrelated words**, not one common word or anything a stranger could guess about you. Capitals and extra spaces do not matter; accents do. At most 200 characters.

### Fill it

Put about 20 photos (at most 40) in a folder **outside the repository**. They are shown in the order of their file names, so `1 pool.jpg`, `2 camp.heic`, `10 plane.jpg` works. Name the last one, the group photo, `group` (`group.jpg`, `group.heic`...).

First look at what would happen, without sending anything:

```bash
npm run album -- "/path/to/your/photos" --dry-run
```

Then upload:

```bash
npm run album -- "/path/to/your/photos"
```

The command makes each photo at most 1600 px wide or high, turns iPhone photos into JPEG, removes everything hidden in the file (place, date, camera) and uploads the result. Your own files are not changed. It cannot remove what can be **seen**: a street sign, a ticket, a date printed on the picture. The file name is kept in a simple form (`1-pool.jpg`) and friends who know the word could find it, so leave addresses and full names out of it.

Running it again replaces the photos with the same name. If it stops half way, run it again.

### Take a photo out

Running the command without a photo does **not** remove it from the storage. Remove it by name:

```bash
npx wrangler r2 object delete lodgy-album/1-pool.jpg --remote
```

Or in the dashboard: R2, `lodgy-album`, select the photo, Delete. From then on the server refuses it. A friend who has already loaded it keeps it on the screen until the page is closed. Your original is untouched.

### Change the word, or close the album

- **Change it:** run `npx wrangler secret put ALBUM_WORD --cwd packages/worker` again. Each friend types the new one once. Each device first tries the old word it remembers, and that counts as a wrong try: friends on the same Wi-Fi may have to wait 10 minutes. So change it well before you play, not during the evening.
- **Close the album:** `npx wrangler secret delete ALBUM_WORD --cwd packages/worker`. The photos stay stored and nobody can see them.

### Good to know

- After 5 wrong tries, an internet address waits 10 minutes, even with the right word. Friends on the same Wi-Fi share one address, so one friend's mistakes can make the others wait.
- The first deploy with the album adds a small new kind of object (it counts the wrong tries). Cloudflare does not allow `wrangler rollback` to a version from before that deploy. Later rollbacks work as usual.
- `npm start`, `npm run share` and `npm run dev` have no album: they always use the game's own pictures.

## What it costs (numbers read from Cloudflare's documentation, November 2026)

- Durable Object requests: 1 million per month included, then $0.15 per million. Incoming WebSocket messages are billed 20 to 1; outgoing messages are free.
- Duration: $12.50 per million GB-seconds, billed for 128 MB while a room is active; 400,000 GB-seconds per month included.
- A 6-player room at 60 inputs a second costs about **$0.016 per active hour**. A room nobody is in costs nothing, because its object is evicted.
- The Workers Paid plan itself is $5 per month.

Always check Cloudflare's pricing page before relying on these numbers, since they change.

## Protect yourself from surprise bills (do this once)

The server limits connections per room and per address, but it cannot limit one visitor across many rooms. Cloudflare can:

1. **Durable Objects spending limit** (works on the address you get from the first deploy): a monthly cap across your whole account. Once reached, affected operations are refused ("Exceeded the account's spending cap for Durable Objects") until the next billing period; nothing is deleted. Set it by following Cloudflare's page "Durable Objects: Spending limits" (https://developers.cloudflare.com/durable-objects/platform/spend-management/), which has the dashboard steps and the `cf` command.
2. **Rate limiting rule on `/ws`** (only if you later add your own domain): WAF rules apply to a domain you own on Cloudflare, not to a `*.workers.dev` address. With a custom domain, add a rate limiting rule matching the path `/ws` (Dashboard, Security, WAF, Rate limiting rules). The Free plan only allows a 10-second period (for example 5 requests per 10 seconds per IP); paid plans allow longer periods. Until you add a domain, rely on the spending limit above.

## What players see when something restarts

- If Cloudflare restarts a room's object, or you deploy, every player in that room loses the connection. The page shows "Reconnecting...", reconnects, and then reports that the room no longer exists. Everyone returns to the home page and creates a new room.
- A room that is empty for a while is removed by the server, as on the Node server.

## Limits worth knowing

- One room is one Durable Object, which is single-threaded: a 6-player room uses a few percent of its CPU, so rooms do not slow each other down.
- The per-address connection cap is counted per room (12, the same as the room's own limit), so it does not add protection beyond the room cap, and every IPv6 address counts as a separate visitor.
- Anyone can open a connection from any website (there are no accounts or cookies); abuse is handled by the two dashboard settings above.
- Static files are served by Cloudflare, so cache headers and content types differ slightly from the Node server. The game does not depend on them.

## Running it without Cloudflare

`npm start` still runs the whole game on your own computer on one port, and `npm run share` shares it through a quick tunnel. The Node server and the Cloudflare Worker use the same game code and the same page.
