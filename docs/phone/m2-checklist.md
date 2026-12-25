# M2 phone checklist

This checklist is for you, the owner. It covers the app without reminders and without the home screen widget: **Today**, **Backlog**, **Week**, adding and changing tasks, the character, and the scrolling. Reminders come in M4 and the widget in M5.

**Time:** no step waits for a clock, so no total is given. You can stop between parts and go on later. Nothing here needs Notion or the internet.

**Before you start:** this project is public. Copy this file to a folder outside the project, and write your results only in that copy.

**Test tasks:** from now on the app is the one you use for real. Every task this checklist adds is named **Test 1**, **Test 2** and so on. At the end (Part 5) you delete only those. Never delete, move or change a task with another name. Your own tasks: you only look at them in this checklist.

**If a step fails:** write down what you saw and stop. Do not go on to the next part. The developer makes it a new task.

---

## Part 1 · Speed test: the app opens to Today in under 2 seconds

The speed test is a separate app called **Backlog speed test** with 5,000 made-up tasks. Your real app is not touched.

Needs: the phone connected with a cable, and USB debugging on (build-and-install.md, Part 4).

| Step | Do this | You should see | Result |
|---|---|---|---|
| 1 | On the PC, open **Git Bash** in the project folder. Run `git switch main`. | `Switched to branch 'main'` or `Already on 'main'`. | |
| 2 | Run `npm ci --ignore-scripts`. Wait; it can take several minutes. | The packages install and the line ends without an error. | |
| 3 | Run `EXPO_NO_TELEMETRY=1 npx --no-install expo prebuild --platform android --clean --no-install`. | The line ends without an error. | |
| 4 | Run `bash scripts/build-apk.sh --speed-test`. Wait; it takes several minutes. | The script prints `== 1/6` to `== 6/6`. Its last line names `dist/daily-backlog-speedtest-0.1.0.apk`. | |

Then, in PowerShell, open the project folder: in File Explorer, click the address bar, type `powershell` and press Enter. Run the box below.

```powershell
& "$env:USERPROFILE\android-dev\sdk\platform-tools\adb.exe" install -r dist\daily-backlog-speedtest-0.1.0.apk
```

| Step | Do this | You should see | Result |
|---|---|---|---|
| 5 | Run the box above. | The last line says `Success`. | |
| 6 | On the phone, open **Backlog speed test**. Wait for **Today**. The first open fills the app with the 5,000 tasks, so it can be slow. | **Today** appears with its line at the top, such as **Thursday, 0 of 3 done**. | |
| 7 | Swipe **Backlog speed test** away from the recent apps. Start a stopwatch (or the timer in your clock app) as you tap its icon. Stop it when **Today** is fully shown with its list. Write the seconds down. | The time is **under 2 seconds**. | |
| 8 | Repeat step 7 two more times. | Each time is **under 2 seconds**. | |
| 9 | Press and hold **Backlog speed test** (the speed test app, not Daily Backlog), tap **Uninstall**, and confirm. | The speed test is gone. **Daily Backlog** is still there, if it was installed. | |

---

## Part 2 · Install the real M2 app

The M1 test app is also called **Daily Backlog**. It has no tabs. It holds only M1 test data. Finish the M1 phone tests first (the M1 checklist) before you go on, because steps 10 and 11 can remove that app. Step 10 tells you which app is on the phone.

| Step | Do this | You should see | Result |
|---|---|---|---|
| 10 | Only if **Daily Backlog** is on the phone: open it and look at the bottom of the screen. If it is not on the phone, skip steps 10 and 11. | Either the three tabs **Today**, **Backlog** and **Week**: this is the real app. Skip step 11 and go to step 12. Or only **Recorded actions** and no tabs: this is the M1 test app. Go to step 11. Anything else: stop and tell the developer. | |
| 11 | Only if step 10 showed **Recorded actions** and no tabs: press and hold **Daily Backlog**, tap **Uninstall**, and confirm. Uninstall nothing else. | The M1 test app is gone. | |
| 12 | Move every `.apk` file out of the `dist` folder in the project into a **new** folder outside the project. Make a new folder each time, such as **Old APKs**, then **Old APKs 2**. Move them, do not delete them. | The `dist` folder has no `.apk` files. | |
| 13 | In Git Bash in the project folder, run `npm ci --ignore-scripts`, then `EXPO_NO_TELEMETRY=1 npx --no-install expo prebuild --platform android --clean --no-install`. | Each line ends without an error. | |
| 14 | Keep the `character-pack` folder in the project folder. Run `bash scripts/build-apk.sh`. Wait. | The script prints `Packs included:` with a number above 0. Its last line names `dist/daily-backlog-0.1.0.apk`. | |

Then, in PowerShell in the project folder (as in Part 1), run these two boxes, one after the other.

