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
- **The note reads beside its connections.** A note always shows its local map and its backlinks.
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
- **Code:** JetBrains Mono 14 on the raised ground.

## Mapa (desktop, from 1100)

- The map fills the window. Over it, floating panels with radius 18–23 on the panel ground:
  - top left the mark and «Nodex»;
  - top centre the search bar, 520 wide, «Buscar o saltar a una nota» and `Ctrl K`;
  - left a dock of five icon buttons, 44 square: Hoy, Notas, Mapa, Claude, Exportar; the current one teal; last, apart,
    «Nexus: todas las apps» (a grid icon) leaves for the portal, on the phone's bar too;
  - right the **note card**, 340 wide: the folder chip in its colour, the title (Space Grotesk 26), the first lines,
    two figures («enlaza a», «la enlazan»), each linked note as a chip that selects it, «Guardada hace… · desde…»,
    «Abrir nota». A pending link's card says it has no note and offers «Crear "Título"» in amber;
  - bottom left «Ver grupos» and «Solo vecinas» (toggles, teal ring when on), then one chip per folder with its colour
    and count; bottom right «7 notas · 11 conexiones · 1 pendiente».
- **Points.** Diameter 12 + 5 per connection; filled in the folder's colour with a glow of it. The selected point grows
  a white halo and a stronger glow; its label goes to 15/600. Points not linked to the selected one drop to 50 %.
- **Lines.** Soft curves (a quadratic with a slight bend), 1 px `#3A4A60`; the selected note's lines 2 px teal; a line to
  a pending link dashed amber.
- **Islands** («Ver grupos», on by default): a rounded blob behind each folder's points, the smoothed hull of the points
  and the titles beside them with padding, filled with the folder's colour at 10 % and outlined 1.5 px at 50 %. Its name
  in capitals and the folder's count («DIARIO 2») sit on the blob near its top, at the first spot that hides no point
  and no other label. Off, the points keep their colours. A note's title goes to the right of its point, else to the
  left, below, above or diagonally, and is left out when none is free; the most linked notes' titles are bold.
  (Decided by the user 2026-11-29: «me gusta la 5 pero como se separa en obsidian».)
