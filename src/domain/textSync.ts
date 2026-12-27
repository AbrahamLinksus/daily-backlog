/**
 * Words of the Notion connection: the sync state, Connect Notion, changing database and
 * disconnecting. Beside text.ts, which has no room left under the 300 lines of a file. The mark on
 * a task added from chat is `taskMetaText.fromChat` there. No words here take a key, an ID or a
 * status code.
 */
const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

const countOf = (count: number, one: string): string => `${count} ${count === 1 ? one : `${one}s`}`;

const NOTHING_WAITING = 'Nothing is waiting to be sent.';

const waiting = (count: number): string => `${countOf(count, 'change')} waiting`;

/** How long ago `at` was. A moment ahead of the phone's clock reads as just now. */
function agoText(at: number, now: number): string {
  const passed = now - at;
  if (passed < MINUTE_MS) return 'just now';
  if (passed < HOUR_MS) return `${countOf(Math.floor(passed / MINUTE_MS), 'minute')} ago`;
  if (passed < DAY_MS) return `${countOf(Math.floor(passed / HOUR_MS), 'hour')} ago`;
  return `${countOf(Math.floor(passed / DAY_MS), 'day')} ago`;
}

const missingColumn = (name: string): string =>
  `The “${name}” column in Notion is missing, renamed or changed. Put it back as it was`;

/** The Notion row of Settings, and what each state of a sync says (LLD §5.1, §5.3 D). */
export const syncText = {
  name: 'Notion',
  syncNow: 'Sync now',
  syncing: 'Syncing',
  /** The toast after Sync now worked. */
  done: 'Synced with Notion',
  notConnected: 'Not connected. Your tasks are saved on this phone.',
  synced: (at: number, now: number) => `Synced ${agoText(at, now)}`,
  offline: (changes: number) =>
    changes === 0 ? `Offline. ${NOTHING_WAITING}` : `Offline. ${waiting(changes)}.`,
  /** While the changes waiting are not counted yet. */
  offlineUncounted: 'Offline.',
  /** Online, with changes not sent yet. */
  waiting: (changes: number) =>
    `Saved on this phone. ${changes === 0 ? NOTHING_WAITING : `${waiting(changes)} to be sent.`}`,
  /** Online, but reading from Notion still failed after its retries. */
  readFailed:
    "Couldn't get the latest from Notion. Your tasks are saved on this phone. Tap Sync now to try again.",
  noAccess: "Notion won't let the app in. Check the key in Settings.",
  missingColumn: (name: string) => `${missingColumn(name)}, then tap Sync now.`,
  /** `time` is the earliest next try, already as `clockText` writes it. */
  busy: (time: string) =>
    `Notion is busy. Your changes are saved on this phone. Trying again after ${time}.`,
  notSent: (changes: number) =>
    `${countOf(changes, 'change')} couldn't be sent. Tap Sync now to try again.`,
};

/** Asked when Notion returns no rows while the phone has some (LLD §5.3 C). */
export const emptyNotionText = {
  question: (count: number) =>
    `Notion returned no tasks. Remove the ${count === 1 ? 'task' : count} on this phone?`,
  keep: 'Keep',
  remove: 'Remove',
  /** After Remove, when Notion could not be read again: the question stays. */
  notRemoved: 'Nothing was removed. Try again.',
  /** The line on Today while the question is open; it answers nothing itself (D-94). */
  onToday: 'Notion returned no tasks. Answer in Backlog.',
};

/** The Connect Notion sheet (LLD §5.5). */
export const connectText = {
  heading: 'Connect Notion',
  keyField: 'Notion access key',
  keyHint: 'Copy the key from Notion and paste it here.',
  connect: 'Connect',
  /** The way to the sheet once connected: a new key, or another database. */
  changeConnection: 'Change connection',
  connecting: 'Connecting',
  pickDatabase: 'Pick your Backlog database',
  connected: (count: number) => `Connected, ${countOf(count, 'task')}`,
  wrongKey: "That key didn't work. Copy it from Notion again and paste it here.",
  noDatabases:
    'No database found. In Notion, check that your Backlog database exists and the key can use it. Then try again.',
  noAccess:
    "The app can't open that database. In Notion, check that it exists and the key can use it. Then try again.",
  missingColumn: (name: string) => `${missingColumn(name)}, then try again.`,
  oldMissingColumn: (name: string) =>
    `In your old database: ${missingColumn(name)}, then try again.`,
  offline: 'No internet. Connect to the internet, then try again.',
  busy: 'Notion is busy. Wait a minute, then try again.',
  failed: "That didn't work. Try again.",
};

