# Step 41g-2, second half: the balloon flight connected to Friday

Design: `docs/superpowers/specs/2026-12-24-friday-design.md`, "41g-2: in the air", "With one to six friends", "Saving", "Controls". The pieces and their rules: `step-41g2-in-the-air.md` (rules F1 to F17, B1 to B6), kept as they are. This plan only connects them.

Playable result: the ride from the lanes ends at the take-off instead of "The flight is coming soon". The group flies the four stops, sees the sunrise, lands, and is home at 11:00 with the clothes it won back.

## Rules

1. Friday gets a second morning goal after `shuttle`: `flight`, "Get your clothes back from the sky", kind `flight`, venue `balloon`, after `shuttle`. It is done when the flight's `done` effect comes. A missed shuttle cannot happen, so the flight always follows.
2. The flight takes `missing` and `late` from Friday's morning. `Clothes kind` becomes `Garment` in one table with a test that covers every kind. A friend alone has at least four things, as today.
3. The world is built once for the whole flight, with no enemies, vehicles, coins or random items. The clock and the needs stop, as in the lanes. The flight owns health while it runs; the usual downed rules are off, and so is fall damage.
4. Each tick on the server, in this order: move the basket (`setBasket(basketY(f))`), carry those who stand in it, step the physics, step the walking, `stepFlight`, apply its effects. The predictor does the same moves from `drift.t` and `basketY`, advanced between snapshots, so that a rider sees no steps.
5. A friend for whom `flightPose` gives a place is held there; his input moves nothing.
6. `lost` loses the day, by the existing rule and as the design says: a line that says why, then Friday starts again from the alarm.
7. Messages from a client: `flightBurner { take }`, `flightBurn { way }`, `flightGrab { what }`, `flightHelp { id }`. Each goes through the existing rate limit and is ignored when untimely or malformed.
8. `storyState.flight` is `flightView(f, viewer)` for each friend, sent on change and at least twice a second; times in it are whole or rounded to 0.1 s.
9. After `done`: the ending line, the villa by day at clock 120, everyone dressed from his own wardrobe, as 41g-1 does. What was not fetched shows on him for the whole morning: on the flight, in the photo, on the board and on the sand. Tiredness +30 stays once.
10. Reloading brings a friend back where the flight has him. Joining and leaving follow F14 and F16. The admin's pause stops everything, the burner and the clocks included.
11. Saving: nothing before the return, as today. A week saved by 41g-1 on a Friday afternoon opens with `flight` counted as done.
12. The four moments worth remembering (falls, things won back by whom, late, the photo) go into the day's summary; Saturday's list of moments is not built here.

## Task 1: rules, server, prediction

Files: `packages/shared/src/index.ts`, `courses/index.ts`, `story/days.ts`, `protocol.ts`, `world.ts`, `player.ts`, `predictor.ts`; `packages/server/src/room/friday.ts`, new `room/flight.ts`, `story.ts`, `room.ts`, `server.ts`; `packages/client/src/prediction/gate.ts`.

Tests: each rule above; a whole flight by six, two and one friend through the room; a server and a predictor given the same inputs agree within 5 cm through a burn up, a burn down and a jump; everyone down; one leaves while carrying; reload under the parachute; pause during a burn; the week from 41g-1.

## Task 2: the scene and the screen

Files: `packages/client/src/render/flight/shared.ts` (import from `@lodgy/shared`), `game.ts`, `render/conditions.ts`, new `packages/client/src/ui/story/friday/flightUi.ts`, `soundMap.ts`.

1. `flightScene` built behind the ride's cut, its `look()` and exposure every frame, freed afterwards. The game draws the friends; what they wear follows the flight.
2. Time left and the horn; burner with up and down; grab; help; bag; the ring where a jump will land; the photo's flash; the board; Luiz's complaints; Huu's phrase on a fall.
3. On a phone: up and down are two large buttons only while one holds the burner; jump keeps its place; 844x340 and 667x375 without anything covered.
4. Sounds: burner, wind by height, horn, cloth, shutter. Everything heard is also shown.
5. Reduced motion: no sway of the picture, `parachuteAt(..., true)`.
6. Budgets: phone 110 calls and 450k, desktop 180 and 1.2M, with six friends in the running game.

## Order

Task 1 commits the types first; task 2 starts then. After both: a scripted Friday from the alarm to the bed, flight included, at 1280x720 and 667x375; one short review; every check; pictures; roadmap; merge.
