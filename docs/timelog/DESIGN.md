# TimeLog — design guide

Governs `apps/timelog` alone. «Tablero (2026-11-19)», then «Escritorio (2026-11-19)», are the newest words on the desktop and «Menos (2026-11-19)» under 1100; older sections carry a note of what it replaced. No pattern crosses over from HomeFund or WordBook because it
exists next door.

Written 2026-10-28 for P5. The user has not seen it drawn yet: the first screen built is the first
look, and these words change with what they say.

## Tablero (2026-11-19)

Decided by the user among three drawn variants: «A es el mejor» (RT-35). It wins over «Escritorio» and «Menos» where they
disagree.

- **Four figures** open «Hoy», a day and «Semana»: raised cards, radius 16, the label muted 14, the figure in the display face
  (32 on the desktop, 26 on the phone), a muted line under it. «Clase principal» and «Claude Code» draw their figure in their
  colour.
- **The class bar** is 10 tall with no legend; «Por clase» is a panel in the middle column: a swatch, the name, its share
  muted, its time.
- **Three columns** from 1100: 1.5fr Apps, 1fr «Por clase», 1fr Sitios, Proyectos, Claude; 16 apart.
- **Bars are 6 tall.** Durations are the sans, weight 600, tabular figures; mono is gone from the screens.
- **Sidebar.** The ground colour with a track border; a section is a 40-tall row, muted; the current one raised with a 3px
  cyan edge at its left.
- **Top line.** ‹ title › at the left, «Actualizado hace…» at the right.

## Escritorio (2026-11-19)

Decided by the user: «la UI es para mobile, no me importa mobile, debemos hacer un buen diseño para desktop y luego adaptamos
mobile» (RT-34). The desktop is drawn first; from 1100 it wins over «Menos» on width. Under 1100 «Menos» holds as written.

- **Sidebar.** 232 wide, raised ground, a 1px track border at its right, sticky at full height: the logo and «TimeLog», then
  «Hoy», «Semana», «Llaves» stacked as pills aligned left, the language switch at its foot.
- **Width.** The screen beside the sidebar runs to 1440, 48 from the right edge. «Llaves» and «Exportar» keep 760 at the left.
- **Top line.** The title at the left (34), the total under it in mono (18, muted), «Actualizado hace…» under that; ‹ and ›
  together at the right, an empty place kept where one is missing.
- **Two columns** (3fr and 2fr, 32 apart) under the class bar: Apps in the wide one; Sitios, Proyectos and «Claude» in the
  narrow one. A section in a column is a raised panel, radius 16, 20/24 inside. «Claude» is a titled section like the others; its
  line drops the «Claude:» it no longer needs.
- **«Semana».** The seven days stand side by side: a 160-tall bar each against the week's longest day, the day's name and its
  figure under it; a day not reached is dimmed and reads «—». On the phone they stay rows.

## Menos (2026-11-19)

