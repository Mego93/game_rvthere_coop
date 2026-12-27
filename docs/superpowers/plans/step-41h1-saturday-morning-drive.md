# Step 41h-1: Saturday, the morning and the drive

Design: `docs/superpowers/specs/2026-12-24-saturday-design.md`: "Goals of the day", "The morning", "The drive", "Rewards and costs", "Joining, leaving, pausing and saving". This plan adds names, numbers and choices.

**Playable result:** the week goes from Friday's bed to Saturday. Everyone packs his suitcase, the group drives to the airport and stops in the rental company's return bay. There the day waits: "The car return is coming soon", and the group is back at the villa's gate, which leads to the same drive again.

**Not in this step:** the car return's employee and costs, the lounge, the trolley run, the flight, the metro, the street, the album, the week's moments and its finished state. They are built apart or connected later.

## Rules

**Day 7**
1. `STORY_DAYS[7]` has two goals now: `pack`, "Pack the suitcases", kind `pack`, venue villa; `returnCar`, "Give back the rental car", kind `carReturn`, spot `gate`, venue `airport-road`. `returnCar` has no `after`: leaving unpacked is allowed. Later goals join the list with their parts.
2. The day starts at 8:00 in clear daylight. The clock and the needs run at the villa and stop for good when the group leaves the gate.
3. No event of another day happens on Saturday: no gym, pool, laptops goal, demo or calls. Sleeping is refused with "Your flight leaves today".

**Packing**
4. `shared/src/story/packing.ts`, a plain state like `dressing.ts`: `newPacking(present)`, `takeCase(p, id)`, `loadCase(p, id)`, `dropCase(p, id)`, `packingDone(p, present)`, `packingView(p)`. Each friend has one suitcase, in his own colour, beside his bed (the six bed spots). `caseSpots` are positions checked by a test: on the floor, reachable, at least 0.6 m from walls and from each other.
5. Use within 1.6 m of his own suitcase picks it up. He carries it at his side, walks at 80 % of his speed and cannot shoot or drive. Use within 3 m of the Lodgy's back loads it. Somebody else's suitcase cannot be taken: "That is Luiz's".
6. A friend who is absent has his suitcase in the car from the start. One who leaves: his goes in the car. One who joins finds his beside his bed, and the goal waits for him unless it is done already.
7. The goal is done when every present friend's suitcase is loaded. The loaded suitcases are seen in the Lodgy's boot.

**Leaving**
8. One friend at the gate takes everybody, with Tuesday's 5 s warning, which can be called off the same way. Unpacked: the goal is missed and the suitcases are in the car all the same.
9. After 240 s of running time at the villa everyone is put in the car and the drive starts, with a warning at 210 s. The pause stops this count. So nobody stays at the villa.

**The drive**
10. The race mode's `airport-road` stage, in its own direction and unchanged: its layout, targets and tests stay as they are. As a story outing it has no race clock, no result board and no next stage.
11. The Lodgy starts with half a tank and full condition; everyone is seated as at Tuesday's start; clear weather by day. Each friend has a first-aid kit. `createCrew` from `drive.ts` does the seats, the kits, the checkpoint and "everyone down for 5 s".
12. A friend not revived within 60 s loses the day by the existing rule; Saturday then starts again from the packing. A friend alone, or everyone down, is back at the last checkpoint after 5 s.
13. The drive ends when the Lodgy stands still (under 0.5 m/s for 1 s) in the return bay at the finish. The bay is marked on the ground and on the radar. Friends on foot do not have to be there.
14. At the end the server keeps `{ fuel, condition }` of the Lodgy, 0 to 1, for the car return, and calls one function, `arrived(result)`. Until the car return is connected, that function shows the "coming soon" line for 6 s and brings everybody back to the villa's gate. The goal stays pending, and nothing is paid.

**Saving**
15. The week is saved after `pack`, as after every goal. A Saturday reopened later is at the villa with that goal's state kept, and its gate leads to the drive. Older weeks still open: a test with a saved week from before this step, on day 6 and on day 7.

## Tasks

**Task 1, rules and server:** `packing.ts`, `days.ts`, `protocol.ts`, `week.ts` if needed, new `packages/server/src/room/saturday.ts`, wiring in `story.ts` and `room.ts`. Tests for each rule; the whole of Saturday played by six, two and one through the room; a friend leaving while carrying; joining after leaving the gate; pause; reload in the car.

**Task 2, what is seen and pressed:** new `render/saturdayLook.ts` and `ui/story/saturday/saturdayUi.ts`, a small block in `game.ts`. Suitcases with the prop library's look (rounded, straps, wheels, stickers of our own, no brand), carried at the side and stacked in the boot; labels, compass and radar to one's suitcase, the car and the bay; the warning before leaving. The return bay at the finish: painted ground, a canopy, a booth, kerbs, rental cars, lamps, a sign with a parody name; it is dressing of the story outing and does not appear in the race. Computer and phone, everything readable at 667x375. Budgets as always: phone 110 calls and 450k, desktop 180 and 1.2M.

**End:** a scripted Saturday at 1280x720 and 667x375 with pictures looked at in full size, one short review, every check, roadmap, merge. Status `needs sign-off`.

## For step 44

Draw calls and triangles of a scripted Saturday with six friends, 667x375, headless with software GL (light models, no shadows). The phone budget is 110 calls and 450k.

| Where | Calls | Triangles |
|---|---|---|
| Villa, at the beds and carrying | 80 to 131 | 431k to 505k |
| Villa, at the gate with the car | 131 to 137 | 484k to 497k |
| Villa gate without Saturday's drawing (before the step) | 127 to 134 | 468k to 491k |
| Road, at the start | 115 (113 without the step) | 91k |
| Road, approaching and in the return bay | 79 to 82 | 215k |

The villa's gate and the road's start were over budget before this step. Saturday adds one call for the six suitcases and one for the pouffes, plus a name label near each bed. On a computer the gate reads 146 to 159 calls and about 800k (budget 180 and 1.2M), without shadows, so a real computer reads higher.
