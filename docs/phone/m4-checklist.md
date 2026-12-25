# M4 phone checklist

This checklist is for you, the owner. It covers the reminders: the notifications with their three buttons, the evening review, the morning summary, calling it a day, the reminder settings, and the sounds for your characters.

**Do not rely on these reminders yet.** They are not to be relied on until this checklist has passed on your phone. **Notion is not needed** for any step here.

**Install over the app you have. Do not uninstall.** Part 0 installs this version over the app on your phone. Your tasks stay.

**Time:** the longest wait is **one hour** (Part D). Part M step 3 is a second one-hour wait. Start Part C at least 2 hours and 30 minutes before midnight, so that Part O is done before midnight. Part P waits for **8:00 AM the next morning**, so do it last. Other waits are a few minutes. Keep the phone on, near you, and not on silent unless a step says so. Do not set a reminder within 10 minutes of midnight.

**Test tasks:** the checks add tasks named **Test 1**, **Test 2** and so on. Only those are deleted (Part O). Never delete, move or change a task with another name.

**Real tasks and the evening review:** in the review, act only on **Test** tasks. For a real task, never tap **Delete**, **Back to backlog** or **Move to**. Tap **Close** at the top instead (Part B, step 4). In reminders, press a button only on a **Test** task.

**Why the parts are in this order:** **Call it a day** switches off today's reminders, and **Reminders** switched off cancels the reminders. So: do Part M only after Part D has rung and after every reminder for today has rung (Parts C, E, F, G, H, I and J). Do Part N only after Part M, step 5. Do Part O before midnight, after Part N. Do Part P the next morning.

**Before you start:** this project is public. Copy this file to a folder outside the project, and write your results only in that copy. Write each time with its seconds, as the screen shows it.

**If a step fails:** write down what you saw and stop. The developer makes it a new task.

**Known open problems** (the developer is fixing them):
- Today may close when you open it after another tab, in some orders of tabs. If it does, write down the order of the tabs you tapped, and stop.
- A message can cover the **Finish** button in **Plan tomorrow**. Write it down and carry on.
- For one task, the evening line still reads **1 task left**. That is the current wording.

---

## Part 0 · Install this version over the app you have

| Step | Do this | You should see | Result |
|---|---|---|---|
| 1 | Move every `.apk` file out of the `dist` folder in the project into a **new** folder outside the project. Make a new folder each time, such as **Old APKs**, then **Old APKs 2**. Move them, do not delete them. | The `dist` folder has no `.apk` files. | |
| 2 | In Git Bash in the project folder, run `git switch main`, then `npm ci --ignore-scripts`, then `EXPO_NO_TELEMETRY=1 npx --no-install expo prebuild --platform android --clean --no-install`. | Each line ends without an error. | |
| 3 | Keep the `character-pack` folder in the project folder. Run `bash scripts/build-apk.sh`. Wait. | The script prints `Packs included:` with a number above 0. Its last line names `dist/daily-backlog-0.1.0.apk`. | |

In PowerShell in the project folder (as in the M2 checklist, Part 1), run these two boxes, one after the other.

```powershell
Rename-Item dist\daily-backlog-0.1.0.apk daily-backlog-0.1.0-with-packs.apk
```

```powershell
& "$env:USERPROFILE\android-dev\sdk\platform-tools\adb.exe" install -r dist\daily-backlog-0.1.0-with-packs.apk
```

| Step | Do this | You should see | Result |
|---|---|---|---|
| 4 | Run the two boxes above. | The install's last line says `Success`. If it says the signature does not match, stop, do not uninstall, and tell the developer. | |
| 5 | On the phone, open **Daily Backlog**. Open **Settings**, then look for the row **Reminder setup**. | The row **Reminder setup** is there. If it is not, stop: the install is not this version. | |
| 6 | Look at **Today** and **Backlog**. | Your tasks are all still there. | |

---

## Already tested on the virtual phone, a quick look is enough

The developer ran these on a virtual phone (an Android emulator). Look at each once on your phone, with the step named in the last column. Write **ok** in the Result column, or write what differs.

