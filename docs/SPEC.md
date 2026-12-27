# SPEC — daily-backlog

> Written from the owner's answers on 2026-12-24.
> Lines marked *(assumed)* were not chosen by the owner and can be changed on the spec card.
> Design: `docs/DESIGN.md` (rules) and `docs/design/prototype.html` (working prototype of every screen; open it in a browser).

## 1. Goal
A personal Android app that shows one person's backlog, lets them give tasks to days, and reminds them until each task is done or deliberately moved. It is the "face" of the owner's chats with Claude: the owner tells Claude what needs doing, a skill makes Claude write it to a Notion database, and the app reads that database. The app never calls an AI service, so chatting costs nothing beyond the owner's Claude plan. Ordinary to-do lists fill up and get ignored; here every unfinished task gets a decision, and a character reacts to the day's progress.

## 2. Users
| User | What they want | How often |
|---|---|---|
| The owner, on an Android phone | See today, get reminded, tick things off, plan tomorrow | Many times a day |
| The owner, chatting with Claude on any device | Add, move and review tasks by talking | Several times a day |

There is one user. The PC view of the backlog is Notion itself.

## 3. User stories
| ID | As the owner, I want to… | So that… | Acceptance (checkable) |
|---|---|---|---|
| US-01 | tell Claude about a task and have it saved | capturing is just talking | "Dentist Friday at 5:30, and cancel the gym sometime" creates one task on Friday 5:30 PM and one without a day. Claude replies with what it added and the puns it suggests |
| US-02 | see tasks added in chat inside the app | the app reflects our chats | The task appears within 5 seconds of opening the app or tapping Sync now, marked "Added from chat" while it is in Backlog |
| US-03 | add a task in the app by typing only a title | I can capture without chatting or internet | Tap +, type, tap Add. The sheet stays open and empty for the next task |
| US-04 | give a task a day and an optional time | it becomes a plan | It leaves Backlog and shows under that day in Today or Week, or in Week's "Later" group when the day is more than 6 days ahead |
| US-05 | see today's tasks on one screen | I know what to do now | Tasks are in ranked order (F-11), finished ones at the bottom, with "2 of 5 done" |
| US-06 | see the next 7 days | I can balance them | Week shows today plus 6 days, then a "Later" group at the bottom with tasks planned further ahead, by day and then in ranked order (F-11). "Later" is hidden when it is empty. Tapping a task opens it |
| US-07 | be warned when a day already has 5 tasks | I plan days I can finish | Adding a 6th shows "Friday already has 5 tasks" with Pick another day / Add anyway. It never blocks |
| US-08 | get a reminder and act on it | I don't have to open the app | The notification has done, snooze and tomorrow buttons that work with the app closed and offline |
| US-09 | have Claude think up a pun for each task and check it with me | the buttons feel fun and personal, and never miss the mark | Claude shows new puns for "Book dentist appointment" and asks if they are fine. Only approved puns reach the buttons. The rules in F-7 hold for every task |
| US-10 | get a morning summary | I start knowing the plan | At 8:00 AM: today's task count and the first task |
| US-11 | review unfinished tasks each evening and pick tomorrow's | nothing rolls over silently | At 9:00 PM a notification opens the review. Each task needs one choice, then backlog tasks can be tapped into tomorrow |
| US-12 | see a character that changes with my progress | finishing tasks feels rewarding | The picture and line follow the table in F-6 |
| US-13 | call it a day | I can stop without guilt or lost tasks | Today's remaining task reminders stop, the "given up" picture shows, unfinished tasks wait for the review, and Keep going after all reverses it. A reminder snoozed that day doesn't ring either |
| US-14 | use my own character pictures | the app is mine | My six characters are in the app as a pack from the first start. In Settings, Character, I can switch packs, and change or mirror any picture |
| US-15 | edit a task, or mark it done or not done | plans change and mistakes happen | Changes show everywhere, reach Notion, and move or cancel the reminder. If a change is saved but the reminders are not updated, the app says so and tries again by itself |
| US-16 | be asked before a task is deleted | I don't lose one by accident | "Delete this task?" names the task. Cancel changes nothing |
| US-17 | connect the app to my Notion database once | setup is quick | Paste the access key, pick the database, see "Connected, 16 tasks". A wrong key gives a plain error |
| US-18 | have a backup file saved every day | a copy exists outside Notion | After picking a folder once, a dated file appears daily and the newest 7 are kept. A file can be restored. The app always asks first, and lists any tasks that would be removed |
| US-19 | check that reminders work on my phone | I can trust them | A checklist shows each permission with a button to turn it on. Send a test reminder arrives after 10 seconds |
| US-20 | change the morning and evening times, or turn reminders off | it fits my routine | New times apply from the next occurrence |
| US-21 | see my progress and the character on my home screen | I don't have to open the app | The widget shows the character for the current state, its place on the path and the done count, and matches the app within 5 seconds of a change made in the app |
| US-22 | tick off a task from the widget | small wins take one tap | In the full list size, tapping a tick completes the task with the app closed and offline, and the character and progress update |
| US-23 | see the character move aside when I scroll | the app feels alive and I still see it while reading tasks | The character slides whole into the bottom right of the black background as in F-6, behind the raised list, which turns see-through only around it. Same on phones and wide windows. No stutter on the owner's phone |
| US-24 | give a task a deadline, separate from the day I plan to do it | I know what truly can't slip | Deadline can be set by chat, in New task and in Task. The task shows "Due Fri 25 Dec" |
| US-25 | have tasks ranked, with deadlines on top | the most pressing one is always first | Every list follows F-11. Adding a deadline to the last task in Backlog moves it above all tasks without one |
| US-26 | have Claude check the ranking each time it adds a task | nothing urgent hides | The reply says where the task landed ("Ranked 2 of 7") and names up to two tasks at risk |
| US-27 | use every action from Backlog | I don't have to open a task | Each backlog task shows four pun buttons: done, remind me in 1h, move to tomorrow, pick a day |
| US-28 | add more character packs later | I can change the look without a new app version | Import a pack file, or make a pack from pictures on the phone. Every pack shows in Settings, Character, and switching takes one tap (F-12) |
| US-29 | hear my character's own sound with each notification | I know it's my backlog without looking | With 4 of 5 done and a sound set for "Nearly there", the next reminder plays that sound with the app closed. Remove the sound, and the next one plays the phone's default |

