# Step 41h-6: the walk home with Huu's piano, in the game

Rules and drawing: `saturday-walk-home-piano.md` (numbers there; rule 12 to 20 unchanged). Design: "The walk home", "Huu's piano". Where the two streets differ, the design wins.

Files: `shared/src/index.ts` (exports `story/walkHomePiano`, no more `story/walkHome`), `shared/src/protocol.ts`, `server/src/room/{homeStage,sideStage,room,server}.ts`, `client/src/side/{streetPlace,sideRun,sideStage,endingModel,endingHeard}.ts`, `client/src/prediction/walkPredictor.ts`, `client/src/audio/audio.ts`, `client/src/{game,main}.ts`, `client/src/render/walkHomePiano/`.

1. Protocol: client `{ type: 'pianoNote', note, strength, at }` and the same shape from the server; both checked with `isPianoNote`. `StreetSideView` is `{ kind, walk: WalkView (the new one), idle, seed }`.
2. `homeStage` runs `walkHomePiano`: a friend cut off, or joining a finished train, `enterStreet`s; leaving `leaveStreet`s; coming back is the same place, standing.
3. `closeMetro` when no rider is left (a dropped rider stays one until the train ends). The white of the cut is added to `left`, so the last one off has the full 45 s (90 s for Huu alone) from seeing the street; nobody is idle on the white.
4. Street inputs: `moveX`, use (use or interact, held), and `played` = a strike the server let through since the last step. The stage is over at the walk's `done`.
5. A note passes only from Huu, in the street stage, through `createNoteGate`; a strike only while he can play, the release of a passed strike always. It goes to those `hearsHuu` says, and to no one else.
6. A message that starts as a `pianoNote` is counted by a second limiter of its own, with the same limits, so notes never take from the inputs; anything else behind that start is refused. The client gates what it sends, so at most about 60 a second go out.
7. The street place: predicted own walk (the shared rules on the own friend), scene, overlay, panel for Huu while `canPlay`, sound on the page's audio (`GameAudio.bus()`), silent when paused, hidden or disposed; friends play what arrives through `createPlayback` (0.3 s), softer.
8. While seated the game's `moveX` is ignored (the joystick cannot lift him by chance); an arrow or "Get up" does. Keys by `event.code`; the panel takes none from a text field; its keys reach nothing else in the game. Standing up releases every note.
9. On a phone, "Play" is the use button at the piano; the large keys keep to the safe area. The chat and emotes stay closed, as today.
10. Photos from the page's album; without its group photo, the game's `pictures/trip/group.jpg` (the six characters). Suitcases in the train's colours. The menu button is hidden over photo, dark, words and done, and returns for 3 s on a touch or key.
11. Removed: the old street (drawing, rules, page, sounds, files only it used). `creditCards` moves to `walkHomePiano`.

## Tests

Server: `homeStage.test`, `room.ending.test`, the note relay and the limiter. Client: predictor, street model, keys in a field, group picture fallback, suitcase colour, page audio. One run in the game at both sizes with Huu playing and a second friend in his street.
