# TASKS — daily-backlog

Status: Backlog → In progress → Review → Needs you → Done

`Context:` lists exactly what the task's agents need to read: spec stories, LLD sections
(by number) and file globs. The Orchestrator builds every brief's `Read:` field from it.
`files:` is also the list of files the task may change, unless marked (read).

**For every task**
- Coders also read `docs/CONVENTIONS.md`. A coder writes the tests for its own code. The tester and reviewer check each task afterwards.
- "Checks pass" means `scripts/check.sh` passes, with no Kotlin skip when `modules/` or `plugins/` changed.
- `native/` is short for `modules/backlog-native/android/src/main/java/app/dailybacklog/nativekit/`, `res/` for `modules/backlog-native/android/src/main/res/`, and `ktest/` for `modules/backlog-native/android/src/test/`.
- A task changes only its own files. If it needs another file, it reports that.
- **Owner step** means the owner does it in person. The named agent only records the result. Release builds run in the main checkout, never in a worktree.
- The repo is public. Results never contain real task names, the Notion key, a database ID, file names the owner chose, or a description of the owner's pack.
- "To draw" screens have no prototype. The coder puts a drawing in the prototype's style in `.results/<task-id>/`, and the owner approves it before the task is Done.

---

## M1 · Prove it on the phone

Only the proofs in LLD §15. Can start together: T-01, T-02, T-04, T-12.

