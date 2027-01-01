# Saturday, part 1: the car return and the lounge (pieces that stand alone)

Spec: `docs/superpowers/specs/2026-12-24-saturday-design.md`, "The car return" and "The lounge". The owner asked for a short plan and no wait for a go-ahead.

**In:** the rules and the drawing of both, for one to six friends, and a development page to try them.
**Out:** every connection to the game. Only new files, and nothing imported from pull request 64 (not merged): the lounge keeps its own small copies of what it takes from it.
**[call]** marks what the spec leaves open and the plan decides.

## Files

| Folder | Files |
|---|---|
| `packages/shared/src/story/carReturn/` | `constants.ts`, `cost.ts`, `inspection.ts`, `lines.ts`, `index.ts` |
| `packages/shared/src/story/lounge/` | `constants.ts`, `videos.ts` (who stars, where he walks, poses, passers-by), `lounge.ts` (the state and its step), `score.ts`, `lines.ts`, `loungeBots.ts` (scripted friends for the tests and the page), `index.ts` |
| `packages/client/src/render/carReturn/` | `returnSet.ts`, `returnPeople.ts`, `returnScene.ts`, `returnOverlay.ts`, `returnDemo.ts`, `shared.ts` |
| `packages/client/src/render/lounge/` | `loungeLight.ts`, `loungeBatch.ts`, `loungeKit.ts`, `loungeSet.ts`, `loungeProps.ts`, `loungePeople.ts`, `loungeScene.ts`, `loungeOverlay.ts`, `loungeAssets.ts`, `loungeDemo.ts`, `shared.ts` |
| `packages/client/` | `saturday.html` (`?piece=return` or `?piece=lounge`; not in the build) |

`shared.ts` re-exports the rules by relative path, because `packages/shared/src/index.ts` may not be edited. Names must not clash with anything `@lodgy/shared` exports already.

## The car return: rules

Units: metres, seconds, whole dirhams. The car's frame: nose to −z, x to its right, y up, origin on the ground under its middle. Half length 2.25, half width 0.88.

1. `fuelCost(fuel)`: 0 from 0.7 up, else `round(400 * (0.7 - fuel) / 0.7)`. `conditionCost(health)`: 0 from 0.8 up, else `round(600 * (0.8 - health) / 0.8)`. Inputs are clamped to 0..1.
2. `returnBill({ fuel, health })` gives `{ fuel, condition, total, free }`; `free` when both are 0.
3. `splitBill(total, present)` gives a whole amount for each; the first friends in order pay the 1 dh that does not divide. No friend present: nothing.
4. `settleReturn(week, present, bill)` returns a new week: each pays with `payCashThenBank`; when the total is above 0 Alexander's `lastSpend` is the week's clock, present or not; `free` gives each present friend +5 happiness, at most 100.
5. The inspection lasts 45 s and needs nobody. `newInspection({ fuel, health, seed })`, `stepInspection(inspection, dt, present): InspectionEffect[]`, `inspectionView(inspection)`. The state is plain data.
6. The route, `INSPECTION_STOPS` in order: `greet`, `tyre-front-left`, `bonnet`, `tyre-front-right`, `fuel`, `boot`, `scratch`, `verdict`. He walks between them at 1.5 m/s round the car, never nearer than 0.45 m to it, and faces what he looks at. `inspectorAt(t)` gives `{ x, z, yaw, act, stop }`, with `act` one of `walk`, `talk`, `tap`, `write`, `sigh`, `crouch`, `point`. It never jumps.
7. The verdict has at least 6 s. The last 3 s fade: `view.fade` from 0 to 1.
8. Effects: `line` (text), `tap`, `sigh`, `note` (he sticks a note on the car at that stop: at `fuel` when fuel costs, at `bonnet` and `boot` when condition costs, always at `scratch`), `bill` once at the verdict, `done` once at the end with the bill, the shares of those present then, and the happiness (5 or 0).
9. Lines: the kind of result picks the set, the seed picks the line. The scratch line is always said. Results: `perfect`, `fuel`, `dents`, `both`, and `wreck` when the total is 800 or more.

### Lines

