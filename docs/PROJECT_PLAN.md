# Julsabotören – project plan

Build a party game for the family. The TV (a computer over HDMI) is the game board and the phones are the controllers. It must be playable on 24 December. A working, simple version comes before more features. Work through the build steps below; test and commit after each one.

## Language

- The game's text is in Swedish and English.
- Code, comments and documentation are in English.

## Tech

- React, Vite, TypeScript. Deployed to Vercel.
- Supabase Realtime (broadcast and presence). No database in V1.
- Two views: `/` is the TV (host), `/spela?rum=ABCD` is the phone.
- The TV owns all game state and decides everything. Phones only send events.
- Roles are sent on a separate channel per player.
- `playerId` is stored in localStorage, so a phone that loses its connection returns with the same character and role. The TV saves its state so that a reload does not end the game.

## Players and lobby

- 3–5 players; the code must handle 8.
- Join by QR code, enter a name (or get a ready-made one) and pick a character with its own color.
- Each player chooses the size of text and buttons: small, medium or large.
- On the TV, the host can mark players who cannot become the saboteur. Starting requires at least two who can. The marking is not visible once the game has started.

## Game flow (3 rounds)

1. **Role:** hold to see a large picture, nice elf or mischievous elf. Hidden on release.
2. **Work, 75 seconds:** one minigame follows another. Completed tasks fill the sleigh.
3. **Meeting, 45 seconds:** talk. The TV shows what happened, but not who did it.
4. **Vote:** tap a character, or skip. A tie means nobody is singled out.
5. **Reveal:** dramatic animation. Nobody is eliminated from the game.

**Winning:** if the saboteur is voted out, the elves win immediately. Otherwise the elves win if the sleigh is full after round 3, and the saboteur wins if it is not.

**Sabotage:** the saboteur plays the same minigames and has a discreet button that lowers the sleigh, with a 20-second cooldown. The screen must look almost identical to the elves' screens, so that a neighbor learns nothing from it. The TV shows the effect with a delay of a few seconds.

The sleigh's target scales with the number of players. All balance values live in one configuration file.

## Minigames

1. **Wrap presents:** swipe in the direction of the arrow.
2. **Sort presents:** drag to the matching color and symbol.
3. **Shake snow (if time allows):** shake the phone, with tapping as a fallback. iPhone requires HTTPS and permission for the motion sensor.

## Requirements for all ages

- The youngest player is 6 and does not read. Icons, colors and pictures carry all important information. Text is only a complement.
- Every minigame shows a short animation of what to do.
- Color is always combined with a symbol.
- Large touch targets, and no penalty for being slow beyond the timer.

## Style

Santa's workshop in gingerbread style: soft Christmas red background, icing-white outlines, red and green. Custom graphics in SVG and CSS. Christmassy background music and sound effects from the TV (sound is started with a button press), preferably synthesized so that no external files are needed.

## Prepare for, but do not build

- **Tracks:** a theme (graphics, sound, texts, minigames) is one object in its own folder. A dark traitor track may come later.
- **Difficulty:** every player has a `difficulty` field (default `normal`), and minigames receive it as input.
- **Score:** the player has `score`, and the TV logs events (completed task, correct vote) in a list.
- **New minigames:** all follow the same interface, `{ difficulty, size, onComplete }`.

## Build steps

1. Project, deploy to Vercel and connection to Supabase.
2. Lobby: room, QR code, join, character, size, saboteur exclusion.
3. The whole game loop with a simple "tap here" task: roles, timer, sleigh, meeting, vote, reveal.
4. Sabotage.
5. The minigames, one at a time.
6. Gingerbread style, animations and sound.
7. Test on real phones (iPhone and Android) against the deployed address: reconnection, locked screen (use Wake Lock) and three players.

The game must be playable after step 4. If time runs short, steps 5 and 6 are the ones to cut down.
