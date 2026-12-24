# Step 41e-2: Luiz's birthday dinner and the casino

Spec: `docs/superpowers/specs/2026-12-23-tuesday-design.md`, section 41e-2 and "Money", "Controls", "Joining". The two places are built (pull request 51: `courses/palais*.ts`, `casino*.ts`, `render/palais*.ts`, `render/casino*.ts`). This plan adds the rules, the acting and the interface. All numbers not repeated here are the spec's; every one becomes a named constant in `story/constants.ts`.

## Chain and saving

1. Tuesday's goals get `dinner` ("Luiz's birthday dinner", kind `dinner`, venue `palais`, after `restaurant`) and `casino` ("Casino night", kind `casino`, venue `casino`, after `dinner`).
2. The quarter's courtyard view and "coming soon" go. When `restaurant` is done the group enters `palais` after 3 s; when `dinner` is done it sees the board for 12 s and enters `casino`; when `casino` is done it sees the board for 12 s and is back at the villa at 23:00, night.
3. The day clock and the needs stay paused until then. The clock is moved to 23:00 only at that moment, not at `restaurant`.
4. Saves follow step 47: after each goal. A week reopened with `dinner` or `casino` pending is at the villa at the saved hour, and the gate leads straight to that place (`resumeAtGate`). The gate may do so at night too, for these two only.
5. Both worlds: `story: true`, night, clear, vehicle parked out of reach, no items, no damage to anybody.
6. A goal whose place is never reached is missed, as any other.

## Shared modules (pure, no world)

- `story/beat.ts`: `BEAT_WINDOW` 0.2 s. `beatIndex(start, period, at): number | null` gives the beat hit or null. A client says which beat it hit and by how much (`{ beat, off }`); `beatPlausible(message, expectedAt, now)` is true when `|off| <= BEAT_WINDOW` and the message arrives between 0.3 s before and 1 s after the beat. One count per friend and beat.
- `story/dinner.ts`: `DinnerPart` = arrival, meal, dances1, fire, photo, dances2, candles, waiter, finale, board. `dinnerTimeline(present, rand)`, `newDinner`, `stepDinner(dinner, dt, present)`, `answerInvite`, `danceBeat`, `clapBeat`, `chooseGesture`, `finaleBeat`, `dinnerScore(dinner)` and `dinnerView(dinner, id)`.
- `story/roulette.ts`: `Bet` = `{ kind: 'red'|'black'|'odd'|'even'|'dozen1'|'dozen2'|'dozen3'|'number'; number?: number; amount: number }`, `betValid(bet, purse)`, `payout(bet, drawn)`, `newCasino`, `placeBet`, `ready`, `stepCasino`, `casinoResult`. The colours come from `CASINO_RED`.

## Rules: dinner

7. The parts run by themselves with the spec's lengths. With n friends present, Luiz aside if nobody plays him, each dances part has ceil(n/2) waves, at most 3, of 20 s: 5 s to answer, 12 s of dance, 3 s for the tip. Everyone is invited once in each part; nobody more than twice.
8. From `meal` on every friend is held on his own chair (`PALAIS_SEATS`), dancers at `PALAIS_DANCES`, Luiz at `PALAIS_LUIZ.finale` in the finale. `World.pin(playerId, place | null)`: a pinned friend does not move, can look around and emote, and is let go at the end. In `arrival` all walk; whoever is not at his chair at its end is put there. Luiz has his marked seat.
9. The meal is free: `freeMeal(week, present, 'tajine')`, once.
10. Dance: accept within 5 s or it is a polite refusal, with nothing gained or paid. 12 beats, one a second. Good beats: 9 or more +8 happiness, 5 to 8 +4, fewer +1.
11. Clap: friends at the table on the same beats; each with 8 or more adds one good beat to each dancer of the wave, at most 3, never above 12.
12. Tip: asked after an accepted dance (the partner only) and after fire, photo, candles and waiter (everyone). The server names one of `menu`, `phone`, `ceiling`; the client says what it chose and how long it took. Right, `took <= 1.5`, and arrived within 2.5 s: dodged. Otherwise 50 dh by `payCashThenBank`, counted as Alexander's spending. A payer alone among those asked at the same time is laughed at (event). When Huu pays, his phrase is said and counted.
13. The gesture is shown on the friend's figure to all (`gesture` on his view).
14. Finale: 40 s, of which 20 s of beats, one a second, for everyone, Luiz included. Runs of 4 good beats by the group raise Luiz's level (0 to 5) and make him complain. At the end +5 for each present friend and +15 for Luiz, not both for him.
15. Score as in the spec: party and purse halves, 0.8 gives +10 and 0.5 gives +5 to everyone; only the waves and tips a friend was there for count. No tip asked at all: the purse half counts as full.
16. Nobody plays Luiz: he is a figure (`luizGuest: true` in the view), never invited, paid or betting; his needs stay frozen.
17. Joining mid-dinner: a free chair and the parts still to come. Leaving mid-dance: the wave goes on without him. Everyone gone: the empty-room rule. A friend who returns is not asked twice for the same part.
18. Pausing (step 47) stops the timeline, beats included.