| When | Lines |
|---|---|
| greet | "Good morning. Nobody touch the vehicle. I have already started." · "Ah. You are the Lodgy. We have talked about you." · "Please stand behind the line. There is no line. Imagine one." |
| tyre-front-left | "Hm. Round. We will note it as round." · "This tyre has seen things." |
| bonnet, condition free | "I see my face in it. I look disappointed." · "Clean. Suspiciously clean." |
| bonnet, condition costs | "This was one piece when it left." · "Interesting. The bonnet is now also on the side." |
| tyre-front-right | "*sigh*" · "The other one was rounder." |
| fuel, free | "Seventy per cent or more. I had a speech ready." · "Enough fuel. My morning is ruined." |
| fuel, costs | "This is not a tank. This is a souvenir of a tank." · "You returned it with the smell of fuel. We charge for the rest." |
| boot, condition free | "There is sand. It was here before. I remember the sand." · "One olive. I will let the olive pass." |
| boot, condition costs | "It opens. It was not supposed to open like that." · "Half of the Agafay is in here." |
| scratch, always | "And THIS scratch… was already there. Still. I wanted you to see that I saw it." · "One scratch. It is ours. I made it. We do not talk about it." |
| perfect | "Nothing to pay. In nineteen years this has never happened. I need to sit down." · "Perfect. I will tell my wife. She will not believe me." |
| fuel only | "The car is fine. The tank is a feeling. Sign here." · "You brought back everything except the fuel." |
| dents only | "Full tank, for a car nobody will want to drive." · "It has character now. Character is extra." |
| both | "I will need a second page." · "Fuel, dents, my trust. The first two are on the bill." |
| wreck | "I gave you a car. You have given me a story." · "Which one of you was driving? No. Do not tell me. I want to imagine it." |

## The lounge: rules

