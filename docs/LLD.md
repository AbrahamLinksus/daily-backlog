# Low-level design — daily-backlog

> Every section is numbered and self-contained, so a task can be briefed with only the
> sections it needs (e.g. `LLD §2.1, §4`). Each module section holds its responsibility,
> interfaces, contracts and schema in one place; it refers to other modules only by number.
> **Numbers are stable**: at milestone as-built syncs and change requests, update sections in
> place and give new sections new numbers. Never renumber; mark removed sections `(removed)`.

Sub-sections are always `.1` interfaces, `.2` contracts, `.3` data, `.4` sequence, `.5` errors and edge cases, then module extras. Missing numbers do not apply.
**VERIFY** marks something no source or test has confirmed yet; the milestone that settles it is named.
**As built** marks what the code has now. Interfaces without a note are the agreed design; the ones not built yet name their milestone.

## §0 Overview
### §0.1 Stack
| Layer | Choice | Why | Rejected alternative |
|---|---|---|---|
| App base | Expo SDK 58 (D-16), React Native 0.88, TypeScript strict, minSdk 29 | Current stable release; libraries support it | SDK 59 in January: newer, but breaks some native libraries |
| Reminders | Own Kotlin in `modules/backlog-native` (§13, D-14) | Shows a reminder missed while the phone was off, works without JavaScript | expo-notifications: drops missed reminders |
| Alarm type | `setAlarmClock` (D-15), switchable by one value (§13.2) | Never delayed by Doze | `setExactAndAllowWhileIdle`: no alarm icon, at most one per 9 minutes when idle |
| Widget | Own Kotlin with RemoteViews, same module (D-14) | Instant tick, simple undo, no package | react-native-android-widget: TSX layouts, slower tick |
| Notification sounds | One Android channel per sound (§13.6, D-23) | Android itself applies silent mode, Do Not Disturb and volume, and plays with the app closed | Silent channel plus own playback: needs a foreground service and our own copy of those rules |
| Local store | expo-sqlite, WAL | Transactions and a send queue | MMKV: no queries |
| Notion | `fetch` with a small typed client | Six endpoints only | `@notionhq/client`: older API default, React Native support unconfirmed |
| Navigation | Own reducer: three tabs and a sheet stack (§9.1) | The prototype has no deeper navigation | expo-router, React Navigation: extra packages for three tabs |
| Drawing The Crew | SVG files shown by expo-image, eyes as plain views (§8.6) | No drawing package | react-native-svg: fallback if SVG files do not render (M2) |
| Pickers for date and time | Android's own dialogs through §13 | No package | @react-native-community/datetimepicker |

### §0.2 Folder structure
```
App.tsx                      mounts src/ui/Root with the container
index.ts                     registers the app, the headless drain and the background task (§5.4), starts the drain triggers
app.config.ts                Expo config and plugin list
assets/crew/crew.json        The Crew's art data (source, M2)
assets/crew/crew-sounds.json The Crew's tones as numbers (source, §8.7)
assets/crew/generated/       SVG files and crew-eyes.json, made from crew.json (M2)
assets/icon/                 the app icon's layers (SVG source and PNG)
assets/fonts/                Licence files; the .ttf files sit in the native module (§9.7, M2)
src/domain/                  pure logic: task, rank, day, dates, labels, punMatches, character, packs, settings, errors, alarmPlan, widgetSnapshot, sync/ (mapping, reconcile), backup/ (format, restorePlan); words in text, textReminders, textSync, textPacks, textBackup
src/ports/                   interfaces only: clock, sql, store, native, logger, files, packs, pickers, restore, notion
src/services/                taskActions, drain, publisher, readSettings, errorCode, reminders, widgetSnapshot, characters, packReader, packEditor, packTransfer, packFolders, backup, restore, restoreApply, safetyCopy, sync/ (§5)
src/adapters/                sqlite/, native/, files/, system/, notion/, secure/
src/app/                     container.ts (composition root), headless.ts, triggers.ts, background.ts, syncRequests.ts, withinLimit.ts, speedTest/ (§11.2)
src/ui/                      Root, services.ts (`ContainerContext`), nav/, screens/, sheets/, today/ (scroll effect), crew/, hooks/, components/, theme/
modules/backlog-native/      Expo module: Kotlin, res/, unit tests (§13)
  android/src/main/java/app/dailybacklog/nativekit/
    logic/  store/  alarms/  notify/  widget/  widget/ui/  pictures/  sounds/  folders/  dialogs/  module/
plugins/                     withBuildTools.js, withIncludedPacks.js, withReleaseSigning.js, withDarkTheme.js
scripts/                     check.sh, check-private.mjs, check-limits.mjs, check-permissions.mjs, android-env.sh, build-apk.sh, build-crew-sounds.mjs, build-crew.mjs with crew-error.mjs, crew-geometry.mjs and crew-shapes.mjs (M2), contrast.html
skill/backlog/SKILL.md       Claude skill (§12)
tests/                       domain/ services/ adapters/ app/ ui/ native/ scripts/ fakes/ fixtures/shared/
android/                     generated by prebuild, git-ignored
character-pack/              git-ignored, only in the owner's main checkout
```
`.gitignore` also holds `/android/`, `/ios/`, `/dist/`, `.expo/`, `coverage/`, `*.p12` and `modules/*/android/build/`, and for sounds: `*.mp3`, `*.m4a`, `*.aac`, `*.ogg`, `*.oga`, `*.opus`, `*.flac`, `*.wav`, then `!modules/backlog-native/android/src/main/res/raw/crew_*.wav`.

### §0.3 Layer map and module dependencies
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
- `domain` imports nothing from other layers, React, or Expo. It never reads the clock; "now" is a parameter.
- `services` receive everything through constructor arguments. Only `src/app/container.ts` creates adapters.
- `ui` never imports `adapters`, `ports` or `app`. It gets services from `ContainerContext`, which it declares itself in `src/ui/services.ts`; `App.tsx` hands `getContainer` to `Root`.
- Only `src/adapters/native/` imports `modules/backlog-native`.

| Section | Uses |
|---|---|
| §1, §2 | none |
| §3 | §1 types |
| §4 | §1, §2, §3, §6 and §7 through the publisher |
| §5 | §1, §3, §4 publisher |
| §6, §7 | §1, §2, §3, §8, §13 |
| §8 | §3, §13 |
| §9 | §1, §2, §4 to §8, §10 |
| §10 | §1, §3, §4 publisher and drain, §5, §13 |

dependency-cruiser contract (`.dependency-cruiser.cjs`), all `severity: 'error'`:
```js
const only = (name, from, to) => ({ name, severity: 'error', from: { path: from }, to: { path: to } });
module.exports = { forbidden: [
  only('domain-is-pure', '^src/domain', '^(src/(ports|services|adapters|app|ui)|modules|node_modules)'),
  only('ports-know-domain-only', '^src/ports', '^src/(services|adapters|app|ui)'),
  only('services-no-outer', '^src/services', '^(src/(adapters|app|ui)|modules|node_modules/(react|expo))'),
  only('adapters-no-outer', '^src/adapters', '^src/(services|app|ui)'),
  only('ui-no-io', '^src/ui', '^(src/(adapters|ports|app)|modules)'),
  { name: 'native-one-door', severity: 'error', from: { pathNot: '^(src/adapters/native|modules)' }, to: { path: '^modules/backlog-native' } },
  { name: 'no-cycles', severity: 'error', from: {}, to: { circular: true } },
], options: { doNotFollow: { path: 'node_modules' }, exclude: { path: '^modules/[^/]+/android/build/' },
  tsPreCompilationDeps: true, tsConfig: { fileName: 'tsconfig.json' } } };
```

### §0.4 Packages
Package list approved (D-13, D-20). Versions were looked up on npm and Maven Central on 2026-12-24. Everything is pinned exactly in `package-lock.json`.

| Package | Version | Licence | Purpose | Alternative rejected |
|---|---|---|---|---|
| expo | 58.1.5 | MIT | Base and native module API | bare React Native |
| react | 19.3.0 | MIT | UI | none |
| react-native | 0.88.2 | MIT | UI | none |
| expo-build-properties | 58.0.12 | MIT | minSdk 29, arm64 only | hand-edited Gradle |
| expo-sqlite | 58.0.20 | MIT | Local store | op-sqlite |
| expo-secure-store | 58.0.4 | MIT | Notion key | own Keystore code |
| expo-background-task | 58.0.16 | MIT | Sync about every 15 minutes | own WorkManager job |
| expo-task-manager | 58.0.17 | MIT | Needed by the line above | none |
| expo-file-system | 58.0.18 | MIT | Backup folder, file picking | own folder code |
| expo-image-picker | 58.0.10 | MIT | Choose a picture | file picker only |
| expo-image | 58.0.19 | MIT | Pictures, animated files, SVG | React Native Image |
| react-native-reanimated | 4.7.1 | MIT | Scroll effect and motion | Animated |
| react-native-worklets | 0.13.3 | MIT | Needed by the line above | none |
| @react-native/metro-config | 0.88.2 | MIT | Build only: required peer of react-native-worklets, pinned to match React Native (D-20) | unpinned: npm picks its own version |
| react-native-safe-area-context | 5.11.1 | MIT | Space for status and navigation bars | own native code |
| *Dev:* typescript | 6.0.3 | Apache-2.0 | Types | 7.x, not used by SDK 58 |
| eslint | 9.39.5 | MIT | Lint | 10, not accepted by a plugin |
| eslint-config-expo | 58.0.4 | MIT | Lint rules, includes typescript-eslint | own set |
| prettier | 3.10.3 | MIT | Format | none |
| dependency-cruiser | 18.9.1 | MIT | Layer rules (§0.3) | manual review |
| jest | 30.5.2 | MIT | Tests and coverage | vitest: no Expo preset |
| jest-expo | 58.0.18 | MIT | Expo preset | none |
| @react-native/jest-preset | 0.88.2 | MIT | Required peer of jest-expo (D-20) | none |
| @jest/globals | 30.5.2 | MIT | Types for tests (D-20) | none |
| @testing-library/react-native | 14.1.1 | MIT | Screen tests | none |
| test-renderer | 1.3.4 | MIT | Peer of the line above | none |
| @types/react, @types/node | 19.3.4, 24.19.5 | MIT | Types | none |
| *Kotlin tests:* junit | 4.13.2 | EPL-1.0 | Unit tests | none |
| org.json:json | 20261213 | Public Domain | Read shared fixtures in unit tests | none |

The native module's `build.gradle` also names `com.facebook.react:react-android` without a version (D-33). It is React Native itself, already in the app, and is needed because `DrainService` extends one of its classes.

Fonts: Bricolage Grotesque 800 and Figtree 500/600/700 as static `.ttf` files under the SIL Open Font License, with their licence files in `assets/fonts/`.
Not used: any navigation, state, SVG, mask, notification, audio, widget, analytics or AI package.

### §0.5 Config and secrets
- The app needs **no environment variables**. `.env.example` says so in one comment.
- The Notion key is typed into the app and stored only by §3 `KeyVault`. The data source id is typed by nobody: the app finds it (§5) and keeps it in `settings`.
- Signing values live in the owner's user-level Gradle properties, never in the repo: `BACKLOG_STORE_FILE`, `BACKLOG_STORE_PASSWORD`, `BACKLOG_KEY_ALIAS`, `BACKLOG_KEY_PASSWORD` (D-21). The owner types them there. No agent opens, prints or searches that file.
- App id `app.dailybacklog`, permanent (D-18). URL scheme `dailybacklog`, fixed after M1. Links: `dailybacklog://today`, `://backlog`, `://review?day=YYYY-MM-DD`, `://setup`.
- A task's reminder (kinds `task` and `snooze`) opens `dailybacklog://today?task=<id>`, with the task's internal id through `encodeURIComponent`, never its title (D-61, M4). It opens Today like the plain link, then the app looks the task up (§6.1, §9.5). A link without `task`, or with one that is empty or cannot be decoded, only opens Today. So reminders planned by an older version, the summaries, the test and the widget work as before.
- `android.allowBackup: false` (D-17). Blocked permissions: `CAMERA`, `RECORD_AUDIO`, `READ_EXTERNAL_STORAGE`, `WRITE_EXTERNAL_STORAGE`, `SYSTEM_ALERT_WINDOW` (D-27), `USE_BIOMETRIC`, `USE_FINGERPRINT` (D-28). Saving the Notion key works without the last two (Galaxy S24, 1 January 2027). The full list of allowed permissions is in §13.2.

## §1 Task rules
- **Responsibility:** decide order, dates, limits, wording and character state from data passed in.
- **Path(s):** `src/domain/` (`task.ts`, `rank.ts`, `day.ts`, `dates.ts`, `character.ts`, `text.ts`, `textReminders.ts`, `textSync.ts`, `textPacks.ts`, `textBackup.ts`)
- **Depends on:** none
- **As built:** `Day`, `Clock24`, `Now` and `addDays` are in `dates.ts`, with `parseDay`, `parseClock24`, `dayOf`, `clockOf`, `daysBetween`, `weekdayOf`, `minutesOfDay`, `epochOf`, `wallClock`, `clockAt` and `startOfToday`. `rank.ts` has `compareRank`, `tasksOn`, `backlogOf`, `laterOf`, `leftoversUpTo` and `leftOver`. `day.ts` has `isLate`, `dayIsFull`, `checkWhen`, `afterDeadline` and `DAY_LIMIT` (5). `task.ts` has the limits `TITLE_MAX`, `TITLE_COUNTER_FROM` and `NOTES_MAX`, with `textLength`, `titleOf` (null for a blank title) and `notesOf`. `dueText` is in `text.ts` and needs only `deadline` and `done`. `character.ts` has `characterView`, and `faceFor(done, total, day)`, the state and lines without "given up", late or "a lot" (the widget chooses those in §7.2)

### §1.1 Interfaces / signatures
```ts
type Day = string & { __day: true };        // 'YYYY-MM-DD', phone's calendar
type Clock24 = string & { __time: true };   // 'HH:MM'
type Now = { ms: number; day: Day; time: Clock24 };
type Source = 'Chat' | 'App' | 'Notion';
type Labels = { done: string; snooze: string; tomorrow: string; pick: string }; // '' = empty

interface Task {
  id: string; notionPageId: string | null;
  title: string; day: Day | null; time: Clock24 | null; deadline: Day | null;
  done: boolean; doneOn: Day | null; notes: string; source: Source;
  plainLabels: boolean; labels: Labels;
  createdAt: number; snoozedUntil: number | null;
}
type CharacterState = 'nothing_done' | 'started' | 'over_halfway' | 'nearly_there' | 'all_done' | 'given_up';
interface CharacterView { state: CharacterState; line: string; shortLine: string; done: number; total: number }

compareRank(a: Task, b: Task): number
tasksOn(tasks: Task[], day: Day): Task[]             // day === d, done included, ranked
backlogOf(tasks: Task[]): Task[]                     // no day, not done, ranked
laterOf(tasks: Task[], today: Day): Task[]           // day > today + 6: by day, then rank
leftoversUpTo(tasks: Task[], day: Day): Task[]       // day <= d, not done, ranked
leftOver(tasks: Task[], today: Day): Task[]          // day < today, not done
isLate(t: Task, now: Now): boolean                   // today, not done, time < now.time
dayIsFull(tasks: Task[], day: Day, exceptId?: string): boolean   // 5 or more already on it
checkWhen(day: Day | null, time: Clock24 | null, now: Now): 'ok' | 'day_passed' | 'time_passed'
afterDeadline(day: Day | null, deadline: Day | null): boolean
dueText(t: Task, today: Day): { text: string; hot: boolean } | null
characterView(today: Task[], gaveUp: boolean, now: Now): CharacterView
addDays(d: Day, n: number): Day                      // calendar arithmetic in UTC, no DST effect
clockAt(epochMs: number): Clock24                    // the phone's clock time at that moment
textLength(text: string): number                     // in code points
titleOf(text: string): string | null                 // trimmed and cut to TITLE_MAX; null if nothing shows
notesOf(text: string): string                        // cut to NOTES_MAX, spaces and line breaks kept
```

### §1.5 Errors and edge cases
- **Rank:** done last; then `deadline ?? '9999'`; then `time ?? '99:99'` (time counts only with a day); then `createdAt`; then `id`. Overdue tasks come first by themselves because their deadlines are earliest.
- **State:** given up (flag set and at least one open) → nothing done (0 done or 0 planned) → all done → nearly there (1 left) → over halfway (`done / total >= 0.5`) → started.
- **Line:** given up line; nothing planned: "Nothing planned for Thursday."; first late task in rank order: "“X” is still waiting."; more than 5 today with one open: "That's a lot for one day. Move something?"; else the table below. Words One to Five, digits above.

| State | Line | Short line (walk widget) |
|---|---|---|
| nothing_done | We have all day. Technically. | We have all day. |
| started | {Two} down. I barely moved. | I barely moved. |
| over_halfway | {Three} done. Smooth work. | Smooth work. |
| nearly_there | One to go. Don't stop now. | One to go. |
| all_done | All clear. Enjoy your evening. | All clear. |
| given_up | That's enough for today. | That's enough for today. |

- **Due text:** "Overdue since 22 Dec" (hot), "Due today" (hot), "Due Fri 25 Dec", hot up to today + 2. Not shown on done tasks.
- "Tomorrow" is always `now.day + 1` at the moment of the tap.
- Titles are trimmed, 1 to 200 characters; the counter shows from 180. Notes stop at 2,000. All are counted in code points. A title of only spaces or invisible characters counts as blank.
- **Late (D-81):** `time < now.time` compares whole minutes, so a 5:30 PM task is late from 5:31 PM. The widget uses the same rule (§7.2).
- All wording lives in five files, because `text.ts` is near the 300-line limit: `text.ts`; `textReminders.ts` for reminder messages, the reminder and widget rows of Settings, Reminder setup, Evening review and Plan (D-70); `textSync.ts` for Notion (D-77); `textPacks.ts` for the pack list and editor; `textBackup.ts` for the backup rows and Restore. Dates use fixed English day and month names, not the phone's language.

## §2 Labels
- **Responsibility:** give the four button labels for a task, always valid.
- **Path(s):** `src/domain/labels.ts`, `src/domain/punMatches.ts`
- **Depends on:** §1 types
- **As built:** all of it. The notification buttons (§6) come from `labelsFor` too, without `pick`

### §2.1 Interfaces / signatures
```ts
type LabelKind = 'done' | 'snooze' | 'tomorrow' | 'pick';
labelsFor(t: Pick<Task, 'title' | 'plainLabels' | 'labels'>): Labels
isValidLabel(kind: LabelKind, text: string): boolean
plainAction(kind: LabelKind, day: Day): string       // 'Done', 'Remind me in 1h', 'Move to Friday', 'Pick a day'
```

### §2.5 Errors and edge cases
Chosen per task in this order:
1. `plainLabels`: "Done", "Snooze for 1h", "Move to tomorrow", "Pick a day". Nothing below applies.
2. Per label: the approved label, if valid.
3. If all four approved labels are empty: the first of the 17 word groups that matches the title. Copy the groups and their order from `PUN` in the prototype unchanged.
4. Default: "Done and dusted", "Snooze for 1h", "Move to tomorrow", "Pencil it in".

Valid: 1 to 21 characters after trimming, counted as code points; snooze contains "1h"; tomorrow contains "tomorrow" (any case). A broken approved label falls to the default (4), not to a word match. A test checks all 17 groups against these rules. There is no sensitive-word list (D-09).

## §3 Local store
- **Responsibility:** keep the phone's copy of the tasks, unsent changes and settings, safely.
- **Path(s):** `src/ports/store.ts`, `src/ports/packs.ts`, `src/ports/sql.ts`, `src/domain/settings.ts`, `src/adapters/sqlite/`, `src/adapters/secure/`
- **Depends on:** §1 types

