# M1 phone checklist

This checklist is for you, the owner. It covers the phone proofs P1 to P4 and P6 from the project's low-level design (LLD section 15). P5 (build and install) is in `build-and-install.md`.

The app has already passed these checks on a virtual phone (an Android emulator). Each proof says what only a real phone shows: how the sounds sound, the phone maker's battery saver, and a locked phone before its first unlock.

**First** do Parts 1 to 8 of `build-and-install.md`, so the app is on the phone.

You use the plain **Daily Backlog** test screen. It is thrown away when M2 starts. Before M2, uninstall the test app so no test data remains (build guide, Part 9).

**Before you start:** this project is public. Copy this checklist to a folder outside the project, and write and tick only in that copy. Do not write answers into any file in the project folder.

Each proof has:

- **Steps**: numbered, one action each.
- **Pass**: what you must see or hear.
- **Emulator**: whether an Android emulator can also run the steps, and what only a real phone shows.
- **Box**: tick it in your copy when the proof passed.

## Rules for every run

1. Write down every due time as you set it. The screen shows only the last one.
2. Open the app only when a step says so. Opening it applies any taps that are still waiting, so an open at the wrong time hides a failure.
3. Use the times on the screen. They show seconds, so write them with seconds.
4. If a proof fails, write down what you saw and stop. The next step is your decision (LLD section 15 lists the options). Do not carry on to the next proof.
5. Avoid setting a reminder just before midnight. A reminder set close to midnight falls on tomorrow, so its task is on the widget only from tomorrow.

## Before you start: all permissions on

The proofs need the four permissions on. If one is off, reminders may not appear or may be late, and the proof does not count.

1. Open **Daily Backlog**.
2. Find the section **Reminder permissions**. It has four rows:
   - **Notifications**
   - **Reminder categories**
   - **Exact alarms**
   - **Unrestricted battery**
3. Each row must say **On**. A row that is off shows **Turn on** on its button. A row that is on shows **Open settings**.
4. For a row that is off, press its **Turn on** button. Android's settings page opens. For **Notifications**, switch on **All Daily Backlog notifications**. For the others, turn the setting on there. Then go back to the app.
5. For **Unrestricted battery**, press **Turn on**. Android shows a list of all apps. Pick **Daily Backlog** from the list and set it to unrestricted there. The exact words on that page are Android's, not the project's.
6. Come back to the app. The rows update when you return. All four must say **On**.
7. If the **Reminder categories** row is off, the line **Some reminders are turned off in Android's settings** shows under it. It must be gone.
8. The **Notifications** and **Reminder categories** buttons open the same Android page. That is by design.
9. If the warning **It may not appear: a permission or category is off.** shows under the reminder buttons, a permission or category is still off. Fix it before you go on.

## Record sheet

Copy this table into your own copy of the checklist and fill it in during the proofs.

| Proof | Run | Tap time | Due time on screen | Notification appeared | App opened | Notes |
|---|---|---|---|---|---|---|
| P1 | Done and dusted | | | | | |
| P1 | Snooze for 1h | | | | | |
| P1 | Move to tomorrow | | | | | |
| P2 | 2 min | | | | | |
| P2 | 7 min | | | | | |
| P2 | 60 min | | | | | |
| P3 | ahead one | | | | | |
| P3 | passed while off | | | | | |
| P4 | tick | | | | | |
| P4 | undo | | | | | |
| P4 | second tick | | | | | |
| P6 | silent, file | | | | | |
| P6 | silent, Crew | | | | | |
| P6 | Do Not Disturb, file | | | | | |
| P6 | Do Not Disturb, Crew | | | | | |
| P6 | Crew tone | | | | | |
| P6 | first file | | | | | |
| P6 | first file after restart | | | | | |
| P6 | second file | | | | | |
| P6 | second, first unanswered | | | | | |
| P6 | sound back | | | | | |

Developer verification (build guide, Part 5): applies to my country: ____ Checked on: ____

---

## P1 · The three buttons work with the app closed and airplane mode on

**Emulator:** the steps can run on an Android emulator. The project's test notes list this proof for one.
**Only a real phone shows:** how the notification looks and how its buttons feel on your phone.

**Steps**