The lane: x from −8 to 8, the friends at z = 0. Friends walk at 2.6 m/s and pass through each other **[call: the game's own walking replaces this when connected]**.

10. `newLounge({ seed, present, suits })` with `present` in join order and `suits` who bought one; `stepLounge(lounge, dt, inputs, present): LoungeEffect[]`; `loungeView(lounge)`. `LoungeInput` is `{ move: -1..1, use: boolean, pose?: { choice: 0 | 1 | 2, took: number } }`. The state is plain data: no function in it.
11. Phases: `intro` 3 s, then `video` 25 s and `likes` 3.5 s for each, then `slide` 8 s, then `done`.
12. Who stars, asked again before each video: Alexander, Rafael, Nandan, whichever are present and not done, never going back in the order. If none has starred and none is present: the first other friend in join order, one video of kind `guide`. If only Luiz: one video of kind `review`. Nobody present: nothing advances.
13. Kinds: `sartorial`, `buffet`, `card`, `guide`, `review`.
14. The star walks by himself between seeded places in −4..4, at most 1.5 m/s, at least five changes of direction or stops a video **[call: his player only poses; eight in 25 s fill his hands]**.
15. Poses: eight, at 1 s and every 3 s after. Each wants 0, 1 or 2 (seeded, never three times the same in a row). Good: the right one with `took` at most 1.5. An answer is still heard 2.5 s after it was asked, for the connection's delay. One answer each. Only the star's count.
16. The phone stands at x = 0 at first and shows 3.2 m of the lane. `use` within 1.2 m of its stand takes it: that friend films for the whole video, and his `move` slides the picture at 3 m/s in place of himself. Who may film: anyone but the star and Luiz. `use` counts when pressed, not held.
17. Nobody free to film (only the star, or the star and Luiz): the tripod follows the star exactly. Somebody free but nobody has taken it: it stays on its stand and looks at x = 0. If the one filming leaves, the picture stays where it is and the phone can be taken again. A new video puts it back on its stand.
18. The light stands at x = −3. A friend who is neither the star, the one filming nor Luiz takes it with `use` within 1.2 m and carries it; `use` again puts it down where he is. Held within 2.5 m of the star it lights him; standing by itself it does not count. Lit time over 25 s, times 10 %. Several lights do not exist.
19. Passers-by: five a video, from either side setting out from x = ±12 at seeded times between 0 s and 16 s, at 1.3 m/s behind the friends. One who comes within the picture costs 5 %, once. A friend who is neither the star, the one filming, carrying the light nor Luiz, and stands within 0.5 m in front of him, turns him back before the picture; he then leaves the way he came and costs nothing. When a video ends, those still there hurry out by the nearer side.
20. Luiz sits at x = 2.2, behind. Once a video `use` makes him lean into the picture for 3 s and complain: +10 %. If nobody plays him his figure does it at 12 s. In `review` he is the star and stays in his chair, and his leaning in comes by itself at 12 s.
21. `videoScore({ framed, good, passers, lit, leaned })` in 0..100: `50 * framed / 25 + 50 * good / 8 - 5 * passers + 10 * lit / 25 + 10 * leaned`, clamped and rounded.
22. `likesOf(score)` rises with the score: `round(3 + 9997 * (score / 100) ** 2)`.
23. A star who leaves ends his video with what it has so far (the same formula, over the full 25 s).
24. Luiz's green goes from 0 to 1 as the videos pass, one step a video, and is 1 in the slide.
25. The slide: everybody stops. Luiz slides off his chair (0 to 1.5 s), the present friend furthest to the right who is not Luiz runs out of the picture for the trolley and pushes it to him by 5 s, or the staff bring it when he is alone, and the loudspeaker calls at 5 s.
26. `done` once, with each result, the mean score, and happiness 5 when the mean is 60 or more, else 0.
27. Rafael eats: each good pose of the buffet video takes one of the eight things on his table. A bad one drops one on the floor.
28. Effects: `video` (starts), `ask`, `pose` (good or not), `phone`, `light`, `turnedBack`, `inPicture`, `complain` (text), `likes` (score, likes, comment), `slide`, `call` (text), `done`.

### Words

The app is **Instaglam**; Nandan's card is the **Américain Excès** card.

| Kind | Title | The three poses (keys 1, 2, 3) |
|---|---|---|
| sartorial | "Sartorial" | The cuff · The lapel · The long look |
| buffet | "The free buffet" | The bite · The plate · The wink |
| card | "Américain Excès" | The lift · The gleam · The nod |
| guide | "Lounge secrets" | The point · The whisper · The thumb |
| review | "One star out of five" | The sigh · The star · The shrug |

| When | Words |
|---|---|
| captions, sartorial with a suit | "A sleeve ends where respect begins." · "One centimetre of cuff. Not two. Two is a cry for help." · "The tailor cried. I let him." |
| sartorial, own clothes | "This is a T-shirt sleeve. Observe it anyway." · "Sartorial is a state of mind. Mine was in the wash." · "No suit. The suit was within." |
| buffet | "It is free, so it has no calories." · "I will describe the taste." · "It is gone. The taste was good." |
| card | "It is metal. Do not bend. I have tried." · "Hold it with your knees, not your back." · "It opens doors. This one was already open." |
| guide | "Nobody knows about this chair." · "Water. But in a small bottle." · "Follow for more chairs." |
| review | "The chair: cold. The tea: warm. Reversed, it would be a lounge." · "The olives have stones. In them." · "One star. For the door, on the way out." |
| Luiz complains | "The air conditioning has a personality. I do not like it." · "Who chose this carpet? I want a name." · "This tea is wet." · "Your video is too long and I am in it." |
| comments under 30 | "my cousin liked it by accident" · "is this an advert for the carpet" |
| comments 30 to 59 | "who is the green one" · "saved for the chair" |
| comments 60 to 84 | "the green one should have his own channel" · "I bought the sleeve" |
| comments 85 and over | "I have watched this at work. I no longer have work." · "crying in the buffet" |
| the call | "Lodgy Air calls Luiz and his friends to the plane. Luiz, please stand up. Luiz." |

## Drawing

29. The lounge looks like the trolley run's: the same camera, a little wider on a desktop (field of view 30°, 7° down, at least 9 m high and 17.6 m wide at the lane, its middle at 2.75 m), the same wall panels, columns, carpet, diamond windows, lamps, airfield, furniture and baked light (its look on `main` since 26 December), the same dark chips and cream lines over the picture. It fills the picture on 19.5:9 without the camera moving.
30. The phone's picture: four white corners round what it shows, a red dot, "REC" and the time. It is drawn in the scene, 3.2 m wide.
31. Each star's things: sartorial, a round mirror and a dress form; buffet, a table with food that goes; card, a card of brushed metal 0.45 m wide that needs both hands and bends his knees; guide and review, nothing but what the lounge has. The light: a ring light on a stand. The phone: on a tripod, or in the hands of the one filming.
32. The pose wanted is shown to the star as three buttons with the wanted one named, and the time left; to the others as nothing but his figure doing it.
33. The car return: midday, the real Lodgy in a painted bay before a rental office, hire cars in their bays, palms, planters, the terminal and the Atlas behind. The man has a clipboard, a tie, a cap and a high-visibility vest. Notes stay on the car where he sticks them. A camera of its own circles slowly with him; the game may use its own.
34. The overlay of the return: what he says, and his sheet, which fills in as he goes: fuel, condition, "one scratch (ours)", the total, each one's share.
35. Phones: at most 110 draw calls and 450,000 triangles with six friends, in every phase, from the real files. Nothing blocky near the camera: edges are rounded or it is a real model.
36. Models already in the game first. A new one must be CC0 or CC BY and credited in both `CREDITS.md`.
37. No real brand, and nobody mocked for being ill: green face, wobbly slide, no more.

## Tests

- `cost`: the ends and the thresholds; whole shares that add up; a friend with too little; cash before the bank; the week given is untouched.
- `inspection`: 45 s whatever the step; no jump; never inside the car; one bill, one done; notes and lines for each result; nobody present; someone leaving before the end pays nothing.
- `videos`: each group from one to six gets the right videos; seeded data keeps its limits for 200 seeds.
- `lounge`: each rule from 11 to 27, one test each at least; the state survives `JSON.parse(JSON.stringify())` in the middle of a video and goes on the same; scripted groups of one to six finish, and score 60 or more; a group that does nothing finishes too.
- Drawing: rule 35 in every phase; rule 30's width; the car return's notes; no real brand in the words; dispose.
