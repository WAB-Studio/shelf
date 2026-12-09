# Nodex — design guide

The app is «Nodex» (was «Cerebro»): on screen since 2026-11-30, in folder, schema, MCP and address since 2026-12-02.

Governs `apps/nodex` alone. No pattern crosses over from HomeFund, WordBook or TimeLog because it exists next
door.

## Constelación con grupos (2026-11-28)

Decided by the user among three drawn variants: «Me gusta la a con ver grupos de la b» — variant A, «Constelación», with
the folder islands of variant B. Canvas: https://claude.ai/artifact/RJSVBk9mfhS6cMorZTLUyb, row «Elegida»
(`FinalMapa`, `FinalNota`, `FinalTelefono`). Rejected the same day: the light paper notebook first drawn («No me gusta la
ui»), B on its own (light, pills) and C (editorial).

## Idea

- **The map is the home.** Nodex opens on «Mapa»: every note a glowing point on a dark field, its links as lines,
  its folder an island behind it.
- **The note reads beside its neighbours.** A note is its text and a quiet margin with the notes it links to and the notes that link
  to it. Decided by the user 2026-12-09: «que sea usable, bonita y funcional, sin estupideces que nadie usa».
- **Dark only.** One face; there is no light theme.
- **Desktop and phone are drawn apart.** Neither is the other stretched.

## Colour

- **Field** `#0B0E13`, with a radial glow `#132030` at the centre of the map. **Panel** `rgba(19,25,34,.92)`, border
  `#253042`. **Raised** `#171D26`. **Ink** `#E6E9EF`, **body** `#D3D8E2`, **muted** `#8B95A7` (6.3:1 on the field).
- **Accent: teal** `#5EEAD4`. The selected note, the current section, the primary button (text `#0B0E13` on it).
- **A colour per folder**, written once in `components/ui/theme`: Equipos teal `#5EEAD4`, Personal blue `#7DB2FF`,
  Compras orange `#FDBA74`, Diario violet `#C4B5FD`, Ideas pink `#F9A8D4`, Proyectos green `#86EFAC`, Finanzas yellow
  `#FDE047`, Trabajo cyan `#67E8F9`, the root grey `#E5E7EB`. Any other folder takes one of a fixed list of six more,
  chosen by its name; it never changes. A subfolder wears its top folder's colour.
- **Pending link** (RC-03): amber `#FBBF24` dashed ring and dashed line, label `#FCD34D` in italic.
- Radix Themes: `appearance="dark"`, `accentColor="teal"` re-tuned to the scale above, `grayColor="slate"`,
  `radius="large"`.

## Type

- **Display:** Space Grotesk 600–700: the wordmark, titles, figures, island labels (12, letter-spacing .14em, capitals).
- **Interface and reading:** Inter 400–600; a note's body 17/28, measure 68ch.
- **Code:** JetBrains Mono 14 on the raised ground; the editing field is mono 15/26 without ligatures.

## Mapa (desktop, from 1100)

- The map fills the window. Over it, floating panels with radius 18–23 on the panel ground:
  - top left the mark and «Nodex» (to «Mapa»), the mark centred over the dock's icon column and on the search bar's middle line;
  - top centre the search bar, 520 wide, «Buscar o saltar a una nota» (Ctrl or ⌘ K focuses it; Enter picks the first match, ↑ ↓ move,
    Escape clears it and then closes the card). The search, the fit of the map and the window share one centre: the free area is
    104 px in from each side;
  - left a dock of five items, each an icon over its 11px label: Hoy, Notas, Cambios, Mapa, Conexiones (a plug); the current one
    teal; above them the mark leaves for the portal («Nexus: todas las apps»);
  - right the **note card**, 340 wide, never taller than the room above the zoom buttons (it scrolls): the folder chip in its
    colour, the title (Space Grotesk 26), the first lines in plain words (no heading, cut at a word with «…»), each linked note
    as a one-line chip that selects it (long titles end in «…»), «Guardada hace… · desde…», «Abrir nota». No figures: the chips
    say it. A pending link's card has no folder chip, says in its lead that no note has the title, and offers «Crear "Título"»
    in amber. Choosing a note pans the map just enough that it and its neighbours sit clear of the card;
  - no bar at the bottom: no toggles, no legend, no counts. The islands name the folders. Asked by the user 2026-12-09:
    «aca nada me sirve».
