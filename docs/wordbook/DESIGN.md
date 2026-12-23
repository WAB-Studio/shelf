# Reading app — design guide

Governs `apps/wordbook` alone. `docs/DESIGN.md` governs `apps/homefund` and does not apply here.

The look is **lavender and forest green**: a lavender header and soft grounds, forest green for what the reader acts
on, honey for what is being learnt, earth brown for days and waiting. Light is the base and dark its twin; the system
decides until the reader chooses (RNL-07). The parrot is WordBook's animal: the app icon (`app/icon.svg`,
`app/apple-icon.png`) and the header mark.

Principles that hold on every screen:

- Lead with the English headword. The entry fits at once.
- Rule between senses with a hairline. A sense is never a card or a border box; cards hold a screen's sections.
- Write what a person acts on; cut what only explains.
- Every colour, radius and shadow is a token of `app/theme.css`; every primitive comes from `components/ui`, the only
  door to Radix Themes.

## Tokens

`app/theme.css` defines them on `:root`, once for light and once for dark (`prefers-color-scheme`, and
`[data-theme="dark"]` for a reader who chose it; change both dark blocks together). Radix's `gray` and `blue` ramps
are retinted from them, so a Radix primitive needs no colour override.

| role | token | light | dark |
|---|---|---|---|
| ground | `--rl-ground` | `#f7f4fc` | `#161513` |
| raised (cards, panels) | `--rl-raised` | `#ffffff` | `#1f1e1b` |
| header, its line, its ink | `--rl-header`, `--rl-header-line`, `--rl-header-ink` | `#d6ccef`, `#c4b8e6`, `#1f3d2a` | `#24212f`, `#3a3550`, `#e4ddf7` |
| row line | `--rl-line` | `#f0ebf8` | `#2b2925` |
| card hairline | `--rl-card-line` | `#e4ddf3` | `#2b2925` |
| border | `--rl-border` | `#d9d1ee` | `#3a3650` |
| field edge | `--rl-control-edge` | `#2f6b45` | `#8fcfa6` |
| ink, secondary ink | `--rl-ink`, `--rl-ink-secondary` | `#1f2a22`, `#2b3330` | `#eceae5`, `#dcd9d2` |
| heading ink (titles, headwords) | `--rl-heading` | `#1f3d2a` | `#e4ddf7` |
| muted, quietest | `--rl-muted`, `--rl-muted-quiet` | `#4f4a63`, `#6a6580` | `#aaa5b8`, `#8f8a9d` |
| accent (forest green) | `--rl-accent` | `#2f6b45` | `#8fcfa6` |
| solid fill, hover, its ink | `--rl-solid`, `--rl-solid-hover`, `--rl-solid-ink` | `#2f6b45`, `#275a3a`, `#ffffff` | `#8fcfa6`, `#a6d8bd`, `#12110f` |
| lavender soft grounds | `--rl-tint-3/4/5` | `#f3effb` `#ebe5f7` `#e0d8f3` | `#26232f` `#2a2638` `#2f2b40` |
| honey (bubble, «Aprendiendo», the marked word) | `--rl-honey` on `--rl-honey-ink` | `#f6dc95` on `#3b2a19` | same |
| honey, soft | `--rl-honey-soft` on `--rl-honey-soft-ink`, edge `--rl-honey-edge` | `#fbf1d3` on `#4f3420`, `#f0d98f` | `#3d3320` on `#f0cf8a`, `#5c4c26` |
| earth (day labels, «no answer yet») | `--rl-earth` | `#6e4a2e` | `#d9b48f` |
| leaf (part-of-speech chip) | `--rl-leaf` on `--rl-leaf-ink` | `#dcefe3` on `#1f5233` | `#1e3327` on `#a6d8bd` |

- Radii: cards `--rl-radius-card` 24 px, controls `--rl-radius-control` 14 px, the review card 28 px, chips and
  segments full.
