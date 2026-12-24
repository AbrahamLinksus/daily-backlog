# High-level design — daily-backlog

> From the approved `docs/SPEC.md`. Look and motion: `docs/DESIGN.md`, `docs/design/prototype.html`, `docs/design/widgets.html`.
> Libraries, file layout and interfaces are decided in the LLD.

## Problem & goal
Ordinary to-do lists fill up and get ignored. This Android app shows one person's backlog, lets them give tasks to days, and reminds them until each task is done or deliberately moved. Tasks are captured by talking to Claude, which writes them to a Notion database that the app reads. A character reacts to the day's progress.

The app makes no AI calls and has no server. Running it costs nothing beyond the owner's Claude plan.

## Users & main use cases
One user, in two places:

| Where | Main use cases | Flows |
|---|---|---|
| Android phone | See today, act on reminders, tick tasks, schedule, review the evening | F-3 to F-6, F-10 |
| Chat with Claude, any device | Add, rank, move and review tasks; approve puns | F-1, F-2, F-7, F-11 |
| Phone, occasionally | Connect Notion, check reminder setup, change character packs, restore a backup | F-8, F-9, F-12 |

On a PC, the backlog is viewed in Notion itself.

## Scope
- In:
  - Today, Backlog, Week (7 days, then a "Later" group for tasks further ahead), New task, Pick a day, Task, Evening review and Plan tomorrow
  - Reminders with three buttons that work offline with the app closed; morning and evening notifications
  - Two-way Notion sync with a local copy, usable offline
  - Deadline ranking, pun buttons, the character with its scroll effect, character packs
  - Notification sounds that follow the character's state, with an optional sound per state in each pack and a switch to turn them off
  - One resizable home screen widget, with a setting that keeps every task name off it
  - Daily backup file, and restore that lists the tasks it would remove and asks first
  - The Claude skill in `skill/backlog/`
  - An installable APK built on the owner's PC
- Out (SPEC §11):
  - A chat box or any AI call inside the app
  - Capturing chats automatically without Claude adding a task
  - A separate database, server, sign-in or PC app
  - iPhone app or Play Store release
  - Sharing or a second user
  - Repeating tasks, projects, tags or subtasks
  - A pack store or sharing packs from the app; third-party characters or sounds in the repo or in an app file given to anyone else
  - A different sound per task or per kind of notification
  - Recording, trimming or downloading sounds in the app, or sounds for anything other than notifications
  - Priority levels set by hand
  - Adding or moving tasks from the widget, a lock screen widget, or animation in the widget
  - For a later version: time budgets, stale task alerts, streaks

## Success metrics
Targets come from the spec. The owner can check each one on the phone.

| Metric | Target | Source |
|---|---|---|
| Reminder accuracy, setup complete | Within 1 minute of the set time | §9 |
| Reminder buttons, app closed, airplane mode on | All 3 work | US-08, §12 |
| Reminders after a restart | Still arrive | F-4, §12 |
| Notification sound, app closed | Matches the character's state when it fires | US-29, §12 |
| Chat task visible after opening or Sync now | Within 5 seconds | US-02 |
| Widget matches a change made in the app | Within 5 seconds | US-21 |
| App opens to Today with 5,000 tasks | Under 2 seconds | §9 |
| Response to a tap | Under 100 ms | §9 |
| Today scroll effect on the owner's phone | No visible stutter | US-23 |
| Unfinished tasks offered in the evening review | All of them, for one week | §12 |
| Monthly cost beyond the Claude plan | 0 | §9 |