```powershell
Rename-Item dist\daily-backlog-0.1.0.apk daily-backlog-0.1.0-with-packs.apk
```

```powershell
& "$env:USERPROFILE\android-dev\sdk\platform-tools\adb.exe" install -r dist\daily-backlog-0.1.0-with-packs.apk
```

| Step | Do this | You should see | Result |
|---|---|---|---|
| 15 | Run the two boxes above. | The rename gives no message. The install's last line says `Success`. If it does not, read the line. If it says the signature does not match (for example `INSTALL_FAILED_UPDATE_INCOMPATIBLE`), stop, do **not** uninstall anything, and tell the developer. | |
| 16 | On the phone, open **Daily Backlog**. | **Today** shows a character with its line. **Settings** shows the row **Character**, and it lists **The Crew** and your pictures. If you kept the real app from before, your tasks are still there. | |

---

## Part 3 · Already tested on the virtual phone, a quick look is enough

The developer ran these on a virtual phone (an Android emulator). A quick look on your phone is enough. Each row is one story from SPEC section 3. Every step in this part uses **Test** tasks only. Each step says which day to use.

| Story | Do this | You should see | Result |
|---|---|---|---|
| US-03 | Tap **+**. Type `Test 1`. Tap **Add to backlog**. | The sheet stays open and empty. A note reads **Added to your backlog, ranked** and the rank. | |
| US-03 | Tap **+**. Clear the title, so it is empty. | The **Add to backlog** button cannot be pressed. | |
| US-04 | Tap **+**. Type `Test 2`. Tap **Pick a day**, then tomorrow in the row of days. Tap the button that starts with **Add to**. Open **Week**. | `Test 2` is under tomorrow's day name. It is not in **Backlog**. | |
| US-05 | Tap **+**. Type `Test 3`. Tap **Pick a day**, then today in the row of days. Tap the button that starts with **Add to**. Open **Today**. Tick `Test 3`. | `Test 3` moves to the bottom of the list, ticked. The line at the top shows today's name and the count, such as **Thursday, 1 of 2 done** (the count includes your own tasks for today). The character and its line change. | |
| US-06 | Tap **+**. Type `Test 4`. Tap **Pick a day**, then **Later**. In the date field, choose a date ten days ahead. Tap the button that starts with **Add to**. Open **Week**. | Under **Later**, at the bottom, `Test 4` shows with its date. Tap it: it opens. | |
| US-07 | For each task: tap **+**, type the title, tap **Pick a day**, tap the day three days ahead, then tap the button that starts with **Add to**. Do this for `Test 5`, `Test 6`, `Test 7`, `Test 8`, `Test 9` and `Test 10`. | Adding `Test 10`, the sixth, shows a note: **[that day] already has 5 tasks**, with **Pick another day** and **Add anyway**. Tap **Add anyway**. In **Week**, that day now has six rows. | |
| US-12 | Add `Test 11`, `Test 12`, `Test 13` and `Test 14` for today: tap **+**, type the title, tap **Pick a day**, then today, then the button that starts with **Add to**. Back in **Today**, untick `Test 3` if it is ticked. Open **Settings**, then **Character**, then tap **The Crew**. Back in **Today**, tick `Test 3`, `Test 11`, `Test 12`, `Test 13` and `Test 14` one at a time. | Today shows five tasks: `Test 3` and `Test 11` to `Test 14`. Each state shows its line: **We have all day. Technically.** (none done), **One down. I barely moved.** (one), **Three done. Smooth work.** (three), **One to go. Don't stop now.** (four), **All clear. Enjoy your evening.** (all five). If Today shows more than five tasks, one of your own tasks is on today: write it down and go on. | |
| US-13 | Today has all five ticked now, so untick `Test 3` first: tap its filled tick. Then tap **Call it a day**. Then tap **Keep going after all**. | After the untick, `Test 3` is open again. **Call it a day** shows while a task is open. After **Call it a day**, the character shows **That's enough for today.** and the note reads **Today's reminders are off. See you at the evening review.** After **Keep going after all**, the note reads **Reminders are back on**. | |
| US-14 | Open **Settings**. On the **Character** row, tap **Change**. Tap **The Crew**, then tap the other pack (your pictures). | Each pack shows three of its pictures. One tap switches **Today** each time. | |
| US-15 | Open `Test 4` by tapping its row under **Later** in **Week**. Change its title to `Test 4 edited`. Tap **Save**. Tap its row again. Tap **Mark as done**. Tap its row again. | After **Save**, the sheet closes, and in **Week** the row under **Later** reads `Test 4 edited`. After **Mark as done**, the sheet closes, and the row stays under **Later**, at the bottom, done. When you open it the third time, the button reads **Mark as not done**. Tap **Close**. | |
| US-16 | Open `Test 2` (under tomorrow in **Week**). Tap **Delete task**. Read the question. Tap **Cancel**. | The question **Delete this task?** names the task in quotes. After **Cancel**, nothing has changed: `Test 2` is still under tomorrow in **Week**. | |
| US-23 | In **Today**, scroll down slowly, then back up. | The character slides into the bottom right corner and the card slides up in front of it. The top bar shows the line and the count. Scrolling back brings everything back. | |
| US-24 | Tap **+**. Type `Test 15`. Tap **Deadline (optional)** and pick a day two days ahead. Tap **Add to backlog**. | `Test 15` is in **Backlog**, not in **Week**. Its row shows **Due** and the day, such as **Due Fri 25 Dec**, in orange. | |
| US-25 | In **Backlog**, look at the order of the tasks. | `Test 15` has a deadline, so it is above `Test 1`, which has none, even though `Test 1` was added first. | |
| US-27 | In **Backlog**, look at `Test 1`. Before you tap anything, check its four buttons. Tap its **Pick a day** button, pick the day two days ahead, then tap **Schedule for** and that day. | Before: each button has a word and, under it, the plain action. After **Schedule for**: `Test 1` leaves **Backlog** and is under that day in **Week**. | |

