# Julsabotören

Family party game: the TV is the board, phones are controllers. Read [docs/PROJECT_PLAN.md](docs/PROJECT_PLAN.md) before starting a build step; it holds the rules, scope and build order.

**Deadline: playable on 24 December 2026.** A working, simple version beats more features. Get through build step 4 before polishing anything.

## Project constants

- Repo: `PatrikNoordh/julsabotoren` (private)
- Branch: `main` only
- Stack: React, Vite, TypeScript, Supabase Realtime, Vercel

## Workflow

This replaces the "user types all code" and "user runs git" rules in the user's global skills (`implement-ticket`, `git-commit` and similar) for this project.

1. Claude writes the code, one build step from the plan at a time.
2. Before committing: type check and build pass, and the change has been tried in a running app. Changes to the game loop are tried with a TV and at least three players in separate browser contexts, so they do not share a `playerId`.
3. Claude commits to `main` and pushes after each finished build step. No tickets, branches or pull requests.
4. Report briefly what works, what was not tested, and what the next step is.

Ask first before adding a feature outside the plan, changing game rules, or doing anything that costs money.

Commit messages: `type: Present tense description`, with type `feat`, `fix`, `style`, `refactor`, `chore`, `docs` or `test`.

## Language

- Code, comments, commits and documentation: English.
- Game text: Swedish and English. Never hardcode it in components; keep both languages together in the theme's texts.

## Rules that must hold

- The TV owns all game state and decides everything. Phones only send events.
- Never reveal the saboteur: roles go only on the per-player channel, never in shared state, broadcasts to everyone or presence. The saboteur's screen looks almost identical to the others.
- A phone that reconnects gets the same character and role back. Reloading the TV does not end the game.
- All balance values (times, targets, cooldowns) live in one configuration file.
- Minigames all take `{ difficulty, size, onComplete }`.
- The youngest player is 6 and cannot read: icons and pictures carry the meaning, color is always paired with a symbol, and touch targets are large.
- Only the Supabase URL and public key may reach the client. Never commit `.env` files or use the secret/service-role key.
