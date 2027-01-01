# Connect Notion and the Backlog skill

Short numbered steps, one action each. You do them yourself, on your PC, in Notion, in Claude and on your phone.
Nobody else sees your key. **Never paste the key into a chat, including a chat with Claude.** Type it only into the app.

Steps marked **(Notion may name this a little differently)** are not yet confirmed on Notion's help pages. If a name differs, look for the button that does the same job.

**Before you start:**
- Your **Backlog** database exists in Notion.
- The app is version 7 (versionCode 7) or later. Earlier versions could not read Notion.
- You are an owner of the Notion workspace. Only a workspace owner can make a connection. The free plan is enough.
- The phone is on the internet (Wi-Fi or mobile data).
- Your copy of the Backlog skill is installed in your Claude account.

---

## Part 1 · Make a Notion connection with its key

Notion calls this a **connection**. It gives the app a key, called an **API token**. The key can see only what you share with it (Part 2).

> **Do not make a personal access token.** That is a different thing. It can see far more than Backlog. Use only a connection.

1. Open **Settings** in Notion, then **Connections**. The same page is at `app.notion.com/developers/connections`.
2. Click **+ New connection**.
3. Enter a **Name**, such as `Phone app`. The name is not secret.
4. Pick your **Associated workspace**.
5. Leave the connection **internal**. A new connection is internal at first. No logo is needed.
6. Under the content settings, tick **Read content**, **Write content** and **Insert content**. (Notion may name this a little differently. The place of these settings is not confirmed.)
7. Set user information to **No user information**. (Notion may name this a little differently. The place of this setting is not confirmed.)
8. Open the **Configuration** tab of the connection.
9. Find **API token**, and click **Show**. You can also use the **•••** next to the connection.
10. Copy the token. Paste it into a new entry in your **password manager**. Do not save it in the project folder.
11. Set **New token expiration**. (Notion may name this a little differently. The place of this setting is not confirmed.) Choose one:
    - **1 year**, and add a calendar note for the day before it ends. This is recommended. The choice is yours.
    - **Never**, if you do not want an end date. The key then works until you remove the connection.
    - With an end date, the app stops syncing on that day. Your tasks stay on the phone. To sync again, paste a new key in the app (Part 3).
12. Keep **automatic rotation** off. (Notion may name this a little differently. The place of this setting is not confirmed.) The app cannot fetch a new key by itself, so automatic rotation would stop the sync.

---

## Part 2 · Share only the Backlog database with the connection

13. In Notion, open the **Backlog** database as a full page.
14. Click the **•••** at the top right of the page.
15. Scroll to **Add connections**.
16. Search for your connection by its name, and select it.
17. Check that no other page is shared with the connection. Do not share it with the whole workspace.

---

## Part 3 · Enter the key in the app

18. On the phone, open **Daily Backlog**.
19. Open **Settings**.
20. Tap **Connect Notion**.
21. Tap the field **Notion access key**. This is the API token from Part 1.
22. Paste the key from your password manager. The key shows as dots. This is normal.
23. Tap **Connect**. Wait for the next screen.
24. If you see **Pick your Backlog database**, tap **Backlog**.
25. If you see two buttons called **Backlog (1 of 2)** and **Backlog (2 of 2)**, stop. Do not pick one at random. Read Part 5, the row about two databases with one name.
26. Read the line at the top. It must say **Connected, 16 tasks**, with your own number. The number is the number of tasks in that database.
27. Tap **Close**.

The app never shows the key again. To change it, tap **Change key** on the same screen. To stop syncing, tap **Disconnect** (Part 6).

---

## What the first sync does with tasks already on the phone

- Tasks you made in the app before you connected are sent to Notion once, after you connect. Each one becomes one row in Backlog.
- Tasks already in the Backlog database in Notion appear in the app.
- Connecting deletes nothing, on the phone or in Notion.
- A task stays on the phone even if you disconnect later.

---

## What to check afterwards