### §3.1 Interfaces / signatures
```ts
interface SqlTx { read<T>(sql: string, args?: SqlValue[]): Promise<T[]>; run(sql: string, args?: SqlValue[]): Promise<void> }
interface SqlDriver {                       // ExpoSqlDriver in the app, NodeSqlDriver (node:sqlite) in tests
  read<T>(sql: string, args?: SqlValue[]): Promise<T[]>;
  write<T>(work: (tx: SqlTx) => Promise<T>): Promise<T>;   // one exclusive transaction; never nested
}
interface StoredTask extends Task { changedAt: number }    // the sync columns of §3.3 are read through SyncTx
interface TaskView {                                       // the reading part of TaskTx
  all(): Promise<StoredTask[]>; getSetting<K extends keyof Settings>(k: K): Promise<Settings[K]>;
  outbox: Pick<OutboxTx, 'all'>; sync: Pick<SyncTx, 'record' | 'mark'>;
}
interface TaskStore {
  view<T>(work: (view: TaskView) => Promise<T>): Promise<T>;       // one transaction that only reads: store_seq stays, nobody is notified
  all(): Promise<Task[]>;
  storeSeq(): Promise<number>;
  setting<K extends keyof Settings>(k: K): Promise<Settings[K]>;   // D-30: store_seq stays, nobody is notified
  subscribe(listener: () => void): () => void;
  mutate<T>(work: (tx: TaskTx) => Promise<T>): Promise<T>; // adds 1 to store_seq, then notifies
}
interface TaskTx {
  get(id: string): Promise<StoredTask | null>;
  all(): Promise<StoredTask[]>;
  put(t: StoredTask): Promise<void>;
  remove(id: string): Promise<void>;
  enqueue(taskId: string, op: 'create' | 'update' | 'trash', at: number, full?: boolean): Promise<void>;
  outbox: OutboxTx;                                        // §5
  sync: SyncTx;                                            // §5
  markActionApplied(actionId: string): Promise<boolean>;   // false = already applied
  getSetting<K extends keyof Settings>(k: K): Promise<Settings[K]>;
  setSetting<K extends keyof Settings>(k: K, v: Settings[K]): Promise<void>;
}
interface SyncRecord { base: Agreed | null; remoteEditedAt: number | null; missingSince: number | null }
type SyncMark = 'lease' | 'asked_empty' | 'kept_empty';    // rows in meta, §3.3
interface SyncTx {
  record(taskId: string): Promise<SyncRecord | null>;      // null: cannot be read (§5.5); all members null: no row
  setRecord(taskId: string, record: SyncRecord): Promise<void>;
  mark(name: SyncMark): Promise<number | null>;
  setMark(name: SyncMark, value: number | null): Promise<void>;   // null removes it
}
interface KeyVault { get(): Promise<string | null>; set(key: string): Promise<void>; clear(): Promise<void> }
interface Settings {
  morning: Clock24; evening: Clock24; remindersOn: boolean; hideNamesOnWidget: boolean;  // 08:00, 21:00, true, false
  characterSoundsOn: boolean;                              // true
  selectedPackId: string; gaveUpOn: Day | null;
  dataSourceId: string | null; databaseName: string | null;
  backupFolderUri: string | null; lastBackup: { day: Day; ok: boolean } | null;
  sync: SyncState;                                         // §5
}
```
**As built:** all of it. The pack tables have a port of their own, `PackStore` (`src/ports/packs.ts`). `KeyVault` has its adapter in `src/adapters/secure/secureKeyVault.ts`. `dataSourceId` stays after a disconnect: the app is connected when it is set and `sync` is not `not_connected` (`isConnected` in `settings.ts`). A setting that is missing or unreadable gives its default.

### §3.3 Data / schema owned
File `backlog.db`, opened only by TypeScript. `PRAGMA journal_mode=WAL`; every connection, including the one opened for an exclusive transaction, sets `busy_timeout=5000`, `synchronous=FULL` and `foreign_keys=ON`. FULL means that a power cut cannot lose a saved tap (D-38). `PRAGMA user_version` drives numbered migrations; all pending ones run in one transaction.

**As built:** migration 1 makes `tasks` (without `local_rev`, `base_json`, `remote_edited_at` and `missing_since`), its two indexes, `applied_actions`, `settings` and `meta`. Migration 2 adds those four columns, `outbox` with its index, `packs`, `pack_pictures`, `pack_sounds` and `included_seen`. Migration 3 adds the nullable column `outbox.sent_title` (D-89).

**`outbox.sent_title`** is the title a create was sent with. It is set in the transaction that marks the create `sending`, and stays through later edits, a delete and a restart, so that the page can still be found (§5.3 D). It is cleared when the create is confirmed, certainly not saved, or not found, and goes with the row. It is never logged and never in a backup file.

**`base_json`** holds an `Agreed` (`src/domain/sync/mapping.ts`) as JSON: Notion's row as last agreed (`fields`), plus the `day` and `time` the phone had for it then (D-86). It stays on the phone. No migration is needed: the column is text, and nothing wrote to it before T-47.

**Marks of the sync in `meta`:** `sync_lease` is the time the lease ends (§5.4). Two belong to the question about an empty Notion (§5.3 C, D-88), and at most one of them is set: `sync_asked_empty` holds the number of tasks the question is about while it is open, `sync_kept_empty` is 1 after Keep. A mark that is not set has no row, so they need no migration either.

**`outbox.next_try_at`** is when the change last got no answer. It only puts the change after the others (§5.3 D); nothing waits for it.

```mermaid
erDiagram
  tasks ||--o| outbox : "has unsent change"
  packs ||--o{ pack_pictures : holds
  packs ||--o{ pack_sounds : holds
  tasks {
    text id PK
    text notion_page_id UK "null until created"
    text title
    text day "null = backlog"
    text time
    text deadline
    int done
    text done_on
    text notes
    text source
    int plain_labels
    text label_done
    text label_snooze
    text label_tomorrow
    text label_pick
    int created_at "Notion created_time once linked"
    int changed_at "time of the last local edit"
    int local_rev "plus 1 per local edit"
    text base_json "row as last agreed with Notion, plus the phone's day and time"
    text remote_edited_at
    int missing_since "first 404, else null"
    int snoozed_until "phone only"
  }
  outbox {
    int seq PK
    text task_id UK
    text page_id "kept for trash"
    text op
    int rev
    int full "send every column"
    int changed_at
    text state "ready, sending, uncertain, failed"
    int sent_at
    int attempts
    int next_try_at "when it last got no answer, else null"
    text error
    text sent_title "of a create not yet confirmed"
  }
  applied_actions {
    text id PK
    int at
  }
  settings {
    text key PK
    text value_json
  }
  meta {
    text key PK
    int value "store_seq, sync_lease, sync_asked_empty, sync_kept_empty"
  }
  packs {
    text id PK
    text name UK
    text origin "included, imported, made"
  }
  pack_pictures {
    text pack_id FK
    text state
    text file
    text still_file
    int mirror
    int width
    int height
    int animated
  }
  pack_sounds {
    text pack_id FK
    text state "one row per pack and state"
    text file
    text hash "SHA-256 of the file"
    text type "mp3, m4a, ogg, wav"
    int bytes
    int duration_ms
  }
  included_seen {
    text asset_name PK
  }
```
Indexes: `tasks(day, done)`, `tasks(done, done_on)`, `outbox(state, next_try_at, seq)`. The Crew is not a row; its id is `crew`.
A trash operation deletes the `tasks` row at once and keeps the outbox row with `page_id`; `task_id` therefore has no foreign key.

### §3.4 Key sequence: safe concurrent writes
Three places can change a task at the same time: a screen, a notification button and a widget tick. The rules are:

1. **Two databases, one writer each.** TypeScript alone writes `backlog.db`. Kotlin alone writes `backlog_native.db` (§13.3). Neither opens the other's file.
2. **Taps outside the app are recorded, not applied.** Kotlin saves an action with a unique id and an increasing `seq` before doing anything else.
3. **Every change is a full read, change and write inside one exclusive transaction** (`withExclusiveTransactionAsync`). The library begins it deferred, so `ExpoSqlDriver` ends that one, sets the pragmas and starts again with `BEGIN IMMEDIATE`, which holds the write lock from the start. Nothing is computed from data read before the transaction. This holds even if Android runs two JavaScript instances.
4. **Queue:** in one instance, the SQL driver runs writes one at a time, so a tap never waits on a lock held by its own process. Reads outside a transaction have a queue of their own, because overlapping reads on one connection could see an older state. A read never waits for a write.
5. **Order (M2):** each mutation made in the app first drains the recorded actions (§4.4), so a notification tap made before a screen edit is also applied before it.
6. **Applied once:** `markActionApplied` and the change share a transaction. A crash before the acknowledgement replays the action, which then does nothing.
7. **Stale results lose:** each publish carries `store_seq` and the last action seen; Kotlin refuses older ones (§13.2).

### §3.5 Errors and edge cases
- Database busy for over 5 s: `StoreBusyError`; the UI keeps the user's input and says "That didn't save. Try again."
- A stored row with the wrong shape: `StoreDataError`.
- Listeners are told after the save, each on its own, so one that throws cannot make a saved change look failed.
- Migration fails: the app stops at a plain error screen with "Try again" and changes nothing.
- `outbox` has one row per task. A later edit updates that row and keeps its `seq`, so changes go out in the order they began. `create` followed by `trash` before sending removes the row.
- The startup query loads all rows once (target under 200 ms for 5,000), then the UI filters in memory.

## §4 Task actions
- **Responsibility:** the only way a task changes; save, then publish, then ask for a sync.
- **Path(s):** `src/services/taskActions.ts`, `src/services/publisher.ts`, `src/services/drain.ts`, `src/app/headless.ts`, `src/app/triggers.ts`
- **Depends on:** §1, §2, §3, §6, §7, §8 `PackReader`, §13 through `NativeBridge`; port `Logger`

### §4.1 Interfaces / signatures
```ts
interface NewTask { title: string; day: Day | null; time: Clock24 | null; deadline: Day | null }
interface Outcome { task: Task | null; message: string }    // message = toast text

class TaskActions {
  constructor(d: { store: TaskStore; drain: Pick<ActionDrain, 'drain'>; publisher: Pick<Publisher, 'publish'>;
    sync: SyncRequester; clock: ClockPort; ids: IdPort });
  add(input: NewTask): Promise<Outcome>;                     // "Added to Friday, ranked 2 of 4"
  edit(id: string, p: { title: string; notes: string; deadline: Day | null }): Promise<Outcome>;
  setDone(id: string, done: boolean): Promise<Outcome>;
  schedule(id: string, day: Day, time: Clock24 | null): Promise<Outcome>;
  toBacklog(id: string): Promise<Outcome>;
  toTomorrow(id: string): Promise<Outcome>;                  // keeps the time
  snooze(id: string): Promise<Outcome>;                      // now + 60 min, day and time untouched
  remove(id: string): Promise<Outcome>;
  callItADay(): Promise<Outcome>;  keepGoing(): Promise<Outcome>;
}
class ActionDrain {
  constructor(d: { store: TaskStore; bridge: NativeBridge; logger: Logger; clock: ClockPort; onChanged?: () => void });
  drain(): Promise<{ applied: number; changed: boolean; seq: number; ids: string[] }>;   // seq, ids: what to acknowledge
}
class Publisher {
  constructor(d: { store: TaskStore; drain: ActionDrain; bridge: NativeBridge; clock: ClockPort;
    logger: Pick<Logger, 'log'>; packs: Pick<PackReader, 'tryLoad' | 'soundFor' | 'stillFor'>;   // stillFor: M4, §7.1
    connected: (s: Settings) => boolean });                  // the container passes one that is always true (D-93)
  publish(opts?: { quietPast?: boolean }): Promise<void>;    // never rejects
  publishChecked(opts?: { quietPast?: boolean }): Promise<boolean>;   // whether Kotlin accepted it
  upToDate(): boolean;                                       // M4, D-62: false while the phone's reminders are behind
  subscribe(listener: () => void): () => void;               // M4: told only when upToDate() changes
}
interface SyncRequester { afterChange(): void }              // returns at once
```

One small port (D-40). The second one, `SoundFiles`, is gone: the publisher takes sounds from `PackReader` (§8.1).
```ts
interface LogEntry { at: number; event: string; data: Record<string, string | number> }
interface Logger {                                           // FileLogger: a file in the private folder
  log(event: string, data?: LogEntry['data']): void;         // never throws; event names, ids, counts and error codes only
  entries(): LogEntry[];                                     // oldest first, the last 200
  subscribe(listener: () => void): () => void;
}
```

### §4.2 Contracts: recorded action → change
| Action (from §13) | Change applied | If it no longer fits |
|---|---|---|
| `complete` | `done = true`, `doneOn` = day of the tap | Task gone or done: nothing |
| `reopen` | `done = false`, `doneOn = null` | Task gone or open: nothing |
| `snooze` | `snoozedUntil = action.at + 3 600 000` | Task gone or done: nothing |
| `tomorrow` | `day` = day of the tap + 1, same `time`, `snoozedUntil = null` | Task gone or done, or changed after the tap: nothing |

`changed_at` is the time of the tap, not the time it was applied, but never earlier than the task's last change (one later than now, from a clock that ran ahead, is ignored). Snooze and `callItADay` are phone-only and never enter the outbox.

### §4.4 Key sequence: button with the app closed
```mermaid
sequenceDiagram
  participant U as Owner
  participant K as Kotlin receiver
  participant N as backlog_native.db
  participant H as Headless JavaScript
  participant S as backlog.db
  U->>K: taps "Tomorrow" on the reminder
  K->>N: one transaction: save action, move its alarm
  K-->>U: notification becomes "Moved to Friday" (5 s), widget redraws
  K->>H: start BacklogDrain (may fail, action stays saved)
  H->>N: read actions
  H->>S: per action: mark applied + change task + outbox
  H->>N: publish(alarms, snapshot, acknowledged ids)
  H-->>H: sync, if a tap changed a task (§5.4)
```
`publish()` drains first. `drain()` applies actions by `seq`, each in its own transaction, and logs each one once. `publish()` then: read `store_seq`, then tasks and settings → build alarms (§6), snapshot (§7) and sounds → `NativeBridge.publish`. Reading `store_seq` first means a change made in between only makes the publish look older than it is. If refused with `newer_actions`, drain again and repeat, 3 times at most; if refused with `older_store`, stop, because a newer publish already won.

- Publishes run one at a time. Each call has its own attempt that starts after the call, so it carries every change saved before it.
- `quietPast` stays wanted until a publish that carries it is accepted.
- An attempt that takes over 30 s is logged as `publish.stuck`. The next one still waits for it.
- **Up to date or behind (D-62, M4).** `upToDate()` starts true, and answers at once, so a screen can read it with `useSyncExternalStore`. It lives in memory only; every app start publishes anyway.

  | An attempt | `upToDate()` | Then |
  |---|---|---|
  | `ok` | true | Any waiting retry is cancelled, and the delays start over |
  | `older_store` | true | Same. A newer update already won, so this is not a failure. `publishChecked` still answers false |
  | Throws, or gives up after the redrains | false | Retry |
  | No answer for 30 s | false | No retry beside it. When it answers after all, that answer counts as in the rows above |

- **Retry:** the publisher itself calls `publishChecked()` again after 5 s, then 15 s, then every 60 s, until a row with "true" is reached. There is one retry timer at most, and any attempt that starts first cancels it. A retry reads the store afresh and still carries a wanted `quietPast`. It never repeats the save. The same error code is logged once until an attempt is accepted, so retries do not fill the log.
- **A publish that never answers (D-72, accepted):** later publishes wait behind it, so nothing is tried again until the app restarts, and the "not up to date" line stays (§9.5). If the app is killed before an update went through, a new time that has just passed may ring once. No data is lost.
- With the app closed there is no timer: the next app start, return, tap or background run (§5.4) publishes.
- A listener that throws does not stop the others or the publish.
- The headless task always ends within 20 s, below the 30 s of `DrainService`. Work not done by then is repeated at the next trigger.
- A drain that changed a task asks for a sync (`onChanged`). The headless task publishes, then stays for that sync, within its 20 s.
- **`connected` in the widget snapshot is always true, also without Notion (D-93):** the widget keeps showing the tasks and the character. False would put "Open the app to finish setup" in their place. Kotlin keeps that text as a fallback for a snapshot that says false (§7.2).

The drain runs, as part of a publish, at app start, on returning to the app, on the `actionsRecorded` event, in the headless task and in the background task (§5.4). Every mutation in the app drains first too.

### §4.5 Errors and edge cases
- Order is always save → publish → sync. A failed publish is logged and repeated, by the publisher's own retry (M4, §4.4) or the next trigger; it never undoes the save.
- The action's `message` does not wait for the publish. That the reminders are behind is shown separately, from `upToDate()` (T-89), as "Saved, but your reminders aren't up to date. Trying again." (D-65, §9.5).
- `snooze` on a day already called off still saves `snoozedUntil`, but promises no time, because the plan leaves that reminder out (§6.2). Its `message` is then "Saved. Reminders are off for today." (D-64). It reads `gaveUpOn` in the same transaction. `keepGoing` brings back a snooze that is still ahead (D-60, M4).
- With the Reminders switch off no message promises a reminder (D-76): `snooze` says "Saved. Reminders are off.", also on a day called off; `callItADay` "Done for today. Reminders are off."; `keepGoing` "You're back on. Reminders are off." The Backlog then shows no reminder time, nor one that a day called off keeps quiet.
- Moving clears `done`, `doneOn` and `snoozedUntil`. `toBacklog` also clears `time`.
- `toTomorrow` message: "Moved. Friday now has 6 tasks" above 5, else "Moved to Friday".
- `setDone(false)` keeps the day and time; a reminder still in the future is set again.
- `callItADay` sets `gaveUpOn = today`. It ends when the date changes or with `keepGoing`.
- `remove` never asks; the screen asks first (US-16).
- `edit` keeps a title or notes handed back as stored, also over the limits of §1.5, so longer text from Notion is not cut and sent back. A blank title is refused.
- A change that changes nothing is not saved as an edit, so a double tap is no newer edit. A task already done keeps its `doneOn`, and a snooze on a done task only says "Saved".

## §5 Notion sync
- **Responsibility:** make the local store and the Notion database agree without losing tasks.
- **Path(s):** `src/services/sync/` (`syncService`, `pull`, `rows`, `missing`, `emptyRead`, `push`, `pushJobs`, `pushResults`, `states`, `lease`, `asked`, `pending`, `connect`, `oldDatabase`, `restoreSync`), `src/domain/sync/` (`reconcile.ts`, `mapping.ts`), `src/adapters/notion/`
- **Depends on:** §1, §3, §4 `Publisher` and `ActionDrain`
- **As built:** all of it, wired in the container with one `SyncService` per process. Until the owner connects, no request goes out and no key is read. The automatic tests use `FakeNotion`. With the real Notion, version 7 on a Galaxy S24 and made-up tasks, these worked on 1 January 2027: first sync; new, edit, done and delete in both directions; a planned reminder from Notion; a backup restore. Not tried there: a database in Notion's trash, a missing column, switching databases

### §5.1 Interfaces / signatures
```ts
interface NotionApi {
  findDataSources(): Promise<{ id: string; name: string }[]>;
  getSchema(ds: string): Promise<Record<string, string>>;                 // column name -> type
  queryRange(ds: string, doneSince: Day, doneBefore?: Day): Promise<{ rows: RemoteTask[]; complete: boolean }>;
  findCreated(ds: string, title: string, sinceMs: number): Promise<RemoteTask[]>;
  getPage(id: string): Promise<{ row: RemoteTask | null; inTrash: boolean; dataSourceId: string | null } | 'not_found'>;
                                                                          // row null: the page lacks the columns, as after a move (D-74)
  createPage(ds: string, f: Partial<RemoteFields>): Promise<RemoteTask>;
  updatePage(id: string, f: Partial<RemoteFields>, inTrash?: boolean): Promise<RemoteTask>;
  cancelWaits(): void;                                                    // D-74: ends a wait Notion asked for; that request fails as busy
  skewMs(): number;                                                       // D-74: Notion's clock minus the phone's, 0 before the first answer
}
interface RemoteTask { pageId: string; createdMs: number; editedMs: number; fields: RemoteFields }
type SyncState =
  | { kind: 'not_connected' } | { kind: 'ok'; at: number } | { kind: 'offline'; since: number }
  | { kind: 'no_access' } | { kind: 'missing_column'; name: string }
  | { kind: 'busy'; until: number } | { kind: 'ask_empty'; count: number }
  | { kind: 'read_failed' };                                              // see below
class SyncService {                                                       // also needs vault: KeyVault and notionFor(key): NotionApi
  syncNow(reason: 'open' | 'manual' | 'background' | 'change'): Promise<SyncState>;
  answerEmpty(remove: boolean, count: number): Promise<'done' | 'changed'>;   // 'changed': nothing was removed or kept (§5.3 C)
  pending(): Promise<{ waiting: number; failed: number; asked: number | null }>;   // see below
  connect(key: string): Promise<{ id: string; name: string }[]>;          // throws NoAccessError; saves nothing
  choose(ds: { id: string; name: string }, answer?: { keepAll?: boolean }): Promise<{ count: number }>;
                                                                          // "Connected, 16 tasks"; throws OldDatabaseGoneError (§5.5)
  disconnect(): Promise<void>;
}
reconcile(base: RemoteFields | null, local: LocalSide, remote: RemoteTask, skewMs: number): Decision
interface LocalSide { fields: RemoteFields | null; changedAt: number | null; full?: boolean }   // fields null: deleted here
type Decision = 'nothing' | 'settle' | 'take_remote' | 'send_local';
```