1. Check the four permissions are on (see "Before you start").
2. Open **Daily Backlog**. Press **2 min** under **Test reminder** three times, a few seconds apart. Each press adds the sample task **Water the plants**. Write down each tap time and each due time from the line **Saved. The reminder is due at ...**.
3. Swipe **Daily Backlog** away from the list of recent apps, so the app is closed.
4. Turn on **airplane mode**. Keep the app closed and airplane mode on until step 9.
5. Wait for the three notifications. They come about 2 minutes after your presses. Android may stack them or hide the buttons. Swipe down on a notification to open it. Each one plays a sound, but they come at almost the same moment, so you may hear only one.
6. On the first notification, press the first button, **Done and dusted**. Write down the tap time and the word you actually see.
7. On the second notification, press **Snooze for 1h**. Write down the tap time. The snoozed reminder comes back 60 minutes after your tap. Write that time down, so you do not count it in another proof.
8. On the third notification, press **Move to tomorrow**. Write down the tap time.
9. Do not open the app. Wait one minute after your last tap. Then open **Daily Backlog** and write down the time you opened it. Open it only once. After opening the app, turn airplane mode off.
10. Find **Recorded actions**. The three newest rows must be your three taps, newest first. For each of them, check the **Tapped** time matches your notes, and the **Applied** time is **before** the time you opened the app. Older rows, from the build guide's Part 8, are not counted.
11. Count your three new rows. There must be three. If one is missing, wait 30 seconds, then read **Recent problems** (step 12).
12. Find **Recent problems**. It should say **None**. If it lists a problem, write it down.

**Pass**
- Each of the three reminders shows three buttons, left to right: **Done and dusted**, **Snooze for 1h** and **Move to tomorrow**. On a narrow notification the words can be cut off, for example "DONE AND D…" (left), "SNOOZE FOR…" (middle) and "MOVE TO TO…" (right). Write down the words you see. A cut-off word still counts if the button does its job.
- **Done and dusted** closes the notification.
- **Snooze for 1h** changes the notification to "I'll remind you in an hour" for about 5 seconds.
- **Move to tomorrow** shows the "Moved to ..." line for that day for about 5 seconds. With more than five tasks tomorrow, the line reads "Moved. ... now has 6 tasks" instead.
- Each button acts with the app closed and airplane mode on.
- There are three new rows in **Recorded actions**, one per tap. Each **Applied** time is before the time you opened the app.
- **Recent problems** says **None**, or any problem is written down and explained.

**Fail**: a button does nothing, a row is missing after 30 seconds, or a tap is applied only after you open the app. Write down what you saw and stop.

- [ ] **P1 passed**

---

## P2 · Reminders at 2, 7 and 60 minutes arrive within 1 minute

**Emulator:** passed there at 2, 7 and 60 minutes. It has no real battery limits, so your phone decides.
**Only a real phone shows:** how the phone's battery limits affect the alarm, including the phone maker's battery saver, and how the notification sounds and buzzes.

This proof uses no command. Do not run `dumpsys deviceidle force-idle`: Android refuses it while a reminder is less than an hour away, because these reminders use Android's alarm-clock kind. This proof shows that the reminders arrive when the phone is left alone with the screen off, not in a forced deep sleep.

**Steps**

1. Check the four permissions are on.
2. Unplug the phone's cable from the PC. Leave it unplugged until step 7 is done.
3. Turn silent mode and Do Not Disturb off, and turn the notification volume up, so you hear each reminder.
4. Open **Daily Backlog**. Press **2 min**, then **7 min**, then **60 min**, under **Test reminder**. Write down each due time, with seconds. Then leave the app alone.
5. Wait for the **2 min** reminder to appear. Write down the time it appears. Then turn the screen off.
6. Leave the phone alone with the screen off until the **7 min** reminder appears. Do not touch it, unlock it or open the app. Write down the time it appears.
7. Keep leaving the phone alone with the screen off until the **60 min** reminder appears. Write down the time it appears. If the reminder you snoozed in P1 comes back during this time, do not touch it and do not count it. Compare with the time you wrote down in P1.
8. Unlock the phone. Do not open the app. If two or more reminders are on the screen together, look at how they are shown. They must sit under one **Daily Backlog** heading. If the group is closed, tap it once to open it. Press the small arrow on one reminder. Its three buttons must show. Write down what you see. Do not press a button.
9. Compare each appearance time with its due time from step 4.

**Pass**: each of the three reminders appears within 1 minute of the due time that the screen gave in step 4. The **7 min** and **60 min** reminders appeared with the screen off, the phone unplugged, and the phone untouched. If two or more reminders were on the screen together (step 8), they sat under one **Daily Backlog** heading, and the arrow on a reminder showed its three buttons.

