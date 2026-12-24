# Story mode: Wednesday, rain and a massage

Status: written on 2026-12-24, waiting for the owner's approval. It builds on `2026-11-18-story-mode-design.md` (characters, traits, days), `2026-11-21-story-mode-framework-design.md` (the framework) and `2026-12-23-tuesday-design.md` (Tuesday), and does not repeat them. Suggested roadmap name: step 41f, built in two parts. Building starts once Tuesday's first part (41e-1) is in `main`, because Wednesday reuses its quarter, traffic and beat button.

"Owner" marks what the owner decided or accepted in the conversation. "My call" marks what the writer filled in.

## Intent

Wednesday retells the rainy day after Luiz's birthday: chilling at the house, a lot of people and traffic on the way to Marrakech, a massage of an hour and a half, then big rain on the way home. Success is the six friends recognising that day and laughing, above all at whoever is suffering on the massage table.

## Day flow

Rainy morning at the villa → traffic jam in the rich quarter → massage in a riad → tea → home through the storm → sleep.

- The two morning goals can be done in either order, on the day clock.
- The outing is one chain, started at the villa's gate. The day clock and the needs pause from the gate until the group is back, as on Tuesday (my call).
- The day takes about 15 minutes: 3 to 4 at the villa, 3 in traffic, 5 at the riad, 3 in the storm.

## Owner decisions

1. **Both drives are played**, each short and different: a jam going in, a storm coming back.
2. **The massage is a four-button rhythm game** that everyone plays at once, on tables side by side. Failed moves cost health.
3. **The pain spreads:** a friend who misses badly yells and shakes his neighbours' lanes. A long run by everyone together calms the room and gives back a little health.
4. **Fainting and rescue:** at zero health a friend passes out, and the others wake him with a clean run. The day is lost only if everyone is out at the same moment.
5. **The jam is cleared on foot:** the passengers get out and clear three blockages while the driver squeezes through.
6. **Being late never costs the massage.** The song only starts harder.
7. **The morning** is a hangover breakfast together, then vibecoding together with each friend's own game on his screen.
8. **In the storm the passengers wipe the steamed-up windscreen.**
9. **The spa looks like the riad in the owner's three photos.** The photos stay out of the repository.
10. **Two parts:** 41f-1 is the morning and the traffic, 41f-2 is the massage and the storm.

## Money and rewards (my calls)

| | Amount |
|---|---|
| Massage | 300 dh each |
| On time at the riad | +5 happiness for everyone |
| Team score of the massage | +10 happiness from 80 %, +5 from 50 % |
| End of the massage | −30 tiredness for everyone |
| Woken with cold water | −10 happiness for that friend |
| Storm driven without returning to a checkpoint | +5 happiness for everyone |

- The massage is paid from cash first, then the bank. A friend who cannot pay in full pays what he has and still gets his massage. Nobody goes below zero.
- It counts as Sacha's spending.
- Goals done or missed give and cost happiness as on every day.

## 41f-1: the morning and the traffic

### Goals of the day

| Goal | Kind | Done when |
|---|---|---|
| Hangover breakfast | villa, together | every present friend is by the kitchen and one of them uses it, as with Sunday's tajine |
| Vibecode together | villa, together | every present friend has been at a laptop at the same time for 10 s |
| Get to the riad | outing, at the gate | the Lodgy has stopped at the riad and everyone is at the door |
| Massage (41f-2) | outing | the song ends |
| Home through the storm (41f-2) | outing | the Lodgy reaches the villa's gate |

- The 41f-2 goals join the list only when that part is built, so that they never count as missed before.
- When both morning goals are done, the clock moves forward to 14:00 (it never moves back) and the gate opens. If the clock reaches 14:00 on its own, which takes 4 minutes, the gate opens too.
- Leaving with a morning goal undone is allowed. It counts as missed at the end of the day.
- If the group has not left by 23:00, night falls as on any day and the outing's goals are missed.
- One friend using the gate takes the whole group, with Tuesday's 5 s warning.
- After the outing the group is back at the villa at 23:00, at night, still in the rain, with the usual "Go to bed".

### The rainy villa

- It rains all day, whatever the lobby's weather setting: a grey sky, drops running down the big windows, wet stone, and the sound of rain, softer indoors.
- **Breakfast** is free: a Nutella crêpe for everyone and pizza for Ishan. Mint tea is on the table as decoration. The friends stand and walk as if hung over for the first minute, which is only seen, never felt in the controls.
- **Laptops:** the six existing places. Each screen shows the title and a small animated picture of that friend's own game: slop villa (Raph), villa zombie (Sunil), b roll (Ishan), nestore (Sacha), nsfw x technoguy (Luiz, title and a dancing robot only, nothing explicit), and this game (Huu).
- **Together bonus:** while every present friend is at a laptop, each 10 s of vibecoding gives +8 happiness instead of +5, for at most six times in the day. Tiredness rises as usual.
- The pool and the gym stay usable with Tuesday's effects and daily limits, but nothing asks for them.