## Modules
| Module | Responsibility | Talks to |
|---|---|---|
| **Task rules** | Pure logic with no phone or network access: ranking (F-11), day and time checks, the 5-task limit, leftovers, deadline wording, character state and line (F-6) | None; used by the others |
| **Labels** | Chooses the four labels for a task: approved puns, built-in matches, defaults or plain labels. Enforces the F-7 rules | None; used by Screens, Reminders, Widget |
| **Local store** | The phone's copy of the tasks, the queue of unsent changes, and phone-only state such as snoozes, "called it a day" and settings. The Notion key sits in secure storage | Task actions, Notion sync, Backup |
| **Task actions** | The one way to change a task: add, edit, complete, move, snooze, delete, call it a day. Saves locally, then triggers reminders, widget and sync. Must run without the screens open | Task rules, Local store, Reminders, Widget, Notion sync |
| **Notion sync** | First connection, reading and sending changes, conflicts, retries, plain error messages (F-8) | Notion API, Local store, Reminders, Widget |
| **Reminders** | Keeps the phone's scheduled notifications matching the tasks, handles their buttons, restores them after a restart, permission checklist and test (F-4). Works out the character's state as each notification fires and plays that state's sound, or the phone's default | Android, Local store, Task rules, Labels, Task actions, Characters |
| **Widget** | Draws the walk and the full list, handles ticks and undo, redraws at midnight and after changes (F-10) | Android, Local store, Task rules, Task actions, Characters |
| **Characters** | The Crew, packs, mirroring, import, make, save and delete, fallbacks, trimming and scaling pictures, storing and checking sounds (F-12). Its sounds must be readable with the app closed | Phone files, Pack inclusion |
| **Screens** | Every app screen, the Today scroll effect, motion, layouts by width, accessibility | Task actions, Local store, Task rules, Labels, Characters, Notion sync, Reminders, Backup |
| **Backup** | Daily dated file, keep 7, restore with a safety copy first (F-9) | Phone files, Local store, Notion sync |
| **Pack inclusion** | Build step that puts any `character-pack/*.pack.json` in the app, and still works when the folder is missing | Characters, the owner's PC |
| **Claude skill** | Instructions for adding, ranking, pun approval and planning in chat (F-1, F-2) | Notion, through the owner's Claude connector |

Two rules hold the design together:
1. Screens, notification buttons and widget ticks all go through **Task actions**, so a change behaves the same wherever it starts.
2. The phone's copy is saved first. Reminders and the widget read that copy and never wait for Notion.

### Story mapping
| Story | Modules (main one first) | Milestone |
|---|---|---|
| US-01 Add by chat | Claude skill | M3 |
| US-02 See chat tasks in the app | Notion sync, Screens | M3 |
| US-03 Add by title | Screens, Task actions | M2 |
| US-04 Give a day and time | Task actions, Screens | M2 |
| US-05 Today | Screens, Task rules | M2 |
| US-06 Week | Screens, Task rules | M2 |
| US-07 Full-day warning | Task rules, Screens | M2 |
| US-08 Act on a reminder | Reminders, Task actions | M1 proof, M4 |
| US-09 Approved puns | Claude skill, Labels, Notion sync | M2 built-in puns, M3 |
| US-10 Morning summary | Reminders, Task rules | M4 |
| US-11 Evening review and plan | Screens, Reminders, Task actions | M4 |
| US-12 Character follows progress | Task rules, Characters, Screens | M2 |
| US-13 Call it a day | Task actions, Reminders, Screens | M2 picture, M4 reminders |
| US-14 Own character pictures | Characters, Pack inclusion, Screens | M2 included pack, M6 editing |
| US-15 Edit, done, not done | Task actions, Screens, Notion sync, Reminders | M2 in the app, M3 Notion, M4 reminders |
| US-16 Ask before deleting | Screens, Task actions | M2 |
| US-17 Connect Notion | Notion sync, Screens | M3 |
| US-18 Daily backup, restore | Backup, Screens | M6 |
| US-19 Reminder setup and test | Reminders, Screens | M4 |
| US-20 Change times, reminders off | Reminders, Screens | M4 |
| US-21 Progress widget | Widget, Characters, Task rules | M5 |
| US-22 Tick on the widget | Widget, Task actions | M1 proof, M5 |
| US-23 Character moves on scroll | Screens, Characters | M2 |
| US-24 Deadlines | Task rules, Screens, Claude skill | M2 in the app, M3 by chat |
| US-25 Ranking | Task rules | M2 |
| US-26 Claude checks the ranking | Claude skill | M3 |
| US-27 Actions from Backlog | Screens, Labels, Task actions, Reminders | M2, with the 1h reminder firing in M4 |
| US-28 More packs | Characters, Screens | M6 |
| US-29 Character sounds | Reminders, Characters, Task rules, Screens | M1 proof, M4 sounds and switch, M6 editing |

