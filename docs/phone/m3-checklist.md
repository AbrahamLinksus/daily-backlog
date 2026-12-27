# M3 phone checklist

This checklist is for you, the owner. It covers Notion and Claude: connecting the app, adding tasks by chat, ranking, the puns, and reminders for chat tasks.

**Notion is needed** for every step here. Do the setup in `notion-and-skill.md` first.

**Made-up tasks only.** Every task in this checklist is made up. Name every task with the word **Test** at the start, as in `Test: fix the garden gate`. Delete only those tasks at the end (Part K). Never delete, move or change another task.

**Never paste the key into a chat.** Claude does not need it.

**Before you start:** this project is public. Copy this file to a folder outside the project, and write your results only in that copy. Write each time with its seconds, as the screen shows it. Do not write the key, the database ID or the name of your real tasks in it.

**If a step fails:** write down what you saw and what you did. Stop. The developer makes it a new task.

**Dates in this checklist** are for a test run on **Monday 28 December 2026**. If you test on another day, move every date by the same number of days.

---

## Part A · Connect the app to Notion (US-17)

Use the steps in `notion-and-skill.md`, Parts 1 to 3.

| Step | Do this | You should see | Result |
|---|---|---|---|
| 1 | Make the key and share only **Backlog** with it (Parts 1 and 2 of the guide). | The key is in your password manager. The key is not in any file in the project. | |
| 2 | In the app, go to **Connect Notion**, paste the key, tap **Connect**, tap **Backlog**. | The line reads **Connected, N tasks**, with your number. | |
| 3 | Try a wrong key once: paste `wrong-key-test` and tap **Connect**. | The text reads **That key didn't work. Copy it from Notion again and paste it here.** Nothing else changes. | |
| 4 | Paste the right key again and tap **Connect**. Tap **Backlog**. | **Connected, N tasks** again. | |

---

## Part B · Two tasks in one sentence (US-01, F-1)

Say this to Claude, in a chat where the Notion connector is on:

> Test: book a test check-up on Monday at 10 AM, and fix the garden gate sometime.

| Step | Do this | You should see | Result |
|---|---|---|---|
| 1 | Send the sentence above. | Claude says it added two tasks. One is on Monday at 10:00 AM. One has no day. | |
| 2 | Read the puns Claude suggests. Reply **yes**. | Claude says the puns are saved. | |
| 3 | Open the app and wait up to 5 seconds, or tap **Sync now** in **Settings**. | Both tasks are in the app. The first is under Monday. The second is in **Backlog**, and it shows **Added from chat**. | |
| 4 | Open **Backlog**. Look at the four buttons of **Test: fix the garden gate**. | The buttons show the puns you approved in step 2, not the plain defaults. | |

---

## Part C · A likely deadline (F-1, US-24)

| Step | Do this | You should see | Result |
|---|---|---|---|
| 1 | Say to Claude: `Test: renew the test library card.` | Claude asks once: "Is there a deadline for this?" It does not invent one. | |
| 2 | Reply: `Friday.` | Claude saves a deadline on Friday 1 January 2027, and does not make a day. | |
| 3 | Open the app, then **Backlog**. | **Test: renew the test library card** shows **Due Fri 1 Jan** and is above the tasks with no deadline. | |

---

## Part D · A sensitive task gets no puns (F-7)

| Step | Do this | You should see | Result |
|---|---|---|---|
| 1 | Say to Claude: `Test: sort out a bill I can't pay this month.` | Claude suggests no puns, and says the task has plain labels. | |
| 2 | Open the app. Look at the buttons of **Test: sort out a bill I can't pay this month**. | The buttons read **Done**, **Snooze for 1h**, **Move to tomorrow** and **Pick a day**. | |

---

## Part E · A full day (US-07)

Monday already has the tasks from Part B. Add enough tasks to make five on Monday, then one more.

| Step | Do this | You should see | Result |
|---|---|---|---|
| 1 | Say to Claude: `Test: put on the test kettle, Monday, all day.` Then ask for three more made-up tasks on Monday in the same way. | Monday has five tasks in the app, under the day. | |
| 2 | Say to Claude: `Test: sixth task on Monday.` | Claude says Monday already has five tasks. It offers a lighter day. It does not refuse to add it. | |
| 3 | Reply: `Put it on Tuesday.` | Claude saves it on Tuesday 29 December. | |

---

## Part F · Ranking (US-26, F-11)

Say these tasks to Claude, one sentence each. These are the same made-up tasks as the ranking check for Claude. Put each one on the day and time shown. Do not set a deadline unless shown.

