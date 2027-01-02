# Saturday: the street with Huu's piano in the game

The owner chose the street of `saturday-walk-home-piano.md`; the other one goes. This replaces the street's part of `step-41h3-ending-connect.md`; the flight, line 14 and the finished week stay as they are.

## Rules

1. The shared index exports `story/walkHomePiano`; `story/walkHome` is deleted. `StreetSideView` is `{kind, walk, idle, seed}`; the seed orders the pictures.
2. `homeStage` enters a friend in the street at his cut, sets him away when he disconnects and back where he stood when he returns.
3. Once nobody is left on the train, or coming back to it, the last seconds start; never sooner than 12 s after the last cut, when the last one off sees his street. Nobody is idle on that white screen. They are 45 s, or 90 s when only Huu is there.
4. The stage is over when the walk is done and the metro is done.
5. Message `{type:'piano', notes: PianoNote[]}` (1 to 42 notes), both ways. The client sends at most one a tick. The server takes strikes only from Huu, seated, before the lamp and not in a pause; releases of notes that passed always pass. 20 strikes a second. It sends what passed to the friends already in their streets, and nobody else.
6. The client plays the notes 0.3 s late in their rhythm. What is more than 0.5 s overdue (a hidden page) is not struck.
7. Walking is moved ahead; sitting, and everything while seated, is drawn as the server says.
8. While the piano is open it takes its own keys. A menu, a pause or a hidden page lets go of every key and hides it. The lamp closes it and the last notes ring.
9. Sound goes through the game's own sound (mute included), and is silent in a pause and on a hidden page.
10. The suitcase has the colour it has in the train.

## Tests changed

`ending/views.test.ts`, `homeStage.test.ts` (fields; Huu alone 90 s), `room.ending.test.ts` (length of the walk; notes), `walkPredictor.test.ts`, `endingModel.test.ts`, `endingHeard.test.ts` (the street's part goes), `soundMap.test.ts`, `walkScene.test.ts`.

## Deleted

`shared/src/story/walkHome`, `client/src/render/walkHome`, `walk-home.html`, `public/models/paris`, `public/pictures/trip`, their credits, and the sounds `suitcaseWheels`, `streetPiano`, `phoneBuzz`.