---

## Part 4 · What only a real phone can prove first

These are the checks the virtual phone cannot make: how it feels, how it looks on your screen, and how it handles real use. Where a step adds a task, it is a **Test** task.

| Story | Do this | You should see | Result |
|---|---|---|---|
| US-23 | In **Today**, with your pictures chosen, scroll slowly, fast, and back and forth for about 30 seconds. | No stutter, no jumps, no flicker of the character. | |
| US-23 | Open **Settings** and search for **Remove animations**. Turn it on. Open **Today** and scroll. Turn it off again. | The character stays at the top and the card stays solid. | |
| US-12 | Open **Settings**, then **Character**, and tap **The Crew**. Look at each state in **Today** as in Part 3. | The Crew's drawings are sharp, with clean edges, at full screen, in every state. | |
| US-14 | Only if one of your pictures moves: choose that pack, then tick a **Test** task so its state changes. | The picture plays once and then stays still. It does not loop. | |
| US-07 | Tap **+**. Type `Test 16`. Tap **Pick a day**, then today. Tap **Remind me at (optional)** and pick a time that has already passed today. Tap the button that starts with **Add to**. | The note **That time has passed. Pick a later one.** shows. `Test 16` is not added. Tap **Close**, then **Discard**. | |
| US-24 | Tap **+**. Type `Test 17`. Tap **Deadline (optional)** and pick a day. Tap **Pick a day** and pick a day after that deadline. Tap the button that starts with **Add to**. | The note **That's after the deadline** with that day's date shows. You can still add the task: `Test 17` is added. | |
| US-03 | Tap **+**. Type `Test 18`, then keep typing until the title is about 185 letters. | The counter under the title reads **185 of 200**. The counter appears from 180 letters. Tap **Close**, then **Discard**. Nothing is added. | |
| US-04 | Tap **+**. Type `Test 19`. Tap **Pick a day**, then **Later**. Open the date field (**Choose a date**). | The days before today are greyed out and cannot be picked. Tap **Close**, then **Discard**. Nothing is added. | |
| Icon | Look at the home screen. | The app icon is a snail looking over a task list, in dark grey and orange. The notification icon is checked the first time a reminder comes (M4). | |
| Layout | Turn the phone sideways and open **Today**, then **Backlog**. | Nothing is cut off and nothing needs sideways scrolling. | |

---

## Part 5 · Clean up the test tasks

Do this part **before midnight**. A **Test** task that was ticked on an earlier day cannot be opened anywhere in the app any more. It then stays hidden and does no harm, but it cannot be deleted.

Delete only tasks named **Test** followed by a number, such as `Test 4 edited`. For each one: open it, tap **Delete task**, then tap **Delete** in the question **Delete this task?**.

| Step | Do this | You should see | Result |
|---|---|---|---|
| 1 | Delete every task named **Test** followed by a number, ticked or not. | Each one is gone from **Today**, **Backlog** and **Week**. | |
| 2 | Look at **Backlog**, **Today** and **Week**. | Only your own tasks remain. | |

---

## When you are done

- [ ] Part 1: three times under 2 seconds, and **Backlog speed test** removed
- [ ] Part 2: the real app installed (or the M1 test app removed first), and **Today** and **Character** work
- [ ] Part 3: each row looks as described, or you wrote down what differs
- [ ] Part 4: each row looks as described, or you wrote down what differs
- [ ] Part 5, before midnight: only the **Test** tasks were deleted
- [ ] Anything that differed or failed is written down, and the developer has it

Words in quotes are the words on the screen. If a word on your screen differs, write down the word you see.
