# Architecture (as built): Daily Backlog

> Written from the code at handover. The details are in [LLD.md](LLD.md); `§` numbers point there. What changed from the first design is there too, under "Changes since last milestone". For a guided tour, read [WALKTHROUGH.md](WALKTHROUGH.md).

## 1. What it is

An Android app for one person's tasks. The phone holds a full copy and works offline. Reminders and the widget work with the app closed. Notion is optional: when connected, both sides are kept the same. There is no server of our own.

## 2. System diagram

```mermaid
flowchart TB
  subgraph JS[TypeScript]
    app[app: wiring and triggers]
    ui[ui: screens and sheets]
    services[services: use cases]
    ports[ports: interfaces]
    domain[domain: pure rules]
    adapters[adapters: all input and output]
  end
  subgraph KT[Kotlin module backlog-native]
    door[module: the one door]
    phone[alarms, notify, widget, sounds]
    rules[logic: pure rules]
    ndb[(backlog_native.db)]
  end
  app --> ui & services & adapters
  ui --> services & domain
  services --> ports & domain
  adapters --> ports & domain
  ports --> domain
  adapters --> db[(backlog.db)]
  adapters --> vault[(secure storage)]
  adapters --> folder[(backup folder)]
  adapters -->|HTTPS| notion[Notion]
  adapters -->|JSON text| door
  door --> phone --> rules
  phone --> ndb
```

## 3. Parts and borders

| Part | Path | Does | May use |
|---|---|---|---|
| Domain | `src/domain/` | Order, dates, labels, alarm plan, widget content, sync decisions, backup format, all words | Nothing else. "Now" is a parameter |
| Ports | `src/ports/` | Interfaces only | domain |
| Services | `src/services/` | Task actions, publish, sync, backup, restore, packs | ports, domain |
| Adapters | `src/adapters/` | SQLite, Notion, secure storage, files, the native module, the clock | ports, domain |
| UI | `src/ui/` | Screens. Gets services from `ContainerContext` in `src/ui/services.ts` | services, domain |
| App | `src/app/` | Creates and connects everything in `container.ts`; triggers, headless and background task | all |
| Kotlin module | `modules/backlog-native/` | What must work without JavaScript, plus pictures, sounds, dialogs and folder access | Android only |

- `.dependency-cruiser.cjs` enforces these borders. `scripts/check.sh` runs it. Only `src/adapters/native/` may import the Kotlin module.
- `getContainer` in `src/app/container.ts` builds the parts once. The screens, the headless task and the background task share them.
- In Kotlin, `logic/` has no Android imports, so its tests run on the PC.

## 4. Data stores

| Store | Written by | Holds |
|---|---|---|
| `backlog.db` | TypeScript only, `src/adapters/sqlite/` | Tasks, unsent changes (`outbox`), settings, packs, sync marks (§3.3) |
| `backlog_native.db` | Kotlin only, `store/NativeStore.kt` | Recorded taps, alarms, undo times, the last widget content (§13.3) |
| Secure storage | `src/adapters/secure/secureKeyVault.ts` | The Notion key |
| App's private folder | `src/adapters/files/` and Kotlin | Pack pictures and sounds, safety copies, the log |
| Backup folder | `src/adapters/files/folderAccess.ts`, through Kotlin | One JSON file a day, copies made before a restore |
| Notion database | `src/adapters/notion/notionClient.ts` | The same tasks, in 12 columns (§5.2) |

Neither side opens the other's database. So a tap in Kotlin and a save in TypeScript cannot damage each other.

## 5. From a tap to Notion

```mermaid
sequenceDiagram
  participant U as Screen
  participant A as TaskActions
  participant D as backlog.db
  participant P as Publisher
  participant K as Kotlin
  participant S as SyncService
  participant N as Notion
  U->>A: add, edit, tick, move
  A->>K: read recorded taps, apply them first
  A->>D: one transaction: task + outbox row
  A-->>U: message
  A->>P: publish
  P->>K: alarms, widget content, sounds
  A->>S: 1 s after the last change
  S->>N: send the outbox, read when needed
  S->>D: note what Notion agreed to
  S->>P: publish again
```

Files, in order: `src/services/taskActions.ts` → `drain.ts` → `src/adapters/sqlite/sqliteTaskStore.ts` → `src/services/publisher.ts` → `src/adapters/native/nativeBridge.ts` → `src/app/syncRequests.ts` → `src/services/sync/syncService.ts` → `push.ts` → `src/adapters/notion/notionClient.ts`.

