# Walkthrough: Daily Backlog

> For someone new to the code. [ARCHITECTURE.md](ARCHITECTURE.md) shows the whole; this shows the way through it. `§` numbers point to [LLD.md](LLD.md).

## 1. Read these first, in this order

1. `src/domain/task.ts`: what a task is.
2. `src/ui/services.ts`: everything a screen may call.
3. `src/services/taskActions.ts`: every change to a task made in the app.
4. `src/services/publisher.ts`: how the phone hears about a change.
5. `src/app/container.ts`: how the parts are put together.
6. `index.ts` and `src/app/triggers.ts`: what starts, and when.
7. `src/services/sync/syncService.ts`: the sync with Notion.
8. `docs/CONVENTIONS.md`: the rules your code must follow.

Then run `npm ci --ignore-scripts` and `bash scripts/check.sh` in Git Bash.

## 2. Follow one task

You tap the plus button, type a title, choose a day and time, and tap Add.

### 2.1 The screen

1. `src/ui/nav/Shell.tsx`: the plus button calls `nav.open({ k: 'add' })`.
2. `src/ui/nav/navReducer.ts` puts the sheet on the stack. `src/ui/sheets/SheetContent.tsx` picks `AddSheet`.
3. `src/ui/sheets/AddSheet.tsx` draws the form. `src/ui/sheets/schedule/useAddForm.ts` holds what you typed.
4. `add` in `useAddForm.ts` calls `actions.add(input)` through `src/ui/hooks/useAction.ts`, which shows the message.

### 2.2 The save

5. `TaskActions.add` in `src/services/taskActions.ts` checks the title and builds the task.
6. `perform` first calls `ActionDrain.drain` (`src/services/drain.ts`), so older taps on a reminder or the widget count first.
7. `SqliteTaskStore.mutate` (`src/adapters/sqlite/sqliteTaskStore.ts`) runs one transaction. `put` saves the task and `enqueue` adds a `create` to the table `outbox`.
8. The store tells its listeners. `src/ui/hooks/useTasks.ts` gives the screens the new list.

The task is now safe. All that follows may fail and is tried again.

### 2.3 The reminder

9. `Publisher.publish` reads the store. `buildAlarmPlan` (`src/domain/alarmPlan.ts`) makes the reminders, and `widgetSnapshot` (`src/services/widgetSnapshot.ts`) the widget's content.
10. `src/adapters/native/nativeBridge.ts` hands both to Kotlin as JSON text.

The Kotlin files below are in `modules/backlog-native/android/src/main/java/app/dailybacklog/nativekit/`.

11. `module/BacklogNativeModule.kt` takes the call. `module/ReminderCommands.kt` runs it.
12. `store/NativeStore.kt` saves the plan. `logic/AlarmRules.kt` decides what is new, kept or dropped.
13. `alarms/AlarmScheduler.kt` gives the alarm to Android, and `widget/WidgetRedraw.kt` draws the widget.
14. At the task's time Android calls `alarms/AlarmReceiver.kt`. `notify/ReminderNotifier.kt` shows the reminder. No JavaScript runs.

### 2.4 Notion

15. After the publish, `ChangeSync.afterChange` (`src/app/syncRequests.ts`) waits 1 second for more changes, then calls `SyncService.syncNow('change')`.
16. Not connected: the sync stops here, and the `create` waits in `outbox`.
17. Connected: `src/services/sync/lease.ts` makes sure only one sync runs.
18. A new task makes a page, so `src/services/sync/pull.ts` reads Notion first. `src/domain/sync/reconcile.ts` decides who wins where both sides changed.
19. `src/services/sync/push.ts` takes the `create` from `outbox`. `src/adapters/notion/notionClient.ts` sends it with `createPage`.
20. `created` in `src/services/sync/pushResults.ts` saves the page's ID and clears the change from `outbox`.
21. The sync publishes once more, as the read may have brought other tasks.

### 2.5 The way back

You tap Done on the reminder with the app closed.

1. `notify/ActionReceiver.kt` saves the tap, closes the reminder and redraws the widget.
2. `module/DrainSignal.kt` starts `module/DrainService.kt`, which runs the task `BacklogDrain` from `index.ts`.
3. `runDrainTask` in `src/app/headless.ts` publishes. The publish drains first, so the tap reaches `backlog.db`.
4. The drain asks for a sync, as in step 15.

## 3. Tests

| Where | What |
|---|---|
| `tests/domain/` | Pure rules, no fakes |
| `tests/services/` | Services with fakes. `tests/services/sync/` is the sync |
| `tests/adapters/` | The real SQL on the PC, the Notion client, files, the native border |
| `tests/app/` | The real container, start and background. `firstUse.test.ts` is a good first read |
| `tests/ui/` | Screens and sheets |
| `tests/native/`, `tests/scripts/` | Android resource files, and the project's scripts |
| `tests/fakes/` | `FakeNotion`, `FakeNative`, `FakeClock` and others, passed in through constructors |
| `tests/fixtures/shared/` | Cases that Jest and Kotlin both read |
| `modules/backlog-native/android/src/test/` | Kotlin tests |