**Fail**: a reminder is more than 1 minute late. Write down the times and stop. A missing heading or arrow in step 8 is also a fail: write down what you saw and stop. The project's options (LLD section 15) are: try the other alarm style, then the phone maker's battery setting. Changing the alarm style is not a switch in the app. It needs a decision from you.

- [ ] **P2 passed**

---

## P3 · Reminders still arrive after a restart

**Emulator:** passed there, without a screen lock. Your phone decides.
**Only a real phone shows:** the restart itself, what the phone shows after it unlocks, and a locked phone before its first unlock.

Two reminders are used. One is **ahead**: it is due after the restart. The other **passes while the phone is off**.

**Steps**

1. Check the four permissions are on.
2. Open **Daily Backlog**. Press **2 min** under **Test reminder**. This is the reminder that passes while the phone is off. Write down its due time.
3. Press **7 min**. This is the reminder that is ahead. Write down its due time. If the **7 min** time would be past before the restart ends, use **60 min** here instead.
4. Swipe **Daily Backlog** away, so the app is closed.
5. Power the phone off right away.
6. Keep it off for 3 minutes. The **2 min** reminder is then past its due time.
7. Power the phone on and unlock it, before the **7 min** reminder is due. Write down the time you unlock it. If you were too late, start P3 again with **60 min** in step 3.
8. Do not open **Daily Backlog**, and do not tap any notification, until both reminders have appeared. If the one that passed while the phone was off has not appeared 5 minutes after you unlock, or the other is more than 1 minute late, the proof failed. Go to **Fail** below.
9. Watch for the notifications. Write down the time each one appears.
10. Only now, after both reminders have been judged, open **Daily Backlog**. Read **Recent problems**. It should say **None**.

**Pass**
- The reminder that was ahead appears within 1 minute of its due time, with the app not opened since the restart.
- The reminder that passed while the phone was off appears once, after you unlock the phone, and not before. The app was not opened since the restart.

**Fail**: a reminder is missing, appears twice, or comes only after a long delay. Write down what you saw and stop. The project's options (LLD section 15): the phone maker's own restart signal, or a warning after a restart. Either needs your decision.

- [ ] **P3 passed**

---

## P4 · Tick and undo on the widget with the app closed

**Emulator:** the tick, undo and log steps can run on an Android emulator. The project's test notes list this proof for one.
**Only a real phone shows:** how the widget looks on your home screen, how easy the ticks are to hit, and the widget's height from the launcher.

Earlier proofs leave tasks called **Water the plants** on the widget too. The widget lists open tasks first, earliest first, then done tasks. It shows five rows at most, so a new task may be hidden lower down. Tick the **top open row**, whatever time it shows.

**Steps**

1. Check the four permissions are on.
2. Open **Daily Backlog**. Press **7 min** under **Test reminder** twice, so there are at least two open tasks. Write down both due times. Do not do this close to midnight.
3. Place the widget from the home screen: press and hold an empty spot, tap **Widgets**, then pick **Daily Backlog** and place it.
4. Make the widget tall enough to show at least three rows.
5. Swipe **Daily Backlog** away, so the app is closed.
6. Turn on **airplane mode**.
7. Look at the **top open row**. Write down the time it shows. Tap its empty tick. Write down the tap time. The tick must fill in at once: a filled circle with a check mark. The row greys out, and the count of done tasks goes up at once. The row must stay where it is for now.
8. Within 5 seconds, tap the same filled tick again. Write down the time. The tick must go back to empty and the row must come back to normal. That is the undo.
9. Tap the empty tick again. Write down the time. Then wait more than 5 seconds. The row stays in place for about 5 seconds, then it must leave the top and move below the open tasks, with its tick filled. With many open tasks it goes out of view: then check that another row is now on top, and that the count of done tasks is one higher than before step 7.
10. Turn off airplane mode if you like. Wait one minute after your last tap. Do not open the app during that minute.
11. Open **Daily Backlog** and write down the time. Open it only once.
12. Find **Recorded actions**. There must be three new rows, such as **Done, from the widget**, **Undo, from the widget** and **Done, from the widget**.
13. Compare each **Tapped** time with your notes. Check each **Applied** time is before the time you opened the app.
14. If a row is missing, wait 30 seconds, then read **Recent problems**.

