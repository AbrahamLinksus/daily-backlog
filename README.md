# Daily Backlog

A personal Android app that shows one person's backlog, reminds them until each task is done or moved, and shows a character that reacts to the day's progress. Tasks are added by talking to Claude, which writes them to a Notion database that the app reads.

## Architecture

```mermaid
flowchart LR
  app[app: composition root] --> ui
  app --> adapters
  app --> services
  ui --> services
  ui --> domain
  services --> ports
  services --> domain
  adapters --> ports
  adapters --> domain
  ports --> domain
```

The design is in [docs/LLD.md](docs/LLD.md). Section 0 sets the layer rules, and the checks enforce them.

| Part | What it does (LLD section) |
|---|---|
| `src/domain` | Pure rules: order, dates, labels, the character, reminder plans and all wording (§1, §2, §6, §7) |
| `src/services`, `src/ports` | Task actions, publishing to the phone, the Notion sync, backup and restore, packs (§3 to §5, §8, §10) |
| `src/adapters` | SQLite store, Notion API, secure key storage, files, and the native module (§3, §5, §8, §10, §13) |
| `src/ui` | Today, Week, Backlog and the sheets. It reads services only (§9) |
| `modules/backlog-native` | Kotlin for reminders, notifications, the widget, sounds and pictures. It works without JavaScript (§13) |
| `skill/backlog/SKILL.md` | The Claude skill that writes tasks to Notion (§12) |

## What it does

- Today, Week and Backlog. Tasks are ranked: unfinished first, overdue first, then by deadline, time and age.
- Adds tasks by title in the app, or by chat through the Claude skill.
- Reminders at a task's time, with three buttons: done, snooze and tomorrow. They work with the app closed.
- A morning summary, an evening review, and "Call it a day". Reminders and times can be changed or turned off.
- A home screen widget with the day's progress. A task can be ticked and unticked from it.
- Notion sync. The app connects with a Notion key that can see only the Backlog database. Version 7 (versionCode 7) or later is needed: earlier versions could not read Notion.
- A backup file saved every day to a folder you choose, with the newest 7 kept. A restore always asks first: it shows the tasks it would remove, and changes nothing until you tap Restore.
- Character packs. The Crew is built in. Packs can be made, imported and saved as a file. Each state can have its own picture and sound.

Requires Android 10 or newer.

Some checks are still for the owner's phone. The guides are in [docs/phone](docs/phone).

Tested on 1 January 2027 on the owner's phone (versionCode 7), with the real Notion and made-up tasks. Worked: first sync; new, edit, done and delete in both directions; a planned reminder from a Notion task; the daily backup file; a restore with its removal list; Cancel and Restore. The first screen was complete in about 1.2 seconds.

## Build, install and check

You need a Windows PC with Git Bash, Node 22.13 or newer, JDK 17, and the Android SDK. [docs/phone/build-and-install.md](docs/phone/build-and-install.md), Part 1, lists the folders.

```bash
npm ci --ignore-scripts
bash scripts/check.sh                       # or: npm run check
bash scripts/build-apk.sh                   # writes dist/daily-backlog-<version>.apk
adb install -r dist/daily-backlog-<version>.apk
```

- A release build needs four signing values in the user-level Gradle file: `BACKLOG_STORE_FILE`, `BACKLOG_STORE_PASSWORD`, `BACKLOG_KEY_ALIAS` and `BACKLOG_KEY_PASSWORD`. The project never stores them. The steps are in [build-and-install.md](docs/phone/build-and-install.md), Parts 2 and 3.
- Run the build in the main checkout. It stops if a tracked file is changed.
- `bash scripts/build-apk.sh --speed-test` makes a separate app with 5,000 made-up tasks, for timing the start. When the test is done, uninstall only **Backlog speed test**, with `adb uninstall app.dailybacklog.speedtest`. Never uninstall Daily Backlog to clear the test: that deletes its data.
- No `.env` file is needed. The app needs no environment variables. See [.env.example](.env.example).

## Character packs and privacy

- No character pack is in this repo. `character-pack/`, `.env` and key files are git-ignored.
- The build includes packs only from a `character-pack/` folder on the builder's PC. Without that folder the build uses The Crew only.
- **Never share an APK that contains a pack.** The build prints `Packs included:` with a count. A count above 0 means the file holds private pictures and sounds.
- The Notion key, database IDs, packs and sounds are never committed.

## How to test

```bash
bash scripts/check.sh
```

It runs, in order: the private content check, Prettier, ESLint, TypeScript, the layer rules, the generated art and tone checks, the Jest tests with coverage, the Kotlin size limits, and the Kotlin unit tests with lint. The Kotlin step prints `SKIPPED` until `expo prebuild` has made the `android` folder and the Android SDK is installed.

## Project structure

```
App.tsx, index.ts, app.config.ts   entry points and Expo config
src/domain/                        pure rules and wording
src/ports/                         interfaces
src/services/                      actions, publishing, sync, backup, reminders, packs
src/adapters/                      sqlite, native, files, system, notion, secure
src/app/                           composition root (container.ts) and background work
src/ui/                            screens, sheets, hooks, theme
modules/backlog-native/            Kotlin: reminders, notifications, widget, sounds, pictures
plugins/                           Expo config plugins: build tools, packs, signing, theme
scripts/                           check.sh, build-apk.sh, check-private.mjs and others
skill/backlog/                     Claude skill
assets/                            The Crew's art and tones, fonts, app icon
tests/                             Jest tests, fakes and shared fixtures
docs/                              SPEC, DESIGN, LLD, CONVENTIONS, HANDOVER, phone guides
```

## Documents

- [docs/SPEC.md](docs/SPEC.md): what the app does, in user stories and flows.
- [docs/DESIGN.md](docs/DESIGN.md): the look and the words.
- [docs/LLD.md](docs/LLD.md): the design, module by module.
- [docs/CONVENTIONS.md](docs/CONVENTIONS.md): the rules the code follows.
- [docs/phone](docs/phone): the owner's guides and phone checklists. Start with `build-and-install.md`.
- [docs/HANDOVER.md](docs/HANDOVER.md): how to run and look after the app alone.