## 4. Main flows

### F-1 · Add by chat (US-01, US-02)
1. The owner tells Claude something in a chat where the Notion connector is on.
2. The skill has Claude work out the title, day and time, and create one Notion row per task straight away, with the puns empty. The task is safe even if the chat ends here.
3. Claude checks the new task against the open ones (F-11), says where it ranks, and names up to two tasks at risk.
4. Claude thinks up four puns for each task and asks in the same reply: "Added: Book dentist appointment, Fri 25 Dec 5:30 PM. Buttons: Crowned it / Numb it for 1h / Brace for tomorrow / Fill a slot. Are these fine?"
5. The owner answers. **Yes** saves them to Notion. **Another** gets a new set. The owner can also change one or write their own. **Skip**, or no answer, leaves them empty and the app shows the plain defaults.
6. The app picks the rows up at its next sync and sets the reminders.
- Errors / edge cases:
  - A deadline is likely but not stated (bills, renewals, returns): Claude asks once. It never invents one.
  - The day is after the deadline: Claude points it out and offers an earlier day.
  - Several tasks at once: Claude lists all the puns in one message with one question, not one question per task.
  - Something mentioned only in passing ("I should email them"): Claude asks before adding it.
  - Unclear day ("next weekend"): Claude asks which day.
  - The day already has 5 tasks: Claude says so and offers a lighter day.
  - Looks like an existing open task: Claude asks whether to update that one.
  - Due within the hour: the app may not sync in time. Claude says so and offers a Google Calendar event with an alert instead.
  - Notion is unavailable: Claude says the task was not saved. It never claims a save that failed.

### F-2 · Manage by chat (US-01)
1. The owner can ask Claude to list, move, complete or rename tasks, plan the week, or suggest one for the time available.
2. Claude reads the database, proposes changes, and applies them.
- Errors / edge cases: changing more than 3 tasks at once needs a yes first. Deleting always does.

