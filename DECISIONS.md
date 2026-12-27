# DECISIONS — daily-backlog

## Tier 1 — decided by the owner
| ID | Date | Decision | Chosen | Alternatives | Task |
|---|---|---|---|---|---|
| D-01 | 2026-12-24 | Repo | daily-backlog, public | private | intake |
| D-02 | 2026-12-24 | Approval mode | batch-low-risk | every-task | intake |
| D-03 | 2026-12-24 | Look | docs/design/prototype.html is the approved look: layout, scroll effect and animations | - | intake |
| D-04 | 2026-12-24 | Build | APK built on the owner's PC, no cloud build service | cloud build | intake |
| D-05 | 2026-12-24 | Character packs | F-12. character-pack/ is git-ignored and never committed, uploaded or published | bundling in the repo | intake |
| D-06 | 2026-12-24 | Notion database | Created only after the owner says yes | create during setup | intake |
| D-07 | 2026-12-24 | High-level design | Approved: 12 modules, 6 milestones, M1 phone proofs as a gate | request changes | plan |
| D-08 | 2026-12-24 | Tasks more than 6 days ahead | "Later" group at the bottom of Week | keep hidden until their week | plan |
| D-09 | 2026-12-24 | Sensitive tasks typed in the app | Always use puns; no word list. Claude still sets Plain labels for sensitive tasks it adds | built-in word list | plan |
| D-10 | 2026-12-24 | Restore | List the tasks that would be removed and ask first; done tasks outside the backup range are left alone | never remove tasks | plan |
| D-11 | 2026-12-24 | Late line with task names hidden | "One task is still waiting." No task name on the widget | name the task | plan |
| D-12 | 2026-12-24 | Build team | backend-coder, frontend-coder, tester, reviewer, debugger, docs | devops (left out: no CI on GitHub, checks run on the owner's PC) | plan |
| D-13 | 2026-12-24 | Detailed design | LLD, conventions, scopes and package list approved; edits in the same minute: the phone wins | request changes | plan |
| D-14 | 2026-12-24 | Reminders and widget | Own Kotlin module for both | expo-notifications, react-native-android-widget | plan |
| D-15 | 2026-12-24 | Alarm type | setAlarmClock: on time, shows an alarm icon | while-idle alarms, no icon | plan |
| D-16 | 2026-12-24 | Expo version | SDK 58 now | wait for SDK 59 | plan |
| D-17 | 2026-12-24 | Android cloud backup | allowBackup false | on | plan |
| D-18 | 2026-12-24 | App id | app.dailybacklog, permanent | an id with the GitHub name | plan |
| D-19 | 2026-12-24 | Install plan | Approved: JDK 17, Android command-line tools and SDK parts, Gradle, project packages. The owner accepts the Android SDK licence personally | change or cancel | plan |
| D-20 | 2026-12-24 | Extra development packages | @react-native/jest-preset 0.88.2, @react-native/metro-config 0.88.2, @jest/globals 30.5.2 | - | plan |
| D-21 | 2026-12-24 | Signing password | Saved in the user-level Gradle file, outside the repo (LLD §0.5). The owner types it there; agents never open that file | typed at each release build | plan |
| D-22 | 2026-12-24 | CMake version | Passed by the project scripts, not a user-level file (changes LLD §11) | user-level Gradle file | plan |
| D-23 | 2026-12-24 | Notification sounds | Each character has its own sound: an optional sound per state in a pack, played by reminders, the morning summary and the evening review | one sound per kind of notification; a sound per task | plan |
| D-24 | 2026-12-24 | Android CLI | Kept. The owner ran the SDK install personally, with usage metrics off for that command; only android-sdk-license is present | remove it and use an older sdkmanager | plan |
| D-25 | 2026-12-24 | Plan | 85 tasks in 6 milestones plus handover approved; milestone 1 starts | start later; request changes | plan |
| D-26 | 2026-12-24 | App icon | An original icon in dark gray and orange that matches The Crew; the owner approves it before use | default icon | plan |
| D-27 | 2026-12-24 | Draw over other apps | SYSTEM_ALERT_WINDOW is removed from the app | keep the template default | plan |
| D-28 | 2026-12-25 | Library permissions | Allow ACCESS_NETWORK_STATE, FOREGROUND_SERVICE and the app-private receiver permission; block USE_BIOMETRIC and USE_FINGERPRINT. Saving the Notion key is tested on the phone (M3) | allow all five | T-12 |
| D-30 | 2026-12-25 | Reading a setting | `TaskStore.setting(key)` reads one saved setting without raising `store_seq` or notifying | settings readable only inside `mutate` | T-01 |
| D-31 | 2026-12-25 | No second ring after undo | A task or snooze reminder that has already rung and was due under 60 minutes ago is kept as held when it leaves the plan, so an undo or reopen never rings it again | ring again | T-02 |
| D-32 | 2026-12-25 | Remembering armed alarms | `kv` also holds `armed`, the ids last handed to Android, so that alarms that left the plan can be cancelled | not stored | T-06 |
| D-33 | 2026-12-25 | React Native in the native module | `build.gradle` names `com.facebook.react:react-android`, already in the app; no new package, no version change | none | T-07 |
| D-34 | 2026-12-25 | Working while the owner is away (one night) | Low and medium decisions, including approving tasks that pass every check and review, take the recommended choice and are listed for the owner. High-stakes ones wait: new packages or permissions, stored data format, security and privacy, deleting data, scope changes, keys, Notion, the phone proofs | wait for every approval | all |
| D-35 | 2026-12-25 | Test on a virtual phone | Google emulator 37.3.10 and the plain Android 36 x86_64 image (no Play Store, no account) on the build PC. Test builds use a throwaway key and never include the owner's pack. Emulator results stand in for the owner's phone steps, so later work can go on. The owner's own phone still has to pass them before the app is relied on: battery limits, sound and touch differ there | wait for the owner's phone | T-14 to T-16 and later phone steps |
| D-36 | 2026-12-25 | Fast double tap on the widget (under D-34, owner to confirm) | A second tap undoes a tick only once the filled tick is drawn; before that it is ignored | any second tap undoes | T-08 |
| D-37 | 2026-12-25 | Slow or stuck sound files (under D-34, owner to confirm) | Copying a chosen sound stops after 15 seconds, says the file is not usable and keeps the old sound; at most 3 stuck files, then sounds cannot be added until the app restarts | no limit | T-09 |
| D-38 | 2026-12-25 | Saving to disk (under D-34, owner to confirm) | `synchronous=FULL`, so a power cut cannot lose a tap; no change to the stored format | NORMAL, slightly faster | T-10 |
| D-39 | 2026-12-25 | Late reminders after midnight (under D-34, owner to confirm) | As LLD §6.2 says: a reminder of an open, unmoved task stays after midnight, and every one missed while the phone was off shows once, however old | drop reminders of past days | T-10 |
| D-40 | 2026-12-25 | Two small ports (under D-34) | `Logger` (codes only, 200 entries at most, no task text) and `SoundFiles` (lists the sound folder) | call the adapters directly | T-10 |
| D-41 | 2026-12-25 | Reminders share one group (under D-34, owner to confirm) | The app groups its reminders under a silent "Reminders" header, because Android 16 silences an app's second loose notification. With several waiting, the buttons are one tap further away | leave them loose, and silent | T-87 |
| D-42 | 2026-12-25 | Which version the owner tests (under D-34) | Tag `m1-phone`: the last version with the M1 test screen, which T-17 removes from main | hold back T-17 until the phone tests | T-14 to T-17 |
| D-43 | 2026-12-25 | Rule D-34 goes on | The owner, awake again, asked to continue with every task that is not blocked until they return. D-34 stays in force until then | stop | all |
| D-44 | 2026-12-25 | Small design additions in M2 (under D-34, owner to confirm) | Scroll header moves by `max(0, y - max(0, helloH - V))`, so all of it can be reached in landscape; toast "Marked as not done"; from 7 days ahead a day shows its date ("Schedule for Thu 31 Dec"); "That day has passed..." for a past day | as first written | T-17, T-23 |
| D-45 | 2026-12-25 | Eye positions of The Crew (under D-34) | The art generator writes `crew-eyes.json`, checked with the art | typed by hand | T-19, T-20 |
| D-46 | 2026-12-25 | Picture and pack reading, additions to the LLD (under D-34, owner to confirm) | Imported pictures also carry `mirror`; the `SavedPicture` fields and `PictureRejectedError` as built; a storage failure ends an import, only a bad sound is dropped and counted | as first written | T-28, T-30 |
| D-47 | 2026-12-25 | Pupils of The Crew (under D-34, owner to confirm) | Pupil travel is limited per eye, so a pupil never leaves its white; only the lion is affected, drawings unchanged | as in the prototype, slightly outside | T-20 |
| D-48 | 2026-12-25 | Order of taps and changes (under D-34, owner to confirm) | A recorded `tomorrow` tap older than the last change of the task changes nothing; a `changed_at` later than now is ignored; an edit cuts only text the owner changed | the older tap wins | T-27 |
| D-49 | 2026-12-25 | Unused sound code from M1 (under D-34, owner to confirm) | The `SoundFiles` port, `ExpoSoundFiles`, its fake and their tests are removed; the M1 sound folder on the phone stays until the owner decides | keep them for a later task | T-31 |
| D-50 | 2026-12-25 | Who approves (owner, in chat: "Yes, keep approving") | D-34 stays in force now that the owner is back: the orchestrator approves low and medium risk work that passes every check and review; high-stakes decisions stay with the owner. Replaces the end date in D-43 | every task to the owner | all |
| D-53 | 2026-12-25 | Text over the character (owner, in chat, from pictures) | The see-through part of the card goes from 50% to 65% solid, and small text and done titles over it are white: at least 5.1 to 1 over any picture, even pure white | 50% with gray text (2.0 on the snail); 50% with white text (3.2 at worst) | T-22, T-34 |
| D-54 | 2026-12-25 | Outlines of controls (owner, in chat, from pictures) | The switched-off switch and the outlines of buttons and day choices are #757575 in place of #333333 (3.6 to 1 on the card); plain divider lines stay | keep #333333 (1.3) | T-22 |
| D-55 | 2026-12-25 | App icon design (owner, in chat, from pictures) | C, the peeking snail looking over a task list; the owner still approves the final preview before the files are added | snail with a tick, sleepy snail, shell tick | T-86 |
| D-52 | 2026-12-25 | Speed test is its own app (under D-50, owner told) | `app.dailybacklog.speedtest`, "Backlog speed test", own link scheme, no private pack | share the real app's id, which could mix or delete real tasks | T-40 |
| D-56 | 2026-12-25 | App icon, final version (owner, in chat: "yes i approve") | Version B "Big eyes" of the peeking snail, with the matching one-colour and notification icons | version A "two rows" | T-86 |
| D-57 | 2026-12-25 | Reminders before Notion (owner, in chat: "yes, start the reminders right after the screens") | M4 work that needs neither Notion nor the phone starts after the M2 screens (T-34 to T-39) and is tested on the emulator; the owner's phone tests stay required before the reminders are relied on; Notion (M3) still waits for the owner's yes | keep the order M3, M4, M5 | T-56 to T-62 |
| D-51 | 2026-12-25 | A link never closes a sheet with unsaved text (under D-50) | The sheet and its text stay | open the link and lose the text | T-33 |
| D-58 | 2026-12-25 | "Later" group in Week | keep as shown: tasks more than a week away, hidden when empty | - | T-36 |
| D-59 | 2026-12-25 | Closing a sheet with unsaved text (Back, Close, a tap beside it) | ask "Discard what you typed?" with Keep writing and Discard | close without asking | T-88 |
| D-60 | 2026-12-25 | Snoozed reminder after "Call it a day" | does not ring | rings anyway | T-58 |
| D-61 | 2026-12-25 | Tapping a reminder for a task already done or deleted | short message: "Already done" or "This task is gone" | open Today without a message | T-58 |
| D-62 | 2026-12-25 | A change is saved but its reminder is not updated | short message in the app and an automatic retry | stay silent | T-58 |
| D-63 | 2026-12-25 | Due words in Today's list | due within 2 days and overdue stay orange, on a solid patch; the rest is white (adds to D-53) | all white | T-34 |
| D-64 | 2026-12-25 | "Remind me in 1h" tapped after "Call it a day" | stays quiet and says "Saved. Reminders are off for today." | rings anyway | T-56 |
| D-65 | 2026-12-25 | Words when a change is saved but the reminders are not updated | "Saved, but your reminders aren't up to date. Trying again.", a small line above the tabs that stays until they are; the owner sees a drawing first | a message that goes after some seconds | T-56, T-89 |
| D-66 | 2026-12-25 | Words of the test reminder | "Test reminder", "This is how your reminders will look and sound." | - | T-56 |
| D-67 | 2026-12-25 | Look document (docs/DESIGN.md) | three edits so it matches D-53, D-54 and D-63, made by the orchestrator with the owner's yes | leave it | M4-docs |
| D-68 | 2026-12-25 | Go through all tasks without waiting for the owner; texts and drawings by the recommended choice; emulator looks in batches; later tasks may be built before owner phone steps | Wait at each owner step | The owner: "speedrun properly through all tasks without me". The Notion database, new permissions or packages, deleting data and the phone proofs still wait for the owner | all |
| D-69 | 2026-12-25 | The discard question also asks after a changed day, time or deadline, with the same words; Discard uses the danger colour | Text only | The change would be lost too | T-88 |
| D-70 | 2026-12-25 | New words for Settings, Reminder setup, Evening review and Plan tomorrow as built in src/domain/textReminders.ts; the row for exact alarms is called "On-time reminders" | Ask the owner first | D-68; the owner sees the list at the end and can change any of them | T-56 |
| D-71 | 2026-12-25 | With a change unsent, only the 6 columns an update sends count as "Notion changed" (title, day, deadline, done, done on, notes) | Every column counts | A later pun approval must not throw away an unsent tick | T-46 |
| D-72 | 2026-12-25 | A reminder update that never answers is not retried until the app restarts, and a just-passed new time may ring once if the app is killed before the update | A time limit on every update | Rare, no data lost, as LLD 4.4 says; looked at again if the emulator shows it | T-58 |
| D-73 | 2026-12-25 | The "not up to date" line is a thin strip above the tabs, shown after 2 seconds behind; drawing chosen by the orchestrator | Wait for the owner to see the drawing (D-65) | D-68; the owner sees the drawing at the end and can change it | T-89 |
| D-74 | 2026-12-25 | Three additions to LLD 5.1: `NotionApi.skewMs()`, `NotionApi.cancelWaits()`, and `getPage().row` may be null for a moved page | Keep the contract as written | Needed for the conflict rules, for disconnecting and for moved pages | T-45 |
| D-75 | 2026-12-25 | Plan tomorrow lists the 8 most pressing backlog tasks, as in the prototype; a full tomorrow warns and still adds; "Another day" from the review starts with no day | List the whole backlog (SPEC F-5 wording) | A short list suits the evening; the owner is told and can change it | T-62 |
| D-77 | 2026-12-26 | Words for Notion as built in src/domain/textSync.ts; disconnect says that tasks stay on the phone and in Notion, and how many unsent changes will not reach Notion | Ask the owner first | D-68; the owner sees the list at the end and can change any of them | T-44 |
| D-76 | 2026-12-25 | With the Reminders switch off: snooze says "Saved. Reminders are off.", Call it a day "Done for today. Reminders are off.", Keep going after all "You're back on. Reminders are off."; the Backlog shows no reminder time | Keep the old words | They promised reminders that do not come | T-60 |
| D-78 | 2026-12-26 | A large widget with nothing to list (not set up, nothing planned) shows the walk with its message | An empty list | LLD 13.2 does not say; an empty box looks broken | T-67 |
| D-79 | 2026-12-26 | TalkBack reads "Done: {title}" and "Not done: {title}" on the widget; rows and ticks are 48 dp high | 44 dp (LLD 13.2), title only | Easier to tap, and hearing the state is needed to use it | T-67 |
| D-80 | 2026-12-26 | `WidgetHost` also has `canPin()`, false on any failure | Always show Add widget and explain after a press | T-69 may show the row only where the launcher allows it | T-68 |
| D-81 | 2026-12-26 | A task is late once its own minute is over, in the app and on the widget; the widget redraws then with an alarm that does not wake the phone. The T-91 criterion of 5 seconds, written by the orchestrator, was reworded to this | Late from its own minute on | LLD 1.4 already says `time < now`; no battery cost | T-91 |
| D-82 | 2026-12-26 | Saving a pack with no picture and no sound is refused: "Add a picture or sound first" | Save an empty file | Import refuses an empty pack file, so it could never be used | T-72, T-74 |
| D-83 | 2026-12-26 | A still WebP in a pack file is kept byte for byte if it is whole, at most 1000 px and 4 MiB, and holds only picture chunks; saving a pack never overwrites a file, it adds "(2)" | Compress each picture again at every import; replace the file | The same pack stays the same after saving and importing; no file of the owner is lost | T-73 |
| D-84 | 2026-12-26 | A second tap on Play stops the sound: the native `stop()` answers whether one was still playing (§13.1) | Start again at each tap; store the length | LLD 8.7 already says a second tap stops it | T-78 |
| D-85 | 2026-12-27 | LLD 5.3 A, B and D: an unsent `full` change (a restore) is never removed by a read, is compared on all 12 columns, and a create always carries Source "App" first | Leave the sync design as it was | A restored task whose page is still in the Notion trash would be lost | T-76, T-47, T-48 |
| D-86 | 2026-12-27 | `base_json` holds Notion's row plus the day and time the phone showed for it (`Agreed`, src/domain/sync/mapping.ts). Answered by the owner | Notion's row only | A task keeps its day and time when the owner travels; stored on the phone only, no migration | T-47, T-48 |
| D-87 | 2026-12-27 | Restored tasks are always kept and sent to Notion. When Notion returns no rows, tasks with an unsent `full` change don't count for the question, are not removed by Remove, and are sent. A restored task whose page moved to another database gets a new page in Backlog, as after a 404. Answered by the owner | Remove deletes them; a moved page stays `failed` | A restore matters most when Notion is empty | T-47, T-48 |

## Tier 2 — decided by agents (overrule any time)
| ID | Date | Decision | Chosen | Agent | Task |
|---|---|---|---|---|---|
| D-29 | 2026-12-25 | A fade shorter than one sample is refused, not lengthened | refuse with a message | debugger | T-04 |
