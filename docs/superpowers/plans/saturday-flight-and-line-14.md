# Saturday, part 2: the flight and Line 14 (pieces that stand alone)

Spec: `docs/superpowers/specs/2026-12-24-saturday-design.md`, "The flight" and "Line 14". The numbers not repeated here are the spec's. The owner asked for a short plan and no wait for a go-ahead.

**In:** the flight's three parts, the choice of the week's moments, the metro and its goodbyes, the six cards, their drawing, a development page.
**Out:** every connection to the game, the week's memory (`week.ts`), the walk home, the album, sounds, Friday, the trolley run, the balloon. Only new files (and the credits, if a model is added). What must be connected is listed in the pull request.

## Global constraints

- New files only: `packages/shared/src/story/homeward/`, `packages/client/src/render/homeward/`, `packages/client/homeward.html`, `docs/`. No existing file changes, `index.ts` of the shared package included.
- The rules are pure: no DOM, no clock, no `Math.random`; a seed and `mulberry32`. A state is plain JSON (no function, Set or Map), so the server can keep it.
- Texts in English, simple, kind. No real brand but "Line 14", whose signs are our own drawing without the operator's logo or typeface. No word, picture or tune of *Big Walk*.
- Nothing blocky: every edge near the camera is rounded.
- Phones: at most 110 draw calls and 450,000 triangles in any frame, pictures being made included.
- Reduced motion: no shake; the white light comes slowly.
- Comments: one line, only for a reason the code does not show. No docblocks.

## Files

`packages/shared/src/story/homeward/`: `types.ts` and `constants.ts` (written with this plan), `moments.ts`, `flight.ts`, `cards.ts`, `metro.ts`, `index.ts`, each with its test.

