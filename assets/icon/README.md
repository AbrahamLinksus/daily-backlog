# App icon

An original design made for this project: a snail with sleepy stalk eyes looking over a card with
one ticked task. It is not based on an existing character, brand or app icon.

| File | Layer |
|---|---|
| `foreground.svg`, `foreground.png` | Adaptive icon foreground, transparent ground |
| `background.svg`, `background.png` | Plain `#1F1F1F` |
| `monochrome.svg`, `monochrome.png` | One colour, for themed icons |

The canvas is 108 by 108 units (Android's 108 dp). Everything drawn lies inside the central
circle 66 units across, which no launcher mask cuts.

The matching notification icon is the Android vector `ic_notification.xml` in the native module's
`res/drawable/`.

## Making the PNGs

The SVG files are the source. Each PNG is its SVG rendered at 1024 by 1024 px by a headless
Chromium browser (Microsoft Edge was used), saved as 8-bit RGBA. For each layer, from this folder:

    msedge --headless=new --hide-scrollbars --force-device-scale-factor=1
      --window-size=1100,1200 --default-background-color=00000000
      --screenshot=<full path>/<layer>.png <file URL of <layer>.svg>

(one command, wrapped here). Then crop the screenshot to its top left 1024 by 1024 px with any
image editor. The window is larger than the picture so that nothing is clipped.

`tests/app/appIcon.test.ts` checks the sizes, the transparency and the safe circle.
