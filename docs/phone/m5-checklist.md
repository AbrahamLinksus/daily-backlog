# M5 phone checklist

This checklist is for you, the owner. It covers the home screen widget: adding it, its two sizes, ticking a task and undoing it, ticking with the app closed, a change made in the app, hiding task names, a late task, midnight, and a restart.

**Already tested on the virtual phone:** the developer checked the widget there: that it is offered, both sizes, tick and undo, midnight, a restart, an app update, a clock change, and the late line. Parts 0 to 11 below still need your phone.

**Install over the app you have. Do not uninstall.** Part 0 installs this version over the app on your phone. Your tasks stay.

**Time:** the late-task part (Part 7) waits about **3 minutes**. The midnight part (Part 9) needs you to start about **15 minutes before midnight**. Each wait can run beside other things. Keep the phone on. Every other step needs no wait.

**Test tasks:** the checks add tasks named **Test 1**, **Test 2** and so on. Only those are deleted (Part 11). Never delete, move or change a task with another name.

**On the widget, act only on a row named Test.** If a real task is the top row, leave it alone and tap the **Test** row instead. If no **Test** row is on the widget, do the step in the app instead, or write it down and go on.

**Before you start:** this project is public. Copy this file to a folder outside the project, and write your results only in that copy.

**If a step fails:** write down what you saw and stop. The developer makes it a new task. The exception is Part 7, step 3, which says to carry on.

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
| 5 | On the phone, open **Daily Backlog**. Open **Settings**. | The row **Hide task names on widget** is there, with the note **Keeps tasks off your home screen**. If it is not, stop: the install is not this version. | |
| 6 | Look at **Today** and **Backlog**. | Your tasks are all still there. | |

---

## Part 1 · Seven test tasks for today

The widget needs seven tasks today, so that the full list shows **2 more**. Each **Test** task gets a deadline of today. That puts the Test tasks above real tasks that have no deadline, so they are the top rows on the widget.

| Step | Do this | You should see | Result |
|---|---|---|---|
| 1 | Tap **+**. Type `Test 1`. Tap **Pick a day**, then today. Tap **Deadline (optional)**, then today. Tap the button that starts with **Add to**. Do the same for `Test 2`, `Test 3` and so on, until the line at the top of **Today** reads **of 7**. If the note **already has 5 tasks** shows, tap **Add anyway**. | Each is added for today with a deadline of today. | |
| 2 | Open **Today**. | Seven tasks are on today's list, and the line at the top reads such as **Thursday, 0 of 7 done**. Each **Test** task shows **Due today**. | |

---

## Part 2 · Adding the widget

| Step | Do this | You should see | Result |
|---|---|---|---|
| 1 | Open **Settings**. Scroll to the bottom. If the row **Add widget** is there, tap its **Add** button, then confirm in Android's box. | The widget appears on the home screen. | |
| 2 | Only if there is no **Add widget** row, or it shows **Long-press the home screen, then choose Widgets.**: press and hold an empty spot on the home screen, tap **Widgets**, find **Daily Backlog**, press and hold it, and drop it on the home screen. | The widget appears, as in step 1. | |
| 3 | Look at the widget. | It shows the walk: a short line, the count such as **0 of 7**, a path, a flag, and the character. With none done, the short line is **We have all day.** | |

---

## Part 3 · Both sizes

| Step | Do this | You should see | Result |
|---|---|---|---|
| 1 | Press and hold the widget, then drag its bottom handle down until the list of tasks appears. | The full list: the character with its line, a bar of segments, up to five tasks with their ticks and due text, and **N more** for the rest (**2 more** with seven tasks). With more than five tasks, the line reads **That's a lot for one day. Move something?** | |
| 2 | Drag the handle back up. | The walk is back: the short line, the count, the path and the flag. | |
| 3 | Look at the character on the walk. | It stands at the start of the path. With none done, the short line reads **We have all day.** After one tick in Part 4, it reads **I barely moved.** | |

---

## Part 4 · Tick and undo

| Step | Do this | You should see | Result |
|---|---|---|---|
| 1 | In the full list, tap the empty tick of the top open row named **Test** (at first, `Test 1`). | At once the tick fills with an orange circle and a check mark, the title is struck through, and the count goes up (**1 of 7**). The character moves one step toward the flag. | |
| 2 | Within 5 seconds, tap the same filled tick again. | The tick is empty again, the title is normal again, and the count is back to **0 of 7**. That is the undo. | |
| 3 | Tap the empty tick again, then wait more than 5 seconds. | About 5 seconds after the tick, `Test 1` moves below the open rows. The count is **1 of 7**. | |
| 4 | Tap the words of a **Test** row, or the walk. | The app opens to **Today**. | |

---

## Part 5 · Ticking with the app closed and offline

| Step | Do this | You should see | Result |
|---|---|---|---|
| 1 | Swipe **Daily Backlog** away from the recent apps. Turn on **airplane mode**. | The app is closed. | |
| 2 | On the widget, tap the empty tick of the top open row named **Test** (now `Test 2`). Wait 5 seconds. | `Test 2` moves below the open rows. The count goes up by one (**2 of 7**). The character has changed. | |
| 3 | Turn off **airplane mode**. Open **Daily Backlog**. | **Today** shows `Test 2` as done. The count matches the widget. | |

---

## Part 6 · A change in the app shows on the widget

