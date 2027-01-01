# Handover: running Daily Backlog on your own

This guide is for the owner. It lists every step to build, install, check and look after the app, with no one else to ask. Each step names the guide that has the details. Short numbered steps, one action each.

Replace every `<...>` part with your own value. Nothing here is a real path, name or key.

**Before you start:** this project is public. Keep your notes, keys and files outside the project folder.

---

## 1 · What you have, and where it lives

| Thing | Where it is | Keep it |
|---|---|---|
| Your tasks | On the phone. Also in the Notion database **Backlog**, once Notion is connected and synced. Without Notion, only the phone and your backup files hold them | Backup files in a folder outside the phone, and Notion if you use it |
| Notion key | Your password manager. The app keeps a copy on the phone | Never in the project folder, never in a chat |
| Signing key file (`.jks`) | A folder outside the project, on this PC, and a second copy on another device or drive | Both copies |
| Signing passwords | Your password manager, and a second safe place that is not this PC | Both places |
| Signing values | Your user-level Gradle file (`%USERPROFILE%\.gradle\gradle.properties`) | Lock your PC account |
| Character packs | The `character-pack` folder on this PC (not in the repo), and any pack file you saved | The folder and the saved files |
| Backup files | The folder you chose in Settings, Backup | Copy them somewhere else now and then |
| Claude skill | Your Claude account (its copy has the database ID) | The installed copy only |

---

## 2 · How to run: from a fresh clone to a running app

### 2.1 Install the tools (once)

1. Install Git for Windows, so that you have **Git Bash**.
2. Install Node 22.13 or newer.
3. Put JDK 17 in `%USERPROFILE%\android-dev\jdk-17`.
4. Put the Android command-line tools in `%USERPROFILE%\android-dev\sdk`, with platform 37, build-tools 37.0.0, NDK 27.1.12297006 and CMake 3.31.6.
5. Turn on Windows long paths.
6. Open **PowerShell**. Run `Test-Path "$env:USERPROFILE\android-dev\jdk-17", "$env:USERPROFILE\android-dev\sdk"`. Both answers must say **True**.

Details: `docs/phone/build-and-install.md`, Part 1.

### 2.2 Get the code

7. Open **Git Bash** in the folder where you keep projects.
8. Run `git clone <repository address> daily-backlog`.
9. Run `cd daily-backlog`.

### 2.3 Install the packages

10. Run `npm ci --ignore-scripts`. It needs the internet and can take several minutes.

### 2.4 Check the code

11. Run `bash scripts/check.sh`. Each line must say **PASS** or **SKIPPED**. No line may say **FAIL**.

The Kotlin tests show **SKIPPED** until `expo prebuild` has made the `android` folder. The build in step 16 makes it. After that, `check.sh` runs the Kotlin tests too.

### 2.5 Make the signing key (once)

12. Follow `docs/phone/build-and-install.md`, Part 2, steps 4 to 13. Keep the key file outside the project folder.

### 2.6 Type the four signing values (once)

13. Follow `docs/phone/build-and-install.md`, Part 3, steps 14 to 21.

### 2.7 Character packs (optional)

14. If you have the `character-pack` folder, copy it back into the project folder from your safe copy.
15. If you do not have it, skip this step. The build then uses The Crew only.

### 2.8 Build the app

16. Run `bash scripts/build-apk.sh`. Wait. The script prints `== 1/6` to `== 6/6`.
17. Look at the last line. It names the app file, `dist/daily-backlog-<version>.apk`. The version is `0.1.0` now, and the version code is 7.
18. If the script prints `Packs included:` with a number above 0, rename the file to `daily-backlog-<version>-with-packs.apk`. **Never share that file.**

### 2.9 Install on the phone

19. On the phone, turn on USB debugging. Follow `docs/phone/build-and-install.md`, Part 4.
20. Connect the phone to the PC with a cable.
21. In **PowerShell**, run `& "$env:USERPROFILE\android-dev\sdk\platform-tools\adb.exe" devices`. Your phone must be listed with the word `device`.
22. In **PowerShell**, run `& "$env:USERPROFILE\android-dev\sdk\platform-tools\adb.exe" install -r "<full path of your project folder>\dist\daily-backlog-<version>.apk"`. The last line says **Success**.

