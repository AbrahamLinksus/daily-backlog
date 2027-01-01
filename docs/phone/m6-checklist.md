# M6 phone checklist

This checklist is for you, the owner. It covers the backup folder, the daily backup file, a restore, a second character pack, a sound for one state, and one week of evening reviews.

**Made-up tasks only.** Every task in this checklist is named **Test R1**, **Test R2** and so on. Delete only those. Never restore, delete, move or change a task with another name.

**A restore also changes Notion.** Once Notion is connected, a restore sends its changes to Notion. Tasks that are removed go to Notion's trash. Run Part 3 and Part 4 only with **Test** tasks.

**Android 11 and later:** the app can only use a backup folder inside **Downloads**. Choose a folder inside Downloads in Part 1.

**Install this version over the app you have. Do not uninstall.** Your tasks stay.

**Before you start:** this project is public. Copy this file to a folder outside the project, and write your results only in that copy.

**If a step fails:** write down what you saw and stop. The developer makes it a new task.

---

## Part 0 · Install this version

Build and install the app as in `build-and-install.md`, Parts 6 to 8. Use the build from the branch `main`, and install it with `adb install -r`.

| Step | Do this | You should see | Result |
|---|---|---|---|
| 1 | Open **Daily Backlog**. Open **Settings**. | The row **Backup** is there, and so is the row **Restore**. | |
| 2 | Look at **Today**. | Your tasks are all still there. | |

---

## Part 1 · Choose a backup folder (US-18, F-9)

| Step | Do this | You should see | Result |
|---|---|---|---|
| 1 | Open **Settings**. Find the row **Backup**. | The row shows the note **Choose a folder to save a copy every day**, and the button **Choose folder**. | |
| 2 | Tap **Choose folder**. | Android's folder picker opens. | |
| 3 | In the picker, go to **Downloads**. Choose a folder inside it, and confirm the choice. | The picker closes. | |
| 4 | Look at the row **Backup**. | The note reads **Saving to** and the folder name. The button reads **Change folder**. | |
| 5 | If the picker does not allow a folder inside **Downloads**, do not choose another place. Write down what you saw and stop. | | |

---

## Part 2 · Today's backup file (US-18)

The app saves its daily backup once a day, usually at the first opening of that day. Changes made later that day are not in that file.

| Step | Do this | You should see | Result |
|---|---|---|---|
| 1 | Swipe **Daily Backlog** away from the recent apps. Open **Daily Backlog** again. Wait 10 seconds. | **Today** opens. | |
| 2 | Open **Settings**. Look at the row **Backup**. | Under the folder name it reads **Last backup on** and today's date, such as **28 Dec**. | |
| 3 | Open the file manager on your phone. Go to the folder you chose in Part 1. | A file named `backlog-` and today's date and `.json` is there. Its name has no other words in it, such as `backlog-2026-12-28.json`. | |
| 4 | Do not share that file. Leave it in the folder. | | |

If the row reads **Last backup failed on** and a date, write it down and stop.

---

## Part 3 · Restore a backup with a removal list (US-18, F-9)

**Read this first.** Every restore asks first. After you pick a file, the sheet shows its date and task count, and the words **Your tasks and settings will go back to how they were in this file.** Then it either lists the tasks that will be removed, under **These N tasks will be removed**, or says **No tasks will be removed.** Nothing changes until you tap **Restore**. **Cancel** changes nothing. A restore undoes every change made since the backup: ticks, moves, edits, and tasks deleted since then come back. With Notion connected, this is sent to Notion too. The app copies your current tasks first (step 9).

**Version 6 or later.** Version 5 restored at once when nothing would be removed. From version 6 on (versionCode 6) the app asks first in every case.

So add **Test R1** and **Test R2** (steps 1 and 2) before you pick the file. Then the list names them, and you can cancel before anything changes. Do this part before you change any real task that day. If the list names a task that is not a **Test** task, tap **Cancel**.

