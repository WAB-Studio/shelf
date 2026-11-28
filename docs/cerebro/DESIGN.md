# Cerebro — design guide

Governs `apps/cerebro` alone. No pattern crosses over from HomeFund, WordBook or TimeLog because it exists next
door. Written 2026-11-28 from the brief; the user has not seen it drawn. The first screen built is the first look,
and these words change with what the user says about it.

## Idea

- **A notebook, not a dashboard.** The screen is the note: wide margins, a reading face, almost no chrome. No cards,
  no figures, no charts.
- **Desktop and phone are drawn apart.** The desktop is three columns; the phone is one screen at a time. Neither is
  the other stretched.
- **Light paper by default**, a dark face that follows the device. Both are drawn; neither is an inversion.

## Brand

- Name «Cerebro», a small mark: two overlapping rounded squares (a note behind a note), in the accent.
- **Accent: moss ink** `#2F6B4F` (5.9:1 on the paper, AA for text and controls). Support: **amber** `#C98A1B`, spent
  only on a pending link (RC-03) and on «Sin guardar». Nothing else is coloured.
- **Paper** `#FBFAF7`, **ink** `#1C1B19`, **muted** `#6B675F`, **rule** `#E6E2D9`. Dark: paper `#161614`, ink `#ECEAE4`,
  muted `#9A968C`, rule `#2C2B28`, accent `#7FC3A0`.
- Radix Themes: `accentColor="grass"` re-tuned to the moss scale in `components/ui/theme`, `grayColor="sand"`,
  `radius="small"`, `scaling="100%"`. The tokens live in that one file.

## Type

- **Reading:** Literata (variable, 400–700), 18 on the desktop, 17 on the phone, line height 1.65, measure 68ch.
- **Interface:** Inter (400, 500, 600), 14; lists and labels 15.
- **Code and the editor:** JetBrains Mono 15.
- Three families, local `woff2`, only the weights above, none preloaded but Literata 400.

## Desktop (from 1100)

Three columns, full height, each scrolling on its own:

1. **Rail, 248 wide.** The mark and «Cerebro»; the search field (`/` focuses it); «Hoy» (today's diary); «Notas»; the
   folders as a tree with their counts, open folder in ink, others muted; «Etiquetas» collapsed; at the foot
   «Papelera», «Conexiones», «Exportar». The rule colour as its right border; no fill.
2. **List, 320 wide.** The open folder's or tag's notes, or the search results: title (Inter 15, 500), under it the
   first line of the body or the search snippet with the match in weight 600 (never highlighted in colour), and
   «hace 3 días» muted at the right of the title. The open note has a 2px accent bar at its left. «Nueva nota» is
   the `+` at the list's head.
3. **Note, the rest, up to 1040.** Breadcrumb (`Equipos / Teclado Womier RD75`) muted at the top, «Editar» and the
   `⋯` menu (Historial, Renombrar, Mover, Mover a la papelera) at its right. The title in Literata 34/600. The body.
   From 1400 the backlinks sit in a **right margin** 260 wide beside the body; under 1400 they sit under it.

## Phone (under 700) and tablet (700–1099)

- **Phone:** one screen at a time. «Notas» (search on top, folders as a row of chips, the list), a note, the editor.
  A bottom bar of three: «Hoy», «Notas», «Buscar». Back returns to the list where it was.
- **Tablet:** the rail folds into a menu button; list and note side by side (320 + the rest).
- No horizontal scroll from 360. A table in a note scrolls inside its own frame.

## The note

- Headings in Literata 600 (26, 21, 18); lists with hanging bullets; tables with rule lines, no zebra; code blocks on
  a rule-coloured ground with the mono face.
- **Links.** A `[[link]]` to a note is accent ink with a thin underline; an external link is ink with an underline
  and a small `↗`. A **pending link** (RC-03) is amber with a dotted underline; touching it opens «Crear "Título"».
- **Tags** are `#etiqueta` in muted Inter 14 under the title, each a link to the tag's list. In the body they keep
  their place in muted ink.
- **Backlinks** (RC-04): heading «Enlazan aquí · 3». Each is the linking note's title and the line holding the link,
  with the link in weight 600. None: «Ninguna nota enlaza aquí todavía.»
- Under the title, muted: «Guardada hace 2 h · desde Claude» (or «desde la web»). A note not saved in 90 days adds
  «· puede estar desactualizada».

## Editing

- «Editar» swaps the body for a mono text field, full height, same measure; «Vista previa» toggles the rendered body
  in place (on the desktop from 1400, side by side). No toolbar: Markdown is typed.
- «Guardar» (Ctrl/⌘+S) and «Cancelar» at the top right; «Sin guardar» in amber beside them while dirty.
- **Conflict** (RC-09): a panel above the field: «Esta nota cambió mientras la editabas — desde Claude, hace 4 min.»
  with the two texts side by side, «Tu versión» and «La de ahora», and three actions: «Quedarme con la mía»,
  «Usar la de ahora», «Copiar la mía y abrir la de ahora». Nothing is lost by any of them: the version replaced goes
  to the history.
- **Secret refused** (RC-26): under the field, at the line: «La línea 12 parece un número de tarjeta. Cerebro no
  guarda tarjetas, contraseñas ni datos bancarios.» The line number is a link that puts the caret there.

## Other screens

- **Hoy:** today's diary note as a note, with one field at its foot, «Agregar al diario…», Enter adds the line.
  Empty day: «Nada todavía hoy.»
- **Historial:** a list of versions (when, from where, size), the chosen one rendered beside, «Restaurar esta».
- **Papelera:** the list with «Restaurar» and «Eliminar para siempre» per row; the second asks, naming the note.
- **Conexiones:** one sentence («Claude lee y escribe tus notas con estas conexiones.»), the keys (name, created,
  last used, «Revocar»), then a collapsed «Conectar Claude Code» with the command and its copy button.
- **Exportar:** one sentence, the count («38 notas en 6 carpetas») and «Descargar .zip».
- **Consent (OAuth):** the mark, «Claude quiere conectarse a tu Cerebro», then two short lists. *Podrá:* leer tus
  notas, buscarlas, crear y editar notas, escribir en tu diario. *Nunca:* borrar notas, vaciar la papelera, ver o
  crear conexiones, guardar contraseñas o datos bancarios. «Permitir» (accent) and «Cancelar».
- **Sign in:** the mark on the paper, the email field, then the six-digit code. Not on the list: «Esta dirección no
  tiene acceso a Cerebro.»

## Empty and error states

- No notes: «Tu Cerebro está vacío. Crea una nota o conecta a Claude para que empiece a recordar.» with both actions.
- Search with nothing: «Nada con "teclado". Busca otra palabra o crea la nota.»
- A note that does not exist: the 404 says the title and offers to create it.
- A save that failed: the reason beside «Guardar», never only a toast; the text stays in the field.