**`pending()`** only reads (`TaskStore.view`), so screens may call it after every store change. `waiting`: outbox rows that are not `failed`. `failed`: those that are. `asked`: the number of tasks the open question is about, also while another state stands in place of `ask_empty` and after a restart; null while none is open or not connected. The screens show 0 as no question.

**`read_failed`: online, but the read failed or was incomplete** (`states.ts`). The words are `syncText.readFailed`, shown in Settings.
- **Set** by a sync that reads (`open`, `manual`, `background`, and `change` when it reads, §5.4), when the query of the range fails after its retries, is refused without a wrong column, or gives an odd answer (`NotionUnavailableError`, `NotionRequestError`, `NotionDataError`), and when it comes back with `complete: false`. The rows of an incomplete read are merged, unless they look empty (§5.3 C: none of the known pages is among them); they then come with the next complete read. The send part still runs after it, as Notion was reached.
- **Not set** for a failure with a state of its own (`offline`, `busy`, `no_access`, `missing_column`), nor for one that is not Notion's (`KeyVaultError`, `StoreBusyError`, a lost lease, a failed drain): those keep the state before. The state `ask_empty` is not replaced by `read_failed` either.
- **Also set** by Keep in place of `ask_empty` (§5.3 C), and by `choose` until its first sync has ended (unless the same database is chosen again while the question is open).
- **Cleared** by the next sync that reads: `ok` or `ask_empty` after a complete read, or the state of another failure. Sending never sets it, and replaces it only by the state of a failure of its own. `disconnect` gives `not_connected`.
- It is stored like the other states (`SYNC_MEMBERS` in `src/adapters/sqlite/settingsCodec.ts`). Both cases are also logged (`sync.failed`, `sync.incomplete`).

### §5.2 Contracts
Host `https://api.notion.com`, header `Notion-Version: 2026-12-01`, 15 s timeout.

| Method | Path | Used for |
|---|---|---|
| POST | `/v1/search` (filter `data_source`) | List databases the key can see |
| GET | `/v1/data_sources/{id}` | Column names and types |
| POST | `/v1/data_sources/{id}/query` | Read rows, `start_cursor` until `has_more` is false |
| GET | `/v1/pages/{id}` | Check one missing row |
| POST | `/v1/pages` | Create |
| PATCH | `/v1/pages/{id}` | Update, `in_trash: true` to delete |

Every query sends `filter_properties` with all 12 columns, because this API version otherwise returns only the title. It goes in the URL's query string, one `filter_properties=<name or id>` per column joined by `&`, without `[]`; `page_size` is 1 to 100 (both confirmed on Notion's reference pages for `2026-12-01`; reading works with the real Notion since T-96). **VERIFY (T-55):** whether `in_trash: false` and properties can go in one PATCH, as a restore sends them for a page in the trash.

**Column mapping**
| Notion column | Type | Task field | App sends it |
|---|---|---|---|
| Name | title | `title` | yes |
| Day | date | `day`, `time` | yes. Date only, or `YYYY-MM-DDTHH:MM:00` with the phone's offset |
| Deadline | date | `deadline` | yes, date only |
| Done | checkbox | `done` | yes |
| Done on | date | `doneOn` | yes, date only |
| Notes | rich text | `notes` | yes |
| Source | select | `source`, empty = Notion | on create only ("App") |
| Plain labels | checkbox | `plainLabels` | never |
| Done label, Snooze label, Tomorrow label, Pick label | rich text | `labels.*` | never |

"Never" and "on create only" have one exception: restore (§10) sends every column (`outbox.full`, built by `toFullFields` in `mapping.ts`).

- **Reading Day:** `base_json` (§3.3) keeps Notion's raw text and the day and time the phone showed for it (D-86). While Notion's text is unchanged, that day and time are used again, so travelling does not move tasks; and while the task still has them, the raw text is what is sent back. If Notion's text changed, a time with an offset is converted to the phone's zone. Seconds are dropped; an end date is ignored.
- `RemoteFields` holds the raw values in one fixed key order, so "changed" means its JSON differs.
- A title over 200 characters is cut for display only and is sent back only if the owner edits it.

### §5.3 How each question is decided
**A. Which edit is newer.** Content is compared first, time second.

| Notion differs from base | Phone has an unsent change | Result |
|---|---|---|
| no | no | nothing |
| yes | no | take Notion |
| no | yes | send the phone's |
| yes | yes, same values | settle: update base, clear the outbox row |
| yes | yes, different | compare minutes, below |

**What counts as different.** With a change unsent, only the six columns an update sends count, on both sides: title, day, deadline, done, done on and notes (D-71). So approving a pun later never throws away an unsent tick. With nothing unsent, any of the 12 columns counts. Two texts for the same minute are the same value.

`last_edited_time` is only exact to the minute, so both times are cut to the minute. The phone's time is first corrected by `NotionApi.skewMs()` (Notion's `Date` header minus the phone's clock, from the latest response). The later minute wins for the whole task. **Same minute: the phone wins** (D-13), because its change is a direct tap that exists nowhere else yet. The five columns the app never sends always follow Notion, so approving puns in chat is never undone by a tick on the phone.

**The app's own request also stamps the page**, and that stamp must not beat a change made on the phone meanwhile:
- **After an answer:** the time of a waiting restore or delete is raised to the middle of the minute Notion stamped (`afterStamp` in `rows.ts`). An ordinary edit needs no such step, as the columns it sent are agreed as Notion answered them (§5.4).
- **After a failed update**, unless Notion refused it: an edit made meanwhile gets the time of the failure.
- **After an update cut off by a restart** (its row is still `sending`): an edit made since `sent_at` wins over a stamp up to 4 minutes, one lease, after `sent_at`.

**A restored task (§10.4)** has an unsent change marked `full`. A `full` change is compared on all 12 columns before it is settled, and the five columns above are sent, not taken from Notion. `base` is not used for it, as it can be from before the restore.

**Rows the phone does not know** become new tasks, with two exceptions:
- **A blank title:** the row is still being typed. It is left out until it has a title; only the number of such rows is logged.
- **Possibly the app's own create:** Source "App", the `sent_title` of a create that is `sending` or `uncertain`, also when its task was renamed or deleted since, and created since `sent_at` minus 1 minute. It is left for `findCreated` to link (D), as adding it here would make a second task.

**B. Deleted, or just older than 30 days.** Queries cover open rows, rows with `Done on` in the last 30 days, and done rows without `Done on` edited in the last 30 days. After a *complete* read, each linked local task that is missing goes through the steps below. While the question of C is open, and after Keep until Sync now, none of this runs (D-88).

A task with an unsent change marked `full` (a restore, §10.4) is skipped here: it is not removed for `in_trash`, 404 or another data source. The send part writes it, with `in_trash: false`, or as a new page after a 404 or a move to another data source (D). A `full` change that has since become a `trash` is sent as a trash.

1. Locally done, `doneOn` older than 30 days, nothing unsent → drop it from the phone. It left the range. No request.
2. Otherwise ask Notion for that page:

| Answer | Meaning | Action |
|---|---|---|
| `in_trash: true` | Deleted | Remove from the phone, also when an edit is unsent (not a `full` one) |
| Found, done, older than 30 days | Left the range | Drop from the phone |
| Found, in range | It changed during the read | Treat as a normal row |
| Found, other data source | Moved out of Backlog | Remove from the phone |
| 404 | Gone, or hidden for a moment | Note `missing_since`; remove only when a later complete sync, at least 60 s on, gets 404 again |
| 401, 403 | Key problem | Stop, state `no_access`, delete nothing |
| 429, 5xx, offline | Unknown | Leave it for the next sync. 429 and offline also end the checks; the answers before them still count |

At most 20 such checks per sync, those with a first 404 before the others. Pages whose last check failed come after all others, the longest ago first, so that one that always times out does not use up every sync; that list is in memory only. After 60 s of checking no further page is asked about. The rest wait and are not removed. An incomplete read (cursor error, 10,000 limit) skips this step.

**The send part never removes a task from the phone.** It reads the page before each update and trash (§5.4):

| Page | Ordinary update | `full` update | Trash |
|---|---|---|---|
| 404, or another data source | Stays queued for the read | New page (D) | The change is dropped |
| In the trash | Stays queued for the read | Sent, with `in_trash: false` | The change is dropped |

A 404 counts here only after the database itself was read (`getSchema`), because one that is no longer shared answers 404 for every page. That gives `no_access`, and nothing is dropped, created or unlinked. In the read part the query just before is that proof.

**C. Notion comes back empty** (`emptyRead.ts`, D-88). "Empty" is a complete read with no row at all while the phone knows at least one page, or with none of the two or more pages it knows, whatever other rows there are. One known page missing among other rows is an ordinary deletion (B). A row with a blank title counts as a row. The state becomes `ask_empty`, no task on the phone is changed, and the app asks "Notion returned no tasks. Remove the 16 on this phone?" with Keep / Remove.

- **Not counted:** tasks with an unsent `full` change (D-87), done tasks that have left the 30 days (B, step 1), and tasks whose sync record cannot be read (§5.5). If only such tasks exist, nothing is asked, and an open question ends.
- **Open** is the mark `sync_asked_empty` (§3.3), not the state. It stays over failed syncs and restarts, until Keep, Remove, or a complete read in which no known page is missing. While open it counts the tasks still missing. Once a known page is back, the rows are merged again, still without B.
- **Sending while the question is open:** only `full` changes that are not a `trash` go (D-87). All other changes wait. `toSend` in `emptyRead.ts` picks them.
- **Where it is asked:** in Backlog and in Settings, with Keep / Remove. While it is open, Today shows only a small pressable line above the list, "Notion returned no tasks. Answer in Backlog.", which opens Backlog (D-94). It follows the same rule for open: the stored mark first, the state only until the mark is read. It is not there on wide windows (§9.6), where Backlog stands beside Today. The line goes while Keep or Remove is being carried out, and comes back if that fails. A screen reader hears the line once while the question is open, also when the count changes; not under a sheet, and not after the question itself was heard. The line never silences the question: Backlog and Settings still announce it, once for each count.
- **Before a page is made:** a new page in an emptied Notion would hide that it was emptied. So a `change` with a create or a restore in the queue reads first (§5.4). A `failed` create or restore does not count as queued. If that read fails or is incomplete, no create or restore is sent while the phone has tasks the question would count. Nor is an earlier create of such a task looked for (D), as linking it would make a known page; the create of a deleted task is still looked for. A task restored while its page is read is judged again before anything is sent. A read that always fails so holds new tasks back; the state shows `read_failed`.
- **Accepted by the owner (D-91): Notion emptied during a sync,** after its read and before a create or restore is sent. The new or restored page is then a known page at the next complete read, so Notion does not look empty, and B removes the other tasks from the phone without asking. The time for it is the rest of that sync: up to 60 s of page checks (B), then the sends before it.
- **Keep** leaves the tasks, sets `sync_kept_empty` and clears `sync_asked_empty`. Waiting changes go with the next sync. Rows are merged, and B does not run until a complete read by Sync now. If any known task is still missing then, the question comes again with that count; only when none is missing does Keep end. So after Keep, Sync now removes no task by itself. A task deleted in Notion meanwhile is counted with the others. Keep contacts nothing, so it saves no `ok`: the state before stays, with `read_failed` in place of `ask_empty`, and an `open` sync follows before the answer returns.
- **An edit or a tick of a kept task** is not sent while its page is in the trash; it stays queued. A kept task that is ticked done therefore stays in the range and keeps bringing the question at Sync now, until Remove or a delete on the phone.
- **Remove reads Notion again** first, under the lease, and judges by the pages the question counted:

| Second read | What happens |
|---|---|
| Complete, every counted page still missing | Removes, in one transaction, only the tasks the question counted that are unchanged since (same task, same unsent change), with their unsent changes. Merges the rows unless they look empty against the tasks still on the phone (then the next read asks), and the question ends |
| Some counted page is back | Removes nothing, merges the rows under the same condition, without the checks of B, and the question ends |
| Fails or is incomplete | Removes nothing, the question stays |

- What the question counted is held in memory. Later reads keep the first list without the tasks found again (or take the new one if none is left), also when another state such as `offline` came in between; Sync now makes a new one. After a restart, a Remove before any new read removes nothing: if any known page is still missing, it asks again with a new count.
- **An answer counts only for the number the owner was shown.** It is compared before anything, and again in the transaction that keeps or removes. With another number, no open question, a held lease, or a second read that fails, is incomplete or asks again, nothing is removed or kept and the answer is `changed`. It works also when another state has replaced `ask_empty`.

**D. Failures**
| Answer | What happens |
|---|---|
| 429, 529 | Wait exactly `Retry-After` seconds (30 if absent), at most three times and 60 s in all for one request. Beyond that, or after `cancelWaits()`: stop, state `busy`, no request before then, and show the time |
| 409, 500, 502, 503, 504, timeout on reads and updates | Retry after 1, 2 and 4 s plus up to 30% random, then leave it queued |
| Timeout, 5xx, offline or an answer that cannot be read, also for a missing column, during **create** | Outbox becomes `uncertain`; after a crash it is still `sending`. Never resent blindly: `findCreated` looks for `sent_title` with Source "App", created since `sent_at` minus 1 minute, and not linked to another task. Found: link it, and send what changed since, or trash it if the task was deleted. Not found: create again, but only once `sent_at` is a minute ago, as a search may lag. **VERIFY (T-55):** that lag |
| 400 | Read the schema. A missing or wrongly typed column: state `missing_column`, pause. Otherwise mark that row `failed`, or `ready` if it was edited meanwhile, and continue. Settings shows how many were refused |
| 401, 403, or 404 on the data source | `no_access`: "Notion won't let the app in. Check the key in Settings." |

Busy, offline, `no_access` and `missing_column` stop the send part. Any other failure leaves that one change queued and goes on with the next, but after two changes in a row without an answer (timeout, 5xx) the rest wait for the next sync. A change that gets no answer is sent after the others from then on, the longest unanswered first (`outbox.next_try_at`), until it gets one. A change held back without a request counts neither as answered nor as unanswered. While the state is `missing_column`, the columns are read before anything is sent, because a create could be saved and its answer not be read.

A create always sends Source "App", so `findCreated` can find it. A `full` task with another source gets it in an update right after, and its row is cleared only then. `toFullFields` gives the task's own source, so the sender puts "App" over it for a create.

**A `full` change whose page is gone or moved.** If the read before the update (§5.4) answers 404 or another data source, the task gets a new page in Backlog (D-87). The moved page is left as it is.

So that a create that times out does not make a second page, one transaction before the request turns the outbox row into a `create` without the old page id, in state `sending` with a new `sent_at`. The task's `notion_page_id` is cleared with it, because an edit made meanwhile takes the page id from there first (`mergeEdit` in `src/adapters/sqlite/outboxMerge.ts`) and would turn the row back into an update of the old page. After a timeout the row is `uncertain` like any other create, and `findCreated` looks before anything is sent again. A create that is `sending` or `uncertain` also keeps no page id through a restore that brings an old one back, also when the task was deleted in between: `enqueue` clears the task's `notion_page_id` again.

One request at a time, at least 350 ms apart. A failed row is tried again after its task is edited or on Sync now.

### §5.4 Key sequence
```mermaid
sequenceDiagram
  participant T as Trigger
  participant S as SyncService
  participant D as backlog.db
  participant N as Notion
  T->>S: open, manual, background
  S->>D: drain actions, take the sync lease
  S->>N: query all pages of the range
  S->>D: one transaction: reconcile every row
  S->>N: check missing rows (B)
  loop outbox by seq, unanswered ones last
    S->>N: update or trash: read the page
    S->>D: rule A, state = sending, remember rev
    S->>N: create, update or trash
    S->>D: new base; clear the row only if rev is unchanged
  end
  S->>D: state ok, release the lease
  S->>S: publish (§4)
```
- `open` is asked for at app start and on each return, after the publish, but not when Android starts the app in the background.
- `change` is asked for 1 s after the last change (`ChangeSync` in `src/app/syncRequests.ts`) and sends first. A full read follows unless the state is `ok` and at most 60 s old. With a create or a restore in the queue that is not `failed`, it reads first and then sends, like the other reasons (§5.3 C).
- **In every sync** the page is read before each update and trash. Before an update, rule A is applied to it, so a newer edit in Notion wins also here.
- **Lease:** a row in `meta` with an expiry of 4 minutes stops two syncs overlapping (`lease.ts`). Every write checks it and renews it in the same transaction; a sync that lost it writes nothing more. It is not renewed during a request, so the sender writes just before each one it sends. The longest single request, with its retries and waits, takes about 176 s. A second request made during a sync runs once after it. If another instance holds the lease, nothing is read and the state stays; the publish still runs, and the sync is logged and tried once more when that lease ends. A sync reads the connection after it has the lease. A disconnect and a change of database take the lease away, so a running sync writes nothing more.
- An update sends only columns that differ from base; if none does, the change is cleared without a request. The agreed row then takes only the sent columns from the answer and keeps the others, so an edit made in Notion just before is still seen by the next read. A `full` one sends all 12.
- After a restore, `base_json`, `missing_since` and an outbox state of `sending` or `uncertain` can still be from before it. The sync must not rely on them for a `full` change, and sets all of them afresh once it is sent. One exception: a `create` that is `sending` or `uncertain` always goes through `findCreated` first (§5.3 D), also a `full` one.
- **Background, as built (`src/app/background.ts`):** `expo-background-task`, task `BacklogBackground`, `minimumInterval: 15`. It publishes, which drains first (30 s at most), syncs (150 s), publishes again (30 s), then runs the backup (§10.2) in what is left of the 5 minutes after which a run is given up.
- The library runs it only while the phone has a network connection, and not while the app is on screen. Neither can be changed.

### §5.5 Errors and edge cases
- Offline is a state, not an error message: "Offline. 3 changes waiting."
- Before connecting, tasks work locally and wait in the outbox as `create`; they are sent after `choose`.
- `connect` saves nothing; `choose` saves key and database, then syncs. Whether the key may write is known only at the first send. After an app restart `choose` needs `connect` again.
- `choose` checks all 12 columns and types before saving anything. **A different database than before:** the screen asks first, then the old one is read completely (`oldDatabase.ts`).
  - **With changes waiting,** the screen says first that they must be sent and asks nothing. While the question about an empty Notion is open, it says to answer that first. In the state `no_access` or `not_connected` the old database may be gone, which only `choose` can tell, so it asks and the question says so first.
  - **It can be read:** the outbox must be empty, checked after recorded taps are applied (`UnsentChangesError`). Tasks whose pages it gives, and done tasks past 30 days, leave the phone. All others stay and are made anew in the new database with every column.
  - **It is gone (D-92):** the stored key gets 404 `object_not_found` for it. After a disconnect there is no stored key, so the new key's 404 counts, which can also mean "not allowed". `choose` changes nothing and throws `OldDatabaseGoneError`; the app asks. After the yes (`keepAll`) every task stays and is made anew in the new database, and deletions not sent yet are dropped. If the old database can be read again by then: `OldDatabaseBackError`, nothing changes.
  - **Anything else** (key refused, offline, 429, 5xx, a missing column, an incomplete read) is not gone: nothing changes.
  - After a change both marks of the empty-Notion question are cleared, and the phone publishes at once, before the first sync.
