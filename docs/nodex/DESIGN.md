# Nodex — design guide

The app is «Nodex» (was «Cerebro»): on screen since 2026-11-30, in folder, schema, MCP and address since 2026-12-02.

Governs `apps/nodex` alone. No pattern crosses over from HomeFund, WordBook or TimeLog because it exists next
door.

## Misty notebook (2026-12-10)

The user approved the boards `NodexNotes`, `NodexEditor` and their light twins as «perfect»: a misty notebook skin over the
same screens and features. A reskin only: every page, field and action stays. What changed: the colours (below), the
serif ink for headings and note bodies, and the shared 64 px top header that replaces the side dock on the desktop.

## Constelación con grupos (2026-11-28)

Decided by the user among three drawn variants: «Me gusta la a con ver grupos de la b» — variant A, «Constelación», with
the folder islands of variant B. Canvas: https://claude.ai/artifact/RJSVBk9mfhS6cMorZTLUyb, row «Elegida»
(`FinalMapa`, `FinalNota`, `FinalTelefono`). Rejected the same day: the light paper notebook first drawn («No me gusta la
ui»), B on its own (light, pills) and C (editorial).

## Idea

- **The map is the home.** Nodex opens on «Mapa»: every note a glowing point on a dark field, its links as lines,
  its folder an outline round it. Behind the map, a static sky: on dark a sparse star field at three brightnesses with a
  faint vignette, on light a day star chart (declination arcs, hour lines, a graduated rim and a few constellations in a darker tint of the misty ground, the points darkened to stand out). Asked by the
  user 2026-12-10; it stays quieter than the notes, islands and titles.
- **The note reads beside its neighbours.** A note is its text and a quiet margin with the notes it links to and the notes that link
  to it. Decided by the user 2026-12-09: «que sea usable, bonita y funcional, sin estupideces que nadie usa».
- **Dark and light.** The page follows «Tema» (RC-98), the system by default: a script from `lib/theme.ts` puts `dark` or
  `light` on `<html>` before the first paint and again on a choice or a change of the system; `app/theme.css` holds both
  token sets and Radix inherits the class.
- **Desktop and phone are drawn apart.** Neither is the other stretched.

## Colour

Every colour is a token in `app/theme.css` (`--cb-*`); screens read the tokens, never a literal.

| Token | Dark | Light |
|---|---|---|
| Field (page) | `#131A21` | `#F6F8F8` |
| Header, panel, card | `#182029` | `#FFFFFF` |
| Card edge | `#26323E` (hover `#4A5D6C`) | `#DDE4E7` (hover `#9FB0B8`) |
| Input ground and edge | `#1B242E` / `#2F3D4A` | `#FFFFFF` / `#CFD8DC` |
| Strong line (outline buttons) | `#3A4957` | `#BFCACF` |
| Ink / body / muted / faint | `#E6ECEE` / `#C3CFD3` / `#A7B6BD` / `#8B9BA4` | `#1D2632` / `#3D4A54` / `#55636B` / `#5F6E76` |
| Link / wiki link | `#B9CDD2` / `#C6D8DC` | `#35565F` / `#2F4F58` |
| Warning edge / ground / text | `#4A4433` / `#1F2126` / `#E6C98F` | `#E3D3AC` / `#FBF6EA` / `#8A5A12` |

- **Accent: misty blue** `#A9C0C6` with ink `#1D2632` on it, in both themes: the current section, the primary button, the
  chosen segment.
- **Active filter chip:** green `#36584D`, edge `#4B7466`, text `#E6F2EC`. **Folder chip:** `#233A34` / `#CFE6DC` (light
  `#DCEBE4` / `#24493D`), the folder's colour on a small square before the path. **«Solo yo» badge:** `#2C2A3D` / `#D9D2F0`
  (light `#E9E5F6` / `#4A3F78`).
- **A colour per folder**, written once in `components/ui/theme`, muted pastels: Equipos `#8FBFA9`, Personal `#9DB4D6`,
  Compras `#D9B98A`, Diario `#B6A9D6`, Ideas `#D6A9C2`, Proyectos `#A3C79A`, Finanzas `#D6CB8F`, Trabajo `#A9C0C6`, the root
  `#C3CFD3`. Any other folder takes one of six more, chosen by its name; a subfolder wears its top folder's colour.
- **Pending link** (RC-03): the warning amber, dashed and italic.
- Radii: inputs and buttons 12, cards 16, margin cards 18, chips pills. Buttons 38 tall (44 on the phone); the secondary is an
  outline in the strong line, never a tinted fill.

## Type

- **Serif ink:** IBM Plex Serif 400–600: the wordmark, page titles (36/500), note titles (34/500), folder headings (20/500),
  card titles (17/500), margin headings (17/500), a note's body (17, line height 1.75) and the diary's lines.