| Task | Deadline | Day and time |
|---|---|---|
| `Test: call the plumber` | Wednesday 30 December | Monday 28 December, 9:00 AM |
| `Test: post the library books` | Wednesday 30 December | none |
| `Test: fix the garden gate` | none | Monday 28 December, 10:00 AM |
| `Test: water the test plants` | none | Monday 28 December, 6:00 PM |
| `Test: sort the sock drawer` | none | none |

**Expected order in the app, in Backlog and Today:**
1. Test: call the plumber
2. Test: post the library books
3. Test: fix the garden gate
4. Test: water the test plants
5. Test: sort the sock drawer

Other **Test** tasks from Parts B to E may sit between these five. Their order is not checked here. The order of these five must not change.

| Step | Do this | You should see | Result |
|---|---|---|---|
| 1 | Say the five tasks above to Claude, one sentence each. | Claude says where each one ranks, with **Ranked N of M**. | |
| 2 | Ask Claude: `What's on my list?` | Claude lists the open tasks in the expected order above. | |
| 3 | Open the app: **Backlog**, then **Today** for Monday. | The order is the same as the expected order, and the same as Claude's list. | |
| 4 | Look at the top of Claude's reply for the five tasks. | Claude names up to two tasks at risk, if any. | |

---

## Part G · Done in the app, known in chat (US-15, US-26)

| Step | Do this | You should see | Result |
|---|---|---|---|
| 1 | In the app, tap the tick of **Test: fix the garden gate**. | The row shows a filled tick. | |
| 2 | Wait up to 5 seconds, or tap **Sync now**. | The Notion row in **Settings** shows **Synced**. | |
| 3 | Ask Claude: `What have I done today?` | Claude says **Test: fix the garden gate** is done. | |

---

## Part H · A task told in chat rings on the phone (US-08, US-09)

Use a time about 10 minutes from now, on today's date.

| Step | Do this | You should see | Result |
|---|---|---|---|
| 1 | Say to Claude: `Test: stretch the bench, today at [a time 10 minutes from now].` Reply **yes** to the puns. | Claude saves the task with that time. | |
| 2 | Swipe **Daily Backlog** away from the recent apps. Wait for the time. | The notification shows **Test: stretch the bench** with three buttons, and the approved puns. | |
| 3 | Tap the notification's **Done** button (or the pun for done). | The task is ticked in the app after the app opens or syncs. | |

---

## Part I · Claude's order and the app's order (US-26)

This is a check of the whole list, after Parts B to H.

| Step | Do this | You should see | Result |
|---|---|---|---|
| 1 | Ask Claude: `What should I do now?` | Claude gives **Test: call the plumber**, the task with the earliest deadline. | |
| 2 | Open **Today** in the app, for Monday. | The first open task in **Today** is **Test: call the plumber**. | |

---

## Part J · For the developer: the three VERIFY points (LLD §5.2)

The owner does not check these. The tester checks them with the real Notion, and records the answer in `.results/T-55/`.

1. Where the field `filter_properties` goes in the query request, and that it returns all 12 columns.
2. The largest page size Notion allows for a query.
3. Whether `in_trash: false` and the properties can go in one update request.

---

## Part K · Clean up the test tasks

Do this after Parts B to I. Only the tasks named **Test** are deleted.

| Step | Do this | You should see | Result |
|---|---|---|---|
| 1 | In the app, open each **Test** task. Tap **Delete task**, then **Delete** in the question **Delete this task?**. | Each one is gone from **Today**, **Backlog** and **Week**. | |
| 2 | In Notion, open the Backlog database. Check the test rows are gone. (Notion may name this a little differently) | No **Test** row is left in Backlog. Deleted rows are in Notion's trash. | |
| 3 | Look at the tasks in Notion that are not named **Test**. | They are unchanged. | |

---

## When you are done

- [ ] Part A: **Connected, N tasks** shows, and the wrong key gave the plain message
- [ ] Part B: both tasks are in the app within 5 seconds, with the approved puns
- [ ] Parts C to E: the deadline, the sensitive task and the full day behaved as written
- [ ] Part F: the order in the app is the same as Claude's order
- [ ] Part G: a tick in the app is known as done in chat
- [ ] Part H: the chat task rang at its time with its puns
- [ ] Part K: only the **Test** tasks were deleted
- [ ] Anything that differed or failed is written down, and the developer has it

Words in quotes are the words on the screen. If a word on your screen differs, write down the word you see.