- Shadows: `--rl-shadow` (a card at rest), `--rl-shadow-card` (the review card's stacked lavender plate),
  `--rl-shadow-float` (what floats: the suggestion panel, a menu).
- Every role is a different hex per mode, not one colour at two opacities.
- Contrast: the quietest ink clears 4.5:1 and the field's green edge 3:1, on ground and on raised, in both modes; a
  card's border stays the light hairline.

## Type

All three faces are local `woff2` files loaded with `next/font/local`, so the app works offline.

- **Nunito** (`--font-display`, 600–800): titles, headwords, translations, buttons, segments and the wordmark.
- **Inter** (`--font-sans`, 400–700): interface copy and body text, including the English definition.
- **JetBrains Mono** (`--font-mono`, 400–500): counts and times. Figures are tabular on `body`.

Sizes that are not a Radix step live in the primitive that owns them:

- Headword: 40 px / 800 / `-0.02em` in heading ink (`Headword`); a dictionary entry's own headword is the hero,
  48–64 px; the lemma offered under a form is 30 px / 700.
- Translation line: 21 px / 1.5, breaking anywhere (`Text translation`).
- Part of speech: a leaf chip, 12 px / 600 (`Label`).
- Definition label: 13 px / 600 / `0.06em`, above the prose.

## Metadata labels

- A metadata label — where a translation came from, what kind of answer this is — is 12 px / 600 / `0.06em`,
  uppercase, in **muted** (`MetaLabel`).
- **Never a coloured badge.** The origin of an answer is metadata: a quiet line under the translation that a reader
  who does not care never notices. Colour chips are kept for the part of speech (leaf) and «Aprendiendo» (honey).

## What the data forces

Measured over the built asset, 64,258 entries. Design for these, not for the rare case.

- Senses per headword: median **1**, max 6. Translations per entry: median **1**, p90 4, max 25.
- With a definition: **80.3%**. With IPA: **56.6%** — a missing IPA is the common case, not the edge.
- A typical answer is four lines. Design the one-sense answer first; let six senses degrade.
- Headwords reach **85 characters with no space to break on**. Every list of headwords truncates. `Button` pins
  `flex-shrink: 0`, so a `Text truncate` inside a flex row does nothing: clamp with `Grid`, whose `minmax(0, 1fr)`
  governs the item, or give the text a block of its own.

## Viewport

- Build the narrow viewport first; RNL-03 is the requirement. Every tap target holds a 44 px floor on its shorter
  side, the box's clear ✕ included. `Button`, `IconButton`, `TextField` and `TapTarget` own it; no screen asks for it.
- Breakpoints: **660 px** — the reading column centres and caps at 620 px; **1024 px** — the bottom bar becomes the
  top header; **1280 px** — the search screen becomes a column and a margin.
- **Below 1024 px a bottom bar** carries Buscar, Registro and Cuenta: a hairline above, a glyph over each label, the
  label 11 px / 600 / `0.12em` / uppercase. It never holds an action, a filter or a count. It rides above an open
  keyboard.
- **From 1024 px a fixed 64 px lavender header** runs across the top: the parrot and «WordBook», then Buscar,
  Registro, Cuenta and «Todas las apps» as pills, the current section a solid green pill; at its right end the
  feather link (RL-102) and the theme icon (moon in light, sun in dark), which switches to the other mode.
- **The way up to Nexus is a quiet link, not a section.** «Todas las apps» opens the portal (`lib/nav/nexus.ts`) in
  the same tab: in the header from 1024 px, on `/cuenta` below it, beside the «Claro / Oscuro» choice.
- **The 620 px cap is a reading measure, not a page width.** It governs the screens that are prose. Registro, Cuenta
  and Dispositivos are a list and a set of controls (`measure="full"`): they take the width they need, Registro up to
  1100 px.
- Icons: stroke-width 1.75, round caps and joins, no fill. lucide-react where a stand-in is enough; drawn by hand where
  the shape itself is settled (the speaker, the offline glyph).

## Failure

- No error colour exists in this palette, and none is added: a red pulled in from outside reads as a different app's
  alarm.
- A failure is a hairline above it to set it off, the failure line in full-weight **ink** (never muted, never the
  accent), and the retry in the ordinary button. The accent the reader already reads as "act here" carries the
  recovery; the weight and the hairline carry the break.
- The app says nothing about being offline: it answers a lookup offline exactly as online. The exceptions are the
  screens that need the network to act: the sign-in (`CuentaSinRed`, with its offline glyph — two signal arcs and a
  dot, struck through) and the copy's own failure lines.

## Components

`components/ui` is the design system; a screen composes these and never styles itself.

- Surfaces: `Page` (the measure and the bar's reserve), `Panels` (column and margin), `Card` (raised, 24 px, a
  section), `Tile` and `Mosaic` (the empty box's recent searches), `ReviewLayout`, `FlashCard`, `DueCard`,
  `FeatherBoard`, `SuggestPanel`, `Table`, `Menu`.
- Type: `Headword`, `PageTitle`, `Text`, `Label`, `MetaLabel`, `Quote`, `MarkedWord`, `Highlight`, `Wordmark`.
- Controls: `Button` (rounded rectangle in Nunito, 14 px; `tall` grades at 18 px, «Otra vez» on honey), `IconButton`,
  `TextField` (18 px radius, 2 px green edge on the main fields; a list filter is 420 px), `Segments` (a lavender
  track, the chosen one raised), `Chip`, `Link`, `TapTarget`, `ThemeToggle`, `ThemeChoice`, `NexusLink`.
- Shell: `BottomNav` (bar and header), `BrandMark`, `Live` (the polite announcer), `Deferred` (a skeleton that waits
  200 ms, RNL-13), `Separator`, `Box`.

## Settled

How each screen draws, as built.

### Buscar

- **The empty box** offers the reader's own latest searches as tiles — one large tile with its translation and the
  reader's phrase holding it, then up to eight small ones; two columns on a phone, three on a desktop — or «Prueba
  con» and four examples before there are any (RL-101).
- **The suggestion panel** hangs 8 px under the field: raised, bordered, 18 px radius, the float shadow. Up to six rows,
  each a headword with its main translation and a quiet note («Ya la buscaste», «frase»); the lit row on lavender; a
  key hint under it on a desktop (RL-18).
- **«El diccionario no tiene esa palabra» never shows over an unfinished prefix**: it is suppressed while the text is
  still a prefix of a suggestion already offered. A one-character query answers only `a` and `i`; every other letter
  falls through to suggestions.
- **A lookup has a URL**: `/?q=book`, written on settle; back walks the lookups.
- **The answer.** The headword in heading ink, then one line: its sound when one pronunciation heads the whole entry,
  «Escuchar» and the number of senses. Then every sense as a `SenseRow`, ruled by hairlines, 22 px apart: the
  part-of-speech chip (numbered «1 · » only when there are two or more), the translations, the definition, and one
  control on the right — «Aprender», or «✓ Aprendiendo» in honey for the sense the review draws (RL-85).
- **The translations are one line, separated by commas.** The main translation leads large; up to three more follow
  after « · », muted, then «ver N más». In the word's history the first three show and the rest behind «ver N más».
  Glosses are joined as the dictionary carries them; nothing is drawn per gloss.
- **The English definition draws open, always**, under its 13 px label: never folded.
- **The pronunciation groups the entry**: a headword with several pronunciations draws one block per pronunciation,
  its IPA once at the block's head, the parts of speech inside it (RL-51). The block with no IPA (`can`, `pace`) is
  drawn last under the same hairline.
- **The speaker** is drawn by hand: a play triangle and two sound arcs, 1.75 px strokes, round caps and joins. Its
  label names the pronunciation it speaks.
- **Rare senses fold** behind «Ver N sentidos poco usados» (RL-84).
- **The form the reader typed leads**, under its own heading; the headword it inflects from follows right under the
  form's first group (RL-87). `PalabraConFlexion` draws the offer: a 2 px `--rl-border` rail down its side with
  12 px of padding (16 px from 660 px), the lemma at 30 px, its label plain muted text — never a chip, so it reads as
  a pointer and not a category — and a heavy 2 px separator above it.
- **Generated text is marked «generada»; a dictionary definition is not.** A definition the network wrote carries
  «Definición generada» and the quiet «Generado por IA» line; «Escribiendo una definición…» holds its place while it
  arrives. It draws as soon as it is ready and never moves the text above it.
- **A dictionary answer that is thin** gains «Traducciones de internet» under the dictionary's own, marked as from the
  network (RL-45); nothing it says is replaced.
- **A word the dictionary has no entry for** answers in the column under «Respuesta de internet»: its translations
  and definition, «Respondido por internet», «Buscando una respuesta…» while waiting, and «No se pudo responder por
  internet» as a failure (RL-86).
- **One edit, no cap.** A slip offers every headword one edit away under «¿Quisiste decir…?», each a link with a
  chevron, with no cap and no translation beside them. Candidates the frequency table carries sort first, the rest
  alphabetical; no score is invented. A quiet «Buscar «…» en internet» sits under them.
- **A sentence** draws its translation with «Traducido en el dispositivo» or «Traducido por internet», then «Notas de
  la frase» (RL-46). A translator not yet installed offers «Traducir en este dispositivo», and its download shows a
  progress bar.
- **`SinEntradaFrase`**: a sentence that cannot be translated, or a string with no entry, names the string and
  answers each word under it. Up to eight blocks, the rest folded into one line «…y N palabras más: …» that names
  every cut word and wraps on a phone (the worst case is 52 words, sixty minus eight).
- **A word block on `SinEntradaFrase` carries its translations alone — no IPA, no definition**, no voice. The word the
  dictionary also lacks says so inside its block.
- **Every block of the breakdown is a way back in**: each block and the «…y N palabras más» line lead to
  `/?q=<word>`.
- **`SinEntradaFraseFuncion`**: a function word leads with its line from the hand table, the dictionary folded under
  «ver el diccionario» (RL-59).
- **The install line** draws nothing while the worker boots; once installing starts it reads «Instalando el
  diccionario: N%» over a progress bar, and a query typed meanwhile says it will be answered when the install ends.
  A failed install is a failure line and «Reintentar».
- **From 1280 px** the search screen is a 720 px column and a 320 px margin, 64 px apart: the margin holds the day's
  review (a count and «Empezar») and, for an answered word, «Tu historia» and «Frases con ella». Below 1280 px the
  margin stacks under the field.

### What one real chapter measured

One chapter of *Animal Farm* read with the app: 45 distinct words, 21 of them inflected forms. RL-45's thin rule
caught 8 of the 45 — `gilded`, `sleet`, `stern`, `snuff`, `envious`, `edible`, `shriek`, `rejoice` — and
`scripts/check-thinness.ts` keeps them as its proof against real use.

### Cuenta

- Two tabs, «Cuenta» and «Información»; the tab row is drawn only here.
- **Signed out**, «Copia» says the record lives only on this device and offers «Entrar con mi correo». The sign-in is
  the address, then «Código del correo» with six digits, «Entrar», «Pedir otro código» with its countdown, and «Usar
  otro correo». A link that failed draws its notice above the form: «El enlace no vale o ya venció» or «No se pudo
  comprobar el enlace», or the other-browser notice.
- **Signed in**, `CuentaCopiaConfirmar` asks once: «Copiar tu registro a {email}», «Hasta que lo confirmes, nada sale
  de este dispositivo.», and the button «Empezar a copiar». After it, the copy's state line («Última copia hace …»,
  «Copiando N búsquedas…», or a failure with «Reintentar»), the review line (RL-94), the persistent-storage offer
  (RL-103), «Dispositivos», and «Cerrar sesión». There is no «Dejar de copiar»: the doors out are signing out and
  retiring the device.
- **Dispositivos**: each device's browser and system, «Este dispositivo», when it was last seen and how many searches
  it copied, and «Retirar» with its question.
- **`CuentaInformacion`**: the dictionary (FreeDict eng–spa, its entries, edition and size on this device), its CC
  BY-SA 3.0 licence, the sense order's SUBTLEX-US credit (CC BY-NC-SA 4.0), the translation order's FrequencyWords
  credit (CC BY-SA 4.0), and the app's version. It reads without a session and offline.
- On a phone, the theme choice («Claro» / «Oscuro») and «Todas las apps» close the page.

### Errors

- **The error boundary covers the whole app and keeps the shell**: `app/error.tsx` draws «Algo salió mal» and
  «Reintentar» under `## Failure`'s rule, and the bar or the header stay, so the reader can leave without reloading.
- **`global-error.tsx` gets a test hook, and only outside production**: `app/layout.tsx` throws only in a build armed
  with `VOYAGER_E2E_HOOKS=1` and a request carrying the crash header, so `check:e2e` can drive the root fallback.

## Registro y Repaso en escritorio

### Registro

- One white card leads the page: «Registro» with «Descargar» (the record's file, «Descargar para Anki» and, after a
  hairline, «Vaciar el registro»), the «Vaciar» question when open, the filter field (56 px, 2 px green edge) and the
  segments — «Todas», «Aprendiendo», «Frases», each with its count — on a lavender track.
- Beside it, 340 px wide, the green parrot card: the parrot with a honey bubble («¡A repetir! Hoy toca repaso.»), the
  count large over what it counts, and a honey «Repasar N». Nothing is drawn when nothing is due.
- The list is a card table: on a desktop a lavender band of column names (Palabra, Traducción, Estado, Veces, Hora),
  day labels in earth brown («Hoy · N», «Ayer · N», then weekday and date), words in Nunito, «Aprendiendo» as a honey
  chip, Veces and Hora in mono, a «⋯» menu with «Quitar del registro», and an outlined «Ver más (N restantes)». On a
  phone a row keeps the word, its translation, the count and the menu.
- «Vaciar el registro» asks before it acts. With no account it offers one action, «Vaciar el registro»; with one it
  offers «Vaciar solo en este dispositivo» and «Vaciar aquí y en mi cuenta», each with its caption.
- A row's deletion asks «¿Borrar «palabra»?» with «Borrar» and «Conservar»; with the copy off it says it reaches this
  device alone.

### The pending row

`RegistroPendiente` and `PalabraPendiente` (RL-76): a pending row sits among the others with «Sin respuesta todavía»
in earth brown and, under it, «El diccionario no la tiene y aún no hay respuesta. Se vuelve a pedir una vez al día,
con conexión.» for a word or «La traducción no llegó. Se vuelve a pedir una vez al día, con conexión.» for a
sentence. Its word page reads «Esta búsqueda espera respuesta» over «No hubo respuesta cuando la buscaste: faltaba la
conexión o el servicio no contestó. Se vuelve a pedir una vez al día, con conexión, y su traducción aparece aquí.»,
then «Búsquedas» with the row's moment. After an Anki download, `CopiaAnkiPendiente` adds its own line: «N palabras
esperan respuesta: entran en Anki cuando la tengan.»

### A word's page

`/registro/<palabra>`: «← Registro», the word, «N búsquedas desde el …» (with the lemma's translation when a form
was searched), the answer the device holds, and «Búsquedas» with each moment («Hoy, 10:42»). A word not in the
record says so and offers «Buscarla».

The search screen's margin carries the word's story: «Tu historia» («Buscada N veces», the first date, the review
line such as «Toca repasarla hoy.» and «Repasar solo esta») and «Frases con ella».

### Repaso

- A 720 px column under the header, the feathers beside it (280 px) from 1024 px. The card reads from the left, with
  the stacked lavender plate under it: the kind label («Palabra nueva», «Frase nueva», «Repaso»), the headword
  (64 px on the front), and «Tu frase» on a lavender panel with the word gapped out.
- «Mostrar respuesta» flips it. The back draws a dashed fold, the part-of-speech chip beside the green translation,
  the definition, the phrase with the word marked in honey, and «Buscada como».
- Progress, «N de M» and «Salir» share one line above the card; the progress track is lavender, 12 px.
- Grades in one row of equal width: «Otra vez» on honey, «Difícil» and «Fácil» on lavender with a hairline, «Bien»
  solid green; each names its interval. On a phone they sit at the foot, above the bar. Keyboard: Space shows the
  answer, 1 to 4 grades.
- **Feathers**: `FeatherBoard` shows «N plumas», the last seven days filled or empty and «Una pluma por cada día que
  repasas.»; the header's feather link is named «Plumas: N días seguidos». Neither is drawn with no account or no
  connection.