- **Interface:** Inter 400–600 at 14; meta 12–13.
- **Code:** JetBrains Mono 14; the editing field is mono 15/26 without ligatures.

## Header (desktop and tablet, from 700)

- 64 px across the top on the header ground with a hairline under it: the mark and «Nodex» (serif 16/600, a link out to
  Nexus), then the sections as text pills 34 tall: Hoy, Notas, Cambios, Mapa, Conexiones. The current one is filled in the
  accent. At the right end, «Tema»: a ghost icon (monitor, sun or moon, the chosen one) opening Sistema, Claro, Oscuro; on
  the phone it sits in «Conexiones»' header. It replaces the side dock; the screens start 40 px under it.

## Mapa (desktop, from 1100)

- The map fills the window under the 64 px header. Over it, floating panels with radius 14–18 on the panel ground:
  - top centre the search bar, 520 wide, «Buscar o saltar a una nota» (Ctrl or ⌘ K focuses it; Enter picks the first match, ↑ ↓ move,
    Escape clears it and then closes the card). The search and the fit of the map share one centre: the free area is
    32 px in from the left and 104 from the right, where the zoom sits;
  - right the **note card**, 340 wide, never taller than the room above the zoom buttons (it scrolls): the folder chip in its
    colour, the title (serif 26), the first lines in plain words (no heading, cut at a word with «…»), each linked note
    as a one-line chip that selects it (long titles end in «…»), «Guardada hace… · desde…», «Abrir nota». No figures: the chips
    say it. Choosing a note pans the map just enough that it and its neighbours sit clear of the card;
  - no bar at the bottom: no toggles, no legend, no counts. The outlines name the folders. Asked by the user 2026-12-09:
    «aca nada me sirve».
- **Points.** Diameter 12 + 5 per connection; filled in the folder's colour with a glow of it. The selected point grows
  a white halo and a stronger glow; its label goes to 15/600. Points not linked to the selected one drop to 50 %. The diary's points, titles and lines are drawn at 30 % unless the note is selected or beside the selected one.
- **Lines** (RC-101). Every link between two written notes is its own straight line, 1 px in the map line (`--cb-map-line`):
  at 80 % inside a folder, at 12 % across folders. The chosen and the hovered note's lines go to 2 px in the accent; while a
  note is chosen the others drop to 20 % (4 % across folders). A link to a note not written yet
  draws nothing: no point, no line (RC-104). The map reads its inks off the page's tokens and takes the new ones when the theme
  changes; on the light theme the outline names are drawn in body ink (`--cb-map-island`), not the folder pastel.