### The way in

- The rich quarter from Tuesday, by day, overcast and raining. The group starts in the Lodgy at Tuesday's starting place on the boulevard.
- Tuesday's roadworks are finished, so the straight way north is open. The riad stands a few streets from Luiz's restaurant. The route is about 500 m, one way, with a divider that keeps the Lodgy out of the opposite lanes.
- **The marker to the riad is shown to everyone** from the start. Finding the way was Tuesday's game.
- As in Tuesday's drive: no fuel burn, guns, enemies, coins or random items, and each friend starts with a first-aid kit.

### The jam

```
  start                                                       riad
   🚐 ─ ▪▪▪▪▪ ─ [ scooter ] ─ ▪▪▪▪▪ ─ [ fruit cart ] ─ ▪▪▪▪▪ ─ [ argument ] ─ 🚪
        queue                  queue                    queue
```

- Traffic reuses Tuesday's vehicles, at most 24, standing in three queues that creep forward at walking pace.
- Beside each queue there is always a gap for the driver, at least 0.6 m wider than the Lodgy. Scratching a vehicle damages the Lodgy by the existing rules and earns a long honk, but costs no money.
- Three blockages close the whole width of the road. The passengers run ahead and clear them:

| Blockage | How it is cleared |
|---|---|
| A stalled scooter | push it to the kerb |
| A tipped fruit cart | push the cart and three crates to the side; oranges roll everywhere |
| A taxi driver and a carriage driver arguing | hold use beside each man for 3 s to calm him; two friends can do both at once |

- If Luiz complains beside the argument, both men agree with him at once and it is over.
- A blockage opens as soon as there is room for the Lodgy, and the queue behind it moves. One not cleared 45 s after the Lodgy reached it is cleared by the drivers themselves, so nobody can be stuck.
- The driver can get out and help. A friend playing alone does everything himself.
- The people on the pavements carry umbrellas. They step aside and cannot be hurt.
- Being hurt, wrecking the car and losing the day follow Tuesday's rules for the drive. Checkpoints are at the start and after each blockage.

### The appointment

- 3 minutes from the first moment the group can move, or 4 minutes with one or two friends present. The time left is shown at the top of the screen.
- It stops when the Lodgy has halted in the marked place at the riad and every present friend is on his feet within 15 m of the door.
- There is no second parking challenge: Tuesday's attendant recognises the group and takes the keys, for free.
- **On time:** +5 happiness each. **Late:** the masseurs look at their watches and the song starts with its harder opening. Nothing else is lost.

### End of part 1

Until 41f-2 is built, the group sees the riad's courtyard from the door with "The massage is coming soon", and is back at the villa at 23:00.

## 41f-2: the massage and the storm

### The riad

The name in the game is **Riad Aïe Aïe** (my call). The look, from the owner's photos:

- **Courtyard:** two floors high, with polished sand-pink walls. Upstairs a gallery with arches and black wrought-iron railings, white towels hanging over them.
- **Pool:** small and indoors, glowing deep blue. The blue light spills over the walls and ceilings, against warm gold light from the gallery.
- **Plants:** a huge banana tree with its fruit and purple flower, a gnarled olive tree, tall cactuses.
- **Details:** large round pierced lanterns, blue velvet chairs and white seats with striped throws, wooden tables with a silver teapot and a bowl of oranges, tiled niches lit from inside, and colourful paintings that are our own.
- **Roof:** clear glass, with the rain hammering on it. Outside it gets dark during the song.
- **Six massage tables** stand side by side in a curve around the pool, under the banana tree (my call).
- **Six masseurs**, very calm, very strong, never smiling, in plain dark uniforms. The friends wear white bathrobes, then lie face down under a large towel up to the shoulders.

### The time at the riad (about 5 minutes)

| Part | About | What happens |
|---|---|---|
| Arrival | 20 s | robes on, a glass of tea, everyone lies down |
| The song | 4 min | the rhythm game |
| Tea | 30 s | around the wooden tables, with the board |

The arrival tea brings any friend below 50 health up to 50, so that nobody faints because of the traffic (my call).

### The rhythm game

```
   ←     ↓     ↑     →
         ●
   ●
               ●
  ═══   ═══   ═══   ═══
  knead chop  press stretch
```

