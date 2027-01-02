# Step 41h-4: the car return and the lounge connected to Saturday

Design: `docs/superpowers/specs/2026-12-24-saturday-design.md`: "The car return", "The lounge", "The side view", "Rewards and costs", "Joining, leaving, pausing and saving". The finished pieces and their rules: `saturday-car-return-and-lounge.md`, kept as they are unless a rule below says otherwise. The stage they plug into: `step-41h2-trolley-connect.md`.

**Playable result:** the Lodgy stops in the return bay, the man from Avide inspects it and the bill is paid, the friends film in the lounge, Luiz slides off his chair, and the trolley run starts. On computer and phone, for one to six friends.

## Decisions

- Both are **side stages** (`SIDE_KINDS`: `trolley`, `carReturn`, `lounge`): the room steps them in place of a world. The car return is not seen from the side, but it needs the same: no world, its own camera, its own words.
- The car return keeps **its own parking**, already built and looked at; `render/saturdayBay.ts` stays what one drives into. The cut between the two is a fade. Named in the PR as the owner's call.
- The friends stand in the car return and use emotes; they do not walk there. In the lounge they walk left and right at the lounge's 2.6 m/s; no jump or crouch (nothing to jump on).

## Rules: server and shared

1. `packages/shared/src/index.ts` exports `story/carReturn` and `story/lounge`. The two client `shared.ts` files go; their importers read `@lodgy/shared`.
2. `days.ts`, day 7: new kind and goal between `returnCar` and `plane`: `{ id: 'lounge', label: 'Film in the lounge', kind: 'lounge', after: 'returnCar' }`; `plane` gets `after: 'lounge'`.
3. `protocol.ts`: `SIDE_KINDS = ['trolley', 'carReturn', 'lounge']`. `SideView = TrolleyView | CarReturnSideView | LoungeSideView`, told apart by `kind`; `SideEffect = RunEffect | InspectionEffect | LoungeEffect`.
   - `CarReturnSideView = { kind: 'carReturn', inspection: InspectionView, friends: { id: CharacterId, place: 0..5 }[] }`.
   - `LoungeSideView = { kind: 'lounge', lounge: LoungeView }`.
   - Both are checked on arrival as strictly as `isTrolleyView` is. Numbers are rounded to 0.01 on the server (times and positions; not scores, which are whole). Six friends: no bigger than a normal snapshot.
   - New client message `{ type: 'pose', choice: 0 | 1 | 2, took: number }`, checked as `gesture` is (`took` finite, at least 0), with the same rate limit as `gesture`.
4. `room/carReturnStage.ts`: `createCarReturnStage({ seed, fuel, condition, friends })`; `room/loungeStage.ts`: `createLoungeStage({ seed, friends, suits })`. `SideStage` gains two optional members: `pose?(playerId, choice, took)` and `waits?: true`. `createSideStage` takes one tagged union of what each kind needs, so the room still does not know which stage it is; `StoryHost.buildSide` takes the same union.
5. **The start waits:** a stage with `waits` is not stepped until every connected player has said `loaded` since the stage began, at most 10 s of running time. Snapshots go out meanwhile (the first picture stands still). Once begun it never waits again, whoever joins. Both new stages wait; the trolley run stays as it is. While it waits, inputs are still taken from the queue and answered, and dropped; so are poses. The room keeps the set of who has loaded: it is emptied in `swapSide`, and a player is taken out of it by `hold`, `rejoin` and `kick`; `loaded` counts during a pause too.
6. Car return: a friend stands at the lowest free place (0 to 5), keeps it while connected and frees it when he leaves. Everyone connected may emote. Inputs are ignored. The stage gives the rules the present friends in `CHARACTER_IDS` order, and hands that order on with `done`, so that what is paid is what the sheet shows.
7. Lounge: `move` is `moveX`, `use` is `use`; `pose` is kept until the next step, then used once, the latest wins. Emotes: a friend whose role is `free`, or Luiz while not leaning, outside the slide. A friend who leaves and returns is where he was (the rules keep him). Who joins anew as another character is that character.
8. `story.ts`: the chain is `airport` drive → `carReturn` → `lounge` → `trolley`. One helper says whether `away` is a side stage, used wherever `'trolley'` is tested today (`left`, `returned`, `complain`, clocks). `swapSide` disposes the stage before it. `stepSide` sends a snapshot only if `side === stage` after `afterSide`, as `stepOnce` does for a world. `villaStep` returns `'road' | 'lounge' | 'plane' | null`; `toPlane()` no longer marks `returnCar`.
   - The drive ends one second after the car stands in the bay, straight into the car return with the kept `{ fuel, condition }`. The "coming soon" line and its 6 s go, with `Trip.soon` and `wait()`; the plane's own "coming soon" stays.
   - On the inspection's `done`: `week = settleReturn(week, present, bill)`, then `goalDone(returnCar)`, then the save every finished goal has, then the lounge. `settleReturn` already gives a free return's 5: the effect's `happiness` is not added again. Nothing is paid before `done`: a room that dies during the inspection has the drive again.
   - On the lounge's `done`: each present friend gets the effect's `happiness`, `goalDone(lounge)`, the save, then the trolley run.
   - The saved week's `lastComplain` is never later than its `clock` (clamped in `keep()`), or Luiz could not complain in the next room.
   - `suits` are the characters whose `week.friends[id].outfit` is set.
   - The absent friends' "is at the WC" line is said once, at the drive, and again only if the villa's gate leads straight to an airport stage.
