# STATE — daily-backlog

> Source of truth for resuming. Updated after every task.

| Field | Value |
|---|---|
| Problem | One person's Android backlog: Claude adds tasks through Notion, the app schedules, reminds and shows progress |
| Repo | AbrahamLinksus/daily-backlog (public) |
| Stage | 2 HLD |
| Milestone | - |
| Next step | plan · planner · docs/HLD.md from the approved spec |
| Modes | approval: batch-low-risk · cost: quality |
| Last updated | 2026-12-24 |

## Team
| Agent | Model | Why on this project |
|---|---|---|

## Open work
- Work in progress lives on `wip/*` branches (see `taskgit.sh list`); step states are in each branch's TASK_PROGRESS.md.

## Open decisions (waiting for the owner)
- Create the Notion Backlog database? Ask before doing it (SPEC §6 has the columns).

## How to run
Not built yet.

## Context additions
| Role | Also read | Why (from gap report) |
|---|---|---|

## Notes for the next session
- The spec and design were finished and approved by the owner before setup. No interview and no wireframes: `docs/design/prototype.html` replaces them.
- The repo is public. Never commit `character-pack/`, the Notion key, or the Notion database ID. The real ID goes only in the owner's installed copy of the skill; the repo copy keeps `REPLACE_DURING_SETUP`.
- The owner's own pack file in `character-pack/` exists only in the main checkout on the owner's PC. Release builds run there so they include it.
- Commits in this repo use the owner's GitHub no-reply address.