### F-3 · Add and schedule in the app (US-03, US-04, US-07)
1. Tap +, type a title, optionally pick a day and time, tap Add.
2. Or tap Pick a day on a backlog task, choose one of 7 days or Later, optionally set a time, tap Schedule.
3. A task planned more than 6 days ahead shows in the "Later" group at the bottom of Week, and moves under its day once that day is within the 7 shown.
- Errors / edge cases:
  - Empty title: Add is disabled. Titles stop at 200 characters, with a counter from 180.
  - Closing any sheet with unsaved text, such as New task or Task, asks "Discard what you typed?", with Keep writing and Discard.
  - Past day or time: "That time has passed. Pick a later one."
  - Day already has 5 tasks: the US-07 warning.
  - Day after the deadline: "That's after the deadline, Monday 28 Dec." It can still be saved.
  - **Remind me in 1h** on a backlog task sets one reminder and leaves the task in Backlog, showing "Reminder at 3:10 PM".
  - No time means no individual reminder, but the task still counts in the summaries.

### F-4 · Reminder (US-08, US-09, US-29)
1. At the task's time, the phone shows the title and three pun buttons.
2. **Done** completes it. **Snooze** reminds again in 60 minutes and leaves the planned time alone. **Tomorrow** moves it one day later at the same time.
3. **Sound:** reminders, the morning summary and the evening review play the chosen pack's sound for the character's state (F-6) at the moment the notification fires, not when it was scheduled. A state without a sound plays the phone's default notification sound.
4. Settings has a **Character sounds** switch, on at first *(assumed)*. Off means the phone's default sound for all of them. **Send a test reminder** plays the sound for the current state, following the same rules.
- Errors / edge cases:
  - Silent mode, vibrate and Do Not Disturb still apply. A character sound never gets past them.
  - Quiet confirmations, such as "Moved. Friday now has 6 tasks", make no sound.
  - The sound is missing or can't be played: the phone's default sound plays. The notification is never lost or late because of its sound.
  - Ignored: it goes to the evening review.
  - Tapping a reminder for a task that is already done or deleted opens the app and shows "Already done" or "This task is gone".
  - Tomorrow already has 5 tasks: it moves anyway and says "Moved. Friday now has 6 tasks".
  - Phone restarted or app updated: pending reminders still fire.
  - Phone was off at the time: the reminder shows once, soon after it turns on.
  - App force-stopped in Android settings: reminders stop until it is opened again. Reminder setup explains this.

### F-5 · Evening review and plan (US-11, US-29)
1. At 9:00 PM the notification says how many tasks are unfinished. It is sent on "called it a day" days too, with the "Given up" sound. Its sound follows F-4.
2. One task at a time: tomorrow, Another day, Back to backlog, done, or Delete.
3. Then the backlog is listed. Tapping a task adds it to tomorrow. Tap Finish.
- Errors / edge cases:
  - Nothing unfinished: go straight to planning.
  - Closed halfway: choices already made are kept.
  - Skipped: those tasks show in a "left over" block on Today until decided, and don't count toward the 5.
  - After midnight, "tomorrow" is the day after the phone's date. Buttons and headings name the day.

### F-6 · Character (US-12, US-13, US-14, US-23)
| State | When | Example line |
|---|---|---|
| Nothing done | 0 done, or nothing planned | "We have all day. Technically." |
| Started | Under half done | "One down. I barely moved." |
| Over halfway | Half or more done | "Three done. Smooth work." |
| Nearly there | Exactly 1 left, at least 1 done | "One to go. Don't stop now." |
| All done | Every task done | "All clear. Enjoy your evening." |
| Given up | Called it a day with tasks left | "That's enough for today." |

- Checked in this order: given up, nothing done, all done, nearly there, over halfway, started.
- If a timed task is late, the line becomes "“Renew car insurance” is still waiting." On the widget with **Hide task names on widget** on, it is "One task is still waiting." If today has more than 5 tasks: "That's a lot for one day. Move something?" The picture doesn't change.
- "Given up" ends at midnight, or with Keep going after all.
- **The Crew** is the built-in set: snail, frog, owl, bear, lion, and a resting snail. It ships with the app, with six short, original sounds made for this project, one per state.
- **The split:** the background is black, and the task list is a raised gray card centred on it, with black showing on both sides at every size. The character belongs to the black background, behind the card.
- **Scrolling Today (any character):** the character slides from the top centre into the bottom right corner of the background, following the finger. It touches the right edge of the screen and stands on the tab bar, with no gap (from 1200 px: the bottom right corner of the Today panel). The card slides up in front of it.
  - **See-through only around the character:** where the card covers the character, its background fades to 65% solid in a soft oval around it, and the oval follows the character. The rest of the card stays solid. Text, ticks and lines stay fully solid. In Today's rows, task names, times and deadlines further ahead are white. Orange deadline words (F-11) stay orange, on a small patch of the solid card colour. So all of them can be read over the character. Task names leave the right fifth of the row free. From 150% text size on, they use the full width of the row, so long words stay whole.
  - **Framing:** the whole character is always in view. Ears, arms, tail and body are never cut. Empty space around a picture is trimmed first. It fits within 54% of the width (300 px at most) and 54% of the height between the small header and the tab bar (360 px at most).
  - **Small header:** the big line and count fade out, and a 68 px bar at the top shows the same line and "2 of 5 done".
  - The list is always tall enough to finish the slide, even with one task. Scrolling back up reverses everything.
  - The Crew also looks toward the tasks, leans up to 7° with the scroll speed, and blinks when scrolling stops.
  - With reduced motion on, the character stays at the top and the list stays solid.