## Rules: casino

19. Everyone at a place of `CASINO_PLACES`, free to walk; betting works from within 3 m of the table, on foot. Luiz's figure at `CASINO_LUIZ` when nobody plays him.
20. 200 dh of chips to every friend present or arriving, once.
21. 8 spins: 15 s to bet, less when every present friend is ready or has bet and confirmed; 6 s of wheel; 4 s of result. The number is drawn with the room's random source when betting closes, and is not in any message before.
22. One bet per friend per spin, which he may change until it closes. Amounts are whole tens from 10 to 100; at most 20 on a number. A bet above chips + cash + bank is refused.
23. The stake is taken at closing: chips, then cash, then bank. Everything paid back is cash. Zero loses all but the number 0.
24. A friend's result is what came back less his own money staked. Above +1,000 the rest stays with the house, for the whole evening, and the view says so.
25. The end: +5 for a friend up, -3 for one down, 0 for even; +5 for everyone if the table's total is above 0. Chips left are worth nothing.
26. A friend who leaves has his placed bet settled into the week; one who returns keeps his own result and gets no second chips.
27. Bets count as Alexander's spending.

## Messages

Client: `dinnerAnswer { accept }`, `dinnerBeat { beat, off }`, `gesture { choice, took }`, `bet { bet: Bet | null }`, `betReady { on }`. Validated strictly, at most the same rate as `beat` today.

Story state (each friend gets the same): `dinner?: DinnerView`, `casino?: CasinoView`.
- `DinnerView`: `part`, `left` (s), `wave?` `{ invited: CharacterId[], accepted: CharacterId[], beatStartIn, period, beats }`, `tip?` `{ asked: CharacterId[], gesture, left }`, `finale?` `{ beatStartIn, period, beats, level }`, `friends` per id `{ dances, good, paid, dodged, gesture? }`, `luizGuest`, `score?` `{ party, purse, bonus }`.
- `CasinoView`: `spin` (1 to 8), `phase` `'bets' | 'wheel' | 'result' | 'board'`, `left`, `drawn?` (from `wheel` on), `bets` per id, `ready`, `chips` per id, `results` per id `{ net, capped? }`, `table`.
- Events through the existing event message: `invited`, `tipPaid`, `tipDodged`, `laugh`, `flash`, `cake`, `ballDrop`, `win`.

## Tasks

- **1, rules and server:** everything above in `shared/src/story`, `protocol.ts`, `server/src/room`, `world.ts` (`pin`), `courses/index.ts` (registering both), tests. First commit: types and messages.
- **2, acting:** `render/palais*.ts`, `render/casino*.ts`: the acts follow `DinnerView` and `CasinoView`; the photographer's walk, the cake carried in, the lights dimmed, the friends' gestures, seats and dances, the wheel ending on the drawn number.
- **3, interface:** `game.ts`, `main.ts`, `ui/**`, sound: entering both worlds as the souk is entered, the beat ring from the gym for dance, clap and finale, the invite and the three gestures (buttons 1 to 3, large on a phone), the betting cloth with amounts, the boards, music made by the sound code.

Checks: a scripted Tuesday from morning to bed with one, three and six friends; a dinner with nobody answering; a casino night betting the most each spin, with the cap; 10,000 roulette nights in the pure module, whose average for red with everything lies between +150 and +210 dh; phone screens without overlaps; the art budgets. Ends at `needs sign-off`.
