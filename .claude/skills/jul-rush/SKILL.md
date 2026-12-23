---
name: jul-rush
description: "Build several Julsabotören tickets in a row without stopping: a plan the developer approves first, then each ticket built by Sonnet, reviewed by a fresh Opus, fixed and committed on its own stacked branch, and one question at the end: ship them? Use when asked to rush, 'build as much as you can', 'keep going' or 'build JUL-1 to JUL-4'."
argument-hint: "Nothing for the next tickets, a range (JUL-1 to JUL-4), 'plan' for only the plan, or 'ship'"
---

# Rush: build ticket after ticket

The developer approves a plan, then gets one answer at the end. Follow `CLAUDE.md`, above all § Stages and § Working on your own.

The argument is: `$ARGUMENTS`

| Argument | Does |
|---|---|
| nothing | The next steps in `docs/PROJECT_PLAN.md`. Until the game is playable: build steps 1 to 4 and nothing else |
| `JUL-1 to JUL-4` | Exactly those |
| `plan` | Steps 1 and 2 only |
| `ship` | Goes to § Ship with what `.jul/rush.md` lists as ready |

Nothing is pushed or merged while building.

## Step 1 — Preflight

Find everything that could stop the rush while the developer is still here:

```bash
git status --short --branch
git fetch -q origin && git log --oneline HEAD..origin/main
gh issue list --state open --limit 100 --json number,title,body
gh pr list --state open --json number,title,headRefName
cat .jul/rush.md
```

- An unfinished rush in the log: continue it (§ Continue), don't start a second one.
- Uncommitted work: ask. Never stash, commit or discard it on your own.
- `gh` signed out or `origin` unreachable: ask the developer to fix it.
- The Supabase URL and public key are needed, and the settings block `.env.local`, so never look for it: if `npm run play` says "not connected", put the exact step under "Needs you".

## Step 2 — The plan

Work it out from the project plan and the code. Change no code. If `.jul/plan.md` already has a yes for these tickets and still fits, go to Step 3.

- **Tickets:** one ticket per step, each small enough to review and with acceptance criteria that can be checked. Split build steps that are too big, such as the game loop.
- **Order:** what each step needs from an earlier one.
- **Packages:** every package the rush needs, and why. Fewer is better.
- **Gaps:** decide the small ones and say so, ask about the rest.
- **Proof:** how each criterion is shown, and which only the developer can prove.
- **Risks:** what could stop the game from being playable in time, and what gets cut first.

Write it to `.jul/plan.md`. Show a short version in the chat: a table (ticket, what you get, level), packages, risks, what the developer does, what was decided. End with one question: start? A yes covers exactly this plan, with its packages and tickets. Write the yes in the file with the time, then create the tickets with `/jul-create-ticket`. A new package or a changed game rule needs a new yes; order and small choices do not.

## Step 3 — One ticket at a time

Never two at once: they share one working folder.

**Branch.** The first starts from an up-to-date `origin/main`, every later one from the tip of the last finished ticket that is not merged:

```bash
git switch -c jul/JUL-<N>-short-description <base> --no-track
```

Write the full commit it started from in `.jul/rush.md` as its **Base**.

**Build.** A new agent (`subagent_type: "general-purpose"`, `model` = the builder model in `CLAUDE.md` § Stages):

```
You are building one ticket in the repository at <repo root>, on the branch <branch>, which is already
checked out. Invoke the Skill tool with skill "jul-implement-ticket" and args "JUL-<N> rush", and follow it
to the end. Your step is number <n> in .jul/plan.md: build that and nothing more. Earlier tickets are
already on this branch: build on them. You cannot ask the user anything. Answer with: the full commit, the
level, each criterion as done or not done, what only the developer can do, and what stopped you, if anything.
```

**Review,** by level (`CLAUDE.md` § Stages):