- **Facing the tasks:** on the right side, a character should face, lean or point left, toward the tasks. Settings, Character has a **Mirror** button for each of the owner's pictures. The choice is saved per picture and used everywhere, including the widget. In the owner's own pack, one picture is mirrored.
- **Adding a picture:** if the character touches the picture's top, left or right edge, the app says "Part of this picture is cut off" and lets the owner keep it or choose another.
- A pack also accepts an animated GIF or WebP that the owner already has. It plays once when the state changes and while Today scrolls. With reduced motion on, only its first frame shows.
- **Where the pictures come from:** the character pack chosen in Settings (F-12).
- A state with no picture in the pack, or an image that can't be read, uses The Crew's picture. Images are scaled to 1000 px.

### F-7 · Pun buttons (US-09)
Each task has four labels: done, snooze, tomorrow and pick a day.
1. **Claude thinks up new puns for each task.** They use the task's own details (who, what, where), not a fixed list. The skill tells Claude not to repeat a pun from the last 20 tasks, and to prefer a clear pun over a clever one.
2. **The owner approves them** as in F-1. Nothing is saved to the pun columns without a yes.
3. Tasks added in the app have no Claude to ask, so they use the built-in word matches (17 groups in the prototype), otherwise the defaults "Done and dusted", "Snooze for 1h", "Move to tomorrow", "Pencil it in". This holds for sensitive tasks too: the app can't judge them and has no sensitive-word list, so "Call the hospital" gets "Called it". The next time the skill is used, Claude offers puns for them, once per task.
4. The owner can say "stop asking about puns". The skill then saves its puns without asking, until told otherwise. The choice is kept in the Notion database's description.
- Rules, checked by the app before a label is used:
  - At most 21 characters.
  - The snooze label contains "1h". The tomorrow label contains "tomorrow".
  - In the app, the plain action always appears under the pun ("Fill a slot" / "Pick a day"). Screen readers get the plain action too.
  - A label that breaks a rule is replaced by the default.
- Delete, Cancel, Save, settings and errors are never puns. For serious illness, money trouble, grief or other sensitive tasks, Claude suggests no puns. When it adds one, it sets Plain labels and the app shows: "Done", "Snooze for 1h", "Move to tomorrow", "Pick a day". Routine errands such as a dentist check-up are fine.

### F-8 · Sync with Notion (US-02, US-15, US-17)
1. The app keeps a full local copy and saves every change locally first.
2. It syncs when opened, after each change, on Sync now, and in the background about every 15 minutes. Android may delay background syncs.
3. After each sync, the phone's reminders are updated to match.
- Errors / edge cases:
  - Offline: everything works except first setup. Changes wait and are sent later, in order.
  - Changed in both places: the most recent change wins for the whole task *(assumed)*.
  - Deleted in Notion: it disappears from the app. Deleting in the app moves the Notion page to Notion's trash.
  - Key revoked or database not shared: "Notion won't let the app in. Check the key in Settings." Nothing local is deleted.
  - A column was renamed or removed: name the missing column and pause syncing.
  - Notion says it is too busy: wait as long as it asks, then retry.
  - Notion returns no tasks when the app had some: ask before removing them locally. The question, with Keep or Remove, stands in Backlog and in Settings. While it is open, Today shows a small line that opens Backlog: "Notion returned no tasks. Answer in Backlog." The line isn't shown from 1200 px, where Backlog stands beside Today.

