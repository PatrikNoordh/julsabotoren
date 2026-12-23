---
name: jul-review-pr
description: "Stage 2: fresh, read-only review of a Julsabotören branch or pull request before it merges: is the ticket really done, can anything reveal the saboteur, does the TV stay in charge, does reconnecting work, and can a 6-year-old play it? Use when asked to review a PR or this branch."
argument-hint: "JUL-<N>, optionally 'base <commit>' for a stacked branch, or a PR number"
---

# Review — Julsabotören

The argument is: `$ARGUMENTS`

**If this conversation built the change, stop** and ask for a new session. A fresh subagent counts as one.

**Read-only.** Never edit, switch branch or commit. The one file you write is the report. Don't read `build.md` before Step 4.

## Step 1 — What to review

`<base>` is the commit in the argument, otherwise `origin/main`:

```bash
git status --short --branch
git rev-parse HEAD
git log --oneline <base>..HEAD
git diff <base>...HEAD
```

For a PR number: `gh pr view`, `gh pr diff` and `gh pr checks`. Read the issue and make your own list of its criteria.

## Step 2 — Read

Every changed file in full, and the callers of changed functions.

## Step 3 — Check

**Game rules (a failure is 🔴)**
- Nothing outside the saboteur's own channel tells who it is: broadcasts, presence, channel names, saved state another phone can read, the URL, logs, the TV screen
- The saboteur's phone does not stand out: layout, timing, sound, vibration, or a request the others never make
- The TV decides. A phone cannot set state, vote twice, act in the wrong phase, act as someone else, or get around the cooldown
- Reconnecting gives back the same character and role. Reloading the TV continues the game
- An excluded player can never be picked, and the marking is gone once the game has started
- Winning, ties, skipped votes and the sleigh follow `docs/PROJECT_PLAN.md`, for 3 to 8 players
- No secret key, `.env` file or real family name in the diff

**Playable by a 6-year-old (🟡, or 🔴 when they get stuck)**
- Every action can be understood without reading. Color always comes with a symbol
- Large targets, all three sizes, 360 px wide. The TV can be read from the sofa

**Code (🟡)**
- Structure, texts in both languages, and no hardcoded text, colors or numbers (`CLAUDE.md` § Code structure)
- Timers, listeners and channels are cleaned up. React runs effects twice in development: nothing is counted or joined twice
- No `any` or silencing casts, dead code, leftover `console.log`, or work outside the ticket

**Tests**
- Run `CLAUDE.md` § Checks and give counts
- Each new test would fail without the change and checks what its name claims

**PR texts,** if they exist: they follow `CLAUDE.md` § Workflow, and every claim is true.

## Step 4 — Report

Now read `build.md`: a claim the code does not support is a finding. Print the report and save it as `review.md` in the stage folder. Each issue has a trigger and an effect; without them it is a question. "No issues" is a good result: say what was checked.

```
## Review — [JUL-<N>] <title>
Reviewed: <full sha>
**Status:** ✅ Approved | ⚠️ Needs changes | ❌ Blocked

### Issues
| Severity | File:line | Trigger and effect |
|---|---|---|
### Acceptance criteria
- AC1: ✅ <file:line> / ⚠️ partial / ❌ missing
### Checks
<counts, or "not run: why">
### Questions
### Verdict
```

- 🔴 **Blocker:** a game rule broken, the game can get stuck, a failing check, a criterion claimed but not met
- 🟡 **Warning:** fixed before the merge if it is quick
- 🟢 **Suggestion:** optional

Don't invent issues or suggest refactors outside the ticket. Ask the developer before posting anything on GitHub. The review is advice: never merge.
