# Step 41h-2: the side view and the trolley run connected to Saturday

Design: `docs/superpowers/specs/2026-12-24-saturday-design.md`: "The side view", "The trolley run", "End of part 1", "Joining, leaving, pausing and saving", "Controls". The finished pieces and their own rules: `saturday-trolley-run.md`, kept as they are. This plan only connects them.

**Playable result:** after the return bay the group pushes Luiz through the airport to the plane, on computer and phone, with smooth own movement. Then: the plane's door, "The flight is coming soon", and the lobby.

**Waiting for others:** the car return and the lounge are built apart (another session). Until they are here, `arrived(result)` leads from the bay straight to the trolley run after its line; the goal `returnCar` counts as done, nothing is paid. They will be put in between without changing this step's stages.

## Rules

**A side stage** (shared by the run now, by the lounge, the metro and the street later)
1. One new kind of stage, `side`, beside the course worlds: `{ side: 'trolley' }` in the stage message, no `course`. The room holds one `SideStage` instead of a `World`: `step(dt, inputs)`, `join`, `leave`, `viewFor(playerId)`, `effects`, `dispose`. The room's code does not know which one it is.
2. The input message stays the one that exists. The server reads left and right, jump, crouch, sprint, use, and for Luiz the lean; everything else in it is ignored. The rate limits and the checks on inputs stay the same.
3. Snapshots carry `side`: the friends' places, the trolley and what moves, for each friend his own view; the course fields are absent. Rounded to 0.01. Measure the size with six friends: at most the size of a normal snapshot.
4. Own movement is predicted with the lane's own step and solids, and corrected softly as elsewhere. Pushing the trolley is predicted as well when the friend holds the handle alone; with two, the trolley comes from the server and he is attached to it.
5. Pause stops the stage and its clocks. Chat, emotes, quick phrases and Luiz's complaints work as elsewhere.

**Saturday**
6. New goal `plane`, "Get Luiz to the plane", kind `trolley`, after `returnCar`. The clock and the needs stand still. No guns, health loss or enemies.
7. The run ends on its `done` effect. On time: +5 happiness for each present friend. The goal is done in both cases. Then the plane's door with "The flight is coming soon" for 6 s, the day is saved with its goals, and the lobby. The week stays on Saturday.
8. A Saturday reopened with `returnCar` done: the villa, whose gate leads straight to the trolley run, with the usual 5 s warning. One with `plane` done: the gate says "The flight is coming soon" and does nothing.
9. Joining: beside the trolley; someone who takes Luiz is on it. Leaving: the figure takes over for Luiz, others are gone from the lane. Reloading: back where he was, at most 60 m from the trolley.
10. Weeks saved before this step still open.

**Seen and pressed**
11. While a side stage runs the client draws its scene and its camera instead of the course's, hides the usual HUD but the friends' faces, the chat and the menu, and frees everything afterwards. The scene is loaded behind the cut.
12. Computer: arrows or A and D, Space, C, Shift, E or F as today. Phone: the joystick sideways only, no looking around, large buttons for jump, crouch and use, nothing over the lane's middle, clear of the notch; held upright, the existing "turn your phone".
13. Sounds for the run's effects: wheels, bumps, belts, shutters, the gauge's rumble, the loudspeaker's chime. All is also shown. Reduced motion: no shaking.
14. Budgets with six friends in the running game: phone 110 calls and 450k, desktop 180 and 1.2M.

## Tasks

**Task 1:** shared exports, `days.ts`, `protocol.ts`, the server's side stage, Saturday's chain, prediction. Tests for each rule; the whole of Saturday through the room with six, two, one, and Luiz alone; own movement with 50 ms and 100 ms of delay each way within 5 cm of the server's.

**Task 2:** `game.ts` in one small block, input and touch, overlay, sounds. Then a scripted run at 1280x720 and 667x375 with pictures looked at in full size.

**End:** one short review, every check, roadmap, merge. Status `needs sign-off`.