- Change key on the database list keeps what the key step was for, so each key that cannot see the database in use is told so.
- A sync that finds the app not connected deletes a stored key, as a first connect cut off between saving the key and the database leaves one. It takes its turn after a `choose` that is still saving.
- `disconnect` deletes the key first and keeps the tasks. It also drops the client that holds the key. If the app is stopped right after, the state still says connected, and the next sync gives `no_access` until Disconnect is tapped again. The question before it says that tasks stay on the phone and in Notion, and how many unsent changes will not reach Notion (D-77).
- The words are in `src/domain/textSync.ts` (D-77). `syncText.readFailed` belongs to the state `read_failed` (§5.1).
- **A sync record that cannot be read** (`base_json`, `remote_edited_at` or `missing_since`): `SyncTx.record` gives null, and the sync logs `sync.record_unreadable` with the task's id. It never removes or counts that task. The other tasks sync as usual.
  - **Written anew** when its page is among the rows and nothing of the phone's can be lost: nothing is unsent (Notion's row is taken), or the unsent change says the same as the row (settled).
  - **Otherwise left as it is.** An unsent change stays queued and the sender skips it, except a restore, which needs no record and is sent.
  - **Known limit:** when Notion's row is taken this way, the remembered day and time (D-86) are gone. If the phone's time zone has changed since, a timed task moves to the present zone's clock time, possibly to another day, and its snooze ends. It is still the same moment.
  - **A version that adds a column to `COLUMNS`** makes every stored record unreadable at once. It must convert the old records first.
- The key goes only into the `Authorization` header. Error objects carry status, Notion's error code and path, never headers or bodies.

## §6 Reminders
- **Responsibility:** work out which notifications the phone should hold, and guide the owner through setup.
- **Path(s):** `src/services/reminders.ts`, `src/domain/alarmPlan.ts`
- **Depends on:** §1, §2, §3, §8 (picture and sound), §13
- **As built:** all of it, also what is marked M4 below. The publisher sends the full plan

### §6.1 Interfaces / signatures
```ts
type AlarmWhen = { wall: string } | { epochMs: number };     // wall 'YYYY-MM-DDTHH:MM', phone's zone
interface AlarmPlan {
  id: string; kind: 'task' | 'snooze' | 'morning' | 'evening' | 'test';
  taskId: string | null; when: AlarmWhen;
  title: string; text: string; openUrl: string;
  buttons: { done: string; snooze: string; tomorrow: string } | null;
  taskTime: Clock24 | null;                                  // used by the Tomorrow button
}
buildAlarmPlan(tasks: Task[], s: Settings, now: Now): AlarmPlan[]
const SNOOZE_MS = 3_600_000;                                 // drain.ts and taskActions.ts import it from here
calledOff(snoozedUntil: number, gaveUpOn: Day | null): boolean   // M4, D-60: the rule of §6.2, also for the Backlog's words
taskLink(taskId: string): string                             // M4: 'dailybacklog://today?task=…' (§0.5)
testAlarm(now: Now): AlarmPlan                               // M4: see below
interface ReminderStatus { notifications: boolean; channelOn: boolean; exactAlarms: boolean; batteryUnrestricted: boolean }
type TappedTask = 'open' | 'done' | 'gone';                  // M4
class ReminderSetup {
  constructor(d: { system: ReminderSystem; store: TaskStore; drain: Pick<ActionDrain, 'drain'>;
    publisher: Pick<Publisher, 'publish'>; clock: ClockPort });
  status(): Promise<ReminderStatus>;
  open(w: 'notifications' | 'channel' | 'exactAlarms' | 'battery'): Promise<void>;
  sendTest(): Promise<void>;                                 // M4: arrives after 10 s; rejects if it could not be set
  setTime(which: 'morning' | 'evening', time: Clock24): Promise<Outcome>;   // M4
  setRemindersOn(on: boolean): Promise<Outcome>;             // M4
  setCharacterSoundsOn(on: boolean): Promise<Outcome>;       // M4
  setHideNamesOnWidget(on: boolean): Promise<Outcome>;       // M5, T-69
  taskState(taskId: string): Promise<TappedTask>;            // M4, D-61
}
```
**Where it is:** the types, constants and functions are in `src/domain/alarmPlan.ts`, the class in `src/services/reminders.ts`. `AlarmPlan` kept its shape, so Kotlin needed no change for the link: it stores and opens `openUrl` as it is, and Snooze and Tomorrow copy it to the new alarm.

- **`testAlarm`:** `id: 'test'`, `kind: 'test'`, `taskId: null`, `taskTime: null`, `when: { epochMs: now.ms + 10_000 }`, `openUrl: 'dailybacklog://today'`, and the three default button labels of §2.5. Its title is "Test reminder" and its text "This is how your reminders will look and sound." (D-66), both in `textReminders.ts`. It works with reminders switched off too.
- **Settings:** each setter writes one setting in one transaction, then publishes without waiting for the answer. It answers `{ task: null, message }` with "Saved", or "That didn't save. Try again." when the store is busy. `setTime` and `setRemindersOn(true)` publish with `quietPast`; the others do not. The publish after `setHideNamesOnWidget` redraws the widget, with or without names (§7.2). None asks for a sync, because settings stay on the phone.
- **`taskState`:** first `drain()`, so a tap on Done a moment ago counts, then looks the task up: not in the store → `gone`; `done` → `done`; else `open`. If the drain fails, it answers from the store as it is. If the store cannot be read, it rejects and the app shows no message. It publishes nothing itself, because coming to the front already does.

### §6.2 Contracts: what is planned
| Alarm id | For | Title / text |
|---|---|---|
| `task:<taskId>:<wall>` | Each open task with day and time | Title / "It's time. Future you says thanks." |
| `snooze:<taskId>:<epochMs>` | Each open task with `snoozedUntil` | Same |
| `morning:<day>` | Next 14 days | "3 tasks today" / "First: Finish chapter 3 notes. 1 due today" |
| `evening:<day>` | Next 14 days | "2 tasks left" / "Decide where they go and plan Friday"; for one task "Decide where it goes and plan Friday" |

- Ids depend only on the task and its time, so Kotlin and TypeScript produce the same id for the same snooze or move, and nothing rings twice.
- The plan also lists alarms already past, on earlier days too, for tasks that are still open and unmoved. Kotlin uses this to know which shown notifications may stay (§13.2), and that an alarm already rang. So a reminder of an open, unmoved task stays after midnight, and every one missed while the phone was off is shown once, however old (D-39). Past mornings and evenings of earlier days are not listed.
- At most 400 alarms. When there are more, every alarm still ahead goes in before any past one: the nearest of those ahead, then the latest of the past. The list itself is in time order. Kotlin arms the nearest 50.
- `openUrl`: `task` and `snooze` use `taskLink(taskId)` (M4); morning is `dailybacklog://today`; evening is `dailybacklog://review?day=<day>`.
- `gaveUpOn`: leave out `task` and `snooze` alarms that fall on that day, also after midnight, so they do not turn up then. Morning and evening stay.
- **A snooze set on the day called off is left out too (D-60, M4)**, also one that rings after midnight. Nothing new is stored: a snooze is always 60 minutes, so it was set at `snoozedUntil − SNOOZE_MS`. Leave it out if that moment **or** `snoozedUntil` itself falls on `gaveUpOn`:

  | Called off on Thursday; snooze set | Rings | In the plan |
  |---|---|---|
  | Wed 11:30 PM | Thu 12:30 AM | No |
  | Thu 2:00 PM, before or after "Call it a day" | Thu 3:00 PM | No |
  | Thu 11:30 PM | Fri 12:30 AM | No |
  | Fri 12:10 AM | Fri 1:10 AM | Yes |

  `snoozedUntil` stays stored. "Keep going after all" clears `gaveUpOn`, so a snooze still ahead is back in the next plan under the same id. Kotlin has its own rule for the tap itself (§13.2).
- Reminders off: the plan is empty (all four kinds).
- Morning with nothing planned: "Nothing planned today" / "Pick something small from your backlog." Evening with nothing open: "All done" / "Plan Friday".
- Summary texts are written for the data known now and rewritten at every publish.

### §6.5 Errors and edge cases
- Changing the morning or evening time, or switching reminders on, publishes with `quietPast`, so a time already past today does not ring. A summary that has already rung or passed today does not ring again today, also when its time is moved later; the new time counts from the next day (US-20).
- A chat task that syncs after its time: Kotlin shows it if it is at most 60 minutes late, otherwise stays silent.
- Setup checklist text covers force stop: "If you force-stop the app, reminders pause until you open it."
- The test uses kind `test` with no task; its buttons only close it. It takes the same path as a real reminder, so it plays the current state's sound.
- An alarm plan never names a sound. Kotlin finds the state and its sound when the alarm fires (§13.6).
- `channelOn` is false when any of the app's notification categories (`reminders`, `confirmations`, a character sound), or the group a category is in, is turned off in Android's settings. `open('channel')` and `open('notifications')` lead to the same page. A phone without the wanted page opens the app's own settings page.
- When `channelOn` is false, the checklist says "Some reminders are turned off in Android's settings" and opens the app's notification settings.

## §7 Widget
- **Responsibility:** prepare what the home screen shows, so Kotlin can draw it without JavaScript.
- **Path(s):** `src/domain/widgetSnapshot.ts`, `src/services/widgetSnapshot.ts`; drawing in §13
- **Depends on:** §1, §2, §3, §8, §13

### §7.1 Interfaces / signatures
```ts
interface WidgetSnapshot {
  version: 1;
  connected: boolean;                      // always sent as true (D-93, §4.4); false: "Open the app to finish setup"
  hideNames: boolean; gaveUpOn: Day | null;
  art: Record<CharacterState, { file: string | null; crew: string; mirror: boolean }>;
  days: WidgetDay[];                       // today and the next 7
}
interface WidgetDay {
  day: Day; dayName: string; total: number;
  rows: WidgetRow[];                       // every task of the day, 50 at most
  faces: { state: CharacterState; line: string; shortLine: string }[];  // index = number done, 0..total
  givenUp: { line: string; shortLine: string };
  tooMany: string | null;                  // line used when over 5 tasks and one is open
  movedLine: string;                       // text for a move TO this day, counting the moved task: "Moved to Friday" or "Moved. Friday now has 6 tasks"
}
interface WidgetRow {
  taskId: string; order: number;           // rank position ignoring done
  title: string; meta: string; metaHot: boolean; // due text, else the time
  done: boolean; time: Clock24 | null;
  lateLine: string;                        // "“X” is still waiting."
}
```

**`art[state]`, one entry for each of the six states (M4)**
| Field | Value |
|---|---|
| `file` | The pack's **still** picture (`stillFile` in §3.3), never the animated file: a path relative to the app's private folder, like `Sound.path`. Exactly `packs/<packId>/<name>.webp`, where `<packId>` is a UUID and `<name>` is 1 to 80 of `A–Z a–z 0–9 _ -`. Not a `file://` address. `null`: The Crew chosen, no picture for this state, or the file is gone |
| `crew` | Always the state's own name, also when `file` is set: `res/drawable/crew_<crew>`, used when `file` is `null` or cannot be shown |
| `mirror` | The picture's Mirror choice: flip it left to right. False when `file` is `null`, and The Crew is never flipped |

- `PackReader.stillFor(packId: string, state: CharacterState): { file: string; mirror: boolean } | null` gives the first and last field, and null for the `null` cases. It never throws. The snapshot is built after `tryLoad()`, so a start without a screen has the packs too.
- Kotlin checks the form of `file` when it uses it, not when the publish arrives: a bad path costs one picture, never the reminders.
- The shape and `version: 1` do not change. A stored snapshot with only `null` stays valid.

**As built:** the snapshot is complete, `art` included: the publisher passes `PackReader.stillFor` to `src/services/widgetSnapshot.ts`. Known: `total` counts every task of the day but `rows` stops at 50, and the number done is counted from the rows, so it is too low on a day with more than 50 tasks.

### §7.2 Contracts: what Kotlin computes
`WidgetModel.build(snapshot, pendingActions, undo, now)` is pure Kotlin:
1. Take the entry for the phone's date. None, a snapshot whose `connected` is false (the app sends none, D-93), or a broken one: the setup text.
2. Overlay pending actions in order: `complete` and `reopen` set `done`; `tomorrow` removes the row. Doing this twice changes nothing.
3. Sort by (`done`, `order`), except rows inside their undo time, which keep their place with a filled tick.
4. Face: given up if `gaveUpOn` is today and a row is open; else `faces[done]`. If rows were removed so `total` no longer matches, use the last face when all are done, otherwise clamp the index.
5. Line, unless given up: first open late row's `lateLine`; else `tooMany`, if the day still has more than 5 tasks and one is open; else the face's line. A row is late once its own minute is over, as in the app (§1.5, D-81).
6. Progress = done ÷ total; 0 when total is 0, with "Nothing planned today".
7. `lateLine`: the first late row's, or null. `lateAfter`: the time of the next open row that is not late yet, for the widget's alarm (§7.5). Both null when given up.

`hideNames`: TypeScript already sends empty titles and metas, and "One task is still waiting." as `lateLine`, so no task name reaches the widget's data at all. Kotlin then always draws the walk, also in the setup and "Nothing planned today" states. The walk shows the short line. With names hidden and a task late, it shows "One task is still waiting." instead.

### §7.4 Key sequence: tick and undo
```mermaid
sequenceDiagram
  participant U as Owner
  participant W as TickReceiver
  participant N as backlog_native.db
  participant H as Headless JavaScript
  U->>W: tap the tick (t = 0)
  W->>N: save "complete", hold its alarm, undo until t + 5 s
  W-->>U: redraw: filled tick in place, new count and character
  W->>W: arm the undo alarm, take the reminder out of Android
  W->>H: start the drain
  alt filled tick tapped before 5 s
    U->>W: tap
    W->>N: save "reopen", arm the alarm again, clear undo
    W-->>U: redraw as before
  else 5 s pass
    W-->>U: exact alarm: redraw, row moves to the bottom
  end
```
The tick is saved at once, not after 5 seconds, so a killed process never loses it. Undo is a second action, applied after the first.

- **Only a drawn tick can be undone (D-36).** Each tap carries the tick as it was drawn. If the saved row already differs from that, as with a fast second tap before the redraw, nothing is saved and the widget is only drawn again.
- A tick draws first and arms afterwards, so the owner sees it at once. Everything else that redraws arms the reminders first.
- Each task has its own undo alarm, so a later tick does not delay an earlier row.
- A publish during the undo time keeps the held reminder, so undo can give it back (§13.2 rule 3).

### §7.5 Errors and edge cases
- After the undo time, tapping a done row opens Today. Reopening then happens in the app.
- A publish that arrives inside the 5 seconds does not end the undo; the undo record is Kotlin's own.
- Redraw triggers: publish, every action, the undo alarm, the late alarm, midnight, any reminder firing, app start, restart, app update, clock or zone change, a change of the exact alarm permission, resize.
- **Late alarm (D-81):** each redraw arms one alarm for the end of the minute in `lateAfter`. It does not wake the phone, so on a sleeping phone the late line comes when the phone next wakes. A reminder fires at the start of its minute, so its own redraw does not show the task as late yet.
- Known and accepted: after midnight a tick cannot be undone if the new day does not have the task; a clock set back ends the undo time early; a reminder already on screen stays after a widget tick until the next publish.
- Tap on the walk or a row: `dailybacklog://today`. With nothing planned: `://backlog`. `connected` false: `://setup`.

## §8 Characters
- **Responsibility:** know every pack and give the right picture for a state, everywhere.
- **Path(s):** `src/services/` (`characters.ts`, `packReader.ts`, `packEditor.ts`, `packTransfer.ts`, `packFolders.ts`), `src/domain/packs.ts`, `src/ports/` (`packs.ts`, `files.ts`, `pickers.ts`), `src/adapters/files/` (`packFiles.ts`, `pickers.ts`), `src/ui/crew/`, `src/ui/sheets/characters/`, `assets/crew/`, picture work in §13
- **Depends on:** §3 (`packs` tables), §13
- **As built:** all of `Characters`. It hands changes to one pack to `PackEditor`, files in and out to `PackTransfer`, and the pack folders and the publish after a change to `PackFolders`. Reading is a class of its own, `PackReader` (`load`, `tryLoad`, `summaries`, `has`, `forget`, `artFor`, `stillFor`, `soundFor`), which the publisher uses too. Ports: `PackStore` for the pack tables and `PackFiles` for the folders. `CrewName` (the same six names as `CharacterState`), `Sound` and `SoundProblem` are in `src/domain/character.ts`; `Art` is in `src/domain/packs.ts`

### §8.1 Interfaces / signatures
```ts
type Art =
  | { kind: 'crew'; name: CrewName }
  | { kind: 'file'; uri: string; stillUri: string; mirror: boolean; width: number; height: number; animated: boolean };
interface PictureReport { cutOff: boolean; seeThrough: boolean; animated: boolean }
type Sound =
  | { kind: 'crew'; name: CrewName }
  | { kind: 'file'; path: string; hash: string };
type SoundProblem = 'not_audio' | 'too_large' | 'too_long' | 'pack_full';
class Characters {
  list(): Promise<PackSummary[]>;                       // The Crew first
  artFor(packId: string, state: CharacterState): Art;   // missing or unreadable -> The Crew
  select(packId: string): Promise<void>;
  make(): Promise<string>;  rename(id: string, name: string): Promise<void>;
  importFile(uri: string): Promise<{ pack: PackSummary; soundsDropped: number }>;   // throws NotAPackError
  exportFile(id: string, folderUri: string): Promise<string>;
  remove(id: string): Promise<void>;                    // selects The Crew if it was chosen
  checkPicture(uri: string): Promise<PictureReport>;
  setPicture(id: string, state: CharacterState, uri: string): Promise<void>;
  mirror(id: string, state: CharacterState): Promise<void>;
  soundFor(packId: string, state: CharacterState): Sound | null;            // null = phone's default
  setSound(id: string, state: CharacterState, uri: string): Promise<void>;  // add or replace; throws SoundRejectedError
  removeSound(id: string, state: CharacterState): Promise<void>;
  playSound(id: string, state: CharacterState): Promise<{ muted: boolean }>;
  stopSound(): Promise<void>;
  addIncluded(): Promise<void>;                         // at start
}
freeName(name: string, taken: string[]): string         // "My pack 2"
```

### §8.2 Contracts: pack file
As SPEC F-12: `{"format":1,"name":string,"states":{<state>:{"image":"data:image/(png|webp|jpeg|gif);base64,…","mirror":boolean,"sound":"data:audio/…;base64,…"}}}`. `image` and `sound` are both optional in a state; `format` stays 1. Rejected as a whole: other `format`, blank name, any known state with a bad picture, over 40 MB (40,000,000 bytes, sounds included), or no usable picture or sound left. A bad or over-limit `sound` is dropped, the rest is kept, and the app says "1 sound couldn't be used" (or "2 sounds…"). Unknown states are ignored. Names are trimmed to 30 characters. Kotlin reads the file as a stream (§13) because 40 MB of text is too heavy for JavaScript.

### §8.5 Errors and edge cases
- Pictures are written to a new folder first; the database rows are added last. A failed import removes the folder. A bad sound is only dropped and counted, but a storage failure while saving one ends the import (D-46).
- At each start, folders in `packs/` without a row are deleted. The folder of the sound chosen on the M1 test screen is kept until the owner decides (`M1_SOUND_PACK_ID`).
- Selecting, mirroring or changing a picture ends with a publish, so the widget and notifications follow.
- `addIncluded` runs at each start: every included file whose name is not in `included_seen` is imported and marked seen. Edited or deleted packs are never replaced or added again. On the very first start the first included pack is selected.
- Sounds are read and stored by every import **from M2 on**, although they are first played in M4. An included pack is imported only once, so sounds skipped then would be lost.
- Mirroring is a flag drawn with `scaleX: -1`; the file is not changed.
- A pack picture is shown with an empty accessibility label; the line beside it carries the meaning.
- **Changing a pack:** the service refuses The Crew, and a pack that is gone, with `PackUnchangeableError`. A picture that would make the pack too large gives `PackFullError`; a refused sound gives `SoundRejectedError` with its `SoundProblem`. The old picture or sound then stays.
- **Choosing files:** a port of its own, `PackPickers` (picture, sound, pack file, folder). Each answers null if the owner closes the picker, and rejects if it cannot be used. They share one guard with the backup pickers (§10.1), so null can also mean that another picker is open.

