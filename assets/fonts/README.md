# Fonts

The four `.ttf` files are in `modules/backlog-native/android/src/main/assets/fonts/`. Android finds
each by its file name; the names are listed in `src/ui/theme/fonts.ts`.

| File | Family | Axis values |
|---|---|---|
| `BricolageGrotesque-ExtraBold.ttf` | Bricolage Grotesque | `opsz` 26, `wdth` 100, `wght` 800 |
| `Figtree-Medium.ttf` | Figtree | `wght` 500 |
| `Figtree-SemiBold.ttf` | Figtree | `wght` 600 |
| `Figtree-Bold.ttf` | Figtree | `wght` 700 |

**Source:** the variable fonts in the `google/fonts` repository, folders `ofl/bricolagegrotesque`
and `ofl/figtree`. Each file is a static instance cut with the fontTools instancer, with its name
and weight entries set to match.

**Licence:** SIL Open Font License 1.1. The full texts, with the copyright notices, are
`OFL-BricolageGrotesque.txt` and `OFL-Figtree.txt` in this folder.
