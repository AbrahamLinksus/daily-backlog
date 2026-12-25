# DESIGN — backlog-app

Working reference: `docs/design/prototype.html`. Behaviour: `docs/SPEC.md`. If they disagree, SPEC wins.
The prototype uses sample data and a fixed date, Thursday 24 December 2026, 2:10 PM.

## The idea
A dark, quiet app with one character that reacts to the day. The character and the orange accent are the only colour.

## Colour
| Token | Value | Used for |
|---|---|---|
| `page` | `#0A0A0A` | Screen background, small header |
| `bg` | `#141414` | Text on orange, input fields |
| `card` | `#1F1F1F` | Lists, sheets, tab bar |
| `line` | `#333333` | Plain divider lines |
| `control` | `#757575` | Outlines of buttons, fields and day choices, and a switched-off switch |
| `edge` | `#3A3A3A` | Border of the raised list card, panel borders on wide screens |
| `text` | `#FFFFFF` | Main text |
| `muted` | `#ADADAD` | Secondary text |
| `accent` | `#D97757` | Buttons, ticks, links, the selected item |
| `danger` | `#FF6B6B` | Delete and errors only |

Grays are neutral, with no blue or purple tint. The app is always dark.

## Type
- **Bricolage Grotesque** 800 for headings and the character's line. **Figtree** 500 / 600 / 700 for everything else.
- Screen title 34–42, sheet title and character line 26, day names 19, body and tasks 16, small 13, plain action under a pun 12.
- Task titles wrap and are never cut off.
- Due dates sit under the title in `muted`, or `accent` when due within 2 days or overdue. In Today's list, where the character can stand behind the words, names, times and other small text are `text`, done titles too. Due text in `accent` stays `accent` there, on a small patch of solid `card`.

## Shape and spacing
- **Raised list:** Today, Backlog and Week each show one `card` centred on the black `page`, with 26 radius on all corners, a 1 px `edge` border and shadow `0 12px 32px rgba(0,0,0,.55)`. Side margin 20 on phones, growing with the width; 16 above the tab bar.
- Buttons and fields: 14 radius, 52 high. Sheets: 26 radius on the top corners.
- The tab bar spans the full width, with its content lined up with the list.
- Every touch target is at least 44 high. Tick circles are 26 inside a 48 touch area.

## Buttons
- **Primary:** orange with `bg` text. One per screen or sheet.
- **Pun button:** the pun in bold, the plain action in small text under it. Notifications show the pun only, which is why SPEC F-7 requires "1h" and "tomorrow" in those labels.
- **Backlog rows:** four outlined pun buttons in a 2 × 2 grid under the title: done, remind me in 1h, tomorrow, pick a day.
- **Pack choice:** an outlined row with three small pictures and the name; the selected one has an `accent` outline and light orange fill.
- **Outline:** secondary choices. **Pill:** actions inside a row.
- Delete is plain text or red, and never a pun.

## Motion
| Moment | Animation | Time |
|---|---|---|
| Press any button | Shrinks to 95% with a ripple from the finger | 180 / 500 ms |
| Tick a task | Circle pops, tick draws, line crosses the title, light vibration, pun appears | 220–320 ms |
| Add a task | Row slides in from the left | 350 ms |
| Change tab | Content rises, orange underline grows | 220 ms |
| Open a sheet | Slides up, background dims | 280 ms |
| Press + | The plus turns 90° | 250 ms |
| Reminder or message | Slides in | 280 ms |

| Scroll Today (any character) | Slides whole into the bottom right of the black background. The card in front fades to 65% solid, `rgba(31,31,31,0.65)`, in a soft oval around it. Small header fades in | Follows the finger |
| Scroll Today (The Crew also) | Eyes look toward the tasks, leans up to 7° with speed, blinks when scrolling stops | Follows the finger |

With reduced motion on, all of these are instant and the character stays still. The list also stays solid.

## Layout
| Width | Layout |
|---|---|
| Up to 599 px | One column, list card with 20 px of black on each side, tab bar at the bottom, sheets from the bottom |
| 600–1199 px | One column. List card centred, 600 px wide at most, black on both sides. Sheets become centred windows |
| 1200 px and up | Today (wider), Backlog and Week side by side, each scrolling on its own, + in the corner, no tabs |

The day grid goes from 4 to 3 columns below 350 px.

## Widget
Reference: `docs/design/widgets.html`. The walk (4 × 2, default) and the full list (4 × 4).
- Background `bg`, 26 radius or the phone's own widget radius. Progress in `accent` on `line`.
- The walk: the character is about half the widget's height, with the finished part of the path in `accent`. No buttons.
- Tap areas at least 44 high. Uses the app's fonts if the widget library allows it, otherwise the system font.

## Words
- Name the day: "Schedule for Monday", not "Schedule".
- Errors say what is wrong and what to do. No exclamation marks, no emoji.
- The character is dry and kind. It never shames.
