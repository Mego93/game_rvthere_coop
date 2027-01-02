# Step 41h-5: the field for the album's secret word

Design: `../specs/2026-12-24-saturday-design.md`, "The private album". Client module: `net/album.ts` (rules 21 to 25 of `saturday-private-album.md`), unchanged. No change to `packages/worker`.

Files, in `packages/client/src`: `net/pageAlbum.ts` (`createPageAlbum(album): Album`), `ui/albumWord.ts` (`createAlbumWord(album)`, `albumLine(view)`), `ui/albumField.ts` (`createAlbumField(doc, word): AlbumField` with `element`, `show(on)`, `leave()`). Changed: `main.ts`, `game.ts`, `side/sideRun.ts` (takes `album`), `side/streetPlace.ts`, `ui/lobby.ts`, `ui/runMenu.ts`.

1. `main.ts` makes one album for the page (`createPageAlbum(createAlbum(...))`), and one `createAlbumWord` on it. The lobby's field, the menu's field and `sideRun` all use that album.
2. Once `load()` has been asked for, a later `check()` that answers `open` starts `load()` again. `sideRun` asks for `load()` when the flight and the street open, and the street asks again when the phone buzzes, before it takes the group photo.
3. The field shows in the lobby when the story's day is Saturday (7) or the week is finished, and in the run menu during a story.
4. The remembered word is tried once a page, when a field first shows. Without a remembered word there is no request. Nothing retries by itself.
5. One line says the state: "Your album is closed.", "Checking…", "Your album is open.", "That word is wrong." (with "Your album is still open." if it is), "Too many tries. Wait N min.", "There is no album on this server.", "No connection. Try again." While waiting, Open is off, and the minutes left are brought up to date every 15 s.
6. The input is `type="password"` with a Show button, `autocomplete="off"`, no capitals or spelling help, 16 px text, no `name` and no form. Enter and the Open button try the word; a blank word is not sent.
7. The typed text is cleared when the album opens, on "Forget the word" (shown while open) and when the field goes from the screen.
8. The word goes only to the album's requests (in the body) and, once accepted, to local storage. Never into a server message, the chat, the address, a log, a shown text or an attribute.
9. A `keydown` in the input goes no further, except Escape and Tab. The run menu keeps the focus in the field when it is rebuilt.
10. Each player sees only their own state: nothing about the album is sent to the room.

## Tests

- `pageAlbum.test.ts`: rule 2, and no `load()` before it was asked.
- `albumWord.test.ts`: rules 4, 5 and 8 against a real `createAlbum` with a made-up word, a faked server and pictures made by code.
- `albumField.test.ts`: rules 6, 7, 8 and 9 on a small fake document.
- `lobby.test.ts`: rule 3. `sideRun.test.ts`: rules 1 and 2.
- By hand, in the game with the server's answers faked: both sizes, lobby and menu.