28. Open **Today** and **Backlog**. Your Notion tasks are there, in ranked order.
29. Check a task that Claude added in chat. It shows **Added from chat** while it is still in Backlog.
30. In the app, tap a task's tick to mark it done.
31. Open Notion, and open the Backlog database. The same task has its **Done** box ticked. (Notion may name this a little differently)
32. Open **Settings**. The Notion row shows **Synced**, with a recent time.

If a check fails, go to Part 5 and look for the message on the screen.

---

## Part 4 · Check the skill copy in Claude

The skill is in your Claude account. It has your database ID in it already. Only check it here. Do not change the skill in the project folder.

33. Open Claude. Open the Backlog skill in your account. (Claude may name this a little differently)
34. Check that the skill does not say `REPLACE_DURING_SETUP`. If it does not, go to step 36.
35. Only if it still says `REPLACE_DURING_SETUP`: open the Backlog database in Notion as a full page. Look at the address in the browser bar. Copy the long string of 32 letters and digits that comes after your workspace name and before the `?` mark. (Notion may name this a little differently) Put it in place of `REPLACE_DURING_SETUP`, in your installed copy only.
36. In Claude, check that the Notion connector is on. (Claude may name this a little differently)
37. In a new chat, say: "What's on my list?" Claude should list your Backlog tasks. If it says it cannot find the database, check steps 13 to 17 and step 35.

**Never type the Notion key into Claude.** Claude does not need it. The key goes only into the app.

---

## Part 5 · Messages and what to do

**On the Connect Notion screen:**

| What the screen says | What to do |
|---|---|
| "That key didn't work. Copy it from Notion again and paste it here." | Copy the API token again (step 9) and paste it. If it still fails, make a new connection (Part 1) and share Backlog with it (Part 2). |
| "This key can't see “Backlog”, so it isn't saved yet. In Notion, let the key use it, then tap Change key." | Do Part 2 for this connection. Then tap **Change key** and paste the key again. The name in quotes can be another database. |
| "No database found. In Notion, check that your Backlog database exists and the key can use it. Then try again." | Check that Backlog is not in Notion's trash, and that Part 2 is done. Then tap **Connect** again. |
| "The app can't open that database. In Notion, check that it exists and the key can use it. Then try again." | Same as above. |
| "The “Day” column in Notion is missing, renamed or changed. Put it back as it was, then try again." (the name in quotes can be another column) | Open Backlog in Notion. Put the column back with its name and type from Part 7. Then tap the database again. If the list has gone, tap **Change key**, paste the key, tap **Connect**, then tap the database. |
| "More than one database is called “Backlog”. If you can't tell them apart, rename one in Notion, then connect again." | Rename the one that is not your task list, in Notion. Do not delete it. Then connect again. |
| "No internet. Connect to the internet, then try again." | Connect to Wi-Fi or mobile data. Then tap **Connect** again. |
| "Notion is busy. Wait a minute, then try again." | Wait a minute. Then tap **Connect** again. |
| "That didn't work. Try again." | Tap **Connect** again. If it happens again, write down the words and tell the project's developer. |

**On the Settings screen, in the Notion row:**

| What the screen says | What to do |
|---|---|
| "Notion won't let the app in. Check the key in Settings." | Open **Connect Notion**. Paste a key that can see Backlog (Parts 1 and 2). Your tasks stay on the phone. This is also what the app shows when the API token has expired (Part 1, step 11). |
| "Couldn't get the latest from Notion. Your tasks are saved on this phone. Tap Sync now to try again." | Tap **Sync now**. |
| "The “Day” column in Notion is missing, renamed or changed. Put it back as it was, then tap Sync now." | Fix the column (Part 7). Then tap **Sync now**. |
| "Notion is busy. Your changes are saved on this phone. Trying again after" and a time | Wait. Nothing to do. |
| "N changes couldn't be sent. Tap Sync now to try again." | Tap **Sync now**. |
| "Offline." and "N changes waiting" | Connect to the internet. The changes are sent later, in order. |
| "Notion returned no tasks. Remove the N tasks on this phone?" with **Keep** and **Remove** | Tap **Keep** if you did not empty Backlog on purpose. Tap **Remove** only if you know those tasks were deleted on purpose. Nothing is removed until you choose. While this question is open, **Today** shows a small line, **Notion returned no tasks. Answer in Backlog.** Tap it to open **Backlog**. |

