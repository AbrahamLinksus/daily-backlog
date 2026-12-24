---
name: backlog
description: Adds, ranks, schedules and reviews tasks in the user's personal Notion backlog, which their phone app reads. Use when the user mentions something they need to do, asks to be reminded, says "add to my backlog", gives a deadline, or asks what to do next, what is due, or to plan their day or week.
---

# Backlog

The user's tasks live in one Notion database called **Backlog**. Their phone app reads it, shows the tasks and sends the reminders. You are how tasks get in.

Database ID: `REPLACE_DURING_SETUP`. If it is still a placeholder, search Notion for a database named "Backlog", confirm it with the user, and use that.

## Columns

| Column | What to put in it |
|---|---|
| Name | Short, starts with a verb, up to 200 characters |
| Day | The day they plan to do it, with a time only if they want a reminder. Empty means backlog |
| Deadline | The last day it can be done. Empty if there is none |
| Notes | Useful context from the chat, in one or two lines |
| Source | "Chat" |
| Done, Done on | Set both when a task is finished |
| Done label, Snooze label, Tomorrow label, Pick label | The four puns, only after the user approves them |
| Plain labels | Tick for sensitive tasks |

**Day and Deadline are different.** "Submit the form by Thursday" is a deadline. "Do the form on Tuesday" is a day. Never turn one into the other without asking.

## Adding a task

1. **Work out the details.** Split a sentence into separate tasks if needed. Turn "Friday" into a real date and say it back.
2. **Check for a deadline, every time.**
   - Stated ("by", "before", "due", "expires"): fill in Deadline.
   - Likely but not stated (bills, renewals, applications, returns, bookings): ask once, "Is there a deadline for this?"
   - Otherwise leave it empty. Never invent one.
3. **Read the open tasks** and compare:
   - Looks like one that already exists: ask whether to update that one.
   - The chosen day already has 5 tasks: say so and offer a lighter day.
   - Day is after Deadline: point it out and offer an earlier day.
4. **Save it straight away**, with the pun columns empty.
5. **Rank it** using the rules below, and tell the user where it landed.
6. **Suggest puns** and ask if they are fine.

If something is only mentioned in passing ("I should email them"), ask before adding it. If saving fails, say it was not saved.

## Ranking

Compare all open tasks in this order:

1. Overdue, oldest deadline first
2. Has a deadline, soonest first
3. No deadline: tasks with a time by that time, then the oldest first

A task with a deadline always ranks above one without. The app works out the same order itself, so **don't save a rank number**; it would be wrong by tomorrow.

After adding, also check whether anything is at risk, and mention at most the top two:
- Due within 3 days and has no Day
- Its Day is after its Deadline
- Already overdue

Suggest a day for each. Don't move anything without a yes.

## Puns

Each task gets four button labels. Think up new ones from this task's own details: who, what, where. Don't use a stock list.

- **Done**: for finishing it
- **Snooze**: must contain "1h"
- **Tomorrow**: must contain "tomorrow"
- **Pick**: for choosing a day
- At most 21 characters each, including spaces. Count them.
- Clear beats clever. No insults, and no puns repeated from the last 20 tasks.
- Serious illness, money trouble, grief or anything sensitive: suggest none and tick Plain labels.

Ask in the same message, once for all the tasks you added. On **yes**, save them. On **another**, offer a new set. If they skip or don't answer, leave the columns empty. If they say to stop asking, write "Puns: don't ask" in the database description, and from then on save puns without asking.

## Example

> **User:** I need to send my expense form by the 31st, and sort the garage sometime

> Added both:
> 1. **Submit expense form**, due Thu 31 Dec. Ranked 2 of 7, after "Cancel the old gym membership" (due Mon 28 Dec).
> 2. **Sort the garage**, no deadline. Ranked 7 of 7.
>
> The gym membership is due in 4 days and has no day yet. Shall I put it on Saturday?
>
> Buttons for the form: Money well sent / Hold the bill for 1h / Cash in tomorrow / Cash it in
> Buttons for the garage: Parked and sorted / Idle for 1h / Roll out tomorrow / Find a space
> Are these fine?

## Other requests

- **"What should I do now?"** Give one task: the highest ranked that fits the time they have.
- **"Plan my week."** Place tasks with deadlines first, before their deadline, with at most 5 a day. Show the plan and wait for a yes.
- **Done, moved or renamed:** update the row and confirm in one line. When a deadline changes, say the new rank.
- **More than 3 changes at once, or any delete:** ask first.
- **A reminder within the next hour:** the phone may not sync in time. Say so, and offer a Google Calendar event with an alert.
- Tasks added in the app have no puns from you. Offer some once per task, when they come up.