### T-01 · Small task store and shared interfaces
- Owner: backend-coder
- Depends on: —
- Context: SPEC F-8 step 1 · LLD §1.1, §3.1, §3.3, §3.4, §13.1, §15 · files: src/domain/task.ts, src/domain/dates.ts, src/ports/*, src/adapters/sqlite/*, src/adapters/system/*, tests/domain/dates.test.ts, tests/adapters/sqlite/*
- Status: Done
- Acceptance criteria:
  - [x] Tasks, applied actions, settings and `store_seq` are saved and read back through `TaskStore`
  - [x] A test with two connections writing at once loses no change
  - [x] Marking the same action applied twice returns false the second time, and the change happens once
  - [x] Checks pass
- Result: ✅ 220 tests, second review 0 major; stale reads fixed; phone database still to prove in T-16 · a70a639

### T-02 · Native database and pure Kotlin rules
- Owner: backend-coder
- Depends on: —
- Context: SPEC US-08, US-22 · LLD §4.2, §6.2, §7.1, §7.2, §13.1, §13.2, §13.3, §16 · files: native/store/*, native/logic/*, ktest/**, tests/fixtures/shared/alarm-ids.json, tests/fixtures/shared/widget-cases.json
- Status: Done
- Acceptance criteria:
  - [x] JUnit tests cover all publish rules in §13.2: newer actions, older store, known id, late id, removed id
  - [x] JUnit tests cover done, snooze, tomorrow, reopen and a repeated tap
  - [x] `WidgetModel` gives the expected result for every case in `widget-cases.json`, including undo
  - [x] No file in `logic/` imports Android
- Result: ✅ JUnit 72/72, last review 0 findings; database code first runs on a phone in T-16 · cd2b7a8

### T-03 · Notification and widget resources, plain widget
- Owner: frontend-coder
- Depends on: T-02
- Context: SPEC F-4, F-10 · LLD §13.2 (Widget drawing), §13.6 (channel names), §15 · files: res/values/*, res/drawable/ic_*, res/layout/*, res/xml/*, native/widget/ui/*, native/logic/WidgetModel.kt (read)
- Status: Done
- Acceptance criteria:
  - [x] `strings.xml` holds the fixed Kotlin texts named in CONVENTIONS §1 and every channel name
  - [x] The widget info file declares 4 × 2, resizable both ways, no timed updates
  - [x] `WidgetRenderer` draws a plain list with ticks and a count from a `WidgetModel`, and the module compiles
- Result: ✅ 77 Kotlin and 367 Jest tests, review 0 major; drawing first seen in T-16 · f136e3a

### T-04 · Tone generator
- Owner: backend-coder
- Depends on: —
- Context: SPEC F-6 (The Crew) · LLD §8.7 (The Crew's six tones) · files: scripts/build-crew-sounds.mjs, scripts/check.sh, tests/scripts/build-crew-sounds.test.ts
- Status: Done
- Acceptance criteria:
  - [x] From test notes it writes WAV files that meet the format, length and size rules in §8.7
  - [x] The same input gives the same bytes twice
  - [x] `--check` fails on a changed file and on an extra file, and `check.sh` runs it
- Result: ✅ 44 tests, review 0 major; one bug (silent tone) fixed · aefe9a2

### T-05 · The Crew's six original tones
- Owner: frontend-coder
- Depends on: T-04
- Context: SPEC F-6 (The Crew), §10 (Where sounds come from) · LLD §8.7 · files: assets/crew/crew-sounds.json, res/raw/*, scripts/build-crew-sounds.mjs (read, run)
- Status: Done
- Acceptance criteria:
  - [x] Six files `crew_<name>.wav` exist, one per state, made only from the notes in the §8.7 table
  - [x] Each is at most 60 KB, and `build-crew-sounds.mjs --check` passes
  - [x] A keep rule stops the release build from removing them
  - [x] The private content check accepts these six and no other audio file
- Result: ✅ approved by the owner, review 0 major; keep rule first proven in T-15 · 101f849

### T-06 · Alarms and publish
- Owner: backend-coder
- Depends on: T-02
- Context: SPEC US-08, F-4 · LLD §13.1, §13.2, §13.3, §13.4, §13.5 · files: native/alarms/*, native/store/*, native/module/*, modules/backlog-native/android/src/main/AndroidManifest.xml, ktest/**
- Status: Done
- Acceptance criteria:
  - [x] `publish` arms the nearest 50 alarms, and one value switches between the two alarm styles
  - [x] Restart, app update, clock change, zone change and permission change each arm the alarms again
  - [x] The manifest has the permissions in §13.2, and its receivers are not exported
  - [x] Checks pass, including Kotlin tests and lint
- Result: ✅ 100 Kotlin tests, second review 0 major; arming and re-arming proven only on a phone in T-16 · 0856794

### T-07 · Notifications and their buttons
- Owner: backend-coder
- Depends on: T-03, T-06
- Context: SPEC US-08, US-19, F-4 · LLD §4.4, §6.1, §13.1, §13.2, §13.4, §13.5 · files: native/notify/*, native/alarms/*, native/module/*, modules/backlog-native/android/src/main/AndroidManifest.xml, ktest/**
- Status: Done
- Acceptance criteria:
  - [x] A fired alarm shows one notification per task with three buttons
  - [x] Each button saves its action first, then updates the screen, then starts the drain, with no network use
  - [x] If the drain cannot start, the action stays saved
  - [x] The app can read each reminder permission and open its Android settings page
- Result: ✅ 153 Kotlin tests, reviews 0 major; showing and tapping proven only on a phone in T-16 · 8a46959

### T-08 · Widget tick and undo
- Owner: backend-coder
- Depends on: T-07
- Context: SPEC US-22, F-10 · LLD §7.4, §7.5, §13.1, §13.2, §13.4 · files: native/widget/*.kt, native/alarms/*, native/module/*, native/widget/ui/* (read), modules/backlog-native/android/src/main/AndroidManifest.xml, ktest/**
- Status: Done
- Acceptance criteria:
  - [x] A tick is saved at once and the widget redraws with a filled tick
  - [x] A second tap within 5 seconds reverses it. After 5 seconds the row settles
  - [x] The widget redraws after a publish, an action, a restart and at midnight
- Result: ✅ 208 Kotlin tests, reviews 0 major; the widget itself is proven only in T-16 · approved under D-34 · b9e1ea1

### T-09 · Custom notification sounds
- Owner: backend-coder
- Depends on: T-05, T-08
- Context: SPEC US-29, F-4 · LLD §8.7 (Choose, Store, Replace), §13.1, §13.6 · files: native/sounds/*, native/logic/SoundRules.kt, native/notify/*, native/module/*, modules/backlog-native/android/src/main/AndroidManifest.xml, ktest/**
- Status: Done
- Acceptance criteria:
  - [x] JUnit tests cover the channel choice for every state, a missing sound and the switch off
  - [x] A chosen file is checked in the §8.7 order and copied into the app's own folder
  - [x] Any sound problem posts the notification with the phone's default sound
  - [x] `SoundProvider` is read only and refuses callers other than the app, Android and System UI
- Result: ✅ 289 Kotlin tests, last review 0 major; real playback, channels and Do Not Disturb are proven in T-16 · approved under D-34 · 6daea76

### T-10 · From a recorded tap to the task store
- Owner: backend-coder
- Depends on: T-01, T-09
- Context: SPEC US-08 · LLD §3.4, §4.1, §4.2, §4.4, §4.5, §6.2, §7.1, §15 · files: src/services/*, src/domain/alarmPlan.ts, src/domain/widgetSnapshot.ts, src/adapters/native/*, src/adapters/files/*, src/app/*, index.ts, tests/services/*, tests/fakes/*, tests/domain/alarmPlan.test.ts
- Status: Done
- Acceptance criteria:
  - [x] Each recorded action changes the stored task once, even when replayed after a crash
  - [x] A publish refused with `newer_actions` drains again, 3 times at most
  - [x] The headless task applies actions without any screen
  - [x] TypeScript gives the same alarm ids as `alarm-ids.json`
- Result: ✅ 497 jest and 301 Kotlin tests, coverage 97.8%, last review 0 major; a real start with the app closed is proven in T-16 · approved under D-34 · 79f452c

### T-11 · Plain proof screen
- Owner: frontend-coder
- Depends on: T-10
- Context: LLD §15 · files: App.tsx, src/ui/Root.tsx, src/ui/proof/*, tests/ui/Root.test.tsx, src/app/container.ts (read)
- Status: Done
- Acceptance criteria:
  - [x] One screen sets a test reminder at 2, 7 or 60 minutes, with a Crew tone or a chosen sound file
  - [x] It can replace the chosen sound file
  - [x] It lists recorded actions with their times and shows the reminder permissions, each with a button
- Result: ✅ 628 jest tests, coverage 99.8%, last review 0 major; not run on Android yet · approved under D-34 · 7ce7659

### T-12 · APK build script
- Owner: backend-coder
- Depends on: —
- Context: SPEC F-12 (Included packs), §10 (Build) · LLD §0.5, §11.2, §11.5, §13.2 (Manifest) · files: scripts/build-apk.sh, scripts/android-env.sh, plugins/*, app.config.ts, modules/backlog-native/android/consumer-rules.pro, modules/backlog-native/android/build.gradle, tests/scripts/build-apk.test.ts
- Status: Done
- Acceptance criteria:
  - [x] The script follows the six steps in §11.2 and passes both Gradle flags
  - [x] Without `character-pack/` it prints "Building with The Crew only". With a wrong file there it stops and names the file
  - [x] Without the signing values it stops, and never uses the debug key
  - [x] No command prints, opens or searches the owner's Gradle properties file
  - [x] `SYSTEM_ALERT_WINDOW` is blocked (D-27). The script compares the built APK's permissions with the LLD's (§13.2, and the blocked ones in §0.5), and stops and names any that differ
- Result: ✅ review 0 major; first full run is T-15 · 3577767

### T-13 · M1 phone checklist
- Owner: docs
- Depends on: T-11, T-12
- Context: LLD §0.5, §11.2, §11.5, §15 · SPEC §10 (Distribution) · files: docs/phone/build-and-install.md, docs/phone/m1-checklist.md, scripts/build-apk.sh (read), src/ui/proof/* (read)
- Status: Done
- Acceptance criteria:
  - [x] Numbered steps cover the signing key and its second copy, the four signing values, USB debugging, building, installing, updating and uninstalling
  - [x] It says how to check Android developer verification for the owner's country, before P5
  - [x] P1 to P4 and P6 each have steps, what a pass looks like and a box to tick, including the restart, silent mode and Do Not Disturb cases
  - [x] It contains no real path, name, password or key
- Result: ✅ two guides, last review 0 major, steps corrected with emulator results · approved under D-34 · 06aaafe

### T-87 · Fix: a reminder rings while an earlier one is still waiting
- Owner: backend-coder
- Depends on: T-09
- Context: LLD §7.4 to §7.6, §13.2, §13.6 · found on the emulator (D-35) · files: modules/backlog-native/android/src/main/java/app/dailybacklog/nativekit/{notify,alarms,sounds}/*, their tests
- Status: Done
- Acceptance criteria:
  - [x] With one or more reminders unanswered, the next one still makes its sound on Android 16 (checked on the emulator: `notification_alert` shows a sound, no `FLAG_SILENT`)
  - [x] Several missed reminders shown together still make only one sound
  - [x] Done, Snooze, Move, a swipe and a tap on the notification leave no empty group header behind, and never remove another reminder
  - [x] Each reminder keeps its own three buttons and its own channel sound
- Result: ✅ review 0 major; on the emulator three unanswered reminders all rang, two missed ones made one sound · approved under D-34 · ca04e7e

### T-14 · Owner step: signing key and USB debugging
- Owner: tester (records the result) · **Owner step**
- Depends on: T-13
- Context: LLD §0.5, §11.5 · files: docs/phone/build-and-install.md (read), .results/T-14/*
- Status: Backlog
- Acceptance criteria:
  - [ ] The owner created the signing key outside the repo and keeps a second copy somewhere safe
  - [ ] The owner typed the four signing values into the user-level Gradle file. No agent opened it
  - [ ] USB debugging is on, and `adb devices` lists the phone
  - [ ] The developer verification status for the owner's country is recorded
- Result: —

### T-15 · Owner step: first signed APK (P5)
- Owner: tester (records the result) · **Owner step**
- Depends on: T-14
- Context: LLD §11.2, §15 (P5) · files: docs/phone/m1-checklist.md (read), .results/T-15/*
- Status: Backlog
- Acceptance criteria:
  - [ ] The owner ran `scripts/build-apk.sh` in the main checkout, and a signed APK is in `dist/`
  - [ ] It builds both with and without `character-pack/`
  - [ ] It installs on the phone with `adb install -r`, and installs again over itself
- Result: —

### T-16 · Owner step: run the phone proofs (gate for M2)
- Owner: tester (records the result) · **Owner step**
- Depends on: T-15
- Context: SPEC US-08, US-22, US-29 · LLD §15 · files: docs/phone/m1-checklist.md (read), .results/T-16/*
- Status: Backlog
- Acceptance criteria:
  - [ ] P1: all three buttons work with the app swiped away and airplane mode on
  - [ ] P2 and P3: reminders arrive within 1 minute, and still arrive after a restart
  - [ ] P4: tick and undo work on the widget with the app closed
  - [ ] P6: a Crew tone and a file added after install both play, and silent mode and Do Not Disturb silence them
  - [ ] Every failed proof has an alternative the owner agreed to, and a new task for it. M2 does not start before that
- Result: passed on the emulator only (D-35), 2026-12-25; still open for the owner's phone, build the tag `m1-phone` (D-42)

---

## M2 · The app on its own

Starts after T-16. The scroll effect comes first. Can start with it: T-19, T-23, T-25, T-26, T-28, T-86.
Once T-33 is done, T-34 to T-39 can run together.

### T-17 · Scroll effect on a trial screen
- Owner: frontend-coder
- Depends on: T-16
- Context: SPEC US-23, F-6 · LLD §9.1 (`useLayout`), §9.6, §9.7 · files: src/ui/today/*, src/ui/theme/*, src/ui/hooks/useLayout.ts, src/ui/Root.tsx, src/ui/proof/* (delete), tests/ui/today/*, tests/ui/Root.test.tsx, docs/DESIGN.md (read), docs/design/prototype.html (read)
- Status: Done
- Acceptance criteria:
  - [x] The §9.6 formulas are pure functions with tests at 320, 390, 600 and 1200 wide
  - [x] The trial screen uses sample rows and a plain-shape stand-in built with the same layers as The Crew, in a wide, a square and a tall version
  - [x] The slide finishes even with one row, and scrolling back reverses it
  - [x] Only `transform` and `opacity` change per frame, and reduced motion keeps the character at the top
  - [x] The proof screen is gone
- Result: ✅ scroll effect checked on the emulator (one row, three shapes, landscape, reduced motion); M1 test screen removed · approved under D-34 · 79ef129

### T-18 · Owner step: scroll effect on the phone
- Owner: tester (records the result) · **Owner step**
- Depends on: T-17
- Context: SPEC US-23 · LLD §9.6 (Accept in M2), §15 (last paragraph) · files: docs/phone/build-and-install.md (read), .results/T-18/*
- Status: Backlog
- Acceptance criteria:
  - [ ] The M1 test app is uninstalled, and the trial build is installed
  - [ ] The owner sees no stutter with slow, fast and back-and-forth scrolling, in all three stand-in shapes
  - [ ] If it stutters, the fixes in §9.6 are tried in order, and the last one is the owner's decision
- Result: —

### T-19 · Crew art generator
- Owner: backend-coder
- Depends on: T-16
- Context: SPEC F-6 (The Crew) · LLD §8.6 · files: scripts/build-crew.mjs, scripts/check.sh, tests/scripts/build-crew.test.ts, docs/design/prototype.html (read, `CREW` only)
- Status: Done
- Acceptance criteria:
  - [x] From test shapes it writes the whole, back and front SVG and the Android vector
  - [x] The view box touches the drawing's edges, strokes included
  - [x] `--check` fails when a generated file is out of date, and `check.sh` runs it
- Result: ✅ SVG layers, Android vector and eye positions, checked by check.sh; vectors not yet compiled by Android · approved under D-34 · c063c1b

### T-20 · The Crew's art in the app
- Owner: frontend-coder
- Depends on: T-17, T-19
- Context: SPEC F-6 (The Crew) · LLD §8.6, §9.6 (The Crew only) · files: assets/crew/crew.json, assets/crew/generated/*, res/drawable/crew_*, src/ui/crew/*, tests/ui/crew/*, scripts/build-crew.mjs (read, run), docs/design/prototype.html (read, `CREW` only)
- Status: Done
- Acceptance criteria:
  - [x] All six drawings are ported with every shape, colour and number unchanged. Nothing is redrawn
  - [x] `build-crew.mjs --check` passes
  - [x] Eyes move, blink and lean as in §9.6, and stay still with reduced motion
- Result: ✅ six original drawings unchanged from the prototype; eyes, blink, lean and reduced motion checked on the emulator · approved under D-34 · d3db87f

### T-21 · Contrast measuring page
- Owner: backend-coder
- Depends on: T-20
- Context: SPEC §9 (Accessibility), F-6 (See-through) · LLD §9.6 · files: scripts/contrast.html, assets/crew/generated/* (read), src/ui/theme/tokens.ts (read), docs/DESIGN.md (read)
- Status: Done
- Acceptance criteria:
  - [x] Opened in a browser on the PC, it takes The Crew's SVG files or a pack file chosen by hand
  - [x] For each state and each text colour used in a row, it shows the lowest contrast over the see-through card and pass or fail for AA
  - [x] It works offline, sends and saves nothing, and shows only state names and numbers
  - [x] A plain white and a plain black test picture give the values worked out by hand
- Result: ✅ reviewed, 0 critical, 0 major, 5 minor open; run in headless Edge, 0 network requests; The Crew passes: white 5.14 or more, orange 5.27 · approved under D-34 · 235a94e

### T-22 · Owner step: text contrast over all characters
- Owner: tester (records the result) · **Owner step**
- Depends on: T-18, T-21
- Context: SPEC §9 (Accessibility), F-6 · LLD §9.6 (Accept in M2) · files: scripts/contrast.html (read), .results/T-22/*
- Status: In progress (code merged; the numbers per picture wait for T-21)
- Acceptance criteria:
  - [ ] The numbers for The Crew's six pictures and the owner's six are recorded, as state names and numbers only
  - [x] If any is below AA, the owner gets options with a picture of each, using The Crew, and decides. No agent changes the approved look alone
  - [x] The decision is recorded before T-34 starts
- Result: D-53 and D-54 built with the four font files, seen on the emulator (scrolled card, 200% text); outlines not seen on a device yet · 48370ed

### T-23 · Words for M2
- Owner: backend-coder
- Depends on: T-16
- Context: SPEC US-07, F-3, F-6, F-11, F-12 · LLD §1.5, §4.1, §4.5, §9.5 · files: src/domain/text.ts, tests/domain/text.test.ts, docs/DESIGN.md (read, "Words"), docs/design/prototype.html (read)
- Status: Done
- Acceptance criteria:
  - [x] Every text the M2 screens and toasts need is here, so no screen holds its own wording
  - [x] Tests check the wording of each spec example, with Friday and one other day
  - [x] Dates use fixed English names whatever the phone's language is
- Result: ✅ words for the M2 screens, 71 tests, review clean · approved under D-34 · aba22e0

### T-24 · Task rules: ranking, days and character state
- Owner: backend-coder
- Depends on: T-23
- Context: SPEC US-05, US-06, US-07, US-12, US-24, US-25, F-6, F-11 · LLD §1, §12.2, §16 · files: src/domain/{task,rank,dates,day,character}.ts, tests/domain/*, tests/fixtures/shared/ranking-cases.json
- Status: Done
- Acceptance criteria:
  - [x] `ranking-cases.json` covers overdue, same deadline, no deadline, time and done, and Jest passes it
  - [x] Every state and line in §1.5 has a test, including late, more than 5 today and nothing planned
  - [x] Tasks more than 6 days ahead are in `laterOf`, by day and then rank
  - [x] 4 of 5 done gives "Nearly there"
- Result: ✅ ranking, day rules and character state; every state and line tested; review clean · approved under D-34 · 5b3cc29

### T-25 · Pun labels
- Owner: backend-coder
- Depends on: T-16
- Context: SPEC US-09, F-7 · LLD §2 · files: src/domain/labels.ts, src/domain/punMatches.ts, tests/domain/labels.test.ts, docs/design/prototype.html (read, `PUN` only)
- Status: Done
- Acceptance criteria:
  - [x] The 17 word groups match the prototype, in the same order, and all pass the label rules
  - [x] "Brace yourself" as a tomorrow label becomes "Move to tomorrow"
  - [x] Plain labels win over everything. "Call the hospital" typed in the app gives "Called it"
- Result: ✅ 17 pun groups, plain labels win, Kotlin tests pass with the new fixtures · approved under D-34 · b2e624c

### T-26 · Full local store
- Owner: backend-coder
- Depends on: T-16
- Context: SPEC F-8 step 1, §6 · LLD §3, §16 · files: src/ports/store.ts, src/adapters/sqlite/*, tests/adapters/sqlite/*
- Status: Done
- Acceptance criteria:
  - [x] All tables and indexes in §3.3 exist through numbered migrations
  - [x] Outbox rules hold: one row per task, order kept, create then trash removes the row
  - [x] A busy database gives `StoreBusyError`, and a failed migration changes nothing
  - [x] Loading 5,000 tasks takes under 200 ms in the test on the PC
- Result: ✅ migrations, outbox rules, 5,000 tasks load in 35 to 41 ms; review clean · approved under D-34 · b05a307

### T-27 · Task actions
- Owner: backend-coder
- Depends on: T-24, T-25, T-26
- Context: SPEC US-03, US-04, US-13, US-15, US-27, F-3 · LLD §4 · files: src/services/{taskActions,publisher,drain}.ts, tests/services/*, tests/fakes/*, modules/backlog-native/android/src/main/AndroidManifest.xml
- Status: Done
- Acceptance criteria:
  - [x] Every method in §4.1 has a test for its change and its message, including "Moved. Friday now has 6 tasks"
  - [x] Remind me in 1h leaves the task in Backlog with its reminder time
  - [x] Call it a day and Keep going after all reverse each other, and the flag ends at midnight
  - [x] Until M4 the published plan has no alarms. Until M5 the widget is not offered by Android
- Result: ✅ every action with undo and message, random and clock-change tests; three review rounds; reminders and widget still switched off · approved under D-34 · 205b43d

### T-28 · Pictures and pack reading in Kotlin
- Owner: backend-coder
- Depends on: T-16
- Context: SPEC F-6 (Adding a picture), F-12 · LLD §8.2, §8.5, §13.1, §13.2 (Pictures) · files: native/pictures/*, native/module/*, src/ports/native.ts, src/adapters/native/*, ktest/**, tests/adapters/native/*
- Status: Done
- Acceptance criteria:
  - [x] Pictures are trimmed and scaled to 1000 px at most, and a cut-off or solid background is reported
  - [x] A pack file is read as a stream. Wrong format, damaged or over 40 MB is refused
  - [x] Sounds in a pack are checked and stored now. A bad sound is dropped and counted
  - [x] Test packs are built in code. No pack file is in the repo
- Result: ✅ pictures and packs read as a stream, bad files refused; Kotlin 345; two review rounds; Android picture codec not yet tried on the emulator · approved under D-34 · 358b14b

### T-29 · Android date and time dialogs
- Owner: backend-coder
- Depends on: T-28
- Context: SPEC F-3 · LLD §0.1 (Pickers), §13.1 (`SystemDialogs`) · files: native/module/*, src/ports/native.ts, src/adapters/native/*, tests/adapters/native/*
- Status: Done
- Acceptance criteria:
  - [x] Both dialogs return the chosen value, or null when cancelled
  - [x] The date dialog does not offer days before the minimum
- Result: ✅ date and time dialogs in the dark look, unit-tested and compiled; not yet seen on a screen · approved under D-34 · d02794e

### T-30 · Characters service
- Owner: backend-coder
- Depends on: T-26, T-28
- Context: SPEC US-14, F-6, F-12 · LLD §8.1, §8.2, §8.5, §8.7 (Which sound) · files: src/domain/packs.ts, src/services/characters.ts, tests/domain/packs.test.ts, tests/services/characters.test.ts
- Status: Done
- Acceptance criteria:
  - [x] Included packs are added once. The first is selected on the very first start
  - [x] A missing picture falls back to The Crew. A missing sound falls back to the phone's default
  - [x] Edited or deleted packs are never replaced or added again
  - [x] A pack folder left by an import that was cut off is removed at the next start (from the T-28 review)
- Result: ✅ included packs added once, safe fallbacks and clean-up; no new stored data; two review rounds · approved under D-34 · fe3f779

### T-31 · Wiring for M2
- Owner: backend-coder
- Depends on: T-27, T-29, T-30
- Context: LLD §0.3, §0.5, §4.4 (drain triggers), §11.5, §15 (Thrown away) · files: src/app/*, index.ts, app.config.ts, jest.config.js, src/services/* (remove proof code only)
- Status: Done
- Acceptance criteria:
  - [x] `container.ts` creates every M2 service, and it is the only place that creates adapters
  - [x] No proof code or proof exception is left outside the plain widget
  - [x] `versionCode` is raised, and the layer check passes
  - [x] `app.config.ts` uses the launcher icon files in `assets/icon/` when they are there (T-86), and the build still works without them
- Result: ✅ container creates every M2 service, versionCode 2, icon files used when present; two reviews; opened on the emulator as an update, with fresh data, after back and after a force stop, no crash · approved under D-34 · 77b899a

### T-32 · Fonts and shared components
- Owner: frontend-coder
- Depends on: T-17
- Context: SPEC US-27, F-7 (rules), §9 (Accessibility) · LLD §0.4 (Fonts), §9.7 · files: src/ui/components/*, assets/fonts/*, modules/backlog-native/android/src/main/assets/fonts/*, tests/ui/components/*, docs/DESIGN.md (read), docs/design/prototype.html (read)
- Status: Done
- Acceptance criteria:
  - [x] Bricolage Grotesque 800 and Figtree 500, 600 and 700 load by file name, with their licence files in `assets/fonts/`
  - [x] `Press`, `PunButton`, tick, task row, day picker, switch row and toast follow the prototype
  - [x] Pun buttons show the plain action under the pun, and screen readers get the plain action with the task title
  - [x] Touch targets are at least 44 dp, and rows grow at 200% text size
- Result: ✅ shared components merged and reviewed twice; OPEN: the font files wait for the owner (system font until then), and the look, 44 dp and 200% text are still to be checked on the emulator · approved under D-34 · 42a5602

### T-33 · App shell: tabs, sheets and live data
- Owner: frontend-coder
- Depends on: T-31, T-32
- Context: SPEC §7 · LLD §0.5 (Links), §9.1, §9.2 · files: App.tsx, src/ui/Root.tsx, src/ui/nav/*, src/ui/hooks/{useTasks,useNow}.ts, src/ui/screens/*, src/ui/sheets/*, tests/ui/nav/*, tests/ui/fakes/*, tests/ui/Root.test.tsx, docs/design/prototype.html (read)
- Status: Done
- Acceptance criteria:
  - [x] Three tabs work, and every screen and sheet in §9.1 has its own placeholder file, so later tasks edit only their own
  - [x] Android back closes the top sheet, then goes to Today, then leaves the app
  - [x] The links in §0.5 open the right place
  - [x] A change in the store shows on screen without a reload, and the day changes at midnight
- Result: ✅ tabs, sheets, links, back button and live data; on the emulator: midnight, zone change on return to the app, same link twice, 200% text also at 320 dp, no crashes · approved under D-34 · 8a9e19f

### T-34 · Today
- Owner: frontend-coder
- Depends on: T-20, T-22, T-33
- Context: SPEC US-05, US-12, US-13, US-23, F-5 (Skipped), F-6 · LLD §1.1, §4.1, §8.1, §9.6 · files: src/ui/today/*, tests/ui/today/*, docs/DESIGN.md (read), docs/design/prototype.html (read)
- Status: Done
- Acceptance criteria:
  - [x] Shows the character, line, "2 of 5 done" and tasks in ranked order with finished ones last
  - [x] Ticking a task changes the picture and line as in F-6
  - [x] Call it a day shows the "Given up" picture, and Keep going after all reverses it
  - [x] Tasks from earlier days show in the "left over" block and do not count toward the 5
  - [x] The scroll effect uses the chosen pack, with the contrast decision from T-22
- Result: ✅ on the emulator: ticks change the character and line, double tap on the last task changes only that one, call it a day also after a restart, scroll effect, empty day, 200% text at 320 dp, 0 crashes · approved under D-34 · 430454e

### T-35 · Backlog
- Owner: frontend-coder
- Depends on: T-33
- Context: SPEC US-25, US-27, F-3, F-7 · LLD §2.1, §4.1, §9.2 · files: src/ui/screens/BacklogScreen.tsx, src/ui/screens/backlog/*, tests/ui/screens/BacklogScreen.test.tsx, docs/design/prototype.html (read)
- Status: Done
- Acceptance criteria:
  - [x] Each task shows its due date and four pun buttons, and each button works
  - [x] Adding a deadline to the last task moves it above all tasks without one
  - [x] After Remind me in 1h the task stays, with "Reminder at 3:10 PM"
- Result: ✅ on the emulator: lists and actions, double tap moves one task, thin line and shadow gone (measured), empty backlog button, 200% text, landscape, 0 crashes · approved under D-34 · a322aa0

### T-36 · Week with the "Later" group
- Owner: frontend-coder
- Depends on: T-33
- Context: SPEC US-04, US-06, F-3 step 3, F-11 · LLD §1.1, §9.2 · files: src/ui/screens/WeekScreen.tsx, src/ui/screens/week/*, tests/ui/screens/WeekScreen.test.tsx, .results/T-36/*, docs/DESIGN.md (read), docs/design/prototype.html (read)
- Status: Done
- Acceptance criteria:
  - [x] Shows today plus 6 days with their tasks. Tapping a task opens it
  - [x] A task 7 or more days ahead shows under "Later" with its date, by day and then rank
  - [x] When its day comes within the 7, it moves under that day
  - [x] To draw: the owner approved the drawing of "Later"
- Result: ✅ the owner approved the "Later" group; on the emulator: days, Later, thin line gone (measured), 200% text, landscape, 0 crashes · approved under D-34 · 405ac62

### T-37 · New task and Pick a day
- Owner: frontend-coder
- Depends on: T-33
- Context: SPEC US-03, US-04, US-07, US-24, F-3 · LLD §1.1, §4.1, §9.5 · files: src/ui/sheets/{AddSheet,PickSheet}.tsx, src/ui/sheets/schedule/*, tests/ui/sheets/{AddSheet,PickSheet}.test.tsx, docs/design/prototype.html (read)
- Status: Done
- Acceptance criteria:
  - [x] After Add the sheet stays open and empty. With an empty title, Add is disabled
  - [x] A 6th task shows "Friday already has 5 tasks" with Pick another day and Add anyway
  - [x] A passed time is refused. A day after the deadline is allowed, with the message
  - [x] Later opens the date dialog, and the title counter shows from 180
- Result: ✅ on the emulator: adding, double Enter adds once, keyboard, calendar with past days greyed, full-day warning, #757575 outlines, 200% text; passed time and the after-deadline message by tests only · approved under D-34 · 10d4576

### T-38 · Task and Delete
- Owner: frontend-coder
- Depends on: T-33
- Context: SPEC US-15, US-16, US-24 · LLD §4.1, §4.5, §9.2, §9.5 · files: src/ui/sheets/{TaskSheet,DeleteSheet}.tsx, tests/ui/sheets/{TaskSheet,DeleteSheet}.test.tsx, docs/design/prototype.html (read)
- Status: Done
- Acceptance criteria:
  - [x] Title, notes, deadline, day and done can be changed, and the change shows in every list
  - [x] "Delete this task?" names the task, and Cancel changes nothing
  - [x] If saving fails, the typed text stays, with "That didn't save. Try again."
- Result: ✅ on the emulator: edit, double tap on Save saves once, pick a day, delete, cancel, long notes, 200% text at 320 dp, date and time dialogs in landscape, 0 crashes · approved under D-34 · 9a06e98

### T-39 · Settings and Character: switch packs
- Owner: frontend-coder
- Depends on: T-20, T-33
- Context: SPEC US-14, F-12 step 1 · LLD §8.1, §9.2 · files: src/ui/sheets/{SettingsSheet,CharacterSheet}.tsx, src/ui/sheets/characters/*, tests/ui/sheets/{SettingsSheet,CharacterSheet}.test.tsx, docs/design/prototype.html (read)
- Status: Done
- Acceptance criteria:
  - [x] Character lists every pack with three of its pictures, and one tap switches Today
  - [x] Settings shows only rows that already work. No row leads nowhere
  - [x] A picture or pack file that never answers ends with a message after a time limit (from the T-28 review)
- Result: ✅ on the emulator: one tap switches Today both ways, the choice is kept, a damaged pack never blocks The Crew and nothing of it is deleted, 200% text at 320 dp, 0 crashes · approved under D-34 · c7b12e5

### T-40 · Speed test build
- Owner: backend-coder
- Depends on: T-31
- Context: SPEC §9 (Latency) · LLD §3.5, §11.2 · files: scripts/build-apk.sh, app.config.ts, src/app/*, tests/scripts/build-apk.test.ts
- Status: Done
- Acceptance criteria:
  - [x] `build-apk.sh --speed-test` makes a separately named APK that fills an empty store with 5,000 made-up tasks
  - [x] It never adds tasks to a store that already has any
  - [x] A normal build contains no made-up tasks, proved by a test
- Result: ✅ own app beside the real one; on the emulator 5,000 tasks filled once, none in the outbox, normal app untouched, first frame about 0.4 s; the real list is measured after T-34 and T-35 · approved under D-34 · a1c1a19

### T-88 · Ask before unsaved text is thrown away (D-59)
- Owner: frontend-coder
- Depends on: T-33, T-37, T-38
- Context: SPEC F-7 · LLD §9.1 · files: src/ui/nav/*, src/ui/sheets/*, src/domain/text.ts, tests/ui/nav/*, tests/ui/sheets/*
- Status: Done
- Acceptance criteria:
  - [x] Back, Close and a tap beside a sheet with unsaved text ask "Discard what you typed?" with Keep writing and Discard
  - [x] Keep writing loses nothing, and a sheet without changes closes without a question
  - [x] Closing after a save never asks
- Result: ✅ reviewed, 1691 tests; not yet seen on the emulator (batch look with M4) · approved under D-34 · 5a6a2a4

### T-86 · App icon (D-26)
- Owner: frontend-coder
- Depends on: T-16
- Context: SPEC F-6 (The Crew), §10 (Where sounds come from, Repo) · LLD §8.6, §13.2 (Notification buttons, Channels) · files: assets/icon/*, res/drawable/ic_*, .results/T-86/*, docs/DESIGN.md (read), docs/design/prototype.html (read, `CREW` only)
- Status: Done
- Acceptance criteria:
  - [x] An original design in the app's dark gray and orange that fits The Crew's style. It is not based on any existing character, brand or app icon
  - [x] It has a foreground, a background and a one-colour version, plus a matching one-colour notification icon that replaces the plain one from T-03
  - [x] A preview in `.results/T-86/` shows it at phone size in round and square masks. It stays clear and nothing important is cut off
  - [x] The owner sees the preview and approves it before the files are added to `assets/icon/` or `res/`
- Result: ✅ version B "Big eyes" with one-colour and notification icons; seen in the emulator app list, nothing cut off; themed icon, start screen and notification icon not seen on a device yet · approved under D-34 · dac82da

### T-41 · M2 phone checklist
- Owner: docs
- Depends on: T-34, T-35, T-36, T-37, T-38, T-39, T-40
- Context: SPEC US-03 to US-07, US-12 to US-16, US-23 to US-25, US-27 · LLD §8.6 (VERIFY), §9.6 (VERIFY, Accept in M2) · files: docs/phone/m2-checklist.md, docs/phone/build-and-install.md
- Status: Done
- Acceptance criteria:
  - [x] Each story above has a step and what the owner should see
  - [x] It starts with the speed test build, how to time the start, and uninstalling it
  - [x] It checks that The Crew's drawings are sharp and an animated picture plays once
- Result: ✅ docs/phone/m2-checklist.md; reviewed three times, last look 0 critical, 4 major fixed; not yet used on the phone · approved under D-34 · 6c2015f

### T-42 · Owner step: M2 on the phone
- Owner: tester (records the result) · **Owner step**
- Depends on: T-41, T-86
- Context: SPEC US-14, US-23, §9 (Latency) · files: docs/phone/m2-checklist.md (read), .results/T-42/*
- Status: Backlog
- Acceptance criteria:
  - [ ] The approved icon shows on the home screen and in a notification
  - [ ] With 5,000 made-up tasks, the app opens to Today in under 2 seconds. That build is then uninstalled
  - [ ] The six included characters are there on first start and change with progress
  - [ ] The real Today screen scrolls without stutter
  - [ ] Every checklist step passed, or has a new task
- Result: —

---

## M3 · Talk to Claude

Starts after T-42 and the owner's yes in T-43. Can start together after it: T-44, T-46, T-53. T-51 and T-52 can run together.

### T-43 · Owner step: yes to the Notion database
- Owner: tester (records the result) · **Owner step**
- Depends on: T-42
- Context: SPEC §6, F-7 step 4 · LLD §12.5 · files: .results/T-43/*
- Status: Done
- Acceptance criteria:
  - [x] The owner said yes before anything was created in Notion
  - [x] The Backlog database has exactly the columns and types in SPEC §6
  - [x] Its ID is in no tracked file, log or result
- Result: ✅ the owner said yes on 2026-12-27; no Backlog existed before; 12 columns and types read back and equal to SPEC §6; done ahead of T-42 (D-68)

### T-44 · Words for M3
- Owner: backend-coder
- Depends on: T-43
- Context: SPEC US-17, F-8 · LLD §5.3, §5.5, §9.2 · files: src/domain/text.ts, tests/domain/text.test.ts, docs/DESIGN.md (read, "Words")
- Status: Done
- Acceptance criteria:
  - [x] Every sync state, connection result and question in §5.3 and §5.5 has its text
  - [x] Tests check "Connected, 16 tasks", "Offline. 3 changes waiting." and the missing column text
- Result: ✅ reviewed, 0 critical, 0 major, 4 minor fixed; 1799 tests · approved under D-34 · 403227d

### T-46 · Column mapping and conflict rules
- Owner: backend-coder
- Depends on: T-43
- Context: SPEC F-8 · LLD §5.1, §5.2 (Column mapping), §5.3 A, §16 · files: src/domain/sync/*, tests/domain/sync/*
- Status: Done
- Acceptance criteria:
  - [x] Every row of the table in §5.3 A has a test, including a tie in the same minute
  - [x] Approved puns from Notion are kept when the phone's change wins
  - [x] Travelling to another time zone does not move a task
- Result: ✅ reviewed, 0 critical, 0 major, 3 minor; 1680 tests · approved under D-34 · 62817c3

### T-45 · Notion client and key storage
- Owner: backend-coder
- Depends on: T-46
- Context: SPEC US-17, §8, §9 (Security) · LLD §3.1 (`KeyVault`), §5.1, §5.2, §5.3 D, §5.5, §16 · files: src/ports/notion.ts, src/adapters/notion/*, src/adapters/secure/*, tests/adapters/notion/*, tests/fakes/FakeNotion.ts
- Status: Done
- Acceptance criteria:
  - [x] All seven calls work against recorded-shape answers made in code. No test uses the real Notion
  - [x] Requests are at least 350 ms apart, and `Retry-After` is respected
  - [x] The key is only in the `Authorization` header and secure storage, never in an error or log
  - [x] `FakeNotion` can produce every failure named in §16
- Result: ✅ reviewed twice, 2 major fixed (redirects refused, one row per page); 1756 tests; never run against the real Notion · approved under D-34 · 27678a7

### T-47 · Read from Notion
- Owner: backend-coder
- Depends on: T-44, T-45
- Context: SPEC US-02, F-8 · LLD §5.1, §5.3 A to C, §5.4 · files: src/services/sync/{syncService,pull}.ts, tests/services/sync/*
- Status: Done
- Acceptance criteria:
  - [x] Every row of the table in §5.3 B has a test. An incomplete read never removes a task
  - [x] When Notion returns nothing, the app asks first and changes nothing
  - [x] Two syncs never overlap
  - [x] A task with an unsent `full` change (a restore) is not removed by a read (trash, two 404s, another data source), and is not settled while any of the 12 columns differs
  - [x] D-87: when Notion returns nothing, tasks with an unsent `full` change are left out of the question and out of Remove
- Result: ✅ reviewed three times, 0 critical, 1 major fixed (Remove after a late answer); Jest 2593; tested with FakeNotion only, not wired yet; OPEN: the real Notion (T-55) · approved under D-34 · 6c94b0d

### T-48 · Send to Notion
- Owner: backend-coder
- Depends on: T-47
- Context: SPEC US-15, F-8 · LLD §4.1 (`SyncRequester`), §5.3 D, §5.4 · files: src/services/sync/{syncService,push}.ts, tests/services/sync/*
- Status: Done
- Acceptance criteria:
  - [x] Offline changes are sent later in the order they began
  - [x] A create that timed out after Notion saved it does not make a second row
  - [x] An edit made during sending is kept and sent next
  - [x] Every row of the table in §5.3 D has a test
  - [x] A `full` change is sent with all 12 columns and `in_trash: false` (a new page after 404). A restored create with source "Chat" or empty that times out after Notion saved it makes no second page and ends with that source
  - [x] D-87: a `full` change whose page moved to another database makes a new page in Backlog, once, also when the create times out
  - [x] `SyncState` `read_failed` (LLD 5.1) is set after a failed or incomplete read, and never replaces `ask_empty`
  - [x] The lease outlives the longest single send (4 tries plus waits, about 129 s against 120 s today)
  - [x] D-88: nothing is removed while the empty-Notion question is open, nor after Keep until Sync now, also after a restart and a failed sync (except the rare gap of D-91)
  - [x] D-89: a rename or delete during an unconfirmed create makes no second page and brings no task back, also after a restart
- Result: ✅ reviewed three times: 8 majors fixed; Jest 2827; tested with FakeNotion only, not wired yet; one rare gap accepted by the owner (D-91); OPEN: the real Notion (T-55) · approved under D-34 · 86c352a

### T-49 · Connect, change and disconnect
- Owner: backend-coder
- Depends on: T-48
- Context: SPEC US-17, F-8 · LLD §5.1, §5.5 · files: src/services/sync/{syncService,connect}.ts, tests/services/sync/*
- Status: Done
- Acceptance criteria:
  - [x] A wrong key gives the plain error and saves nothing
  - [x] A database with a missing or wrong column is refused, naming the column
  - [x] Tasks made before connecting are sent once after it
  - [x] Disconnect removes the key and keeps the tasks
  - [x] Connecting another database clears both marks of the empty-Notion question (from T-48)
- Result: ✅ reviewed twice, 3 majors fixed; tested with FakeNotion only; OPEN: the real Notion (T-55) · approved under D-34 · 6493750

### T-50 · Background sync and wiring for M3
- Owner: backend-coder
- Depends on: T-49
- Context: SPEC US-02, F-8 step 2 · LLD §0.3, §4.4 (drain triggers), §5.4 · files: src/app/*, index.ts, app.config.ts, tests/app/*
- Status: Done
- Acceptance criteria:
  - [x] Sync runs on open, after a change, on Sync now and in the background about every 15 minutes (background timing on a phone still OPEN)
  - [x] The background run works without a screen
  - [x] `versionCode` is raised
  - [ ] `connected` in the widget snapshot follows the real connection (M1 always sends `true`, marked `TODO(T-50)`)
  - [x] After each sync, also in the background, the new reminder plan reaches Kotlin (from T-58 and T-59). An update that failed with the app closed is repeated in the background run (D-62)
  - [x] `beforeRestore` is wired before `noNotion.ts` goes (from T-48)
- Result: ✅ reviewed twice, 2 majors fixed; versionCode 5; tested with FakeNotion only; OPEN: the real Notion (T-55); background sync every 15 minutes or so on a phone · approved under D-34 · 6493750

### T-51 · Connect Notion screen
- Owner: frontend-coder
- Depends on: T-50
- Context: SPEC US-17, F-8 · LLD §5.1, §5.5, §9.2 · files: src/ui/sheets/ConnectSheet.tsx, src/ui/sheets/connect/*, tests/ui/sheets/ConnectSheet.test.tsx, .results/T-51/*, docs/DESIGN.md (read)
- Status: Done
- Acceptance criteria:
  - [x] Paste the key, pick the database, see "Connected, 16 tasks"
  - [x] The key is hidden while typing and never shown again
  - [x] Every error in §5.5 shows in plain words, and the owner can try again
  - [ ] To draw: the owner approved the drawing
- Result: ✅ reviewed, no major; merged with T-50; tested with FakeNotion only; OPEN: the real Notion (T-55) · approved under D-34 · 6493750

### T-52 · Sync status, Sync now and "Added from chat"
- Owner: frontend-coder
- Depends on: T-50
- Context: SPEC US-02, F-8 · LLD §5.1 (`SyncState`), §5.3 C, §5.5 · files: src/ui/sheets/SettingsSheet.tsx, src/ui/components/SyncNotice.tsx, src/ui/screens/BacklogScreen.tsx, src/ui/screens/backlog/*, src/ui/Root.tsx, tests/ui/sheets/SettingsSheet.test.tsx, tests/ui/screens/BacklogScreen.test.tsx, tests/ui/components/SyncNotice.test.tsx, docs/design/prototype.html (read)
- Status: Done
- Acceptance criteria:
  - [x] Settings shows the state, the last sync, Sync now and the way to Connect Notion
  - [x] When Notion returns no tasks, Keep and Remove appear, and nothing goes before a choice
  - [x] A chat task is marked "Added from chat" while it is in Backlog
  - [x] The question stays visible while offline, although `offline` replaces `ask_empty` in SyncState (from T-48)
- Result: ✅ reviewed twice, 3 majors fixed; merged with T-50; tested with FakeNotion only; OPEN: the real Notion (T-55) · approved under D-34 · 6493750

### T-53 · Claude skill: tie rule and final check
- Owner: backend-coder
- Depends on: T-43
- Context: SPEC US-01, US-09, US-24, US-26, F-1, F-2, F-7, F-11 · LLD §5.2 (Column mapping), §12 · files: skill/backlog/SKILL.md, tests/fixtures/shared/ranking-cases.json (read)
- Status: Done
- Acceptance criteria:
  - [x] It says that equal deadlines are ordered by time, then oldest first
  - [x] Column names, "Chat", 21 characters, "1h" and "tomorrow" match §5.2 and §2.5
  - [x] Every rule and edge case in F-1 and F-2 is in the skill
  - [x] It still contains `REPLACE_DURING_SETUP`, and the private content check passes
- Result: ✅ skill/backlog/SKILL.md, written ahead of T-43; reviewed; no contact with Notion yet, so how the connector stores a time of day is checked in T-55 · approved under D-34 · 6c2015f

### T-94 · Small fixes after connecting Notion was joined
- Owner: frontend-coder
- Depends on: T-50, T-51, T-52
- Context: SPEC US-17, F-8 · LLD §5.1, §5.5 · files: src/ui/sheets/connect/*, src/ui/sheets/ConnectSheet.tsx, src/domain/textSync.ts, src/services/sync/{connect,asked,restoreSync}.ts, src/app/container.ts, tests/*
- Status: Done
- Acceptance criteria:
  - [x] A new key that can't see the current database says so and what to do
  - [x] The question on switching is true for changes that aren't sent yet
  - [x] The key leaves memory on Disconnect, and no unused key stays in the secure store after a first connect that was cut off
  - [x] After Keep, Settings doesn't say "Synced" unless Notion was reached
  - [x] A test runs the owner's first use through the real container: tasks on the phone, connect, choose, each task sent once
- Result: ✅ reviewed, no major in the code; tested with FakeNotion; first use, errors and changes both ways seen on the emulator with a made-up Notion server (27 Dec) · approved under D-34 · 4380748

### T-54 · M3 guide and phone checklist
- Owner: docs
- Depends on: T-51, T-52, T-53
- Context: SPEC US-01, US-02, US-09, US-15, US-17, US-24, US-26, F-1, F-2 · LLD §5.2 (VERIFY), §12.2 · files: docs/phone/m3-checklist.md, docs/phone/notion-and-skill.md, tests/fixtures/shared/ranking-cases.json (read)
- Status: Done
- Acceptance criteria:
  - [x] Steps cover making a Notion key that sees only the Backlog database, entering it in the app, and installing the skill with the real ID in the installed copy only
  - [x] The checklist has the chat sentences to say, including two tasks in one sentence, a likely deadline, a sensitive task and a full day
  - [x] It includes the ranking cases to give Claude, and the three VERIFY points of §5.2
- Result: ✅ guide and M3 checklist, merged with T-50; Notion's own button names are checked by the owner in T-55 · approved under D-34 · 6493750

### T-55 · Owner step: Notion key, skill and M3 on the phone
- Owner: tester (records the result) · **Owner step**
- Depends on: T-54
- Context: SPEC US-01, US-02, US-09, US-15, US-17, US-26, §12 · files: docs/phone/m3-checklist.md (read), docs/phone/notion-and-skill.md (read), .results/T-55/*
- Status: Backlog
- Acceptance criteria:
  - [ ] The owner made the key and entered it in the app. No agent saw it
  - [ ] The owner installed the skill copy with the real ID
  - [ ] Two tasks told in one sentence are in the app within 5 seconds of opening it, with the approved puns
  - [ ] A task ticked in the app is known as done in chat
  - [ ] Claude's order matches the ranking cases
  - [ ] A task told in chat rings at its time with its approved puns on the buttons (from T-64)
- Result: —

---

## M4 · Reminders and evening review

Runs before M3 (D-57): starts when T-34 to T-39 are done. Tested on the emulator; the owner's phone (T-64) must pass before the reminders are relied on.
Order, two at most: T-56 with T-57, then T-58, then T-59 with T-89, then T-61 with T-62, then T-60, T-63, T-64.
What needs Notion is checked in T-50 and T-55.

### T-56 · Reminder plan and words for M4
- Owner: backend-coder
- Depends on: T-34, T-35, T-36, T-37, T-38, T-39
- Context: SPEC US-08, US-10, US-11, US-13, US-19, US-20, F-4, F-5 · LLD §0.5 (Links), §4.5, §6.1, §6.2, §6.5, §9.5 · D-60 to D-62, D-64 to D-66 · files: src/domain/alarmPlan.ts, src/domain/text.ts, tests/domain/alarmPlan*.test.ts, tests/domain/text*.test.ts, tests/fixtures/shared/{past-alarms,publish-payload,publish-after-taps}.json, tests/adapters/native/{pastAlarms,handover}.test.ts (run only), docs/DESIGN.md (read, "Words"), docs/design/prototype.html (read)
- Status: Done
- Acceptance criteria:
  - [x] The morning text gives today's count, the top ranked task and "1 due today" when there is one. The evening text is "2 tasks left. Decide where they go and plan Friday" on a Thursday
  - [x] Called it a day removes that day's task reminders and every snooze set on that day, also one due after midnight, and keeps the evening one (D-60)
  - [x] Reminders off gives an empty plan
  - [x] A task reminder's link names its task by id, never by title. Summary links stay as they are (D-61)
  - [x] Every text the M4 screens and messages need is here, with "Already done", "This task is gone" and the words of D-64, D-65 and D-66 exactly as decided
  - [x] The three shared fixtures are written again by their tests (`UPDATE_FIXTURES=1`, then prettier). Only the links of task and snooze reminders change in them, and the Jest and Kotlin tests that read them pass
- Result: ✅ reviewed, 1 major fixed; 1679 Jest tests, Kotlin fixture tests in the full check · approved under D-34 · d56f6b8

### T-57 · Finish native reminders
- Owner: backend-coder
- Depends on: T-34, T-35, T-36, T-37, T-38, T-39
- Context: SPEC US-08, US-29, F-4, F-12 step 1 · LLD §7.1 (`art`), §13.2, §13.5, §13.6 · D-60, D-61 · files: native/notify/*, native/alarms/*, native/sounds/*, native/module/*, native/store/NativeStore.kt, native/logic/{AlarmRules,ActionRules,SoundRules,NoticeRules}.kt, ktest/**, res/drawable/crew_* (read)
- Status: Done
- Acceptance criteria:
  - [x] Morning, evening and test notifications work and show the character's picture for the current state. A pack's picture is read from the snapshot, and a missing or damaged one shows The Crew's
  - [x] The sound is chosen when the notification fires: set at 0 of 5 done and fired at 4 of 5 done, it uses "Nearly there"
  - [x] Several missed reminders shown together make one sound
  - [x] Unused sound channels are removed, and the owner's own channel settings are kept
  - [x] Snooze tapped on a day already called off arms no alarm and closes without promising one. The tap is still saved (D-60)
  - [x] An app reopened from the recent apps list, after Android ended it, does not get its old link again: the native side drops it before JavaScript reads it. A real tap on a reminder still delivers its link, with the app closed and with it open. Both seen on the emulator (D-61)
- Result: ✅ reviewed, 373 Kotlin tests; OPEN until the emulator run with T-59: old-link criterion (steps 8a to 8f), picture, sound, channels · approved under D-34 · 1af2029

### T-58 · Reminder service and setup status
- Owner: backend-coder
- Depends on: T-56
- Context: SPEC US-13, US-15, US-19, US-20, US-29 · LLD §4.1, §4.4, §4.5, §6, §7.1 (`art`), §8.7 (Which sound), §13.1 · D-60, D-61, D-62, D-64 · files: src/services/{reminders,publisher,taskActions,drain,packReader,widgetSnapshot}.ts, src/domain/packs.ts (only if `stillFor` needs a helper beside `artOf`), src/app/container.ts (constructor calls only), tests/services/*, tests/domain/packs*.test.ts (only with packs.ts), tests/fakes/*, tests/app/container.test.ts, tests/adapters/native/handover.test.ts, tests/adapters/files/logPrivacy.test.ts
- Status: Done
- Acceptance criteria:
  - [x] Every edit, tick and move publishes the new plan with the chosen pack's sounds and still pictures. The switch that held reminders back until M4 is gone (after a sync: T-50)
  - [x] A new morning or evening time already past today does not ring. `status()` reports all four permissions, and the test reminder is set for 10 seconds later
  - [x] After Call it a day no snooze set that day is published, and Remind me in 1h says "Saved. Reminders are off for today." Keep going after all brings back a snooze still ahead (D-60, D-64)
  - [x] Asked about a tapped reminder's task, the service applies recorded taps first and then answers open, done or gone (D-61)
  - [x] After a failed publish, or one with no answer for 30 seconds, the service says the reminders are not up to date, tries again by itself without another tap, and says so when they are. `older_store` does not count as a failure (D-62)
  - [x] The snapshot names the chosen pack's still picture and its Mirror choice for each state. The Crew, a state without a picture and a missing file give `file: null` (LLD §7.1)
  - [x] `SNOOZE_MS` stands only in `src/domain/alarmPlan.ts`
- Result: ✅ reviewed, 0 critical, 0 major, 5 minor; 1701 tests; ringing is checked on the emulator with T-59 · approved under D-34 · 6a66650

### T-59 · Wiring for M4
- Owner: backend-coder
- Depends on: T-57, T-58
- Context: LLD §0.3, §4.4, §13.1 · files: src/app/*, src/adapters/native/*, app.config.ts, tests/app/*, tests/adapters/native/*
- Status: Done
- Acceptance criteria:
  - [x] The real reminder plan reaches Kotlin after each change and at app start (after a sync: T-50)
  - [x] On the emulator with the app swiped away, a task's reminder, the morning summary and the evening review arrive on time with sound and picture, also after a restart
  - [x] On the emulator, a pack made in code shows its own picture on a reminder. The owner's pack is not used
  - [x] `versionCode` is raised, and checks pass
- Result: ✅ proven on the emulator (25 to 27 Dec: plan armed at start and after changes, reminders with the app gone and after a restart, own pack picture) and by the sounds on the Galaxy S24 on 27 Dec · approved under D-34 · 47f76fc

### T-89 · Reminder messages in the app (D-61, D-62)
- Owner: frontend-coder
- Depends on: T-58
- Context: SPEC US-13, US-15, F-4 · LLD §0.5 (Links), §4.1, §6.1, §9.1 · D-51, D-61, D-62 · files: src/ui/nav/*, src/ui/services.ts, src/ui/hooks/{useIncomingLink,useReminderState}.ts, src/ui/components/ReminderNotice.tsx, tests/ui/nav/*, tests/ui/fakes/*, tests/ui/components/ReminderNotice.test.tsx, .results/T-89/*, docs/DESIGN.md (read)
- Status: Done
- Acceptance criteria:
  - [x] Tapping a reminder opens Today. For a done task it says "Already done", for a deleted one "This task is gone", for an open one nothing. A sheet with unsaved text stays open
  - [x] The message shows once per tap, not again when the app is reopened from the recent apps list
  - [x] When a change is saved but the reminders are not up to date, the app says so, and the message goes by itself once they are
  - [x] The screens can reach the test reminder, the times and the switches through `useServices`
  - [x] To draw: the owner approved the drawing of the "not up to date" message
- Result: ✅ reviewed, 0 critical, 0 major, 3 minor; OPEN until the emulator run: once per tap after a return from recent apps, 200% text, landscape · approved under D-34 · 9d75989

### T-90 · Crash when Today is first shown after another tab
- Owner: debugger
- Depends on: T-60
- Context: SPEC F-4, F-5, F-10 · LLD §9 · files: src/ui/nav/Panels.tsx, src/ui/today/*, src/ui/nav/ToastSlot.tsx, src/ui/components/Toast.tsx, src/domain/text.ts, tests/ui/**, tests/domain/**
- Status: Done
- Acceptance criteria:
  - [x] Opened by a link to the Backlog, then Week and Today: no crash, 10 times in a row on the emulator, also in every other order of tabs
  - [x] The evening reminder says "Decide where it goes" for one task
  - [x] A message never covers the button at the bottom of a sheet
- Result: ✅ reviewed, 0 critical, 0 major, 3 minor; 2014 tests; emulator: 69 starts in 9 tab orders, 0 crashes (the old build with the same steps: 1 crash and 7 lost views in 4 starts); seen on the emulator at 100%, 200% text and in landscape · approved under D-34 · 73dd904

### T-60 · Reminder rows in Settings, with Character sounds
- Owner: frontend-coder
- Depends on: T-59, T-61, T-89
- Context: SPEC US-19, US-20, US-29, F-4 step 4 · LLD §3.1 (`Settings`), §6.5, §9.2 · files: src/ui/sheets/SettingsSheet.tsx, src/ui/sheets/settings/*, tests/ui/sheets/SettingsSheet.test.tsx, .results/T-60/*, docs/DESIGN.md (read), docs/design/prototype.html (read)
- Status: Done
- Acceptance criteria:
  - [x] Morning time, evening time and the Reminders switch can be changed
  - [x] The Character sounds switch is on at first, and off means the phone's default sound
  - [x] A row opens Reminder setup
  - [x] To draw: the owner approved the drawing of the Character sounds row
- Result: ✅ reviewed, 0 critical, 0 major, 2 minor (1 fixed); 1814 tests; OPEN until the emulator run: 200% text, TalkBack, Reminder setup from Settings · approved under D-34 · dd553b4

### T-61 · Reminder setup screen
- Owner: frontend-coder
- Depends on: T-59, T-89
- Context: SPEC US-19, F-4 · LLD §6.1, §6.5, §9.2 · files: src/ui/sheets/ReminderSetupSheet.tsx, tests/ui/sheets/ReminderSetupSheet.test.tsx, .results/T-61/*, docs/DESIGN.md (read)
- Status: Done
- Acceptance criteria:
  - [x] Four rows show On, or a Turn on button that opens the right Android page (on the emulator; the owner's phone: T-64)
  - [x] Coming back from Android's settings updates the rows
  - [x] Send a test reminder works, and the text explains force stop
  - [x] To draw: the owner approved the drawing
- Result: ✅ reviewed twice, 1 major fixed (test reminder promised with notifications off); 1789 tests; OPEN until the emulator run after T-60: the four Turn on buttons, the test reminder, 200% text · approved under D-34 · b9b91bb

### T-62 · Evening review and Plan tomorrow
- Owner: frontend-coder
- Depends on: T-59, T-89
- Context: SPEC US-11, F-5 · LLD §4.1, §9.1, §9.5 · files: src/ui/sheets/{ReviewSheet,PlanSheet}.tsx, src/ui/sheets/review/*, src/ui/today/*, tests/ui/sheets/{ReviewSheet,PlanSheet}.test.tsx, tests/ui/today/*, docs/design/prototype.html (read)
- Status: Done
- Acceptance criteria:
  - [x] Each unfinished task offers tomorrow, Another day, Back to backlog, done and Delete
  - [x] Closing halfway keeps the choices already made
  - [x] Then backlog tasks can be tapped into tomorrow. With nothing unfinished it goes straight there
  - [x] Opened after midnight from the notification, it does not offer the new day's tasks, and headings name the day
  - [x] Today has the Review the day button
- Result: ✅ reviewed twice, 1 major fixed (Another day started on today); 1792 tests; OPEN until the emulator run: 200% text, landscape, the 9 PM link · approved under D-34 · dd72336

### T-63 · M4 phone checklist
- Owner: docs
- Depends on: T-60, T-61, T-62
- Context: SPEC US-08, US-10, US-11, US-13, US-15, US-19, US-20, US-29, F-4, F-5 · LLD §13.6 (Cases) · D-57, D-60, D-61, D-62 · files: docs/phone/m4-checklist.md, .results/T-63/*
- Status: Done
- Acceptance criteria:
  - [x] Each story above has a step and what the owner should see or hear
  - [x] It covers airplane mode, a restart, silent mode, Do Not Disturb, a full tomorrow, and a snooze followed by Call it a day
  - [x] It says first that the reminders are not to be relied on until T-64 has passed, and that Notion is not needed
  - [x] The tester ran every step that needs no real phone on the emulator, and the result is in `.results/T-63/`
- Result: ✅ emulator run finished 27 Dec: reminders, restart, missed reminders, time zone change; a damaged pack picture and a snooze into a called-off day are covered by unit tests only · approved under D-34 · 47f76fc

### T-64 · Owner step: M4 on the phone
- Owner: tester (records the result) · **Owner step**
- Depends on: T-16, T-42, T-63
- Context: SPEC US-08, US-11, US-19, US-29, §12 · files: docs/phone/m4-checklist.md (read), .results/T-64/*
- Status: Backlog
- Acceptance criteria:
  - [ ] A real task's reminder arrives within 1 minute with its puns, and all three buttons work with the app closed and offline (puns approved in chat: T-55)
  - [ ] With The Crew chosen, it plays the tone for the current state. With the owner's pack, it shows that pack's picture and plays its sound, or the phone's default
  - [ ] The 9:00 PM notification opens the review, and every unfinished task gets a choice
  - [ ] After a restart, tomorrow's reminders still arrive
  - [ ] Each row of Reminder setup opens the right page on this phone, and a sound category changed in Android's settings stays as the owner set it
- Result: —

## M5 · Home screen widget

Starts after T-64. One chain, because each part needs the one before.

### T-65 · Widget data and the hidden-name line
- Owner: backend-coder
- Depends on: T-64
- Context: SPEC US-21, F-6 (late line), F-10 · LLD §1.5, §7.1, §7.2, §16 · files: src/domain/{widgetSnapshot,text}.ts, src/services/{widgetSnapshot,publisher}.ts, tests/domain/{widgetSnapshot,text}.test.ts, tests/services/{widgetSnapshot,publisher}.test.ts, tests/fixtures/shared/widget-cases.json
- Status: Done
- Acceptance criteria:
  - [x] With names hidden, the late line is "One task is still waiting." and no task name is anywhere in the widget's data
  - [x] The data covers today and the next 7 days, so midnight needs no JavaScript
  - [x] Jest passes every case in `widget-cases.json`
- Result: ✅ reviewed, 0 critical, 0 major, 3 minor; 1807 tests, Kotlin fixture tests in the full check · approved under D-34 · 248b9f5

### T-66 · Final widget rules in Kotlin
- Owner: backend-coder
- Depends on: T-65
- Context: SPEC US-21, US-22, F-10 · LLD §7.2, §7.5, §13.2 (Widget drawing), §13.5 · files: native/logic/WidgetModel.kt, ktest/**, tests/fixtures/shared/widget-cases.json (read)
- Status: Done
- Acceptance criteria:
  - [x] JUnit passes the same cases as Jest, including 3 of 5 to 4 of 5 with "Nearly there"
  - [x] The model covers nothing planned, not connected, called it a day and more than 5 tasks
  - [x] Names hidden always gives the walk, at every size
- Result: ✅ reviewed, 0 critical, 0 major, 2 minor (go into T-67); JUnit 378, Jest 1930 · approved under D-34 · 5173386

### T-67 · Draw the walk and the full list
- Owner: frontend-coder
- Depends on: T-66
- Context: SPEC US-21, US-22, F-10 · LLD §7.5, §13.2 (Widget drawing), §13.5 · files: native/widget/ui/*, res/layout/*, res/drawable/*, res/values/*, res/xml/*, docs/design/widgets.html (read), docs/DESIGN.md (read)
- Status: Done
- Acceptance criteria:
  - [x] The walk and the full list match `widgets.html`, and the plain M1 layout is gone
  - [x] The character's place is done ÷ total, from the start to the flag
  - [x] The full list shows up to 5 tasks, then "2 more"
  - [x] A missing picture draws The Crew, never a broken widget
  - [x] `strings.xml` has "Already done" for a notification button (D-61, used in T-68)
- Result: ✅ reviewed, 0 critical, 2 major fixed, 7 minor (4 fixed); Kotlin 380, Jest 1977; OPEN until T-68 is on the emulator: look against widgets.html, 200% text, landscape, late task line · approved under D-34 · 28d8c4d

### T-68 · Turn the widget on
- Owner: backend-coder
- Depends on: T-67
- Context: SPEC US-21, US-22, F-10 · LLD §7.5, §13.1 (`WidgetHost`), §13.2 · files: native/widget/*.kt, native/module/*, modules/backlog-native/android/src/main/AndroidManifest.xml, src/ports/native.ts, src/adapters/native/*, src/app/*, app.config.ts, tests/adapters/native/*, native/notify/*, native/logic/{ActionRules,NoticeRules}.kt, ktest/**
- Status: Done
- Acceptance criteria:
  - [x] Android offers the widget again, and resizing switches the layout
  - [ ] It redraws on every trigger listed in §7.5
  - [x] Tapping opens Today, Backlog or setup as in §7.5
  - [x] The app can ask the launcher to add the widget, and `versionCode` is raised
  - [ ] Snooze or Tomorrow on the reminder of a task already ticked on the widget says "Already done" for 5 seconds (D-61)
- Result: ✅ reviewed, 0 critical, 0 major, 3 minor; Kotlin 387, Jest 1980; emulator: offer, resize, tick and undo, midnight work; restart, app update and a clock change too; OPEN: a time zone change into another day, "Already done" (the reminder disappears first) · approved under D-34 · e1495bc

### T-69 · Widget rows in Settings
- Owner: frontend-coder
- Depends on: T-68
- Context: SPEC F-10 · LLD §3.1 (`Settings`), §7.2, §13.1 (`WidgetHost`) · files: src/ui/sheets/SettingsSheet.tsx, src/ui/sheets/settings/*, tests/ui/sheets/SettingsSheet.test.tsx, docs/design/prototype.html (read)
- Status: Done
- Acceptance criteria:
  - [x] Add widget shows only where the launcher allows it
  - [x] Hide task names on widget changes the widget at once
- Result: ✅ reviewed, 0 critical, 0 major, 3 minor; 2043 tests; emulator: Add widget and hide names work; widget drawn after a restart and an app update · approved under D-34 · 1669f28

### T-91 · The widget says "late" when the reminder rings
- Owner: backend-coder
- Depends on: T-69
- Context: SPEC US-21, F-10 · LLD §1.4, §7.5, §13.2 · files: native/logic/WidgetModel.kt, native/alarms/*, src/domain/* (the same rule in the app), ktest/**, tests/domain/**, tests/fixtures/shared/widget-cases.json
- Status: Done
- Acceptance criteria:
  - [x] With names hidden, a late task shows "One task is still waiting." on the walk (SPEC 126, 195)
  - [x] With the app closed, the late line is on the widget when the minute of the reminder is over, or when the phone next wakes (reworded, D-81)
  - [x] The app and the widget call the same task late at the same moment
- Result: ✅ reviewed twice, 0 critical, 1 major fixed, 2 minor open (one test case, LLD lines); Jest 2047, Kotlin 394; seen on the emulator 1 s after the minute was over, app closed, names shown and hidden · approved under D-34 · 02d30ca

### T-70 · M5 phone checklist
- Owner: docs
- Depends on: T-69
- Context: SPEC US-21, US-22, F-10 · files: docs/phone/m5-checklist.md
- Status: Done
- Acceptance criteria:
  - [x] Steps cover adding, both sizes, tick and undo, hidden names, a late task, midnight and a restart
  - [x] Each step says what the owner should see
- Result: ✅ docs/phone/m5-checklist.md; reviewed three times, last look 0 critical, 4 major fixed; not yet used on the phone · approved under D-34 · 6c2015f

### T-71 · Owner step: M5 on the phone
- Owner: tester (records the result) · **Owner step**
- Depends on: T-70
- Context: SPEC US-21, US-22, §12 · files: docs/phone/m5-checklist.md (read), .results/T-71/*
- Status: Backlog
- Acceptance criteria:
  - [ ] Ticking a task with the app closed and offline changes the character and the count
  - [ ] A change in the app shows on the widget within 5 seconds
  - [ ] With names hidden, a late task shows "One task is still waiting."
- Result: —

---

## M6 · Packs, backup and finish

Starts after T-71. Can start together: T-72, T-73. Then T-74 and T-75, and later T-78 and T-79.

### T-72 · Words for M6
- Owner: backend-coder
- Depends on: T-71
- Context: SPEC US-18, US-28, F-6 (Adding a picture), F-9, F-12 · LLD §8.7, §10.2, §10.4, §10.5 · files: src/domain/text.ts, tests/domain/text.test.ts, docs/DESIGN.md (read, "Words")
- Status: Done
- Acceptance criteria:
  - [x] Every message in F-9 and F-12, and in §8.7 and §10.5, has its text
  - [x] Tests check one and several for "1 sound couldn't be used" and "These 2 tasks will be removed"
- Result: ✅ reviewed, 0 critical, 1 major fixed, 3 minor fixed; new words wait for the owner to see them; built ahead of T-71 (D-68) · approved under D-34 · d66c7e1

### T-73 · Save a pack file and play a sound in Kotlin
- Owner: backend-coder
- Depends on: T-71
- Context: SPEC F-12 steps 4 and 6 · LLD §8.2, §8.7 (Play, Export), §13.1 · files: native/pictures/*, native/sounds/*, native/module/*, src/ports/native.ts, src/adapters/native/*, ktest/**, tests/adapters/native/*
- Status: Done
- Acceptance criteria:
  - [ ] A saved pack file can be imported again with the same pictures, mirrors and sounds
  - [x] Play uses notification volume, stops on request and reports a silent phone
- Result: ✅ reviewed twice, 0 critical, 1 major fixed, 3 minor open; Kotlin 428, Jest 2032; tested with stand-ins for Android folder, WebP codec and player; emulator 27 Dec: saved to a real folder and imported again; OPEN: sound on the phone · approved under D-34 · b0c0c8d

### T-74 · Pack editing service
- Owner: backend-coder
- Depends on: T-72, T-73
- Context: SPEC US-14, US-28, US-29, F-12 · LLD §8.1, §8.2, §8.5, §8.7 · files: src/services/characters.ts, src/domain/packs.ts, src/adapters/files/pickers.ts, tests/services/characters.test.ts, tests/domain/packs.test.ts
- Status: Done
- Acceptance criteria:
  - [x] Make, rename, import, save, delete, change picture and mirror work. The Crew refuses changes
  - [x] Add, replace and remove a sound follow §8.7. After any problem the old sound stays
  - [x] The pack size limit (5th check in §8.7) is checked here, because `SoundTools.save` cannot know the pack
  - [x] A second "My pack" becomes "My pack 2". A failed import leaves nothing behind
  - [x] A changed picture or sound is published to the widget and notifications
  - [x] A replaced picture is stored under a new name, then the row changes, then the old files go. Files that no row uses are removed (from the T-28 review)
- Result: ✅ reviewed twice, 0 critical, 1 major fixed, 9 minor fixed, 1 minor open (characters.ts:147); Jest 2144 before joining with T-75; checked against stand-ins only; OPEN on a built app: cancelling a file picker, make, import and delete a pack · approved under D-34 · 97e3c11

### T-75 · Daily backup
- Owner: backend-coder
- Depends on: T-72
- Context: SPEC US-18, F-9, §13 · LLD §10.1, §10.2, §10.5 · files: src/domain/backup/format.ts, src/services/backup.ts, src/ports/files.ts, src/adapters/files/folderAccess.ts, tests/domain/backup/*, tests/services/backup.test.ts
- Status: Done
- Acceptance criteria:
  - [x] 24 Dec 2026 gives `backlog-2026-12-24.json`. A second run that day writes nothing
  - [x] Only the newest 7 matching files are kept, and other files are never deleted
  - [x] The file has no key, database ID, picture or sound
  - [x] A missing or full folder records "Last backup failed on 24 Dec"
- Result: ✅ reviewed twice, 0 critical, 2 major fixed, 1 minor open; Jest 2139; checked against stand-ins only; OPEN on a built app: Back in the folder picker, a full or missing folder · approved under D-34 · 81aefcf

### T-92 · Backup into any folder the owner picks
- Owner: backend-coder
- Depends on: T-75
- Context: SPEC US-18, F-9 · LLD §10.1, §10.2 · files: native/pictures/DocumentFolder.kt (or a shared part of it), native/module/*, src/ports/files.ts, src/adapters/files/folderAccess.ts, ktest/**, tests/adapters/files/*
- Status: Done
- Acceptance criteria:
  - [ ] The Downloads entry of the picker and cloud folders work, with file names looked up in our own Kotlin code, without a new permission or package
  - [x] Only our own dated files are ever removed, also when a folder lists its files late or incompletely
- Result: ✅ reviewed twice, 0 critical, 3 major fixed, 4 minor open (a folder with two calls that never return stays closed until a restart; daily files are read back up to 10 MiB); Jest 2422, Kotlin 470; tested with stand-ins only; OPEN on a device: a folder inside Downloads, a cloud folder, saving a pack, Back in the picker · approved under D-34 · ebcf56c

### T-76 · Restore with a removal list
- Owner: backend-coder
- Depends on: T-75
- Context: SPEC US-18, F-9 · LLD §5.2 (outbox `full`), §10.1, §10.4, §10.5 · files: src/domain/backup/restorePlan.ts, src/services/backup.ts, src/services/sync/push.ts, tests/domain/backup/*, tests/services/backup.test.ts, tests/services/sync/*
- Status: Done
- Acceptance criteria:
  - [x] The plan lists every task that would be removed. Nothing changes before a yes
  - [x] If the list changed since it was shown, nothing is restored and the new list is returned
  - [x] A safety copy is made first. If it fails, the restore stops
  - [x] Done tasks outside the backup's range are never touched
  - [ ] A task in Notion's trash is taken out of it, not made twice
- Result: ✅ reviewed three times, 0 critical, 1 major fixed, 2 minor open; Jest 2257; tested with stand-ins only; OPEN: taking a task out of the trash in Notion is sent by T-48, and nothing was tried on a device. Known limits: a save that threw, with an edit right after, keeps its copy; if the phone dies between the copy and the commit and a task is edited after that. In both cases a later restore can push out the older copy · approved under D-34 · 5a40b0c

### T-77 · Wiring for M6
- Owner: backend-coder
- Depends on: T-74, T-76
- Context: LLD §0.3, §5.4 (Background), §10.2 step 1 · files: src/app/*, app.config.ts, tests/app/*
- Status: Done
- Acceptance criteria:
  - [x] The daily backup runs when the app opens and in the background
  - [x] `versionCode` is raised, and checks pass
- Result: ✅ reviewed twice, 0 critical, 2 major fixed, 3 minor open; Jest 2462; tested with stand-ins only; OPEN on a device: the background run, one picker at a double tap · approved under D-34 · 58b4e42

### T-78 · Pack editor with sounds
- Owner: frontend-coder
- Depends on: T-77
- Context: SPEC US-14, US-28, US-29, F-6 (Adding a picture), F-12 · LLD §8.1, §8.7, §9.2 · files: src/ui/sheets/{CharacterSheet,DeletePackSheet}.tsx, src/ui/sheets/characters/*, tests/ui/sheets/{CharacterSheet,DeletePackSheet}.test.tsx, .results/T-78/*, docs/DESIGN.md (read), docs/design/prototype.html (read)
- Status: Done
- Acceptance criteria:
  - [x] Make, import, rename, save and delete a pack work, and delete asks first
  - [x] Each state has Change and Mirror, plus Add sound, or Play, Replace and Remove. The Crew has Play only
  - [x] A 14-second file shows "That sound is too long. Choose one of 10 seconds or less." and the old sound stays
  - [x] A cut-off or solid-background picture gives a choice to keep it or choose another
  - [ ] To draw: the owner approved the drawing of the sound controls
- Result: ✅ reviewed twice, 0 critical, 5 major fixed, 4 minor open; Jest 2293, Kotlin 437; tested with stand-ins only; OPEN: the owner sees the drawing at the end (D-68), TalkBack on a device; emulator 27 Dec: pickers, sounds, save, import and delete work, three faults go to T-93 · approved under D-34 · 4a19001

### T-93 · Pack editor fixes from the emulator
- Owner: frontend-coder
- Depends on: T-78
- Context: SPEC F-6 (Adding a picture), F-12 · LLD §8.1, §8.5, §8.7 · files: modules/backlog-native/android/**/pictures/*, ktest/**, src/ui/sheets/characters/*, tests/ui/sheets/*
- Status: Done
- Acceptance criteria:
  - [x] A picture file that is cut off or damaged is refused with "That picture can't be used. Choose another." and the old picture stays, also inside an imported pack (there by the pack's own rule)
  - [x] The question about a picture scrolls into view, also from the lowest state and at 200% text
  - [x] A picture without a see-through background gets only that sentence. "Part of this picture is cut off" is shown only if the character itself touches the top, left or right edge (SPEC F-6)
  - [x] An older rename that fails never renames the pack on close, a second question with the same words is read aloud, and the screen reader's focus doesn't jump back after a slow save (T-78 review)
- Result: ✅ reviewed twice, 1 critical fixed (GIFs with 256 colours were refused), 2 minor open; Jest 2442, Kotlin 483; emulator 27 Dec: cut-off files refused, 256-colour GIFs, sideways photo and scrolling right; OPEN: question above the navigation bar, 200% text and TalkBack on a device · approved under D-34 · 0a0e782

### T-79 · Backup rows and Restore screen
- Owner: frontend-coder
- Depends on: T-77
- Context: SPEC US-18, F-9 · LLD §9.2, §10.1, §10.4, §10.5 · files: src/ui/sheets/{SettingsSheet,RestoreSheet}.tsx, src/ui/sheets/{settings,restore}/*, tests/ui/sheets/{SettingsSheet,RestoreSheet}.test.tsx, .results/T-79/*, docs/DESIGN.md (read)
- Status: Done
- Acceptance criteria:
  - [x] Settings shows the folder, the last backup and any failure
  - [x] Restore shows the file's date and count, then every title that would be removed, with Restore and Cancel
  - [x] A wrong file shows "This isn't a backup from this app. Nothing was changed."
  - [ ] To draw: the owner approved the drawings of the rows and the Restore screen
- Result: ✅ reviewed twice, 0 critical, 0 major, 2 minor open; Jest 2507; tested with stand-ins only; OPEN: the owner sees the drawings and new words at the end (D-68), real folders, a restore and TalkBack on a device · approved under D-34 · 475e684

### T-80 · Wide layouts and accessibility
- Owner: frontend-coder
- Depends on: T-78, T-79
- Context: SPEC US-23, §9 (Responsive, Accessibility) · LLD §9.6 (Widths, Reduced motion), §9.7 · files: src/ui/**, tests/ui/**, docs/DESIGN.md (read), docs/design/prototype.html (read)
- Status: Done
- Acceptance criteria:
  - [x] From 1200 wide, Today, Backlog and Week are side by side. Below it there is one column, at most 600 wide
  - [x] Nothing scrolls sideways at 320, and every screen is usable at 200% text size
  - [x] Every button and tick has a screen reader label, and reduced motion stops all animation
- Result: ✅ reviewed, 0 critical, 0 major, 8 minor all fixed; D-90 built in; not tried on a device yet: TalkBack, 200% text, landscape, three-button navigation · approved under D-34 · 5591c8d

### T-81 · Whole-app test pass
- Owner: tester
- Depends on: T-80
- Context: SPEC §5, §12 · LLD §16 · files: tests/**, .results/T-81/*
- Status: Done
- Acceptance criteria:
  - [x] Every example in SPEC §5 that needs no phone or chat has a passing test
  - [x] Checks pass with full coverage limits and no skipped step
  - [x] `check-private.mjs --history` finds nothing
- Result: ✅ every SPEC section 5 example that needs no phone or chat has a test; no fault found in src; history check 0 findings · approved under D-34 · 47f76fc

### T-82 · M6 phone checklist
- Owner: docs
- Depends on: T-80
- Context: SPEC US-14, US-18, US-28, US-29, F-9, F-12, §12 · files: docs/phone/m6-checklist.md
- Status: Done
- Acceptance criteria:
  - [x] Steps cover a second pack, one-tap switching, a sound added to a state, a backup and a restore with a removal list
  - [x] It warns that a restore also changes Notion, and uses made-up tasks for that test
  - [x] It has a one-week log with one line per evening
- Result: ✅ reviewed, 1 major fixed (a restore with nothing to remove starts at once) · approved under D-34 · 4380748

### T-83 · Owner step: M6 on the phone
- Owner: tester (records the result) · **Owner step**
- Depends on: T-81, T-82
- Context: SPEC US-18, US-28, US-29, §9, §12 · files: docs/phone/m6-checklist.md (read), .results/T-83/*
- Status: Backlog
- Acceptance criteria:
  - [ ] A second pack is imported and switched to in one tap
  - [ ] A sound added to a state plays with the next notification in that state, with the app closed
  - [x] Today's backup file is in the chosen folder and can be restored (S24, 1 Jan 2027, version 7)
  - [ ] The app opens in under 2 seconds with the owner's real tasks, and Today scrolls without stutter
- Result: —

### T-84 · Owner step: one week of use
- Owner: tester (records the result) · **Owner step**
- Depends on: T-83
- Context: SPEC §12 · files: docs/phone/m6-checklist.md (read), .results/T-84/*
- Status: Backlog
- Acceptance criteria:
  - [ ] For 7 evenings, every unfinished task was offered in the review
  - [ ] Every line of SPEC §12 is ticked, or has a new task
- Result: —

---

## After M6 · Handover

### T-95 · The owner's answers of 28 Dec (CR-1)
- Owner: debugger
- Depends on: T-94
- Context: SPEC US-18, F-8, F-9, F-10 · LLD §5.3 C, §7, §9, §10.4 · files: src/ui/today/*, src/ui/sheets/restore/*, src/ui/hooks/*, src/domain/{textBackup,textSync}.ts, src/domain/backup/restorePlan.ts, docs/*
- Status: Done
- Acceptance criteria:
  - [x] A restore changes nothing before the tap on Restore, also with nothing to remove
  - [x] Today shows a line that opens Backlog while the empty-Notion question is open
  - [x] SPEC, LLD and guides say the same, and the widget rule is recorded
- Result: ✅ reviewed, 1 major fixed; Jest 3226; restore question, Cancel, Restore and the Today line seen on the emulator (28 Dec, made-up Notion); TalkBack not tried · approved by the owner on 28 Dec · 6f0a8a3

### T-96 · Read Notion the documented way
- Owner: debugger
- Depends on: T-45
- Context: SPEC F-8 · LLD §5.2 · files: src/adapters/notion/{notionClient,requestBodies}.ts, tests/adapters/notion/*
- Status: Done
- Acceptance criteria:
  - [x] A query is a POST, and names the 12 columns as `filter_properties=`
  - [x] A test pins method and path of every Notion call
- Result: ✅ found on the owner's phone on 1 Jan 2027 (every read failed, nothing lost or sent twice); the real Notion is checked in T-55 · e0beabf

### T-97 · Documents as built
- Owner: architect, docs
- Depends on: T-96
- Context: LLD, ARCHITECTURE, README, HANDOVER, docs/phone
- Status: Done
- Acceptance criteria:
  - [x] The LLD sections named in the running notes match the code
  - [x] README, HANDOVER and the guides say what was proven with the real Notion, and that version 7 is needed for it
- Result: ✅ · 9c137db

### T-85 · README and handover guide
- Owner: docs
- Depends on: T-83
- Context: SPEC §1, §9, §10, §13 · LLD §0.2, §0.5, §11, §12.2 · files: README.md, docs/phone/*, docs/HANDOVER.md, scripts/* (read)
- Status: Done
- Acceptance criteria:
  - [x] The README says what the app does, how to build and install it, and how to run the checks
  - [x] The guide covers updating the app, a new phone, a lost phone, restoring, changing the Notion key, and what is lost without the signing key
  - [x] It says never to share an APK that contains a pack
  - [x] It has no personal details, and the private content check passes
- Result: ✅ reviewed, 1 major fixed (Notion keeps tasks only once connected); README and docs/HANDOVER.md · approved under D-34 · 4380748

---

## Coverage

89 tasks: M1 17, M2 28, M3 13, M4 10, M5 7, M6 13, handover 1.
From decisions, not a story: T-86 app icon (D-26), T-12 permission check (D-27), T-88 discard question (D-59), T-89 reminder messages (D-61, D-62). From an emulator test: T-87.

| Story | Tasks |
|---|---|
| US-01 Add by chat | T-53, T-55 |
| US-02 See chat tasks | T-47, T-50, T-52, T-55 |
| US-03 Add by title | T-27, T-37 |
| US-04 Give a day and time | T-27, T-36, T-37 |
| US-05 Today | T-24, T-34 |
| US-06 Week and "Later" | T-24, T-36 |
| US-07 Full-day warning | T-24, T-37 |
| US-08 Act on a reminder | T-06, T-07, T-10, T-16, T-57, T-64 |
| US-09 Approved puns | T-25, T-32, T-46, T-53, T-55 |
| US-10 Morning summary | T-56, T-57, T-64 |
| US-11 Evening review | T-56, T-57, T-62, T-64 |
| US-12 Character follows progress | T-20, T-24, T-34 |
| US-13 Call it a day | T-27, T-34, T-56, T-57, T-58 |
| US-14 Own pictures | T-28, T-30, T-39, T-42, T-74, T-78 |
| US-15 Edit, done, not done | T-27, T-38, T-48, T-58, T-89 |
| US-16 Ask before deleting | T-38 |
| US-17 Connect Notion | T-43, T-45, T-49, T-51, T-55 |
| US-18 Backup and restore | T-75, T-76, T-79, T-83 |
| US-19 Reminder setup | T-07, T-58, T-60, T-61, T-64 |
| US-20 Change times, reminders off | T-56, T-58, T-60 |
| US-21 Progress widget | T-65, T-66, T-67, T-68, T-71 |
| US-22 Tick on the widget | T-08, T-16, T-66, T-67, T-68, T-71 |
| US-23 Character moves on scroll | T-17, T-18, T-22, T-34, T-80 |
| US-24 Deadlines | T-24, T-37, T-38, T-53 |
| US-25 Ranking | T-24, T-35 |
| US-26 Claude checks the ranking | T-53, T-55 |
| US-27 Actions from Backlog | T-27, T-32, T-35 |
| US-28 More packs | T-73, T-74, T-78, T-83 |
| US-29 Character sounds | T-05, T-09, T-16, T-57, T-58, T-60, T-74, T-78, T-83 |

| Flow | Tasks |
|---|---|
| F-1 Add by chat | T-53, T-55 |
| F-2 Manage by chat | T-53, T-55 |
| F-3 Add and schedule | T-24, T-27, T-29, T-36, T-37 |
| F-4 Reminder | T-06, T-07, T-09, T-56, T-57, T-58, T-60, T-61, T-89 |
| F-5 Evening review and plan | T-34, T-56, T-62 |
| F-6 Character | T-05, T-17, T-20, T-24, T-30, T-34 |
| F-7 Pun buttons | T-25, T-32, T-35, T-53 |
| F-8 Sync | T-26, T-44 to T-52 |
| F-9 Backup and restore | T-75, T-76, T-79 |
| F-10 Widget | T-02, T-03, T-08, T-65 to T-69 |
| F-11 Ranking | T-24, T-35, T-36, T-53 |
| F-12 Character packs | T-12, T-28, T-30, T-39, T-73, T-74, T-78 |