| What the virtual phone showed | Quick look on your phone | Result |
|---|---|---|
| Two reminders at 23:20 rang on time with the app gone. Three real tasks rang on time with the app gone too. | Part C, step 3. | |
| Each reminder showed a large picture of the chosen pack for the state, three buttons, and one group heading. | Part C, step 3. The Crew's picture for each state is checked in Part G. | |
| **Done**, **Snooze** and **Move to tomorrow** were saved with the app closed, and the app started on each tap. | Part C, steps 4 to 7. | |
| After a restart, with the app not opened, a snooze came exactly one hour later, and a moved task stayed moved. | Part D, step 1. | |
| Clock set forward: the morning line **1 task today** and the evening line **1 task left** arrived. The evening notification opened the review. | Part B, steps 3 and 4. | |
| Reminders switched off cleared the reminders. Switched on, they came back. | Part N. | |
| **Call it a day** cancelled a snooze. | Part M, steps 1 to 3. | |
| The old Backlog link did not open again after the app was closed by Android and opened from the recent apps list. (Tested with a Backlog link, not a reminder link.) | Part J, with a reminder. | |
| Text size 200%: **Settings**, **Reminder setup** and **Plan tomorrow**. | Set the phone's text to its largest size, then open **Settings** and **Reminder setup**. | |
| Landscape: **Settings**. | Turn the phone sideways in **Settings**. | |

Not tested on the virtual phone, so check them on your phone: the Crew's picture for each state, the sound for each state, the sound settings in Android, and unsaved text (Part L).

---

## What only a real phone can prove first

### Part A · Reminder setup (US-19)

Open **Settings** (the gear icon at the top of **Today**), then tap the **Open** button on the row **Reminder setup**.

| Step | Do this | You should see | Result |
|---|---|---|---|
| 1 | Look at the four rows. | **Notifications**, **Reminder types**, **On-time reminders** and **No battery limit**. Each shows **On**, or a **Turn on** button. | |
| 2 | For a row that shows **Turn on**, tap it. Turn the setting on in Android's page. Go back to the app. | The row shows **On**. A row that shows **On** has no button. To open its Android page, go through Android's own Settings (Part K shows the route). | |
| 3 | If the line **Some reminders are turned off in Android's settings** shows, fix it in Android's settings and come back. | The line is gone. | |
| 4 | Tap **Send a test reminder**. Wait 10 seconds. | **It arrives in 10 seconds.** shows. Then a notification reads **Test reminder** and **This is how your reminders will look and sound.** | |

### Part B · The evening review, once (US-11, F-5, US-08)

This uses one evening notification, set a few minutes ahead, so you do not wait until 9:00 PM. It also proves that a reminder arrives after a restart.

Before step 1, add two **Test** tasks for today, with no reminder: tap **+**, type `Test 34`, tap **Pick a day**, then today, tap **Deadline (optional)** and pick today, then tap the button that starts with **Add to**. Do the same for `Test 35`. A deadline of today puts them before real tasks that have no deadline.

