---
name: jul-implement-ticket
description: "Stage 1: build a Julsabotören ticket end to end: read the GitHub issue, branch, write a failing test first, implement by CLAUDE.md, check, commit in small steps and report. With 'auto' it also runs the reviews and stops before the push. Use when asked to implement or start a ticket, e.g. 'build JUL-3'. For several tickets in a row, use jul-rush."
argument-hint: "JUL-<N> or an issue number, optionally 'auto', e.g. JUL-3 auto"
---

# Implement a ticket — Julsabotören

The ticket is: `$ARGUMENTS`. Follow `CLAUDE.md`.

| Mode | Meaning |
|---|---|
| none | The developer is here. Stage 1 only |
| `auto` | One ticket, stages 1 to 4 without stopping: § Auto mode |
| `rush` | Started by `/jul-rush`: the branch is checked out, nobody can answer, and the rush runs the reviews. Skip Step 2 and stop after Step 6 |

## Step 1 — Read the ticket

```bash
gh issue list --state all --search "JUL-<N> in:title" --json number,title,body,state --limit 10
```

Use the issue whose title starts with exactly `[JUL-<N>]`: the search for `JUL-1` also matches `JUL-10`. Read the part of `docs/PROJECT_PLAN.md` it builds, and check the code as it is today for what already exists.

**Stop and ask before writing code** when the ticket needs something from the "Ask before" list in `CLAUDE.md` that neither it nor the approved plan names, or would break one of the game rules. In `auto` and `rush`: say what stopped it and the one question.

## Step 2 — Branch

```bash
git switch main
git pull --ff-only origin main
git switch -c jul/JUL-<N>-short-description
```

If the branch exists, ask whether to continue on it; in `auto`, continue and say so.

## Step 3 — Plan

A short list, then go on without waiting: the level (`CLAUDE.md` § Stages), the first failing test and why it fails today, what will prove each criterion, and what stays out.

## Step 4 — Build

**Failing test first,** and it must fail on the behavior, not on an import. Nothing to test, such as setup or pure looks: say so.

Then one layer at a time, tests green before the next: **game rules → realtime → TV → phone → theme**. What matters most:

- **Game rules** are pure functions in `src/game/`: time and randomness come in as arguments, so tests are exact. Numbers live in `config.ts`.
- **Messages from phones are untrusted.** The TV checks the shape, the phase, the player and duplicates, and ignores what does not fit without crashing.
- **Roles:** follow game rules 2 and 3 to the letter. When a message or a screen differs for the saboteur, ask what a neighbor or another phone could see.
- **Dropped connections are normal.** Every phone screen can be rebuilt from what the TV sends when it reconnects. Timers follow the TV's end time, not a count on the phone.
- **Phone screens:** they work at 360 px wide and in all three sizes, without zooming, text selection or scrolling by accident, and with large targets.
- **TypeScript:** no `any`, no casts that silence errors, no `@ts-ignore`.
- **Texts** in Swedish and English, from the theme.

## Step 5 — Check and commit

Run `CLAUDE.md` § Checks before every commit. For a change to the game flow, also play it through with a TV and three phones in separate browser contexts, and write what you saw. If Supabase is not connected yet, say "not run".

Then read the whole diff as a strict reviewer (`git diff <base>...HEAD`), fix what you find, and commit in small steps that each build.

## Step 6 — Report

Save as `build.md` in the stage folder and print it:

```markdown
## [JUL-<N>] <title>
Commit: <full sha> | Level: <docs / normal / risky>

### What was built
### Acceptance criteria
- [x] AC1: <how it was verified>
- [ ] AC2: <why not>
### Try it
1. <step, and on what: TV, elf's phone, saboteur's phone>
### Decisions
### Checks
Failing first: <the test, and what it said> | lint / tsc / test <count> / build / played through: <result or "not run: why">
### Needs the developer
```

Do not push, open a PR or write to GitHub. Never call a criterion done that was not verified.

Next, without a mode: **docs** → `/jul-self-review` here. **Normal or risky** → `/jul-review-pr JUL-<N>` in a **new** session.

## Auto mode

A rush of one ticket. After Step 6, follow `jul-rush` Step 3 from **Review**, with its § Reviewers and Step 4. This session is the build agent and fixes the findings itself. Base is `origin/main`. End with the message in `jul-rush` Step 5.
