# Reading dictionary — specification

> **For the implementing agent:** section 1 is the contract and section 4 fixes
> the stack. If something is not in section 1, it does not get built. This
> document makes no implementation decisions: how each requirement is satisfied
> is decided at implementation time, as long as the non-functional requirements
> hold.

---

## 1. Specification

### Context

A person reads English on paper and hits a word they do not know. The phone is
already in the other hand. The app is a dictionary that remembers: it is opened
mid-sentence, typed into, read, and closed, dozens of times in one sitting, on a
bus or in a bed, often with no connection.

The central unit is the **headword**: an English entry with its senses, its part
of speech, its IPA and its Spanish translations. The dictionary is shipped with
the app and installed onto the device, so that looking a word up is a local
lookup and not a request.

A whole sentence is a second, rarer path. It is translated by the device when
the device can, and over the network when it cannot.

What the reader looks up is recorded on the device, can be copied to their
account, exported, and reviewed with spaced repetition.

Interface language: Spanish. Source language of the dictionary: English.

### Scope

The box and the answer, the record of what was looked up, its copy to an
account, the review, and the dictionary on the device.

**Out of scope:** books, reading sessions and notes. None of this gets built,
and no schema, table or column is "prepared for" it.

### Functional requirements

#### The box

- [x] **RL-77** — The app opens on one search box at the top of the column. It has focus, so the keyboard is up from
  the start, and it answers as the person types.
- [x] **RL-02** — The box takes a word or a whole sentence. The person never picks a mode and never sees one.
- [x] **RL-03** — The typed string is looked up whole in the local dictionary first, so a multi-word entry such as
  `give up` answers as a word. It is treated as a sentence only when that lookup misses **and** the string has more
  than one token.
- [x] **RL-07** — Autocomplete appears only while the string is being treated as a word. A sentence never raises it.
- [x] **RL-18** — While the string is being treated as a word and the typing has not settled, a panel under the box
  offers up to six headwords that begin with it, each with its main translation and a quiet note («Ya la buscaste»,
  «frase»). Choosing one answers it; ↑ ↓ move, Enter opens the lit row, Esc closes the panel until the text changes.
  The offer withdraws once the typing settles.
- [x] **RL-101** — The empty box offers something to tap instead of a blank page: the reader's latest searches (up to
  nine, the first one large with its translation and, when there is one, the reader's own phrase that holds it), or a
  few examples («Prueba con») before there are any. A tap fills the box as typing would.
- [x] **RL-80** — Opening, reloading or returning to an address that already carries the query (`/?q=book`) answers
  it again but records no lookup; only what the reader types or follows a link to is a lookup.

#### The word

- [x] **RL-04** — A headword's answer shows every sense the dictionary carries for it, grouped by part of speech,
  each with its IPA when one exists and its Spanish translations (RL-82).
- [x] **RL-43** — Those groups are ordered by how often the word is really used in each part of speech: `grudge`
  answers «rencor» before its rare verb, and `leave` answers «dejar» before «permiso». The frequency is a table built
  once from SUBTLEX-US with part-of-speech information (CC BY-NC-SA 4.0; `npm run pos:build`), read on the device and
  never a request. The derived table carries the same licence, its credit is on `/cuenta`, and the app stays
  non-commercial while it ships it. A headword the table has no row for keeps the dictionary's order. Where a
  reader's book disagrees with film subtitles the order is wrong; RL-87's suffix rule covers the inflected forms.
- [x] **RL-51** — A headword whose senses carry more than one pronunciation answers in one block per pronunciation,
  its IPA named once at the block's head, and RL-43's order governs the parts of speech **inside** a block. `row`
  answers `/rɑː/` — «remo, fila, remar» — and `/ɹaʊ/` — «pelea, pelear» — as two blocks. It is answered from the
  device and touches the network on no keystroke.
  - **Two pronunciations are compared on their sound, never on their spelling.** Syllable dots, tie bars,
    parentheses, spacing and the secondary stress mark are dropped before the comparison, and the primary stress
    mark is dropped **at position 0 alone**: inside the word it is the distinction (`imprint` `/ɪmˈpɹɪnt/` against
    `/ˈɪm.pɹɪnt/`). What is drawn is always the IPA the asset carries; the normalised form decides grouping and
    nothing else.
  - **Measure this on the normalised headword and on `groupFor`'s order, never on the raw asset.** Of 58,944
    indexed headwords, **171 carry more than one pronunciation** and **24 of those interleave** in the order the
    screen draws. **19 headwords split on notation alone and draw no block**: `buffalo`, `calliope`, `canton`,
    `daisy`, `facebook`, `flora`, `god`, `ham`, `hope`, `iron curtain`, `john`, `majesty`, `mass`, `mercury`, `o`,
    `roger`, `thanksgiving`, `trinity` and `tyre`.
  - **Two headwords carry a sense with no IPA at all: `can` and `pace`** (acronyms folded into the word). Those
    senses gather into a block drawn last with no IPA line of its own.
  - The block that leads is the one holding the sense RL-43 already put first. One pronunciation is no grouping, and
    the per-word breakdown of a phrase never groups.
  - The voice control names, in its label, the pronunciation it speaks: the leading block's.