### §8.6 The Crew
- `assets/crew/crew.json` holds the six drawings from `CREW` in `docs/design/prototype.html` with every shape, colour and number unchanged, each shape marked `back`, `white`, `pupil` or `front`. Whites and pupils are the circles filled `#fff` and `#15131C`; everything drawn after them (lids, lashes, beaks, mouths) is `front`.
- `scripts/build-crew.mjs` writes, per character, `<name>.svg` (whole), `<name>-back.svg`, `<name>-front.svg` into `assets/crew/generated/`, `crew-eyes.json` with the size of each drawing and the place, radius and colour of its eyes (D-45), and `crew_<name>.xml` (Android vector) into the module's `res/drawable/`. Generated files are committed; `--check` fails if they are out of date.
- The view box is cropped to the drawing's own edges, strokes included, so it touches the screen edge and floor like any trimmed picture. Nothing inside the drawing moves.
- On Today: back SVG, then eyes as round views, then front SVG. Elsewhere: the whole SVG. **VERIFY (M2):** expo-image shows these SVG files sharply; otherwise ask for react-native-svg.

### §8.7 Sounds (D-23)
**Which sound:** The Crew chosen: its own tone for the state. Another pack chosen: that pack's sound for the state, or the phone's default. A pack without a sound does **not** borrow The Crew's; only pictures do.

**Choose** · expo-file-system's file picker limited to `audio/*`, then `SoundTools.save` in the native module. No new package. Checks run in this order and stop at the first problem; after any problem the old sound stays.
| Check | Rule | Message |
|---|---|---|
| Size | More than 2,000,000 bytes, counted while reading | "That file is too large. Choose one under 2 MB." |
| Type | First bytes are MP3, M4A, OGG or WAV; the file name and stated type are not trusted | "That sound can't be played. Choose another." |
| Playable | Android decodes it to the end, with at least one audio track, within 5 s | Same |
| Length | Decoded length over 10.1 s (0.1 s allows for padding added by encoders) | "That sound is too long. Choose one of 10 seconds or less." |
| Pack size | All pictures and sounds, counted as they would be in a pack file, over 40,000,000 bytes. A pack already over it still takes a change that does not make it larger | "This pack is full. Remove a picture or sound first." |

`SoundTools.save` does the first four. It does not know the pack, so the calling service checks the pack size after it and deletes the new file if the pack is full.

**Slow or stuck files (D-37)** · opening, copying and decoding together stop after 15 s. The file then counts as not playable and the old sound stays. A read that never returns keeps its thread; there are 3, and when all are stuck no sound can be added until the app restarts. Saves run one at a time on their own thread, so a slow file never holds up a publish.

**Store** · `packs/<packId>/sounds/<hash>.<type>` in the app's private folder, copied unchanged. `<packId>` is a UUID and `<hash>` the full SHA-256. `SavedSound.file` and `Sound.path` are exactly this text; any other form is refused.
**Replace** · write to a temporary name, check, rename, change the row, publish, then delete the old file if no other state of the pack uses it.
**Remove** · delete the row, publish, then the file the same way. Deleting a pack deletes its folder last. If a file is gone before Kotlin hears about it, the phone's default plays.
**Play** · `SoundTools.play` with notification volume, so it sounds as it will in a reminder. If the phone is on silent or vibrate, or the notification volume is 0, it plays nothing and returns `muted`, and the app says "Your phone is on silent." A second tap on Play stops it (D-84): `stop()` answers whether it was still playing, and if it had ended it plays again. Another Play, closing or covering the sheet, or leaving the app also stops it. `SoundPreview` holds one player; play and stop share a thread of their own, so a stop comes after a play still being prepared.

**Save a pack as a file** · `PictureTools.exportPack` in the native module:
1. The pack file (§8.2) is written whole into the app's cache. Sounds go in as `audio/mpeg`, `audio/mp4`, `audio/ogg` or `audio/wav`. Only files stored in a pack folder are read. No picture and no sound, or over 40,000,000 bytes: the save fails.
2. It is copied into the chosen folder as `<name>.part`, then renamed. A save that fails or is cut off leaves no file that looks like a whole pack. A failed save deletes its `.part`; if the app dies, the `.part` can stay.
3. An existing file is never replaced (D-83): a taken name becomes `<name> (2).pack.json`, then `(3)`; upper and lower case count as the same. `<name>` is the pack's name in lower case, with `-` for spaces, dots and characters that a file name cannot hold (`packFileName`); Kotlin turns any such character still left into `_`.

- Saves run one at a time on a thread of their own. A cloud folder that hangs holds up later saves only, not other picture work.
- A copy left in the cache by an app that died is deleted at the next save.
- **An empty pack is not saved (D-82):** "Add a picture or sound first".
- **No time limit in the service:** `exportFile` waits as long as the folder does. The screen decides the limit (§9.2). It answers with the name asked for, without a "(2)" the phone added.

**The Crew's six tones** · `assets/crew/crew-sounds.json` lists notes only: start, length, start and end pitch, wave (sine or triangle), loudness and fade. `scripts/build-crew-sounds.mjs` turns them into `crew_<name>.wav` in the module's `res/raw/`: WAV, mono, 16 bit, 22,050 Hz, 0.4 to 1.2 s, at most 60 KB each, peak at half of full loudness, 10 ms fade in and a fade to zero. The same input always gives the same bytes; `--check` fails if a file differs or an extra file is there.

| State | Notes (Hz) |
|---|---|
| nothing_done | One low 196, 0.7 s |
| started | 233 twice, 0.12 s each |
| over_halfway | 294 then 262, 0.25 s each |
| nearly_there | 311, 349, 311, 0.15 s each |
| all_done | 262 and 392 together, 0.9 s |
| given_up | One slide from 220 to 165, 0.9 s |

They are plain tones made for this project. No recording, known melody or known effect may be used or copied when changing them. A change also raises `CREW_SOUND_VERSION` (§13.6).

## §9 Screens
- **Responsibility:** show state and pass taps to services; no rules here.
- **Path(s):** `src/ui/`, `App.tsx`
- **Depends on:** services of §4 to §8 and §10 through `ContainerContext`; §1 and §2 functions
- **As built:** `Root` (starting, failed with "Try again", ready), `services.ts` with `ContainerContext` and `useServices()`, the shell in `nav/Shell.tsx`, the three tabs and all sheets. `Services.sync` holds `syncNow`, `answerEmpty`, `pending`, `connect`, `choose` and `disconnect` (§5.1); the state is read as the setting `sync`. The M1 test screen is gone

### §9.1 Interfaces / signatures
```ts
type Tab = 'today' | 'backlog' | 'week';
type Sheet =
  | { k: 'add' } | { k: 'pick'; id: string; inReview?: boolean } | { k: 'task'; id: string }
  | { k: 'delete'; id: string; inReview?: boolean } | { k: 'review'; upTo: Day } | { k: 'plan' }
  | { k: 'settings' } | { k: 'characters' } | { k: 'deletePack'; id: string }
  | { k: 'connect' } | { k: 'reminderSetup' } | { k: 'restore' };
interface Nav { tab: Tab; sheets: Sheet[]; go(t: Tab): void; open(s: Sheet): void; replace(s: Sheet): void; close(): void }
useTasks(): Task[]          // useSyncExternalStore over TaskStore.subscribe
useNow(): Now               // updates each minute, at midnight and on return to the app
useLayout(): { wide: boolean; gutter: number; dayColumns: 3 | 4 }
```
- `navReducer` is pure and tested. Sheets draw in one React Native `Modal`; Android back closes the top sheet, then goes to Today, then leaves the app.
- **Leaving a sheet (T-88):** Close, back and a tap beside the sheet are the action `leave`. A sheet tells the reducer that it holds unsaved input (`useUnsaved`) or that a save is running (`useSaving`). With unsaved input, `leave` sets `asking` and the discard question (§9.5) stands in the sheet's place; `leave` again means Keep writing. While a save runs, `leave` does nothing, for 10 s at most. `close` is for after a save and never asks.
- `sheets/Question.tsx` draws every question with two answers: the safe one first, outlined; the one that loses something in the `danger` colour. Delete and Discard both use it (D-69).
- Links from §0.5 arrive through React Native `Linking` and become `go` or `open`.
- Toasts: one at a time, 2.6 s or longer if the phone asks for more reading time, announced to screen readers. On a page they stand above the tab bar. Over a sheet they stand at the top, clear of its bottom button, and let taps through to the sheet's own controls under them, such as Close. Where only the backdrop is under the message, `sheets/ToastGuard.tsx` takes the tap, so it does not close the sheet (T-80).

### §9.2 Contracts: screens
| Screen or sheet | File | Source of look | Milestone |
|---|---|---|---|
| Today | `today/TodayScreen` | Prototype, §9.6. While the question about an empty Notion is open, a small line above the list opens Backlog; no Keep or Remove here, and no line on wide windows (D-94, §5.3 C) | M2, M6 |
| Backlog | `screens/BacklogScreen` (FlatList) | Prototype. The question about an empty Notion (§5.3 C) stands under the heading, as in Settings (`components/SyncNotice`) | M2, M3 |
| Week, with "Later" | `screens/WeekScreen` | Prototype; Later is one more day block titled "Later", its rows showing the date. It holds `laterOf` (§1.1), so tasks more than 6 days ahead, and is not drawn when that is empty (D-58) | M2 |
| New task, Pick a day, Task, Delete | `sheets/` | Prototype | M2 |
| Settings, Character | `sheets/` | Prototype. Settings holds the reminder rows with the "Character sounds" switch (M4), Character, "Hide task names on widget" and, last, "Add widget" (M5). Add widget is there only while `canPin()` (§13.1) answers true; if the launcher then refuses, its note says how to add the widget by hand. The pack editor is part of Character and shows the chosen pack: under each state Add sound, or Play, Replace and Remove; Play only for The Crew. A call on a pack that takes over 10 s gives "That hasn't finished yet.", for a save "The pack hasn't been saved yet."; the call goes on and can still end well. The Notion row shows the sync's state and what waits or was refused, with Sync now and "Change connection", or only "Connect Notion". "Syncing" shows only for the owner's own Sync now and while an answer to the empty-Notion question runs; Sync now then does nothing | M2 to M5; pack editor and backup rows M6 |
| Connect Notion | `sheets/ConnectSheet`, `sheets/connect/` | Hidden key field, database list, then "Connected, N tasks" with Change database, Change key and Disconnect. The key is cleared when Connect is tapped, when the app goes to the background and when the sheet closes. The owner has not seen the drawing yet | M3 |
| Evening review, Plan | `sheets/` | Prototype. Plan offers the 8 most pressing backlog tasks (D-75) | M4 |
| Reminder setup | `sheets/ReminderSetupSheet` | Four rows with On or a Turn on pill, then Send a test. The phone is asked on opening and on each return to the app | M4 |
| Restore | `sheets/RestoreSheet` | Always asks first (D-95): file date and count, what goes back, the removal list or "No tasks will be removed.", then Restore or Cancel (§10.4) | M6 |

### §9.5 Errors and edge cases
- Review covers open tasks up to a day: today when opened in the app; the notification's own day when opened from it, so after midnight the new day's tasks are not offered. "Tomorrow" is always named from the phone's date.
- Review choices save one by one, so closing halfway keeps them. "Another day" starts with no day chosen. In Plan, more than 5 tasks for tomorrow gives a warning and still adds (D-75).
- New task: warnings in this order: time passed (blocks), full day (Pick another day / Add anyway), after deadline (information only).
- Add stays open and empty after saving, keeping the day picker open if it was.
- Every tap calls one service method and shows its `message`. Buttons are disabled while their call runs, so a double tap acts once.
- **Unsaved text (D-59, T-88):** closing a sheet that holds unsaved text asks "Discard what you typed?" with **Keep writing** and **Discard**, whichever way it is closed (Close, Android back, a tap beside it). Keep writing leaves the sheet and its text as they were. A changed day, time or deadline counts as unsaved too, with the same words, and Discard has the danger colour (D-69). A sheet with nothing unsaved closes at once. A link never closes such a sheet and never asks (D-51).
- **Tapped reminder (D-61, T-89):** a link with `task` opens Today, then asks `taskState` (§6.1): `done` shows "Already done", `gone` shows "This task is gone", `open` shows nothing. Once per tap. A sheet with unsaved text stays open.
- **Reminders behind (D-62, T-89):** when `upToDate()` (§4.1) has been false for 2 s, a thin strip above the tabs says "Saved, but your reminders aren't up to date. Trying again." (D-73). A failure that is over sooner, as one at app start can be, is never shown. The strip stays until the reminders are up to date again, then goes by itself (D-65). It takes room of its own, so it covers nothing, and a screen reader says it once.

### §9.6 Today scroll effect
All sizes are dp and equal the prototype's px. Reanimated, UI thread only. Per frame only `transform` and `opacity` change.

**Layers, back to front**
1. `page` colour.
2. **Character**, fixed behind the scroll view: starts at the hero box, moves by transform.
3. **Scroll view**, transparent. Its content is a header block (gear, space for the character, big line, count and link), then the card. The header block is moved by `translateY = max(0, y − max(0, helloH − V))` to stay pinned; one taller than the scroll area first scrolls by what does not fit, so its bottom can be reached (D-44). The card is above it and covers it.
4. **Card**: clipped, radius 26, 1 dp `edge` border, shadow. Inside: the see-through background, then the rows with no background of their own.
5. **Small header**, fixed, 68 high, `page` colour, no touch.
6. **Tab bar**.

**Measured values:** `P` panel width and `V` scroll area height (screen minus tab bar; on wide windows the panel), `helloH` header block height, `safeTop` status bar height (0 inside a wide panel), `BAR = 68 + safeTop`.
**Hero box:** width `P − 120`, height `clamp(130, 0.30 × window height, 250)`, 16 below the status bar.
**Side gap:** `max(clamp(20, 0.22P − 82, 90), 0.5P − 300)`; on wide windows Today uses `0.09P`, Backlog and Week 12.
**Card minimum height:** `V − BAR − 16`, so the slide can always finish, even with one task.

**Progress:** `y` = scroll offset, `k = clamp(y / (helloH − BAR), 0, 1)`.

| Value | Formula |
|---|---|
| Fit at start | `z = min(heroW / nw, heroH / nh)`, `w = nw·z`, `h = nh·z` (`nw`, `nh` = trimmed picture size) |
| End scale | `s = min(0.54P / w, 300 / w, 0.54(floor − BAR) / h, 360 / h)`, `floor` = top of the tab bar, or the panel's inner bottom when wide. `floor − BAR` counts as at least 100, so a very low window keeps the character visible |
| Scale now | `q = 1 + (s − 1)k` |
| Centre x | from the hero's centre to `P − w·s/2`, linear in `k` (right edge touches) |
| Feet y | from the hero's bottom to `floor`, linear in `k` (no gap) |
| Big line, count, link, gear | opacity `max(0, 1 − 2.2k)`; not tappable below 0.1 |
| Small header | opacity `max(0, 2.2k − 1.2)` |
| Oval radii | `rx = 0.74·w·q`, `ry = 0.72·h·q`, centred on the character's middle |
| See-through | card background inside the oval has alpha `1 − 0.35k`, so 65% solid at the end (D-53); solid from the oval's edge out |

**The oval without repainting:** one view `G` holds a fixed picture, `backgroundImage: radial-gradient(ellipse 0.74w 0.72h at 50% 50%, rgba(31,31,31,0.65) 68%, #1F1F1F 100%)` (tokens `cardSeeThrough` and `card`). It moves so its centre stays on the character and scales by `q`. A solid `card` view above it has opacity `1 − k`; together they give exactly `1 − 0.35k`. `G` is `3 / min(1, s)` times the window in both directions, so its edge never shows. The character's position is converted to the card's own space by subtracting the card's left and `helloH − y`.

**Rows:** below 1.5 times text size (`LARGE_TEXT`), right padding 20% of the row; from there on none, so that long words stay whole (D-90). Text shadow `0 1 3 rgba(0,0,0,.7)`. Text, ticks and lines are never see-through. Words in a row on Today are `text` (white), also small text and done titles, never `muted`: at least 5.1 to 1 over any picture (D-53). Due text that is hot (§1.5) stays `accent`, on its own patch of solid `card`, radius `pill`, without a text shadow. The owner approved this orange exception (D-63).

**The Crew only**
- Lean: `clamp(0.35 × dp moved per 16.7 ms, −7, 7)` degrees around the feet. While leaning, shift left by `k·h·q·sin|a|` when leaning right, and up by `k·(w·q/2)·sin|a|`, so no part leaves the screen.
- Pupils: `(−5k, −4k)` in drawing units, 120 ms ease. The way is shorter, in the same direction, where a pupil would leave its white (D-47, `pupilTravel`). During a scroll they follow `k` at once, by a part that grows with the time since the last event (`followed`), as a restarted ease would hardly move.
- Blink: 140 ms after the last scroll, lean returns to 0 and eyes go to `scaleY 0.08` for 130 ms.

**Pack pictures:** mirroring applies inside the moving view. Animated files play once when the state changes and while scrolling, and stop on the first frame 140 ms after scrolling ends. The file does not say how long one round takes, so "once" is a timer of 2 s (`usePlaying`).

**Reduced motion:** the character stays in the hero position, `G` is hidden and the card is solid; the big line still fades and the small header still appears, as in the prototype. All other motion in DESIGN.md is instant.

**Widths**
| Window | Effect |
|---|---|
| Up to 599 | As above |
| 600 to 1199 | Same; card up to 600 wide and centred; the character still goes to the window's right edge |
| 1200 and up | Today is a panel (1.6 : 1 : 1, max 1320, gap and padding 20 and 24) that scrolls alone. `P`, `floor` and right edge are the panel's inner edges. No tab bar; the round + is fixed at right 48, bottom 40 |

Rotation or resizing measures again and keeps `y`.

**Side insets** (system buttons or a cutout at the left or right): pages and sheets stay clear of them. `P` and the side gap of Backlog, Week and the tab bar are measured on the width left between them; the limits in the table above and the day columns use the whole window.

**Accept in M2, release build on the owner's phone:** no visible stutter; AA contrast with all six chosen pictures (R10). If it stutters, in this order: Reanimated's scroll flags; a pre-drawn soft oval image in place of the gradient; then ask the owner. If the pinned header jitters, letting it scroll away normally also needs the owner's yes.

### §9.7 Theme, motion, accessibility
- `theme/tokens.ts` holds DESIGN.md's colours, type sizes, radii and times. No literal colours elsewhere. Outlines of controls and a switched-off switch use `control` (`#757575`); plain divider lines use `line` (D-54).
- Fonts: `.ttf` files in the module's `android/src/main/assets/fonts/`, used by file name (`Figtree-SemiBold`), so no font package or loading step.
- `Press` is the one button wrapper: 95% shrink in 180 ms and a 500 ms ripple. `PunButton` shows pun and plain action; its accessibility label is the plain action, then the task title.
- **Touch areas:** at least 48 dp (`TOUCH_TARGET`). `Press` reaches 2 dp (`TOUCH_SLACK`) above and below its face and gives that back as a negative margin, so a 44 dp button looks and sits the same. With `flush`, for rows that touch each other (Week rows, task names), it takes nothing outside its own place; a one-line Week row is therefore 44 dp.
- **Message over a sheet:** `sheets/ToastGuard` lies between the backdrop and the sheets, with the message's place and height. A tap on the message beside a short sheet does not close the sheet, and the sheet's own controls under the message still work.
- `components/Notice` is the red failure line; a screen reader says it when it appears.
- Ticks are `role="checkbox"` with checked state, at least 48 dp area. Vibration 12 ms.
- At 200% text size rows grow; nothing has a fixed text height except the small header, whose texts are one line and capped at 1.3×. The full line stays readable in the scrolled content.
- Below 350 dp: three day columns and stacked button pairs. The pun buttons in `TaskRow` are the exception: they stay two to a line there and stack only from `LARGE_TEXT` (1.5 times text size) on.