- Four moves in four lanes. A move slides down to the line, and the friend presses its button as it arrives. The masseur on screen does the same move on his back.
- Everyone gets the same moves at the same time, so friends can call them out. About 200 moves, never more than two at once.
- The music starts as a soft lute and flute, drums come in as the masseurs get serious, and it ends soft again:

| Section | Length | Moves |
|---|---|---|
| Warm-up | 40 s | 20, one at a time |
| Kneading | 60 s | 45 |
| Drums | 75 s | 85, with pairs |
| Breath | 15 s | none; the light softens and you hear only the rain |
| The last knots | 35 s | 45, with pairs |
| Cool-down | 15 s | 5 |

- **Late opening:** the first 20 s of the warm-up have 25 moves instead of 10.
- **A missed move costs 1 health**, with a crack and an "aïe". A press where no move is due also costs 1 health, at most once per beat, so pressing everything at once does not pay.
- A normal player misses 10 to 20 %, so 20 to 40 health, and wins some back in the calm moments.

**The pain spreads**
- Four misses in a row make a friend yell and jerk. His neighbours' lanes shake for 1 s, and the blue light flickers. The same friend can do this at most once every 5 s.
- The shake moves the picture, never the timing. With reduced motion set on the device, the lanes get a red edge instead.
- Present friends lie next to each other, so everyone has a neighbour. The first and last tables have one.
- When Huu yells he says "le mal est fait", and it counts as his phrase.

**The calm**
- When every friend who is awake has 8 good moves in a row at the same time, the room turns gold and each of them gets +3 health. The count then starts again. It can happen at most five times in the song.

**Fainting**
- At zero health a friend passes out: his lanes go dark, and he hears the song muffled. His moves are not asked while he is out.
- The others have 15 s to wake him: together they must hit at least 75 % of their moves in that time. The time does not run during the breath.
- **Rescued:** he wakes with 25 health. **Not rescued, or the song ends first:** cold water wakes him with 15 health and −10 happiness.
- After waking he has 3 s without moves. He can faint again.
- If two friends are out, one good run counts for both.
- **Everyone out at the same moment loses the day.** It restarts from its morning by the existing rule.
- A friend playing alone is woken by cold water the first time, after 5 s and without the happiness penalty. The second time, the day is lost.
- A friend leaving the game never loses the day: if everyone who remains is out, the cold water wakes them.

**Team score:** the good moves out of the moves asked, for all present friends together. A stray press does not change it, and moves not asked do not count.

The board during the tea shows the team score and, for each friend, his longest run, his number of yells and his faints. It gives two titles: "Most relaxed" and "Loudest". The group leaves when the tea is over.

### Home through the storm

- Sunday's road from the airport to the villa, about 3.4 km, at night in heavy rain. The group sits in the Lodgy in the seats it had on arrival, and the picture starts at the edge of the city.
- **The road is Sunday's without what makes people get out:** the rocks, the roadblock, the roadworks and the pit become plain road. Mud and the bends stay. The roadside stops are closed.
- No enemies, animals, fuel burn, coins or items. Everyone stays in the car.
- **Grip** is the game's existing rain grip. Heavier rain is only seen and heard, except in the puddles.
- **Visibility** is about 60 m. Lightning lights the whole road softly about every 30 s, with thunder after it, never as a rapid flash. With reduced motion set, the sky brightens slowly instead.
- **Eight big puddles** cross the road, visible from 40 m as shining patches. The car has less grip in them. Entering one above 50 km/h throws a sheet of water over the windscreen.
- There is no time limit. At about 70 km/h the drive takes 3 minutes. A wreck, a flip or a car that is stuck goes back to the last checkpoint by the existing rules.

**The windscreen**

| | Starting value |
|---|---|
| Steam, from 0 (clear) to 100 | rises by 1.5 per second, plus 1 for each passenger |
| Sheet of water from a puddle | +50 at once |
| A passenger wiping (holding use) | −12 per second |
| Arm tired | after 4 s of wiping; ready again after 8 s |

- With one passenger the glass steams over in 40 s and he can just manage it. With five it takes 15 s, and they have to take turns.
- At 100 the driver still sees through a patch the size of a hand.
- The driver starts with the view from inside the car. If he changes to the view from outside, the same steam and water cover his picture, so it gives no advantage.
- The passengers see the glass, its steam and whose arm is tired. They cannot help by looking: their own view of the road is steamed up too, but less.
- A driver alone in the car gets steam at 0.5 per second, never above 40, and wipes for himself.

**The end:** the villa's gate and its warm windows appear through the rain, the picture fades, and the group is home at 23:00.

### Joining, leaving and saving