`packages/client/src/render/homeward/`: `shared.ts` (the way to the rules until `@lodgy/shared` exports them), `homewardKit.ts` (batch and rounded shapes), `homewardPeople.ts` (friends seated or standing), `weekPictures.ts` (the week's pictures), `cabinScene.ts`, `metroScene.ts` (carriage and tunnel), `platformSet.ts` (the white platform), `homewardOverlay.ts` (what is written over the picture), `homewardDemo.ts`, and the page `packages/client/homeward.html` (development only, not in the build).

## Rules: moments (`moments.ts`)

1. `MOMENT_KINDS` is a table by kind: its day, how many friends it names, the numbers it needs with their limits, its weight, its picture, its caption. A new day adds a row and nothing else.
2. `isMoment(value)` accepts only a known kind with its own day, known and different friends in the right count, and finite whole numbers within the limits. What is refused is left out in silence: an older or newer week never breaks the look back.
3. Captions say only what the moment holds. One friend: his name; two: "A and B"; all six: "Everyone"; else commas and "and". One is "1 time", not "1 times".
4. `chooseMoments(moments, { seed, present })` gives 6 to 10 pictures, in the week's order (day, then the table's order, then the list's).
5. Fewer than 6 valid moments: all of them, and general pictures up to 6. 6 or more: no general picture. General captions are true for any group.
6. More than 10: in turn, the heaviest of each day; then, for each present friend not yet named, the heaviest that names him; then the heaviest left, with at most 2 of a kind while other kinds remain. Equal weights are settled by the seed.
7. The same moment twice is shown once. The input is never changed.

## Rules: flight (`flight.ts`)

8. Parts: turbulence 45 s, look back 75 s, landing 30 s; then done, once. Nothing makes it fail or stop, not even nobody there.
9. Turbulence: 40 beats, one a second, the first at 3 s. `flightBeat(flight, id, press)` accepts a present friend's press once a beat, by `beatPlausible` against the flight's clock; false in any other part.
10. A beat is settled `BEAT_LATE_SECONDS` after it. Its miss is the share of present friends who did not press. The things that fly are `floor(misses × 0.4)`, at most 12: never fewer than before.
11. The beats go round the water, the blanket and the paper bag. A thing slips when fewer than half the present friends press on its beat, and is back at its next good one.
12. The look back: the pictures of `chooseMoments`, chosen when it begins, share the 75 s equally, 7.5 to 12.5 s each. Luiz sleeps from 2 s in.
13. The landing: Luiz wakes at 5 s, complains about the coffee at 11 s, the wheels touch at 20 s, done at 30 s. Each is told once.
14. A large step passes every event in order; a step of 0 changes nothing.

## Rules: cards (`cards.ts`)

15. `cardsFor(ids, moments, facts, seed)` gives each friend a card: an id, a title, a number, its unit. No two cards have the same id or title.
16. A title is a row of a table: it says for a friend how strongly it suits him, with the true number, or that it does not apply. "The most", "champion" and "star" need more than each of the other five, and more than 0. A thing that happened twice counts twice. "Every" needs all of it. Nothing that did not happen is named, and nothing unkind: a fall or a loss is told as style.
17. At least 6 titles are true for anybody, whatever the numbers, so six friends always get six. The strongest pairs of friend and title are taken first.
18. `cardLine(card)` writes the number: "300 dh", "1 time", "2 times".

## Rules: metro (`metro.ts`)

19. The order: Luiz first when he is there, then Huu, who needs time at his piano (the spec's change of 2026-12-25), then the others by the seed. `metroView` never tells who is next, nor the order or the seed.
20. The first stop opens 10 s in, the next ones every 24 s. The doors are open for 15 s at most. `leaveTrain(metro, id)` works only for the friend whose colour is lit, with the doors open.
21. He then walks 2 s out to the platform, and the doors close in 1 s. If he has not gone after 15 s, he is walked out. If he goes early the train rides longer: the next stop keeps its time.
22. Until the doors have closed he is seen and heard; from then on `canMeet(a, b)` is false between him and anybody, for good. It is true only between two who are still on the train or at its open doors.
23. `lastWord(metro, id, word)`: his last emote, phrase or line, only while his doors are open; the last one is kept and shown.
24. The instruments left are the friends still aboard less one, at most 5: none for the last friend.
25. Who disconnects before his stop has no stop, but his place is kept: if he comes back before it, he has it again; if it has passed, he is given a new one among those to come. Who disconnects at his stop is gone when the doors close, which happens at once. A newcomer is given a place at random among those to come, Luiz the first and Huu the first after him; who has left the train is never let back in. When the last ones aboard disconnect, the train waits 30 s for them (`METRO_GRACE_SECONDS`), then is done. The same wait follows when the last one aboard gets off while others are away. `joinMetro` says 'train' or 'street'. With the carriage empty, always 'street'.
26. Without Luiz's player: `TAXI_LINE` at the start. Alone: one stop. When the carriage is empty and the doors are closed: done, once.
27. A large step passes every event in order.

## Drawing

28. Both scenes are seen from the side like the trolley run: x along, y up, the camera at +z looking toward −z, 9 m high at most, never turned. The near wall is cut away.
29. **Cabin:** a rounded cabin with bins, a warm strip of light, six seats in a row facing right, six large rounded windows behind them. Luiz has the fourth. The windows are holes on one long picture outside, so the week goes by outside the plane, across all six. In the turbulence: dark cloud, flicker, shake, things in the air; Luiz's water, blanket and bag are seen held or slipping. In the look back the lights go down and the pictures light the faces. At the landing: Paris before dawn, a dark skyline with small lights; Luiz stands up well.
30. **Week pictures:** small sets with the game's own models and the friends in their clothes, each drawn once into a texture, at most one a frame.
31. **Carriage:** rounded, clean, benches, poles, hanging handles, one wide door in the middle of the far wall, a strip map above it with a dot for each stop, tunnel lights passing. Each friend stands with his suitcase. The light above the door takes the friend's colour (`PLAYER_COLOURS` by his place in `CHARACTER_IDS`).
32. **White platform:** beyond the door, white floor, curved white wall, a bench, a sign with the friend's name, light that eats the far end. For those aboard it is what is seen through the door. For the one who left, the train slides away empty and he stands alone, then all goes white.
33. **Overlay:** the beat ring and its big button, the caption, the card, the 15 s, his three ways to say a last word, the taxi line; clear of the notch and the thumbs.
34. Everything a scene makes, it frees.

## Tests

- One for each rule from 1 to 27 at least; `chooseMoments` and `cardsFor` also over 500 random weeks: always 6 to 10, always six different titles, each checked against the week by the test's own sums.
- Scripted groups of six, two, one (Luiz) and one (not Luiz) from the first beat to the empty train; a group that does nothing gets there too.
- With the real models, at a phone's size: rule 28's limits over the whole flight and the whole ride, every window and figure in the picture, dispose.
- Looks and feel: pictures, for the owner to judge.
