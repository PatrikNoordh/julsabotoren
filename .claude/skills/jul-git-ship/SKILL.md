---
name: jul-git-ship
description: "Stage 5: ship a finished Julsabotören branch: make sure the reviews cover this exact code, run the checks, move it onto main, push and open a PR with a Why/What/Note description. Only after the developer's yes. Use when asked to ship, push or open a PR for a finished ticket."
argument-hint: "Optional: JUL-<N>"
---

# Ship — Julsabotören

Ships the current `jul/...` branch as a PR to `main`. Argument: `$ARGUMENTS`

Never run this without the developer's yes to ship this ticket. Their own `/jul-git-ship` is a yes to push and open the PR, not to merge.

## Step 1 — Is it ready?

- On `main`: stop. The branch follows `jul/JUL-<N>-...`, or `jul/<name>` for work without a ticket (then use `[setup]` and leave out `Closes`).
- Uncommitted changes: commit them by the rules in `CLAUDE.md` § Workflow, or ask if they are not part of the ticket.
- The reports cover this commit:

| Level | Needed |
|---|---|
| Docs | `self-review.md` |
| Normal | `review.md` without an open 🔴, and `self-review.md` on this commit |
| Risky | The same, and `prepush.md` with ✅ GO on this commit |

A later commit with only docs is fine. Anything else is unreviewed: stop and say which stage to run. If the developer says to ship anyway, write `Skipped stage: <which, and why>` in the Note.

## Step 2 — Move it onto main

`git fetch origin`, then for a branch that started from `main`: `git rebase origin/main`.

**A stacked branch** started from the ticket before it, which reached `main` as one new squash commit. Move only this ticket's own commits, with its **Base** from `.jul/rush.md`:

```bash
git diff <Base>...HEAD | git patch-id --stable
git rebase --onto origin/main <Base> jul/JUL-<N>-short-description
git diff origin/main...HEAD | git patch-id --stable
```

- The ticket below must be merged first. If not, stop: this PR would contain both.
- The same id: the reviews still count. A different id: back to `/jul-self-review`.
- Write the new tip in the rush log.
- Conflicts: `git rebase --abort`, stop and report.
- Never rebase a branch that is already pushed: use `gh pr update-branch <number>`.

## Step 3 — Checks

Run `CLAUDE.md` § Checks. If anything fails, stop and fix it.

## Step 4 — Push

Show `git log --oneline origin/main..HEAD`, then `git push -u origin <branch>`. Never force-push.

## Step 5 — Open the PR

**`pr.md`, the description,** is the commit message on `main` and nothing else: Why, What, an optional Note, and `Closes #<n>`, in 3 to 8 lines of plain text.

```text
Why: The family needs to get into the game without typing an address.
What: The TV shows a QR code, and phones that scan it pick a name and a character.
Note: Not tested on a real iPhone yet.

Closes #2
```

Why is the reason, not the title again. What is behavior, not files. A criterion is not done: `Part of #<n>` instead of `Closes #<n>`.

**`report.md`, the PR report,** is one comment with the rest:

```markdown
<!-- jul-report -->
## PR report
Commit: <full sha> | Level: <docs / normal / risky>
### Acceptance criteria
- [x] AC1: <how it was verified>
### Try it
1. <step, and on what>. Not tried yet: "not tested on a real phone"
### Checks
### Reviews
<each finding in one line and what happened to it, and which guards were broken and caught>
### Tradeoffs
```

If the rebase changed the commit, update the `Commit:` line first.

```bash
gh pr create --base main --title "(MODEL_NAME) <type> [JUL-<N>] <description>" --body-file .jul/JUL-<N>/pr.md
gh pr comment <number> --body-file .jul/JUL-<N>/report.md
gh pr view <number> --json title,body,headRefOid
```

The title is at most 65 characters. The description read back must match `pr.md`, with no added footer. If the PR is already open, update it instead of adding a second.

## Step 6 — After

- Show the PR link and wait for CI.
- Merge only by `CLAUDE.md` § Merging.
- After the merge, tick the verified criteria on the issue. An approved ship covers this; never tick one that was not verified.
- Say what should be tried on real phones at the deployed address.
