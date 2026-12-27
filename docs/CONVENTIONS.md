# CONVENTIONS — daily-backlog

> Written by the Architect with the LLD and approved by the owner (D-13). Every coder reads this
> before every task; the Tester enforces section 6 automatically, and the Reviewer
> enforces sections 2–5.

## 1. Stack-specific style
**TypeScript**
- `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`. No `any`, no `!`, no `as` outside adapters and the `Day` / `Clock24` constructors.
- Named exports only, except `App.tsx` and config files. Function components and hooks.
- Data from outside (Notion, SQLite, native module, files) is checked by a hand-written parser in its adapter before it gets a domain type. The backup file is checked in `src/domain/backup/format.ts`, beside its format. No validation package.
- Dates are `Day` and `Clock24` strings. `new Date()` and `Date.now()` appear only in `src/adapters/system/`.
- Animated code changes only `transform` and `opacity`, on the UI thread.

**Kotlin**
- Official Kotlin style, 4 spaces. No `!!`. `logic/` has no Android imports.
- Receivers: save first, then act on screen, then start JavaScript. Use `goAsync()` and finish within 5 s.
- Only platform APIs. A new Gradle dependency is a Tier 1 decision, like a package.

**Words shown to the owner** live in `src/domain/text.ts`, `textReminders.ts` (reminders, their Settings rows, setup, review, Plan, widget rows), `textSync.ts` (Notion), `textPacks.ts` (packs) and `textBackup.ts` (backup and restore), and follow DESIGN.md "Words". Kotlin has fixed text only for the setup message, "Nothing planned today", "{n} more", "{n} of {n}", "I'll remind you in an hour", "Already done", what TalkBack says for a widget tick ("Done: {title}", "Not done: {title}") and channel names, all in `strings.xml`, and the sound provider's fixed title "Character sound" (LLD §13.6).

## 2. Layering (dependencies point inward only)
```
app (wiring)  →  ui        →  services  →  ports  →  domain
              →  adapters  →  ports, domain
```
- `domain`: pure functions and types. No React, Expo, clock, random or I/O.
- `ports`: interfaces only.
- `services`: use cases. Get ports through the constructor.
- `adapters`: SQLite, Notion, native module, files, secure storage. The only place for I/O.
- `ui`: components → hooks → services. Never SQL, `fetch` or the native module.
- `app/container.ts` is the one composition root, used by the screens, the headless task and the background task. Only the speed test (`src/app/speedTest/`) may call its `setStorePreparation`.
- Kotlin: `module`, `alarms`, `notify`, `sounds`, `folders`, `widget` → `store` → `logic`. `widget/ui` receives a finished `WidgetModel` and only draws it.
- A task changes only through `TaskActions`, sync or restore, each inside `TaskStore.mutate`.

## 3. SOLID: what it means in this project

| Principle | Rule here |
|---|---|
| **S**ingle responsibility | One reason to change per file. Decisions (`reconcile`, `buildAlarmPlan`, `planRestore`) are separate from the code that carries them out. No `Manager`, `Helper` or `Utils`. |
| **O**pen/closed | New behaviour at a variation point is a new class, not a new branch in a service. |
| **L**iskov substitution | Fakes follow the same contract as the real adapter. `NodeSqlDriver` and `ExpoSqlDriver` pass the same test file. |
| **I**nterface segregation | Native features are separate ports (`NativeBridge`, `ReminderSystem`, `WidgetHost`, `PictureTools`, `SoundTools`, `SystemDialogs`), so a service sees only what it uses. |
| **D**ependency inversion | Services never create adapters. Wiring happens only in `src/app/container.ts`. |