### 2.10 Set up the app on the phone

23. Open **Daily Backlog**.
24. Open **Settings**. Tap **Choose folder** on the row **Backup**. Pick a folder inside **Downloads**.
25. Only if you use Notion: the app must be version 7 (versionCode 7) or later. Earlier versions could not read Notion. Follow `docs/phone/notion-and-skill.md`, Parts 1 to 3. Then tap **Connect Notion** in **Settings** and paste the key.
26. Open **Settings**, then **Reminder setup**. Check that each of the four rows says **On**. Tap **Turn on** where it does not.
27. Only if you use Claude with Notion: follow `docs/phone/notion-and-skill.md`, Part 4, to check the skill copy.

---

## 3 · Every key the app and the build use

| Name | What it is | Where you get it |
|---|---|---|
| `.env` file | Not needed. The app needs no environment variables | `.env.example` says so. Do not create a `.env` file |
| `BACKLOG_STORE_FILE` | Full path of the `.jks` key file, with `/` instead of `\` | The key file you made (`build-and-install.md`, Part 2) |
| `BACKLOG_STORE_PASSWORD` | Password of the key file | Your password manager |
| `BACKLOG_KEY_ALIAS` | Always `backlog` | Written in `build-and-install.md`, step 18 |
| `BACKLOG_KEY_PASSWORD` | Same as the store password | Your password manager |
| Notion key (API token) | Lets the app read and write the Backlog database only | Notion, Settings, Connections, then the connection's Configuration tab (`notion-and-skill.md`, Part 1) |

The four `BACKLOG_` names go in the user-level Gradle file, not in the project. The Notion key goes only into the app.

---

## 4 · How to test

- Run `bash scripts/check.sh`, or `npm run check`. It runs these steps in order: the private content check, format, lint, types, layer rules, the generated art and tone checks, the Jest tests with coverage, the Kotlin size limits, and the Kotlin tests and lint.
- Every line must say **PASS** or **SKIPPED**. A **FAIL** line names the step that failed. Its output is printed under it.
- The Kotlin step is skipped until `expo prebuild` has made the `android` folder and the Android SDK is installed.
- The phone checks are in `docs/phone/`. Each guide says what to do and what you should see. They are not automated.

---

## 5 · How to extend

- New to the code? Start with [WALKTHROUGH.md](WALKTHROUGH.md), then [ARCHITECTURE.md](ARCHITECTURE.md).
- Read `docs/LLD.md` for the module you change. Section 0 has the folder layout and the layer rules.
- Read `docs/CONVENTIONS.md` for the rules that the checks enforce.
- Run `bash scripts/check.sh` after each change. Do not build a release APK on top of a failing check.

---

## 6 · Routine tasks

### 6.1 Update the app

1. Run `git switch main`, then `git pull`.
2. Run `bash scripts/build-apk.sh`. It checks the project, installs packages, makes the Android project and builds.
3. If the script says `STOP: tracked files are changed`, run `git status` and keep its output. Do not undo changes you do not understand.
4. Install with `adb install -r`, as in step 22, with the new file name.
5. Open **Daily Backlog**. Check that your tasks are there.
6. If the phone refuses the update, do not uninstall. Write down the exact message. The version number must rise with each milestone (`docs/LLD.md`, section 11.5).

### 6.2 A new phone

1. Turn on USB debugging on the new phone (`build-and-install.md`, Part 4).
2. Build and install as in steps 16 to 22. Use the same signing key.
3. Open **Daily Backlog**. If you use Notion, make sure the app is version 7 (versionCode 7) or later, then connect it with your Notion key (`notion-and-skill.md`, Parts 1 to 3). Your tasks come back from Notion. If you do not use Notion, go to step 4 and restore from a backup file instead.
4. Without Notion: choose the backup folder again (**Settings**, **Backup**, **Choose folder**), then restore the newest backup file (section 6.4). Without a backup file, the tasks are gone.
5. Import your saved pack files again (**Settings**, **Character**, **Import a pack**). Packs and their sounds are not in Notion.
6. Choose the backup folder again if you did not do step 4 (**Settings**, **Backup**, **Choose folder**).
7. Check the four rows of **Reminder setup**.

### 6.3 A lost phone

1. In Notion, remove the connection that the app used. Notion may name this a little differently. This stops the old key from working.
2. Follow section 6.2 on a new phone.
3. If the backup folder was a cloud folder, its backup files may still be there. Restore from one of them (section 6.4).
4. If you did not use Notion, and no backup file is outside the lost phone, the tasks cannot be recovered.

### 6.4 Restore a backup

1. Read `docs/phone/m6-checklist.md`, Part 3, first.
2. **Know this before you tap Restore.** Every change made since that backup is undone: ticks, moves, edits, and tasks deleted since then come back. With Notion connected, this is sent to Notion too. The daily backup file is written once a day, usually at the first opening of that day. Changes made later that day are not in it. Restoring that file undoes them too.
3. Open **Settings**. Tap **Open** on the row **Restore**.
4. Tap **Choose file**. Pick the backup file you want. Its name is `backlog-<date>.json`. The sheet shows its date and task count, and the words **Your tasks and settings will go back to how they were in this file.**
5. Read the list under **These N tasks will be removed**, or the words **No tasks will be removed.** The list shows only the tasks that will be removed. It does not show the ticks, moves and edits that the restore will also undo. Nothing has changed yet. Tap **Cancel** if you do not want the restore. Tap **Restore** only when you are sure. **Cancel** changes nothing.
6. Version 5 (versionCode 5) restores at once when no tasks would be removed. Version 6 (versionCode 6) asks first in every case. This section is for version 6 and later.
7. The app copies your current tasks first, into a `before-restore` file in the backup folder. Use that file to undo a restore you did not want.
8. If Notion is connected, the restore also changes Notion. Tasks removed by the restore go to Notion's trash.
9. A restore needs the internet when Notion is connected. Without it the sheet says **Connect to the internet to restore.** and nothing changes.

### 6.5 Change the Notion key

1. Make a new key in Notion (`notion-and-skill.md`, Part 1). Share the Backlog database with it (Part 2).
2. In the app, open **Settings**. Under **Notion**, tap **Change connection**.
3. Tap **Change key**. Paste the new key. Tap **Connect**.
4. Tap **Sync now** in **Settings**. Check that the row says **Synced**.

### 6.6 Change the Notion database

1. Read `docs/phone/notion-and-skill.md`, Part 6, first.
2. Do not delete the old database in Notion until you have checked the new one.
3. In **Settings**, under **Notion**, tap **Change connection**, then **Change database**. The field **Notion access key** shows again, empty. Paste the key (`notion-and-skill.md`, Part 6), tap **Connect**, then tap the new database. Only then the app asks **Use a different database?**. Tap **Switch** only when you are ready. **Cancel** keeps the old database.
4. In the installed Claude skill copy only, put the new database's ID in place of the old one. If the skill still says `REPLACE_DURING_SETUP`, put the ID there. The ID is in the Notion address bar (`notion-and-skill.md`, Part 4, step 35). Never change the skill in the project folder.

### 6.7 When the Notion key ends

1. The Notion key can have an end date. When it ends, the app says **Notion won't let the app in. Check the key in Settings.**
2. Your tasks stay on the phone. Nothing is deleted.
3. Make a new key and do section 6.5.

---

## 7 · What is lost, and when

### 7.1 Without the signing key

- The app can never be updated over the top with another key.
- The only way to install again is to uninstall the app first.
- Uninstalling **deletes the app's data on the phone**.
- Keep both copies of the `.jks` file and both copies of the password. Keep them in the places listed in section 1.

### 7.2 When the phone is wiped, or the app is uninstalled

Only when Notion is connected and synced does Notion keep your tasks. **If Notion is not connected, uninstalling the app or wiping the phone loses every task that is in no saved backup file.** These are lost in all cases:

- Changes not yet sent to Notion.
- Your settings: the times, the reminder switches and the Character sounds switch.
- Character pictures and sounds added on the phone and not saved as a pack file.
- Backup files kept only on that phone.
- The snooze times and the record of a day called off.

Save your packs as files, and keep your backup files in a folder that is not only on the phone.

---

## 8 · Screenshots

No screenshots of the running app are in `.results/` yet. Add them there after the phone checks, and link them here.