- One file: `npx --no-install jest tests/services/taskActions.test.ts`
- Everything: `bash scripts/check.sh`. The Kotlin step needs the `android` folder and the Android SDK.
- Write the test first, see it fail, then write the code.

## 4. How to extend it

### 4.1 Add a setting

Copy `hideNamesOnWidget`, a switch.

1. `src/domain/settings.ts`: add it to `Settings`.
2. `src/adapters/sqlite/settingsCodec.ts`: give its default and its check. No migration is needed.
3. `src/services/readSettings.ts`: read it.
4. `src/services/reminders.ts`: add a setter, like `setHideNamesOnWidget`. Add its name to `Services` in `src/ui/services.ts`.
5. `src/domain/textReminders.ts`: the words.
6. `src/ui/sheets/settings/SwitchSettingRow.tsx`: a row in `ROWS`. Place it in `ReminderRows.tsx` or `WidgetRows.tsx` beside it.
7. Test it in `tests/ui/sheets/SettingsSheet.test.tsx` and `tests/services/reminders.test.ts`.

**Should it be in the backup?** Then also change `src/domain/backup/format.ts`, `src/services/restore.ts` and `src/services/restoreApply.ts`. Take care: `parseBackup` refuses a file with a missing setting. Let old files pass with a default, or they can no longer be restored.

### 4.2 Add a column

**On the phone only**
1. `src/adapters/sqlite/migrations.ts`: add a new step at the end. Never change an old one.
2. `src/domain/task.ts` and `src/adapters/sqlite/taskRow.ts`: the field, and how it is read and written.
3. `newTask` in `src/services/taskActions.ts`: its first value. The type check names the other places.
4. `src/domain/backup/format.ts`: with the same care for old files as in 4.1.
5. `tests/adapters/sqlite/schema.test.ts` lists every column.

**In Notion too**
1. Do the steps above.
2. `src/domain/sync/mapping.ts`: `RemoteFields`, `COLUMNS`, `readFields`, `toFields` and `toFullFields`.
3. **Convert the saved sync records first.** `src/adapters/sqlite/syncRow.ts` refuses a record without every column, so all old ones would become unreadable at once (§5.5).
4. If Claude should fill it, `skill/backlog/SKILL.md`. Always Part 7 of `docs/phone/notion-and-skill.md`.
5. The owner adds the column in Notion **before** installing the update. Otherwise the sync stops with "missing column".

### 4.3 Add a sound

- **To a pack:** no code. In the app: Settings, Character, choose the pack, Add sound. It must be MP3, M4A, OGG or WAV, under 2 MB and at most 10 seconds.
- **A tone of The Crew:** change the notes in `assets/crew/crew-sounds.json`. Run `node scripts/build-crew-sounds.mjs`. Raise `CREW_SOUND_VERSION` in `logic/SoundRules.kt`, or Android keeps playing the old tone. Use plain tones only.
- **For a new moment:** a sound belongs to one of six states (`CharacterState` in `src/domain/task.ts`). A seventh touches the domain, the packs, the widget and Kotlin. Plan it as a design change.

### 4.4 Other changes

| I want to | Start at | Copy |
|---|---|---|
| Add a sheet | `src/ui/nav/navReducer.ts`, `src/ui/sheets/SheetContent.tsx` | `PlanSheet.tsx` |
| Add a task action | `src/services/taskActions.ts`, `src/ui/services.ts` | `toBacklog` |
| Replace Notion | `src/ports/notion.ts`, then `src/app/container.ts` | `src/adapters/notion/` |
| Change words | The `text` files in `src/domain/` | The line beside it |

## 5. Never do this

- **Never put a pack in the repo.** No `*.pack.json`, and no picture or sound from one. `character-pack/` stays on the owner's PC. Never share an APK that contains a pack.
- **Never test against the real Notion.** Use `FakeNotion`. The fake key is the word `test-key`.
- **Never uninstall the app on the owner's phone.** That deletes its data. Update with `adb install -r`. If the phone refuses, stop and read the message.
- **Never run two builds in one folder.** `scripts/build-apk.sh` deletes and makes `android/` again, and runs `npm ci`. A second build or check would break both.
- **Never write a key, a password, a real ID or a real task's title** to a log, a test or a document.
- **Never change a task past `TaskActions`, the sync or a restore.** The reminders, the widget and Notion would not hear of it.
- **Never let a sound, a picture or the network hold up a reminder.**