- [x] **RL-26** — A headword's answer can be heard. The device speaks it with the voice the browser already carries,
  so a headword with no IPA (27,899 of 64,258 entries) is spoken exactly like one that has it. No audio file ships
  and none is fetched.
- [x] **RL-35** — The answer to a word comes whole from the device and never waits on the network: with a connection
  or without one, the same text appears at the same speed, and no keystroke ever leaves the device. What the network
  can add afterwards is decoration: it arrives late, arrives only sometimes, and its absence never changes the answer
  or delays it.
- [x] **RL-41** — A word whose dictionary entry carries **no definition at all** (12,670 of 64,258 entries) is given
  one over the network: one English sentence in the dictionary's register, marked as generated. It is decoration
  under RL-35, resolved the first time someone looks that word up and cached for every reader. A word that already
  has a definition never asks for one.
- [x] **RL-45** — A dictionary answer that is thin — at most four translations, and either more than one sense or no
  definition at all — is completed over the network. What arrives is added underneath what the dictionary said and
  marked as coming from the network; it never replaces it.
- [x] **RL-82** — In the answer, a sense's main translation leads large and up to three more follow on the same line
  after « · »; in the word's history the first three show on one comma-separated line. «ver N más» opens the rest.
  A row of `/registro` keeps the main translation alone, so the row stays one line.
- [x] **RL-83** — The lead translation of a sense, and the order of its first three, are chosen by one paid model
  pass run by hand, offline (`scripts/pick-translations.ts`), and kept in the committed `scripts/translation-picks.json`,
  keyed by headword, part of speech and a hash of the glosses. A lead a person reviewed (`LEADING`) outranks the picks.
  Beneath them, a translation that a Spanish word-frequency list does not vouch for (none of its content words among
  the 20,000 commonest; hermitdave/FrequencyWords, OpenSubtitles 2018, CC BY-SA 4.0, credited on `/cuenta`) moves
  behind the rest. The order is written into the dictionary asset at build time (payload version 4); the build, CI
  and the tests read the picks and never call a model. `run` leads with «correr», `time` with «tiempo».
- [x] **RL-84** — A sense carrying a field or register label folds behind «Ver N sentidos poco usados» only while a
  common sense stands and only when its part of speech is also the less frequent one by SUBTLEX; a labelled sense of
  the most frequent part of speech stays in view (`blind` as an adjective).
- [x] **RL-28** — When a search finds nothing and the word looks like a typo of one the dictionary has, the answer
  offers the words it might have been, and reaching one of them is a tap. The suggestion is computed on the device and
  touches the network on no keystroke.
- [x] **RL-86** — When a search finds nothing the dictionary can place, the word is answered over the network on its
  own, and the reader asks for nothing. The dictionary places a word when it has an entry, resolves a lemma through
  inflection (`lingered`, `went`, `children`) or finds a headword one edit away (`recieve`): those words spend no paid
  call. Beside a one-edit correction the reader may still ask for the typed word with «Buscar «…» en internet». The
  answer carries the word's translations and its definition, says it did not come from the dictionary, and says
  plainly when it could not be produced. A hyphenated string the dictionary has no entry for reaches this answer like
  any other word.
- [x] **RL-87** — The form the reader typed leads the answer under its own heading, and the headword it inflects from
  sits named as such, with its own sense groups, right under the form's first group: `left` answers its own first
  group and the `leave` block follows it. The network is not asked for the form. An exact entry the reader typed on
  purpose wins the top of the screen: `bed` answers as `bed` and offers nothing. When the form's suffix pins a part of
  speech — only a verb takes `-ing` or `-ed`, only an adjective takes `-ly` — that group leads the headword's own,
  ahead of any frequency order. It is answered from the device.
- [x] **RL-59** — A function word typed alone, and a sentence the app cannot translate, lead with the translation of
  a hand-written table of about a hundred words, each with its common sense: `it` reads «eso, lo», not «tecnología de
  la información». The dictionary's own answer sits underneath, folded behind one control; a table word the
  dictionary has no entry for shows its table line alone. Case and surrounding spaces do not matter. It answers from
  the device.

#### The sentence

- [x] **RL-08** — A sentence is translated by the device's own translator when the browser offers one and it is
  ready. Whether it does is asked of the browser at runtime, on every open, and never inferred from the browser's
  name or version.
- [x] **RL-09** — When the device offers no translator, the sentence is translated over the network, and the answer
  says the translation came from the network. One route handler holds the provider's identity and any key off the
  client and makes the provider a one-file change. Nothing on the word path passes through it.