### F-9 · Backup and restore (US-18)
1. Pick a folder once. The app writes a dated file daily and keeps 7.
2. Restore: pick a file. The app always asks first, also when no task would be removed. It shows the file's date and task count, and says that tasks and settings go back to how they were in the file. Tasks that would be removed, such as ones added since the backup, are listed. The choices are Restore and Cancel. Cancel changes nothing.
3. After the owner confirms, the app backs up the current tasks first, then updates Notion to match. Done tasks outside the backup's range (§6, Retention) are never touched.
- Errors / edge cases: folder missing or full shows "Last backup failed on 24 Dec" in Settings. A wrong file shows "This isn't a backup from this app. Nothing was changed."

### F-10 · Home screen widget (US-21, US-22)
One widget that changes layout when resized:

| Size (cells) | Layout | Shows |
|---|---|---|
| 4 × 2 (default) | The walk | The character on a path toward a flag, its short line, "3 of 5" |
| 4 × 4 | Full list | Character with its line, progress bar, up to 5 of today's tasks in ranked order with ticks and due dates, then "2 more" |

1. The owner adds it from Android's widget list, or from Settings, Add widget, where the launcher allows it.
2. **The walk:** the character's place is done ÷ total. 0 of 5 is at the start, 5 of 5 is at the flag. Reopening a task moves it back. Tapping anywhere opens Today.
3. **Full list:** tapping a tick completes the task. Tapping anything else opens Today.
4. The character follows the table in F-6 and uses the chosen pack (F-12).
- It redraws after every change in the app, every sync, every reminder action, at midnight, and after a restart. The character jumps to its new place; Android widgets don't animate it.
- Errors / edge cases:
  - Ticked by mistake: the row keeps a filled tick for 5 seconds, and tapping it again undoes it.
  - Nothing planned: the character at the start and "Nothing planned today". Tapping opens Backlog.
  - Called it a day: the "Given up" character stays where it stopped.
  - Tasks added during the day make the path longer, so the character may move back.
  - Task added by chat: it shows after the next sync, so it can be about 15 minutes late or more.
  - Notion not connected yet: the widget works the same. It shows the tasks saved on the phone and the character.
- The full list shows task names to anyone who can see the home screen. Settings has **Hide task names on widget**, which keeps The walk at every size and changes the late line to "One task is still waiting." With it on, no task name appears anywhere on the widget.

### F-11 · Ranking (US-24, US-25, US-26)
One order is used in Today, Backlog, Week, the review and the widget:
1. Unfinished before finished.
2. Overdue, oldest deadline first.
3. Has a deadline, soonest first. Same deadline: by time, then oldest.
4. No deadline: by time, then oldest.
- The "Later" group in Week is ordered by day first, then by this order within each day.
- **Day** is when the owner plans to do it. **Deadline** is the last day it can be done. They are separate fields, and neither changes the other.
- The app works the order out itself each time it draws a list. No rank number is stored, because it would be wrong the next day.
- A deadline within 2 days, today included, is shown in orange. In Today's list it has a small patch of the solid card colour behind it (F-6). Past ones say "Overdue since 22 Dec".
- **Each time the skill adds a task**, it reads the open tasks, applies the same order, says where the new one landed, and names up to two tasks at risk: due within 3 days with no day, planned after their deadline, or overdue. It suggests a day for each and moves nothing without a yes.
- The morning summary names the top ranked task, and adds "1 due today" when there is one.

### F-12 · Character packs (US-14, US-28, US-29)
A pack is a name, up to six pictures and up to six sounds: one of each for every state in F-6. Sounds are optional.

| Pack | Where it comes from |
|---|---|
| The Crew | Built in. Can't be changed or deleted |
| The owner's own pack | Six pictures the owner supplied. Included in the owner's own build and selected on first start |
| Later packs | Imported or made in the app |

1. **Switch:** Settings, Character lists every pack with three of its pictures. One tap switches Today, the widget, and the notification picture and sound.
2. **Import a pack:** pick a `.pack.json` file. It is added and selected.
3. **Make a pack:** starts empty, using The Crew until pictures are added. Each state has Add or Change, and Mirror. The name can be edited, 30 characters at most.
4. **Save pack as a file:** writes the same format, sounds included, to keep a copy or move it to another phone.
5. **Delete pack:** asks first, then switches to The Crew. The Crew has no Delete.
6. **Sounds:** in the pack editor, each state has Add sound, which picks an audio file on the phone. Once added, it has Play, Replace and Remove. The app keeps its own copy, so moving or deleting the original file changes nothing. The Crew's sounds can be played but not changed.
   - Limits: 10 seconds and 2 MB per sound *(assumed)*. MP3, M4A, OGG or WAV *(assumed)*.