## Data flow
```mermaid
flowchart LR
  owner([Owner])
  subgraph chat [Claude chat]
    skill[Claude skill]
  end
  notion[(Notion Backlog database)]
  subgraph phone [Android phone]
    sync[Notion sync]
    store[(Local store)]
    actions[Task actions]
    rules[Task rules and Labels]
    screens[Screens]
    reminders[Reminders]
    widget[Home screen widget]
    chars[Characters]
    backup[Backup]
    files[(Phone files)]
  end
  subgraph pc [Owner's PC]
    pack[character-pack folder, not in repo]
    build[APK build with pack inclusion]
  end

  owner -->|talks| skill
  skill <-->|reads and writes tasks| notion
  notion <-->|changes both ways| sync
  sync <--> store
  owner -->|taps| screens
  owner -->|notification buttons| reminders
  owner -->|ticks| widget
  screens --> actions
  reminders --> actions
  widget --> actions
  actions -->|save first| store
  actions -->|then send| sync
  actions -->|reschedule| reminders
  actions -->|redraw| widget
  sync -->|reschedule| reminders
  sync -->|redraw| widget
  store --> rules
  rules --> screens
  rules --> reminders
  rules --> widget
  chars --> screens
  chars --> widget
  chars --> reminders
  store <--> backup
  backup <-->|daily file, restore| files
  chars <-->|import and save packs| files
  pack --> build
  build -->|install APK| chars
```

## Milestones
Each one ends with an APK built on the owner's PC and installed on the owner's phone.

| # | Milestone | Outcome |
|---|---|---|
| M1 | **Prove it on the phone.** A plain test app, not the real design. Also proves the PC can build the APK | With the test app swiped away and airplane mode on, a reminder arrives within 1 minute and all three buttons work. A reminder set before a restart still arrives. Ticking a test task on the widget works with the app closed. Two notifications play two different custom sounds with the app closed, one of them from a file added after install, and silent mode still silences them. Any failure is settled (native module or design change) before M2 |
| M2 | **The app on its own.** Today, Backlog, Week, adding, scheduling, deadlines, ranking, character and scroll effect. Tasks live only on the phone | Add, schedule, tick and delete tasks in the approved look. The six included characters appear on first start, change with progress, and slide aside smoothly when Today scrolls |
| M3 | **Talk to Claude.** Notion connection, two-way sync, the skill. Needs the owner's yes to create the database | Tell Claude two tasks in one sentence, open the app, and both are there with the approved puns. Tick one in the app, and Claude knows it is done |
| M4 | **Reminders and evening review.** Real reminders, morning summary, review, planning, reminder setup, character sounds and their switch | A real task's reminder arrives with its puns and the buttons work. With The Crew chosen, it plays the sound for the current state. The 9:00 PM notification opens the review, and every unfinished task gets a choice |
| M5 | **Home screen widget.** The walk and the full list | Tick a task on the widget without opening the app: the character and count change. Resizing switches the layout |
| M6 | **Packs, backup and finish.** Pack editing with sounds, daily backup and restore, wide layouts, final accessibility and speed checks | Import a second pack and switch in one tap. Add a sound to a state, and the next notification in that state plays it. Find today's backup file and restore it. Then use the app for the one-week check in SPEC §12 |

M1 is a gate. M2 starts only when all five proofs (reminder on time, its buttons, restart, widget tick, custom sound) have passed or have an agreed alternative.