| Step | Do this | You should see | Result |
|---|---|---|---|
| 1 | Open **Daily Backlog**. Tap **+**. Type `Test R1`. Tap **Pick a day**, then today. Tap the button that starts with **Add to**. | `Test R1` is added. | |
| 2 | Do the same for `Test R2`. | `Test R2` is added. | |
| 3 | Open **Settings**. Find the row **Restore**. Tap its button **Open**. | The Restore screen opens, with the button **Choose file**. | |
| 4 | Tap **Choose file**. In the picker, choose today's file from Part 2. | The sheet shows the date and the number of tasks in the file, such as **28 Dec 2026, 16 tasks**, and the words **Your tasks and settings will go back to how they were in this file.** | |
| 5 | Read the list under it. | The words read **These 2 tasks will be removed**, with `Test R1` and `Test R2` under it. | |
| 6 | Tap **Cancel**. Open **Today** or **Backlog**. | Nothing has changed. `Test R1` and `Test R2` are still there. | |
| 7 | Open **Settings**, then **Restore**, then **Open**, then **Choose file**. Choose the same file. Check the list again. Tap **Restore**. | The words read **Restored from the backup**. | |
| 8 | Open **Today** or **Backlog**. | `Test R1` and `Test R2` are gone. Your other tasks are as they were in the backup file. Changes you made after the backup are undone. | |
| 9 | Open the file manager. Go to the backup folder. | A new file with `before-restore` in its name is there. It is the copy of your tasks made before the restore. | |
| 10 | Open **Settings**, then **Restore**, then **Open**, then **Choose file**. Choose the same file again. Read the sheet. | The sheet reads **No tasks will be removed.**, with the buttons **Restore** and **Cancel**. Tap **Cancel**. Nothing has changed. | |

If step 5 does not list `Test R1` and `Test R2`, the file was made after they were added. Write that down. Then do the test again on another day, with the same order of steps.

If a restore changed your tasks before you tapped **Restore**, or did not ask first, write down the time and what you changed since the backup. The developer makes it a new task.

If step 7 says **Connect to the internet to restore.**, connect to the internet, and do step 7 again.

---

## Part 4 · A restore when Notion is connected (only if you use Notion)

Skip this part if the app is not connected to Notion.

| Step | Do this | You should see | Result |
|---|---|---|---|
| 1 | Open **Settings**. Under **Notion**, tap **Sync now**. Wait. | The Notion row shows **Synced**. | |
| 2 | Repeat Part 3, steps 1 to 8. The two **Test** tasks are added again. In step 7, read the sheet and tap **Restore**. The two **Test** tasks are then removed again. | The app restores only after you tap **Restore**, as in Part 3. | |
| 3 | Open Notion. Open the **Backlog** database. | `Test R1` and `Test R2` are not in the list. Their pages are in Notion's trash. The other tasks are in the list. (Notion may name the trash a little differently.) | |
| 4 | Look at a real task of yours in Notion. | It is unchanged, or it matches the backup file. | |

Do not empty Notion's trash until the checklist is done.

---

## Part 5 · A second pack (US-14, US-28)

| Step | Do this | You should see | Result |
|---|---|---|---|
| 1 | Open **Settings**. On the row **Character**, tap **Change**. | The Character screen opens. The Crew is in the list, with its three pictures. | |
| 2 | Tap **Make a pack**. | A pack named **My pack** is in the list, and it uses The Crew's pictures. | |
| 3 | Tap the name **My pack** in the list. | **My pack** is marked as chosen. Its pictures are shown under the list. | |
| 4 | Under **Nothing done**, tap **Add**. Choose any picture on your phone that you own. Not a picture from a film, a show or a game. | The row shows your picture. | |
| 5 | Tap **Save pack as a file**. Choose a folder. | The words read **Pack saved**. | |
| 6 | Tap **Import a pack**. Choose the file from step 5. | The words read **My pack 2 added**. There are now two packs. | |
| 7 | Tap the name **My pack** (the first one). Then go back to **Today**. | **Today** shows the picture of **My pack** for the current state. | |
| 8 | Open **Character** again. Tap the name **My pack 2**. Go back to **Today**. | **Today** changes at once. It shows the picture of **My pack 2** for the same state. | |
| 9 | Tap **The Crew** in the list. Go back to **Today**. | **Today** shows The Crew again, at once. | |