- **Points.** Diameter 12 + 5 per connection; filled in the folder's colour with a glow of it. The selected point grows
  a white halo and a stronger glow; its label goes to 15/600. Points not linked to the selected one drop to 50 %. The diary's points, titles and lines are drawn at 30 % unless the note is selected or beside the selected one.
- **Lines** (RC-96). Inside an island: soft curves (a quadratic with a slight bend), 1 px `#3A4A60`. Between two top-level islands:
  one bundle from centre to centre, `#3A4A60` at 35 % (15 % while a note is chosen), 1.5 px plus 1.6 per doubling of its links, 9 px
  at most. The selected note's lines, across islands too, 2 px teal; a line to a pending link dashed amber.
- **Islands** (always drawn; nested by folder, see **Levels**): a rounded blob behind each top-level folder's points, its subfolders' included, the smoothed hull of the points
  and the titles beside them with padding, filled with the folder's colour at 10 % and outlined 1.5 px at 50 %. Its name
  in capitals, only the folder's last segment and no count («EDNET»), sits just above the blob's top, never outside the free area
  and at the first spot that hides no point and no other label. A label never shapes a blob. A note's title (32 characters at most, then «…»)
  goes to the right of its point, else to the left, below, above or diagonally, and is left out when none is free; zoomed out
  only the 8 most connected try for one; the most linked notes' titles are bold.
  (Decided by the user 2026-11-29: «me gusta la 5 pero como se separa en obsidian».)
- **Levels.** A subfolder's island sits inside its parent's, the same colour, filled at 7 % and outlined 1 px at 38 %. At the fit only
  the top-level islands are named and drawn with their points; no subfolder name, 8 titles (5 on the phone). From 1.35× the fit the
  first level of subfolders fades in (island and name, over half a unit of zoom), the next at 1.9 times that, and so on; the titles
  allowed grow with the square of the zoom. The selected note's folder chain is drawn and named at any zoom, and its title always.