## §10 Backup
- **Responsibility:** write a daily file, and restore one without surprises.
- **Path(s):** `src/services/` (`backup.ts`, `restore.ts`, `restoreApply.ts`, `safetyCopy.ts`), `src/domain/backup/` (`format.ts`, `restorePlan.ts`), `src/domain/textBackup.ts`, `src/ports/` (`files.ts`, `restore.ts`), `src/adapters/files/` (`folderAccess.ts`, `guardedFolderAccess.ts`, `restoreFiles.ts`, `pickerGuard.ts`, `pickCancelled.ts`); Kotlin (§13.1): `module/FolderCommands`, `logic/BackupFolder`, `logic/FolderCall`, `logic/FolderThreads`, `logic/FolderJson`, `folders/AndroidDocuments`
- **Depends on:** §1, §3, §4 `Publisher` and `ActionDrain`, §5, §13
- **As built:** all of it, wired in the container. The daily file runs by itself. The two sync steps of a restore are `SyncBeforeRestore` (`src/services/sync/restoreSync.ts`); without Notion they do nothing

### §10.1 Interfaces / signatures
```ts
interface BackupFile {
  app: 'daily-backlog'; format: 1; createdAt: number; day: Day; doneSince: Day;
  tasks: BackupTask[];                                  // all §3 task fields except base and sync data
  settings: Pick<Settings, 'morning' | 'evening' | 'remindersOn' | 'hideNamesOnWidget' | 'characterSoundsOn'>;
}
interface RestorePlan { update: BackupTask[]; create: BackupTask[]; remove: Task[]; storeSeq: number }
class Backup {
  constructor(d: { store: TaskStore; folder: FolderAccess; clock: ClockPort; logger: Pick<Logger, 'log'>;
    picked: PickedFiles; copies: SafetyCopies; drain: Pick<ActionDrain, 'drain'>;
    publisher: Pick<Publisher, 'publish'>; sync: RestoreSync; sender: SyncRequester });
  chooseFolder(): Promise<void>;                        // throws FolderNotSupportedError; the old folder stays
  runDaily(): Promise<void>;                            // never rejects; does nothing if today's file is whole and recorded
                                                        // and no old files are left to remove
  chooseFile(): Promise<string | null>;                 // for open; throws FilePickerError
  open(uri: string): Promise<{ day: Day; count: number; file: BackupFile }>;   // throws NotABackupError
  plan(file: BackupFile): Promise<RestorePlan>;
  restore(file: BackupFile, shown: RestorePlan): Promise<{ kind: 'done' } | { kind: 'changed'; plan: RestorePlan }>;
}

// src/domain/backup/restorePlan.ts
planRestore(file: BackupFile, current: Task[], older: Task[]): RestorePlan   // storeSeq 0; the service fills it in
sameRemovals(shown: RestorePlan, now: RestorePlan): boolean                  // same tasks under the same titles

// src/domain/backup/format.ts
backupName(day: Day): string                            // 'backlog-2026-12-24.json'
backupDay(name: string): Day | null                     // null for any other name
buildBackup(tasks: Task[], settings: BackupSettings, now: Now, doneSince?: Day): BackupFile   // today − 30 if left out
serializeBackup(file: BackupFile): string
parseBackup(text: string): BackupFile | null            // null unless whole and every value fits
isOtherFormat(text: string): boolean                    // this app's file, but not format 1

// src/ports/files.ts
interface FolderFile {
  name: string; read(): Promise<string>; write(text: string): Promise<void>;
  remove(): Promise<void>;                              // fails for a file from an incomplete listing, or one that no longer
}                                                       // has its name; one already gone counts as removed
interface FolderListing { files: FolderFile[]; complete: boolean }   // complete false: still loading, or said it failed
interface FolderAccess {
  pick(): Promise<string | null>;                       // null: see the guard below; throws FolderNotSupportedError
  files(folder: string): Promise<FolderListing>;        // files only, never folders; fails if the folder is not reached
                                                        // or does not answer within 30 s
  create(folder: string, name: string): Promise<FolderFile>;   // exactly that name, or it fails and leaves no new file;
}                                                       // a file handed back that is not empty is refused and kept

// src/ports/restore.ts
interface PickedFiles { pick(): Promise<string | null>; read(uri: string): Promise<string> }   // read refuses over 64 MiB
interface SafetyCopies { files(): Promise<FolderFile[]>; create(name: string): Promise<FolderFile> }   // private folder
interface RestoreSync { beforeRestore(doneSince: Day): Promise<Task[]> }   // full sync (`open`); throws as in §10.5;
                                                        // gives queryRange(doneSince, today − 30) as tasks
```
**One guard for all pickers** (`PickerGuard`): picture, sound, pack file, pack folder, backup file and backup folder. While one is open, another opens nothing and answers null, the same as a closed picker.

- **It frees itself:** Android can destroy the activity under a picker, and then no answer comes. If a pick is still unanswered 1.5 s (`ANSWER_WAIT_MS`) after the app is `active` again, the guard is free. Leaving the app again before that cancels the wait. The container passes on React Native's `AppState`.
- **The old pick is not settled:** a late answer still reaches its own caller, and cannot free the guard for a newer pick.
- **The folder check is outside the guard** (`GuardedFolderAccess`): it can take up to 30 s, and other pickers work meanwhile.
- **`FolderAccess.pick()` answers null** when the picker was closed, when another picker is open, or when a newer folder was chosen while this one was being checked.

### §10.2 Contracts: daily file
1. Runs at app open, on each return to the app and in the background task (§5.4), each time after the publish, or after waiting 30 s for one that hangs. One at a time, also with folder choice and restore. No folder chosen: nothing happens. File name `backlog-YYYY-MM-DD.json`.
2. **Content:** `BackupFile` as JSON, only the listed members. Done tasks from before `doneSince` (today − 30) are left out. The text is checked with `parseBackup` before writing, so a file that could not be restored is never written.
3. **Today's file is there:** whole and `lastBackup` says ok → only step 5, if a complete listing shows more than 7 days and it was not done yet today. Whole but not recorded → step 5, without writing. Half or damaged → written again. Of another `format` → not touched, and the run counts as failed.
   - Not listed: the app first tries the file it last left today, by its address (known until the app ends). If that does not read, the listing is incomplete and `lastBackup` says ok, nothing is done. Otherwise a new file is made.
4. Write, read back, compare.
5. **Clean-up**, only with today's file whole and only from a complete listing: from the newest day back, count the days that have a whole file, and remove the files of every day older than the 7th. Name and type are read again right before each removal. A half or unreadable file does not count, so it never pushes a good one out. Files dated after today, and names that do not match the pattern exactly, are never touched.
6. Any failure sets `lastBackup.ok = false`: "Last backup failed on 24 Dec". It is tried again at the next run. An unchanged result is not saved again.

The key, the database id and packs are never in the file.

### §10.4 Key sequence: restore (D-10)
```mermaid
sequenceDiagram
  participant U as Owner
  participant B as Backup
  participant S as Sync
  participant D as backlog.db
  U->>B: pick a file
  B->>S: full sync first
  B->>B: plan
  B-->>U: always ask: date, count, what goes back, titles to be removed or none
  U->>B: Restore (Cancel ends it, nothing changed)
  B->>S: full sync again
  B->>B: drain taps, plan again
  alt the removal list is no longer the one shown
    B-->>U: the new list, nothing restored
  end
  B->>B: safety copy of the current tasks and settings
  B->>D: one transaction: apply the plan, fill the outbox
  B->>B: publish with quietPast (§4)
  B->>S: normal sync sends it to Notion
```
**The question (D-95)** always comes before a restore, also with nothing to remove. It shows, in this order:
1. The file's date and count: "24 Dec 2026, 16 tasks".
2. "Your tasks and settings will go back to how they were in this file."
3. Every title that would be removed, or "No tasks will be removed."
4. Restore or Cancel.

**The sync before it:** a lease still held after the sync means nothing was read: Restore says a sync is running.

**How tasks are matched:** by id, then by Notion page, because a new phone has other ids. A matched task keeps the phone's id and creation time. A page that another task on the phone holds is never given to a second one.

**What is removed:** a task on the phone that is not in the file **and** was created after the backup was made (Notion's creation time is cut to the minute, so the backup's minute counts as after). A task that is older than the backup but not in it was outside its range, such as an old done task reopened since. It is left alone. A task on the phone that was done before `doneSince` is neither removed nor updated.

**What is updated:** in both and different → the file's values. Tasks in the file that were done and have since left the 30-day range are read with `queryRange(doneSince, today − 30)` and compared the same way.
**What is created:** in the file but in neither place. If its page is in Notion's trash it is taken out of the trash and updated; if the page is gone, a new page is made. The sender does this (§5.3 B). A delete of that page still waiting in the outbox is dropped.

### §10.5 Errors and edge cases
- **Folders:** `pick()` takes any folder that can be listed and written to. File names come from Android's name column, read in our own Kotlin code. A read-only folder, or one that fails or does not answer, is refused (`cannotSaveThere` in `textBackup.ts`) and the one before stays. **VERIFY (phone):** a folder inside Downloads, and a cloud folder.
- **Slow or stuck folders:** each call is given up after 30 s and then changes nothing more. A file with an unfinished change is left alone until that call returns. At most 2 calls run for a folder, 4 for a storage app, 8 in all; one more fails at once. The block lasts only as long as the app's process.
- A new folder clears `lastBackup`. It is saved after any run or restore under way, so an old result is never recorded against it. A folder that is gone counts as a failed run.
- Android can add "(1)" to a taken name. `create` then fails, and removes the file it made only if that is empty; if the size is unknown it is read first.
- `restore` compares the removal list, by task and title, before it makes the copy. If it differs from the one shown, it changes nothing and returns `changed`, and the list is shown again. If nothing at all would change, it answers `done` and makes no copy.
- The plan is built once more inside the transaction, which writes only if tasks and settings are still what the safety copy holds. Otherwise the copy is made again; after 3 tries `StoreBusyError`, nothing changed.
- A second `restore` of the same opened file, while one runs, gets the first one's answer.
- **Safety copy:** every task, also done ones older than 30 days, and the settings. It goes to the app's private folder `safety-copies`, and also to the backup folder as `backlog-<day>-before-restore-<HHMM>.json`. If the private copy fails, the restore stops with `SafetyCopyError`. A folder copy that fails is only logged.
- Older private copies are removed only after a restore was saved: its own copy stays, and the newest whole one with other content. A restore that saved nothing removes its private copy. Clean-up (§10.2) never touches the folder copies.
- With Notion connected, a restore needs both syncs to get through. Otherwise it stops, nothing is restored, and the sheet says why (`sheets/restore/words.ts`). An open question about an empty Notion does not stop it (D-87). Without Notion it is local only.

  | Stopped by | Words |
  |---|---|
  | Offline | "Connect to the internet to restore." |
  | Refused key, missing column, busy | `syncText.noAccess`, `connectText.missingColumn`, `connectText.busy` |
  | Failed or incomplete read | "Couldn't get the latest from Notion, so nothing was restored. Try again." |
  | Another sync held the lease (`SyncRunningError`) | "Couldn't sync with Notion just now, perhaps because a sync is already running. Nothing was restored. Try again in a few minutes." |

- After the transaction, losing connection is harmless: the outbox finishes later. All restored rows use `changed_at` = now and `full = 1`. A task that differs only in its snooze is saved and not queued.
- Settings are applied in the same transaction. Snoozes are not restored if past.
- Wrong, damaged or unreadable file, or one over 64 MiB: `NotABackupError`, "This isn't a backup from this app. Nothing was changed."

**Known limits**
- Daily files are read back up to 10 MiB. A larger one is written but counts as a failed backup.
- A second restore in the same minute gets no copy in the backup folder, as the name is taken. The `before-restore` files there are never removed.
- No screen opens the private safety copies.
- `expo-file-system` cannot force a file to the disk, so a power cut right after a restore could leave the newest private copy empty.
- After a restart the app no longer knows which calls were stuck. A storage app that finishes an old write then can empty that one day's file; the next run that day writes it again.

## §11 Pack inclusion and build
- **Responsibility:** make a signed APK on the owner's PC, with the private packs if they are there.
- **Path(s):** `plugins/`, `scripts/build-apk.sh`, `app.config.ts`
- **Depends on:** §8.2, §13

### §11.2 Contracts
| Piece | Does |
|---|---|
| `withIncludedPacks` | At prebuild: empties `android/app/src/main/assets/included-packs/`, then copies `character-pack/*.pack.json` into it. Folder missing: copies nothing and prints "Building with The Crew only". A file that is not a pack, or is over 40 MB, stops the build and names the file. A pack with only sounds is valid; sounds are fully checked on the phone |
| `withReleaseSigning` | Adds a release signing config that reads the four values in §0.5. Missing values stop a release build and are named; it never falls back to the debug key |
| `withBuildTools` | Makes every library module use the build-tools version React Native sets for the app, so Gradle does not ask for one that is not installed |
| `withDarkTheme` | Gives the app a theme that is always dark, whatever the phone's own is, also for Android's dialogs, and light buttons in the navigation bar. Stops the build if the template's theme has changed |
| `scripts/android-env.sh` | Sets Java, the Android SDK and the Gradle flags for one shell. Read by `build-apk.sh` and `check.sh` |
| `scripts/check-permissions.mjs` | Compares the APK's permissions with §13.2 and the blocked ones in §0.5, and names each difference |

`scripts/build-apk.sh`, run in the main checkout:
1. Stop if tracked files are changed, or if `scripts/check.sh` fails.
2. `npm ci --ignore-scripts`. A new package that needs its install script is a Tier 1 decision
3. `npx --no-install expo prebuild --platform android --clean --no-install`
4. `./gradlew assembleRelease` in `android/`, from Git Bash, with the two flags below and `--no-daemon`
5. Stop if the APK's permissions differ from this design. Copy to `dist/daily-backlog-<version>.apk`, under a temporary name first; print the pack count and "Contains private pictures or sounds. Do not share this file." when it is above 0.
6. Print the install command: `adb install -r <file>`

**Speed test app (D-52):** `scripts/build-apk.sh --speed-test` builds a second app beside the real one, with its own id `app.dailybacklog.speedtest`, name and link scheme. The script sets `BACKLOG_SPEED_TEST` for its own commands and `app.config.ts` reads it. The test's code is in `src/app/speedTest/`; it prepares the store through `setStorePreparation` in `container.ts`.

Setup needs JDK 17, Node 22.13+, Android command-line tools, platform 37, build-tools 37.0.0, NDK 27.1.12297006 and CMake 3.31.6. Windows long paths are needed and already on.

Every project script that runs Gradle passes `-Pandroid.cmakeVersion=3.31.6` and `-Pandroid.builder.sdkDownload=false`, so Gradle never downloads SDK parts nobody approved. Neither goes in a user-level Gradle file (D-22).

### §11.5 Errors and edge cases
- Worktrees have no `character-pack/`. That is normal; checks and debug builds use The Crew only.
- `versionCode` comes from `app.config.ts` and must rise with each milestone, or the phone refuses the update.
- R8 is on in release builds, so the whole package `app.dailybacklog.nativekit` has a keep rule (`consumer-rules.pro`), the `crew_*` tones have one in `res/raw/backlog_keep.xml`, and M1 is judged on a release build.
- The keystore is made once, outside the repo, with a second copy somewhere safe. Another key cannot update the installed app.

## §12 Claude skill
- **Responsibility:** tell Claude how to add, rank, label and plan tasks in Notion.
- **Path(s):** `skill/backlog/SKILL.md`
- **Depends on:** the column names in §5.2 and the order in §1.5

### §12.2 Contracts
- Column names, "Chat" as Source, and the 21 characters, "1h" and "tomorrow" rules equal §5.2 and §2.5.
- `Puns: don't ask` in the database description is the only stored choice.
- The repo copy keeps `REPLACE_DURING_SETUP`. The real id goes only into the copy installed in the owner's Claude account.
- `tests/fixtures/shared/ranking-cases.json` holds task lists with the expected order. Jest runs it against §1; in M3 the same cases are given to Claude with the skill and compared by hand.

### §12.5 Errors and edge cases
- Between two tasks with the same deadline the skill goes by time, then oldest, as F-11 and §1.5 do.
- The database was created after the owner's yes (D-06), with the columns and types in SPEC §6.

## §13 Native module `backlog-native`
- **Responsibility:** everything that must work without JavaScript: alarms, notifications, recorded actions, the widget; plus pictures, sounds and system dialogs.
- **Path(s):** `modules/backlog-native/`, Kotlin package `app.dailybacklog.nativekit`; TypeScript door `src/adapters/native/`, ports in `src/ports/native.ts`
- **Depends on:** none (receives finished texts and times)

### §13.1 Interfaces / signatures
```ts
interface NativeBridge {                                   // used by §4
  readActions(): Promise<{ seq: number; actions: RecordedAction[] }>;
  publish(p: PublishPayload): Promise<{ result: 'ok' | 'newer_actions' | 'older_store' }>;
  onActionsRecorded(cb: () => void): () => void;
}
interface RecordedAction {
  id: string; seq: number; kind: 'complete' | 'reopen' | 'snooze' | 'tomorrow';
  taskId: string; at: number; tapDay: Day; from: 'notification' | 'widget';
}
interface PublishPayload {
  storeSeq: number; seenActionSeq: number; ackActionIds: string[];
  alarms: AlarmPlan[]; quietPast: boolean; alarmStyle: 'alarmClock' | 'whileIdle';
  snapshot: WidgetSnapshot;
  sounds: { on: boolean; packId: string; byState: Partial<Record<CharacterState, Sound>> };  // missing = phone's default
}
interface ReminderSystem { status(): Promise<ReminderStatus>; openSettings(w: string): Promise<void>; scheduleTest(a: AlarmPlan): Promise<void> }
interface WidgetHost {
  canPin(): Promise<boolean>;                              // D-80: whether the launcher can add the widget for the app; false on any failure
  requestPin(): Promise<boolean>;                          // true: the launcher took the request, the owner may still say no
}
interface SavedPicture {                                   // paths relative to the private folder; a still picture is its own stillFile
  file: string; stillFile: string; width: number; height: number; animated: boolean;
}
interface PictureTools {                                   // ERR_BAD_PICTURE: PictureRejectedError; ERR_NOT_A_PACK: NotAPackError
  inspect(uri: string): Promise<PictureReport>;
  save(uri: string, folder: string, name: string): Promise<SavedPicture>;
  importPack(uri: string, folder: string): Promise<{       // both records by CharacterState, each state optional
    name: string; pictures: Record<string, SavedPicture & { mirror: boolean }>; sounds: Record<string, SavedSound>; soundsDropped: number }>;
  exportPack(manifest: PackManifest, folderUri: string, fileName: string): Promise<void>;
  includedPacks(): Promise<string[]>;                      // asset names
}
interface PackManifest {                                   // a domain Pack is one; files relative to the private folder
  name: string;
  pictures: Partial<Record<CharacterState, { file: string; mirror: boolean }>>;
  sounds: Partial<Record<CharacterState, { file: string }>>;
}
interface SavedSound { file: string; hash: string; type: 'mp3' | 'm4a' | 'ogg' | 'wav'; bytes: number; durationMs: number }
interface SoundTools {
  save(uri: string, folder: string): Promise<SavedSound | { problem: 'not_audio' | 'too_large' | 'too_long' }>;
  play(s: Sound): Promise<{ muted: boolean }>;
  stop(): Promise<boolean>;                                // D-84: true if a sound was still playing
}
interface SystemDialogs { pickDate(start: Day | null, min: Day | null): Promise<Day | null>; pickTime(start: Clock24 | null): Promise<Clock24 | null> }
interface IdPort { newId(): string }                       // UUID

// src/adapters/native/nativeModule.ts; no port of its own, FolderAccess (§10.1) uses it. Answers are JSON text
interface NativeFolderApi {
  checkFolder(folderUri: string): Promise<string>;         // whether it can be listed and written to
  listFolder(folderUri: string): Promise<string>;          // files with name and address, and whether that is all
  createFile(folderUri: string, name: string): Promise<string>;   // the new file's address
  readFile(uri: string): Promise<string>;
  writeFile(uri: string, text: string): Promise<void>;
  deleteFile(folderUri: string, uri: string, name: string): Promise<void>;   // only while it has this name and is no folder
}
```
All are behind one Expo `ModuleDefinition`, `BacklogNative`. Payloads and answers cross as JSON text with `version: 1`. A payload that cannot be read, or has an unknown version, is refused whole with `ERR_BAD_PAYLOAD`: nothing is saved and no alarm changes. A sound call that fails gives `ERR_SOUND`; a dialog `ERR_DIALOG`; a folder call `ERR_FOLDER`; a picture or pack call `ERR_PICTURE`, `ERR_BAD_PICTURE` or `ERR_NOT_A_PACK`.

