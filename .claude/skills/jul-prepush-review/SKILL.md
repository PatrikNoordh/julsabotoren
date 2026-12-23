---
name: jul-prepush-review
description: "Stage 4, for risky Julsabotören changes: a fresh, read-only session tries to break the exact commit about to be pushed: expose the saboteur, cheat from a phone, drop the connection, reload the TV, act twice or at the last second. Use before pushing changes to the game rules, realtime, roles, sabotage, voting or saved state."
argument-hint: "JUL-<N>, optionally 'base <commit>' for a stacked branch"
---

# Pre-push review — Julsabotören

Input: `$ARGUMENTS`

`jul-review-pr` asked if the change is right. **Your job is to break it.** If this conversation built or reviewed the change, stop and ask for a new session. A fresh subagent counts as one.

**Read-only on the repo,** apart from the report. Experiments run in a temporary copy (`CLAUDE.md` § Temporary copy).

## Step 1 — What is being pushed

`git status --short --branch`, `git rev-parse HEAD` and `git diff <base>...HEAD`, where `<base>` is the commit in the input, otherwise `origin/main`. Uncommitted work: stop, the verdict covers one commit.

Read the issue, `pr.md` and `report.md`. Leave the other reports until Step 3. If `prepush.md` exists, this is the next round: check that its findings are closed, then attack the fix.

## Step 2 — Attack

Try each one the change can reach:

| Attack | Examples |
|---|---|
| **Find the saboteur** | Listen on every channel another phone can name. Read presence, the TV's page and saved state. Look over a shoulder: a different button, delay, sound or vibration. Match the sleigh's drop to someone's tap |
| **Cheat from a phone** | Vote twice or as someone else, complete a task without playing, sabotage as an elf or during the cooldown, send events in the wrong phase or with broken content |
| **Drop out** | Lock the phone, reload it, or lose the network in each phase. Join late, join twice, or leave for good while everyone waits |
| **Reload the TV** | In each phase, above all with a timer running or votes half in. Two TVs with the same room |
| **At the same time** | The last vote as time runs out, two phones picking the same character, a double tap, events arriving late or in the wrong order |
| **Numbers** | 3 and 8 players, only two who can be the saboteur, a tie, everyone skips, the sleigh exactly full, a sleigh already at zero |
| **The normal case** | Does a new guard stop something that should work? Can a whole game still be finished? |

Prove a break by running it. A finding needs a path that can be reached; without one it is a question.

Break guards on purpose only in code changed after the commit in `self-review.md`. Without that report, break every guard the change touches.

## Step 3 — Claims

Every claim in `pr.md` and `report.md`: true, false or not proven. Then read `self-review.md` and `review.md`: something marked as proven that did not hold is a finding.

## Step 4 — Report

Save as `prepush.md` in the stage folder, delete the temporary copy, and check that `git status --short` is as before.

```markdown
## Pre-push review of JUL-<N>, round <n>
Reviewed: <full sha>
Verdict: ✅ GO / ❌ FIX FIRST

### Findings
🔴 / 🟡 <one line> (sure / likely)
- Where, trigger, effect, evidence, suggested fix
### Attacks that held
| Attack | Result | Run or read |
|---|---|---|
### Not tried, and why
```

🔴 always means FIX FIRST. A way to find the saboteur, or a game that cannot be finished, is always 🔴.

Next: GO → `/jul-git-ship`. FIX FIRST → `/jul-self-review`, then a new round here.
