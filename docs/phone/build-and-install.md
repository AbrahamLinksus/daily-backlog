# Build and install the app on your phone

Short numbered steps, one action each. You do them yourself on your own PC and phone.
Nobody else sees your passwords. Never paste them into a chat, a file in the project, or a screenshot.

Replace every `<...>` part with your own value. Nothing here is a real path, name or key.

**Before you start:** this project is public. Do not write your answers, dates or notes into any file in the project folder. Copy the checklist (`m1-checklist.md`) to a folder outside the project, and tick and write only in that copy. A changed project file also stops the build (`STOP: tracked files are changed`).

---

## Part 1 · Check the tools on your PC

The build uses two folders in your user folder. On the owner's PC both are already installed.

1. Open **PowerShell**.
2. Run:

    ```powershell
    Test-Path "$env:USERPROFILE\android-dev\jdk-17", "$env:USERPROFILE\android-dev\sdk"
    ```

3. Both lines of the answer must say **True**. If one says **False**, that folder is missing and the build script will not find the tools.

For a new PC, these parts are needed (LLD section 11.2): Git Bash, Node 22.13 or newer, JDK 17 in `%USERPROFILE%\android-dev\jdk-17`, and the Android command-line tools in `%USERPROFILE%\android-dev\sdk` with platform 37, build-tools 37.0.0, NDK 27.1.12297006 and CMake 3.31.6. Windows long paths must be on.

---

## Part 2 · Make the signing key (once)

The signing key proves that a later version came from you. Android updates the app only when the new file is signed with the same key.

4. Choose a folder outside the project folder for the key. Write its **full path, starting with the drive letter**, for example `<full path of your key folder>`. Create the folder if it does not exist.
5. Open **PowerShell** and run this one line. Replace `<full path of your key folder>` with your path:

    ```powershell
    & "$env:USERPROFILE\android-dev\jdk-17\bin\keytool.exe" -genkeypair -keystore "<full path of your key folder>\daily-backlog.jks" -storetype PKCS12 -alias backlog -keyalg RSA -keysize 4096 -validity 10000
    ```

6. When it asks for a password, first save the password in your **password manager**. Use letters and digits only, and a long one is best. Then type it and press Enter. Nothing shows while you type. This is your **store password**.
7. When it asks again, type the same password and press Enter.
8. It asks for name fields (name, unit, organisation and so on). Leave them blank.
9. At the end it asks you to confirm. Type **yes** and press Enter.
10. Check that the file `<full path of your key folder>\daily-backlog.jks` now exists.
11. Copy the `.jks` file to a **second device or drive**, somewhere safe. Keep it out of the project folder.
12. Check the second copy opens. In **PowerShell**, run this, with `<full path of the folder with the second copy>` replaced by the folder that holds the second copy:

    ```powershell
    & "$env:USERPROFILE\android-dev\jdk-17\bin\keytool.exe" -list -keystore "<full path of the folder with the second copy>\daily-backlog.jks"
    ```

    Type your password. The answer must list the name **backlog**.
13. Keep the password in a second safe place that is not this PC, as well as in the password manager.

> **Warning: losing the key.** Without the key, the app can never be updated over the top. The only way forward is to uninstall it, and **uninstalling deletes the app's data.** Another key cannot update the installed app. Keep both copies of the `.jks` file and the password.

---

## Part 3 · Type the four signing values

The build reads four values from your user-level Gradle file. The project never stores them.

14. Open **PowerShell** and run this. It creates the `.gradle` folder if it is missing, and leaves it alone if it exists:

    ```powershell
    New-Item -ItemType Directory -Force "$env:USERPROFILE\.gradle" | Out-Null
    ```

15. Run:

    ```powershell
    notepad "$env:USERPROFILE\.gradle\gradle.properties"
    ```

16. If the file does not exist, Notepad asks to create it. Let it create the file.
17. Keep any lines that are already in the file.
18. Add one line per value. Each line is `NAME=value`, with no spaces around the `=`:

    ```
    BACKLOG_STORE_FILE=<full path of the key file, starting with its drive letter, with / instead of \>
    BACKLOG_STORE_PASSWORD=<your store password>
    BACKLOG_KEY_ALIAS=backlog
    BACKLOG_KEY_PASSWORD=<your key password, the same as the store password>
    ```