**Variation points that need an interface:** `NotionApi`, `SqlDriver`, `KeyVault`, `ClockPort`, `FolderAccess`, `Logger`, `PackStore`, `PackFiles`, `PackPickers`, `PickedFiles`, `SafetyCopies`, `RestoreSync`, the native ports above, and in Kotlin `AlarmStyle` (alarm clock or while idle), `Documents` (a storage app's folder) and `ChosenFolder` (where a pack is saved).
Nowhere else. Plain functions and concrete classes are the default.

## 4. Limits
- Function ≤ 40 lines (component ≤ 80, as JSX is long); cyclomatic complexity ≤ 10; parameters ≤ 5.
- File ≤ 300 lines; class ≤ 200 lines. Generated files and `punMatches.ts` are exempt.
- No commented-out code, no `console.*` (use `Logger`), no TODO without a task ID.

## 5. Errors, logging, config, tests
- **Errors:** one class per case the owner can meet (`NoAccessError`, `MissingColumnError`, `NotAPackError`, `SoundRejectedError`, `NotABackupError`, `FolderNotSupportedError`, `StoreBusyError`). Services turn them into state or a message; screens never read raw errors.
- **Logging:** `Logger` keeps the last 200 lines on the phone. Allowed: event names, ids, counts, HTTP status. Never: titles, notes, the key, request headers or bodies, file paths chosen by the owner.
- **Config:** no environment variables in the app. Constants with a meaning are named (`SNOOZE_MS`, `DAY_LIMIT`).
- **Tests:** Arrange-Act-Assert, one behaviour each, named `<unit> <condition> <expected>`. Fakes through ports; never mock a module inside a service test. No real time, network or Notion.
- **Private things in tests:** see LLD §16. Fake ids start with `00000000-`, the fake key is `test-key`, pictures are The Crew or plain shapes made in code.
- **Characters:** no agent draws, traces, generates or describes characters from films, shows or comics. The Crew is changed only through `assets/crew/crew.json`.
- **Sounds:** no agent downloads, records, imitates, generates or describes sounds, voices or music from films, shows, games or songs. The Crew's tones are changed only through `assets/crew/crew-sounds.json`, as plain tones. Test sounds are plain tones made in code.
- **Notifications come first:** nothing about a sound may stop or delay a notification (LLD §13.6).

## 6. Automated checks (`scripts/check.sh` must pass; Tester runs it on every task)
Runs in Git Bash on Windows. It runs every step, prints one line per step, and fails if any step failed.

| # | Step | Command |
|---|---|---|
| 1 | Private content | `node scripts/check-private.mjs` |
| 2 | Format | `prettier --check .` |
| 3 | Lint, complexity, sizes | `eslint . --max-warnings 0` with `complexity: 10`, `max-lines-per-function: 40` (80 in `src/ui`), `max-params: 5`, `max-lines: 300`, `no-console`, `no-explicit-any` |
| 4 | Types | `tsc --noEmit` |
| 5 | Layers | `depcruise src modules App.tsx index.ts` (contract in LLD §0.3) |
| 6 | Generated art and tones are current | `node scripts/build-crew.mjs --check` and `node scripts/build-crew-sounds.mjs --check` |
| 7 | Tests and coverage | `jest --coverage`: 90% lines for `src/domain` and `src/services`, 80% overall; `src/ui/proof` excluded |
| 8 | Kotlin sizes | `node scripts/check-limits.mjs` (files ≤ 300 lines, no `!!`, no Android import in `logic/`) |
| 9 | Kotlin tests and lint | `gradlew :backlog-native:testDebugUnitTest :backlog-native:lintDebug`, with the two flags in LLD §11.2 |

Step 9 needs `android/` from prebuild and the Android SDK. If they are missing it prints `SKIPPED kotlin`, **except** when anything under `modules/` or `plugins/` differs from `main`: then it fails. A skip must be named in the Tester's report.

### 6.1 Private content check
It looks at every file that is tracked **or** new and not ignored (`git ls-files --cached --others --exclude-standard`), reads the file's contents, and fails on:

| Rule | Fails when |
|---|---|
| Pack files | A path is under `character-pack/` or ends in `.pack.json`; or a JSON file has `"states"` together with `data:image/` or `data:audio/` |
| Embedded pictures and sounds | Any `data:image/…;base64,` or `data:audio/…;base64,` followed by more than 200 characters |
| Sound files | An audio file (`mp3`, `m4a`, `aac`, `ogg`, `oga`, `opus`, `flac`, `wav`, `aif`, `aiff`, `wma`, `amr`, `mid`, `midi`), or any file whose first bytes are MP3, M4A, OGG or WAV whatever its name, **unless** it is one of the six `crew_<name>.wav` in `modules/backlog-native/android/src/main/res/raw/`. Step 6 proves that those six are the generated tones |
| Picture files | A `png`, `jpg`, `jpeg`, `gif`, `webp` or `avif` outside `assets/icon/` and `docs/design/` |
| Notion key | `ntn_` or `secret_` followed by 20 or more letters or digits |
| Database or page ID | 32 hex characters, plain or in UUID form, unless it starts with `00000000`. `package-lock.json` is exempt from this rule only |
| Skill placeholder | `skill/backlog/SKILL.md` no longer contains `REPLACE_DURING_SETUP` |
| Keystore or secret file | `.jks`, `.keystore`, `.p12`, `.pem`, `.key`, `.env` (not `.env.example`), or a `storePassword` / `keyPassword` / `BACKLOG_*_PASSWORD` with a literal value |
| App file | `.apk` or `.aab` |
| Local user path | A drive letter with `Users` and a name, `/c/Users/` and a name, `/home/` or `/Users/` and a name, or the current user's home folder in any slash style. `%USERPROFILE%` and `~` are fine |

- `--history` also checks the file names of every commit. Run it before each push.
- It prints the file, line number and rule, never the matched text, so a leak does not spread into logs.
- No inline ignore comments. Changing a rule is a Tier 1 decision.
- `tests/scripts/check-private.test.ts` proves each rule with samples put together at run time in a temporary repo, so the test file itself passes the check.