- **Outlines** (RC-101): a soft, rounded blob round each folder's points, their titles and its subfolders' blobs, traced
  along rays from its middle to the last padded member each ray crosses and rounded with its neighbouring rays, drawn under
  the points (Cytoscape's compound nodes only hold the room), filled with the folder's colour at 10 % and outlined 1.5 px at 50 %. A subfolder's outline sits inside its parent's, the same
  colour, filled at 7 % and outlined 1 px at 38 %, at any depth. A folder with one note and no subfolders has no outline: the
  note sits in the folder above. A folder with no notes of its own round a single subfolder is one blob named with both
  («WORK / CLIENT»). Its name in small capitals (600, 11 px, spaced 1.5 px), only the folder's last segment and no
  count («EDNET»), sits centred just above the blob at any zoom; it depends on the outline alone and never changes or
  moves when a note is chosen or the card opens.
- **Titles** (RC-102): every note's title (32 characters at most, then «…»), 13 px, shrinking to 10 px zoomed out, in body ink,
  inside its folder's blob; the selected note's
  15/600 and, with its neighbours' and the hovered note's, in the ink. A title goes to the right of its point, else left, below
  or above, and is left out where it would cover a point, a name, the card or another title. They claim room in turns, the best
  linked note of every outline first, then the second of each, so zoomed out every folder keeps some titles; zooming in brings
  the rest back. The selected note, its neighbours and the hovered note are always named.
- **Layout** (RC-103). Cytoscape's fCoSE places the points in the browser, every folder a compound so each outline stays
  compact and its subfolders packed inside it, the notes loose within it, not in rows; a link across folders pulls only gently, so it never drags one outline into
  another. Then sibling folders slide in toward their middle until they almost touch, so a parent wraps its subfolders
  snugly. It runs from a fixed seed: the same notes give the same map. Drag a point to move it (it is kept per person); drag
  the field to pan; zoom with the wheel, a pinch and the + − buttons; «Centrar» fits the whole map. Cytoscape loads with «Mapa»
  alone.

## Nota (desktop)

- Two columns centred: the note (680 at most) and, 40 to its right, a margin of 300 whose sections («Vecinos», «Secretos») are
  cards of their own with serif headings and hairlines between rows. No list of other notes and no local map.
- The note: the folder chip, «Editar» (the primary) and `⋯` (Historial, Renombrar, Mover, Mover a la papelera), the title (serif 34; a body's opening «# Title» is not drawn),
  «Guardada hace… · desde Claude» (the second half a link to the history at that version; «Guardada ahora» under a minute), the body, where a `#tag` is a link to «Notas» filtered by it, a task has its box (tickable) and an outside link a small ↗. A `[[link]]` is drawn in the wiki ink with a dotted underline in its target's folder colour; a pending one in amber, dotted.
  The browser tab is the title.
- Above the title, when the note was replaced: a quiet bar «Esta nota fue reemplazada por» and the replacing note as a wiki link; a second one «Vigente:» when the chain runs further (RC-56). For each open hint, an amber-edged bar «Posible contradicción
  con» and the other note's link, with two small soft buttons under it: «Esta la reemplaza» and «No tienen que ver». A refusal stays
  in amber beneath the bars.
- The margin, in order: «Vecinos» (left out when there are none), each neighbour a row with its title and an arrow: → this note links to it, ← it links here
  (with the line that holds the link under the title), ↔ both; then «Secretos» (RC-68, RC-46's successor): a row per label: the label, a «Solo yo» badge
  when it is one, and a `⋯`; under them the value as «••••••» in a dashed box with «Mostrar»/«Ocultar» and «Copiar» as quiet text
  buttons. The `⋯` holds «Pasar a solo yo» and «Borrar» (red). Under the
  rows a small soft «Agregar secreto» opens the form: a quiet segmented control chooses «Cifrado» or «Solo yo», with one line saying what it means, then «Nombre del secreto», «Valor» (masked as typed), «Guardar secreto» and
  «Cancelar». «Borrar» and a repeated label open the dialog «¿Borrar «Wi-Fi»?» / «¿Reemplazar «Wi-Fi»?» with the label named. A
  refusal stays in amber above the button. A value is on screen only while shown. A «solo yo» row's badge is titled «Solo yo: solo tu
  navegador lo abre», and its `⋯` has no «Pasar a solo yo». The vault's dialog (RC-45) is the same modal as the others:
  «Crear tu bóveda» with the passphrase twice and its warning in the text, or «Abrir tu bóveda» with one field; a wrong passphrase
  stays in amber inside it. While the vault is open «Bóveda abierta.» and «Bloquear» show under the rows. A «solo yo» value leaves
  the screen when it locks.
- «Mover a la papelera» returns to «Notas» under a notice «Movida a la papelera · Deshacer»; «Deshacer» restores the note and opens it.

## Teléfono (under 700)

- «Mapa» full screen with its outlines and search at the top; titles and names as on the desktop (RC-102).
- Touching a point raises a sheet over the map: folder, title, the linked notes as a row of chips, «Abrir nota». Its grip closes it
  (a tap or a drag down). Two fingers pinch to zoom.
- A floating bottom bar: Hoy, Notas, Cambios, Mapa, Conexiones, each with its label (the brand for Nexus is in the desktop's header alone); the current one filled in the accent.
- «Notas» and a note are one screen each; the margin sits under the body.
- Tablet (700–1099): the header and the map; the note card becomes a sheet from the right.

## Editing

- «Editar» swaps the body for a mono field on the raised ground that grows with its text (200 at least); «Vista previa» renders it in place.
- «Guardar» (Ctrl+S) and «Cancelar» at the top right; «Sin guardar» in amber while dirty.
- **Conflict** (RC-09): a panel over the field, «Esta nota cambió mientras la editabas — desde Claude, hace 4 min.»,
  «Tu versión» and «La de ahora» side by side, then «Quedarme con la mía», «Usar la de ahora», «Copiar la mía y abrir la
  de ahora». The version replaced goes to the history.
- **Secret refused** (RC-26): under the field at the line: «La línea 12 parece un PIN con su valor. Nodex no guarda
  contraseñas, tarjetas ni datos bancarios.» The line number puts the caret there.

## Other screens

- **Every reading screen** (Hoy, Notas, Cambios, Conexiones, Lecturas, Papelera) sits in the same column: 980 wide under the header, centred; the
  list, the fields and the buttons end on one right edge. The title (serif 36/500) has its meta under it and the
  actions at the right, the main one last (first on the phone). Buttons are 44 tall on the phone.
- **Hoy:** a day's diary note as a timeline: the hour in link-ink mono in its own column on its line's baseline, the words beside it with their
  links drawn as in a note. The title is «Hoy», «Ayer» or the date; in the header «← Ayer», «Mañana →» (not on today) as quiet text and a
  soft «Editar». The field «Agregar al diario…» rides the viewport's bottom on any day up to today; Enter adds the line. Empty: «Nada todavía
  hoy.» (another day: «Nada ese día.», the field still there).
- **Notas:** the header carries «Papelera» and «Nueva nota» (the primary). One search field (50 tall), then «Filtros» and the tag chips (only those two notes or more use, the
  10 most used, «Más…» the rest) and, in a folder, a chip «Todas las notas». Each folder's heading (serif 20, a link, its colour on a small square
  before it, no count) over its notes as cards three across: the serif title, two lines of the opening without Markdown, «hace…»
  at the foot; the hover brightens the edge. With no folder chosen each shows its 6 latest, and under them one row with «Ver todas
  las notas de…» at the left and «Subcarpetas de…» with its chips at the right. «Diario» is a label and
  «Abrir el diario» to «Hoy». A folder is the title with its path as meta. Search hits show the fragment with its words in bold.
- **Nueva nota and Mover:** the folder field offers the folders that exist as the person types, and says «Carpeta nueva» under it when
  the name is none of them.
- **Cambios:** one continuous feed, no tabs. At the top «Por revisar» (at most 10, the newest touched first, the diary left out): an
  amber-edged bar for each pair of notes that may contradict («Posible contradicción entre» «A» «y» «B», with ««A» la reemplaza» and «No
  tienen que ver»); a quiet bar «N líneas sin tocar desde 2026-01-10 en» and the state note (Pendientes, Estado, Plan, Decisiones); «X
  enlaza a Y, reemplazada por Z»; «Enlaces a notas que no existen, en» the note, with the titles under it as amber links that open «Nueva nota» with that title and the note's folder. Then the days, each under
  its serif heading («Hoy», «Ayer», «martes, 8 de diciembre») with a card per version Claude saved in the last 14 days: the title
  (serif 17, a link), the folder chip, «editada · hace 2 h» in muted 13 px, and a mono block on the raised ground of the lines it
  added (green tint, «+») and removed (red tint, «−»), at most 12, then «Ver todo» to that version in the history; a note Claude created shows its opening instead. The diary is not in the feed. Empty: «Claude no ha
  escrito nada en los últimos 14 días.»
- **Historial:** the versions as cards titled «hace 2 h · Claude» or «hace 3 días · la web», «Versión 4 · actual · 812 caracteres»
  beneath; the chosen one beside: its number, «3 líneas nuevas · 1 quitada», the diff as in «Cambios» (a first version: «Primera
  versión: todo el texto es nuevo.»), «Ver la versión completa» folded, and «Restaurar esta». «desde Claude» in a note opens it with
  its latest version chosen.
- **Papelera:** each note, opening read-only on its own page (title, folder, «Eliminada hace…», «Solo lectura. Restaúrala para editarla.»,
  its text), listed as rows (title a link, «Ideas · eliminada hace 2 días», «Restaurar» and «Eliminar para siempre» inside the row); the second asks «¿Eliminar «X» para siempre?». The header says «N notas»; the top header marks «Notas».
- **Conexiones** (was «Claude»; the address stays `/claude`): «Claude lee y escribe tus notas con estas conexiones.», the keys (name,
  created, last used, «Revocar», which asks «¿Revocar «Claude Code»?» naming the key), the connector's address and the collapsed
  «Conectar Claude Code» with its command and copy button, then «Últimas lecturas de secretos»: the last 5 reveals (RC-44, RC-50), one dense line each between hairlines, the label (a link to its note) and «en «nota» · desde la web / por Claude (llave) · hace…», a refused read in amber «Intento bloqueado: se revocó la llave «X»», and «Ver todas» only when there are more than 5
  (`/claude/lecturas`, «Lecturas de secretos»: the last 50, «Volver a Conexiones»), and «Descargar .zip» under «Copia de tus notas».
- **Consent (OAuth):** the mark, «Claude quiere conectarse a tu Nodex». *Podrá:* leer, buscar, crear y editar notas,
  escribir en tu diario. *Nunca:* borrar notas, vaciar la papelera, ver o crear conexiones, guardar contraseñas o datos
  bancarios. «Permitir» (the primary) and «Cancelar».
- **Sign in:** the mark on the field, the email, then the six-digit code. Not on the list: «Esta dirección no tiene
  acceso a Nodex.»

## Empty and error states

- No notes: the map shows one dim point and «Tu Nodex está vacío. Crea una nota o conecta a Claude para que empiece a
  recordar.» with both actions.
- Search with nothing: «Nada con «teclado». Busca otra palabra o crea la nota.»
- A note that does not exist: the 404 names the title and offers to create it.
- A save that failed: the reason beside «Guardar», never only a toast; the text stays in the field.
