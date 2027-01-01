# STATE — daily-backlog

> Source of truth for resuming. Updated after every task.

| Field | Value |
|---|---|
| Problem | One person's Android backlog: Claude adds tasks through Notion, the app schedules, reminds and shows progress |
| Repo | AbrahamLinksus/daily-backlog (public) |
| Stage | 7 Build |
| Milestone | M1 · Prove it on the phone (14/17 tasks; T-14 to T-16 wait for the owner's phone; M2 started under D-35) |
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
- T-96 (reading Notion) is merged with versionCode 7. The phone has version 7 since 1 Jan 2027 and is connected to Notion. Proven there with made-up tasks: first sync, new, edit, done and delete in both directions, a reminder from Notion. Open in T-55: the skill in chat, the ranking cases, background sync on the phone.
- CR-1 (D-93 to D-95, T-95) is merged with versionCode 6. The owner's phone has version 6 since 1 Jan 2027; tasks, alarms and widget were kept.
- Signed APK versionCode 5 (main 8c28a91) is on the owner's phone since 27 Dec 22:08, tasks and alarms kept. What is left are owner steps: T-14 to T-18, T-22, T-42, T-55, T-64, T-71, T-83, T-84.
- Emulator tests against Notion use a made-up server and a test build whose address is checked in the APK (never api.notion.com), with the emulator in airplane mode. Never start two builds in one folder: on 27 Dec that put the real address back and two connect attempts with made-up keys reached api.notion.com, both refused.
- T-49 to T-52 and T-54 were merged together (branch wip/T-50). For T-55, with made-up tasks only: does a database in Notion's trash still answer with its rows (a switch would then take them off the phone)? First sync, background sync, missing column, search lag.
- T-48 for T-55 (real Notion): VERIFY how Notion answers a create with a missing column, and the search lag after a create. After Keep, every Sync now asks again while kept tasks are missing; there is no "never ask again" (owner told). LLD 5.3 C still calls the gap open: it is accepted (D-91), change that line at the next LLD update.
- T-22: by the reviewer and by hand, pure white is the worst case behind the card (5.14 for white text, AA needs 4.5) and orange lies on its own solid patch (5.27), so no pack can fail; the owner step is only a look now. Small: in the wide layout the bottom right corner of the Today panel is square (seen on the emulator 27 Dec).
- LLD 9.1 Toasts (taps on the backdrop) and 9.7 (stacked button pairs, now only from LARGE_TEXT) lag behind T-80. T-80: one-line Week rows have a touch area of 44 dp without overlap; 48 needs rows 4 dp higher (owner). Follow-up: changing the text or display size of Android recreates the activity and loses an open sheet and typed text (configChanges lacks fontScale|density).
- T-48, from T-47: when a `full` update becomes a create, clear `notion_page_id` in the same transaction; a `full` create that is sending or uncertain goes through findCreated; pass `toSend` the state after the read; renew the lease before each send; skip the queued change of a task with an unreadable base_json, except a restored one. LLD 5.3 B/C and 5.5 lag behind T-47 rework 2 (s1 to s4, t1: a healed record can move a timed task if the time zone changed and nothing is unsent). By design a Remove after Sync now or a restart takes tasks edited before that new question.
- LLD 13.2 must say that "cut off" is only told for a picture with a see-through background (T-93). A GIF cut exactly between two whole frames is accepted: it can't be told from one without an end mark.
- Backup rows (T-79), small and open: a folder picker believed dead that answers after a newer pick would win (`choices` in folderAccess.ts counts answers, not launches); the folder button comes back after 35 s without a word; "Checking the folder" can't be shown until chooseFolder tells when a folder was picked.
- Notion (T-43): the owner said yes on 27 Dec and the Backlog database exists. Its ID is only in the owner's own skill copy, never here. The access key is the owner's step (T-55).
- Background run (T-77): Android starts it only with a network; opening the app covers the rest. noNotion.ts is the one stand-in for the sync and must go with T-50. LLD 10.1 still lacks the picker guard details (release after 1.5 s, folder check outside the guard).
- Backup folders (T-92): Android 11+ gives a folder inside Downloads, not Downloads itself; Google Drive may be missing from the folder picker (check on the Galaxy). LLD is in line up to T-78 except 13.1 `stop(): Promise<boolean>` and the lines listed in .results/T-92/review-reviewer.md.
- Restore (T-76): T-77 wires ExpoPickedFiles, ExpoSafetyCopies and a sync stand-in that must go once Notion can be connected. LLD 5.3 A, B and D need the three lines for `full` changes before T-47 (.results/T-76, also in T-47 and T-48).
- Pack editor (T-78): a save that hangs blocks Save until a restart; a native time limit would be a task of its own. LLD 13.1 needs `stop(): Promise<boolean>`.
- T-80 also fixes from the T-78 review: useName.ts (an older rename that fails can rename on close), PictureQuestion.tsx (second question with the same words is not read aloud; focus can jump back). Later: Make and Import stay blocked until a restart if the native import hangs.
- Pack editing (T-74): T-78 wraps exportFile in withLimit and shows saveSlow. A pack deleted during a save keeps its folder until the save ends or the next start. T-78 must stop a second Save tap. Open: characters.ts:147 marks a pack removed before the commit, so after a failed commit choosing it gives The Crew until a restart.
- Backup (T-75): only phone storage and SD or USB folders until T-92. T-79 shows folderNotSupported and calls runDaily() after chooseFolder(). Owner questions: done tasks older than 30 days without Notion; always ask before a restore.
- T-73: a hung cloud folder leaves a save unanswered until restart, so the T-78 screen needs a way out. try save and import with a real folder on the emulator, then tick its first criterion; Do Not Disturb while playing on the phone. LLD 13.1 and 13.2 need its lines.
- Emulator round of 26 Dec, 03:16: late line, hidden names, restart, unsaved text, two missed reminders and the test reminder work. Open for T-63: damaged pack picture, snooze into the next day on a called-off day, time zone into another day.
- T-74: refuse saving an empty pack (D-82); a picture over the pack limit gets the same kind of message as a sound. T-76, T-79: a restore also undoes later edits and replaces settings, but the LLD asks for a yes only when tasks are removed. Ask the owner whether it should always ask (recommended).
- T-91: see the late line on the emulator, then tick its first criterion. LLD 7.5 redraw triggers need the new alarm.
- Checklists M2, M4, M5 and the skill are in main. T-63: finish the emulator steps still open. Ticked tasks of an earlier day cannot be opened on any screen (by design, rank.ts).
- T-90: look at a message above a sheet on the emulator (200% text, landscape, keyboard open), then tick its third criterion. Later: collapsable={false} in Panels.tsx too; a tap on the message over a short sheet closes the sheet.
- T-69, for later: ask canPin() again when the app comes back to the front, and test reopening Settings; LLD 6.1 needs setHideNamesOnWidget.
- T-68 docs open: LLD 13.1 canPin, 13.2 "Already done" (D-61). The 5 s timeout and the string wiring have no test.
- T-67 docs open: CONVENTIONS section 1 lists "Already done", "Done: {title}", "Not done: {title}"; LLD 13.2 still describes the plain widget and 44 dp rows. taskgit scope on Windows only reports, it does not revert: check its list by hand.
- T-66: over 50 tasks on one day the widget counts too few as done; a fix needs an LLD and format change (owner). LLD 13.2 needs a line for D-78.
- T-60, for later: useSavedSetting.ts:24 can briefly show an older value when a save fails right after another one. First emulator look at M4 (main with T-58): 2 real tasks rang within 0.4 s with the app process gone, picture and buttons right.
- T-44: T-49 must allow reconnecting to the old database while changes are unsent; T-47/T-52: LLD has no state for "online but the read failed" (words exist); T-52: show "Synced with Notion" only if nothing failed or waits.
- T-65 follow-ups for T-66: renumber `order` in widget-cases.json (timed task first), its expected rows and WidgetTickTest together, then drop `byTask` in widgetSnapshot.test.ts; add a Jest test for the 50-row cap. Known: over 50 tasks on one day the done count is too low (needs an LLD change).
- T-62: SPEC F-5 says "the backlog is listed", built is the 8 most pressing (D-75). A failed add freeing Finish has no test of its own.
- T-61: the setup sheet is reachable only once T-60 is in; its emulator steps are run then.
- T-45: LLD 5.1 needs D-74. T-47/T-48: check the lease before writing (one request can take about 2 min 9 s), stop on `busy`, handle `row: null`, catch KeyVaultError separately. T-49: call cancelWaits() on connect and disconnect; a connect right after can still answer busy.
- T-89 follow-ups with T-60: a test for two different reminders in a row (useReminderState.ts:42-52), the system-bar inset counted twice from 1200 wide (Shell.tsx, Panels.tsx), LLD 9.5 needs the 2 s wait.
- T-58 follow-ups: "Remind me in 1h" promises a time while reminders are off (taskActions.ts, with T-60); the Backlog row shows "Reminder at" on a called-off day (rowWords.ts, with T-60); T-61: status() can reject and has no time limit; LLD 639 and 752 as-built notes. T-59 needs no wiring for the plan: emulator checks and versionCode only.
- Approved by the owner (D-86), base_json: store Notion's row plus the phone's day and time (`Agreed`, src/domain/sync/mapping.ts) instead of the row only (LLD 3.3, 5.2). No migration needed. T-47/T-48: keep the phone's own day and time after settle/send_local, always take puns from Notion's row, skip an update with no changed columns. T-76: restore needs its own Source path. LLD 5.2 needs D-71.
- T-56: the words are in src/domain/textReminders.ts (text.ts is near its size limit); LLD lines 37 and 671 and CONVENTIONS line 20 need a line. tests/ui/nav/links.test.ts needs a today?task= case (T-89).
- T-57: its emulator criteria are checked with T-59 (steps in .results/T-57). Open: a notifier test for the picture and the link classes; look if The Crew picture is cropped (step 2); LLD 13.2 and the class table need the saved-state rule and the two new classes; the small T-09/T-10 leftovers are not done.
- Phone (Galaxy S24): P1, P3, P4 passed; P2 2 and 7 min on time, 60 min to repeat; P6 started; P5 open. T-88: emulator look open; DESIGN.md (danger colour) and LLD 9.1 (back asks) need a line at the as-built sync.
- M4 re-planned (D-57): start T-56 and T-57 together, contracts in LLD 4.1, 4.5, 6.1, 6.2, 7.1, 13.2. T-89 is new (reminder messages in the app).
- T-39, for later: review 2 minors n-1 and n-2; m-7 (when `select` resolves) with M6; TalkBack not tried on a device. Phone (Galaxy S24, Android 17): T-14 key and values done; P1 passed on 2026-12-25, P2 running. The M1 build for the phone is in ~/projects/daily-backlog-phone.
- Phone tests with the owner started 2026-12-25: key made and signing values typed (T-14); connecting the phone is next.
- T-35, for later: undo works for 0.7 s after a task leaves the list; merge the duplicate useEnter and title parts of T-35 and T-36.
- T-34, for later: the orange due words in Today on a solid patch wait for the owner (D-53 says white); 4 small points in review 2 of T-34; animated pack pictures and TalkBack not seen on a device; speed not measured with the real lists yet.
- T-36 merged after the owner's yes to "Later" (D-58). The three reminder answers for T-58 are in (D-60 to D-62). T-88 (discard question) added.
- T-38, for later: title and notes are counted differently (review 2, minor 4); new owner-visible words "Shorten the notes to save."; TalkBack not tried on a device yet.
- T-37, for later: move PickerField out of DeadlineField.tsx into its own file; useWhen.ts:44/76 and AddSheet.tsx:51-54 minors in review2; LLD 1.5 title count is UTF-16 (decision 7); not seen on a device yet: date dialog in landscape, time dialog, TalkBack.
- T-22: the code is on main and T-34 may start (D-53, D-54 recorded). Still open: numbers per picture with the T-21 page, and a look at the #757575 outlines on the emulator with T-35 and T-37.
- T-86, still to see on a device: themed icon, the icon on the start screen (Android 12+), and ic_notification in a real notification (emulator, once T-59 arms alarms; the M2 app arms none).
- T-33, for later: after Android ends the app in the background, a return from Recents may replay the old start link (harmless, back undoes it): note it in T-41, clear the intent natively in T-57. T-35 and T-36 call useNow once per screen. Fields: TextField and DeadlineField outlines use colors.control (T-22).
- D-57: before M4 starts, the planner updates the "Depends on" lines of T-56 to T-62 (T-55 is no longer needed) and lists what in M4 touches sync (background job, evening sync) and so waits for M3. The three open questions for the owner (snooze after Call it a day, task already done or gone, saved but reminders not updated) must be answered before T-58.
- T-34, from the T-22 review: Review link white and underlined, day pills orange on a solid card fill (show the owner a picture), left-over block and errors white; keep the today-screen testID. Documents to update for D-53 and D-54: SPEC 129 and 204, DESIGN 15, 28, 55, LLD 903, 905, 907.
- T-40, for later: LLD 11.2 and CONVENTIONS 2 need the speed test; the M4 backup task must keep the speed test app out of the real backup folder; T-41 removes only app.dailybacklog.speedtest.
- D-53 and D-54 are built after T-33 is merged, before T-35 to T-39 use the outline colour. The owner chose the contrast from calculated numbers; the check on the owner's own phone (T-18) is still open.
- D-51 (a link never closes a sheet with unsaved text) and D-52 (speed test app has its own id) are taken and get recorded with T-33 and T-40.
- M2 as-built sync: the exact LLD and CONVENTIONS changes for T-31 are in its report, section "Rework 1" (PackReader, SoundFiles removed, publisher uses soundFor).
- T-74, from the T-31 reviews: `PackReader.forget` drops the whole running read, so a pack imported at that moment can be missing for a short time (remember removed ids and filter them out; test an import during a read); an import that never answers blocks the Characters queue until restart.
- T-33 adds `actions`, `characters`, `dialogs`, `store` and `clock` to `Services` and catches ERR_DIALOG. T-86 names its files assets/icon/{foreground,background,monochrome}.png.
- T-22 contrast, from T-32: #333333 on #1F1F1F 1.30 (switch off, outlines), toast edge about 1.45, white knob on accent 3.12, disabled accent 1.91.
- T-33, from the T-32 review: one toast state in the shell, drawn inside the Modal while a sheet is open; turn off the left/right swap; old minors 7 and 8 (src/ui/hooks/useLiveReducedMotion.ts joins its files). Emulator, with the first screen that uses them: components at 100% and 200% text, 320 dp wide, 44 dp targets.
- T-32 is merged with one criterion open: font files. When the owner says yes: add BricolageGrotesque-ExtraBold.ttf and Figtree-{Medium,SemiBold,Bold}.ttf to modules/backlog-native/android/src/main/assets/fonts/, the two OFL texts to assets/fonts/, set FONT_FILES_PRESENT=true in src/ui/theme/fonts.ts and drop the system font test.
- Owner: may the font files (Bricolage Grotesque, Figtree) be downloaded from the Google Fonts GitHub page? T-32 is built without them.
- From the T-27 review: T-38 hands back the stored text for an untouched field; T-50 asks for a sync when a drain changed something; T-48/T-50 get a time limit for native calls; T-58/T-59 file lists need publisher.ts, tests/services and handover.test.ts to remove REMINDERS_BEFORE_M4.
- Owner, before M4: should a snooze after Call it a day ring; what to say for a task that is already done or gone; how to tell that a change was saved but the reminders were not updated.
- LLD 1.1, 4.1 and 4.2: copy "Final rules" and the signatures from the T-27 report (TITLE_MAX, NOTES_MAX, textLength, titleOf, notesOf, clockAt; ActionDrain takes clock, TaskActions takes drain).
- LLD 9.6 needs D-47 and the pupil rule as built. ui/crew and ui/today import each other: tidy when T-34 builds the real Today.
- From the T-30 review: T-31 wires addIncluded, keeps the exception for the M1 sound folder until the owner answers, moves the publisher from newest to soundFor (packs loaded first, also for taps with the app closed) and splits the reading part out of the characters service; T-58 does the pack art in src/services/widgetSnapshot.ts and tests soundFor; T-74 uses the exclusive queue and splits the class first. LLD needs the PackStore and PackFiles ports.
- Owner: may the new version delete the app copy of the sound chosen on the M1 test screen? Until then the clean-up in T-30 keeps it.
- Emulator, once T-31 or T-37 opens the date and time dialogs: greyed days before the minimum, dark look, and the date dialog in landscape (if it is cut off, lock the orientation while it is open). The screen that opens them must catch ERR_DIALOG. LLD 13.1 and CONVENTIONS need ERR_DIALOG and the dialogs package.
- From the T-24 review: T-27 adds the title and notes length limits of LLD 1.5 (src/domain/task.ts, with a test; signatures to LLD 1.1); T-34 passes only tasksOn(tasks, now.day) to characterView and tests it with a left-over task; T-56 looks at day.ts in the two daylight-saving hours.
- Where Call it a day is built: with 200% text in a short window the header links can be reached but are already dim.
- Emulator, with T-30 or T-31: measure memory for a 64-megapixel interlaced PNG, lossless WebP and progressive JPEG, and look at the outlines of a 3400 px still scaled to 1000 (if jagged, halve in steps in `AndroidPictureCodec.writeWebp`). LLD 8.5 and 13.2 need D-46.
- T-20 must also edit scripts/check.sh: remove the skip for a missing crew.json; and compile the Android vectors once.
- T-33 (app shell): with 3-button navigation and the phone in light mode the back/home bar is light with white icons, so they cannot be seen (AppTheme is DayNight). Make the app theme always dark in our own config plugin, without a new package, and check it on the emulator.
- For later tasks: T-27 and T-37 pass `today` to the changed words and T-27 calls `enqueue` in drain and actions; T-30 needs a port for the pack tables; T-33 uses `startingText`; T-47/T-48 need ports for sync columns and a plain outbox read; remove `buttonLabels` from text.ts; a database newer than the app is opened without refusal (decide in M6); LLD 9.6 needs D-44 and the 100 dp floor, 8.6 needs D-45, SPEC F-3 the past-day words.
- Owner: pun patterns match inside words ("Buy bread" gets the reading puns). Recommended: match whole words only.
- Owner, before T-48 (stored data): add nullable `outbox.sent_title`? Without it a task renamed or trashed while its create is being sent can leave a second or lost Notion page. Recommended: yes.
- M1 as-built sync also needs LLD 13.2, 13.5, 13.6: reminders are one app group with a silent summary, `DismissReceiver`, and "missed" means more than 60 s late (T-87, D-41).
- M1 proofs passed on the emulator with ca04e7e. Not covered there: a locked phone before its first unlock, a maker's battery saver, how sounds sound.
- Emulator (D-35) found: Android 16 bundles an app's second loose notification and silences it before it rings, so a reminder is mute while an earlier one is unanswered. Fix is T-87; T-14 to T-16 on the owner's phone wait for it.
- M1 as-built sync, LLD 15 (P2): Android refuses `force-idle` while an alarm-clock reminder is under an hour away, so P2 is "left alone with the screen off", not forced deep idle.
- Owner choice open: the three reminder buttons are cut off on Android 16 ("DONE AND D…"); shorter default words are needed. Offer options, do not choose.
- Small points left from T-11 (the proof screen is deleted in M2): check on a device that local times are right around a clock change (`dates.ts`), and before M6 that a failed save cannot remove a sound file in use (`proofSetup.ts`).
- `check.sh` now runs without `CHECK_NO_COVERAGE` everywhere.
- M1 as-built sync: LLD 3.3 (FULL), 6.2 (which alarms take the 400 places), the ports in D-40.
- Small points left from T-10: T-58 (watchdog at about 15 s, a test that the nearest of 400+ alarms stay, a narrow `quietPast` gap), T-27 (giving up twice around midnight can ring the earlier day's reminder), T-57 (an alarm silenced under a wrong clock stays silent).
- T-10/T-11: a character sound needs a published snapshot with `connected: true`, today's entry and `sounds`; otherwise the default sound plays (matters for proof P6).
- T-57: the three minors left from T-09 (no limit on preview `prepare()`, a failed close is not logged, one test reads source text).
- Emulator (D-35): `backlog-test`, Android 16. Start it only when no Gradle build runs, because memory is tight: `emulator -avd backlog-test -no-window -no-audio -no-snapshot -no-metrics -port 5554`; stop with `adb -s emulator-5554 emu kill`.
- M1 as-built sync, LLD 7.4 and 13.2: D-36; a publish keeps a held reminder during the undo time; Snooze or Tomorrow on a done task only closes the reminder.
- Known and accepted (T-08): after midnight a tick cannot be undone if the new day lacks the task; a clock set back ends the undo time early; a reminder on screen stays after a widget tick until T-10 publishes.
- Night of 2026-12-25 (D-34): tasks approved under this rule are marked "approved under D-34" in TASKS.md. The rule ends when the owner is back; then every card goes to the owner again.
- The M1 gate (T-16) is first run on the emulator (D-35). M2 is merged only after it passes there. Results are marked "emulator only"; T-14 to T-16 stay open for the owner's phone.
- Known and accepted: a very fast double tap can remove the confirmation; a reminder due while notifications are off is not shown later; reminders show the task title even when names are hidden on the widget (SPEC F-10 covers the widget only).
- M1 as-built sync, LLD §13.3 gets the D-32 sentence.
- No build is installed on the phone before T-07 is merged: until then a fired alarm shows nothing.
- T-08: add the `BacklogWidgetProvider` receiver to the manifest, pass `heightDp = null` (not 0) when Android gives no height, read the widget state in one transaction.
- T-07 or T-08 (backend-coder): declare `tests/fixtures/shared` as an input of the Kotlin test task in `build.gradle`.
- T-13, T-16: the widget lists tasks only from about 116 dp height, so the owner has to make it taller than 4 × 2 for the tick proof.
- M5 widget: tell screen readers whether a task is done (new words need the owner), and drop the late colour on a ticked row.
- T-15: check that all six `crew_*.wav` files are in the release APK (keep rule from T-05).
- M1 as-built sync, LLD: §13.2 rule 3 gets the D-31 sentence; §7.1 says `movedLine` is the text for a move to that entry's day; §11.2 says step 2 adds `--ignore-scripts`, step 3 uses `npx --no-install` and `--no-install`, and a new package that needs its install script is a Tier 1 decision.
- T-15: unset `CHECK_NO_COVERAGE` before the build; it is the first real `npm ci` and end-to-end run.
- Later: storing `rungAt` in `payload_json` removes two rare cases where an old notification keeps dead buttons (T-02, review 2).
- LLD §3.1 needs `TaskStore.setting` (D-30) at the M1 as-built sync.
- LLD §0.5 and §13.2 need the D-28 permissions at the M1 as-built sync.
- New worktrees need a full `node_modules` copy from the main checkout. Do not skip folders named `build`: many packages ship their code there. Only `android/build` and `android/.cxx` are build output.
- No devops agent and no CI (D-12): at handover, skip the devops step. Checks run locally with `scripts/check.sh`.
- The spec and design were finished and approved by the owner before setup. No interview and no wireframes: `docs/design/prototype.html` replaces them.
- The repo is public. Never commit `character-pack/`, the Notion key, or the Notion database ID. The real ID goes only in the owner's installed copy of the skill; the repo copy keeps `REPLACE_DURING_SETUP`.
- The owner's own pack file in `character-pack/` exists only in the main checkout on the owner's PC. Release builds run there so they include it.
- Commits in this repo use the owner's GitHub no-reply address.