19. Write the full path of the key file, starting with the drive letter, and change every `\` to `/`. A single `\` is lost when the file is read, and the build cannot find the key. Do not put a drive letter in front of a path that already has one. The path ends in `daily-backlog.jks`.
20. Save the file (Ctrl+S) and close Notepad.
21. Check the file name is `gradle.properties` and does not end in `.txt`. If it ends in `.txt`, rename it and save again.

> **Note:** this file stores the passwords as readable text. Lock your PC account with a password, and do not share the account. Never paste this file or a screenshot of it to anyone, and do not ask an AI assistant to open it.

If the build later says `Release signing values are missing: ...` with names in the message, one of these lines is missing or misspelled. Fix that line.

---

## Part 4 · Turn on USB debugging

USB debugging is needed for the install and for the updates (Parts 7 and 8). Turn it on now, and leave it on until the checklist is finished. Turn it off at the very end (the "When you are done" section of `m1-checklist.md`).

22. On the phone, open **Settings**, then **About phone**.
23. Tap **Build number** seven times until it says you are a developer.
24. Go back to **Settings**, then **System**, then **Developer options**.
25. Turn on **USB debugging**.
26. Connect the phone to the PC with a cable.
27. If the phone asks whether to allow USB debugging for this PC, allow it.
28. In **PowerShell**, run:

    ```powershell
    & "$env:USERPROFILE\android-dev\sdk\platform-tools\adb.exe" devices
    ```

29. Your phone's serial number must be listed next to the word `device`. If it is not, check steps 25 to 27 and try again.

The menu names differ by phone maker. If yours differ, search the settings for "Build number" and "USB debugging".

---

## Part 5 · Check developer verification (before P5)

The project spec says developer verification may apply to apps installed outside the Play Store. Whether it applies depends on your country, and the rules and dates differ by country. Check the official pages, not a summary.

30. Open Google's official Android developer pages on **developer.android.com**.
31. Search the site for **Android developer verification**, and open the official page.
32. Find out whether it applies to the country where the app is used. Read the official text for your country and the current state of the rules.
33. Write the answer and the date you checked it in **your own copy of the checklist**, outside the project folder.
34. If it applies to you, installing by cable is the route this guide uses. Check on the same page that it is still allowed. If it is not, stop and decide before P5.
35. The project spec names two options: a **free limited-distribution account**, and **installing by cable**. Look for both on the same pages.

---

## Part 6 · Build the app

Build in the **main project folder**, not in a worktree. The build makes two app files for P5: one with the packs (the private pictures and sounds in `character-pack`) and one without.

The M1 phone tests use the test version, the git tag `m1-phone`. Steps 36 to 40 prepare the project folder for it. Do them first, in **Git Bash** in the project folder (right-click an empty area in File Explorer and choose **Open Git Bash here**).

36. Run `git fetch --tags`. The first time, it prints lines such as `From ...` and `* [new tag] ...`. When nothing is new, it prints nothing. If it prints an error, check your internet connection and try again. If the error stays, ask the project's developer.
37. Run `git switch --detach m1-phone`. The answer starts with `HEAD is now at`, then a short code and the commit message. The folder now holds the tagged test version, not the `main` branch. If git says `invalid reference`, the tag is not there: stop and ask the project's developer. If git refuses and says local changes would be overwritten, stop and ask the project's developer. Do not undo anything yourself.
38. Run `git status`. The first line must say `HEAD detached at m1-phone`. The word detached is expected here. The untracked `character-pack` folder stays where it is, because Git does not track it.
39. Run `npm ci --ignore-scripts`. It installs the packages of this version. It needs internet and can take several minutes.
40. Run `EXPO_NO_TELEMETRY=1 npx --no-install expo prebuild --platform android --clean --no-install`. It creates the `android` folder for this version. Without steps 39 and 40, the checks at the start of the build can fail with `STOP: scripts/check.sh failed`. The build repeats both commands itself later; that is normal.

> **Note:** Switch back to `main` only after all the phone tests: see "When you are done" in `m1-checklist.md`. The build does not refuse a detached checkout.

41. Look at the folder `character-pack` in the project folder.
    - **If it is there:** the build includes its packs. Do steps 42 to 49.
    - **If it is not there:** the build prints `Building with The Crew only`. Do step 43 once, then rename the file `dist\daily-backlog-<version>.apk` to `daily-backlog-<version>-no-packs.apk`, and go to Part 7. In step 57, use the `-no-packs` file again: that still tests an update over the top. Tell the project's developer before you count P5, because the build with packs has not been tested.
42. Only if `character-pack` is there: copy it to a safe place outside the project folder. It is not in Git, so this copy may be the only one.
43. Choose one way to start the build. Do not start it yet if `character-pack` is there: step 44 says when.
    - **Git Bash (recommended):** in the Git Bash window from step 36, run `bash scripts/build-apk.sh`.
    - **PowerShell:** in the project folder, run `& "$env:ProgramFiles\Git\bin\bash.exe" scripts/build-apk.sh`. Do not type only `bash`: Windows may start a different program.
44. Run the build from step 43 with `character-pack` in place. Wait. The script prints six steps, `== 1/6` to `== 6/6`. It checks the project, installs packages, prepares the Android project, builds the release app, checks and copies the app file, and prints an install command. Do not use that printed command (see step 52). If the script stops, read the `STOP:` line. See the table at the end.
45. The app file is `dist\daily-backlog-<version>.apk` in the project folder. Rename it to `daily-backlog-<version>-with-packs.apk`, so you know it holds private pictures and sounds. The script must print `Packs included:` with a number above 0, and `Contains private pictures or sounds. Do not share this file.` Never send this file to anyone. If the number is 0, stop and ask the project's developer.
46. Move the `character-pack` folder out of the project folder.
47. Build again: run the build from step 43. The script prints `Building with The Crew only`. It must also print `Packs included: 0`.
48. Rename the new file `daily-backlog-<version>.apk` to `daily-backlog-<version>-no-packs.apk`. It must not contain packs.
49. Copy the `character-pack` folder back into the project folder from your safe copy (step 42).

---

## Part 7 · Install the app

The first install uses the file **without** packs. The file **with** packs is installed over it in Part 8.

50. Make sure the phone is connected with a cable and USB debugging is on (Part 4).
51. In **PowerShell**, run this, with `<full path of your project folder>` replaced by the full path of the project folder:

    ```powershell
    & "$env:USERPROFILE\android-dev\sdk\platform-tools\adb.exe" install -r "<full path of your project folder>\dist\daily-backlog-<version>-no-packs.apk"
    ```

52. Do not use the install command the script prints. It says only `adb`, which PowerShell may not find. Use step 51.
53. Wait until the command finishes and its last line says **Success**.
54. On the phone, open the app named **Daily Backlog**.

The `-r` part means "replace the app that is already installed, and keep its data". It is the same command used for updates.

---

## Part 8 · Update the app

This part is used twice: for P5 (install the file with packs over the file without packs, and check the data survives), and for every later version.

55. Make some data to keep.
    - **M1 test app only** (tag `m1-phone`): open **Daily Backlog** and press **60 min** under **Test reminder**.
    - **From M2 on** (branch `main`): the test screen is gone. Open **Daily Backlog**, tap the **+** button, type a title, and tap the button that starts with **Add to**.
56. Write down what is there to keep.
    - **M1 test app only:** add the widget if it is not there (see P4, step 3). Check that **Water the plants** is on it. Tick it once on the widget, so **Recorded actions** has a row to keep. Then open **Daily Backlog** and write down the rows that **Recorded actions** lists.
    - **From M2 on:** open **Daily Backlog** and write down the line at the top of **Today**, for example **1 of 3 done**, and the title from step 55.
57. Run this in **PowerShell**. It installs the file **with** packs over the file without packs. Replace `<full path of your project folder>` with the full path of the project folder:

    ```powershell
    & "$env:USERPROFILE\android-dev\sdk\platform-tools\adb.exe" install -r "<full path of your project folder>\dist\daily-backlog-<version>-with-packs.apk"
    ```

58. Wait until the last line says **Success**.
59. Open **Daily Backlog**.
    - **M1 test app only:** check that **Recorded actions** still lists the rows you wrote down in step 56, and that **Water the plants** is still on the widget.
    - **From M2 on:** check that the title from step 55 is still in the app, and that the line at the top of **Today** is the same as you wrote down in step 56.
    - If anything is missing, write down what you see and stop. Do not uninstall.
60. If the phone refuses the update, do not uninstall. Write down the exact message and stop. The project files say the version number must go up with each milestone (LLD section 11.5), so a refusal can mean the version did not change.
61. For a later version, do not do steps 36 to 38. Run `git switch main` and `git pull` instead, or switch to the version the project's developer names. Then do the rest of Part 6, using the same key. Install the new file with the command in step 57, with its file name, then do step 59 again.

---

## Part 9 · Uninstall the app

> **This deletes the app and all of its data.** In M1 that data is test data only. After M2 starts, it is your real data.

62. On the phone, press and hold the **Daily Backlog** app icon.
63. Tap **Uninstall**, or tap **App info** and then **Uninstall**.
64. Confirm. The app and its data are gone.
65. Keep your key files. Uninstalling does not delete them.

---

## If the build stops

| Message | What it means | What to do |
|---|---|---|
| `STOP: tracked files are changed` | A project file is changed, so the build will not run | Do not undo anything yourself, as that can delete work. Ask the project's developer |
| `STOP: scripts/check.sh failed` | The project checks failed | Ask the project's developer. Do not build around it |
| `STOP: the APK's permissions differ from the LLD's` | The built app asks for a permission the design does not list | Do not install. Tell the project's developer |
| `Release signing values are missing: ...` | One or more of the four values in Part 3 is missing or misspelled | Fix the lines in `gradle.properties` (Part 3) |
| A message that the key file cannot be found | The path in `BACKLOG_STORE_FILE` is wrong | Fix the path (step 19) |
| A message that the key password is incorrect | A password line is wrong | Fix the two password lines (steps 6 and 18) |
| A message that a file "is not a character pack" | A file in `character-pack` is damaged, too big or not a pack | Do not delete it. Tell the project's developer the reason in the message, without sending the file |