If a switch takes more than a few seconds, the words **The character hasn't switched yet.** may show. Write down what you see.

---

## Part 6 · A sound for one state (US-29, F-12)

The sound plays with the next notification in that state, even with the app closed. Your phone's silent mode and Do Not Disturb still stop it.

| Step | Do this | You should see | Result |
|---|---|---|---|
| 1 | Open **Settings**. Check the row **Character sounds**. It should be on. | The switch is on. | |
| 2 | Open **Today**. Read its line at the top. Write down the state of the day, such as **We have all day. Technically.** (nothing done). | You have one state written down. | |
| 3 | Open **Settings**, then **Character**. Tap **My pack** to choose it. | **My pack** is chosen. | |
| 4 | In the row for the state from step 2, tap **Add sound**. Choose a short sound you own: 10 seconds or less, under 2 MB, as MP3, M4A, OGG or WAV. | The row shows **Play**, **Replace** and **Remove**. | |
| 5 | Tap **Play** on that row. | You hear the sound. | |
| 6 | Tap **+**. Type `Test R3`. Tap **Pick a day**, then today. Tap **Remind me at (optional)** and pick a time three minutes from now. Tap the button that starts with **Add to**. | `Test R3` is added with its time. | |
| 7 | Do not tick any task. Swipe **Daily Backlog** away from the recent apps. Wait for the time. | The notification **Test R3** rings, with three buttons. You hear the sound from step 4. | |
| 8 | If nothing rings, or the sound is not the one you added, write down the time and what you heard. Note whether the phone was on silent or Do Not Disturb. | | |

If a sound is too long, the words **That sound is too long. Choose one of 10 seconds or less.** show. The old sound stays. Write down what you saw.

---

## Part 7 · Clean up the test packs and tasks

| Step | Do this | You should see | Result |
|---|---|---|---|
| 1 | Open **Settings**, then **Character**. Tap **My pack 2**. Under the list, tap **Delete pack**. Tap **Delete**. | The words read **My pack 2 deleted**. | |
| 2 | Tap **My pack**. Tap **Delete pack**. Tap **Delete**. | The words read **My pack deleted**. The chosen pack is **The Crew** again. | |
| 3 | Open **Today**, **Backlog** and **Week**. Open each **Test** task (`Test R1`, `Test R3` and any other `Test` task). Tap **Delete task**, then **Delete**. | Each one is gone. | |
| 4 | Look at **Today**, **Backlog** and **Week**. | Only your own tasks remain. | |

Deleting a pack removes its pictures and sounds from this phone. The file you saved in Part 5 is not removed.

---

## Part 8 · One week of evening reviews (SPEC section 12)

For seven evenings, do the review. Write one line each evening, after the review.

At 9:00 PM the notification opens the review. Go through every unfinished task. Each task needs one choice. Then tap **Finish** in **Plan tomorrow**.

| Evening | Date | Was every unfinished task offered in the review? (yes or no) | What differed, or was missing |
|---|---|---|---|
| 1 | | | |
| 2 | | | |
| 3 | | | |
| 4 | | | |
| 5 | | | |
| 6 | | | |
| 7 | | | |

After the seventh evening, read SPEC section 12, the list called **Definition of done**. In your copy, tick each line that you saw. For each line you did not see, write it down.

---

## When you are done

- [ ] Part 0: this version is installed, and your tasks are still there
- [ ] Part 1: a folder inside **Downloads** is chosen, and the row **Backup** shows **Saving to**
- [ ] Part 2: today's backup file is in that folder
- [ ] Part 3: the removal list named only the **Test** tasks, Cancel changed nothing, the restore worked, and a file with nothing to remove showed **No tasks will be removed.** and was cancelled
- [ ] Part 4: only if Notion is connected: the Notion pages of the **Test** tasks are in its trash
- [ ] Part 5: the second pack was made, saved, imported and switched to in one tap
- [ ] Part 6: the sound for the state played with the app closed
- [ ] Part 7: only the **Test** tasks and test packs were deleted
- [ ] Part 8: seven lines are written
- [ ] Anything that differed or failed is written down, and the developer has it

Words in quotes are the words on the screen. If a word on your screen differs, write down the word you see.
