# Package and platform research

Checked 2026-12-24. Versions move quickly, so re-check them at environment setup. Recommendations are input for the owner's decisions, not decisions. **UNCONFIRMED** means no source was found, the source is weak, or only a test on the real phone can settle it. Nothing here has been built or run.

## Summary

| Area | Recommendation |
|---|---|
| Base | Expo SDK 58 (React Native 0.88), minSdk 29, built locally with JDK 17 and Android command-line tools |
| Reminders | Own Kotlin module (AlarmManager + BroadcastReceiver), `setAlarmClock` for timed reminders |
| Widget | Own Kotlin `AppWidgetProvider` with RemoteViews |
| Actions while closed | Durable native action list, applied by headless JS; TypeScript is the only writer of tasks |
| Store | expo-sqlite; Notion key in expo-secure-store |
| Notion | Plain `fetch`, `Notion-Version: 2026-12-01` |
| Sync, files | expo-background-task, expo-file-system, expo-image-picker, expo-image |
| Scroll effect | Reanimated 4.7.1 and React Native's built-in radial gradient; no mask library |
| Install | `adb install` over USB |

Choices that are real trade-offs for the owner:

1. **Reminders:** own module (more Kotlin, meets every F-4 line) or a library (less code, known gaps).
2. **Widget:** own Kotlin (two layouts written natively) or `react-native-android-widget` (layouts in TSX).
3. **Alarm type:** `setAlarmClock` (on time, but Android shows an alarm icon) or `setExactAndAllowWhileIdle` (no icon, can be late).
4. **SDK:** start on 58 now, or wait for 59 (planned for early January).

## 1. Expo SDK

| | SDK 58 (stable) | SDK 59 (beta since 16 Dec) | SDK 57 |
|---|---|---|---|
| React Native / React | 0.88 / 19.3.0 | 0.89 / not checked | 0.86 / 19.2.3 |
| Released | 15 Oct 2026 | planned early January | 30 Jun 2026 |
| compileSdk / targetSdk | 37 / 36 | 37.1 / 37 | 36 / 36 |
| Minimum Node | 22.13 | not checked | 22.13 |

**Recommendation: SDK 58** (`expo` 58.1.5, MIT, actively released). It is the current stable release, and the widget and notification libraries have had time to support it. Alternative: wait for SDK 59, which brings Kotlin 2.3.21, NDK r28c and OkHttp 5, and breaks some native libraries.

- Minimum Android: Expo supports Android 7+. Set `minSdkVersion` 29 (Android 10) with `expo-build-properties`.
- New Architecture: always on in this React Native generation. Reanimated 4 requires it. Do not add a library that only supports the old bridge.
- Known issues: R8 shrinking is now on by default for release builds, so test release APKs, not only debug ones. Expo Modules 2.0 is beta on Android; write own modules with the current (1.x) API.
- Known issue for a later upgrade: React Native 0.89 removed a getter that at least one library used to start headless tasks, which silently stopped them. Re-test section 5 after any upgrade.