**Pass**
- The tick fills at once, the row greys out, and the count goes up at once.
- The tap within 5 seconds undoes it.
- About 5 seconds after the second tick, the done row moves below the open tasks.
- There are three rows in **Recorded actions**, one per tap, and each **Applied** time is before you opened the app.

**Fail**: the tick does nothing, the row does not settle, or a tap is missing after 30 seconds (then check **Recent problems**). Write down what you saw and stop. The project's option (LLD section 15): a tick opens the app and completes the task there. That needs your decision.

- [ ] **P4 passed**

---

## P6 · Each reminder plays its own sound, and silent mode and Do Not Disturb silence it

You need **two** audio files on the phone for this proof. Use your own files, not files from the project. Each must sound clearly different from the other, and from your phone's default sound. Each must be **MP3, M4A, OGG or WAV**, **under 2 MB**, and **10 seconds or less**. Never commit them to the project.

**Emulator:** an Android emulator can show that the sound choice is saved, that the sounds are kept in the release build, and the silent and Do Not Disturb settings as the system reports them. Hearing the sounds is for the phone.
**Only a real phone shows:** how each sound sounds, how loud it is, how the vibration feels, and what Do Not Disturb does on your phone.

**Steps**

1. Check the four permissions are on.
2. Turn silent mode and Do Not Disturb off, and turn the notification volume up. In Android's sound settings, play your phone's **default notification sound** once, so you know what it sounds like. If you hear that sound during this proof, the proof fails, even if **Recent problems** says **None**.
3. Open **Daily Backlog**. Press **Use a Crew tone** under **Reminder sound**. The line shows **Using a Crew tone**.
4. Press **2 min** under **Test reminder**. Swipe the app away. Wait for the notification and listen. It must play one of The Crew's tones. It must be one of these: one low note; the same short note twice; two notes going down; three quick notes, up and back down; two notes together; or one note sliding down. Which one plays depends on how many of today's tasks are done. If it sounds like the phone's default, the proof fails.
5. Open **Daily Backlog**. Press **Choose a sound file**, and pick your first audio file. The line shows **Using your sound file**.
6. Press **2 min**. Swipe the app away. Wait and listen. Your first file must play. It must not be the phone's default, and not a Crew tone.
7. Restart the phone (see P3 for the steps). Unlock it.
8. Open **Daily Backlog**. Press **2 min**. Swipe the app away. Wait and listen. Your first file must still play.
9. Open **Daily Backlog**. Press **Replace the sound file**, and pick your second audio file. Press **2 min**. Swipe the app away. Wait and listen. The second file must play, not the first.
10. Leave one reminder unanswered. Open **Daily Backlog** and press **2 min**. Swipe the app away. Wait for the notification to appear, and do not touch it. About one minute after it appears, open **Daily Backlog** and press **2 min** again. Swipe the app away. Wait 2 to 3 minutes and listen. When the second reminder appears, it must play your second file, the sound from step 9. Then look at the notification list without pressing anything: both reminders must be there.
11. Turn on **silent mode**. Open **Daily Backlog** and press **2 min**. Swipe the app away. Wait until 1 minute after the due time. The notification **must appear** on the screen. No sound may play. Vibration is fine.
12. Turn silent mode off. In Android's Do Not Disturb settings, check that **Reminders** and **Daily Backlog** are not allowed through. Turn on **Do Not Disturb**. Open **Daily Backlog** and press **2 min**. Swipe the app away. Wait until 1 minute after the due time. No sound may play. Then open the notification list, or turn Do Not Disturb off, and check that the reminder **is there**.
13. Turn silent mode and Do Not Disturb off. Open **Daily Backlog**, press **Use a Crew tone**, and repeat steps 11 and 12 with the Crew tone. Silent mode first, then Do Not Disturb.
14. Turn both off. Open **Daily Backlog**, press **2 min**, swipe the app away, and wait. The sound must be back: a Crew tone must play.
15. Open **Daily Backlog** and read **Recent problems**. It should say **None**.

**Pass**
- The Crew tone plays a Crew tone, not the phone's default sound.
- Your first file plays, and still plays after the restart.
- The replaced file plays the second file, not the first.
- With silent mode on, the reminder appears and no sound plays, for both the file and the Crew tone.
- With Do Not Disturb on, no sound plays, and the reminder is in the notification list, for both the file and the Crew tone.
- With one reminder still unanswered, the next reminder also plays your second file, and both are in the notification list. It fails if the second one is silent or plays the phone's default sound.
- Afterwards, the sound is back.