- **Layout.** Points are placed by a force layout run in the browser, folder by folder, a folder's subfolders packed together inside it, with air as in Obsidian: long
  links, points pushing each other well apart, and the islands packed with clear empty space between them so none
  meet. A link across folders places a new note (at its folder's edge nearest) or a new folder next to what it links
  to, and never drags a folder into another. The result is kept per person so the map does not move between visits.
  Drag a point to move it; zoom with the wheel and the + − buttons; «Centrar» fits the whole map.

## Nota (desktop)

- One 1040 column, centred (the text 728, a gap of 32, the margin 280); the chip row, banners, title, body, editor and buttons end at the same edge. Two columns: the note, and a right margin of 280 that stays quieter than the text (hairlines between rows, no raised ground, muted
  ink). No list of other notes and no local map.
- The note: the folder chip, «Editar» and `⋯` (Historial, Renombrar, Mover, Mover a la papelera), the title (Space Grotesk 40; a body's opening «# Title» is not drawn),
  «Guardada hace… · desde Claude» (the second half a teal link to the history at that version; «Guardada ahora» under a minute), the body, where a `#tag` is a teal link to «Notas» filtered by it, a task has its box (tickable) and an outside link a small ↗. A `[[link]]` is drawn in its target's folder colour, underlined; a pending one in amber, dotted.
  The browser tab is the title.
- Above the title, when the note was replaced: a quiet bar «Esta nota fue reemplazada por» and the replacing note as a teal underlined
  link; a second one «Vigente:» when the chain runs further (RC-56). For each open hint, an amber-edged bar «Posible contradicción
  con» and the other note's link, with two small soft buttons under it: «Esta la reemplaza» and «No tienen que ver». A refusal stays
  in amber beneath the bars.
- The margin, in order: «Vecinos» (left out when there are none), each neighbour a row with its title and an arrow: → this note links to it, ← it links here
  (with the line that holds the link under the title), ↔ both; then «Secretos» (RC-68, RC-46's successor): a row per label, its value
  as «••••••», «Mostrar»/«Ocultar» and «Copiar» as small soft buttons and a `⋯` with «Pasar a solo yo» and «Borrar» (red). Under the
  rows a small soft «Agregar secreto» opens the form: a quiet segmented control chooses «Cifrado» or «Solo yo», with one line saying what it means, then «Nombre del secreto», «Valor» (masked as typed), «Guardar secreto» and
  «Cancelar». «Borrar» and a repeated label open the dialog «¿Borrar «Wi-Fi»?» / «¿Reemplazar «Wi-Fi»?» with the label named. A
  refusal stays in amber above the button. A value is on screen only while shown. A «solo yo» row has a teal lock after its label
  (named «Solo yo: solo tu navegador lo abre») and no «Pasar a solo yo». The vault's dialog (RC-45) is the same modal as the others:
  «Crear tu bóveda» with the passphrase twice and its warning in the text, or «Abrir tu bóveda» with one field; a wrong passphrase
  stays in amber inside it. While the vault is open «Bóveda abierta.» and «Bloquear» show under the rows. A «solo yo» value leaves
  the screen when it locks.
- «Mover a la papelera» returns to «Notas» under a notice «Movida a la papelera · Deshacer»; «Deshacer» restores the note and opens it.

## Teléfono (under 700)

- «Mapa» full screen with its islands and search at the top; the same levels of detail as the desktop (top-level names at the fit, subfolders as it zooms, 5 titles).
- Touching a point raises a sheet over the map: folder, title, the linked notes as a row of chips, «Abrir nota». Its grip closes it
  (a tap or a drag down). Two fingers pinch to zoom.
- A floating bottom bar: Hoy, Notas, Cambios, Mapa, Conexiones, each with its label (the mark for Nexus is on the desktop's dock alone).
- «Notas» and a note are one screen each; the margin sits under the body.
- Tablet (700–1099): the dock and the map; the note card becomes a sheet from the right.

## Editing

- «Editar» swaps the body for a mono field on the raised ground that grows with its text (200 at least); «Vista previa» renders it in place.
- «Guardar» (Ctrl+S) and «Cancelar» at the top right; «Sin guardar» in amber while dirty.
- **Conflict** (RC-09): a panel over the field, «Esta nota cambió mientras la editabas — desde Claude, hace 4 min.»,
  «Tu versión» and «La de ahora» side by side, then «Quedarme con la mía», «Usar la de ahora», «Copiar la mía y abrir la
  de ahora». The version replaced goes to the history.
- **Secret refused** (RC-26): under the field at the line: «La línea 12 parece un PIN con su valor. Nodex no guarda
  contraseñas, tarjetas ni datos bancarios.» The line number puts the caret there.

## Other screens

- **Every reading screen** (Hoy, Notas, Cambios, Conexiones, Lecturas, Papelera) sits in the same column: 1040 wide beside the dock, centred; the
  header, its rule, the list, the fields and the buttons end on one right edge. The title (Space Grotesk 34) has its line under it and the
  actions at the right, the main one last (first on the phone). The dock's top aligns with the header's (48). Buttons are 44 tall on the phone.
- **Hoy:** a day's diary note as a timeline: the hour in teal mono in its own column on its line's baseline, the words beside it with their
  links drawn as in a note. The title is «Hoy», «Ayer» or the date; in the header «← Ayer», «Mañana →» (not on today) as quiet text and a
  soft «Editar». The field «Agregar al diario…» rides the viewport's bottom on any day up to today; Enter adds the line. Empty: «Nada todavía
  hoy.» (another day: «Nada ese día.», the field still there).
- **Notas:** the header carries «Papelera» and «Nueva nota» (teal). One search field, then the tag chips (only those two notes or more use, the
  10 most used, «Más…» the rest) and, in a folder, a chip «Todas las notas». Each folder's label (a link in its colour, no count) over its
  notes as cards: a bar of the folder's colour, the title, «hace…», two lines of the opening without Markdown; the hover lifts the card to a
  lighter ground and a visible edge. With no folder chosen each shows its 6 latest and «Ver todas las notas de…». «Diario» is a label and
  «Abrir el diario» to «Hoy». A folder is the title with its path as meta. Search hits show the fragment with its words in bold.
- **Nueva nota and Mover:** the folder field offers the folders that exist as the person types, and says «Carpeta nueva» under it when
  the name is none of them.
- **Cambios:** one continuous feed, no tabs. At the top «Por revisar» (at most 10, the newest touched first, the diary left out): an
  amber-edged bar for each pair of notes that may contradict («Posible contradicción entre» «A» «y» «B», with ««A» la reemplaza» and «No
  tienen que ver»); a quiet bar «N líneas sin tocar desde 2026-01-10 en» and the state note (Pendientes, Estado, Plan, Decisiones); «X
  enlaza a Y, reemplazada por Z»; «Enlaces a notas que no existen, en» the note, with the titles under it as amber links that open «Nueva nota» with that title and the note's folder. Then the days, each under
  its small-caps label («HOY», «AYER», «martes, 8 de diciembre») with a card per version Claude saved in the last 14 days: the title
  (Space Grotesk 18, a link), the folder chip, «editada · hace 2 h» in muted 13 px, and a mono block on the raised ground of the lines it
  added (green tint, «+») and removed (red tint, «−»), at most 12, then «Ver todo» to that version in the history; a note Claude created shows its opening instead. The diary is not in the feed. Empty: «Claude no ha
  escrito nada en los últimos 14 días.»
- **Historial:** the versions as cards titled «hace 2 h · Claude» or «hace 3 días · la web», «Versión 4 · actual · 812 caracteres»
  beneath; the chosen one beside: its number, «3 líneas nuevas · 1 quitada», the diff as in «Cambios» (a first version: «Primera
  versión: todo el texto es nuevo.»), «Ver la versión completa» folded, and «Restaurar esta». «desde Claude» in a note opens it with
  its latest version chosen.
- **Papelera:** each note, opening read-only on its own page (title, folder, «Eliminada hace…», «Solo lectura. Restaúrala para editarla.»,
  its text), listed as rows (title a link, «Ideas · eliminada hace 2 días», «Restaurar» and «Eliminar para siempre» inside the row); the second asks «¿Eliminar «X» para siempre?». The header says «N notas»; the dock marks «Notas».
- **Conexiones** (was «Claude»; the address stays `/claude`): «Claude lee y escribe tus notas con estas conexiones.», the keys (name,
  created, last used, «Revocar», which asks «¿Revocar «Claude Code»?» naming the key), the connector's address and the collapsed
  «Conectar Claude Code» with its command and copy button, then «Últimas lecturas de secretos»: the last 5 reveals (RC-44, RC-50), one dense line each between hairlines, the label (a link to its note) and «en «nota» · desde la web / por Claude (llave) · hace…», a refused read in amber «Intento bloqueado: se revocó la llave «X»», and «Ver todas» only when there are more than 5
  (`/claude/lecturas`, «Lecturas de secretos»: the last 50, «Volver a Conexiones»), and «Descargar .zip» under «Copia de tus notas».
- **Consent (OAuth):** the mark, «Claude quiere conectarse a tu Nodex». *Podrá:* leer, buscar, crear y editar notas,
  escribir en tu diario. *Nunca:* borrar notas, vaciar la papelera, ver o crear conexiones, guardar contraseñas o datos
  bancarios. «Permitir» (teal) and «Cancelar».
- **Sign in:** the mark on the field, the email, then the six-digit code. Not on the list: «Esta dirección no tiene
  acceso a Nodex.»

## Empty and error states

- No notes: the map shows one dim point and «Tu Nodex está vacío. Crea una nota o conecta a Claude para que empiece a
  recordar.» with both actions.
- Search with nothing: «Nada con «teclado». Busca otra palabra o crea la nota.»
- A note that does not exist: the 404 names the title and offers to create it.
- A save that failed: the reason beside «Guardar», never only a toast; the text stays in the field.