- **Pack file format:** one JSON file, for example `{"format": 1, "name": "My pack", "states": {"over_halfway": {"image": "data:image/webp;base64,…", "mirror": true}}}`. States: `nothing_done`, `started`, `over_halfway`, `nearly_there`, `all_done`, `given_up`. Images: PNG, WebP, JPEG or GIF, inside the file. A state may also have `"sound": "data:audio/mpeg;base64,…"`, inside the file too. `sound` is optional and `format` stays 1, so packs without sounds, including existing files, stay valid. No web links, so a pack never needs the internet.
- **Included packs:** at build time, every `.pack.json` in `character-pack/` is put in the app. The folder is not in the repo, so the build must run on the owner's PC. If the folder is missing, the build still works with The Crew only, and the pack can be imported on the phone. A pack added to the folder later is added at the next update; packs already on the phone, and the owner's changes to them, are kept.
- **Personal files:** the pictures in the owner's own pack are for the owner's own phone. Packs are never committed, uploaded to a build service, published, or added to Notion. An app file that contains the pack is not shared with anyone. The same rule covers the sounds in a pack and any sound the owner adds. Only The Crew's own sounds are in the repo.
- Errors / edge cases:
  - Not a pack, damaged, no pictures or sounds at all, or over 40 MB with its sounds: "That file isn't a character pack". Nothing changes. A pack with only sounds is valid and shows The Crew's pictures *(assumed)*.
  - Chosen sound can't be read, or isn't audio: "That sound can't be played. Choose another." *(assumed)*
  - Chosen sound is over 2 MB: "That file is too large. Choose one under 2 MB." *(assumed)*
  - Chosen sound is over 10 seconds: "That sound is too long. Choose one of 10 seconds or less." The app doesn't trim it *(assumed)*.
  - After any of these, the state keeps the sound it had.
  - A sound that would take the pack over 40 MB isn't added, and the app says the pack is full *(assumed)*.
  - An imported pack has a sound that is damaged or over the limits: the pack is still added without that sound, and the app says "1 sound couldn't be used" *(assumed)*. That state plays the phone's default sound.
  - Same name as another pack: it becomes "My pack 2".
  - A picture without a see-through background works, but shows as a rectangle. The app says so and offers to choose another.

## 5. Inputs and outputs (concrete examples)
| Flow | Example input | Expected output |
|---|---|---|
| F-1 | "Dentist Friday at 5:30, and cancel the gym sometime" | Two rows: "Book dentist appointment", 2026-12-25 17:30, and "Cancel the gym", no day |
| F-3 | "Submit expense form", Mon 28 Dec, 9:00 AM | Leaves Backlog, shows under Monday, reminder set |
| F-4 | Dentist fires Thu 5:30 PM, tap "Numb it for 1h" | Reminds at 6:30 PM. Today still shows 5:30 PM |
| F-4 | Same task, tap "Brace for tomorrow" | Friday 25 Dec, 5:30 PM, in the app and in Notion |
| F-4 | Reminder set in the morning with 0 of 5 done, fires with 4 of 5 done | Plays the "Nearly there" sound, not the "Nothing done" one |
| F-12 | Add a 14-second MP3 to "All done" | "That sound is too long. Choose one of 10 seconds or less." The old sound stays |
| F-5 | 2 tasks open at 9:00 PM on Thursday | "2 tasks left. Decide where they go and plan Friday" |
| F-6 | 4 of 5 done | "Nearly there" picture, "One to go. Don't stop now." |
| F-7 | Claude writes the tomorrow label "Brace yourself" | Rejected, no "tomorrow". Shows "Move to tomorrow" |
| F-1 | Claude suggests "Crowned it", the owner says "another" | A new set is shown. Notion's pun columns stay empty until a yes |
| F-10 | 3 of 5 done, tick "Book dentist appointment" on the widget | "4 of 5", "Nearly there" character, one step from the flag |
| F-11 | Backlog has "Sort the desk drawer" (no deadline, oldest). Add "Submit expense form", due 31 Dec | Expense form is above it, below "Cancel the old gym membership", due 28 Dec |
| F-9 | Backup on 24 Dec 2026 | File `backlog-2026-12-24.json` |