| Step | Do this | You should see | Result |
|---|---|---|---|
| 1 | In **Settings**, find **Evening review time**. Write down the time it shows (9:00 PM by default). Tap it, pick a time six minutes from now, and confirm. | The row shows the new time. | |
| 2 | Press Home. Restart the phone: switch it off, then on. Unlock it. Do not open the app. | The phone is back. | |
| 3 | Wait until the time from step 1. Do not touch the phone. | A notification reads **N tasks left**, and **Decide where it goes and plan** (one task) or **Decide where they go and plan** (more), with tomorrow's day name. If no task is open, it reads **All done** and **Plan** with tomorrow's day name. Then tap it: the plan opens at once. Go to step 6. | |
| 4 | Tap the notification. | The review opens with the line **N left to decide**. The task shows **Move to** with tomorrow's day name, **Another day**, **Back to backlog**, **I did this** and **Delete**. **If the task is a Test task:** go to step 5. **If it is a real task:** do not tap any choice. Tap **Close** at the top. Nothing changes: the task keeps its day and time and stays open. Write down "real tasks left alone". Go to step 7. | |
| 5 | For each **Test** task, tap **Move to** (for `Test 34`) or **Back to backlog** (for `Test 35`). Stop at the first real task: tap **Close** as in step 4. | After **Move to**, `Test 34` leaves the review and is on tomorrow in **Week**. After **Back to backlog**, `Test 35` leaves the review and is in **Backlog**, with no day. The next task shows, or the plan opens when none is left. | |
| 6 | Only if the review ended with your choices (no real task was left): the plan opens. Tap **Finish**. | The plan's heading is **Plan** and tomorrow's day name. After **Finish**, a note reads **[tomorrow's day] is planned:** and the number of tasks. If you closed the review at a real task, the plan does not open: write that down and go on. | |
| 7 | Open **Settings**. Set **Evening review time** back to the time you wrote down in step 1. | The row shows that time. | |

### Part C · Three reminders with the app closed and airplane mode on (US-08, F-4)

| Step | Do this | You should see | Result |
|---|---|---|---|
| 1 | Tap **+**. Type `Test 1`. Tap **Pick a day**, then today. Tap **Remind me at (optional)** and pick a time three minutes from now. Tap the button that starts with **Add to**. Repeat for `Test 2` and `Test 3`. Write down the time of each. | Each task is added for today with its time. | |
| 2 | Swipe **Daily Backlog** away from the recent apps. Turn on **airplane mode**. | The app is closed. | |
| 3 | Wait until one minute after the time. Do not touch the phone. | Three notifications, each with its own title (**Test 1**, **Test 2**, **Test 3**), the text **It's time. Future you says thanks.** and three buttons: **Done and dusted**, **Snooze for 1h**, **Move to tomorrow**. They may sit under one **Reminders** heading. | |
| 4 | On **Test 1**, tap **Snooze for 1h**. Write down the time. | The notification reads **I'll remind you in an hour** for about 5 seconds. | |
| 5 | On **Test 2**, tap **Move to tomorrow**. | The notification reads **Moved to** and tomorrow's day name for about 5 seconds. | |
| 6 | On **Test 3**, tap **Done and dusted**. | The notification closes. | |
| 7 | Turn off **airplane mode**. Wait one minute. Open the app. | **Test 2** is under tomorrow in **Week**. **Test 3** is ticked, at the bottom of **Today**. **Test 1** is still open for today, and it comes back in an hour. | |

### Part D · The hour after the snooze (US-08, F-4)

**Start Part D after Part C, step 4.** This is one hour. The parts E to L run during it, in any order. Do not tick, delete or move **Test 1** during this hour. Do not do Parts M or N during it. If the hour ends while silent mode (Part E) or Do Not Disturb (Part F) is on, **Test 1** comes back without a sound. That is expected: write it down and go on.

| Step | Do this | You should see | Result |
|---|---|---|---|
| 1 | Wait until one hour after the time you wrote down in Part C, step 4. | **Test 1** comes back with its three buttons, and it rings. Tap **Done and dusted**. | |
| 2 | Open the app. | **Test 1** is ticked, at the bottom of **Today**. | |

### Part E · Silent mode (F-4)

| Step | Do this | You should see | Result |
|---|---|---|---|
| 1 | Turn on **silent mode**. Tap **+**, type `Test 5`, tap **Pick a day**, then today. Tap **Remind me at (optional)** and pick a time two minutes from now. Tap the button that starts with **Add to**. Then swipe the app away. | At the time, the notification appears on the screen. No sound plays. Vibration is fine. | |
| 2 | Turn off silent mode. | Nothing. | |

### Part F · Do Not Disturb (F-4)

| Step | Do this | You should see | Result |
|---|---|---|---|
| 1 | Turn on **Do Not Disturb** in Android. Tap **+**, type `Test 6`, tap **Pick a day**, then today. Tap **Remind me at (optional)** and pick a time two minutes from now. Tap the button that starts with **Add to**. Then swipe the app away. | At the time, no sound plays. | |
| 2 | Pull down the notification shade. | **Test 6** is in the list. | |
| 3 | Turn **Do Not Disturb** off. | Nothing. | |

### Part G · Character sounds (US-29, F-4)

| Step | Do this | You should see | Result |
|---|---|---|---|
| 1 | In **Settings**, check that **Character sounds** is on. Open **Character** and tap **The Crew**. Tap **+**, type `Test 7`, tap **Pick a day**, then today, tap **Remind me at (optional)** and pick a time two minutes from now, tap **Add to**. Then swipe the app away. | At the time, you hear one of The Crew's short tones, not your phone's default sound. The picture is The Crew's picture for the state. | |
| 2 | Open **Character** and tap your pictures. Tap **+**, type `Test 8`, the same way for today, two minutes from now. Then swipe the app away. | The picture is yours for the state. You hear your sound for that state if your pictures have one. If the state has no sound, you hear the phone's default. | |
| 3 | In **Settings**, turn **Character sounds** off. Tap **+**, type `Test 9`, the same way for today, two minutes from now. Then swipe the app away. | You hear the phone's default sound. | |
| 4 | Turn **Character sounds** on, and choose the pack you want in **Character**. | Nothing. | |

### Part H · A full tomorrow (F-4)

`Test 2` from Part C is already on tomorrow. Count the rows under tomorrow in **Week**, not the tasks you think you added.

| Step | Do this | You should see | Result |
|---|---|---|---|
| 1 | If tomorrow already has five rows or more, skip this step. Otherwise tap **+**, type `Test 20`, tap **Pick a day**, then tomorrow, tap **Add to**. Repeat with `Test 21`, `Test 22` and so on, until **Week** shows five rows under tomorrow. | Tomorrow has five rows in **Week**. Write down the count. | |
| 2 | Tap **+**, type `Test 25`, tap **Pick a day**, then tomorrow, tap **Add to**. | A note reads tomorrow's day name with **already has 5 tasks**, and the buttons **Pick another day** and **Add anyway**. Tap **Add anyway**. **Week** now shows six rows under tomorrow. | |
| 3 | Tap **+**, type `Test 26`, tap **Pick a day**, then today, tap **Remind me at (optional)** and pick a time two minutes from now, tap **Add to**. Swipe the app away. When it rings, tap **Move to tomorrow**. | The notification reads **Moved. [tomorrow's day] now has N tasks**. N is one more than the rows under tomorrow in **Week** before the move (seven, if step 2 showed six). In **Week**, tomorrow has N rows. | |

### Part I · Changing a reminder's time (US-15)

| Step | Do this | You should see | Result |
|---|---|---|---|
| 1 | Tap **+**, type `Test 27`, tap **Pick a day**, then today, tap **Remind me at (optional)** and pick a time three minutes from now, tap **Add to**. Write down the time. Open `Test 27` by tapping its row. Tap **Change** beside its day, tap today, tap **Remind me at (optional)** and set it to five minutes from now. Then tap the button that starts with **Schedule for**. Do not tap **Save**. | The sheet closes and the task shows the new time. | |
| 2 | Watch the first time. | Nothing rings at the first time. | |
| 3 | Watch the new time. | The reminder rings at the new time. | |

### Part J · An old reminder link (US-08)

| Step | Do this | You should see | Result |
|---|---|---|---|
| 1 | Tap **+**, type `Test 28`, tap **Pick a day**, then today, tap **Remind me at (optional)** and pick a time two minutes from now, tap **Add to**. Swipe the app away. When it rings, tap the notification's words, not a button. | The app opens to **Today**. No message appears, because the task is open. | |

The second check, an old link opened after the app was closed by Android, is done by the developer on the virtual phone. It is not on your phone.

### Part K · Android's sound settings (US-29)

The row **Reminder types** has no button once it shows **On**. Its page is reached through Android's own Settings.

| Step | Do this | You should see | Result |
|---|---|---|---|
| 1 | In Android's **Settings**, open **Apps**, then **Daily Backlog**, then **Notifications**. Open the group **Character sounds**. Find **Reminders: nearly there**. If you do not see these types, look for a setting in Notifications, under Advanced settings, that manages notification categories for each app, and turn it on. Choose a different sound. Go back. | Android's page shows the sound you chose. | |
| 2 | Open the app, then **Settings**, then **Reminder setup**. Check the four rows. Then go to Android's **Settings** again, by the same route, and open **Character sounds**. | The four rows still show **On**. Your sound is still the one you chose in Android. | |

### Part L · Unsaved text (SPEC F-7)

| Step | Do this | You should see | Result |
|---|---|---|---|
| 1 | Tap **+**, type `Test 29`, then tap the back arrow or **Close**. | The question **Discard what you typed?** shows, with **Keep writing** and **Discard**. | |
| 2 | Tap **Keep writing**. | The sheet stays open with `Test 29` in it. | |
| 3 | Tap **Close** again, then tap **Discard**. | The sheet closes. Nothing is added. | |

### Part M · Snooze, then Call it a day (US-13)

**Start Part M only when** Part D has rung, and every reminder set for today has rung (Parts C, E, F, G, H, I and J). **Call it a day** cancels today's reminders, so choose an hour with no reminder of your own. It is undone by **Keep going after all** at step 5.

| Step | Do this | You should see | Result |
|---|---|---|---|
| 1 | In **Backlog**, tap **+**, type `Test 30`, tap **Add to backlog**. Then tap the snooze button on its row (it reads **Snooze for 1h** or another word, with **Remind me in 1h** under it). Write down the time. | The task shows a reminder time one hour ahead. | |
| 2 | In **Today**, tap **Call it a day**. If the button is not there, **Today** has no open task: tap **+**, type `Test 36`, tap **Pick a day**, then today, tap **Add to**, and then tap **Call it a day**. | The note reads **Today's reminders are off. See you at the evening review.** The character shows **That's enough for today.** | |
| 3 | Wait one hour from step 1. | **Test 30** does not ring. | |
| 4 | In **Backlog**, tap **+**, type `Test 31`, tap **Add to backlog**. Then tap the snooze button on its row. | The note reads **Saved. Reminders are off for today.** | |
| 5 | In **Today**, tap **Keep going after all**. | The note reads **Reminders are back on**. **Test 31** is set again for its hour, so it will ring then. | |

### Part N · Reminders off, then on (US-20)

**Start Part N only after Part M, step 5.** Turning **Reminders** off also cancels **Test 31**'s reminder. That is expected. It also silences your own reminders, so choose a time with none of your own.

| Step | Do this | You should see | Result |
|---|---|---|---|
| 1 | In **Settings**, turn **Reminders** off. Tap **+**, type `Test 32`, tap **Pick a day**, then today, tap **Remind me at (optional)** and pick a time two minutes from now, tap **Add to**. Then swipe the app away. | At the time, nothing rings. | |
| 2 | Turn **Reminders** on. Tap **+**, type `Test 33`, the same way for today, two minutes from now. Then swipe the app away. | At the time, **Test 33** rings. | |

### Part O · Clean up the test tasks (before midnight, after Part N)

Do this part **before midnight**. A **Test** task ticked on an earlier day cannot be opened anywhere in the app any more. It then stays hidden and does no harm, but it cannot be deleted.

Delete only tasks named **Test** followed by a number (such as **Test 4**). Ticked or open, delete them all now. For each one: open it, tap **Delete task**, then tap **Delete** in the question **Delete this task?**.

| Step | Do this | You should see | Result |
|---|---|---|---|
| 1 | Delete every task named **Test** followed by a number, in **Today**, **Backlog** and **Week**. | Each one is gone from **Today**, **Backlog** and **Week**. | |
| 2 | Look at **Settings**. | **Evening review time** shows your time again, and **Reminders** and **Character sounds** are on. | |

### Part P · The morning summary the next day

Do this part the next morning. It checks that the reminders still arrive after the restart in Part B. It needs no **Test** task.

| Step | Do this | You should see | Result |
|---|---|---|---|
| 1 | Wait for 8:00 AM. Do not touch the phone. | A notification reads a count such as **3 tasks today**, and **First:** with the top task's name. If one is due today, it adds **1 due today**. If nothing is planned, it reads **Nothing planned today**. | |

---

## Not in this checklist

The developer checks these on the virtual phone or by test, not on your phone: a damaged pack, and the two messages **Already done** and **This task is gone** when you tap an old reminder. A reminder for a task you ticked is removed when you tick it, so there is no old reminder to tap. Two reminders missed at once is not tested on any phone yet; the developer will add it.

---

## When you are done

- [ ] Part 0: the install is this version, and your tasks are still there
- [ ] Part A: all four rows show **On**, and the test reminder arrived
- [ ] Parts B to N: each row above matches what you saw, or you wrote down what differs
- [ ] Part O, before midnight: only the **Test** tasks were deleted
- [ ] Part P, the next morning: the morning summary arrived
- [ ] Anything that differed or failed is written down, and the developer has it
- [ ] Your reminders are relied on only after this checklist has passed

Words in quotes are the words on the screen. If a word on your screen differs, write down the word you see.