- [x] **RL-60** — Over the network a sentence is translated by the paid model the word routes use, each call counted
  against the shared daily cap; the model replies with the translation alone, and an empty reply or an echo of what
  was typed is refused. At the cap, with no key, or when the model fails, MyMemory's public memory answers: when its
  best pick is unusable — empty, the quota warning, or an echo — the usable `matches` candidate of highest `match`
  score answers, and only when none is usable does the route answer 502.
- [x] **RL-64** — A translation MyMemory supplies passes a word list of sexual and obscene terms, Spanish and English,
  before the reader sees it. The list matches whole words, case and accents aside, on the top pick and on every
  `matches` candidate; a blocked candidate is as unusable as an empty one, and when none is clean the reader reads «No
  se pudo traducir». The paid model's answer is not filtered.
- [x] **RL-10** — While the device's translator is downloading what it needs, the interface says so and the box stays
  usable.
- [x] **RL-11** — When the device has a translator that is not yet installed, that sentence is translated over the
  network and a single control offers to install the translator. Activating it starts the download; every sentence
  after it is translated on the device. A person who never activates it keeps getting network translations.
- [x] **RL-46** — A sentence answered by translation also names the terms in it that are not obvious and says what
  they are. The app picks which terms earn a note.
- [x] **RL-54** — A string of two or more words that the dictionary has no entry for is answered as a sentence: it
  goes to translation (RL-09) and, when that fails, to RL-59's answer. A string of more than 60 words is not sent
  anywhere: the app names how many words it holds and asks for one word, or a sentence of up to sixty.

#### The payload

- [x] **RL-12** — The dictionary is fetched once, as a static asset, and installed onto the device. Its progress is
  shown and the box stays typeable throughout.
- [x] **RL-13** — An interrupted install leaves no partial dictionary. The next open finds the dictionary whole or
  absent, never in between, and starts it again from zero.
- [x] **RL-33** — The dictionary's source, its edition and its CC BY-SA 3.0 licence are named in the «Información»
  tab of `/cuenta`, linking to the source and to the licence text, and stating that what the app ships is a
  reformatted extract distributed under the same licence. The tab reads without signing in.

#### The record

- [x] **RL-76** — A lookup a reader settles on is recorded on the device. It is recorded answered when it found
  something: an entry in the dictionary, a translation for a sentence, or the network's answer for a word the
  dictionary cannot place (RL-86). A word whose network answer failed or never arrived, and a sentence that could not
  be translated, are recorded **pending**. A word left while suggestions stood in its place, and a sentence over 60
  words, leave no row. When the network comes back, each pending row not yet asked that day is asked once — a paid
  call under the shared daily cap — and takes its answer; one the network still cannot answer stays pending until the
  next day. A pending row stays on its device and is left out of the Anki file; it travels only once answered. A row
  holds what was typed, whether it was a word or a sentence, the headword it reached when an inflected form was
  typed, and when. Nothing edits a row but the answer a pending row takes. The record is never read on the path that
  answers a lookup.
- [x] **RL-34** — A row keeps the word, its translation cut to 120 characters and at most 3 senses, and how the answer
  was reached; the reader reads the record inside the app.
- [x] **RL-90** — A word the network answered (RL-86) is recorded with its translations and its definition when it
  carried one, each cut to what the copy admits. Its page on `/registro` draws that answer from the device, with or
  without a connection, and the answer travels in the copy with the row.
- [x] **RL-56** — `/registro` lists one row per headword the searches reached — the lemma when an inflected form was
  typed, the typed string when no headword was reached — case-insensitive. Rows sit under the day of their last search
  («Hoy», «Ayer», then weekday and date), newest day first and the most searched first within a day, fifty at a time
  with «Ver más». Tapping a row opens the word's page: every search of every form with its date, «Tu historia» and its
  answer.
- [x] **RL-63** — `/registro` can be narrowed by typing. A field above the list keeps only the rows whose word, a form
  searched under it, or its translation contains what was typed, case and accents aside; a line says how many are
  shown, and a typing that matches nothing says so. Three segments narrow it too: all, the ones in learning, the
  phrases. Returning from a word's page finds the list as it was left. It reads the device's record alone.
- [x] **RL-98** — On a desktop (1024 px and up) the `/registro` list is a table with column names: the word, its
  translation, its state («Aprendiendo» when the review holds a card for it, else a dash), how many times it was
  searched and the time of its last search. On a phone the same rows keep the word, the translation, the count and
  the menu. The page's lead card holds the title, the «Descargar» menu — the record's file, the Anki file and, after
  a hairline, «Vaciar el registro» — the filter and the segments; beside it a card offers «Repasar N» when something
  is due.
- [x] **RL-99** — A row of `/registro` is deleted from its «⋯» menu, «Quitar del registro», after a question. The row
  leaves this device and, with the copy on, the account's copy (RL-70).
- [x] **RL-61** — With no connection, everything the record points at opens from the device once the app has been
  opened a second time: «Información» on `/cuenta` as well as its account tab, and any row of `/registro` on its
  word's page. A word that is not in the record says so on the same page; no address inside the app lands on the
  browser's offline page.
