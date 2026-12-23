# Julsabotören

A Christmas party game for the family. The TV is the game board and the phones are the controllers. The elves fill Santa's sleigh together while a secret saboteur tries to stop them.

The game's text is in Swedish and English. Code and documentation are in English.

See the [project plan](docs/PROJECT_PLAN.md) for rules, tech choices and build steps.

## Run it

Needs Node 22.18 or newer.

```bash
npm ci
cp .env.example .env.local   # then fill in the two values
npm run dev
```

The TV view is at `/`, the phone view at `/spela?rum=ABCD` with the room code the TV shows. To open it from a real phone on the same network, run `npm run dev -- --host` and open the TV at the network address it prints.

In Supabase, "Allow public access to channels" must be on (Realtime settings, on by default). Without the two values both views say that the game is not connected.

To deploy, import the repository in Vercel and set the same two variables.

## Check it

```bash
npm run lint
npx tsc -b
npm test
npm run build
npm run play   # the lobby and two whole games in Google Chrome, screenshots in screenshots/ (about 10 minutes)
```