- A friend who joins arrives where the group is: a free seat of the car or beside it in the jam, a free table from the next section of the song, a chair at the tea, or a free seat in the storm.
- A friend who leaves keeps what he has. His table stays empty and his neighbours become each other's. If the driver leaves during the storm, the car stops and the first passenger in join order gets the wheel.
- Absent friends are "at the WC" as usual. No goal needs a particular friend.
- Nothing new is stored in the saved week. As today, a week reopened in the middle of a day starts again from that morning.

## Controls

- The four moves use the arrow keys, or D, F, J and K. On a phone they are four large buttons, two under each thumb, and two can be pressed at once.
- They extend Tuesday's beat button: moves are shown as well as heard, timing is measured on the player's own device and checked by the server, so that a slow connection does not cost health.
- Wiping, calming and vibecoding use the existing use button. Pushing works as today.

## Goals, non-goals and anti-goals

**Goals**
- Wednesday is playable from morning to sleep after 41f-2, and 41f-1 is playable alone.
- Everyone has something to do in both drives.
- Suffering on the table is funny to the others.
- Every part works with one to six friends.
- The riad is recognisable to the people who were there.

**Non-goals**
- Choosing between songs or levels of difficulty.
- Walking freely around the riad, or swimming in its pool.
- A second parking challenge or a second search for the way.
- New streets beyond what the riad needs.
- Changes to the race mode or to Sunday's drive.

**Anti-goals**
- One friend with no sense of rhythm costing the group the whole day again and again.
- A jam where the car stands still and nobody can do anything about it.
- A storm so dark that the driver feels cheated.
- Shaking and flashing that make anyone unwell.
- Phones slowed down by rain, steam, plants and coloured lights.

## Constraints

- No real brand, business name or person's photo in the game or the repository. The owner's photos are references only. The paintings are original.
- Models and music are CC0 or CC BY and credited, or original, within the art pass budgets.
- The server decides everything that touches money, health and goals.
- The masseurs are drawn with respect: the joke is always on the friends. Everyone is decently covered.
- The blue light, lanterns and lightning are cheap glows on phones, not real lights.

## Approaches

**Splitting the work**
1. **The morning and the traffic, then the massage and the storm (chosen by the owner).** Each part is playable and can be judged alone.
2. The massage first: the funniest part soonest, but the day feels unfinished until the drives arrive. Rejected.
3. Everything in one step: a long wait and one very large review. Rejected.

**The drives:** only the storm home (loses the jam), only the traffic (too close to Tuesday), or **both (chosen by the owner)**.

**The massage:** friends massaging each other in pairs (awkward with odd numbers, and not what happened), a pure dance game (the others hardly matter), or **pain that spreads (chosen by the owner)**.

**Stakes:** health never below 10 (mistakes stop mattering), the normal downed rule (one weak player costs everyone the day), or **fainting with a rescue (chosen by the owner)**.

**The jam:** finding a way round (repeats Tuesday), weaving through (only the driver plays), or **getting out to clear the way (chosen by the owner)**.

**The storm:** pushing the car out of floods (repeats the jam), only driving (one person plays), or **wiping the windscreen (chosen by the owner)**.

## How it fits what exists

Checked in the code on 2026-12-24:

- Goals stay in the day list. "Vibecode together" and the outing's goals need new kinds of goal.
- The outing is a chain of small worlds, like Monday's: the quarter, the riad, the storm road.
- The rain, its lower grip, its sound and the villa's wet stone exist. Today the weather belongs to the room, so the plan must let a world set its own, together with the time of day that Tuesday already needs.
- Sunday's road has rocks, a roadblock, roadworks and a pit, so the storm needs its own variant of it. Sunday's road itself must not change.
- Today that road also has enemies, animals, random items and fuel burn. The buggy race already shows how to build a world without enemies and fuel burn.
- Health is carried between worlds. Fainting on the table is not the existing "downed" state and must not trigger its timer.
- The view from inside the car exists. The steamed glass is new.
- From Tuesday's first part (41e-1), still to be built: the quarter, the traffic, the attendant, the first-aid kits, the 60 s rule while the clock is paused, and the beat button, which the gym uses first. Nothing here needs 41e-2.

## Left to the builder (the plans)

- The riad's place in the quarter, the exact route and the layout of the three blockages.
- Message and state shapes.
- The timing tolerance of a move, the tempo, the exact moves and the music.
- The lines of the masseurs, the attendant and the two men arguing.
- The look of the lanes, the board and the steam, within the step 46 interface.
- Models, budgets and the test lists.
- A test that a scripted Lodgy fits through every gap in the jam, and one that a scripted group of six and of one can reach the riad in time.
- A test that a scripted Lodgy drives the storm road at 70 km/h in the rain without leaving it.
- `ROADMAP.md`: the entry for this step and its decisions-log line are written when 41f-1 starts.

All rates and prices are starting values. Tuning and feel are the owner's call.