**As built:** all of them. `exportPack` gives `ERR_PICTURE` when it cannot save. `IdPort` is met by `src/adapters/system/expoIds.ts`.

| Kotlin class | Job |
|---|---|
| `module/BacklogNativeModule` | The one module. On creation it arms all alarms again and redraws; on creation and each time the app comes to the front it removes a reminder header left alone (§13.6) |
| `module/ReminderCommands`, `module/ReminderSettings`, `module/SoundCommands` | Behind `NativeBridge` and the test reminder; `status` and `openSettings`; `SoundTools` |
| `module/PictureCommands`, `module/DialogCommands` | `PictureTools`, except saving a pack; `SystemDialogs`, drawn by `dialogs/PickerDialogs` |
| `module/PackCommands` | `exportPack`, on its own thread (§8.7) |
| `logic/PackExport`, `logic/PackWriter`, `logic/StagedPacks` | The steps of a save and its free name; the pack file as a stream; the copies in the cache |
| `module/OldLinkPackage` | Drops a link that was used before (§13.5). Expo finds it by its name |
| `module/DrainSignal`, `module/DrainService` | Tells the app in front, else starts the service: `HeadlessJsTaskService`, task `BacklogDrain`, 30 s, allowed in foreground |
| `store/NativeDb`, `store/NativeStore` | `SQLiteOpenHelper` for `backlog_native.db`, one per process; reads rows, asks a rule and writes its answer in one transaction |
| `logic/AlarmRules`, `logic/ScheduleRules`, `logic/ActionRules`, `logic/WidgetModel`, `logic/WidgetRules`, `logic/NoticeRules`, `logic/SoundRules` | Pure decisions, no Android imports, JUnit-tested |
| `logic/PublishSteps`, `logic/TapSteps`, `logic/TickSteps`, `logic/ArmSteps` | The order of a publish, a button, a tick, and arming before drawing; later steps run even if one fails |
| `logic/NoticeLock` | One lock around "change the store, then the notifications", taken before any transaction |
| `alarms/AlarmScheduler` | Arms the nearest 50 through `AlarmStyle` |
| `alarms/AlarmReceiver`, `alarms/SystemEventReceiver` | Alarm fired; restart, update, clock, zone, permission |
| `alarms/ReminderNotices` | The reminders on screen and their shared header (§13.6) |
| `notify/ReminderNotifier`, `notify/ActionReceiver`, `notify/DismissReceiver` | Show; handle the three buttons; a reminder swiped away |
| `notify/NoticePictures` | Reads the character's picture for a notification shown now (§13.2) |
| `notify/ReminderChannels` | The channels `reminders` and `confirmations` |
| `pictures/AndroidPictureCodec`, `pictures/PictureFiles` | Picture work and files behind `PictureTools` |
| `pictures/DocumentFolder` | The folder the owner picked for a saved pack: lists names, makes, renames and deletes a file, through `folders/AndroidDocuments` |
| `module/FolderCommands` | `NativeFolderApi`: one for the process, gives each call up after 30 s (§10.5) |
| `logic/BackupFolder` | The rules of the backup folder: listing until it is complete, making, reading, writing and removing a file; which files have an unfinished change |
| `logic/FolderCall`, `logic/FolderThreads`, `logic/FolderJson` | Giving a call up; how many calls may run; the answers as JSON |
| `folders/AndroidDocuments` | Android's document calls for a picked folder, behind `Documents`. The pick itself allows them, so no permission is needed |
| `logic/WebpFile` | Whether a WebP from a pack may be kept as it is (§13.2, Pictures) |
| `sounds/SoundChannels` | Creates and clears channels (§13.6) |
| `sounds/SoundProvider`, `logic/SoundCallers`, `logic/SoundFolder` | Read-only file access for Android's own sound player; who may read; which paths are valid |
| `sounds/SoundChecker`, `logic/SoundImport`, `logic/SoundWorkers`, `sounds/SoundDecoder`, `sounds/SoundPreview` | Checks and time limit of §8.7; Play in the editor |
| `logic/MissedSounds` | Which of several missed reminders stays quiet |
| `widget/BacklogWidgetProvider`, `widget/TickReceiver` | Android's widget events, the undo and late alarms and midnight; ticks |
| `widget/WidgetRedraw`, `widget/WidgetAlarms` | Draws every placed widget; arms the undo alarms, the next late task and midnight. None wakes the phone |
| `widget/WidgetPin` | Behind `WidgetHost`: asks the launcher; every Android exception is a no |
| `widget/ui/WidgetFrame` | What each size puts on the widget, pure Kotlin. Only what is in the frame can reach a view |
| `widget/ui/WidgetRenderer` | Fills the RemoteViews from the frame |
| `widget/ui/WalkPainter`, `widget/ui/CharacterPictures` | The walk picture and the list's character; the pack's picture, else The Crew's |

**Open, no decision yet:** some Kotlin packages import each other both ways (`alarms` with `notify` and `widget`; `notify` with `widget`; `notify` and `widget` with `module`), and no check looks at it. A small clean-up; behaviour is not affected.

### §13.2 Contracts
**publish**, one native transaction:
1. An unacknowledged action has `seq > seenActionSeq` → `newer_actions`, change nothing.
2. `storeSeq` is below the last accepted → `older_store`, change nothing.
3. Delete acknowledged actions. Replace alarms by id: a known id that was already shown stays shown and does not ring again. Alarms that left the plan are dropped, with these exceptions:
   - A task or snooze reminder that has already rung and was due under 60 minutes ago is kept as held, so an undo or reopen never rings it again (D-31).
   - A held reminder of a task inside its undo time stays held, so undo can give it back. The first publish after that time drops it.
   - A test reminder is never in the plan. One that is waiting or on screen stays.
4. A new id whose time has passed: shown now if at most 60 minutes late and not `quietPast`, else marked shown silently.
5. Shown alarms no longer in the plan: remove their notification, if that alarm was the last of its task to ring. A confirmation stays for its 5 s.
6. Save the snapshot and sounds. After commit, in this order: arm alarms, redraw widgets, update sound channels. Each runs even if the one before failed.

**Notification buttons**, all inside the receiver, no JavaScript or network. Order: save, screen, alarms, widget, drain.
| Button | Saved with the action | On screen |
|---|---|---|
| Done | The task's alarms are held | Notification closes |
| Snooze | New alarm `snooze:<task>:<tap + 60 min>`. Only an older snooze is replaced; a planned time still ahead stays | "I'll remind you in an hour", 5 s |
| Snooze, on a day already called off (D-60, M4) | No new alarm. The tapped alarm and an older snooze are held | Notification closes, with no words |
| Tomorrow | Alarm moves to tap day + 1 at `taskTime` (none if no time) | That day's `movedLine`, 5 s; just closes if the snapshot does not reach that day |
| Snooze or Tomorrow, on a task that is already done (D-61) | No action. The tapped alarm is held | "Already done", 5 s |

A task counts as done here if its last tap not applied yet says so, else as last published. The publish that follows a tick removes the reminder, so "Already done" shows only if the button is pressed before it, or if the drain could not run. Confirmations use a silent channel. Each task has one notification (tag = task id), so a repeat replaces it. A second tap on the same alarm is ignored; if a notification with buttons is still there for an alarm that is no longer valid, it is removed.

**Snooze after "Call it a day" (D-60, M4).** A reminder from an earlier day can still be on screen then (D-39).
```kotlin
// logic/ActionRules.kt
fun notificationTap(action: RecordedAction, alarmId: String, alarms: List<Alarm>,
    taskDone: Boolean = false, calledOff: Boolean = false): ActionDecision?
```
- `NativeStore.notificationTap` works out `calledOff` in the same transaction: the stored snapshot's `gaveUpOn` equals `action.tapDay`. No snapshot, or a broken one: false. So the day after, Snooze works as usual.
- It changes `ActionKind.SNOOZE` only, and the test reminder and a done task are looked at first. The answer is `ActionDecision(action, Reply.Close, <tapped alarm and armed snoozes, held>)`.
- The action **is** saved, so the drain sets `snoozedUntil` and "Keep going after all" can bring the snooze back (§6.2).

**Picture on a notification (M4).** Task, snooze, morning, evening and test notifications show the character as their large icon. Confirmations and the group header do not.
```kotlin
// logic/NoticeRules.kt
sealed interface NoticePicture {
    data class Crew(val state: CharacterState) : NoticePicture
    /** [state]: whose Crew picture to use if the file cannot be shown. */
    data class Pack(val path: String, val mirror: Boolean, val state: CharacterState) : NoticePicture
}
fun picture(model: WidgetModel): NoticePicture
```
- The state is worked out when the notification fires, as for the sound (§13.6), from `WidgetModel` for today. With no entry for today the model's state is `nothing_done`.
- `Pack` if `model.art.file` has the exact form of §7.1, else `Crew`. Anything else, such as `..`, is never turned into a file.
- `notify/NoticePictures` works out the picture for `ReminderNotifier` each time a reminder is shown.
- A pack file is read from the private folder and scaled to at most 256 px on its longer side while decoding, then flipped if `mirror`. A tall one is centred on a see-through square, because Android would crop off head and feet. A file over 4 MB or 4096 px is not read. Missing, damaged or out of memory: The Crew's picture for the state. If that fails as well: no picture.
- The Crew's pictures are named in code as `R.drawable.crew_*`, so the release build keeps them.
- A picture never stops or changes a notification, its sound or its buttons. The log gets the error type only, no path.

