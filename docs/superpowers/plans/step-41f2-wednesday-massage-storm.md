# Step 41f-2: Wednesday's massage and the storm

Design: `docs/superpowers/specs/2026-12-24-wednesday-design.md`, sections "41f-2: the massage and the storm", "Money and rewards" and "Controls". It continues step 41f-1. This plan fixes files, names, numbers, rules and tests; the implementers write the code, tests first.

Playable result: from the riad's door the group goes in, plays the rhythm game on six massage tables, has tea with the board, drives home through the storm while the passengers wipe the windscreen, and is home at 23:00. Wednesday is then complete.

## Numbers checked

- One beat is 0.625 s (96 a minute). Every section is a whole number of beats: 40 s = 64, 60 s = 96, 75 s = 120, 15 s = 24, 35 s = 56, 15 s = 24. Together 240 s and 384 beats.
- Moves: 20 + 45 + 85 + 0 + 45 + 5 = 200. The late opening has 25 instead of 10 in the first 32 beats, so 215.
- `BEAT_WINDOW` (0.2 s) is under half a beat (0.3125 s), so no press can belong to two beats.
- Steam: with one passenger 2.5 a second, 40 s to 100; with five 6.5 a second, 15 s. One arm wipes 48 in 4 s of every 12, an average of 4 a second.

## Task 1: rules and server

Files: new `packages/shared/src/story/massage.ts`, `story/massageSong.ts`, `story/windscreen.ts`; `days.ts`, `constants.ts`, `protocol.ts`, `world.ts`; new `packages/server/src/room/massage.ts`, `storm.ts`; `wednesday.ts`, `story.ts`, `room.ts`, `server.ts`.

Day 4 gains two goals after `riad`: `massage` (kind `massage`, venue `riad`, after `riad`) and `storm` (kind `storm`, venue `storm-home`, after `massage`).

**The song** (`massageSong.ts`): `massageSong(late: boolean): SongMove[]`, `SongMove = { beat, lane: 0 | 1 | 2 | 3 }`, fixed data made by a seeded rule and pinned by a test. Never more than two moves on a beat, never the same lane twice on it, pairs only in "drums" and "the last knots", no lane more than three times in a row.

**The rules** (`massage.ts`, pure): `newMassage(late)`, `stepMassage(m, present, dt, rand)`, `pressMove(m, id, lane, press)`, `massageView(m)`, `massageResult(m)`.

1. Parts: `arrival` 20 s, `song` 240 s, `tea` 30 s. At the arrival a friend under 50 health is brought to 50, and 300 dh are taken, cash first, then the bank, never below zero; it counts as Sacha's spending.
2. A press is judged on the player's own device (`off`) and checked with `beatPlausible`, as at the dinner. The press names its lane and beat.
3. A move with no good press within `BEAT_LATE_SECONDS` is missed: 1 health. A press where no move is due costs 1 health, at most once a beat for each friend.
4. Four misses in a row: a yell, at most once every 5 s a friend. The neighbours are the next present friends on each side in the order of the tables; the ends have one. Huu's yell says his phrase.
5. Calm: every friend awake has 8 good moves in a row counted from the last calm: +3 health each, at most five times. A friend who is out does not hold it back.
6. Zero health: the friend is out. The others have 15 s, counted only outside the breath, and need 75 % of the moves asked of them in that time. Rescued: 25 health. Otherwise, or when the song ends: 15 health and -10 happiness. Then 3 s without moves.
7. Two friends out are woken by one good run. The run's time is that of the friend who fainted last.
8. Everyone out at the same moment loses the day by the existing `dayLost`. Alone: the first time cold water after 5 s without the penalty, the second time the day is lost. If everyone is out only because a friend left, the cold water wakes them.
9. This is not `downed`: no timer of 60 s, no revive prompt. The world is `harmless`, so health changes only by these rules, through the week and `applyCarry`.
10. Team score: good moves out of moves asked, everyone present together. Stray presses do not count, nor moves not asked.
11. The end of the song: +10 happiness from 80 %, +5 from 50 %, and -30 tiredness for everyone. The goal is done, and saved by step 47's rule.
12. Tea: `massageResult` has the score, and for each friend the longest run, yells and faints; the titles "Most relaxed" (longest run) and "Loudest" (most yells, none if nobody yelled); a tie goes to the first in table order.
13. A friend who joins gets a free table and plays from the next section. One who reloads has his place, his health and his counts again.
14. A pause stops the song; it resumes on the beat it stopped on.

**The windscreen** (`windscreen.ts`, pure): `newWindscreen()`, `stepWindscreen(w, { passengers, driverWiping, wiping, puddle }, dt)`, `windscreenView(w)`.

15. Steam 0 to 100: 1.5 a second and 1 for each passenger. Wiping: 12 a second an arm, tired after 4 s of wiping, ready 8 s later. A puddle entered above 50 km/h: +50 at once.
16. A driver alone: 0.5 a second, never above 40 from steam, and he wipes for himself with the same arm rule.
17. The storm world: nobody gets out of the car (`lockedSeats` as a world option), no enemies, animals, coins, items or fuel burn, no stops. If the driver leaves, the car stops and the first passenger in join order takes the wheel.
18. The goal is done at the villa's gate. +5 happiness each when the run had no restart at a checkpoint. Then the villa at 23:00, at night, in the rain.
19. Lightning is a time drawn by the server every 25 to 35 s, sent as an event, so that everyone sees it together; the thunder follows 1 to 3 s later.

