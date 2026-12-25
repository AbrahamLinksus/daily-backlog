/**
 * The built-in word matches, copied from `PUN` in docs/design/prototype.html (a test compares
 * them). Order matters: the first match wins.
 */

/** Title pattern, then the done, snooze, tomorrow and pick-a-day labels. */
export type PunMatch = readonly [RegExp, string, string, string, string];

export const PUN_MATCHES: readonly PunMatch[] = [
  [/dentist|tooth|teeth/i, 'Crowned it', 'Numb it for 1h', 'Brace for tomorrow', 'Fill a slot'],
  [/insurance/i, 'Got it covered', 'Idle for 1h', 'Park it till tomorrow', 'Cover a day'],
  [/landlord|rent\b/i, 'Sent-sational', 'Lease it for 1h', 'Re-lease tomorrow', 'Let a day'],
  [/present|gift|wrap/i, 'That’s a wrap', 'Box it up for 1h', 'Re-gift to tomorrow', 'Tie it down'],
  [
    /chapter|notes|book|read|study/i,
    'Closed that chapter',
    'Bookmark for 1h',
    'Page me tomorrow',
    'Book it in',
  ],
  [/grandma|call|phone mum/i, 'Called it', 'On hold for 1h', 'Ring in tomorrow', 'Dial in a day'],
  [
    /router|wifi/i,
    'Many happy returns',
    'Buffering for 1h',
    'Re-route to tomorrow',
    'Connect a day',
  ],
  [/shoe|run\b/i, 'Found my sole mate', 'Lace up in 1h', 'Run it back tomorrow', 'Step to it'],
  [/bike|brake/i, 'Wheely done', 'Take a 1h brake', 'Re-cycle to tomorrow', 'Gear up'],
  [/electric|bill/i, 'Watt a relief', '1h power nap', 'Recharge tomorrow', 'Plug it in'],
  [
    /expense|tax|money/i,
    'Money well sent',
    'Hold the bill for 1h',
    'Cash in tomorrow',
    'Cash it in',
  ],
  [/gym/i, 'Worked that out', 'Rest set, 1h', 'Weight till tomorrow', 'Work it in'],
  [
    /laptop|photo|back ?up/i,
    'Picture perfect',
    'Sleep mode for 1h',
    'Back up to tomorrow',
    'Save a date',
  ],
  [/phone/i, 'Smart call', 'Airplane mode, 1h', 'Roam to tomorrow', 'Plan the plan'],
  [/light|lamp|bulb/i, 'Light work', 'Dim it for 1h', 'Brighter tomorrow', 'Shed some light'],
  [
    /drawer|desk|tidy|clean|sort/i,
    'Sorted',
    'Shelve it for 1h',
    'Drawer it tomorrow',
    'Slot it in',
  ],
  [
    /cook|ramen|dinner|food/i,
    'Used my noodle',
    'Simmer for 1h',
    'Leftovers tomorrow',
    'Pencil in thyme',
  ],
];