const OLD_GONE =
  'It may be deleted, or the app may no longer be allowed to see it. All the tasks on this phone, done ones too, are kept and sent to the new database. Nothing is deleted in Notion, so a task can end up in both databases.';

function droppedDeletions(count: number): string {
  if (count === 0) return '';
  const dropped = count === 1 ? 'deletion not sent yet is' : 'deletions not sent yet are';
  return ` ${count} ${dropped} dropped.`;
}

const SWITCH_BODY =
  "The tasks from your old database leave this phone. Tasks that are only on this phone are sent to the new one. If the old database can't be opened, the app asks again first. Nothing is deleted in Notion.";

/** Choosing a database other than the one in use (LLD §5.5). */
export const changeDatabaseText = {
  change: 'Change database',
  /** Refused while changes wait to be sent. */
  unsent: (changes: number) =>
    changes === 0
      ? NOTHING_WAITING
      : `${waiting(changes)} to be sent. Tap Sync now, then change the database.`,
  /** Sync now sends no ordinary change while the question about an empty Notion is open. */
  unsentAsked: (changes: number) =>
    `${waiting(changes)} to be sent. First answer the question about your tasks in Settings, then change the database.`,
  /** Refused after a disconnect: only the database used before can take the changes. */
  unsentDisconnected: (changes: number) =>
    changes === 0
      ? NOTHING_WAITING
      : `${waiting(changes)} for your old database. Pick that one first so ${changes === 1 ? 'it' : 'they'} can be sent, then change the database.`,
  title: 'Use a different database?',
  body: SWITCH_BODY,
  /** While changes wait and only trying can tell whether the old database still opens. */
  bodyWaiting: (changes: number) =>
    `${waiting(changes)}. If your old database still opens, ${changes === 1 ? 'it has' : 'they have'} to be sent there before you can switch. ${SWITCH_BODY}`,
  confirm: 'Switch',
  /** Asked when the database in use cannot be opened (D-92). Nothing changes before the yes. */
  oldGoneTitle: "Can't open your old database",
  oldGoneBody: (deletions: number) => `${OLD_GONE}${droppedDeletions(deletions)}`,
  oldGoneConfirm: 'Keep and send',
};

const DISCONNECT_STAYS = 'Your tasks stay on this phone and in Notion, but stop syncing.';
const KEY_FORGOTTEN = 'The app forgets your Notion key.';

/** What the disconnect question says about changes not sent yet, and how to send them first. */
function unsentAtDisconnect(changes: number): string {
  if (changes === 0) return '';
  const [stays, them] = changes === 1 ? ['It stays', 'it'] : ['They stay', 'them'];
  return ` ${countOf(changes, 'change')} not sent yet won't reach Notion. ${stays} only on this phone. To send ${them} first, tap Cancel, then Sync now.`;
}

export const disconnectText = {
  action: 'Disconnect',
  title: 'Disconnect from Notion?',
  body: (unsent: number) => `${DISCONNECT_STAYS}${unsentAtDisconnect(unsent)} ${KEY_FORGOTTEN}`,
  confirm: 'Disconnect',
  done: 'Disconnected. Your tasks are still on this phone.',
};

/** What only the Connect Notion sheet needs beside the words above. */
export const connectScreenText = {
  loading: 'Loading',
  changeKey: 'Change key',
  /** Two or more databases with one name look the same. */
  sameName: (name: string) =>
    `More than one database is called “${name}”. If you can't tell them apart, rename one in Notion, then connect again.`,
  nth: (name: string, place: number, count: number) => `${name} (${place} of ${count})`,
  oldRefused:
    "Notion won't let the app in with the saved key, so your old database can't be read. Tap Change key and paste one that can open it, or tap Disconnect, then connect again.",
  oldBack: 'Your old database can be opened again. Pick the database once more.',
  keyCannotSee: (name: string) =>
    `This key can't see “${name}”, so it isn't saved yet. In Notion, let the key use it, then tap Change key.`,
  unsentRefused: (changes: number) =>
    `Notion won't let the app in with the saved key, so ${countOf(changes, 'change')} can't be sent. Pick your old database to save the new key, or tap Disconnect.`,
  disconnectRefused: (changes: number) =>
    `${DISCONNECT_STAYS} ${countOf(changes, 'change')} not sent yet won't reach Notion, which refuses the saved key. To send ${changes === 1 ? 'it' : 'them'} first, tap Cancel, then Change key. ${KEY_FORGOTTEN}`,
};