## 6. Data
**Notion database "Backlog", one row per task:**

| Property | Type | Notes |
|---|---|---|
| Name | Title | 1–200 characters |
| Day | Date | Date only, or date and time when there is a reminder. Empty means backlog |
| Deadline | Date | Date only. Optional |
| Done | Checkbox | |
| Done on | Date | Set when completed |
| Notes | Text | Up to 2,000 characters |
| Source | Select | Chat, App, Notion |
| Plain labels | Checkbox | Set by Claude for sensitive tasks it adds. The app then never shows a pun, including the built-in ones |
| Done label, Snooze label, Tomorrow label, Pick label | Text | The four approved puns. Empty until the owner says yes |

- **Only on the phone:** snoozed-until, "called it a day" date, settings, Notion key, character packs with their pictures and sounds, and the chosen pack. Backups hold tasks and settings, not packs; save a pack as a file to keep a copy. Sounds are never sent to Notion.
- **Volume:** up to about 5,000 tasks over several years, a few dozen changes a day.
- **Retention:** done tasks are kept. The app loads open tasks plus the last 30 days of done ones *(assumed)*.
- **Times** mean the phone's local clock. A day ends at midnight *(assumed)*.

## 7. Screens
All are in `docs/design/prototype.html`, except those marked "to draw", which follow `docs/DESIGN.md`.

| Screen | Purpose | Key elements | Design |
|---|---|---|---|
| Today | What to do now | Character, line, done count, Call it a day, left over block, list, Review the day. While the "no tasks" question is open (F-8), a small line that opens Backlog, except from 1200 px | Prototype |
| Backlog | Tasks without a day | Count, ranked list, due dates, four pun buttons per task | Prototype |
| Week | Balance the days | 7 days with their tasks, then a "Later" group for tasks further ahead, hidden when empty | Prototype; "Later" group approved as built |
| New task / Pick a day | Capture and schedule | Title, deadline, 7 days, Later, time, full-day and after-deadline warnings | Prototype |
| Task | Change one task | Title, notes, deadline, day, done, back to backlog, delete with confirmation | Prototype |
| Evening review / Plan tomorrow | Decide and plan | One task at a time, then backlog picks | Prototype |
| Settings | Times, reminders, sync, character | As named, plus the Character sounds switch, backup and restore | Prototype; sounds switch and backup rows to draw |
| Character | Choose and edit packs | Pack list, Make a pack, Import a pack, 6 states with Change, Mirror and sound (Add, Play, Replace, Remove), Save as a file, Delete | Prototype; sound controls to draw |
| Notifications | Reminder, morning, evening | Title, text, 3 pun buttons on reminders, the character's sound | Reminder in prototype (Settings, Test reminder) |
| Home screen widget | Progress without opening the app | The walk (4 × 2), full list (4 × 4) | `docs/design/widgets.html` |
| Connect Notion | First setup | Key field, database choice, result | To draw |
| Reminder setup | Reliable reminders | Permission checklist, test button | To draw |

## 8. Integrations
- **Notion API**, called directly by the app with an access key from an internal integration that is shared with the Backlog database only. Notion lists 180 requests per minute per connection outside Business and Enterprise plans, and about 3 per second for database queries. The app must respect the wait time Notion returns.
- **Claude**, through the owner's existing Notion connector. The app itself has no AI integration.
- **The skill** is written: `skill/backlog/SKILL.md`. Setup must fill in the database ID and install it in the owner's Claude account. Its ranking rules and the app's (F-11) must stay the same.
- **Google Calendar**, used only by Claude for the due-within-the-hour case, and only after the owner agrees.
- **An app build service or local Android tools** to produce the installable APK.

## 9. Non-functional
- **Scale / load:** one user, one phone.
- **Latency:** taps respond in under 100 ms. The app opens to Today in under 2 seconds with 5,000 tasks.
- **Reminder accuracy:** within 1 minute of the set time once Reminder setup is complete.
- **Offline:** everything except first setup and syncing.
- **Responsive:** 320 px to desktop widths, portrait and landscape. One column up to 1199 px, with the list centred and 600 px wide at most; Today, Backlog and Week side by side from 1200 px. No sideways scrolling, and usable at 200% text size.
- **Security & privacy:** the Notion key is kept in the phone's secure storage, never in the repo, logs or backups. The owner's pictures and sounds stay on the phone, in pack files and in the owner's own build. No analytics.
- **Cost limits:** 0 per month beyond the owner's existing Claude plan.
- **Platforms:** Android 10 and newer *(assumed)*.
- **Accessibility:** touch targets at least 44 px, WCAG AA text contrast, no meaning by colour alone, and no animation when the phone asks for reduced motion.

