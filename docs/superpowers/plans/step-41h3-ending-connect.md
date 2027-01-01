# Step 41h-3: the end of the week connected (flight home, line 14, walk home)

Design: `docs/superpowers/specs/2026-12-24-saturday-design.md`, "Part 2", "Afterwards", "Joining, leaving, pausing and saving". The finished pieces and their own rules: `saturday-flight-and-line-14.md`, `saturday-walk-home.md`. They are kept as they are; this plan only connects them.

**Playable result:** after the trolley run the group flies home past the moments it really had, says goodbye one by one on line 14, walks home, reads the last words, and finds "The week is finished" in the lobby.

**Not in this step:** Huu's piano, the car return and the lounge, the album's secret word field. The album's pictures are used when an album is already open; without one, the game's own.

## Rules

**The week's memory**
1. `Week` gets `moments: WeekMoment[]`. Weeks saved before open with an empty list; anything that fails `validMoments` is dropped on opening.
2. Each day records its own when the thing happens, with the kinds that exist in `MOMENT_KINDS`: golf, coffee, buggy, outfits, souvenirs, tips, casino, longest run, yells, faints, car, video, plane. A result that is not known today is not invented: the kind is left out and named in the hand-back. A repeated day (morning retry) goes back to the morning's list, so nothing is recorded twice. Friday gets one new kind, `balloon` (who stood on the highest or last balloon), only if its row and its picture need no new scene; otherwise it is left out.
3. The facts for `cardsFor` come from the week in one function, `friendFacts(week)`. Only what the week really knows is filled in.

**The chain**
4. Two new Saturday goals after `plane`: `flightHome`, "Fly home", and `walkHome`, "Go home". The plane's door no longer says "coming soon": it leads to the flight. A week saved with `plane` done: the villa's gate leads straight to the flight.
5. Three more side stages of the kind the trolley run uses: `flight`, `metro`, `street`. Clock and needs stand still, no health loss.
6. Flight: `newFlight` with the week's moments, the beat taken from the birthday's beat input. Who joins sits down; who leaves is gone from his seat.
7. Metro: `newMetro` with those present. Each friend gets `metroView` only, never the state: it holds the order. The last word accepts an emote, the friend's own quick phrase, or chat.
8. Cut off: from the `cut` effect on, snapshots **and** chat, emotes and phrases pass only between friends for whom `canMeet` is true. Checked on the server.
9. Street: `newWalkHome` when the train starts; `leaveMetro` at each stop, `dropRider` when a rider leaves, `joinStreet` for one who comes later. Metro and street therefore run side by side, one stage each per friend: the stage message goes to that friend only. No chat, emotes or phrases in the street; the server refuses them.
10. Pause stops all of it. Reloading: back in the seat, on the train if his stop has not passed, else in his street.

**Finished**
11. When the last words are over (`done`), or when everybody has left after the last stop, the goals are done and the week is **finished**: a state of its own, `finished: true`, saved, and opened again as finished. The game never goes on to a next day.
12. Lobby of a finished week: "The week is finished" and the six cards, computed once and saved. The admin's two buttons: "Watch the ending again" (starts in the metro with those present, changes nothing in the week) and "Start a new week" (the existing reset with its confirmation).
13. Alone: one stop, then the walk.

**Seen and heard**
14. Cut through white from the platform to the street. All scenes load behind a cut, `prepare` for the week's pictures before the flight, `album.load()` when the flight starts; everything is freed afterwards.
15. Phone: the beat button of the birthday, the joystick sideways only, a "Get off" button at one's own stop, and the emote, phrase and chat buttons. Nothing over the carriage's middle.
16. Sounds, made like the game's others: the beat, the engines, the train and its doors, one quiet music that loses an instrument at each stop (`instruments`), the suitcase's wheels, the slow piano of the street, the phone's buzz. No sound file of a known piece of music.
17. Budgets as in step 41h-2, rule 14.

## Tasks

**Task 1 (shared, server, prediction):** rules 1 to 13. Tests for each rule. Through the room: the whole ending with six, two, one, and without Luiz; two friends after the cut get neither each other's snapshots nor chat; the order of the stops is in no message; reload in each of the three places; an old saved week; a finished week reopened; watching again leaves the saved week as it was, byte for byte.

**Task 2 (client):** rules 12 and 14 to 17. Then a scripted run of the ending at 1280x720 and 667x375 with pictures looked at in full size.

**End:** one short review, every check, roadmap, merge. Status `needs sign-off`.