**Questions the app asks:**

| Question | What to do |
|---|---|
| "Disconnect from Notion?" | **Cancel** keeps the connection. **Disconnect** keeps your tasks on the phone and forgets the key. |
| "Use a different database?" | Read Part 6 first. Tap **Switch** only when you are ready. |
| "Can't open your old database" | Tap **Cancel** if you are not sure. Tap **Keep and send** only when you want the tasks on the phone sent to the new database. |

---

## Part 6 · Change the database or the key

**Before you switch to another database, do not delete the old one.** When you switch, the tasks from the old database leave the phone. Tasks that exist only on the phone go to the new database. If the old database can't be opened, the app asks again first. Nothing is deleted in Notion. The old database is also where the app sends changes that are not sent yet.

**The app does not keep the key.** When you change the database or the key, paste the key again. Take it from your **password manager**. If it is not there, copy it again from Notion: open the connection's **Configuration** tab, find **API token**, click **Show**, and copy it (Part 1, steps 8 and 9). The new database must also be shared with the connection (Part 2).

**To change the database:**

1. Tap **Sync now** in **Settings**. Wait until it says **Synced**.
2. In **Settings**, under the Notion row, tap **Change connection**. The screen shows **Connected, N tasks**, with the buttons **Change database**, **Change key** and **Disconnect**.
3. Tap **Change database**. The field **Notion access key** shows again, empty. This is normal.
4. Paste the key. Tap **Connect**.
5. Under **Pick your Backlog database**, tap the database you want. If two buttons are called **Backlog (1 of 2)** and **Backlog (2 of 2)**, stop. Read Part 5 first.
6. If it is the database in use, the app connects at once. If it is another one, the question **Use a different database?** shows, with **Cancel** and **Switch**. Read it. Tap **Switch** only when you are ready. **Cancel** keeps the old database.
7. Check **Connected, N tasks** again.
8. Do not delete the old database in Notion. Keep it until you have checked the new one.

**Messages in this part:**

- If the screen says changes are waiting to be sent, the app does not ask. Tap **Close**, then tap **Sync now** in **Settings**. Then start again at step 2.
- If the app refuses the new database because a column is missing or renamed, nothing has changed. The message names the column, such as “Day”. Put the column back (Part 7). Then tap the database again.

**To disconnect:** in **Settings**, under the Notion row, tap **Change connection**. Then tap **Disconnect**, then tap **Disconnect** in the question. Your tasks stay on the phone and in Notion. The app stops syncing and forgets the key.

**To change only the key:**

1. In **Settings**, under the Notion row, tap **Change connection**.
2. Tap **Change key**. The field **Notion access key** shows, empty.
3. Paste the new key. Tap **Connect**.
4. The app goes on with the same database by itself. Check **Connected, N tasks**. Tap **Close**.
5. If the screen says **This key can't see “Backlog”, so it isn't saved yet**, the key is not saved. Do Part 2 for this connection. Then tap **Change key**, and paste the key again.

---

## Part 7 · The columns in Backlog

Backlog must have these 12 columns, with these types. Do not rename them. The app looks for these names.

| Column | Type |
|---|---|
| Name | Title |
| Day | Date |
| Deadline | Date |
| Done | Checkbox |
| Done on | Date |
| Notes | Text |
| Source | Select (Chat, App, Notion) |
| Plain labels | Checkbox |
| Done label | Text |
| Snooze label | Text |
| Tomorrow label | Text |
| Pick label | Text |

If a column was renamed or deleted, put it back with the same name and type. Then tap **Connect** or **Sync now** in the app.