Decided by the user: «el diseño es muy malo», then «sí» to this redesign (RT-29 to RT-33). It supersedes every part of this
guide it names below; each older section carries a note saying what it no longer says. Where this section and an older one
disagree, this one wins. Why: a critic found that on «Hoy» a person could not tell in five seconds where the day went (the
app list started below the first screen at 1440x900 and at 390, Claude appeared four times, the brand block was half a screen
of nothing, the week's figures floored and did not add up).

- **One column, 760 wide at most**, on every screen, under one header with the same three pills («Hoy», «Semana», «Llaves»)
  and the language switch. No mosaic, no cards, no brand block: sections are a title in the display face (22) with a total at the
  right, rows separated by space. Dark stays the primary face; the tokens, the type and the class colours of RT-32 stay.
- **Top line.** «Jueves 19 nov · 5 h 12 min en la computadora» in the display face (22, 28 from 720) with the total muted, ‹
  and › as 44 round buttons either side («Día anterior» / «Día siguiente»; «Semana anterior» / «Semana siguiente»). Where there is
  no neighbour the place stays empty so the title never moves. Under it, small: a «Hoy» link when the day is not today,
  «Actualizado hace…» on today, the devices when more than one uploaded. «Semana» uses the same control, with «Esta semana» in the
  place of «Hoy».
- **Order on «Hoy».** The one stacked bar by class with its legend as a wrapping line (name and time written, longest first),
  Apps (eight rows and «y N apps más · X»), Sitios, Proyectos, and one Claude line that opens Claude Code's sessions. On a
  phone the first app's bar ends near 490 of 844; on a desktop near 380 of 900.
- **Claude is a line, not a card.** «Claude: 26 min en pantalla · Claude Code trabajó 1 h 7 min». claude.ai is a site in Sitios.
  A Claude Code that never sent says so once, in a sentence under the line. «% del día» is gone.
- **The ›.** It sits at the row's start, centred on the row, in a 24-wide hit area; the whole row is the target. Rows of one list
  that do not open keep its width, so every name of a list starts in one place.
- **«Semana».** Seven rows, each a link to its day: «Lun 16», its full figure («9 h 52 min») and a bar against the week's longest
  day; a day not reached is dimmed and reads «—». Each day floors to whole minutes, as its own screen does, and the total is the
  sum of those minutes: the figures always add up. Then the class bar, Apps (an app opens onto its days as small bars), Sitios,
  Proyectos, the Claude line, and «Exportar esta semana» at the foot.
- **«Llaves» and «Exportar» say less.** «Llaves»: the key name and «Crear llave», the new key once, the keys, one sentence on the
  installer, then «Conectar Claude» collapsed (one sentence; the command with its «Copiar» on the same row). «Exportar»: one
  sentence, the dates, the shortcuts, and «Qué trae el archivo» collapsed.
- **Names.** An app reads as people say it: a `-Win64-Shipping` suffix is dropped, `VALORANT` is «Valorant», `javaw` is «Minecraft».

Gone: the day line («Claude Code durante el día»), the week's heatmap and its legend, the day strip, the brand block and its
two cards, the Claude card, the seven vertical day columns, the mosaic.

## The direction: Reloj de arena

> «One bar per app… no legend» is superseded by «Menos» in one word: the class bar of the day carries a legend (name and time) because a colour is never the only word for a class.

Sand that fell. The screen says how much and where, and judges nothing.

- **No goal, no target, no colour for too much.** An hour on a game and an hour on an editor are
  drawn the same length. Ranking is by length alone. Since 2026-10-31 a class (Programar, IA, Reuniones y trabajo,
  Mensajes, Juegos, Videos y redes, Compras y pagos, Estudio, Sistema, Otras) colours the bar: classes describe where the time went, never grade it, and no class is
  louder than another.
- **Dark is the primary face**, as a screen read at the end of a day at the computer. Light is the
  same design inverted.
- **Every duration is set in mono**: `3 h 12 min`, `45 min`, `< 1 min`. A sentence is set in the
  app's sans.
- **One bar per app**, its length the app's share of the longest app that day. The bar is the only
  graphic. No pie, no chart axis, no legend.
- Rows are separated by space, never by a box. No shadow.

## Tokens

- Background `#14120f`, raised `#1d1a16`, text `#efe9df`, muted `#9a9184`, bar `#d9a441` (sand),
  bar track `#2a2620`. Light: background `#f7f3ec`, raised `#efe9df`, text `#1d1a16`, muted
  `#6f675b`, bar `#a8761a`, track `#e4ddd1`.
- Sans: Inter. Mono: JetBrains Mono. Titles: Space Grotesk 700. Sizes 14 (meta), 16 (row), 22 (day total), 36 (title; 44 on the desktop).
- Gutter 16 on the phone, content 720 max on the desktop. A row is 48 tall at least.

## Screens

> Superseded by «Menos» (2026-11-19): the «Hoy», «Semana» and «Llaves» bullets below, and the nav at the foot of the phone is now the same on every screen. «A day with nothing reads —» holds for a day not reached.

- **Hoy**: the date as title; the day's total under it in 22 mono; then one row per app: its name,
  its time on the right in mono, the bar under both. «Sin datos de hoy · última subida <hora>»
  when nothing arrived.
- **Semana**: «Del 26 oct al 1 nov» as title, ‹ › beside it; seven rows Monday to Sunday, each with
  its total and a bar against the week's longest day; under them the week's apps as in «Hoy».
- **Llaves**: under the intro, one line on the Windows installer and «Descargar para Windows ›»; a name field and «Crear llave» on top; the new key shown once in mono with «Copiar»
  and the command line that uses it; then the keys as rows (name, «usada <cuándo>», «Revocar»).
- The nav: «Hoy», «Semana», «Llaves», a bar at the foot on the phone, a row above the title on
  the desktop. A day with nothing reads «—».

## Grafito y señal (2026-10-30)

> Superseded by «Menos»: the brand block (graphite, radius 20, behind the total) and its tokens are no longer used on any screen; the tokens stay in `theme.css`. The palette, the contrast table, pill buttons and the type hold.

Restyle by the recipe the user took from agendaamiga.com, with TimeLog's own colours: a title face
with character, one accent, one highlight used sparingly, one dark brand block, pill buttons,
tabular figures. It replaces the sand tokens above. Why: a computer's time is read off a
screen, so graphite with electric cyan (instrument panel) and Space Grotesk, a technical
grotesque, instead of warm sand and generic Inter titles. Dark stays the primary face.

- Accent: cyan, on the bars, links and primary buttons. Highlight: the same cyan, tinted, behind the
  day total (see round 2 below). Red is for danger alone. Brand block: «Hoy» title and total in a graphite block with
  radius 20, graphite in both faces.
- Primary buttons are pills. Titles are 36/44 bold, tracking -0.02em. Durations stay mono, tabular.

| Token | Dark | Light | Pair | Ratio |
|---|---|---|---|---|
| `--tl-bg` / `--tl-text` | `#0c0e11` / `#eef2f6` | `#f6f8fa` / `#0e1115` | text on ground | 17.18 / 17.78 |
| `--tl-muted` | `#8f9aa8` | `#566170` | on ground | 6.77 / 5.91 |
| `--tl-bar` | `#22d3ee` | `#00687a` | on ground | 10.69 / 6.05 |
| `--tl-bar` | | | on raised (`#151a20` / `#e8edf2`) | ≥ 9.07 / 5.47 |
| `--tl-block` / `--tl-block-text` | `#232c37` / `#f2f6fa` | `#0e1115` / `#f2f6fa` | text on block | 13.01 / 17.43 |
| `--tl-block` | | | block on ground | 1.37 dark (so it carries a border) |
| `--tl-block-edge` | `#5d6b7d` | `#0e1115` | border on ground | 3.56 |
| `--tl-block-muted` | `#b4c0ce` | `#b4c0ce` | on block | 7.65 / 10.25 |
| `--tl-raised-on-block` | `#2f3b49` | `#1f2630` | text on card / muted on card | 10.49 and 6.17 / 14.03 and 8.25 |
| `--tl-bar-on-block` | `#22d3ee` | `#22d3ee` | on block / on card | 7.82 and 6.31 / 10.47 and 8.43 |
| `--tl-mark` / `--tl-mark-edge` | `#234754` / `#22d3ee` | `#113038` / `#22d3ee` | block text on the tint / edge on the tint | 9.21 and 5.53 / 12.86 and 7.73 |
| `--tl-danger` / `--tl-danger-ink` | `#ff4d42` / `#0e1115` | same | ink on the solid red («Sí, revocar») | 5.76 |
| `--tl-danger-text` | `#ff4d42` | `#b3261e` | «Revocar» as text on ground / on raised | 5.88 and 5.32 / 6.14 and 5.55 |

Revised 2026-10-30 after the critic: the «Hoy» block is built around the day total (64/72 mono, signal
red behind it, the date a 14 line, two cards: the top app and the gap to yesterday); «Semana» has a
block with the week total and seven vertical day columns (a day not reached is dashed and dimmed), the
top three apps large and the rest compact; every screen shares a header (logo mark, «TimeLog», sections
as pills); app names read without «.exe», system hosts grouped as «Sistema».

## Round 2 (2026-10-30)

> Superseded by «Menos»: width (the 1200 page, the two-column grid, the sticky block), «The total is not an alarm», «Week figures» (floored, largest unit alone) and «Frente al día anterior». Held: the brand on every surface and the words of «Entrar» and of an empty day.

The second critique, from the screens at 820, 1440 and 1920:

- **Width.** «Hoy», a day and «Semana» open the page to 1200 (`Page wide`). From 1100 a grid
  `minmax(340px, 400px) 1fr`: the brand block sticky on the left (top 24), the bar rows on the right.
  From 720 to 1099 the block sits on top at full width and the rows run in two columns. Below 720
  one column as before. «Llaves» stays one 720 column.
- **The total is not an alarm.** It sat on solid signal red, the colour of «Sí, revocar». It is now cyan at
  16% over the block with a 1px cyan border (`--tl-mark`, `--tl-mark-edge`); red is kept for danger. «Revocar»
  is red text with no fill; «Sí, revocar» is the solid red.
- **Week figures** are 14 and carry their unit («12 h», «45 min»), never «12:59», which reads as a clock;
  the exact time stays in the bar's label. The largest unit alone, floored.
- **«Frente al día anterior»** shows on past days only: an upload carries a day's total, so today so
  far cannot be set against yesterday up to the same hour.
- **Brand on every surface**: `icon.svg`, `icon` (PNG), `favicon.ico`, `apple-icon`, `opengraph-image`, the
  three cyan bars on graphite. Each page titles itself («Hoy», «Martes 27 oct», «Del 26 oct al 1 nov», «Llaves»).
- **Words**: «Entrar» says access is by invitation; an empty day says why it reads 0 and what to do.

## Claude and Internet (2026-10-30)

> Superseded by «Menos»: the «Claude» card, its three bars, the brand block's third card and «Claude por día» on «Semana». «Internet» is «Sitios». Held: a row that opens onto its detail (windows, pages), the sessions named by project (now behind the Claude line), the privacy line, and a source that never arrived saying so in a sentence.

Same system, no new element. In «Hoy» and any day the main column reads Apps, then Claude, then
Internet; the brand block gains a third card, «Claude en total». «Claude» is a line of
`Claude en total` and its time over up to three bars (Claude Code, claude.ai, App de Claude, the last
only when it exists) and one line saying the three are added as they are. «Internet» is the eight
longest hostnames as bars, «y N sitios más», and a line saying only the site is kept. A source that never
arrived says so in a sentence and how to connect it, never a flat zero. «Semana» adds a card
«Claude en la semana» in its block and, under the apps, «Claude por día»: seven bars and «Exportar esta
semana». «Exportar» is a narrow screen like «Llaves»: two dates, a pill and three shortcuts.

Details (2026-10-30, after «rastree todo más detallado»): a row that has a detail opens onto it, the native
disclosure (a `›` before the row that turns when open, the detail indented under a 2px rail, no script). An app
row opens onto its longest window titles as compact bars; a site opens onto its pages, each a compact bar named by
the page title with its address under it in the meta line. «Claude» ends with «Sesiones de Claude Code»: bars
named by project, the span «9:12 a. m. – 10:40 a. m.» under each. The privacy line under «Internet» says only the
person sees it and that the exclusion list never leaves the PC.

## Round 3 (2026-10-31)

> Superseded by «Menos»: P1 (the hourly line), the mosaic, the titles at the right of a card, the day line, the day strip, the «Semana» heatmap and its block, and the phone items about the stacked figures. Held: P2 (the classes and their colours, RT-32), P3 (devices, as a small line), P4 («Exportar» inside «Semana»), «One scale» (a top-level list against its longest row, a child against its parent) and «Actualizado hace…».

The third critique («Creo que podemos mejorar más, ¿no?»), from `private/reportes/timelog-ronda3.md`.

**Decisión del 2026-10-31** (the critic's picks; the user may override any):

- **P1.** The hourly line uses Claude Code sessions alone, the only thing that carries a time of day. No contract
  change; the apps get no «when» (RT-16).
- **P2.** Neutral classes with fixed colours (RT-28, 2026-11-19, replacing the six of 2026-10-31): Programar (cyan),
  IA (emerald), Reuniones y trabajo (violet), Mensajes (blue), Juegos (pink), Videos y redes (lime), Compras y pagos
  (fuchsia), Estudio (red, RT-31, 2026-11-19), Sistema (slate), Otras (sand). Claude keeps its own orange, in three shades for Claude Code, claude.ai and
  the app. The class is always written (legend, row names, cell figures), never colour alone. This replaces «judges
  nothing» as «classes describe, never grade». The browser is no class: its time is split by the day's sites, and its
  row in Apps draws in its sites' main class.
  Contrast, dark: on the ground / on raised / on the block, ink #0c0e11 on it: Programar 10.69/9.68/7.82 (ink 10.69),
  IA 10.05/9.10/7.35, Reuniones 7.10/6.43/5.19, Mensajes 7.60/6.88/5.56, Juegos 7.30/6.60/5.33, Videos y redes
  12.82/11.60/9.37, Compras 7.85/7.11/5.74, Sistema 6.77/6.13/4.95, Otras 8.59/7.78/6.28.
  Estudio, dark: 6.99/6.32/5.11 on the ground / raised / block (ink 6.99); light #b91c1c: 6.08/5.49.
  Light, on the ground / on raised (ink #f6f8fa on it equals the ground figure): 6.05/5.47, 5.88/5.31, 5.51/4.98,
  5.66/5.11, 5.67/5.12, 6.26/5.66, 5.94/5.37, 5.91/5.34, 5.57/5.03, in the same order.
- **P3.** When more than one device uploaded a day, the block names its total as a sum and lists each device's total.
- **P4.** «Exportar» lives inside «Semana» (a link under the heatmap; `/exportar` keeps its address and marks
  «Semana» current): three tabs, «Hoy», «Semana», «Llaves».
- **Nexus link (2026-12-02).** A fourth pill after «Llaves», «Nexus», goes up to the portal (https://shelfhome.vercel.app) in the same tab; it is never current. It sits in the same nav, so it is at the foot on the phone and in the header or sidebar on the desktop.

What changed:

- **Mosaic.** Every app screen opens to 1200 so the header never moves; «Llaves» and «Exportar» keep a 720 column
  inside it. «Hoy» and a day: the brand block on top and wide (total and devices; Claude at a glance; the day by
  class; the top app and the gap to yesterday), then three cards, Apps, Claude, Internet (radius 20, raised ground, no
  shadow: a card is the one box allowed, since a screen at 1440 has to hold three columns). Cards are one column
  below 720, two to 1099 (Apps on a whole row), three from 1100.
- **Titles.** A section is a title in the display face (24) with its total at the right.
- **One scale.** A top-level list is measured against its own longest row; a child (a window, a page, a session, a
  Claude source) against its parent's time. Apps show eight, then «y N apps más · X» opens the rest.
- **Day line.** Claude Code's sessions as labelled segments from 6:00 to 24:00 (from the hour of the first session if
  earlier), on lanes where they overlap, an hour ruler every three hours. On the phone it scrolls and opens on the latest
  session; on a past day at its first session.
- **Class colours.** Every class is a token pair (on the ground, on the block) in `theme.css`, with its contrast.
- **Day strip.** L M M J V S D with the day number, the month named («26 oct – 1 nov»), the day shown filled, days
  with no screen dimmed, ‹ › to the same weekday a week away. It replaces «Día anterior» and «Día siguiente».
- **Semana.** The block holds the total, the seven day columns and Claude's week. Under it one card: a heatmap of
  seven days by the top eight apps, each cell with its figure (level 1 to 4 only tints it), then «y N apps más». It
  replaces the list of apps and the bars of «Claude por día».
- **Phone.** The bottom bar has a border and a shadow and a 16 gutter; the figures of the seven columns break into
  value over unit so two never read as one; first use shows only the connect button; «Actualizado hace…» re-reads
  today every minute and when the tab comes back.

## Critic's pass on the deploy (2026-10-31)

> Superseded by «Menos»: the day line and its colours, the heatmap's first row and legend, the block's Claude bar and «Proyectos» as a card. Held: zero is «0 min», «Hoy» is current on today alone, every «y N más» opens, every cut text carries a `title`, the CSV stops at today.

- Zero is «0 min», never «< 1 min». The day strip dashes and strikes a reached day nothing arrived on. A past day with nothing
  shows its own sentence and no empty Claude and Internet cards. «Hoy» is current on today alone.
- Day line: one colour per project (six tokens, `--tl-project-*`), the label beside a segment too short for it, the ruler on
  the same 12-hour clock as the spans. The Claude desktop app draws in Claude's orange everywhere.
- Every «y N más» (apps, windows, sites, pages) opens. Every cut text carries a `title`.
- The CSV stops at today and ends with `uploaded` (1 or 0), so a day unseen is told from a real zero.
- Decided by the user (the critic's picks): the day line opens on the latest session on Hoy; «Semana»'s heatmap carries a
  first row, Claude on screen, a cell per day (RT-24); every heatmap row writes its class under its name, with a legend
  under the grid; the block's Claude bar carries its legend of names; a window or page title in a detail wraps to two lines.
- «Proyectos» (RT-23): a card after Apps, same bars and the same «y N más · X» opening onto the rest. Each bar is a workspace
  folder named as the editor's window title writes it, with its seconds; the card shows only when a VS Code-family window
  has a folder open. No sentence stands in for an empty one.

## Claude on screen, apart from the agent (2026-11-08)

> Superseded by «Menos»: the lines in the brand block and the Claude card, and «% del día». Held: Claude on screen (claude.ai and the app) is kept apart from Claude Code, which is never added to it, and the CSV columns.

Decided by the user (RT-24). «% del día» counts what was in front of the person: claude.ai and the app, «Claude en
pantalla». Claude Code is the agent working, shown apart: a «Claude Code trabajó N por su cuenta» line in the brand block, its
own row under «Trabajo del agente» in the Claude card, and its own CSV column beside the total and the screen column; it is never added to the percentage.
«Semana» says it under its Claude card the same way. The old note «se suman tal cual» is gone: nothing is added twice.

## Semana grows (2026-11-08)

> Superseded by «Menos» (RT-26 is retired): «Semana» no longer has the mosaic nor the heatmap; Sitios and Proyectos of the week are plain sections.

Decided by the user (RT-26). Under the apps heatmap, «Semana» adds a mosaic of «Proyectos de la semana» and «Internet de la
semana», the same bars and the same «y N más» as the day. On a phone a heatmap cell stacks hours over minutes («4h»/«43»).

## Conectar Claude (2026-11-08)

> Superseded by «Menos» (RT-27 is retired; RT-33): «Conectar Claude» is collapsed, has one sentence and one copy row, and no address block nor «what to ask» line.

Decided by the user (RT-27). In «Llaves», under the key form and before the list: a title, one sentence, two copy blocks
(the address, the Claude Code command) and a line of what to ask. Same copy blocks as the key's; no new element.

The Claude card's figure is the screen time; when only the agent worked it reads «0 min», never «—». Claude Code's row stays once it has ever sent anything, even at zero. A PC that never sent Claude Code says so once, not twice.