| Step | Do this | You should see | Result |
|---|---|---|---|
| 1 | Open **Daily Backlog**. Tap **+**, type `Test 8`, tap **Pick a day**, then today, and tap the button that starts with **Add to**. Swipe the app away or press Home, so the app is in the background. | (Nothing yet.) | |
| 2 | Look at the widget. Start a stopwatch as you press Home. | Within 5 seconds the count goes up by one: the walk reads **of 8**, or the full list shows **3 more**. `Test 8` is probably under **more**, because the rows above it are **Test** rows. That is expected. Check the count, not the names. | |

---

## Part 7 · A late task

This part waits about 3 minutes. Keep the task names showing; Part 8 hides them.

| Step | Do this | You should see | Result |
|---|---|---|---|
| 1 | Open **Daily Backlog**. Tap **+**, type `Test 9`, tap **Pick a day** and then today. Tap **Remind me at (optional)** and pick a time three minutes from now. Tap the button that starts with **Add to**. Swipe the app away. Then drag the widget to the full list (Part 3, step 1) and leave it there. | (Nothing yet.) | |
| 2 | Wait until the minute after that time: for a time of 5:30, look at 5:31, not 5:30. Do not touch the widget. Look at the line. | The line reads **“Test 9” is still waiting.** If it names another task that is also late, write that down: that is expected. | |
| 3 | If the line does not change within a minute, write down what you see. The developer is fixing this. Carry on to Part 8. | (Nothing to see if it worked.) | |
| 4 | Tick `Test 9`: on the widget if its row is in the list, or in **Today** if it is not. | The late line goes. The line is the one for the count: with more than five tasks, **That's a lot for one day. Move something?** | |

---

## Part 8 · Hiding task names

| Step | Do this | You should see | Result |
|---|---|---|---|
| 1 | Open **Daily Backlog**, then **Settings**. Turn on **Hide task names on widget**. Press Home. | Within 5 seconds the widget shows no task names. The walk shows at every size, including the full list, with no rows. | |
| 2 | Look at the widget's walk. Drag it to the tall size, then back. | The walk stays, with its short line and count. No task name appears. | |
| 3 | Open **Settings** and turn **Hide task names on widget** off. Press Home. | The names come back on the full list within 5 seconds. | |
| 4 | Turn **Hide task names on widget** on again. Tap **+**, type `Test 21`, tap **Pick a day**, then today, tap **Remind me at (optional)** and pick a time two minutes from now, tap **Add to**. Swipe the app away. Do not touch the widget. Wait until the minute after that time and read the line. After that, turn **Hide task names on widget** off again, as in step 3. | The line reads **One task is still waiting.** If it does not, write that down and go on. | |

---

## Part 9 · Midnight

Start this part about 15 minutes before midnight. Keep the phone on.

Before midnight, delete every **Test** task planned for today, ticked or open. A ticked **Test** task from today cannot be opened after midnight, so it must go before then. Keep `Test 10` for tomorrow.

| Step | Do this | You should see | Result |
|---|---|---|---|
| 1 | Before midnight, open **Daily Backlog**. Delete each **Test** task for today (every **Test** task for today, such as `Test 1` to `Test 9` and `Test 21`, those still there): open it, tap **Delete task**, then **Delete**. Then tap **+**, type `Test 10`, pick tomorrow's day, and tap the button that starts with **Add to**. Swipe the app away. Look at the widget and write down its count, such as **0 of 2**. | No **Test** task is left on today's list. `Test 10` is added for tomorrow. | |
| 2 | Wait until after midnight. Do not open the app. | Without opening the app, the widget shows tomorrow: its count, such as **0 of 1**, or **Nothing planned today** if tomorrow has nothing. | |
| 3 | Write down the count you see after midnight. Open the app and look at **Today**. | The widget's count matches tomorrow's tasks in the app. | |

---

## Part 10 · A restart

| Step | Do this | You should see | Result |
|---|---|---|---|
| 1 | Swipe **Daily Backlog** away. Look at the widget and write down its count and character. Restart the phone: switch it off, then on. Unlock it. Do not open the app. | Within a minute of unlocking, the widget is there and shows the same count and character as before the restart. | |

---

## Part 11 · Clean up the test tasks

Delete only tasks named **Test** followed by a number. For each one: open it, tap **Delete task**, then tap **Delete** in the question **Delete this task?**.

`Test 10` is planned for the new day, so it is in **Today**: open it there and delete it. If Part 11 is done a day later, in the review tap **Close** at the first real task, and write down that `Test 10` is left. A **Test** task ticked on an earlier day cannot be opened any more. It stays hidden and does no harm.

| Step | Do this | You should see | Result |
|---|---|---|---|
| 1 | Delete every task named **Test** followed by a number that is still shown in **Today**, **Backlog** or **Week**. | Each one is gone from **Today** and the widget. | |
| 2 | Look at **Today**. | Only your own tasks remain. | |

---

## For you to decide (not checked in this checklist)

- **One task is still waiting.** With names hidden, the widget should draw this sentence in the full list (Part 8, step 4). Write down what you see there. Whether the sentence should be drawn, or the words changed, is the owner's decision.

---

## When you are done

- [ ] Part 0: the install is this version, and your tasks are still there
- [ ] Parts 1 to 10: each row matches what you saw, or you wrote down what differs
- [ ] Part 9, before midnight: the **Test** tasks for today were deleted
- [ ] Part 11: only the **Test** tasks were deleted
- [ ] Anything that differed or failed is written down, and the developer has it

Words in quotes are the words on the screen. If a word on your screen differs, write down the word you see.