1. **Normal and risky:** a new agent runs `/jul-review-pr` (§ Reviewers).
2. **All:** the build agent runs `/jul-self-review JUL-<N>`, reached with SendMessage. If it is gone, a new agent on the builder model does it.
3. **Risky:** a new agent runs `/jul-prepush-review`. ❌ FIX FIRST: back to 2, then one more round in a **new** agent. At most **two** rounds.

Work out the level from the diff after every step. A fix that raises it adds the stages of the new level.

**Close it.** Check for yourself: `git status --short` is empty, `HEAD` is the commit in the last report, and no 🔴 is open. Update `.jul/rush.md` and start the next. At most one status line to the developer per ticket.

## Reviewers

Always a **new** agent: `subagent_type: "general-purpose"`, `model` = the reviewer model in `CLAUDE.md` § Stages. Never a fork, and never a message to an earlier reviewer. The prompt is this and nothing more:

```
You are a fresh reviewer of the repository at <repo root>. Invoke the Skill tool with skill
"<jul-review-pr or jul-prepush-review>" and args "JUL-<N> base <full Base commit>", and follow it to the
end. You cannot ask the user anything: put questions in the report. Change nothing in the repository except
the report file. Answer with the verdict, the full commit and one line per finding.
```

Change nothing while it runs. Afterwards the branch, `HEAD` and `git status --short` must be the same, and the report must name `HEAD`. If the report is missing, start one more new agent; if that fails too, park the ticket. Never write or edit a reviewer's report.

## Step 4 — When something is in the way

| Problem | Do |
|---|---|
| Unclear, but easy to change later | Simplest option that fits, listed under "Decided myself" |
| Only the developer can do it | Build around it, leave the criterion open, list it under "Needs you" |
| A package nobody approved | Solve it without. If that is impossible, **park** |
| It would break a game rule or change how the game is played | **Park** |
| Checks still fail after three honest attempts, or a second ❌ FIX FIRST | **Park** |

**Park:** commit what works, write what stopped it and the one question in the log, and go on with the next ticket that does not depend on it, from the last **finished** branch.

**Stop the rush** when everything left depends on a parked ticket, or when work or a branch switch appears that the rush did not make.

## The rush log

`.jul/rush.md` lets a rush survive a restart. Update it after every step:

```markdown
# Rush, started <date and time>

| Ticket | Branch | Base | Tip | Level | State |
|---|---|---|---|---|---|
| JUL-1 | jul/JUL-1-… | <full sha> | <full sha> | risky | building / reviewing / ready / parked: <why> / shipped: PR <n> |

## Needs you
## Decided myself
## Try on the phones
## Found, not fixed
```

### Continue

Read the log and compare it with the branches: git is right when they disagree. Go on with the first ticket that is not ready, parked or shipped, from the stage its reports show.

## Step 5 — The one message at the end

```
**Rush: <n> tickets ready, <n> parked.** Nothing is pushed.

- **JUL-1** <title>: <what you can do now, in one sentence>

Parked: <ticket: why, and the question. Leave out if none>
Needs you: <each step, or "nothing">
Decided myself: <choices worth knowing, or "nothing">
Found, not fixed: <or "nothing">
Not tested: <such as real phones>

Ship JUL-1 and JUL-2: push, open the PRs, and squash-merge each one when CI is green?
```

Name every ticket: the yes covers exactly those.

## Ship

Only after the developer's own yes to that question, or their own `/jul-rush ship`. With `ship` and no such list in this conversation, show the list and ask first. "Only push" or "don't merge" is followed to the letter.

Bottom of the stack first, one ticket completely done before the next:

1. `/jul-git-ship JUL-<N>`. It moves the branch onto `main`, checks, pushes and opens the PR.
2. Wait for CI in the background: `gh pr checks <PR number> --watch --fail-fast`.
3. Read the title and description once more, merge as `CLAUDE.md` § Merging says, read back `git log -1 origin/main`, and mark it `shipped`.

Red CI with a plain cause: fix it on the branch, run the self-review for the fix, and push again. A conflict, a changed patch after the rebase or a second red run: stop there, and what is above it waits.

At the end: which PRs merged, what is left, what needs the developer, and the steps to try on real phones.
