# Step 46: shooter-style interface, first-person hands, realistic items

Design: [round 4](../specs/2026-12-22-round4-design.md), step 46. Mockups: shown to the owner on 2026-12-22, following their reference screenshot. Our own look throughout: no Counter-Strike art, emblem, font file or model. Ends at `needs sign-off`.

## Part A: the interface

### Look

- No panel behind HUD numbers. A dark gradient at the top (120 px) and bottom (170 px) edge keeps them readable; every text has the existing glass text shadow.
- One HUD colour: saffron `#ffb84a` as token `--hud`; white for names and secondary text; `--glass-good` friends, `--glass-bad` enemies and danger. Rubik for numbers, Inter for text.
- Sizes scale with the viewport height: `clamp` between the 375 px phone and 1080 px. At 1080 px: health and rounds 52-56 px, cash 46 px, radar 280 px, faces 72 px.
- Menus, shops, results and the lobby keep their structure in this step but take the square dark style with saffron accents.

### Layout (existing element ids stay where the element still exists, so the layout tests keep their meaning)

| Place | Content | Element |
|---|---|---|
| Top left | Round radar, 2.5 px ring, player in the middle, friends green, enemies red, route, goal marker; north up as now | `hud-minimap` |
| Under it | Place name: story spot or area, else the course or stage name | `hud-place` (new) |
| Top centre | Friends' faces with a health line and name, three each side of the clock; the clock (run or race time); under it day and hour, or the medal target, or the distance left | `hud-team` (new), replaces `hud-compass` |
| Top right | Feed: at most 5 lines, 5 s each | `hud-feed` (new) |
| Bottom left | Cash with the shop key when a shop is in reach; in story mode the cash in dh, else coins in $ | `hud-cash` (new) |
| Bottom, left of centre | Health with an underline; shield beside it; power-up timers small above | `hud-health`, `hud-combat` |
| Bottom centre | Emblem: an eight-pointed star in a ring on a thin line; while driving or riding, the gear | `hud-emblem` (new) |
| Bottom, right of centre | Rounds when armed on foot; in a vehicle: speed, then fuel and condition | `hud-ammo` (new), `hud-dashboard`, `hud-vehicle` |
| Right edge | Handgun (when owned) and the three slots as silhouettes with their key; the selected one larger and named; empty slots faint | `hud-slots` |
| Centre | Crosshair: green plus, 18 px; opens to four lines while moving or for 0.2 s after a shot; hidden in third person when unarmed | `hud-crosshair` |
| Centre, below | Message bar, 2 px saffron ends: prompt, else checkpoint or seat toast for 3 s, else the new goal for 5 s | `hud-prompt-text`, `hud-prompt-hold`, `hud-seat-toast` |
| Hold Tab | Scoreboard | `scoreboard` (new) |

- The compass arrow to the goal moves onto the radar's ring as a saffron notch.
- Fuel and condition also show on foot (without the seat label) within 15 m of the vehicle, with a jerrycan or toolbox selected or in the hands, or when either is under 25 %. Venues that hide the car keep them hidden.
- On a story outing the line under the clock is the day and hour and the distance left, and the crew's coins stand beside the dirhams where the course has coins or a shop counter.
- Story needs (hunger, mood, energy) become three small icons with thin bars above the cash; the goal panel goes into the scoreboard, and its phone buttons stay.
- Golf and the race timer keep their own views, restyled; the race clock is the centre clock.
- Phone: radar 96 px, faces 34 px without names, numbers 26 px, the feed at most 2 lines, clear of the safe areas and of every touch button; tapping the faces opens and closes the scoreboard.
- Faces: `render/facePortraits.ts` renders each friend's own human (their skin, hair, glasses, hat) once to a 128 px image per look and caches it by the look key; the lobby cards use the same pictures. If WebGL or the files are missing, the initial on the player's colour.

### Facts the server adds (`shared` and `server`)

