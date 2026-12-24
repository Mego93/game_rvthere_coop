# Step 47: pause and save

Agreed with the owner on 2026-12-24. Starts when 41e-1 is in `main`: it changes the same files.

## Part A: pause

Names: client message `pause { on: boolean }`; the lobby message gains `paused?: true` and `resumeIn?: number` (s); `RESUME_SECONDS` 3; `Room.pause(by, on): ErrorReason | null`.

1. Only the admin, only while playing; otherwise `not_admin` or `bad_phase`. Works in races and in story mode.
2. While paused the world does not step and no time is owed afterwards, as for an empty room (`Room.update`). The day clock, needs, traffic, enemies, downed timers and race time all stop with it.
3. Inputs that arrive while paused are dropped, and every player's queue starts empty on resuming, so nobody runs off by himself. Haggling, the phone, the tailor, golf shots, beats and emotes answer nothing. Chat works.
4. Resuming shows a 3 s countdown to everyone; the world moves again only after it. Pausing during the countdown pauses again.
5. A friend can join, leave, be held or rejoin while paused; a joiner gets the stage, one full snapshot and the paused state. If the admin leaves, the next admin can resume. An empty room follows the existing timeouts, and is not paused when somebody comes back.
6. Restarting, leaving to the lobby and a new run clear the pause.
7. Client: "Pause" in the menu for the admin, "Paused by <name>" over the scene for everyone, with "Resume" for the admin. No prediction, no camera sway, loops of sound silent; looking around still works. On a phone the panel covers no thumb button that still works.

## Part B: save after each goal

Names: `storyCheckpoint(week): Week` and `resumeGoals(day, saved, present): GoalState[]` in `story/week.ts` and `days.ts`; the save format stays version 2.

1. When a goal becomes done, the director keeps a copy of the week at that moment, its `morning` included, and saves it. Every later save that day (lobby, empty room, abandoned) writes that copy, never the moment of leaving.
2. With no goal done yet the save is the morning, as today. A lost day still goes back to the morning, and that is saved. The end of the day saves as today.
3. Opening a week whose clock is past 0 resumes it: done goals stay done; the others are worked out again from who is present, so a goal skipped for an absent friend can come back.
4. The group resumes in the first opening world whose goal is not done, else at the villa, at the saved hour with the saved light (sunset and night included).
5. A pending goal whose place is only reached through another one is reached from the villa's gate: on Monday, lunch at the camp when the race is done, and the souk when lunch is done. The gate's prompt names where it leads.
6. An old save (clock 0, no goals) opens as a morning, exactly as today. A corrupt one still starts a new week and logs it.
7. The lobby shows the saved moment: "Day 2, 14:30".
8. Money and items spent after the last goal come back with the save; that is accepted.

## Tasks

Two at the same time: **server and shared** (rules A1 to A6, B1 to B6) and **client** (A7, B5's prompt, B7), after a first commit with the messages and names. Tests first, one at least per rule; also each day of the week interrupted after each of its goals by script, reopened from the store, and finished. The owner judges the look: the step ends at `needs sign-off`.