**Fail**: a sound does not play, plays the wrong one, or plays in silent mode or Do Not Disturb. Write down what you saw and stop. The project's options (LLD section 15): keep a copy in the phone's shared Notifications folder, a short foreground service for playback, or The Crew's tones or the phone's default only. Each needs your decision.

- [ ] **P6 passed**

---

## Also look at

These are phone checks from the project's test notes that are not part of P1 to P4 or P6. Look at them after the proofs. Each one is a phone check unless it says emulator.

**Widget (P4 is the tick; these are the look and the other triggers)**
- The widget resizes both ways and its corners and colours look right.
- At the smallest height there are no rows, and the line, the count and "n more" show. Check "5 more" reads well with no list above it.
- Rows fit at 2, 3, 4 and 5 rows, also with a large system font.
- Long titles are cut with "...", and the due text stays visible.
- Empty and filled ticks are easy to hit. A tick tap and a row tap do different things.
- The "Nothing planned today" and setup views look right.
- TalkBack reads the rows and the ticks. A tick's spoken name is only the task title, so it does not say done or not done. This is a known gap.
- The widget redraws after a reminder, a tap, a restart, an app update, midnight, a clock change, a time zone change, and a resize.
- A tick cancels the reminder that was coming, undo brings it back, and a reminder already on screen stays.
- A second tap before the filled tick is drawn does nothing. This is known.

**Reminders**
- A reminder that fires shows once per task, with the three buttons, icon, sound and vibration.
- A very long or an empty title looks acceptable.
- Tapping the notification body opens the app.
- A snoozed reminder rings again about an hour later.
- Force-stop the app in Android's settings, then open it: alarms come back.
- After a restart, reminders are armed again. A reminder that passed while the phone was off shows once.
- Exact alarms: turn the **Exact alarms** setting off, then on. The alarms are armed again after turning it on. With it off, reminders still arrive, but less exactly.
- Each Android settings page opens from its button: Notifications, Reminder categories, Exact alarms, and Unrestricted battery (the list of apps).
- Several reminders due together: check they all show. Each plays a sound, but you may hear only one because they come together.
- Clock changes: set the phone's clock forward and back. A reminder that already passed rings once. A reminder that was already shown stays quiet.
- Battery limits: check that a restricted app still shows its alarms. This is phone only.

**Sounds (emulator can help with the first two)**
- Each audio type decodes: WAV, M4A, OGG and MP3. Also check the 10-second limit, a damaged file, and a file with no sound.
- A file over 2 MB is refused: "That file is too large. Choose one under 2 MB."
- A file over 10 seconds is refused: "That sound is too long. Choose one of 10 seconds or less."
- A file that is not audio is refused: "That sound can't be played. Choose another."
- After a refusal, the old sound stays.
- A sound file that goes missing shows "Your sound file is missing. The phone's default plays."
- Several missed reminders shown together: only the first makes a sound.
- Each state has its own notification channel in Android's settings.
- The Crew's tones are still in the release build.

**Screen**
- Text is readable at a large system font size, and the screen has no clipped text.
- Fonts and safe areas (the status bar and the navigation bar) look right.
- TalkBack reads each button and each section.

**Apps and data (emulator can help)**
- Kill the app while it is applying taps, then reopen it. No tap is applied twice.
- The log keeps 200 lines, so **Recorded actions** lists at most the newest 200 taps.
- After a snooze or a move is applied and published, the alarm rings once, not twice.

---

## When you are done

- [ ] P1 passed
- [ ] P2 passed
- [ ] P3 passed
- [ ] P4 passed
- [ ] P5 built with and without `character-pack`, installed, and installed again over itself with the data still there (`build-and-install.md`, Parts 6, 7 and 8)
- [ ] P6 passed
- [ ] `git switch main` run in the project folder, after all the phone tests above (build guide, the notes in Part 6)
- [ ] USB debugging turned off again, at the very end (build guide, Part 4 is where it was turned on; turn it off in **Developer options**)
- [ ] Before M2: test app uninstalled (build guide, Part 9)

Work on M2 may already go on, because the proofs passed on a virtual phone. Do not install M2 or rely on the app until P1 to P6 pass here, or have an alternative you agreed to. Write each agreed alternative down as a new task before M2 starts (TASKS.md, T-16).