- **Save, publish, sync, always in this order.** A failed publish or sync never undoes the save.
- **A change waits in `outbox`** until Notion confirms it, also over a restart.
- **A change that would make a page reads Notion first.** Other changes are sent first (§5.3 C).
- **Both sides changed:** the later minute wins, and in the same minute the phone wins. `src/domain/sync/reconcile.ts` decides (§5.3 A).
- **A create without an answer** is looked for before it is sent again, so no task is made twice (§5.3 D).
- **One sync at a time:** a lease of 4 minutes in `backlog.db`, in `src/services/sync/lease.ts`.
- **An emptied Notion** never empties the phone without a question. It is asked in Backlog and Settings; on narrow windows a line on Today leads to Backlog (D-94). One rare gap is known and accepted (D-91, §5.3 C).

## 6. Reminders, widget and backup

**Reminders.** `buildAlarmPlan` in `src/domain/alarmPlan.ts` makes the whole plan at every publish. Kotlin stores it, and `AlarmScheduler` gives Android the nearest 50. When one fires, `AlarmReceiver` shows it through `ReminderNotifier` without JavaScript. After a restart, `SystemEventReceiver` sets them again.

**Buttons and widget ticks.** `ActionReceiver` and `TickReceiver` save the tap in `backlog_native.db` first, then change what is on screen. `DrainSignal` then tells the open app, or starts `DrainService`. That runs `runDrainTask` in `src/app/headless.ts`, which applies the tap to `backlog.db`. If Android refuses the start, the tap waits for the next opening or background run.

**Widget.** TypeScript sends finished words and pictures for today and the next 7 days (`src/services/widgetSnapshot.ts`). `WidgetModel` adds taps not applied yet, and `WidgetRenderer` draws.

**Backup.** `Backup.runDaily` in `src/services/backup.ts` writes today's file, reads it back, and keeps the newest 7 whole days. It does nothing until a folder is chosen. A restore syncs first if Notion is connected and always asks before it changes anything, also when no task would be removed (D-95, §10.4). After the yes it syncs again, saves a safety copy, then writes in one transaction.

## 7. When work runs

| Moment | Code | Steps |
|---|---|---|
| App start, and each return | `startDrainTriggers` in `src/app/triggers.ts` | Publish, then sync and backup |
| A tap while the app is in front | `onActionsRecorded` in the same file | Publish, then a sync if a task changed |
| A tap with the app closed | `runDrainTask` | Publish, then that sync, 20 s at most |
| Now and then in the background | `runBackgroundTask` in `src/app/background.ts` | Publish, sync, publish, backup, 5 minutes at most |

The app asks for a background run every 15 minutes. Android decides when, and only with a network connection. Reminders do not depend on it.

## 8. What is secret, and where it lives

| Thing | Where | Never |
|---|---|---|
| Notion key | The phone's secure storage | In a log, a backup file, the repo or an error message |
| Signing key and passwords | Outside the repo; the build reads four `BACKLOG_` values from the user-level Gradle file | In the repo or printed |
| Character packs | `character-pack/` on the build PC (git-ignored), and the app's private folder | In the repo. An APK with packs is never shared |
| Database ID | Settings in `backlog.db`, and the installed copy of the Claude skill | In the repo |
| Titles and notes | `backlog.db`, Notion, backup files | In a log |

- Backup files are plain, readable text with titles, notes and Notion page IDs. Choose the folder with that in mind. Android's own app backup is off (`allowBackup: false` in `app.config.ts`).
- `scripts/check-private.mjs` looks for keys, IDs, packs, sounds and user paths in the repo.

## 9. Main decisions

| Decision | Why | Given up |
|---|---|---|
| Own Kotlin for reminders and widget (D-14) | They work without JavaScript, and a missed reminder still comes | Ready-made packages |
| Two databases, one writer each (§3.4) | No locks between Kotlin and TypeScript | One place for all data |
| Taps are recorded, then applied once (§3.4) | A crash loses or repeats nothing | A simpler direct write |
| One sound channel per sound (D-23, §13.6) | Android applies silent mode and Do Not Disturb itself | A single channel in Android's settings |

## 10. Checks and known limits

- `scripts/check.sh` checks private content, format, lint, types, borders, generated files, tests and Kotlin. Coverage must be 90% for domain and services, 80% overall.
- The automatic tests of the sync use a made-up Notion.
- **With the real Notion**, on 1 January 2027, with version 7 on a Galaxy S24 and made-up tasks, these worked: the first sync; new, edit, done and delete in both directions; a planned reminder from Notion; and a backup restore (removal list, Cancel, Restore). Not tried with the real Notion: a database in Notion's trash, a missing column, and switching databases.
- Some behaviour only the owner's phone can show: the lists are in `docs/phone/`.
- Without Notion the widget still shows the tasks and the character, as decided by the owner (D-93, §4.4).
