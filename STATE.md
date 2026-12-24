# STATE — daily-backlog

> Source of truth for resuming. Updated after every task.

| Field | Value |
|---|---|
| Problem | One person's Android backlog: Claude adds tasks through Notion, the app schedules, reminds and shows progress |
| Repo | AbrahamLinksus/daily-backlog (public) |
| Stage | 7 Build |
| Milestone | M1 · Prove it on the phone (2/16 tasks) |
| Next step | M1 · start every Backlog task whose dependencies are Done |
| Modes | approval: batch-low-risk · cost: quality |
| Last updated | 2026-12-25 |

## Team
| Agent | Model | Why on this project |
|---|---|---|
| backend-coder | Sonnet | Task rules, storage, Notion sync, reminders, backup, local build |
| frontend-coder | Sonnet | Screens, scroll effect, characters, widget |
| tester | Sonnet | Checks every task against its goals |
| reviewer | Opus | Bugs, security, leaks into the public repo |
| debugger | Opus | Fixes failures |
| docs | Haiku | README and install guide |

## Open work
- Work in progress lives on `wip/*` branches (see `taskgit.sh list`); step states are in each branch's TASK_PROGRESS.md.

## Open decisions (waiting for the owner)
- Create the Notion Backlog database? Ask before doing it (SPEC §6 has the columns).

## How to run
`CHECK_NO_COVERAGE=1 bash scripts/check.sh` runs the checks (about 1 minute once downloads are cached). Build tools are in `android-dev` in the owner's user folder; `scripts/android-env.sh` points the build at them.

## Context additions
| Role | Also read | Why (from gap report) |
|---|---|---|
| researcher | docs/DESIGN.md | character art format was unchecked |

## Notes for the next session
- LLD §3.1 needs `TaskStore.setting` (D-30) at the M1 as-built sync.
- T-10: open the task store once only, or overlapping reads can be stale again; inside `mutate` use `tx.getSetting`.
- LLD §0.5 and §13.2 need the D-28 permissions at the M1 as-built sync.
- New worktrees need a full `node_modules` copy from the main checkout. Do not skip folders named `build`: many packages ship their code there. Only `android/build` and `android/.cxx` are build output.
- Main checkout runs `check.sh` with `CHECK_NO_COVERAGE=1` until `src/services` has code (T-10).
- No devops agent and no CI (D-12): at handover, skip the devops step. Checks run locally with `scripts/check.sh`.
- The spec and design were finished and approved by the owner before setup. No interview and no wireframes: `docs/design/prototype.html` replaces them.
- The repo is public. Never commit `character-pack/`, the Notion key, or the Notion database ID. The real ID goes only in the owner's installed copy of the skill; the repo copy keeps `REPLACE_DURING_SETUP`.
- The owner's own pack file in `character-pack/` exists only in the main checkout on the owner's PC. Release builds run there so they include it.
- Commits in this repo use the owner's GitHub no-reply address.