9. Reopened weeks: the villa's gate leads, with today's 5 s, to the first of `carReturn` (the drive), `lounge`, `plane` still pending. A week saved by the step before with `plane` done and no `lounge` goal: `lounge` counts as done with nothing given (in `resumeGoals`, beside `flew`). One with `returnCar` done and `plane` pending starts with the lounge.
10. Pausing stops both, their clocks and the wait of rule 5.

## Rules: client

11. `side/carReturnPlace.ts` and `side/loungePlace.ts` are `SidePlace`s beside `trolleyPlace.ts`, with pure parts (blend, controls, hints, sounds, own movement) in `carReturnModel.ts` and `loungeModel.ts`, tested. `sideRun.ts` picks by kind. A side stage that follows another replaces it: the old one is disposed, the new one's cover is up before the next frame, `loading` and `loaded` are sent again. `startSide` in `game.ts` loses its `if (side) return`, and disposes the old run before it creates the new one. `sideRun.push` ignores a view whose `kind` is not its own. The cover fades out in 0.4 s, at once with reduced motion. `SIDE_TITLES` in `main.ts`: "The car return", "Film in the lounge".
12. `SidePlace` gains an optional `exposure` (1 when absent), for `RETURN_LOOK`. `createReturnPlace` gets the renderer, applies `RETURN_LOOK` with `applyConditions`, the sky, and the 26 m shadow box, as `returnDemo.ts` does; the shared part moves into one function both use. All of it is undone or disposed at the end: after the stage the villa looks as before.
13. Car return: figures stand on `WAITING[place]` and turn to the man, as in the demo. No buttons, no hint. The lounge's files are fetched in the background while it runs.
14. Lounge: the pose buttons, keys 1/2/3, send `pose`. `createLoungeOverlay` takes `now(): number` (seconds, a clock that adds each frame only while the game is not halted) and `canPose(): boolean`, asked before the pose is marked answered; the likes count on the same clock. `SideRunDeps` gains `blocked(): boolean` (halted, a menu or the chat open) and its `send` takes `pose`. The key listener ignores events from INPUT, SELECT and TEXTAREA, and those with ctrl, meta or alt. The stage's own `Use` button is shown to those who can use it, named for what it does (`Film`, `Light`, `Put down`, `Complain`), and hidden for the star and the one filming. The overlay's own hint is the only one. The button for moaning is shown to Luiz in the car return, not in the lounge, where `use` does it; on a computer Z still complains there, as a bubble only, which does not count as leaning in.
15. Own movement in the lounge is moved ahead of the server: the inputs not yet answered are replayed on the newest own `x` (or the picture's `x` for the one filming) with the rules' speeds and limits, in `loungeAhead(...)`. Not for the star, Luiz, in the slide or `done`, nor before the stage has begun (`intro` with the whole `LOUNGE_INTRO_SECONDS` left). With 50 ms and 100 ms of delay each way the own place stays within 5 cm of the server's for steady input.
16. What a friend says (Luiz's complaint by the button) and emotes show in both: the scenes get `say(id, text)`, and the lounge `emote(id, emote)`. In the lounge the overlay stands below the friends' faces (`--lane-below`), on a phone clear of stick, buttons, notch and menu. The return sheet is clear of the menu button and the faces. The server's toast stands above the poses, the hint and the man's words.
17. Sounds, from files already in the game: return: tap `impact`, sigh `whoosh`, note `click`, bill `purchase`, or `fanfare` when free; lounge: video `shutter`, good pose `pickup`, bad or missed pose `boo`, phone or light taken `click`, likes `clap`, slide `aie`, call `chime`. At most one of each kind in 0.15 s. Everything is also seen. None when muted.
18. Budgets with six friends in the running game: phone 110 calls and 450,000 triangles, desktop 180 and 1.2 M.
19. `saturday.html` keeps working for both pieces.

## After `main` brought the way home (step 41h-3)

20. The way home's stages share `SideBuild`, `enterSide` and the client's `stageSwap`. The chain is `airport` drive, `carReturn`, `lounge`, `trolley`, `flight`, `home`. `SaturdayView.soon` goes: nothing says "coming soon" any more.
21. The week's moments the flight looks back at are filled: `carCost` (who paid, the total; 0 for a free return) and one `video` for each friend who starred (his best likes, at least 1).

## Existing tests that change

- `story/saturdayDay.test.ts` (the goals' list, `plane` after `lounge`, four statuses), `room.friday.test.ts` line 618, and in `room.saturday.test.ts` line 526, "at 8:00 at the villa…" and "is the goal after the car…": the list has `lounge`.
- `room.saturday.test.ts`: the `arrive` helper no longer waits for `soon`; it plays the car return and the lounge, or starts from a week whose `lounge` is done. "ends when the car stands a second in the return bay, and waits 6 s before the villa" becomes: then the car return. "the whole of Saturday" plays all four stages. "reopened with the car given back" leads to the lounge. "reopened with Luiz at the plane" stays as it is.
- `room.sideMenu.test.ts`: `onTheTrolley` stops in the car return now; renamed.
- `saturdayModel.test.ts` for the road's "coming soon" line, and the tests of both pieces for the import path only.
- No other expectation changes.

## Tasks

**Task 1, shared and server** (rules 1 to 10), tests first. Cases:
1. each stage by itself: join, leave, places, emotes, pose kept once, `waits`;
2. the chain through the room with six, two, one and Luiz alone, ending at the plane's door; after each `stage` message no side snapshot of an earlier kind arrives, with the swap on a snapshot tick and off it;
3. the bill: half a tank and a dented car charge exactly `returnBill`'s total, cash before bank, nobody below zero, Alexander's `lastSpend`; a full and clean car charges nothing and gives 5 plus the goal's own happiness; with a total that does not divide, after a reload, each pays what the sheet shows;
4. the lounge's 5 happiness at a mean of 60, none at 59;
5. the star's `pose` messages through the room count; those of another friend, out of time or malformed do not;
6. saved after `returnCar` and after `lounge`; reopened from each; the old week of rule 9; Luiz complains in the car return, the week is reopened in a new room, and he can complain again; a room closed in the middle of the inspection has charged nothing;
7. the wait of rule 5: all loaded, one never loads (10 s), a pause meanwhile, a joiner after the start;
8. leaving and coming back in each stage, the last friend leaving, a star leaving.

**Task 2, client** (rules 11 to 19), tests first for the pure parts. Then the real game (`npm run dev`, a saved week placed on Saturday, bots or several pages) from the bay to the trolley run, at 1280x720 and 667x375, with every picture looked at in full size, and draws and triangles read in the running game.

**End:** review of the whole branch, every check, `ROADMAP.md` (row 41h-4, decisions, `needs sign-off`), pull request.