- `EventMessage` gains optional `byId` (the friend who revived, on `revive`) and `killed?: true` (on `shot`, when the hit was the last). Old clients ignore both.
- `Tally { knockouts: number; revives: number; downs: number }` per player, kept by the room across stage changes and reconnects, reset when a new run or a new story day starts.
- A new server message `{ type: 'tally'; players: Record<string, Tally & { ping: number }> }`, sent on change and at most once per second, and every 3 s for the ping. Ping is the time from the server's `ping` to the client's `pong`, rounded, 0 before the first.

### Files

- New in `client/src/ui/hud/`: `feed.ts` (pure list with times), `teamView.ts` (pure), `scoreboard.ts` and `scoreboardView.ts` (pure), `placeName.ts` (pure), `crosshair.ts` (pure gap), `silhouettes.ts` (inline SVG per item, drawn for this game).
- Changed: `hud.ts` (split so no file passes 350 lines), `hudModel.ts`, `minimap.ts`, `dashboard.ts`, `combatView.ts`, `theme.ts`, `hudTest.ts`, `touchUi.ts`, `story/storyHud.ts`, `golf/golfHud.ts`, `race/*`, `shopMenu.ts`, `results.ts`, `characterPicker.ts`, `controls.ts` (Tab), `keyboard.ts`, `shared/protocol.ts`, `shared/world.ts`, `server/room/room.ts`.
- `controls.ts` lists Tab as "Scoreboard"; Tab never moves the focus while playing, and does in menus.

### Tests

1. Feed: order, 5 lines, 5 s expiry, names and colours for shot with `killed`, stab, downed, revive with `byId`; a missed shot adds nothing.
2. Team view: three each side for 1 to 6 players, self first, downed countdown, health line; absent friends in story mode are faint.
3. Scoreboard view: rows, sorting by knockouts then name, goals below, `ping` 0 shown as a dash.
4. Tally on the server: a knockout counts for the shooter, revives and downs, survives a stage change and a reconnect, resets on a new run; the message rate.
5. Protocol: parse and reject for the new message and fields.
6. `hudLayout.spec.ts`: rewritten to the new places with the same promises: nothing overlaps, everything inside the safe areas, touch targets at least 44 px, at 667x375, 844x390, 1280x720 and 1920x1080, in every existing mode plus `hudtest=board`.
7. Text contrast of `--hud` on the gradient at least 3:1 for the large numbers and 4.5:1 for small text.

Each existing HUD, story, golf and smoke test that looks up a moved element changes; the implementer names them.

## Part B: models

- Assets come from the round 4 search (`setA`): each has a key in `MODEL_MANIFEST`, credits in all three places, and passes the per-model budget tests.
- `render/viewHands.ts`: first-person forearms and hands in the friend's sleeve colour (skin for the tee) and skin, holding the handgun, or the item in hand, or empty and lowered. A small walk sway (off with "Vehicle sway" off), recoil 0.12 s on a shot. Replaces `viewGun.ts`. At most 3 draw calls.
- The same handgun and knife models go in the third-person hands (`handItem.ts` grips re-measured).
- Enemies: three outfits, chosen by `enemy.id % 3`: jacket with beanie and bandana (now), plate vest with ski mask, hoodie with cap and scarf. Karambit for the second. Client only.
- Items and props: a new model replaces the old one where the search says it is clearly better; sizes and colliders stay.
- Buggy: the new side-by-side model with six seats, wheels that spin and steer, a phone version. Physics and seats unchanged; a seat may move visually to match a cushion.

Tests: manifest and credits; hands hidden in third person, when seated, downed or in golf; recoil timing; the outfit per id; grips; buggy seats within 5 cm of a cushion; phone files chosen on phones.

## Tasks

1. [x] Server facts: events, tally, ping (tests 4, 5).
2. [x] The interface on desktop and phone (tests 1, 2, 3, 6, 7), with screenshots of every mode.
3. [ ] Models: hands, gun, knives, items, enemy outfits, buggy (part B tests), with screenshots.
4. [ ] Short review, ROADMAP, full checks, merge.