Sources: [version table](https://docs.expo.dev/versions/latest/), [changelog](https://expo.dev/changelog), [SDK 58](https://expo.dev/changelog/sdk-58), [SDK 59 beta](https://expo.dev/changelog/sdk-59-beta), [npm expo](https://registry.npmjs.org/expo/latest), [0.89 headless issue](https://github.com/transistorsoft/react-native-background-fetch/issues/584).

## 2. Local release build on Windows 11

**Recommendation:** `npx expo prebuild --platform android`, then `gradlew.bat assembleRelease` inside `android/`. No cloud service and no Android Studio. Alternative: install Android Studio (1.5 GB download) and let its SDK Manager install the same components. EAS local builds are not considered, because the requirement is no cloud build service.

| Component | Version | Confirmed by |
|---|---|---|
| JDK | 17 (Microsoft or Temurin OpenJDK) | React Native sets toolchain 17; AGP 9.2 minimum and default is 17 |
| Android Gradle Plugin / Gradle / Kotlin | 9.2.1 / 9.4.1 / 2.2.0 | React Native 0.88 version file; AGP notes |
| SDK platform | API 37 (compile), target 36 | Expo table, React Native version file |
| Build-tools | 37.0.0 (AGP's own minimum is 36.0.0) | React Native version file |
| NDK | 27.1.12297006 | React Native version file |
| CMake | 3.31.6 (includes Ninja 1.12.1) | Expo long-path guide |
| Node | 22.13 or newer | Expo table |
| Command-line tools | `commandlinetools-win_latest.zip` | Android download page |

- React Native's setup page still lists SDK 35, build-tools 36 and Android Studio; it is behind the 0.88 version file. React Native's own library build also defaults to CMake 3.30.5.
- Command-line layout: put the tools in `<sdk>\cmdline-tools\latest\`, set `ANDROID_HOME`, accept licences, install `platform-tools` and the packages above. The exact package id for platform 37 is **UNCONFIRMED** (check `sdkmanager --list`). Android now marks `sdkmanager` as deprecated in favour of the `android sdk` command; either works today.
- The Android SDK is free but under Google's licence, not an open-source one.
- Disk space: no official figure for a command-line-only setup was found. Allow about 20 GB free for SDK, NDK, Gradle cache and build output (**UNCONFIRMED estimate**; measure after the M1 build).
- Building only `arm64-v8a` (`buildArchs`) cuts build time and size; check the phone's ABI first.

**Windows long paths** (a real, current SDK 58 problem). The default CMake 3.22.1 ships Ninja 1.10.2, which cannot handle paths over 260 characters. Fix with all of:

1. Set the Windows `LongPathsEnabled` registry value to 1 (needs administrator; a system setting, so the owner should agree).
2. Put `android.cmakeVersion=3.31.6` in `%USERPROFILE%\.gradle\gradle.properties` (or use `expo-build-properties`).
3. Keep the project folder path short.

Expo's tests showed that changing CMake or the registry alone was not enough. `subst` drives do not work with Expo projects.

**Signing with a keystore outside the repo**

- Create it once with `keytool` (RSA 2048 or larger, validity 25+ years) in a folder outside the repo.
- Put store path, alias and passwords in `%USERPROFILE%\.gradle\gradle.properties`.
- `android/` is regenerated by prebuild, so add the release `signingConfig` with a small config plugin, not by hand. Passing `-Pandroid.injected.signing.*` properties is an alternative (**UNCONFIRMED**: not found in official docs).
- Keep a copy of the keystore somewhere safe. A different key cannot update the installed app, and reinstalling loses the phone-only data.

Sources: [RN 0.88 versions](https://raw.githubusercontent.com/facebook/react-native/0.88-stable/packages/react-native/gradle/libs.versions.toml), [RN build file](https://raw.githubusercontent.com/facebook/react-native/0.88-stable/packages/react-native/ReactAndroid/build.gradle.kts), [AGP 9.2](https://developer.android.com/build/releases/agp-9-2-0-release-notes), [RN setup](https://reactnative.dev/docs/set-up-your-environment), [sdkmanager](https://developer.android.com/tools/sdkmanager), [downloads](https://developer.android.com/studio), [Expo long-path issue](https://github.com/expo/expo/issues/51861), [merged guide](https://github.com/expo/expo/pull/52212), [Expo local production](https://docs.expo.dev/guides/local-app-production/), [app signing](https://developer.android.com/studio/publish/app-signing), [build properties](https://docs.expo.dev/versions/latest/sdk/build-properties/).

## 3. Local notifications

| | expo-notifications 58.1.12 | react-native-notify-kit 10.11.0 | @notifee/react-native 9.1.8 | Own module (Expo Modules API) |
|---|---|---|---|---|
| Licence / state | MIT, active | Apache-2.0, one maintainer | Apache-2.0, **archived 7 Apr 2026** | Own code |
| Button with app killed, without opening it | Source code runs a background task (needs expo-task-manager). Reports of 3 to 5 s delay | Headless event handler (per docs) | Same, unmaintained | BroadcastReceiver runs; we decide what follows |
| Exact alarms | Yes; `delivery: 'alarmClock'` option new in 58 | Yes, with inexact fallback | Older handling | Full control |
| Reboot and app update | Re-arms after both | Re-arms after reboot | Re-arms (not re-checked) | We write it |
| Phone off at the due time | **Drops it silently** (a past date returns no next trigger and is removed) | Fires if within 24 h, otherwise deletes silently | **UNCONFIRMED** | Show it once on boot, as F-4 asks |
| Picture | Large icon (local image since 58.1.12); no big picture | Big picture (**UNCONFIRMED**, not re-checked) | Same | Any style |
| Extra weight | Includes Firebase messaging service, unused here | Single-maintainer native code | Dead code base | About one receiver, one scheduler, one poster |

**Recommendation: own module.** F-4 needs a missed reminder to appear after the phone was off, and neither maintained library guarantees that. It also shares its receivers and alarms with the widget's midnight redraw and undo. Alternative: expo-notifications, if M1 shows its buttons work and the owner accepts losing reminders due while the phone was off (or accepts extra code to work around it). A notify-kit fork is the third choice because of the single maintainer.

Proposed shape (for the architect): at schedule time, pass the module everything it needs to show the notification (title, labels, picture path) and keep that list natively. No JavaScript is needed to fire or restore a reminder.

**Exact alarms for a sideloaded app**

| Android | What applies |
|---|---|
| 10 and 11 | No special permission |
| 12 and 12L | `SCHEDULE_EXACT_ALARM` (user can revoke it) |
| 13 and newer | `USE_EXACT_ALARM` is granted at install and cannot be revoked. Its restriction is a Google Play policy, which does not apply to an APK that is not on Play |
| 14 and newer | `SCHEDULE_EXACT_ALARM` is denied by default for new installs |

Declare `USE_EXACT_ALARM`, plus `SCHEDULE_EXACT_ALARM` with `maxSdkVersion` 32. `USE_EXACT_ALARM` also keeps the app out of the "restricted" standby bucket (which allows one alarm a day); so does having an active widget. Keep the `canScheduleExactAlarms()` check anyway.

**Alarm type and Doze**

- `setExactAndAllowWhileIdle` cannot fire more than once per 9 minutes per app in Doze. Two tasks at 9:00 and 9:05 on an idle phone could break the 1-minute target.
- `setAlarmClock` is never deferred and Doze is left shortly before it. Android shows an upcoming-alarm icon.
- Recommendation: `setAlarmClock` for timed reminders, snoozes and the morning and evening notifications; the less visible call for the midnight redraw.

**Restart, updates, force stop, phone makers**

- Alarms are lost at shutdown. Handle `BOOT_COMPLETED` and `MY_PACKAGE_REPLACED`, and also time and time-zone changes. Handle the exact-alarm permission change broadcast.
- Force stop cancels alarms; on Android 15+ it also cancels pending intents and greys out widgets until the app is opened, then delivers `BOOT_COMPLETED`.
- Some phone makers stop background apps aggressively (Samsung, Xiaomi, OnePlus and Huawei rank worst on dontkillmyapp.com). Reminder setup should link to the battery setting. Behaviour on the owner's phone is **UNCONFIRMED until M1**.

**Channels and buttons:** Android 8+ needs a channel, and only its name and description can change after creation, so settle importance and sound first. Android 13+ needs the `POST_NOTIFICATIONS` prompt. A notification allows at most three action buttons, which matches the spec.

Sources: [Expo notifications](https://docs.expo.dev/versions/v58.0.0/sdk/notifications/), [changelog](https://raw.githubusercontent.com/expo/expo/sdk-58/packages/expo-notifications/CHANGELOG.md), source: [response handling](https://raw.githubusercontent.com/expo/expo/sdk-58/packages/expo-notifications/android/src/main/java/expo/modules/notifications/service/delegates/ExpoHandlingDelegate.kt), [scheduling](https://raw.githubusercontent.com/expo/expo/sdk-58/packages/expo-notifications/android/src/main/java/expo/modules/notifications/service/delegates/ExpoSchedulingDelegate.kt), [triggers](https://raw.githubusercontent.com/expo/expo/sdk-58/packages/expo-notifications/android/src/main/java/expo/modules/notifications/notifications/triggers/NotificationTriggers.kt), [builder](https://raw.githubusercontent.com/expo/expo/sdk-58/packages/expo-notifications/android/src/main/java/expo/modules/notifications/notifications/presentation/builders/ExpoNotificationBuilder.kt), [manifest](https://raw.githubusercontent.com/expo/expo/sdk-58/packages/expo-notifications/android/src/main/AndroidManifest.xml); [delay report](https://github.com/expo/expo/issues/36800); [Notifee archive notice](https://github.com/invertase/notifee/blob/main/README.md), [notify-kit](https://github.com/marcocrupi/react-native-notify-kit), [notify-kit triggers](https://docs.page/marcocrupi/react-native-notify-kit/react-native/triggers), [npm](https://registry.npmjs.org/react-native-notify-kit/latest), [Notifee interaction](https://notifee.app/react-native/docs/android/interaction/); [alarms](https://developer.android.com/develop/background-work/services/alarms), [Android 14 change](https://developer.android.com/about/versions/14/changes/schedule-exact-alarms), [Doze](https://developer.android.com/training/monitoring-device-state/doze-standby), [standby buckets](https://developer.android.com/topic/performance/appstandby), [Android 15 stopped state](https://developer.android.com/about/versions/15/behavior-changes-all), [notifications](https://developer.android.com/develop/ui/views/notifications/build-notification), [dontkillmyapp](https://dontkillmyapp.com/).

## 4. Home screen widget

| | react-native-android-widget 0.26.1 | expo-widgets 58.0.35 | Own Kotlin, RemoteViews | Own Kotlin, Glance 1.2.0 |
|---|---|---|---|---|
| Licence / state | MIT, active (4 Dec 2026), one maintainer | MIT, Expo, Android new in SDK 58 | Platform API | Apache-2.0 (not re-checked), Google |
| Tap with app closed | Broadcast, then WorkManager, then headless JS | **Android tap listener only fires while the app is alive** | Immediate native receiver | Native callback |
| Redraw and 5 s undo | Headless JS must wait or queue another job | Not workable (above) | Direct | Possible; session model adds subtlety |
| 4x2 and 4x4, resizing | Yes, via resize events | Size in environment | Yes | Yes |
| Run-time pictures | Network, data URI, bundled | Files in a shared directory | Any bitmap | Any bitmap |
| Midnight and background redraw | Needs our alarm | Needs our alarm | Our alarm | Our alarm |
| Extra dependency | 1 npm package | 2 packages plus its own JS runtime | None | Glance and Compose compiler |

**Recommendation: own Kotlin widget with RemoteViews.** It gives an instant tick, a simple 5-second undo and no extra package, and the reminder module already needs the same receivers and alarms. Kotlin draws a small snapshot (today's and tomorrow's ranked rows, counts, lines, picture paths) that TypeScript writes, so ranking and wording stay in one place. Cost: two XML layouts and their code in a second language.

**Alternative: react-native-android-widget** if the owner or architect prefers TSX layouts. Known issues:

- It draws the widget as an image with click areas; some launchers report wrong sizes, and the first tap is used to calibrate. A tap can be dropped when the stored size is out of date.
- Open issue 165: ANRs on slow phones when a background update starts React Native (fix proposed, unmerged).
- Every tap needs a cold JavaScript start before anything changes on screen.

Do not use expo-widgets here: besides the tap limit, open issue 55770 (18 Dec) reports updates lost when sent within about 45 seconds of the previous render, which would hit the undo.

Platform limits for any choice: the built-in periodic update is at least 30 minutes, so midnight needs its own alarm; Android 17 limits widget bitmap memory, so scale pictures to widget size; force stop on Android 15+ greys the widget out. A tick with the app closed is **UNCONFIRMED until M1**.

Sources: [library repo](https://github.com/sAleksovski/react-native-android-widget), [changelog](https://github.com/sAleksovski/react-native-android-widget/blob/master/CHANGELOG.md), [provider source](https://raw.githubusercontent.com/sAleksovski/react-native-android-widget/master/android/src/main/java/com/reactnativeandroidwidget/RNWidgetProvider.java), [job source](https://raw.githubusercontent.com/sAleksovski/react-native-android-widget/master/android/src/main/java/com/reactnativeandroidwidget/RNWidgetJsCommunication.java), [images](https://saleksovski.github.io/react-native-android-widget/docs/primitives/image-widget), [limitations](https://saleksovski.github.io/react-native-android-widget/docs/limitations), [issue 165](https://github.com/sAleksovski/react-native-android-widget/issues/165), [npm](https://registry.npmjs.org/react-native-android-widget/latest), [expo-widgets docs](https://docs.expo.dev/versions/latest/sdk/widgets/), [issue 55770](https://github.com/expo/expo/issues/55770), [npm expo-widgets](https://registry.npmjs.org/expo-widgets/latest), [Glance releases](https://developer.android.com/jetpack/androidx/releases/glance), [widget updates](https://developer.android.com/develop/ui/views/appwidgets/advanced).

## 5. Running logic while the app is closed, and the local store

| Approach | For | Against |
|---|---|---|
| **Native receiver records the action, headless JS applies it** | One copy of the rules (TypeScript); one writer; nothing lost if JavaScript fails | Cold start of a few seconds before Notion, reschedule and count update |
| All logic in Kotlin | Fast | Task rules and sync duplicated in two languages |
| Headless JS only, no native record | Least code | A tap is lost if the task does not start |

**Recommendation: the first.** The receiver (1) saves the action with a unique id and time, (2) updates the notification or widget straight away, (3) starts a headless task that runs Task actions and then removes the record. The app replays leftover records at start. Applying the same record twice must be harmless.

Against two writers (HLD risk R5): only TypeScript writes tasks; screens and headless tasks share one JavaScript runtime while the process lives, so put all Task actions behind one in-process queue and use SQLite transactions. Native code never opens the task database.

Whether to start the task with `HeadlessJsTaskService` or an expedited WorkManager job is the architect's call. Android allows background starts after a notification or widget tap; reliability on the phone is **UNCONFIRMED until M1**. A headless task started while the app is in front crashes unless it is configured to allow it.

| Store | Version / licence | Fit |
|---|---|---|
| **expo-sqlite** (recommended) | ~58.0.20, MIT, active | Transactions, indexes for 5,000 tasks, holds the send queue. Turn on WAL |
| op-sqlite | 19.1.0, MIT | Faster option; a third-party native dependency not needed at this size |
| react-native-mmkv | 4.3.2, MIT, needs Nitro modules | Key-value only: no queries or multi-row transactions |

Known issues: `withTransactionAsync` is not exclusive (other queries can slip in); `withExclusiveTransactionAsync` is, but opens a new connection. expo-sqlite compiles its own SQLite, so opening the same file from Kotlin with Android's SQLite would put two SQLite copies in one process, which SQLite warns can corrupt databases.

Sources: [Headless JS](https://reactnative.dev/docs/headless-js-android), [background start exemptions](https://developer.android.com/develop/background-work/services/fgs/restrictions-bg-start), [expo-sqlite docs](https://docs.expo.dev/versions/v58.0.0/sdk/sqlite/), [expo-sqlite build](https://raw.githubusercontent.com/expo/expo/sdk-58/packages/expo-sqlite/android/build.gradle), [SQLite corruption guide](https://sqlite.org/howtocorrupt.html), [bundled versions](https://raw.githubusercontent.com/expo/expo/sdk-58/packages/expo/bundledNativeModules.json), [mmkv](https://registry.npmjs.org/react-native-mmkv/latest), [op-sqlite](https://registry.npmjs.org/@op-engineering/op-sqlite/latest).

## 6. Notion key

| Option | Verdict |
|---|---|
| **expo-secure-store** ~58.0.4, MIT | Recommended. Android Keystore encryption, maintained |
| Own Keystore code | No gain for one string |
| react-native-keychain | Third-party extra; not researched further |

- Its config plugin excludes its data from Android Auto Backup by default. If you write your own backup rules, exclude the `SecureStore` shared preferences yourself.
- Data is gone after uninstall. Do not use `requireAuthentication`: background sync must read the key with nobody there.
- Wider point: Auto Backup copies other app files to Google Drive and restores them on install (also on `adb install`), and stops at 25 MB, which character packs could exceed. **Suggest `android.allowBackup: false`**, since Notion and the daily backup file cover recovery. Some makers still allow device-to-device transfer.

Sources: [SecureStore](https://docs.expo.dev/versions/v58.0.0/sdk/securestore/), [Auto Backup](https://developer.android.com/identity/data/autobackup).

## 7. Notion API

**Recommendation: plain `fetch`** with a small typed client and `Notion-Version: 2026-12-01` (released 30 Nov 2026). Alternative: `@notionhq/client` 5.35.2 (MIT, active, no runtime dependencies), but it declares Node 22+, defaults to the older `2025-09-03`, and its React Native support is **UNCONFIRMED**. The app uses only a handful of endpoints.

| Topic | Facts |
|---|---|
| Database and data source | A database holds one or more data sources. `GET /v1/databases/{id}` lists them; query and schema use the data source id; new pages use a `data_source_id` parent |
| Finding the database | `POST /v1/search` filtered to `data_source`; only shared content should appear (inference) |
| Query | `POST /v1/data_sources/{id}/query` with `and`/`or` filters (two levels deep) and `start_cursor` / `next_cursor`. A page can hold fewer than `page_size`. Stops at 10,000 results and says so. `page_size` is 1 to 100. `filter_properties=<name or id>` is repeated in the URL's query string, without `[]` (Notion's reference pages for `2026-12-01`) |
| **2026-12-01 trap** | Queries return only the title unless `filter_properties` lists every property wanted; an unknown name is an error, which also helps detect a renamed column |
| Create and update | `POST /v1/pages`, `PATCH /v1/pages/{id}` |
| Delete | `PATCH` with `in_trash: true` (`archived` is gone since `2026-03-11`). The API cannot delete permanently |
| Detecting deletion | Queries leave out trashed pages. For each local task missing from the results, `GET /v1/pages/{id}`: check `in_trash`, or 404 (deleted or no access). This also tells a task leaving the 30-day window from a deleted one (HLD risk R7) |
| `last_edited_time` | Cut to the minute. Two edits in the same minute cannot be ordered, so filter with `on_or_after` and an overlap, and compare content (the changelog page was seen only through search; confirm in M3) |
| Rate limits | 180 requests a minute per connection (600 on Business and Enterprise), about 3 a second for data source queries, plus a shared workspace limit. Honour `Retry-After` on 429 and 529 |
| Writes | Do not blindly retry a create after a 503; it may have been saved |
| Limits | 2,000 characters per rich text item |

**Access limited to one database:** create an internal connection (only a workspace owner can), give it content access to the Backlog database only, with read, insert and update capabilities and no user information. Child pages inherit access. Leave optional token auto-rotation off, or the pasted key will stop working. A change from September 2026 applies Free-plan block limits to the API; whether it affects a one-person workspace is **UNCONFIRMED**.

Sources: [versioning](https://developers.notion.com/reference/versioning), [changelog](https://developers.notion.com/page/changelog), [2026-12-01 guide](https://developers.notion.com/guides/get-started/upgrade-guide-2026-12-01), [2026-03-11 guide](https://developers.notion.com/guides/get-started/upgrade-guide-2026-03-11), [2025-09-03 guide](https://developers.notion.com/guides/get-started/upgrade-guide-2025-09-03), [query](https://developers.notion.com/reference/query-a-data-source), [filters](https://developers.notion.com/reference/filter-data-source-entries), [retrieve page](https://developers.notion.com/reference/retrieve-a-page), [trash](https://developers.notion.com/reference/trash-page), [retrieve database](https://developers.notion.com/reference/retrieve-a-database), [limits](https://developers.notion.com/reference/request-limits), [connections](https://developers.notion.com/guides/get-started/internal-connections), [minute rounding](https://developers.notion.com/changelog/last-edited-time-is-now-rounded-to-the-nearest-minute), [npm SDK](https://registry.npmjs.org/@notionhq/client/latest).

## 8. Background sync

| Option | Verdict |
|---|---|
| **expo-background-task** ~58.0.16 with expo-task-manager ~58.0.17, MIT | Recommended. Maintained, runs JavaScript through WorkManager |
| Own WorkManager job in the own module | Fallback; removes two packages, adds native code |
| react-native-background-fetch | Third-party; just had a React Native 0.89 breakage |

- 15 minutes is the minimum and it is only a minimum delay; the default is 12 hours, so set it explicitly.
- Needs network and enough battery. Does not run in Doze. Stops after a force stop; phone makers may delay it.
- The test trigger works only in debug builds; use `adb shell cmd jobscheduler run` on release builds.
- Never make reminders depend on it (HLD risk R6). Also sync on open, after each change and on Sync now.

Sources: [background task](https://docs.expo.dev/versions/v58.0.0/sdk/background-task/), [Doze](https://developer.android.com/training/monitoring-device-state/doze-standby).

## 9. Scroll effect

The spec fades only the **card background**; text, ticks and lines stay solid. So nothing has to mask the list. Layer it:

1. Black background with the character.
2. The card background alone: a clipped frame that moves with the scroll, containing one large view painted with a radial gradient (card colour at 50% in the middle, solid from the oval's edge out), moved so the oval stays on the character.
3. The scrolling list on top, with transparent row backgrounds. Text and buttons are ordinary views, untouched and tappable.

Only transforms change per frame, on the UI thread, so nothing is repainted or re-laid out.

| Technique | Version / licence | Verdict |
|---|---|---|
| **React Native `backgroundImage: radial-gradient(...)` + Reanimated** | built in; Reanimated 4.7.1 with worklets 0.13.3, MIT | Recommended; real soft edge, no extra drawing library |
| Skia canvas for the card background | 2.14.0, MIT | Alternative if the gradient bands, fails or stutters; larger app |
| Masked view over the whole list | 0.3.2, MIT, last published about late 2024 | Not advised: masks text too, and redraws scrolling content through a mask |
| Pre-drawn soft-oval PNG plus solid rectangles | none | Last-resort fallback |

- Use the versions SDK 58 pins (Reanimated 4.9.0 exists but is not the pinned one).
- React Native 0.87 and 0.88 also accept the older `experimental_backgroundImage` name. A third-party report says an unreadable part drops the whole gradient silently.
- Known Reanimated scroll jitter on the New Architecture: its performance guide lists feature flags to enable. Animate `transform` and `opacity` only, and judge speed in a release build.
- 60 fps on the owner's phone and exact gradient rendering are **UNCONFIRMED until tried**.
- Not checked: the art format of The Crew (look, lean, blink). If it is SVG, a drawing package may be needed, and the widget needs bitmap copies.

Sources: [view style props](https://reactnative.dev/docs/0.88/view-style-props), [Reanimated compatibility](https://docs.swmansion.com/react-native-reanimated/docs/guides/compatibility/), [performance](https://docs.swmansion.com/react-native-reanimated/docs/guides/performance/), [bundled versions](https://raw.githubusercontent.com/expo/expo/sdk-58/packages/expo/bundledNativeModules.json), [reanimated npm](https://registry.npmjs.org/react-native-reanimated/latest), [skia npm](https://registry.npmjs.org/@shopify/react-native-skia/latest), [masked view npm](https://registry.npmjs.org/@react-native-masked-view/masked-view/latest).

## 10. Files and pictures

| Need | Recommendation | Alternative |
|---|---|---|
| Backup folder, daily write, keep 7 | expo-file-system ~58.0.18: `Directory.pickDirectoryAsync` (Storage Access Framework). Its source keeps the permission across restarts | Own SAF code |
| Pick a backup or pack file | `File.pickFileAsync` from the same package | expo-document-picker ~58.0.5 |
| Save pack as a file | Write into a folder the user picks | expo-sharing ~58.0.25 (share sheet) |
| Pick a picture | expo-image-picker ~58.0.10 | System picker through the file picker |
| Trim, edge check, transparency check, resize to 1000 px, WebP | **A small function in the own module** (Android Bitmap) | expo-image-manipulator ~58.0.16 (resize, crop, WebP) or Skia |
| Show GIF / animated WebP | expo-image ~58.0.19 (`startAnimating`, `stopAnimating`) | React Native `Image` |

All are MIT Expo packages.

- `File.write()` became asynchronous in SDK 58. Storage Access Framework files cannot be opened read-write.
- Folder removed, full or permission revoked must surface as "Last backup failed". Test a background write on the phone (**UNCONFIRMED**).
- expo-image-manipulator has no pixel access, so it cannot do F-6's trimming or cut-off check. Hence the own function. It can be skipped entirely then.
- The picker keeps a GIF animated only with `quality: 1.0` and editing off. By default it may add camera, audio and storage permissions; turn off the unused ones.
- expo-image documents no loop count, so "plays once" is **UNCONFIRMED**. Resizing an animated picture should be assumed to lose the animation (**UNCONFIRMED**); keep animated files as they are.
- A 40 MB pack as base64 inside JSON is heavy for JavaScript memory; test it, or decode natively.
- Picker errors after an activity relaunch are reported in an open Expo issue.

Sources: [file system](https://docs.expo.dev/versions/v58.0.0/sdk/filesystem/), [picker source](https://raw.githubusercontent.com/expo/expo/sdk-58/packages/expo-file-system/android/src/main/java/expo/modules/filesystem/FilePickerContract.kt), [SDK 58 changes](https://expo.dev/changelog/sdk-58), [image picker](https://docs.expo.dev/versions/v58.0.0/sdk/imagepicker/), [manipulator](https://docs.expo.dev/versions/v58.0.0/sdk/imagemanipulator/), [expo-image](https://docs.expo.dev/versions/v58.0.0/sdk/image/), [sharing](https://docs.expo.dev/versions/v58.0.0/sdk/sharing/), [picker issue](https://github.com/expo/expo/issues/50386).

## 11. Checks

| Tool | Use | Note |
|---|---|---|
| TypeScript | **~6.0.3** | What the SDK 58 template pins. npm's latest is 7.1.2; do not jump to it |
| ESLint | **9.x** with eslint-config-expo 58.0.4 (MIT) | ESLint 10.17.0 is current and 9 is past end of life (Aug 2026), but `eslint-plugin-react` 7.37.5, which the config uses, does not allow 10 |
| Jest / jest-expo | Jest 30 (30.5.2) with jest-expo ~58.0.18 | SDK 58 requires Jest 30 |
| React Native Testing Library | 14.1.1, MIT | Needs `test-renderer` 1.x as a peer; replaces `react-test-renderer` |
| Kotlin unit tests | JUnit through Gradle | Keep module logic testable without a device |
| On-device | **A written checklist with `adb`** (force Doze, run jobs, reboot) | Maestro is optional for screen flows; its Windows support is mainly through Maestro Studio, and it cannot judge reminder timing |

Alternative to jest-expo: plain Jest for the pure rules only, which is simpler but cannot render screens.

Sources: [Expo unit testing](https://docs.expo.dev/develop/unit-testing/), [template](https://raw.githubusercontent.com/expo/expo/sdk-58/templates/expo-template-default/package.json), [TypeScript npm](https://registry.npmjs.org/typescript/latest), [ESLint npm](https://registry.npmjs.org/eslint/latest), [ESLint 10](https://eslint.org/blog/2026/02/eslint-v10.0.0-released/), [eslint-config-expo](https://raw.githubusercontent.com/expo/expo/sdk-58/packages/eslint-config-expo/package.json), [plugin peers](https://registry.npmjs.org/eslint-plugin-react/latest), [Jest npm](https://registry.npmjs.org/jest/latest), [RNTL npm](https://registry.npmjs.org/@testing-library/react-native/latest), [Maestro install](https://docs.maestro.dev/getting-started/installing-maestro), [Doze testing](https://developer.android.com/training/monitoring-device-state/doze-standby).

## 12. Android developer verification

**Status**

- Since 30 September 2026: enforced in Brazil, Indonesia, Singapore and Thailand, for installs from participating stores, on certified devices with Android 8+. Plain sideloading is not covered by this phase.
- From January 2027: global rollout begins, expanding over several months to all countries and **all installation sources**.

**For one person installing their own APK**

| Path | Cost and needs | Verdict |
|---|---|---|
| **`adb install -r app-release.apk` over USB** | Free, no account; Developer options and USB debugging on | Recommended. ADB installs are not checked |
| Limited distribution account | Free; Google account with 2-step verification, payments profile (legal name and address); no government ID; up to 50 devices | Good if installing by tapping the APK is wanted. Register the package name and signing key |
| Advanced flow on the phone | Free; developer mode, restart, one-time 24-hour wait | Works for unregistered APKs; updates need it to stay enabled (or ADB) |
| Full distribution account | US$25 once, identity check | Not needed; breaks the zero-cost rule |

- Choose the package name once and keep the same keystore.
- `adb install -r` keeps app data only when the signature matches.
- The FAQ says some apps object to developer mode. Turning it off between installs avoids that.
- The owner should check their own country and Google's current page before M1 (HLD risk R12). The older overview text and some articles still say 20 devices; Google's November post says 50.

Sources: [overview](https://developer.android.com/developer-verification), [2027 expansion, 19 Nov 2026](https://developer.android.com/blog/posts/android-developer-verification-2027), [FAQ](https://developer.android.com/developer-verification/guides/faq), [limited distribution](https://developer.android.com/developer-verification/guides/limited-distribution).

## Proposed package list

| Kind | Packages |
|---|---|
| Runtime | expo, react, react-native, expo-build-properties, expo-sqlite, expo-secure-store, expo-background-task, expo-task-manager, expo-file-system, expo-image-picker, expo-image, react-native-reanimated, react-native-worklets |
| Own native code | One local Expo module: alarms, notifications, action list, widget, picture processing |
| Development | typescript, eslint, eslint-config-expo, jest, jest-expo, @testing-library/react-native and its test-renderer peer |

Navigation was not part of this research.

## What only the phone test (M1) can settle

- The three notification buttons work with the app swiped away and in airplane mode.
- Reminders arrive within 1 minute in Doze, after a restart, after an app update, and after the phone was off.
- A widget tick and undo work with the app closed.
- The phone maker's battery settings leave alarms and jobs alone.
- The release build (with R8) behaves like the debug build, and the Windows build succeeds with the long-path fix.
- Later (M2): the see-through oval at 60 fps.
