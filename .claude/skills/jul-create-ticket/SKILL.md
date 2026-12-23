---
name: jul-create-ticket
description: "Create a GitHub issue for Julsabotören from a short description or from the approved rush plan. Use when asked to create or add a ticket or issue, or to save a bug or an idea for later."
argument-hint: "Short description, or 'plan' for the tickets in an approved .jul/plan.md"
---

# Create a ticket — Julsabotören

The request is: `$ARGUMENTS`

With `plan`: create the tickets in `.jul/plan.md` in order, one at a time, only if the file holds the developer's yes. Otherwise the request itself is the yes for that one ticket.

## Step 1 — Does it exist?

Search the code and `gh issue list --state all --search "<key words>" --json number,title,state`. If something matches, show it and ask before going on.

## Step 2 — Number

```bash
gh issue list --state all --limit 300 --json title --jq '[.[].title | capture("^\\[JUL-(?<n>[0-9]+)\\]").n | tonumber] | (max // 0) + 1'
```

The JUL number and the issue number can differ: PRs share GitHub's counter.

## Step 3 — Write it

In English, small enough for one branch. A ticket that needs more is split.

```markdown
## Why
<What it gives the players.>

## Acceptance criteria
- [ ] AC1: <specific and testable>

## Not included
<what stays out>

## Notes
- Level: <docs / normal / risky>
- Plan: <build step in docs/PROJECT_PLAN.md, or "outside the plan">
- Depends on: <JUL-<N> or "none">
- New package: <name and why, or "none">
- Only the developer can do: <a step, or "nothing">
```

For a bug, replace Why with what happens, what should happen, and the steps, with the device and the phase of the game.

## Step 4 — Create it

```bash
gh issue create --title "[JUL-<N>] <Imperative title>" --body-file <file outside the repo>
```

Report the number, title and link. Issues only: never create branches, commit or change code here.
