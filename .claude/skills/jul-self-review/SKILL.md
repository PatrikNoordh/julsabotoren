---
name: jul-self-review
description: "Stage 3 for Julsabotören: check and fix the fresh review's findings, compare what the TV, an elf and the saboteur see before and after, break every new or touched guard on purpose to test the tests, and write the squash message and PR report. Use after jul-review-pr, or straight after jul-implement-ticket for docs."
argument-hint: "JUL-<N>, or nothing for the current branch"
---

# Self-review and fixes — Julsabotören

Ticket: `$ARGUMENTS`. Be as strict as someone who has never seen the code. Nothing is pushed here.

**Docs** do Steps 1, 5 and 6. **Normal and risky** do all. `<base>` is the ticket's Base in `.jul/rush.md`, otherwise `origin/main`.

## Step 1 — Start

Commit finished work. Read `git diff <base>...HEAD` and `review.md` in the stage folder, or `prepush.md` after a pre-push review. A normal or risky change without a review: run `/jul-review-pr` in a fresh agent first.

## Step 2 — The findings

Each finding is a claim to check:

- **Holds, 🔴 or a real bug:** failing test, fix, run the tests
- **Holds, small:** fix it if quick, otherwise one line in `.jul/rush.md` § Found, not fixed
- **Does not hold:** drop it, with one line why

A defect this change causes is fixed here, never "for later". Then read the whole diff yourself.

## Step 3 — Before and after

For every change to what someone sees or can do, one row each for the TV, an elf, the saboteur, an excluded player, and a phone that just reconnected, where they differ:

| What | Who | Before | After | Test |
|---|---|---|---|---|

A difference the ticket does not ask for is a finding, above all one between an elf and the saboteur. Nothing changed: say so in one line.

## Step 4 — Break it on purpose

In a temporary copy (`CLAUDE.md` § Temporary copy), break **every guard the change adds or touches**: phase checks, duplicate checks, the cooldown, who can be picked, what is sent where.

1. Say the change and which test should fail
2. Make it and run the tests
3. Nothing fails: a test is missing or the line is not needed. Fix it now

No guard in the diff: say so.

## Step 5 — Checks and PR texts

Run `CLAUDE.md` § Checks, with counts. Write `pr.md` and `report.md` in the stage folder as in `jul-git-ship` Step 5, with only claims that were run on this code. Fix any doc the change made wrong, and commit.

## Step 6 — Report

Save as `self-review.md` in the stage folder:

```markdown
## Self-review of JUL-<N>
Commit: <full sha> | Level: <docs / normal / risky>

### Found and fixed
### Before and after
### Broke on purpose
| Guard | Change | What failed (name the test) |
|---|---|---|
### Checks
### Open
```

Next: **risky** → `/jul-prepush-review JUL-<N>` in a new session or fresh agent. **Docs and normal** → `/jul-git-ship`. In a rush: stop here.