- [x] **RL-96** — The record can be exported as a file the reader saves: every recorded search, with its date and the
  headword it reached, in a documented and versioned JSON shape, which is the complete copy. The Anki CSV (RL-92) is
  offered beside it. The export is reached from `/registro`, never from the search screen, and nothing triggers it on
  its own.
- [x] **RL-95** — The exported file includes the review: a `review` object with the `cards` and the `senses` the
  device holds, under `exportSchema` 2. `exportedAt`, `recordSchema` and `rows` stand where version 1 had them, so a
  reader of version 1 (RL-27's server among them) still reads it, and a version 1 file reads as a record with no
  review.
- [x] **RL-92** — The CSV for Anki is the card the app draws. Front: the word, or the phrase. Back: the sense the app
  draws for the word (the one the reader chose, else RL-91's default), its part of speech, up to three translations
  and its definition when it has one; for a phrase, its translation; and under it the reader's own sentence, with the
  word set apart, when there is one. A word the device cannot draw a sense for, because it holds no dictionary, goes
  out with the translation line the record kept, and the export says so. The file is Basic front/back importable:
  UTF-8, every field quoted, a line break inside a card is `<br>` (`#html:true`, what a person typed is escaped).
  After a download the export says how many words stayed out and why; with no card to give it offers no file.

#### The review

- [x] **RL-78** — `/repaso` reviews the words and the translated phrases of the record, scheduled by FSRS; a phrase
  still waiting for its answer or never translated stays out. A card shows the entry, «Mostrar respuesta», then «Otra
  vez» · «Difícil» · «Bien» · «Fácil», each naming its interval. The back of a word shows one sense (RL-85) with its
  part of speech and its definition when it has one; a phrase shows its translation. Where the review mixes words and
  phrases it counts «entradas». The cards live on the device (`reading-review`).
- [x] **RL-85** — A card draws one sense of the word: the one the reader marked «Aprender» in the answer (the marked
  sense then reads «✓ Aprendiendo»); with none marked, RL-91's default. The mark is kept on the device beside the
  cards. A word with a single sense offers no mark.
- [x] **RL-88** — The review brings in at most 20 new entries a day, fixed. When the cap held entries back, the
  finished screen says how many wait for tomorrow.
- [x] **RL-91** — The session behaves like Anki's. (1) A learning step due within the next 20 minutes is asked again
  in the same session: the session never says «Terminaste por hoy» while one is due in that span; it says «Vuelve una
  en N min» and presents the entry when it is due, with no reload. (2) The queue is built again on every reload and
  when the tab regains focus, and the card on screen never changes under the reader. (3) With no marked sense, the
  card draws the headword's first sense when the dictionary ranked its senses by use (RL-43) or the typed suffix did
  (RL-87); otherwise its first common noun (`tree` is «árbol», not «enarbolar»). The word's page leads with the same
  sense. (4) With an empty record the finished screen offers «Buscar una palabra». A word asked for alone with
  `?palabra=` keeps the short return.
- [x] **RL-93** — The review travels with the account. With the copy confirmed (RL-73), this device sends up its cards
  and marked senses and brings down the ones its other devices hold. One version is kept per word or phrase, by its
  key (the lemma reached, or the form as normalised): the one with the later moment of its last review, its mark or
  its deletion wins, whole; the half a newer version lacks is kept from the older. A word deleted from `/registro`
  deletes its card and its sense here and in the copy, on every device. Emptying the record on this device alone
  empties its cards here alone; emptying the copy too empties the account's cards. A reader holds at most 20,000
  entries in the copy. With no account the review never leaves the device.
- [x] **RL-94** — The app says where the review lives: `/cuenta`, in its copy section, says it travels with the
  account when the copy is on or about to be confirmed, and that it lives only on this device with no account; the
  question before «Vaciar el registro» says the same for the choice it offers.
- [x] **RL-102** — The review keeps a streak in feathers: one feather per local day with at least one graded card.
  With a signed-in session each grade marks the reader's own local day in the account (`reading.review_days`, once a
  day). `/repaso` shows the streak, which counts while it ends today or yesterday, and the last seven days filled or
  empty; the header shows a feather link to the review named for the streak. With no account or no connection
  neither is drawn. Emptying the copy too deletes the days.

#### The account and the copy

- [x] **RL-69** — Access is by invitation only. Public sign-ups are off in Supabase Auth, and the server refuses a
  sign-in for an email not on the allow-list before any email is sent («Este correo no tiene invitación a
  WordBook»). The list is one for every app of the monorepo, `access.allowed_emails`, which WordBook reads and writes
  as the view `reading.allowed_emails`: an address added once, by hand (`npm run allow-email -- <address>`, which also
  creates its confirmed Auth user) or by a HomeFund invitation, may sign in to HomeFund, Nodex, TimeLog and WordBook.
- [x] **RL-22** — A reader can keep their record in an account of their own: what this device records is copied to
  that account, and what their other devices recorded comes down to this one and stays in its local record. It is a
  copy: a lookup is still answered from the device, with an account or without one, online or offline.
- [x] **RL-73** — With an account open on the device, nothing of the record leaves it until the reader confirms the
  copy to that account, by its address, with one tap. From then on it sends up what this device already had and
  brings down what the others recorded, with no further act. When the device last copied for another reader, it sends
  up only what is searched after this confirmation. Signing out stops it. A retired device offers no copy until the
  reader signs out and signs in, and then it copies as a new device. The reader signs in with the six-digit code the
  email carries, typed on the same device; the email's link works only in the browser that asked for it (PKCE). A code
  that does not let the reader in says whether it is wrong or expired or our side did not answer, and nothing verifies
  it twice on the reader's behalf.
- [x] **RL-74** — On the code step, «Pedir otro código» sends a new code to the same address without typing it again,
  once a countdown of Auth's wait between sends has run out; the new code replaces the last. A send Auth refuses does
  not count against the daily caps.
- [x] **RL-75** — The daily sign-in mail cap counts per requesting caller, per address and caller together, and per
  address with a ceiling of 10, so a stranger cannot spend the owner's mails. Code attempts are capped per caller and
  per address too.
- [x] **RL-89** — In production, with no `CLIENT_KEY_SALT`, the sign-in mail is refused (`sendFailed`) and the paid
  routes answer 204: without the salt no cap counts a caller. Outside production the action stays open.
- [x] **RL-49** — A sign-in link that does not let the reader in says which of the two things went wrong: a link
  spent or expired is named as such and the reader asks for another; a verification that never completed is named as
  ours and the reader opens the same link again. Nothing verifies again on the reader's behalf.
- [x] **RL-67** — When sending a sign-in code times out, the screen says the code may have been sent, before the
  reader asks for another.
- [x] **RL-70** — The copy never edits a row. A row names the device that recorded it and the number it carried
  there, so copying it twice does not duplicate it, going up or coming down, and what one device copies never
  overwrites what another wrote. An interrupted merge leaves the record whole: what came down is valid, what did not
  comes down next time. It deletes in three ways. Retiring a device deletes the searches that device had copied and
  that device stops syncing; what already came down to another device stays there, and the app says so before
  confirming. A row deleted from `/registro` (RL-99) leaves the copy and leaves a mark for each of its searches, so
  every device drops them on its next pull and none sends them up again. «Vaciar el registro» empties this device
  alone, or this device and the account's copy; the account's copy left standing comes back to a device that signs
  in afterwards.
- [x] **RL-25** — `/cuenta` lists the devices that have copied to the account: which one is in the reader's hand,
  when each was last seen, and how many searches it has copied. The reader can retire any of them, their own
  included.
- [x] **RL-103** — `/cuenta` says the browser may delete the record when space runs short and offers to ask the
  browser to keep it (persistent storage); when the browser refuses, it suggests installing the app on the home
  screen.
- [x] **RL-27** — A local server, which the reader starts on their own machine (`npm run mcp:serve`), offers the
  exported file to an MCP client: the most looked-up words, the most recent ones, and the full history of one word.
  It only ever reads the file. It is not part of the deployed app.
- [x] **RL-100** — The deployed app answers MCP at `/mcp`, for Nexus Desktop and any client that holds the reader's
  Supabase access token (`Authorization: Bearer`, the sign-in shared with HomeFund, Nodex and TimeLog): an invited
  reader's token opens it, anything else answers 401, and Auth or the allow-list not answering answers 503. It reads
  and writes the account's copy as that reader, under the copy's own policies. Three tools: `search_words` and
  `get_word` read (`readOnlyHint`) the saved words with their latest translation and definition, one word's searches
  and the reader's phrases that carry it; `save_word` adds one search, as a word the network answered (RL-90) and,
  when given, the sentence the reader read it in with its translation, as a phrase the reader translated, so the
  review takes it. The saves are recorded by one device per reader, «Claude, desde otras apps» in the device list,
  under the copy's daily cap; retiring it removes what it saved. The word is saved as the caller names it. A
  `save_word` whose request `_meta` carries `"nexus/commandId"` (a UUID) runs once for that reader: a later call with
  the same id answers the first call's exact result without saving again, and the save and its command commit
  together. An id that is not a UUID, or one already used by another tool, is refused in Spanish and saves nothing;
  each refusal answers `{ error, code }`, `code` being `badCommandId`, `otherTool` or `failed`. Commands are kept at
  least 30 days per reader in `reading.mcp_commands`. A read ignores the id.

#### The shell

- [x] **RL-16** — The app opens with no connection and shows its box, and it can be launched from the phone's home
  screen without a browser around it, from the second open onwards: the first open needs the network to deliver the
  app itself.
- [x] **RL-97** — Below 1024 px a bottom bar holds Buscar, Registro and Cuenta, and `/cuenta` holds the theme control
  and «Todas las apps» (the Nexus portal). From 1024 px a fixed header across the top holds the app's mark and name,
  those three sections and «Todas las apps», the feather link (RL-102) and the theme control. From 1280 px the search
  screen is a 720 px reading column and a 320 px margin, 64 px apart; below that the margin stacks under the field.
  The column holds the field and the answer: the headword, its sound when it has one, «Escuchar» and the number of
  senses, then every sense in one order ruled by hairlines, never boxed. A sense shows its part of speech (numbered
  only when the word has two or more), its translations (RL-82), its definition, and one control on the right:
  «Aprender», or «✓ Aprendiendo» (RL-85). The margin holds the day's review (a count and «Empezar») and, for an
  answered word, «Tu historia» and «Frases con ella». The review is a 720 px column with the feathers beside it. The
  look is `docs/wordbook/DESIGN.md`'s.

### Non-functional requirements

- [x] **RNL-01** — A word lookup answers in under 10 ms with the dictionary installed. The 10 ms is the lookup
  itself: the worker round trip, from the message posted to the answer received. Keystroke to painted answer is a
  larger number this requirement does not govern.
- [x] **RNL-02** — Every string a person reads comes from the message catalogue. The interface is Spanish. ESLint's
  `copySyntax` rule enforces it over screens, primitives and the layout.
- [x] **RNL-03** — The app holds at a 360 px viewport: no horizontal overflow, no overlapping control, no tap target
  under 32 px on its shorter side. It is used one-handed, standing, holding a book. At a wide viewport the reading
  column keeps a maximum measure, so at 1440 px the box and the answer read as a column rather than the full width.
- [x] **RNL-04** — The dictionary asset is built from its source by a script kept in the repository
  (`npm run dict:build`), and the build records the source URL, the edition, the licence and the entry counts beside
  the asset (`public/dictionary/manifest.json`).
- [x] **RNL-05** — The sentence path never fires on a keystroke: it waits for the typing to settle, does not fire
  below a minimum number of tokens, never fires twice for the same text, and cancels a request already in flight when
  the text changes. The word path is never throttled and never delayed.
- [x] **RNL-06** — Recording a lookup never delays, blocks or fails a lookup. The write is never awaited on the path
  that produces an answer, a failure to write is swallowed, and the record's storage is a separate database from the
  dictionary's.
- [x] **RNL-07** — The reader chooses light or dark, and the choice is remembered on the device and applied before the
  first paint. The app opens in the system's mode until a choice is made. On a phone the choice is «Claro» /
  «Oscuro» on `/cuenta`; from 1024 px it is an icon in the header that switches to the other mode.
- [x] **RNL-10** — A reader's rows in the account are read and written by that reader alone. The access policies in
  the database decide it, not the query, and they are proved by driving them. No service path evades them.
- [x] **RNL-11** — The copy is never on the read path: with no account the copy opens not one connection, and the box
  opens, focuses and answers the same; with the box in view not one request leaves while typing; the copy fires only
  when the reader confirms or retries it, when the tab is hidden, once each time the reader opens `/registro` or
  `/cuenta` with the copy on, or once right after the reader deletes a row with the copy on; and a lookup answers in
  the same time with a ten-thousand-row merge in flight as without one.
- [x] **RNL-12** — Exporting never touches the read path: the file is built on a screen that is not the box, and with
  the export never opened the app behaves exactly as without it. «Descargar para Anki» may start one dictionary Worker
  over the copy already installed, for that download alone; it never downloads a dictionary. Opening `/registro`
  starts none.
- [x] **RNL-13** — A screen that waits on the server (`/cuenta`, `/registro`) draws its shape once the wait passes
  200 ms, with its real title; a control that calls the server says what it is doing and takes no second press until
  it answers.

### Retired codes (never reuse)

RL-01, RL-05, RL-06, RL-14, RL-15, RL-17, RL-19, RL-20, RL-21, RL-23, RL-24, RL-29, RL-30, RL-31, RL-32, RL-36, RL-37,
RL-38, RL-39, RL-40, RL-42, RL-44, RL-47, RL-48, RL-50, RL-52, RL-53, RL-55, RL-57, RL-58, RL-62, RL-65, RL-66, RL-68,
RL-71, RL-72, RL-79, RL-81, RNL-08, RNL-09.

---

## 2. Model and invariants

### The source

The dictionary is one published edition of one published file. These are
measurements taken from it, not estimates:

| Fact | Value |
|---|---|
| Source | `https://download.freedict.org/dictionaries/eng-spa/2025.11.23/freedict-eng-spa-2025.11.23.src.tar.xz` |
| Format | TEI XML |
| Edition | 2025.11.23 |
| Licence | CC BY-SA 3.0 |
| Entries carrying a Spanish translation | 64,258 |
| Distinct normalised headwords | 58,944 |
| Entries carrying IPA | 36,359 |
| Multi-word entries | 16,112 |
| Extracted payload (version 4) | 8,389,571 bytes = 8.0 MiB raw |

Every figure in this table is read from `apps/wordbook/public/dictionary/manifest.json`, which the
build writes beside the asset. Re-read it after a rebuild; do not carry a number forward.

The 16,112 multi-word entries are why RL-03 looks the whole string up before it
counts tokens: `give up` is a headword, not a sentence.

### On the device

IndexedDB, three databases: `reading-dictionary` (the installed payload, one copy), `reading-log` (the record's
`lookups` and the copy's `sync` state) and `reading-review` (the review's cards and marked senses).

### In the account (schema `reading`, Supabase Postgres)

| Table | Holds |
|---|---|
| `lookups` | The copied rows: reader, device and local number (the row's identity), when, text, normalised form, kind, outcome, headword, translation, definition, origin, record schema. |
| `lookup_tombstones` | The mark a deleted row leaves for every device (RL-70). |
| `devices` | Each device that copies: label, first and last seen, retired. |
| `review_entries` | One review version per reader and key: its moment, card, marked sense, or its deletion (RL-93). |
| `review_days` | The reader's local days with a graded review (RL-102). |
| `mcp_commands` | The answered `nexus/commandId`s of `/mcp` (RL-100). |
| `allowed_emails` | A view over the shared `access.allowed_emails` (RL-69). |
| `word_texts` | The cached generated definitions and network translations of a headword (RL-41, RL-45). |
| `word_answers` | The cached network answer for a word the dictionary cannot place (RL-86). |
| `phrase_notes` | The cached notes of a translated sentence (RL-46). |
| `model_spend`, `client_spend` | The day's paid calls, overall and per caller, that the caps count. |

The `example_en` / `example_es` columns of `lookups`, `word_texts` and `word_answers` are left from a retired
feature (RL-42): the app draws no example.

### Invariants

Rules the model must always guarantee, regardless of how they are implemented:

- The dictionary is data, never state. Nothing the reader does mutates it.
- A headword is a group of senses, never a row. Its senses, its parts of speech,
  its pronunciations and its translations answer together or not at all.
- A word's answer never touches the network (RL-35). Its decoration (RL-41, RL-45) does, and only with a connection,
  through a route handler of this app's own, never straight to a third party.
- The payload is installed whole or not at all. There is no partial dictionary
  a lookup could read from.
- The interface never asserts a browser capability it has not asked for at
  runtime.
- The device holds exactly one copy of the payload.
- The record gains rows on its own; only the reader removes one (RL-99) or empties it (RL-70), on the device and in
  the copy alike. A row is identified by the device that wrote it and the number it carried there.

---

## 3. Architecture

A Next.js application whose data lives on the device.

Principles, not recipes:

- **The read path has no backend for its text.** The dictionary ships as a static asset and is read locally; a word's
  answer touches the network on no keystroke (RL-35). The server surfaces are off that path: the sentence translation
  (RL-09); the copy of the reader's record and review (RL-22, RL-25, RL-93), on the same Supabase as `apps/homefund`
  in a schema of its own, used only once the reader opened an account on purpose; the word's decoration and the
  unlisted word (RL-41, RL-45, RL-86), which reach the network only after the text is drawn; and `/mcp` (RL-100).
  Each third-party request goes through a route of the app's own, so no third party learns which word a reader looks
  up.
- **The server surface is ten route handlers, five pages and one file of server actions, and nothing else.**
  - `app/api/translate/route.ts` — the sentence path (RL-09, RL-60, RL-64).
  - `app/api/log/sync/route.ts`, `app/api/log/clear/route.ts` and `app/api/devices/route.ts` — the copy, its wipe,
    and the devices that hold it (RL-22, RL-25, RL-70, RL-93). The sync route carries the rows, the deletion marks and
    the review's versions in one request and one answer. They answer only a request with a session; with none they
    answer 401 without opening a connection.
  - `app/api/review/days/route.ts` — the review's days (RL-102); 401 with no session.
  - `app/auth/confirm/route.ts` — landing the sign-in link (RL-49, RL-73).
  - `app/mcp/route.ts` — MCP over the account's copy (RL-100).
  - `app/actions/account.ts` — the server actions of `/cuenta`: the sign-in request (RL-69, RL-75, RL-89), the code
    check (RL-73) and sign out.
  - `app/api/word/text/route.ts` — a definition for the entries that carry none and the network translations of a
    thin one (RL-41, RL-45). Answers with no session, caches what it resolves, and answers with nothing rather than a
    provider's error.
  - `app/api/word/unlisted/route.ts` — a word the dictionary cannot place (RL-86).
  - `app/api/phrase/notes/route.ts` — the notes of a translated sentence (RL-46).
  - `app/page.tsx`, `app/registro/page.tsx`, `app/registro/[palabra]/page.tsx`, `app/repaso/page.tsx` and
    `app/cuenta/page.tsx` — the box, the record, a word's page, the review and the account. The record and the review
    are read on the device; `/cuenta` reads the session and queries nothing.
- **The paid model routes share one daily budget.** `WORD_TEXT_DAILY_CALL_CAP` is the on-switch: unset, the model
  routes answer 204 and generated text is off. Every model call claims the same `reading.model_spend` row;
  `PHRASE_NOTES_DAILY_CALL_CAP` is a lower ceiling the notes route alone stops at; per-caller caps count against
  `reading.client_spend`. A cap that bites costs the reader nothing: the answer RL-35 draws stays.
- **The word's text never passes through any of them.** That is what to check before adding a route: not how many
  handlers exist, but whether the answer's text still touches none of them (RL-35, RNL-11).
- **The local MCP server (RL-27) is not part of the deployed app.** It is a script the reader runs on their own
  machine over the exported file (RL-96); nothing about it ships or runs on Vercel.
- **IndexedDB is the durable payload cache.** It is the only store with the volume for 8.0 MiB and the transaction
  boundary RL-13 needs to make the install whole-or-nothing.
- **A Worker is the query engine.** The dictionary is parsed and searched off the main thread, so that RNL-01 and
  RL-77 hold on the same keystroke.
- **A service worker caches the shell**, and only the shell: everything except the payload and the API routes. The
  payload has its own store and its own progress; a route never answers from a cache.
- **Migrations** live in `apps/wordbook/db/migrations` (drizzle-kit, journal of its own) and are applied to
  production by hand with `npm run db:migrate`; the Vercel build runs none.

---

## 4. Stack

| Need | Choice | What it saves |
|---|---|---|
| Framework | **Next 16.4.6** | Routing, the static payload, and the route handlers. |
| UI | **React 19.2.8**, **react-dom 19.2.8** | The version Next 16 pairs with. |
| Language | **next-intl 4** (`^4.13.7`) | The Spanish catalogue RNL-02 requires, with date and number formatting. |
| Validation | **Zod 4** (`^4.4.3`) | One schema serves a route's input and its types. |
| Components | **Radix Themes 3** (`@radix-ui/themes ^3.3.0`) | Layout, typography, controls and theming as components with props, one stylesheet, no build step. |
| Icons | **lucide-react** (`^1.34.0`) | An icon set, chosen independently of the component library. |
| Postgres | **postgres 3 + drizzle-orm 0.45** (`^3.4.9`, `^0.45.2`) | The account's copy over the Supabase HomeFund already has, with the same client and ORM. |
| Auth | **@supabase/ssr 0.12** (`^0.12.5`), **@supabase/supabase-js 2** (`^2.112.4`) | The cookie session and the code sign-in; supabase-js also serves `allow-email`. |
| Shared auth | **@repo/supabase-auth** (workspace `*`) | The cookie session and claim verification the apps share. |
| MCP commands | **@repo/mcp-commands** (workspace `*`) | The once-only `nexus/commandId` store the apps share (RL-100). |
| MCP | **mcp-handler 2** (`^2.4.0`), **@modelcontextprotocol/server 2** (`^2.4.0`) | `/mcp` (RL-100): the protocol, the transport and the bearer door. |
| Environment | **@t3-oss/env-nextjs** (`^0.13.11`) | Fails at build time on a missing variable, not in production. |
| Spaced repetition | **ts-fsrs 5** (`^5.4.2`) | The FSRS scheduler of the review (RL-78). |
| Types | **TypeScript 5**, with **@typescript/native-preview** (dev) | `tsgo` checks the project in seconds. |
| Lint | **eslint 9**, with **eslint-config-next 16.4.6** (dev) | The rules the framework's conventions need, plus RNL-02's `copySyntax`. |
| Migrations | **drizzle-kit 0.31** (`^0.31.10`, dev) | The `reading` schema versioned in the repository. |
| Browser verification | **Playwright** (`@playwright/test ^1.62.1`, dev) | The offline open, the install progress, the 360 px viewport and the tap targets. |
| Harness registry | **@repo/harness-registry** (workspace `*`, dev) | Records every identity and run a suite creates, so a purge names only its own rows. |
| Script runner | **tsx** (`^4.23.12`, dev) | Runs the dictionary build, the checks and the scripts under `node --import tsx`. |
| Type packages | **@types/node** (`^22`), **@types/react**, **@types/react-dom** (`^19`, dev) | The types `tsgo` and `eslint` read. |
| TEI parse | **fast-xml-parser** (`^5.11.1`, dev) | Streams the source TEI into the payload; build time only, never in the bundle. |

The local MCP server (RL-27) is hand-written JSON-RPC over stdio and uses no SDK.

### Do not install

| Library | Use instead |
|---|---|
| Any client-side database or ORM | IndexedDB directly: the payload is one store, read-only after install. |
| Tailwind, shadcn/ui | Radix Themes and `app/theme.css` are the system. |
| Zustand / Redux | State is one worker and a few hooks. |
| `localStorage` for the payload | IndexedDB: 8.0 MiB does not fit and would not survive. |
| A wrapper library around IndexedDB | The stores are small modules in `lib/`. |
| Workbox, or any service-worker framework | `public/sw.js` is short, and caching a hashed build output needs no library. |
| Any NLP or stemming package | The inflection module is a few hundred lines and a table. |