## Risks & assumptions
### Risks
| # | Risk | Effect | Plan |
|---|---|---|---|
| R1 | Notification buttons may not run when the app is fully closed | Breaks US-08 | M1 proof; otherwise a native module |
| R2 | Exact timing depends on Android permissions, and phone makers' battery limits may delay or stop reminders | Late or missing reminders | M1 proof on the owner's phone; permission checklist and test button (US-19) |
| R3 | Scheduled reminders are lost at a restart unless restored | Missing reminders | M1 proof; rebuild the schedule from the local store after a restart or app update |
| R4 | Widget ticks may not run with the app closed, and the 5-second undo needs a second redraw | Breaks US-22 | M1 proof, including the undo; the architect compares the two widget libraries |
| R5 | The app, a notification button and a widget tick may change tasks at the same time | Lost or doubled changes | Everything goes through Task actions and one local store; the LLD defines safe concurrent writes |
| R6 | Background sync can be late, so a summary may be out of date | Wrong count in a notification | Rebuild scheduled notifications after every change and sync. The skill warns about tasks due within the hour |
| R7 | Sync mistakes: a done task leaving the 30-day window looks like a deletion, and two edits close together may be hard to order | Lost tasks or edits | The LLD defines how a deletion is confirmed and how edits are ordered; the ask-first rule for empty results; tests for every F-8 case |
| R8 | Restore updates Notion to match a file | Could remove newer or older tasks | List the tasks that would be removed and ask before confirming; safety copy before any change; never touch done tasks outside the backup's range |
| R9 | The scroll effect with a see-through oval may stutter | Breaks US-23 | Build and test it on the phone first in M2 |
| R10 | List text over a light character at 50% see-through may miss AA contrast | Hard to read | Measure with all six pictures in M2. The look is approved, so any change goes to the owner |
| R11 | The repo is public | Pictures, the owner's sounds, the Notion key or the database ID could leak | Git-ignore and an automatic check for them, with only The Crew's sound files allowed; the repo copy of the skill keeps its placeholder; no APK with a pack is ever uploaded |
| R12 | Android developer verification may reach the owner's country | Blocks installing the APK | Check before M1. Alternatives: a free limited-distribution account, or installing by cable |
| R13 | The app and the skill each hold the ranking rules | They could drift apart | Shared ranking examples used to test the app and check the skill |
| R14 | A sensitive task typed in the app gets a pun ("Call the hospital" gets "Called it") | May feel out of place | Accepted by the owner (D-09); no word list. Claude sets Plain labels on sensitive tasks it adds |
| R15 | Android fixes a notification channel's sound when the channel is created, but the sound must follow the state and the pack | Wrong or old sound, or a cluttered channel list in Android's settings | M1 proof; the LLD chooses the method. It must respect silent mode and Do Not Disturb |
| R16 | Finding the state and loading the sound happens while the app is closed, and a file may be damaged | A late or missing reminder | The notification comes first: any sound problem falls back to the phone's default. Sounds are checked when added or imported |

### Assumptions
From the spec, marked *(assumed)* there:
- When a task changed in both places, the most recent change wins for the whole task.
- The app loads open tasks plus the last 30 days of done ones.
- A day ends at midnight on the phone's clock.
- Android 10 and newer.
- Character sounds are on at first. A sound is at most 10 seconds and 2 MB, in MP3, M4A, OGG or WAV, and the app doesn't trim it.
- A pack may hold only sounds. A pack with a bad sound is imported without that sound. A pack stays within 40 MB, sounds included.
- No recording, trimming or downloading of sounds in the app, and no sounds outside notifications.

Decided by the owner after the first HLD, now in the spec:
- Tasks planned more than 6 days ahead show in a "Later" group at the bottom of Week, by day and then in ranked order (D-08).
- Tasks typed in the app always get puns (D-09).
- Restore lists the tasks it would remove and asks first (D-10).
- With "Hide task names on widget" on, the late line is "One task is still waiting." (D-11).
- Each character has its own notification sound, one optional sound per state in a pack (D-23).

Added here:
- "Full local copy" (F-8) means the tasks in that 30-day range. Older done tasks stay in Notion only and are not in backup files.
- The Reminders switch turns off task reminders and the morning and evening notifications.
- **Tomorrow** always means the day after the button is tapped, so a reminder answered late never moves into the past.
- The Backlog and review "tomorrow" buttons move the task even when that day is full and then say so, as in the prototype. The full-day warning appears when picking a day in New task or Pick a day.
- A row typed straight into Notion with no Source counts as "Notion".