## 10. Constraints
- **Stack preference:** Expo / React Native.
- **Reminders are scheduled on the phone itself**, never sent from a server.
- **Prove first:** notification buttons with the app closed, exact timing, and reminders after a restart. Expo's documentation doesn't clearly confirm the first when the app has been fully closed. Test on a real phone with an installed build before building the rest; if it fails, use a native module.
- **Widget:** Android widgets are drawn by the system, outside the app's own screens. `react-native-android-widget` documents tap handling and updates requested by the app, and works with Expo. Expo's own `expo-widgets` also has opt-in Android support, but its tap handling on Android was not confirmed. The architect should compare both. Android delivers timed widget updates at most every 30 minutes, so the app must request a redraw after each change.
- **Prove early:** ticking a task from the widget with the app closed, together with the notification test above.
- **Prove early:** a notification playing a custom sound on the owner's phone with the app closed, including one from a file added after the app was installed. Android ties a sound to a notification channel, and a channel's sound can't be changed once it is created, so the architect must choose how the sound follows the state.
- **Where sounds come from:** the owner supplies the audio files for their packs. Nobody building the app downloads, records, imitates or generates sounds, voices or music from films, shows, games or songs. The Crew's sounds are original simple tones.
- **Distribution:** APK installed directly, no Play Store. Google's developer verification began in Brazil, Indonesia, Singapore and Thailand in September 2026 and is due to expand in 2027. Check what applies to the owner's country. A free limited-distribution account and installing by cable are the documented alternatives.
- **Repo:** `.gitignore` must include `character-pack/`, `.env` and any key files. Pack files and the owner's audio files are never committed, wherever they are saved.
- **Build:** the app file is built on the owner's PC, so it can include `character-pack/` without uploading it.
- **Deadline:** none. **Budget:** 0.

## 11. Non-goals (explicitly out)
- A chat box or any AI call inside the app
- Capturing chats automatically without Claude adding a task
- A separate database, server, sign-in or PC app
- iPhone app or Play Store release
- Sharing or a second user
- Repeating tasks, projects, tags or subtasks
- A pack store or sharing packs from the app, and third-party characters or sounds in the repo or in an app file given to anyone else
- A different sound per task or per kind of notification
- Recording, trimming or downloading sounds in the app, or sounds for anything other than notifications *(assumed)*
- Priority levels set by hand; ranking comes from deadlines
- Adding or moving tasks from the widget, a lock screen widget, or animation in the widget
- For a later version: time budgets, stale task alerts, streaks

## 12. Definition of done
- [ ] I tell Claude two tasks in one sentence, open the app, and both are there with the puns I approved
- [ ] With the app closed and airplane mode on, a reminder arrives on time and all three buttons work
- [ ] I tell Claude about a task with a deadline, and it appears above every task without one, in the app and in Claude's reply
- [ ] I tick a task on the home screen widget, and the character and progress change without opening the app
- [ ] After restarting my phone, tomorrow's reminders still arrive
- [ ] I tick a task in the app, and Claude knows it is done when I ask
- [ ] The character changes at each step from nothing done to all done, and when I call it a day
- [ ] My six characters are there on first start, and I can import a second pack and switch between them
- [ ] I add my own sound to a character, and the next notification in that state plays it with the app closed
- [ ] For one week, every unfinished task was offered to me in the evening review

## 13. Data safety
- **Backup:** automatic daily file in a folder the owner picks, newest 7 kept. Notion also holds every task.
- **Second device:** tasks are in Notion, so they can be seen and edited on any device there. A new phone needs only the Notion key.
- **If the phone is wiped or the app reinstalled, the user loses:** changes not yet synced, settings, and character pictures and sounds added on the phone and not saved as a pack file. Backup files stored only on that phone are lost with it.
- **Undo:** done can be reversed at any time. Delete asks first and has no undo in the app, but the page can be restored from Notion's trash until Notion empties it. Edits have no undo in the app.
- Answered by the owner on 2026-12-24: automatic backup file; available beyond the phone, through Notion; ask before deleting.

## Open questions
- none