**Channels:** `reminders` (high, phone's default sound, vibrates), one per character sound (high, vibrates, §13.6), `confirmations` (low, silent, no vibration). Reminders, the morning summary and the evening review share them. Android does not allow the app to change these later.

**One group (D-41):** all reminders and summaries are in one notification group, `reminders`, under a silent header "Reminders" that names no task. Without it, Android 16 bundles an app's second loose notification and silences it, so a reminder would be mute while an earlier one is unanswered. With several waiting, their buttons are one tap further away. Confirmations are outside the group. Details in §13.6.

**What is rescheduled, and when**
| Event | Alarms | Widget |
|---|---|---|
| Restart (`BOOT_COMPLETED`, after first unlock) | Arm all again. Any that passed while off are shown once, now, however old (D-39). Morning and evening only if still the same day | Redraw, midnight alarm |
| App update (`MY_PACKAGE_REPLACED`) | Same | Redraw, midnight alarm |
| Clock changed (`TIME_SET`) | `wall` times worked out again; passed ones shown once; ones already shown stay quiet | Redraw, midnight alarm |
| Time zone changed (`TIMEZONE_CHANGED`) | `wall` times move with the new zone, so 5:30 PM stays 5:30 PM. A snooze keeps its exact moment | Redraw, midnight alarm |
| Exact alarm permission changed | Arm all again | Redraw, midnight alarm |
| A reminder fires | Arm the nearest 50 again, so the next one moves up | Redraw |
| A task's own minute is over (D-81) | none | Late line, alarm for the next task to become late |
| Midnight | none | Next day's entry, next midnight alarm |
| The native module starts (app opened, also after a force stop, or the headless task) | Same as restart | Redraw, midnight alarm |

Every redraw of a placed widget also arms the midnight and late alarms. Apart from the last row, which comes with the start of JavaScript, no row needs JavaScript. An alarm that Android delivers before its time (the clock or zone changed) does not ring and is armed again. A summary that Android itself delivers just after midnight still shows, up to 60 minutes late. Times in a daylight-saving gap move forward by the gap.

**Alarm calls:** reminders and summaries `setAlarmClock` or, with `whileIdle`, `setExactAndAllowWhileIdle`; undo at +5 s, a task becoming late and midnight `setExact`, all three without waking the phone. If exact alarms are not allowed, `setAndAllowWhileIdle` is used and setup shows the missing permission. `PendingIntent`s are immutable and unique through a data URI holding the alarm id, the button or the task. They name their receiver; the ones that open the app are a `dailybacklog://` link limited to our own package.

**Manifest:** `POST_NOTIFICATIONS`, `USE_EXACT_ALARM`, `SCHEDULE_EXACT_ALARM` (max SDK 32), `RECEIVE_BOOT_COMPLETED`, `WAKE_LOCK`, `VIBRATE`, `INTERNET`. Libraries add `ACCESS_NETWORK_STATE`, `FOREGROUND_SERVICE` and `app.dailybacklog.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`, which is private to the app; these three are allowed (D-28). Nothing else may be in the APK (§11.2).

Receivers: `AlarmReceiver`, `SystemEventReceiver`, `ActionReceiver`, `DismissReceiver`, `BacklogWidgetProvider`, `TickReceiver`. Service: `DrainService`. All own receivers and services are `exported="false"`. Only `SoundProvider` is exported, with the caller check in §13.6.

**Widget drawing** (M5, as built). `WidgetModel.layout` and `listedRows` decide, `WidgetFrame` sizes, the renderer draws.
| | Walk | Full list |
|---|---|---|
| Used when | Lower than 250 dp, no height given, names hidden, or nothing to list (D-78) | 250 dp or higher |
| Text | Short line, "3 of 5". Names hidden and a task late: "One task is still waiting." instead of the short line. Setup and "Nothing planned today": that message instead of both, centred above the picture | Line, up to 5 rows, "2 more" |
| Drawing | One picture: 6 dp path in `line`, finished part in `accent`, flag at the right end, character 96 × 88 dp at `(width − 104) × done ÷ total`; finished part ends 40 dp after the character's left edge. The picture is 104 dp high, down to 48 on a low widget; character and flag then shrink with it, and the path still spans the width | Character 96 × 80 dp, one bar segment per task (up to 10, then one bar) |
| Rows shown | none | `min(5, (height − 128) ÷ 44)`, no scrolling. Each row and its tick are 48 dp (D-79) |

- **48 dp rows, 44 in the sum:** the list has only 4 dp of padding above and below, so five rows fit from 348 dp. When large text or the rows need the room, the character shrinks towards 56 dp and the line goes from two lines to one.
- **A row:** a done one is struck through and shows no due text. The due text is at most 140 dp wide, so the title keeps room at large text.
- **TalkBack (D-79):** a tick reads "Done: {title}" or "Not done: {title}", also while it can still be undone. The bar reads "3 of 5".
- **Size:** taken in portrait. Without a width, 320 dp is used.

Background `bg`, radius 26 or the system's on Android 12+. System font: custom fonts are not reliable in widgets. Pictures are scaled to the drawn size to stay under Android's memory limit. The provider declares 4 × 2, resizable both ways, `updatePeriodMillis = 0`.

**Pictures:** `inspect` treats alpha above 8 as part of the character; touching the top, left or right edge gives `cutOff`; the bottom does not count. The owner is told "cut off" only for a picture with a see-through background (T-93), because one without always touches the edges. `save` trims the empty border, scales the longer side to 1000 px at most, and writes WebP with transparency. Animated files are kept as they are, not trimmed, plus a still first frame for the widget, notifications and reduced motion. Work runs off the main thread.

**Refused pictures** (`PictureRules`): not a PNG, WebP, JPEG or GIF by its first bytes; empty; damaged; over 16,384 px on a side or 64 million pixels, for an animated one 4,096 px or 4 million. A GIF or animated WebP that ends early counts as damaged. A GIF cut exactly between two whole frames cannot be told from one without an end mark, and is accepted.

**A WebP kept as it is (D-83):** a still WebP that comes in with a pack is stored byte for byte, so saving and importing a pack again and again loses nothing. All of these must hold, else it is written again like any picture:
- At most 1000 px on its longer side, and at most 2 px of empty border on each side.
- At most 4 MiB, so the widget and notifications can read it.
- Whole: every length stated in the file matches its real size.
- Only picture chunks (`VP8X`, `ICCP`, `ALPH`, `VP8 `, `VP8L`), so no EXIF or XMP notes.

A picture the owner chooses on the phone is always written again.

### §13.3 Data / schema owned
`backlog_native.db`, opened only by Kotlin.
```mermaid
erDiagram
  actions {
    int seq PK "autoincrement"
    text id UK
    text kind
    text task_id
    int at
    text tap_day
    text source
  }
  alarms {
    text id PK
    text kind
    text task_id
    text wall "or null"
    int epoch_ms "or null"
    text payload_json
    text state "armed, held, shown"
  }
  undo {
    text task_id PK
    int until_ms
  }
  kv {
    text key PK
    text value "snapshot, sounds, store_seq, style, armed"
  }
```
`kv` also holds `armed`, the ids last handed to Android, so that alarms that left the plan can be cancelled (D-32). `payload_json` holds the plan and two marks: `rung` (it was shown, or passed silently) and `rungAt` (when it really rang, else null). One unreadable alarm row is skipped and never blocks the others.

### §13.4 Key sequence: receiver
```mermaid
sequenceDiagram
  participant A as Android
  participant R as Receiver (goAsync)
  participant D as backlog_native.db
  participant S as DrainService
  A->>R: tap or alarm
  R->>D: transaction: action, alarms, undo
  R->>A: notification, alarms, widget
  R->>S: startService, only if an action was saved
  alt Android refuses the start
    R->>R: log it, action stays saved
  end
```
The work of all receivers runs on one background thread, one piece at a time. A widget tick draws the widget before it changes the alarms (§7.4).

### §13.5 Errors and edge cases
- If the service cannot start, the action is applied at the next app open or background run. The phone already looks right, because Kotlin did the visible part.
- App in front: Kotlin sends `actionsRecorded` and does not start the service.
- `taskId` null (test reminder): buttons only close the notification.
- A link is used once. Android can hand the old link over again when it reopens the app from the recent apps list after ending it, and JavaScript cannot tell that from a new tap. So `module/OldLinkPackage` drops the link before the screen is made, if the start carries `FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY` **or has a saved state**, which means that Android is rebuilding a screen it had removed. A new tap that arrives just after such a rebuild is kept as the link of that start. Passed on the emulator for the Backlog link after a kill; **VERIFY (M4, emulator):** the other cases.
- Broken snapshot or missing picture file: draw The Crew's picture or the setup text, never crash the widget.
- Logs hold action kinds and ids, and errors by type only, never titles or sound file names.
- The group header cannot be posted: the reminder is already on screen and has sounded; only the error type is logged.
- Known and accepted: a very fast double tap can remove the confirmation; a reminder due while notifications are off is not shown later; reminders show the task title even when names are hidden on the widget (SPEC F-10 covers the widget only).

### §13.6 Character sounds
**Method.** Android fixes a channel's sound when the channel is created. Two ways round that:
| | One channel per sound (**chosen**) | Silent channel, app plays the sound |
|---|---|---|
| Silent mode, vibrate, Do Not Disturb, volume | Android applies them | We must copy the rules, and can't see every Do Not Disturb exception |
| App closed | Android plays it, even if our process ends | Needs a foreground service for up to 10 s; Android keeps tightening background audio |
| Dismissing the notification | Stops the sound | We must stop it |
| Owner's settings in Android | Up to 7 categories with sound | One category, but it says "silent" |
| Files added later | Android must be able to read our file | No issue |

**Channel ids.** `snd_<state>_<first 16 characters of the hash>`, or `snd_<state>_crew<CREW_SOUND_VERSION>`. A new sound is a new id, so it always gets a new channel. Names shown in Android: "Reminders: nearly there" and so on, in one group "Character sounds". Sound use is "notification", never "alarm"; no channel asks to bypass Do Not Disturb.

**When an alarm fires**, in the receiver, without JavaScript:
1. Work out the state with `WidgetModel` for today, including actions not yet applied. No entry for today: no state.
2. `SoundRules.pick`: switch off, no state, or no sound for the state → `reminders`.
3. Quick check: the file is there and its SHA-256 is still the stored hash (at most 2 MB to read). For The Crew: the tone is in the build. No decoding here.
4. Make sure the channel exists, then post.
5. Anything wrong in steps 1 to 4, or Android refusing the channel's sound → post on `reminders`, which plays the phone's default. The notification never depends on its sound.

An earlier notification with the same tag is cancelled first, because its channel may differ.

**The shared header (D-41).** The header is posted after each reminder, on `reminders`, with "only the children alert", so it makes no sound and each reminder keeps its own channel and buttons. Cancelling the header would remove the whole group, so it goes only when no reminder is left:
- after Done, Snooze, Tomorrow or a publish that removes reminders;
- after a swipe, which `DismissReceiver` hears about;
- after a tap on a reminder, which tells nobody: the module looks when the app comes to the front, and again 2 s later.

Android lists a new notification a moment late, so a reminder posted in the last 2 s (0.5 s when the app opens) also keeps the header.

**Reading the file.** The Crew: `android.resource://app.dailybacklog/raw/crew_<name>`, by name, since resource numbers change between builds; a keep rule stops them being removed from the release build. Pack files: `content://app.dailybacklog.sounds/<packId>/<hash>`, served by `SoundProvider`:
- Exported, `grantUriPermissions="true"`, read only. No listing, writing or deleting; it answers only with the title "Character sound" and the file.
- Opens a file only for our own app, the Android system and Android's System UI, checked by caller id. Everyone else is refused.
- The path must be an id and a hash in the exact expected form, inside `packs/`.
- Two packs with the same sound share a channel, and Android keeps the address the channel was made with. So if the named pack no longer has the file, the same hash in another pack is served.
- It needs no temporary permission grant, so it still works after a restart. Passed on the emulator; **VERIFY (P6, owner's phone).**

**Channel upkeep**, after each publish:
- Create channels for the chosen pack's sounds. States without a sound have none.
- A replaced sound's new channel copies importance and vibration from the state's old channel, so a change the owner made in Android's settings is kept, also when the owner turned the old one off. **VERIFY (owner's phone):** that Android accepts the turned-off copy.
- Delete channels no longer used. Android removes a deleted channel's notifications, so one that still has a notification showing waits for a later publish. A state's old channel also waits while its new one could not be made.
- Going back to an earlier sound brings its deleted channel back with the settings it had then. That is Android's rule.
- Switch off: channels stay, so the owner's settings are there when it is switched on again. New notifications use `reminders`.

**Cases**
| Case | Result |
|---|---|
| Silent, vibrate, Do Not Disturb | Android decides, as for any notification |
| Owner picks another sound for a category in Android's settings | Theirs plays. We never override it |
| Owner turns a category off in Android's settings | Notifications in that state do not show. Reminder setup reports it (§6.5) |
| Phone was off | The missed notification uses the state at the moment it is shown. "Missed" means it rings 60 s or more after its time. Of several missed ones, each within 10 s of the one before, only the first makes a sound (the others use Android's "group summary alerts only" setting, and the header is silent) |
| An earlier reminder is still unanswered | The new one plays its own sound (the shared header above) |
| Given up, evening review | The "given up" sound, while a task is open |
| Confirmations | Always `confirmations`: silent |
| Test reminder | Same steps as a real one |

## §14 Flows F-1 to F-12
| Flow | Path through the design | Milestone |
|---|---|---|
| F-1 Add by chat | §12 → Notion → §5.4 → §4 publish → §6, §7 | M3 |
| F-2 Manage by chat | §12 → Notion → §5.3 A and B | M3 |
| F-3 Add and schedule | §9 → §1 `checkWhen`, `dayIsFull` → §4 `add`, `schedule` | M2 |
| F-4 Reminder | §6 plan → §13, sound in §13.6 → §4.4 | M1, M4 |
| F-5 Evening review | §6 `evening:<day>` → link → §9.5 → §4 | M4 |
| F-6 Character | §1 `characterView` → §8 `artFor` → §9.6, §7 | M2 |
| F-7 Pun buttons | §12 approval → §5.2 columns → §2 | M2, M3 |
| F-8 Sync | §5 | M3 |
| F-9 Backup and restore | §10 | M6 |
| F-10 Widget | §7, §13.2 | M1, M5 |
| F-11 Ranking | §1 `compareRank`, §12.2 shared cases | M2 |
| F-12 Packs | §8, §11, §13 pictures and sounds | M2, M6 |

## §15 M1 proof
- **Responsibility:** show on the owner's phone that the risky parts work, using code that stays.
- **Kept for the real app:** all of §13 except pictures; `store_seq`, drain and publisher (§4) with a small version of §3; `plugins/`, `scripts/`.
- **Thrown away in M2:** `src/ui/proof/` (one plain screen: set a reminder at 2, 7 or 60 minutes, choose or replace a sound file, the reminder permissions, log of actions with times), and its service `src/services/proofSetup.ts`. Both are gone. The plain widget layout went in M5 (T-67).
- **The version to test:** the owner's phone tests use the tag `m1-phone`, the last version with the test screen (D-42).

| # | Proof, release build | Pass | If it fails |
|---|---|---|---|
| P1 | App swiped away, airplane mode, press each of the 3 buttons | Effect visible at once; the action is in the app's log when opened | Native effect works but JavaScript does not start: accept, the action is applied later, or start it through WorkManager. Receiver never runs: guide the owner to the battery setting; last resort, buttons that briefly open the app (owner decides) |
| P2 | Reminders at 2, 7 and 60 minutes, phone unplugged and left alone with the screen off. Not forced into deep idle: Android refuses `force-idle` while an alarm-clock reminder is under an hour away | Within 1 minute | Try the other alarm style; then the phone maker's battery setting |
| P3 | Restart with one reminder ahead and one that passes while off | First on time, second once after unlock | Handle the maker's own restart signal; last resort, warn after a restart (owner decides) |
| P4 | Tick and undo on the widget, app closed | Changes at once, row settles after 5 s, action in the log | Tick opens the app and completes the task there (owner decides) |
| P5 | `scripts/build-apk.sh` on the PC, with and without `character-pack/` | Installs with `adb install -r`, and updates over itself | Fix the toolchain; Android Studio's SDK manager as the other route |
| P6 | Custom sound, app swiped away: one reminder with a Crew tone, one with an audio file the owner chose after installing. Repeat the second after a restart, after replacing the file, in silent mode, and with Do Not Disturb on | Each plays its own sound, the replaced one plays the new sound, and silent mode and Do Not Disturb silence both | Crew tone works but the added file does not: keep a copy in the phone's shared Notifications folder, which other apps can see (owner decides). Neither works: silent channel plus playback from a short foreground service (owner decides). Last resort: The Crew's tones or the phone's default only (owner decides) |

P1 to P4 and P6 are the five phone proofs of the HLD; P5 proves the build on the PC. The proof's sound file stays on the owner's phone and is never committed.

**Result on the emulator** (Android 16, 2026-12-25): P1 to P4 and P6 passed, in two runs.
- Run 1 did P2 at 2 and 7 minutes. It found that a second reminder was silent while an earlier one was unanswered; T-87 fixed that (D-41).
- Run 2, with the fix, did P2 at 60 minutes: set at 07:33, due 08:33:00, shown and sounded at 08:33:00 with two earlier reminders unanswered. Three unanswered reminders all sounded. Two reminders missed by over a minute made one sound; the second was muted by its group setting. A swipe, Done and a tap each removed only their own reminder, and the last one took the header with it.

**Only the owner's phone can show:** how the sounds sound, what the maker's battery saver does, a locked phone before its first unlock, and real deep idle. **Result there so far** (Galaxy S24): P1 to P5 passed (P2 at 60 minutes on the owner's word; P5 with signed updates from versionCode 4 to 7). Still open: P6 (T-16).

M2 starts when P1 to P6 pass or have an agreed alternative. Under D-35 the emulator results stand in for the owner's phone so that work can go on; the owner's phone still has to pass before the app is relied on. The developer verification status for the owner's country is checked before P5. The test app uses the final app id and key; uninstall it before installing M2 so no test data remains.

## §16 Tests and shared fixtures
| Level | Covers | Tool |
|---|---|---|
| Domain | Rank, dates, labels, character, reconcile, restore plan, alarm plan, snapshot | Jest, no mocks |
| Services | Actions, drain, publisher, sync, backup with `FakeNotion`, `FakeNative`, `FakeClock` | Jest |
| Store | The real SQL through `NodeSqlDriver`, including two connections writing at once | Jest, `node:sqlite` |
| Screens | Main flows, labels for screen readers | Testing Library |
| Kotlin logic | `AlarmRules`, `ActionRules`, `WidgetModel`, `SoundRules` | JUnit |
| Phone | §15 and one checklist per milestone | By hand with `adb` |

- `tests/fixtures/shared/`: `ranking-cases.json` (§12, M2), `widget-cases.json` (snapshot, actions, time → expected widget), `alarm-ids.json` (both languages give the same ids), `publish-payload.json`, `publish-after-taps.json`, `past-alarms.json`, `recorded-actions.json`, `pack-manifest.json` and `native-answers.json` (what crosses between TypeScript and Kotlin). They are an input of the Kotlin test task, so a changed file runs those tests again.
- Kotlin tests outside `logic/` run on the PC against small stand-ins for Android classes in `src/test/java/android/`. They do not prove Android's own behaviour; the phone proofs do.
- `FakeNotion` keeps rows in memory and can cut edit times to the minute, trash, 404, 429 with `Retry-After`, a 503 *after* saving a create, renamed columns and empty results. Every row of §5.3 has a test.
- No automatic test talks to the real Notion. Fake ids look like `00000000-0000-4000-8000-000000000001`; fake keys are the word `test-key`.
- Pack tests build their pack in code from The Crew or plain shapes in a temporary folder. No `*.pack.json` is ever in the repo.
- Sound tests make plain tones in code, including one too long, one too large and one with random bytes. No audio file other than The Crew's tones is ever in the repo.

## Changes since last milestone
D-36 to D-39 and D-41 were made while the owner was away (D-34) and still wait for the owner's confirmation.

| Milestone | Section | Change | Why | Ref |
|---|---|---|---|---|
| Handover | §0.5, §5, §5.2, §15 | What worked with the real Notion and on the owner's phone | Tried on the phone | T-55, T-96, T-97 |
| Handover | §0.2, §1, §1.1, §1.5, §4.2, §4.5, §5.1, §8.5 to §8.7, §9.6, §11.2, §12.5, §13.1, §13.2, §16 | Text limits, late taps, `read_failed` after Keep and `choose`, pack folders and file names, `crew-eyes.json`, scroll limits, pupils, 2 s play timer, `withDarkTheme`, `SavedPicture`, refused pictures | As built | D-44 to D-47, T-97 |
| M6 | §4.1, §4.4, §5.3, §7.1, §7.2, §7.5, §9.2, §10.1, §10.4 | The widget shows tasks and character also without Notion; Today has a line that leads to the empty-Notion question in Backlog; a restore always asks first, and `needsAsking` is gone | The owner's answers of 28 Dec | D-93 to D-95, T-95 |
| M3 | §5.3, §5.5, §9.2, §10.4 | Keep saves no `ok` and a sync follows; a key nothing uses is deleted; waiting changes are named before the question about another database; a restore says when another sync is running | Small gaps found in the reviews of the sync | T-94 |
| M3 | §9, §9.2 | The Notion row in Settings, the empty-Notion question in Settings and Backlog, `Services.sync` | As built | T-52 |
| M3 | §9.2 | The Connect Notion sheet | As built | T-51 |
| M3 | §0.2, §3.1, §3.3, §4.4, §5.1, §5.3, §5.4, §10.1, §10.5 | The sync is wired and `noNotion.ts` is gone; `TaskStore.view`, `pending`, an answer carries the number shown, limits of a background run, what stops a restore. `connected` stays true | An answer must fit the question the owner saw; `connected` was decided later (D-93) | T-50 |
| M3 | §3.1, §5.1, §5.4, §5.5 | `connect`, `choose`, `disconnect`; what a change of database keeps, and what happens when the old one is gone | No task may be lost with the old database | D-92, T-49 |
| M3 | §3.3, §5.3, §5.4 | Sending as built: `sent_title`, page read before each update, order of unanswered changes; the gap in C is accepted | As built | D-87 to D-89, D-91, T-48 |
| M6, so far | §3.1, §3.3, §5, §5.3 to §5.5 | Reading from Notion as built: `TaskTx.sync`, two marks in `meta`, rows left out, Remove reads again, 60 s for page checks, unreadable records | As built; Remove must not take what the question did not count | T-47 |
| M6, so far | §5.1, §5.5 | State `read_failed` | The owner must see that the latest tasks could not be read | for T-48 to T-52 |
| M6, so far | §13.2 | "Cut off" only for a picture with a see-through background | One without always touches the edges | T-93 |
| M6, so far | §3.3, §5.2 | `base_json` also holds the phone's day and time; no migration | A task keeps its day and time when the owner travels | D-86 |
| M6, so far | §5.3, §5.4 | The open points in C and D are decided: restored tasks are kept and sent when Notion is empty, and get a new page when theirs has moved | A restore matters most when Notion is empty | D-87 |
| M6, so far | §10.1 | The picker guard frees itself, does not cover the folder check, and when `pick()` answers null | As built | T-77 |
| M6, so far | §5.3, §5.4 | Rules for a `full` change in A, B and D; two open points in C and D | A sync must not lose a restored task | T-76, for T-47 and T-48 |
| M6, so far | §0.2, §4.4, §5.4, §10.1, §10.2 | The backup is wired: at app open, on return and in the background task, after the publish; `noNotion.ts`; one guard for all pickers | A slow folder must not delay a reminder; two pickers at once would lose an answer | T-77 |
| M6, so far | §10.1, §10.4, §10.5 | Restore as built: second sync at the yes, matching, safety copies, 3 tries, known limits; `chooseFile` and the ports in `restore.ts` | As built; nothing is written without a copy of what was there | T-76 |
| M6, so far | §8.7, §9.2, §13.1 | A second tap on Play stops the sound, `stop()` answers whether one was playing; the pack editor's 10 s limit | As built | D-84, T-78 |
| M6, so far | §10.1, §10.2, §10.5, §13.1 | `FolderAccess` with `FolderListing`, the format's functions, what a run does with today's file, clean-up counts days with a whole file; any folder that can be listed and written to, through our own Kotlin with a time limit | A half file must not push out a good one; names must be sure before deleting; a folder can hang | T-75, T-92 |
| M6, so far | §8.7, §13.1, §13.2 | Saving a pack, "(2)", its own thread, a WebP kept as it is, one player for Play; an empty pack is not saved | Same pack after saving and importing; no file of the owner is lost | D-82, D-83, T-73 |
| M6, so far | §8, §8.5, §8.7, §9.2 | Errors of the pack service, `PackPickers`, the screen sets the time limit for a save | A folder can hang | T-74 |
| M6, so far | §0.2, §1.5 | `textPacks.ts` and `textBackup.ts` | `text.ts` is near its size limit | T-72 |
| M5 | §1.5, §7.2, §7.5, §13.1, §13.2 | Late once the task's own minute is over; late alarm; the walk says so when names are hidden | Same moment in the app and on the widget, no battery cost | D-81, T-91 |
| M5 | §6.2, §9.1 | "Decide where it goes" for one task; a message over a sheet stands at the top | One task read wrong; the bottom button was covered | T-90 |
| M5 | §7.2, §13.1, §13.2 | The walk and the full list as built; the walk when nothing can be listed; 48 dp rows; TalkBack says whether a task is done | Final widget; a tall widget must not be empty; touch size | D-78, D-79 |
| M5 | §6.1, §9.2, §13.1 | `setHideNamesOnWidget`, `canPin`, the two widget rows in Settings | Add widget shows only where the launcher allows it | D-80, T-69 |
| M5 | §13.2 | Snooze or Tomorrow on a done task says "Already done" | It used to close without a word | D-61, T-68 |
| M4 | §4.4, §4.5 | A publish that never answers; messages with reminders off | Accepted as rare; no false promise | D-72, D-76 |
| M4 | §9.1, §9.2, §9.5 | How a sheet is left, danger colour, 2 s before the "not up to date" strip, Plan's 8 tasks | As built | D-69, D-73, D-75 |
| M4 | §13.1, §13.2, §13.5 | `NoticePictures`, `OldLinkPackage` with the saved-state rule, square pictures and size limits | As built | T-57 |
| M4 | §6, §7.1 | The full plan and the pack's pictures are published | As built | T-58 |
| M3, so far | §5.1, §5.3, §5.5 | `skewMs`, `cancelWaits`, `row` may be null; six columns count beside an unsent change; waits per request; words for Notion | Conflict rules, disconnecting, moved pages | D-71, D-74, D-77 |
| M2, M3 | §0.2, §1 to §4, §8, §9, §11.2, §15 | Real files; three word files; `SoundFiles` gone, `PackReader`, `PackStore` and `PackFiles` new; migration 2; speed test app | As built | D-52, D-70, code |
| Before M4 | §0.5, §6.1, §9.5, §13.5 | A task's reminder link names the task by id; `taskState`; an old link is not used twice | The app has to say "Already done" or "This task is gone" | D-61 |
| Before M4 | §4.1, §4.4, §4.5, §9.5 | `upToDate`, `subscribe` and the publisher's own retry; constructors as in the code | Say that the reminders are behind, and try again | D-62 |
| Before M4 | §6.1, §6.5 | Test reminder, times and switches in `ReminderSetup` | Needed by the M4 screens | D-57 |
| Before M4 | §4.5, §6.2, §13.2 | No snooze from a day called off, in the plan and on the button | Call it a day means quiet | D-60 |
| Before M4 | §7.1, §13.2 | `art[state].file` is the still picture; the picture on a notification | Missing on both sides | D-57 |
| Before M4 | §9.2, §9.5 | "Later" is hidden when empty; the discard question | Owner's decisions | D-58, D-59 |
| M2 | §9.6, §9.7 | Card 65% solid over the character, white text there, orange due text on a solid patch (D-63), `control` outlines | Contrast | D-53, D-54 |
| M1 | §0.2, §0.3, §1, §2, §8, §9 | Real file names; what is built and what comes later | As built | code |
| M1 | §0.4, §13.1 | `react-android` named in the native module; full Kotlin class table; `ERR_BAD_PAYLOAD`, `ERR_SOUND` | `DrainService` extends a React Native class; as built | D-33 |
| M1 | §0.5, §11.2, §13.2 | Allowed and blocked library permissions; the build compares the APK with them | Libraries add permissions | D-27, D-28 |
| M1 | §3.1, §3.3, §3.4 | `TaskStore.setting`; `synchronous=FULL`; transactions hold the write lock from the start; queues are in the SQL driver | Reading is not a change; a power cut must not lose a tap; a late lock fails at once | D-30, D-38 |
| M1 | §4.1, §4.4 | `publishChecked`, what `drain` returns, ports `Logger` and `SoundFiles`, one publish at a time | As built | D-40 |
| M1 | §6.2, §13.2 | Which alarms get the 400 places; past days stay listed; every missed reminder is shown once | A reminder must not disappear at midnight or ring twice | D-39 |
| M1 | §7.1, §7.4, §7.5 | `movedLine` is for a move to that day; only a drawn tick can be undone; a tick draws before it arms | Two fast taps must not leave something the owner did not see | D-36 |
| M1 | §8.7 | 15 s limit and 3 threads for a chosen file; the caller checks the pack size | Another app serves the file and may hang | D-37 |
| M1 | §11.2, §11.5 | `--ignore-scripts`, `--no-install`, `withBuildTools`, permission check, keep rules | As built | code |
| M1 | §13.2, §13.3 | Exceptions of rule 3, buttons on a done task, order after commit, `armed`, `rung`, `rungAt`, widget redraw on a permission change | No second ring; alarms that left the plan can be cancelled | D-31, D-32 |
| M1 | §13.2, §13.5, §13.6 | One group with a silent header, `DismissReceiver`, "missed" in numbers, hash instead of size in the quick check | Android 16 silences a second loose notification | D-41, T-87 |
| M1 | §15, §16 | P2 without forced idle, emulator results, tag `m1-phone`, shared fixtures | Android refuses `force-idle` near an alarm-clock reminder | D-35, D-42 |
| Before M1 | §8.7, §13.6 new; §0, §3, §6, §8, §9.2, §10.1, §11, §13, §14, §15 (P6), §16 | Character sounds. The `summaries` channel is gone; summaries share the reminder channels | Each character has its own sound | D-23 |
