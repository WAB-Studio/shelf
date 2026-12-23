# TimeLog — design guide

Governs `apps/timelog` alone. The screens and what they hold are in `docs/timelog/SPEC.md` (RT-29, RT-30, RT-33, RT-35,
RT-41); this file is how they look. Tokens live in `app/theme.css`, primitives in `components/ui`.

## Direction

The Nexus look (the desktop app's boards «TimeLogDay» and «TimeLogWeek»): a neutral warm-grey ground, raised panels with
a hairline border and no shadow, and the rooster's wheat as the one accent. The screen says how much and where, and
judges nothing.

- **No goal, no target, no colour for too much.** Ranking is by length alone. Classes describe where the time went,
  never grade it: their tones are muted members of one family, so no class shouts.
- **A colour is never the only word.** Every class is written wherever its colour shows («Por clase», row names).
- **Light and dark** follow the system until the person picks one (RT-39); both faces are one design.

## Tokens (`app/theme.css`)

Each token is `light-dark(light, dark)`; `data-theme` on `<html>` forces one face.

| Token | Light | Dark | Use |
|---|---|---|---|
| `--tl-bg` | `#f8f7f4` | `#161513` | ground |
| `--tl-raised` | `#ffffff` | `#1f1e1b` | header, every panel and card |
| `--tl-track` | `#e9e6df` | `#2b2925` | a bar's track, a panel's border, the line between rows |
| `--tl-edge` | `#d6d2c9` | `#3a3833` | border of a quiet button or an input |
| `--tl-text` / `--tl-muted` | `#24211c` / `#6b665c` | `#eceae5` / `#a39f96` | text, meta |
| `--tl-nav` | `#45413a` | `#cfccc5` | a section not current |
| `--tl-accent` / `--tl-accent-ink` | `#e3c590` / `#1b1a18` | same | wheat: current section, primary button |
| `--tl-link` | `#8a5a1c` | `#e3c590` | links, «y N más» |
| `--tl-bar` | `#a8884a` | `#c8b48e` | a bar with no class: a day of the week, a project |
| `--tl-tone-<class>` | | | one per class of RT-32, plus `claude`, `claude-web`, `claude-app` |
| `--tl-danger`, `--tl-danger-text` | `#b3261e` | `#d9796b`, `#e48a7c` | the confirmed revoke alone |

Class tones clear 3:1 on raised as graphics in both faces.

## Type

- Sans: Inter (`--font-sans`), 15 for rows, 13 for meta. Display: Space Grotesk (`--font-display`) for titles (28, 32
  from 720), section titles (18), figures (24; the first 30, 36 from 900) and every duration, with tabular figures.
  Mono: JetBrains Mono for keys and commands alone.
- Fonts are local (`app/fonts`), nothing is downloaded at run time.

## Layout

- **Header**, 64 tall on raised with a track border: the rooster logo (28) and «TimeLog», the section pills («Hoy»,
  «Semana», «Llaves», «Nexus»; 34 tall, radius 10, the current one wheat), then the theme and language switches at the
  right. Under 720 the pills move to a fixed bar at the foot.
- **Content** runs to 1100, 16 gutters on the phone, 48 from 720.
- **Top line:** ‹ and › as 38 square steps (radius 12, edge border) around the title, the meta («Hoy», «Actualizado hace…») at the right.
- **Four figures** side by side from 900 (48 apart), two a row below; label muted, figure in the display face.
- **Class bar:** 14 tall, one part per class (radius 3, 2 apart), no legend; «Por clase» is a panel of rows: an 8 swatch,
  the name, its share, its time.
- **Columns** from 900: 1.35fr and 1fr, 24 apart (RT-41). A section is a panel: raised, radius 20, a 1px track border,
  a title in the display face with its total muted at the right.
- **Bars** are 6 tall on a track, fully rounded; a list is measured against its longest row, a child (a window, a page,
  a session) against its parent. Rows that open use the native disclosure: a › at the row's start that turns when open,
  the detail indented under a 2px track rail.
- **«Semana»'s days:** one panel; a row each on the phone, seven standing bars (36 wide, 190 tall) from 900, a day not
  reached dashed and dimmed.
- **Form screens** («Llaves», «Exportar», «Entrar»): one raised card, radius 20, 760 wide at most. Keys and commands sit
  in a code row on the ground colour with «Copiar» on the same row.
- **Buttons and inputs** are 44 tall, radius 12; the primary is wheat; «Revocar» is red text, «Sí, revocar» solid red.

## States

- Loading: shapes in the track colour that breathe, shown only after 200 ms (RNT-06); still with reduced motion.
- Empty: a sentence that says why the day reads nothing and what to do (install Nexus and turn TimeLog on), never a flat
  zero. Zero is «0 min», never «< 1 min».
- Every cut text carries a `title`; a window or page title wraps to two lines.

## Brand

The rooster in wheat (`app/icon.svg`, `public/timelog.svg`, `apple-icon`, `favicon.ico`, `opengraph-image`). Each page
titles itself («Hoy», «Jueves 19 nov», «16 – 22 nov», «Llaves»).