Messages: client `massagePress { lane, beat, off }`; server `storyState.massage` and `storyState.storm` (steam as a whole number, five times a second at most, tired arms, lightning).

Tests: each numbered rule, with one, two and six friends where the number matters; the song's data pinned; a scripted Wednesday from morning to bed with one and with six friends; leaving, joining and reloading in every part; pause in the middle of a move; every client message refused in the wrong place, with a lane out of range, with a beat of the past, and twice for the same move.

## Task 2: the riad and the storm road

Files: new `packages/shared/src/courses/riadLayout.ts`, `courses/riad.ts`, `courses/storm.ts`; `courses/index.ts`, `reverse.ts` only to export what it already does.

1. `riad`: a closed room of 22 m by 16 m and two floors high, built with `buildRoom` like the palais. The pool, 6 m by 3.5 m, in the middle; six tables in a curve around it with a masseur's place each; a tea place with six seats; the gallery upstairs is scenery. The door is where 41f-1 ends.
2. `storm-home`: `airportHomeDef()` with every rock, roadblock, gate, crate wall, roadworks and pit replaced by plain road of the same length and slope, no stops, coins, pickups or ambient. Mud and bends stay. `airport-home` itself does not change (pin its hash).
3. Eight puddles across the road, 6 m long, at least 150 m apart, none in a bend tighter than 60 m nor within 80 m of the start or the end. Grip in them is 0.6 of the rain's.
4. Tests: no overlaps; every table reachable; a scripted Lodgy drives the whole road at 70 km/h in the rain without leaving it, puddles included; it takes 160 to 200 s; the driver's lane stays free of anything solid.

Changed while building:
- The riad's tables all point north, on a curve round the north of the pool, because a room's solids are not turned.
- Puddles at 299, 832, 1060, 1500, 1900, 2300, 2700 and 3100 m: the first two moved out of bends tighter than 60 m.
- Road bumps stay with the mud and the bends.

## Task 3: the look

Files: new `packages/client/src/render/riadScene.ts`, `riadActing.ts`, `stormScene.ts`, `windscreen.ts`; the manifest, both credits files.

1. The riad from the design's description: sand-pink polished walls, arches and black iron railings with white towels, the deep blue glow of the pool on the ceilings against warm gold light, the banana tree with its flower, the olive tree, cactuses, large pierced lanterns, blue velvet chairs, silver teapot, our own paintings, the glass roof with rain, and the light outside fading during the song. It reuses the courtyard glimpse of 41f-1.
2. Six calm masseurs in plain dark uniforms doing the four moves on the beat: knead, chop, press, stretch. Friends in white bathrobes at the arrival and the tea; on the tables under a large towel up to the shoulders. Drawn with respect: the joke is on the friends.
3. Yell, faint, cold water and the calm's gold light, as functions the interface calls.
4. The storm: rain, about 60 m of view, wet road with shining patches, lightning that lights the road softly over 0.6 s and never twice within 20 s, brighter slowly with reduced motion; the villa's gate and warm windows at the end.
5. The windscreen as one screen-space layer: steam with wiped arcs, water sheets, drops; the same layer in both of the driver's views, weaker for passengers. At 100 a clear patch the size of a hand stays.
6. Budgets as in 41f-1. Models: Sketchfab first, CC0 or CC BY, credited.

## Task 4: the interface

Files: new `packages/client/src/ui/story/massage/` (`lanes.ts`, `massageModel.ts`, `massageUi.ts`), `ui/story/stormUi.ts`, `audio/music.ts`, `soundMap.ts`, `game.ts`.

1. Four lanes over the lower half of the picture, with the masseur's hands visible above. Arrow keys, or D, F, J, K; on a phone four large buttons, two under each thumb, two at once possible.
2. Moves are drawn on the player's own clock from the server's song time, 2 s ahead. The press is judged there and sent with `off`.
3. Health, the friends in table order with their state, the calm's count, the rescue's bar ("Wake Sunil: 9 of 12"), the muffled sound while out.
4. A neighbour's yell shakes the lanes for 1 s, never the timing; with reduced motion a red edge.
5. Our own music, made in code as at the dinner: soft lute and flute, drums, only rain in the breath, soft again.
6. The board at the tea. In the storm: who wipes, whose arm is tired, "Hold F to wipe"; the driver sees his glass and nothing else.
7. Hidden and stopped during a pause; layouts at 1280x720, 844x390 and 667x375.

## Order

Task 1 and task 2 start on their own branches from step 41f-1's rules, because they need only its goals and server. Tasks 3 and 4 start when their agents have finished 41f-1. Then as for 41f-1: join, a scripted Wednesday in the browser, one short review, every check, pictures, roadmap, merge.

## My calls, to change if the owner wants

- The beat of 96 a minute, the riad's size and the puddles' places.
- A reopened day follows step 47's saves: after the massage it opens at the villa with the storm left to drive.