- **«Solo vecinas»** keeps the selected note and its neighbours.
- **Layout.** Points are placed by a force layout run in the browser, folder by folder, with air as in Obsidian: long
  links, points pushing each other well apart, and the islands packed with clear empty space between them so none
  meet. A link across folders places a new note (at its folder's edge nearest) or a new folder next to what it links
  to, and never drags a folder into another. The result is kept per person so the map does not move between visits.
  Drag a point to move it; zoom with the wheel and the + − buttons; «Centrar» fits the whole map.

## Nota (desktop)

- Three columns: the dock (80, icons only); the list (300); the note. The list holds «Conectadas · N»: the notes the
  open one links to or is linked from, grouped by folder under its island label in its colour, most connected first;
  then «Más en <carpeta>»: the 8 latest of its own folder, the open one ringed in teal; then «Ver todas las notas».
  Each note with «N conexiones · hace…». Never the whole index: asked by the user 2026-12-09, «no cosas random».
- The note: the folder chip, «Editar» and `⋯` (Historial, Renombrar, Mover, Mover a la papelera), the title (Space Grotesk
  40), «Guardada hace… · desde…», the body. A `[[link]]` is drawn in its target's folder colour, underlined; a pending
  one in amber, dotted.
- Above the title, when the note was replaced: a quiet bar «Esta nota fue reemplazada por» and the replacing note as a
  teal underlined link; a second one «Vigente:» when the chain runs further (RC-56). For each open hint, an amber-edged
  bar «Posible contradicción con» and the other note's link, with two small soft buttons under it: «Esta la reemplaza» and
  «No tienen que ver». A refusal stays in amber beneath the bars.
- A right margin, 300: «Mapa local» (the note in the centre, its neighbours around it, their island behind, «Abrir en el
  mapa»), then «Enlazan aquí · N»: each a raised row with the linking note's title and the line that holds the link.
  Then «Secretos» (RC-40, RC-46): a row per label, its value as «••••••», and «Mostrar»/«Ocultar»,
  «Copiar» and «Borrar» as small soft buttons (the last in red); under them «Nombre del secreto», «Valor» (masked as
  typed) and «Guardar secreto». «Borrar» and a repeated label open the dialog «¿Borrar «Wi-Fi»?» / «¿Reemplazar «Wi-Fi»?»
  with the label named. A refusal stays in amber above the button. A value is on screen only while shown.
  Above the form two small buttons choose «Cifrado en Nodex (Claude puede leerlo)» or «Solo yo (ni Claude ni el
  servidor)»; the chosen one is solid. A «solo yo» row has a teal lock after its label (named «Solo yo: solo tu navegador
  lo abre») and no «Pasar a solo yo»; a server-sealed one has it as a fourth small button. The vault's dialog (RC-45) is the
  same modal as the others: «Crear tu bóveda» with the passphrase twice and its warning in the text, or «Abrir tu
  bóveda» with one field; a wrong passphrase stays in amber inside it. While the vault is open «Bóveda abierta.» and
  «Bloquear» show under the rows. A «solo yo» value leaves the screen when it locks.

## Teléfono (under 700)

- «Mapa» full screen with its islands, a «Grupos» toggle and search at the top.
- Touching a point raises a sheet over the map: folder, title, counts, «Abrir nota».
- A floating bottom bar: Hoy, Notas, Mapa, Claude.
- «Notas» and a note are one screen each; the local map sits under the title, the backlinks under the body.
- Tablet (700–1099): the dock and the map; the note card becomes a sheet from the right.

## Editing

- «Editar» swaps the body for a mono field on the raised ground; «Vista previa» renders it in place.
- «Guardar» (Ctrl+S) and «Cancelar» at the top right; «Sin guardar» in amber while dirty.
- **Conflict** (RC-09): a panel over the field, «Esta nota cambió mientras la editabas — desde Claude, hace 4 min.»,
  «Tu versión» and «La de ahora» side by side, then «Quedarme con la mía», «Usar la de ahora», «Copiar la mía y abrir la
  de ahora». The version replaced goes to the history.
- **Secret refused** (RC-26): under the field at the line: «La línea 12 parece un PIN con su valor. Nodex no guarda
  contraseñas, tarjetas ni datos bancarios.» The line number puts the caret there.

## Other screens

- **Reading screens** (Hoy, Notas): one column up to 1040 wide beside the dock; the title (Space Grotesk 34) with its line
  under it («domingo, 29 de noviembre · 6 entradas», «18 notas») and a rule, the actions at its right.
- **Hoy:** today's diary note as a timeline: the hour in teal mono in its own column, the words beside it with their
  links drawn as in a note. At its foot the field «Agregar al diario…» on the panel ground with `Enter` at its end; Enter
  adds the line. Empty: «Nada todavía hoy.»
- **Notas:** one search field with its glass (Enter searches), the folders as chips with their colour's dot, then each
  folder's label with its count over its notes as cards across the width: a bar of the folder's colour at the left, the
  title, «hace…», two lines of the note's opening without its Markdown. With no folder chosen each folder shows its 6
  latest (Diario its 3) and «Ver las N de <carpeta>», which chooses that folder; a chosen folder shows all its notes.
  Asked by the user 2026-12-09: «esto termina siendo muy largo».
- **Historial:** versions (when, from where, size), the chosen one rendered beside, «Restaurar esta».
- **Papelera:** each note with «Restaurar» and «Eliminar para siempre»; the second asks, naming the note.
- **Claude:** «Claude lee y escribe tus notas con estas conexiones.», the keys (name, created, last used, «Revocar»), a
  collapsed «Conectar Claude Code» with its command and copy button, and «Lecturas de secretos» (RC-43, RC-44): a list of
  the last 50 reveals, each a raised row with the label (a link to its note) and «en «nota» · desde la web / por Claude
  (llave) · hace…».
- **Exportar:** «38 notas en 6 carpetas» and «Descargar .zip».
- **Consent (OAuth):** the mark, «Claude quiere conectarse a tu Nodex». *Podrá:* leer, buscar, crear y editar notas,
  escribir en tu diario. *Nunca:* borrar notas, vaciar la papelera, ver o crear conexiones, guardar contraseñas o datos
  bancarios. «Permitir» (teal) and «Cancelar».
- **Sign in:** the mark on the field, the email, then the six-digit code. Not on the list: «Esta dirección no tiene
  acceso a Nodex.»

## Empty and error states

- No notes: the map shows one dim point and «Tu Nodex está vacío. Crea una nota o conecta a Claude para que empiece a
  recordar.» with both actions.
- Search with nothing: «Nada con "teclado". Busca otra palabra o crea la nota.»
- A note that does not exist: the 404 names the title and offers to create it.
- A save that failed: the reason beside «Guardar», never only a toast; the text stays in the field.
