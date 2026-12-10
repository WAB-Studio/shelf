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

Interface language: Spanish. Source language of the dictionary: English.

### Scope

This slice is the box and the answer: look a word up, look a sentence up, and
have the dictionary on the device.

**Out of scope:** books, reading sessions and notes. None of
this gets built, and no schema, table or column is "prepared for" it.

### Functional requirements

#### The box

- [x] **RL-77** *(successor of RL-01)* — The app opens on one search box at the top of the column. It has focus, so the keyboard is up from the start, and it answers as the person types. Decided by the user 2026-10-30. Proven by `e2e/word.spec.ts`, «RL-77: the box holds the focus».
- [x] **RL-02** — The box takes a word or a whole sentence. The person never picks a mode and never sees one.
- [x] **RL-03** — The typed string is looked up whole in the local dictionary first, so a multi-word entry such as `give up` answers as a word. It is treated as a sentence only when that lookup misses **and** the string has more than one token.

#### The word

- [x] **RL-04** — A headword's answer shows every sense the dictionary carries for it, grouped by part of speech, each with its IPA when one exists and all of its Spanish translations.
- [x] **RL-43** — Those groups are ordered by how often the word is really used in each part of
  speech, not by a rank fixed in advance. `grudge` answers as «rencor» before its rare verb, and
  `leave` still answers as «dejar» before «permiso» — an order no single rank can give both. The
  frequency is a table built once, read on the device, and never a request: the answer stays whole
  and offline (RL-35). A headword the table has no row for keeps the rank it has today.

  **The table is derived from SUBTLEX-US with part-of-speech information, which is CC BY-NC-SA 4.0.**
  Taken by the user 2026-09-11, knowing what it binds: the credit is shown on `/cuenta` beside the
  dictionary's own, the derived table carries the same licence, and the app stays non-commercial
  while it ships. Measured that day: 4,650 of 58,946 headwords carry more than one part of speech,
  SUBTLEX covers 3,888 of them, 2,681 can be ordered, and **1,797 of those 2,681 — 67.0% — are in
  the wrong order today**. That figure is the generator's own, printed by `npm run pos:build`; a
  prototype run the day the decision was taken said 1,808, and the eleven-row gap is headwords whose
  two parts of speech are used equally often, where nothing defines which wins. The shipped table is
  54.4 KB, 11.6 KB compressed, against a 8.2 MB dictionary.

  **Driven, not asserted, 2026-09-12** against the running app with the decoration routes stubbed:
  `grudge` draws SUSTANTIVO «rencor, manía, ojeriza» before VERBO, and `leave` draws VERBO «dejar,
  abandonar…» before SUSTANTIVO «permiso, excedencia…» — the two opposite orders this code's own
  text claims, out of one table. The table was already wired through `groupFor`
  (`lib/dictionary/index-build.ts:139`) and credited at `/cuenta`; only the tick was missing.

  **What it cannot do, measured the same day.** The order is a corpus's, so it is wrong wherever the
  reader's book disagrees with film subtitles. `creep` is scored `"nv"` and draws its noun group —
  «deformación por fluencia lenta, fatiga, alimaña, degenerado» — above «reptar, hormiguear», to a
  reader in *Animal Farm*. Four more did the same: `shriek`, `frost`, `toil` and `stern`. **RL-58's
  suffix clause is what answers those**, from the device and with no table at all, because an `-ing`
  can only be a verb and an `-ly` can only come from an adjective. See `DESIGN.md`, "Pruning the
  dictionary was measured and refused".
- [x] **RL-51** — A headword whose senses carry more than one pronunciation answers in one block per
  pronunciation, its IPA named once at the block's head, and RL-43's frequency order governs the
  parts of speech **inside** a block rather than across the whole entry. `row` answers `/rɑː/` —
  «remo, fila, remar» — and `/ɹaʊ/` — «pelea, pelear» — as two blocks, instead of leaving the two
  `/ɹaʊ/` senses at positions three and five of five for a reader who met «a row» as a fight. It is
  answered from the device and touches the network on no keystroke.
  - **Two pronunciations are compared on their sound, never on their spelling.** The asset writes one
    sound several ways — `hope` carries `/hoʊp/` and `/ˈhoʊp/`, `daisy` `/ˈdeɪzi/` and `/ˈdeɪ.zi/`,
    `god` `/ɡɑ(d)/` and `/ɡɑd/` — and a block per spelling tells the reader that two identical sounds
    differ. Syllable dots, tie bars, parentheses, spacing and the secondary stress mark are dropped
    before the comparison, and the primary stress mark is dropped **at position 0 alone**. What is
    drawn is always the IPA the asset carries; the normalised form decides grouping and nothing else.
    A sense keeps an IPA line of its own under a label row on the same test: a different sound, never
    a different spelling.
  - **The primary stress is kept inside the word because there it is the distinction.** `imprint` is
    `/ɪmˈpɹɪnt/` against `/ˈɪm.pɹɪnt/`, and `invite`, `mandate`, `koine` and `english` are the same
    shape: noun-stress against verb-stress, the homographs this requirement exists to separate. A
    general strip folds all five into one block. The **secondary** mark never carries that
    distinction — it rides on a syllable both spellings already agree about — so it goes with the
    notation: `canton`, `facebook` and `thanksgiving` are the only three headwords it separated, and
    they fold.
  - Measured 2026-09-20 through the app's own `buildIndex` and `groupFor`: of **58,944** indexed
    headwords, **171 carry more than one pronunciation**, and **23 of those interleave** in the order
    the screen really draws, after RL-43's sort (**24** since 2026-10-30, when a rarely met sense — a
    species, a trade label, an initialism — stopped leading: `mow` left the list, `angle` and `sob` joined
    it). They are `a`, `angle`, `bass`, `bow`, `desert`, `earth`,
    `english`, `flush`, `frank`, `italic`, `job`, `lead`, `less`, `minute`, `mush`,
    `parmesan`, `polish`, `renaissance`, `row`, `second`, `sob`, `subject`, `sun` and `tear`: the
    homographs a reader of English actually meets.
  - **19 headwords split on a notation accident alone and stop splitting**: `buffalo`, `calliope`,
    `canton`, `daisy`, `facebook`, `flora`, `god`, `ham`, `hope`, `iron curtain`, `john`, `majesty`,
    `mass`, `mercury`, `o`, `roger`, `thanksgiving`, `trinity` and `tyre`. They answer as they
    answered before RL-51 — one entry, no block. `english` is not among them and keeps its two
    blocks: its two spellings put the primary stress on different syllables.
  - **Measure this on the normalised headword and on `groupFor`'s order, never on the raw asset.**
    The asset's own keys are case-sensitive and its own order is not the screen's: measured that way
    the same census reads 105, 11 and 0, and all three are wrong for this requirement. The app
    lowercases before it indexes, so `CAN` and `can` are one entry.
  - **Two headwords carry a sense with no IPA at all: `can` and `pace`.** Both are acronyms
    normalisation folds into the word — `CAN`, and `PACE` for the Parliamentary Assembly of the
    Council of Europe. They gather into a block drawn last that carries no IPA line of its own, under
    the same hairline every other block is ruled apart with — so a reader takes it for a further
    sense of the block above it. Accepted knowing that, by the user 2026-09-20, over not grouping
    those two entries at all and over dropping the acronym outright.
  - The other 58,773 headwords draw what they draw today: one pronunciation is no grouping. RL-43 is
    not retired — `grudge` and `leave`, its own examples, carry one pronunciation each. The per-word
    breakdown of a phrase the dictionary cannot answer never groups either: it carries translations
    alone, so it names no pronunciation at all.
  - **The voice control names the pronunciation it speaks.** `speak` is handed the spelling, so the
    browser itself picks one of a grouped entry's sounds: the control says which — the entry's
    leading block, the one drawn directly under the headword — instead of claiming two sounds and
    offering one unnamed. It names it in the control's own label and draws nothing: the block head
    under it already carries that IPA. A second control was refused: both would take the same
    spelling and sound alike.
  - _(Retired with RL-42, 2026-11-08: the example is gone, and its foot line with it.)_ **The generated example (RL-42) names the pronunciation it belongs to**, in a line at its foot,
    on a grouped entry alone. It is resolved from the spelling, so it lands under whichever block the
    entry draws last and reads as that block's own: `row` closed with «Me gusta remar el bote»
    beneath `/ɹaʊ/`, `tear` with «no rasgar el vestido» beneath `/tiə/`, 5 of 5 measured 2026-09-20.
    The model is asked nothing extra and no call is added.
  - **Which block leads is not a new judgement.** The pronunciation of the sense RL-43 already put
    first heads the entry, so no headword changes which sense leads it; the scattered ones are only
    gathered. Nothing in the asset ranks a pronunciation, and nothing is asked over the network to
    invent one.
  - **Driven, not asserted, 2026-09-20.** `row` answers `/rɑː/` — remo, fila, remar — then `/ɹaʊ/` —
    pelea, pelear. `can` draws its two pronunciations and then the acronym under a block nothing
    heads. `leave`, `grudge`, `bed` and `sternly` draw no block at all, and `bed` still answers as
    its own entry: RL-43 and RL-58 both hold inside the grouping.
  - A mutator broke the lines the branch changed: 15 mutations, 14 killed, and the one survivor —
    deleting the guard that keeps the `compact` breakdown from grouping — now has its own test. No
    phrase any suite drives contains one of the grouped headwords, so that guard had been green by
    accident of vocabulary.
  - Board: `PalabraPronunciacionOscuroMovil`, drawn 2026-09-20 and redrawn the same day to carry the
    example's foot line, the voice control and the headless block.

- [x] **RL-49** — A sign-in link that does not let the reader in says which of the two things went
  wrong. A link that is genuinely spent or expired is named as such, and the reader is sent to ask
  for another. A verification that never completed — the auth gateway did not answer — is named as
  ours, and the reader is sent to open the same link again before spending a new email on it. The
  screen never calls a link invalid on the strength of a timeout, and nothing verifies again on the
  reader's behalf: `verifyOtp` is not idempotent and a timeout says nothing about whether the token
  was spent.
- [x] **RL-67** — When sending a sign-in link times out, the screen says the link may have been sent, before the reader asks for another. A board is drawn before it is built. Decided by the user 2026-10-15.
- [x] **RL-69** — Access is by invitation only. Public sign-ups are off in Supabase Auth and the app keeps a list of allowed emails; the server refuses a sign-in link for an email not on the list before any email is sent. PKCE applies: a link only works in the browser that asked for it. Decided by the user 2026-10-15.

- [x] **RL-07** — Autocomplete appears only while the string is being treated as a word. A sentence never raises it.
- [x] **RL-26** — A headword's answer can be heard. The device speaks it with the voice the browser
  already carries, so a headword with no IPA is spoken exactly like one that has it. Decided by the
  user 2026-09-08: **27,899 of the 64,258 entries carry no IPA at all** (36,359 do), and written
  transcription therefore answers barely half of them. Nothing is downloaded and nothing is
  recorded — no audio file ships with the dictionary and none is fetched.
- [x] **RL-18** — While the string is being treated as a word and the typing has not settled, up to
  ten headwords that begin with it are offered. Choosing one answers it. The offer withdraws once
  the typing settles: the answer is already on screen and the list has nothing left to add.
- [x] **RL-35** *(successor of RL-14)* — The answer to a word comes whole from the device and never
  waits on the network: with a connection or without one, the same text appears at the same speed,
  and no keystroke ever leaves the device. What the network can add afterwards is decoration: it
  arrives late, arrives only sometimes, and its absence never changes the answer or delays it.
- [x] **RL-41** — A word whose dictionary entry carries **no definition at all** can be given one
  over the network: one English sentence, in the dictionary's own register. **12,670 of the 64,258
  entries (19.7%) carry none** — 6,989 nouns, 2,664 verbs, 2,098 adjectives — and today those words
  answer with translations alone. It is **decoration under RL-35**: it is resolved the first time
  someone looks that word up, never in a pass over the dictionary, it is cached so a word costs once
  for every reader ever, and with no connection the answer is exactly the one the device already
  draws. A word that already has a definition never asks for one.


#### The sentence

- [x] **RL-08** — A sentence is translated by the device's own translator when the browser offers one and it is ready. Whether it does is asked of the browser at runtime, on every open, and never inferred from the browser's name or version.
- [x] **RL-09** — When the device offers no translator, the sentence is translated over the network, and the answer says the translation came from the network. *This is a server surface and the sentence path's own exception to "no backend": one route handler that holds the provider's identity and any key it needs off the client and makes the provider a one-file change. Nothing on the word path passes through it, ever.*
- [x] **RL-60** *(successor of RL-53)* — A sentence is translated over the network by the paid model the word routes use,
  each call counted against the shared daily cap; the model replies with the translation alone, and an empty reply or an
  echo of what was typed is refused. At the cap, with no key, or when the model fails, the provider's public memory
  answers as before, and the answer says network either way. That fallback keeps RL-53's reading: when the provider's
  best pick is unusable — empty, the quota warning, or an echo — it answers with the usable `matches` candidate of
  highest `match` score, and only when none is usable does the route answer 502.
- [x] **RL-10** — While the device's translator is downloading what it needs, the interface says so and the box stays usable.
- [x] **RL-11** — When the device has a translator that is not yet installed, that sentence is translated over the network and a single control offers to install the translator. Activating that control is what starts the download; every sentence after it is translated on the device. A person who never activates it keeps getting network translations and is never blocked.

#### The payload

- [x] **RL-12** — The dictionary is fetched once, as a static asset, and installed onto the device. Its progress is shown and the box stays typeable throughout.
- [x] **RL-13** — An interrupted install leaves no partial dictionary. The next open finds the dictionary whole or absent, never in between, and starts it again from zero.
- [x] **RL-33** — The dictionary's source, its edition and its CC BY-SA 3.0 licence are named in an
  information tab inside `/cuenta`, linking to the source and to the licence text, and stating that
  what the app ships is a reformatted extract distributed under the same licence. CC BY-SA 3.0
  conditions the credit on it staying reachable by whoever uses the work, so the tab reads without
  signing in — `/cuenta` already renders with no session, and that is what keeps it reachable.

#### The shell

- [x] **RL-16** — The app opens with no connection and shows its box, and it can be launched from the phone's home screen without a browser around it. This holds from the second time it is opened onwards: the first open needs the network to deliver the app itself.
- [x] **RL-61** — With no connection, everything the reader's record points at opens from the device
  once the app has been opened a second time: «Información» on `/cuenta` as well as its account tab, and any
  row of `/registro` on its word's page, including a word the reader never opened online. The page shows
  what the device saved for that word. A word that is not in the record says so, in the same page; no
  address inside the app ever lands on the browser's offline page.
- [x] **RL-90** *(successor of RL-62)* — A word the network answered (RL-86) is recorded with the whole answer that arrived: its translations
  and its definition when it carried one, each cut to what the copy admits; no example is recorded. Its page on `/registro` draws that
  answer from the device, with or without a connection, as the box drew it. The answer travels in the copy and comes down to the
  reader's other devices with the row. A row recorded before keeps what it has and its example is no longer drawn. Decided by the user 2026-11-08.
- [x] **RL-63** — `/registro` can be narrowed by typing. A field above the list keeps only the rows whose word, a form
  searched under it, or its translation contains what was typed, case and accents aside; a line says how many of the
  record's words are shown, and a typing that matches nothing says so. Emptying the field gives the whole list back, and
  returning from a word's page finds the list as it was left. It reads the device's record alone and sends nothing.
- [x] **RL-64** *(successor of RL-50)* — A translation MyMemory's public memory supplies passes a word list of sexual and
  obscene terms, Spanish and English, before the reader sees it. The list matches whole words, case and accents aside, on
  the top pick and on every `matches` candidate; a blocked candidate is as unusable as an empty one, so a clean
  candidate of highest `match` still answers, and when none is clean the route answers 502 and the reader reads
  «No se pudo traducir». The paid model's answer is not filtered. Decided by the user 2026-10-15.
  - Measured 2026-09-20, `i love you`, `en|es`: `translatedText` held an explicit sentence at `match: 1`, `quality: 74`,
    which passed every other gate; `te quiero` sat in `matches[1]` with the same score.
- [x] **RL-99** *(successor of RL-66)* — A row of `/registro` is deleted from its «⋯» menu, «Quitar del registro», after a question. The row leaves this device and, with an account open, the account's copy. Decided by the user 2026-11-19.
  - Proved 2026-10-17, CI run 38992454179 on 3cec823e: `apps/wordbook/e2e/registro-borrar.spec.ts:259,295,364,408,430,484,496,632,673`, green.
  - Proved 2026-10-17, CI run 38992454179 on 3cec823e: the local words, a delete with the copy off says it reaches this device alone and sends no request, `apps/wordbook/e2e/registro-borrar.spec.ts:315,335,611`, green.
- [x] **RL-76** *(successor of RL-55)* — A lookup a reader settles on is recorded on the device,
  from the app's first day. It is recorded answered when it found something: an entry in the dictionary, a
  translation for a sentence, or, for a word the dictionary has no entry for, the network's answer (RL-44) once
  that answer arrived. A word the dictionary has no entry for whose network answer failed or never arrived, and a
  sentence that could not be translated, are recorded **pending**: the row holds what was typed, whether it was
  a word or a sentence, and when, and says it waits for an answer. Only a lookup that would have
  been asked had the device been online becomes pending: a word the screen said the dictionary has no entry for,
  and a sentence the translator would have taken; a word left while suggestions stood in its place, and a sentence
  over 60 words or under the floor, leave no row. When the network comes back, each pending row not yet asked that
  day is asked — a paid call claimed under the same daily cap as any other network answer — and takes its answer;
  from then on it reads and exports like any answered row. A row is asked at most once a day; one the network still
  cannot answer stays pending until the next day. A pending row stays on its device: the account's copy never
  holds it, and it travels only once it is answered, as a new answered row with the same moment. The record shows a pending row as pending, and the Anki file leaves it out until it is answered. A row
  holds what was typed, whether it was answered as a word or a sentence, the headword it actually reached when an
  inflected form was typed, and when. The record gains rows on its own and nothing edits one but the answer a
  pending row takes; the reader can delete a row (RL-99) or empty it whole: on this device alone, or in the copy
  their account holds as well. Emptying this device alone leaves the account's copy standing, and a device that
  signs in afterwards sees it again. No screen on the read path shows the record. It is read to take it off the
  device — to a file, or to the copy held by the reader's account — and to bring back what the same reader's other
  devices recorded; never on the path that answers a lookup. Decided by the user 2026-10-18: «Se guardan como
  pendiente y se responden solas cuando vuelve la red»; which misses, once a day, and on the device alone, the same day (Q5–Q7).
- [x] **RL-22** — A reader can keep their record in an account of their own: they sign in through a
  link sent to their address and, from then on, what this device records is copied to that account
  and what their other devices recorded comes down to this one **and stays in its local record,
  beside its own**. It is a copy: a lookup is still answered from the device, with an account or
  without one, online or offline.
- [x] **RL-70** *(successor of RL-24)* — The copy never edits a row. A row names the device that recorded it and the number
  it carried there, so copying it twice does not duplicate it, going up or coming down, and what one
  device copies never overwrites what another wrote. An interrupted merge leaves the record whole in
  every sense that matters: what came down is valid, what did not comes down next time.
  - Proved 2026-10-17, CI run 38992454179 on 3cec823e: `apps/wordbook/scripts/check-sync.ts:923,924,926` (S33-S35: a named search leaves the account with its mark) and `apps/wordbook/e2e/registro-borrar.spec.ts:733` (a delete leaves every device), green.

  It deletes in two ways. Retiring a device deletes exactly the searches that device had copied, and that device stops syncing; what had already come down to another device stays there and leaves it by clearing the app's data in that browser, and the app says this before confirming. A row the reader deletes from `/registro` (RL-99) leaves the account's copy and leaves a mark there for each of its searches, so every device that holds them drops them on its next pull and no device sends them up again. Decided by the user 2026-10-16.
- [x] **RL-25** — The reader sees the list of devices that have copied to their account: which one is
  in their hand, when each was last seen, and how many searches it has copied. They can retire any of
  them, their own included.
- [x] **RL-73** *(successor of RL-71)* — With an account open on the device, nothing leaves it until the reader
  confirms the copy to that account, by its address, with one tap. From then on it sends up what this device already
  had and brings down what the others recorded, with no further act. When the device last copied for another reader,
  it sends up only what is searched after this confirmation; the earlier rows stay on the device and never reach this
  account. Signing out stops it. A device the reader retired stays retired: it offers no copy until the reader signs
  out and signs in, and then it copies as a new device. The reader signs in with the six-digit code the email carries,
  typed on the same device, in the browser or in the installed app; the email's link works only in the browser that
  asked for it. A code that does not let the reader in says whether it is wrong or expired or our side did not answer,
  and nothing verifies it twice on the reader's behalf. With no account, nothing leaves the device. Decided by the
  user 2026-10-16.
- [x] **RL-74** — On the code step, «Pedir otro código» sends a new code to the same address without typing it again,
  once a countdown of Auth's wait between sends has run out; the new code replaces the last. A send Auth refuses does
  not count against the daily caps. Decided by the user 2026-10-17.
- [x] **RL-75** — The daily sign-in mail cap counts per address and per requesting IP /64 together, with a ceiling of 10
  per address, so a stranger cannot spend the owner's mails. RL-74 stays as written. Decided by the user 2026-10-18 (Q5).
- [x] **RL-34** — The record keeps, for every lookup, the word, its translation cut to 120
  characters and at most 3 senses, and how the answer was reached; and the reader reads it inside
  the app.
- [x] **RL-27** — A local server, which the reader starts on their own machine, offers the exported
  file to an MCP client: the most looked-up words, the most recent ones, and the full history of one
  word. It only ever reads the file; no tool modifies it. The server is not part of the deployed app.
  - Driven 2026-10-30 by `scripts/mcp/server.test.ts`, over the server's own stdio: the protocol and its errors, the three tools, and the file left byte for byte as it was.
- [x] **RL-100** — The deployed app answers MCP at `/mcp`, for Nexus Desktop and any client that holds the reader's
  Supabase access token (`Authorization: Bearer`, the one sign-in shared with HomeFund, Nodex and TimeLog): an invited
  reader's token opens it, anything else answers 401, and Auth or the invitation list not answering answers 503. No
  cookie and no key of WordBook's opens it. It reads and writes the account's copy (RL-22) as that reader, under the
  copy's own policies, and nothing on a device that has not copied. Three tools: `search_words` and `get_word` read
  (`readOnlyHint`), the saved words with their latest translation and definition, one word's searches and the
  reader's phrases that carry it; `save_word` adds one search, as a word the network answered (RL-90: its
  translations and its definition) and, when given, the sentence the reader read it in with its translation, as a
  phrase the reader translated, so the word draws it among its phrases (RL-97) and the review takes it (RL-78). It
  records no example and takes no example field: the examples are the reader's own phrases alone (RL-42's principle). The saves are recorded by one
  device per reader, «Claude, desde otras apps» in the device list (RL-25), under the copy's daily cap; retiring it
  removes what it saved, and the next save starts a new one. The word is saved as the caller names it, its
  dictionary form asked of the caller, since the server holds no dictionary. A `save_word` whose request
  `_meta` carries `"nexus/commandId"` (a UUID) runs once for that reader: a later call with the same id, sequential or
  concurrent, answers the first call's exact result without saving again, and the save and its command commit
  together, so an error answer saved nothing and the id may be sent again; an id that is not a UUID, or one already
  used by another tool, is refused in Spanish and saves nothing, and a call that cannot confirm its command asks to
  retry with the same id. Each refusal answers `{ error, code }`, `code` being `badCommandId`, `otherTool` or `failed`.
  Without the id a save behaves as before; a read ignores it. Kept at least 30 days per reader in
  `reading.mcp_commands`, as HomeFund's RF-367 and Nodex's RC-97. RL-27's local server stays as it is. Asked by the user
  2026-12-09 for Nexus Desktop (its RF-25 and RF-26).
  - Driven by `apps/wordbook/scripts/api-mcp.test.ts` (the door and the reader a tool runs as),
    `apps/wordbook/lib/mcp/tools.test.ts` (the rows a save adds) and `apps/wordbook/scripts/check-sync.ts` S59 (the
    statements under the policies, two readers, a retired device; S60-S61 the command ids, their grants and their pruning).
- [x] **RL-101** *(refines RL-100 and RL-93)* — `/mcp` also reviews. `due_words` (`readOnlyHint`) reads the account's
  review cards already due (RL-93), the most overdue first and at most 20 (5 unless asked): only words the reader
  looked up, each with its latest translation and the newest phrase the reader read it in (RL-97), or none.
  `grade_word` takes one of those words and one of the review's four grades (`again`, `hard`, `good`, `easy`) and
  schedules it with the review's own FSRS logic (RL-68), writing the card's next version where the sync round reads it,
  at the grade's moment: every device brings it down in its next round, and a version from a later moment, made on a
  device, stands. A word with no card, or a deleted one, answers `notInReview`; a later version answers `stale`; neither
  writes. A grade is a review: it answers its `nexus/commandId` once, as `save_word` does (RL-100). No migration: it
  writes the columns RL-93 already grants. Asked by the user 2026-12-10 for Nexus Desktop's review in its bar.
  - Driven by `apps/wordbook/scripts/api-mcp.test.ts` (the tools, the grade's command id),
    `apps/wordbook/lib/mcp/tools.test.ts` (the grade is the review's own `rate`) and `apps/wordbook/scripts/check-sync.ts`
    S62 (the statements under the policies, two readers, a later version).
- [x] **RL-98** *(refines RL-63, RL-99, RL-96)* — On a desktop (1024 px and up) `/registro` is one table by day with its own column names, and the review is one centred column. The table lists the words under day headers («Hoy», «Ayer», then weekday and date): the word, its translation, its state («Aprendiendo» when the review holds a card for it, else a dash), how many times it was searched and the time of its last search; a row opens the word's page and carries a «⋯» menu whose «Quitar del registro» asks the question of RL-99. The header row of the screen holds a «Descargar» menu — the record's file, the Anki file (RL-96, RL-92, RL-72) and, after a hairline, «Vaciar el registro» with its confirmation (RL-70) — and the «Repasar N» button, drawn only when something is due. Three filters narrow the list beside the typed one (RL-63): all, the ones in learning, the phrases. On a phone the list keeps one column. The review is a 680 px column centred in what the sidebar leaves, with its progress, its count and the way out in one line above the card, and its four grades in one row of equal width. Decided by the user 2026-11-19 from the boards `C-frio-Registro` and `C-frio-Repaso`; built from `docs/wordbook/DESIGN.md` "Registro y Repaso en escritorio".
  - Proved 2026-11-19 on the lane's own run: `apps/wordbook/e2e/escritorio.spec.ts` (the table with its column names and day groups, the row menu removing a word, the review column centred, the grades 64 px and equal), green.
- [x] **RL-96** *(successor of RL-72)* — The log can be exported from the app as a file the reader saves onto their device: every recorded search, with its date and the headword it reached, in a documented and versioned JSON shape, which is the complete copy. The CSV for Anki (RL-92) is offered beside it. The export is deliberate: it is reached from outside the search screen and nothing triggers it on its own. Decided by the user 2026-10-16; kept when RL-72 was retired 2026-11-15.
- [x] **RL-85** — A card of the review draws one sense of the word, the one the reader tapped in the answer («Aprender este sentido»);
  with no tap, the first sense of the first group. The tap is kept on the device beside the cards and leaves with the word. A word with
  a single sense offers no tap. Decided by the user 2026-11-08 (audit 2026-11-02, question 1).
- [x] **RL-93** *(refines RL-85 and RL-22)* — The review travels with the account. The cards of the review (their FSRS state) and the sense the reader tapped for each word (RL-85) join the copy of RL-22: with the copy confirmed (RL-73), this device sends up its cards and senses and brings down the ones its other devices hold, so a new device, or a browser whose data was cleared, finds each word where it was left instead of new. One version is kept per word or phrase, by its key (the lemma reached, or the form as normalised): the one with the later moment of its last review, its tap or its deletion wins, whole; the half a newer version lacks (a tap with no review yet, a review with no tap) is kept from the older. A word deleted from `/registro` (RL-99) deletes its card and its sense on this device and in the copy, on every device that holds them, and a review of the same word after the deletion starts it again. Emptying the record on this device alone (RL-70) empties its cards on this device alone; the account keeps them and a device that signs in afterwards sees them again. Emptying the copy too empties the account's cards. The review rides the record's own confirmation (RL-73) and triggers (RNL-11): a device that last copied for another reader sends up only what it reviews after the new confirmation. A reader holds at most 20,000 words in the copy. With no account, nothing of the review leaves the device and it works exactly as RL-85 and RL-88 say. Decided by the user 2026-11-12, replacing the decision of 2026-11-08 that the review does not travel with the account.
  - Proved 2026-11-12, CI run 43176825874 on 871cd016: `apps/wordbook/scripts/check-sync.ts` S52-S58 (grants and stamp, the policies driven with two readers, the later moment wins and the half a newer version lacks is kept, 501 versions in two pages, the bound, the wipe), `apps/wordbook/e2e/repaso-viaja.spec.ts` (a card from the account is a word already learning; a review goes up and a deletion in the account removes the card; two devices of one reader against the real route), `apps/wordbook/lib/review/entries.test.ts` and `apps/wordbook/lib/sync/review-driver.test.ts`, green.
- [x] **RL-94** *(refines RL-22)* — The app says where the review lives. `/cuenta`, in its copy section, says that the review travels with the account when the copy is on or about to be confirmed, and that it lives only on this device when no account is open. The confirmation before «Vaciar el registro» says the same for the choice it offers: with an account, that the review goes with the record on this device alone, or also from the account; with none, that it goes with the record and lived only here. Decided by the user 2026-11-12.
  - Proved 2026-11-12, CI run 43176825874 on 871cd016: `apps/wordbook/e2e/repaso-viaja.spec.ts` (signed out, signed in before and after confirming, and before «Vaciar» in both), green.
- [x] **RL-95** *(refines RL-96)* — The complete copy the reader exports (RL-96) includes the review: a `review` object with the `cards` and the `senses` the device holds, under `exportSchema` 2. Version 2 is version 1 plus that object: `exportedAt`, `recordSchema` and `rows` stand where they stood, so a reader of version 1 (RL-27's MCP server among them) finds what it read before, and a file of version 1 has no `review` and reads as a record with no review. Decided by the user 2026-11-12.
  - Proved 2026-11-12, CI run 43176825874 on 871cd016: `apps/wordbook/e2e/repaso-viaja.spec.ts` (the file carries the cards under `exportSchema` 2) and `apps/wordbook/e2e/export.spec.ts` (an empty review, the rows where they were), green.
- [x] **RL-88** *(refines RL-78)* — The review brings in at most 20 new entries a day, fixed: no setting moves it. When the cap held
  entries back, the finished screen says how many wait for tomorrow. Decided by the user 2026-11-08.
- [x] **RL-91** *(refines RL-78 and RL-85)* — The review's session behaves like Anki's. (1) A learning step (1, 6, 10 minutes…) due within the
  next 20 minutes, Anki's learn-ahead, is asked again in the same session: the session never says «Terminaste por hoy» while one is due in that
  span; it waits, says «Vuelve una en N min» and presents the entry when it is due, with no reload. With nothing due within 20 minutes it
  finishes. (2) The queue is built again on every reload and when the tab regains focus: an entry due right after a reload is asked, and the
  card on screen never changes under the reader. (3) With no tap on a sense, the card draws the sense most plausibly meant: the headword's first
  when the dictionary ranked its senses by real use (RL-43) or the typed suffix did (RL-58); otherwise its first common noun, because the
  fallback order puts a verb before a noun (`tree` is «árbol», not «enarbolar»). The word's page leads with the same sense. (4) With an empty
  record the finished screen offers «Buscar una palabra», which opens the search, not the empty `/registro`. A word asked for alone with
  `?palabra=` keeps the short return: only a minute's «Otra vez» comes back to it. Decided by the user 2026-11-12.
  - Driven by `apps/wordbook/lib/review/{schedule,deck,sense}.test.ts` and `apps/wordbook/e2e/repaso.spec.ts`, `repaso-sentido.spec.ts`.
- [x] **RL-92** *(successor of RL-72)* — The CSV for Anki is the same card the app draws. Front: the word, or the phrase. Back: the sense
  the app draws for the word (the one the reader tapped, else RL-91's default), its part of speech, up to three of its translations and its definition
  when it has one; for a phrase, its translation; and under it the reader's own sentence, with the word set apart, when the app shows one. A word the
  device cannot draw a sense for, because it holds no copy of the dictionary, goes out with the translation line the record kept, cut to three, and
  the export says so. The file stays Basic front/back importable: UTF-8, every field quoted, a line break inside a card is `<br>` (`#html:true`,
  what a person typed is escaped). After a download the export still says how many words stayed out and why, and with no card to give it offers no
  file. The dictionary's Worker is raised for the download alone, over the copy already on the device, and never downloads one; opening `/registro`
  mounts none. Decided by the user 2026-11-12.
  - Driven by `apps/wordbook/lib/log/anki.test.ts` and `apps/wordbook/e2e/export.spec.ts`.
- [x] **RL-97** *(refines RL-82 and RL-85)* — From 1280px the main screen is a 720px reading column and a 320px margin, 64px apart; below
  it the margin stacks under the field. The palette is «Gris frío y azul» (`docs/wordbook/DESIGN.md`): no brand block and no marigold highlight; the
  sidebar names the app in plain type. The column holds the field and the answer: the headword, its sound when it has one, «Escuchar» and the
  number of senses, then every sense in one order ruled by hairlines, never boxed. A sense shows its part of speech (numbered «1 · » only when the
  word has two or more), its main translation large with the others after « · » (up to four, then «ver N más»), its definition and example, and
  exactly one control on the right: «Aprender», or «✓ Aprendiendo» for the sense the review draws. The margin holds the day's review (a count and
  «Empezar») and, for an answered word, «Tu historia» and «Frases con ella». While the box holds a prefix with no answer yet, a panel under the field
  lists up to six headwords with their main translation and a quiet note («Ya la buscaste», «frase»); ↑ ↓ move, Enter opens the lit row, Esc closes the
  panel until the text changes. Phrases and the other answers keep the column and its type. Decided by the user 2026-11-19.
  - Driven by `apps/wordbook/e2e/escritorio.spec.ts`.
- [x] **RL-89** *(refines RL-75)* — In production, with no `CLIENT_KEY_SALT`, the sign-in mail is refused (`sendFailed`) as the paid
  routes answer 204: without the salt no cap counts a caller. Outside production the action stays open. Decided by the user 2026-11-08.
- [x] **RL-78** *(successor of RL-68)* — The review also asks a phrase the reader translated, scheduled by the same FSRS logic as a word; a phrase still waiting for its answer or never translated stays out. A card shows one sense of a word, the one the reader saw, with its part of speech and its definition when it has one; a phrase shows its translation. An entry answered «Otra vez» comes back in the same session once it is due: the session is not finished while one waits, and says so. Where the review mixes words and phrases it counts «entradas», not «palabras». Decided by the user 2026-10-30.
  - Seen working 2026-10-31 by the deploy critic on 5f8fd352 (a phrase enters the review; an answered «Otra vez» comes back).
- [x] **RL-80** *(refines RL-76)* — Opening, reloading or returning to an address that already carries the query (`/?q=book`) answers it again but records no lookup; only what the reader types or follows a link to is a lookup. Decided 2026-10-30 after the critic: a reload inflated the count.
  - Seen working 2026-10-31 by the deploy critic on 5f8fd352: reloading `/?q=time` left «5 búsquedas».
- [x] **RL-82** *(successor of RL-79)* — A word's translations show the first three on one comma-separated line and «ver N más» for the rest, in the answer to a word and in its history. Its row of `/registro` keeps the main translation alone, so the row stays one line. Decided by the user 2026-10-31.
- [x] **RL-83** *(successor of RL-81)* — The lead translation of a sense, and the order of its first three, are chosen by one paid model pass run by hand, offline, over the glosses of every entry with several (`apps/wordbook/scripts/pick-translations.ts`), and kept in the committed `scripts/translation-picks.json`, keyed by headword, part of speech and a hash of the glosses. Beneath the picks the frequency demotion of RL-81 stands: a translation that a Spanish word-frequency list does not vouch for (none of its content words among the 20,000 commonest) moves behind the rest, and nothing is promoted over a sibling but by a pick or a reviewed lead. The list is hermitdave/FrequencyWords, OpenSubtitles 2018 Spanish, CC BY-SA 4.0; its credit is on `/cuenta`. The build, CI and the tests read the picks and never call a model; a lead a person reviewed (`LEADING`) outranks them. The order is written into the dictionary asset when it is built (payload version 4), so the answer, the three shown with «ver N más» and the line saved for a new lookup all follow it: `run` leads with «correr», `time` with «tiempo», `set` with «poner» and «conjunto», `get` with «obtener», `take` with «tomar». Decided by the user 2026-10-31.
  - Proved 2026-10-31 by `apps/wordbook/scripts/translation-order.test.ts` on the committed asset.
- [x] **RL-84** *(refines RL-43)* — A sense carrying a field or register label folds behind «Ver N sentidos poco usados» only while a common sense stands and only when its part of speech is also the less frequent one by SUBTLEX; a labelled sense of the most frequent part of speech stays in view (`blind` as an adjective). Decided by the user 2026-10-31.
  - Proved 2026-10-31 by `apps/wordbook/lib/dictionary/rare-sense.test.ts` and `e2e/critica-despliegue.spec.ts`.
- [x] **RL-28** — When a search finds nothing and the word looks like a typo of one the dictionary
  has, the answer offers the words it might have been, and reaching one of them is a tap. The
  suggestion is computed on the device and touches the network on no keystroke.
- [x] **RL-86** *(successor of RL-44)* — When a search finds nothing the dictionary can place, the word is answered over the
  network on its own, and the reader asks for nothing. The dictionary places a word when it has an entry, resolves a lemma
  through inflection (`lingered`, `went`, `children`, `swishing`) or finds a headword one edit away (`recieve`, `whereat`):
  those words ask the network for nothing, so a reading page spends no paid call on a form or a slip. A suggestion RL-28
  finds is offered as before. The answer carries the word's translation and its definition; it carries no example (RL-42's principle:
  examples are the reader's own phrases alone). It says it did not come from the dictionary, and says plainly when it could not be produced.
  A hyphenated string the dictionary has no entry for reaches this answer like any other word. A word left to a
  correction is not recorded as waiting for an answer. Decided by the user 2026-11-08 (audit 2026-11-02, question 2).
- [x] **RL-45** — A dictionary answer that is thin — at most four translations, and either more than
  one sense or no definition at all — is completed over the network. What arrives is
  added underneath what the dictionary said and marked as coming from the network; it never replaces
  it. What counts as thin is measured over the shipped index, not asserted.
- [x] **RL-46** — A sentence answered by translation also names the terms in it that are not obvious
  and says what they are. The app picks which terms earn a note; a note on every word is RL-54's
  answer, not this one.
- [x] **RL-56** *(successor of RL-32)* — The reader reads their record grouped by the headword each search
  reached: one row per headword — the lemma when an inflected form was typed, the typed string when no headword was
  reached — with the forms searched under it and how many times, ordered by frequency, case-insensitive; tapping a row
  opens every search of every form with its date. Decided by the user 2026-10-08.
- [x] **RL-59** *(successor of RL-57)* — A function word typed alone, and a sentence the app cannot translate, lead
  with the translation of a hand-written table of about a hundred words, each with its common sense: `it` reads
  «eso, lo», not «tecnología de la información». The dictionary's own answer sits underneath, folded behind one
  control the reader taps open; a table word the dictionary has no entry for shows its table line alone, with no
  control and no suggestions. Case and surrounding spaces do not matter. It answers from the device, so it holds
  with no network at all. A word the table lacks answers as before. Decided by the user 2026-10-09.
- [x] **RL-87** *(successor of RL-58)* — The form the reader typed leads the answer under its own heading, and the headword it
  inflects from sits named as such, with its own sense groups, **right under the form's first group**, not at the end:
  `left` answers its own first group and the `leave` block follows it. The form has no translation of its own: the network
  is not asked for it (RL-86). An exact entry the reader typed on purpose still
  wins the top of the screen: `bed` answers as `bed` and offers nothing. When the form's suffix pins a part of speech —
  only a verb takes `-ing` or `-ed`, only an adjective takes `-ly` — that group leads the headword's own, ahead of any
  frequency order. It is answered from the device and touches the network on no keystroke. Decided by the user
  2026-11-08.
- [x] **RL-54** *(successor of RL-31)* — A string of two or more words that the dictionary has no entry for is
  answered as a sentence: it goes to translation (RL-09) and, when that fails, to RL-59's answer. Only a string of more than 60 words is not sent anywhere: the app names how many words it holds and asks
  for one word, or a sentence of up to sixty. That answer comes from the device and touches the network on
  no keystroke. Decided by the user 2026-10-08.

### Non-functional requirements

- [x] **RNL-01** — A word lookup answers in under 10 ms with the dictionary installed.
  - **What the 10 ms measures, settled 2026-09-07 before module 22 was written:** the lookup itself —
    the worker round trip, from the message posted to the answer received. Measured that way against
    the live app: p50 0,10 ms, p95 0,30 ms, max 1,30 ms over 200 sequential lookups.
  - Keystroke to painted answer is a **different and larger** number — p50 17 ms, p95 41 ms measured
    through Playwright — because it also carries React's render and commit and the driver's own
    dispatch. It is recorded here so nobody reads one number and cites the other. This requirement
    governs the first; no assertion anywhere enforces the second.
- [x] **RNL-02** — Every string a person reads comes from the message catalogue. The interface is Spanish.
  - Driven 2026-10-30 by `eslint.config.mjs`'s `copySyntax`, over screens, primitives and the layout: no letter in JSX text, in a string child, or in a prop a person reads (`aria-label`, `title`, `placeholder`, `alt`…).
- [x] **RNL-03** — The app holds at a 360 px viewport: no horizontal overflow, no overlapping control, no tap target under 32 px on its shorter side. It is used one-handed, standing, holding a book. It also holds at a wide viewport: the reading column keeps a maximum measure and centres, so at 1440 px the box and the answer read as a column rather than stretching the full width. The phone is the case the app is designed for; the desktop is the case it must not look neglected in.
  - Widened 2026-09-07 from the 360 px case alone. The code was unticked and nothing had been verified against it, so no tick is invalidated; the alternative was retiring it for a successor, which buys nothing here.
- [x] **RNL-04** — The dictionary asset is built from its source by a script kept in the repository, and the build records the source URL, the edition, the licence and the entry counts beside the asset.
- [x] **RNL-05** — The sentence path never fires on a keystroke: it waits for the typing to settle, does not fire below a minimum number of tokens, never fires twice for the same text, and cancels a request already in flight when the text changes. The word path is never throttled and never delayed.
- [x] **RNL-06** — Recording a lookup never delays, blocks or fails a lookup. The write is never awaited on the path that produces an answer, a failure to write is swallowed, and the log's storage is a separate database from the dictionary's, so a write can never contend with a read of the payload.
- [x] **RNL-07** — The reader chooses light or dark, and the choice is remembered on the device. The app opens in the system's mode until a choice is made. Dark is the design's primary look; light is the same design inverted, and both carry the palettes in `docs/wordbook/DESIGN.md`.
- [x] **RNL-12** *(successor of RNL-08)* — Exporting never touches the read path: building the file happens on a screen that is not the box, and with the export never opened the app behaves exactly as before. Pressing «Descargar para Anki» may start one dictionary Worker over the copy already installed on the device, for that download alone; it never downloads a dictionary. Opening `/registro` starts none. Decided by the user 2026-11-15.
- [x] **RNL-11** *(successor of RNL-09)* — The copy is never on the read path: with no account turned on the app opens not one connection, and the box still opens, focuses and answers the same; with the box in view not one request leaves while typing; the copy fires only when the reader confirms or retries it, when the tab is hidden, once each time the reader opens `/registro` or `/cuenta` with the copy on, or once right after the reader deletes a row of `/registro` with the copy on; and a lookup answers in the same time with a ten-thousand-row merge in flight as without one. Decided by the user 2026-10-16.
  - Proved 2026-10-17, CI run 38992454179 on 3cec823e: `apps/wordbook/e2e/registro-borrar.spec.ts:514,546,579` (one round of its own, no hide; one round per delete; a delete during an open round), green.
- [x] **RNL-10** — A reader's record is read and written by that reader alone. The access policies in
  the database decide it, not the query, and they are proved by driving them. No service path evades
  them.

### Retired

Dead codes. The number stays burned and the tick stays as it was.

- [x] **RL-66** — A row of `/registro` is deleted with a ✕ on its row. The row leaves this device and, with an account open, the account's copy. Decided by the user 2026-10-15.
  _Retired 2026-11-19, by the user. Successor: RL-99 (the row is deleted from its «⋯» menu)._
- [x] **RNL-08** — Exporting never touches the read path: building the file happens on a screen that
  is not the box, mounts no dictionary Worker, and with the export never opened the app behaves
  exactly as before. _Retired 2026-11-15, by the user. Successor: RNL-12 (the export may raise one dictionary Worker, only for the download, over the copy installed)._
- [x] **RL-72** *(successor of RL-65)* — The log can be exported from the app as a file the reader saves onto their device: every recorded search, with its date and the headword it reached, in a documented and versioned JSON shape, which is the complete copy. The export also offers a CSV for Anki beside it: one card per row of `/registro`, its word on the front and on the back its latest translation or, when it has none and the network answered, that answer's definition. A row with neither gives no card; after a download the export says how many words stayed out and why, and with no card to give it offers no CSV and says so. The export is deliberate: it is reached from outside the search screen and nothing triggers it on its own. Decided by the user 2026-10-16.
  - Proved 2026-10-17, CI run 38992454179 on 3cec823e: `apps/wordbook/e2e/export.spec.ts:666,673,679,687,697,704,739` (no card: no CSV and why; the definition on the back; the words left out named; the link follows a delete and a sync) and `apps/wordbook/lib/log/anki.test.ts:106,116,123,131`, green. _Retired 2026-11-15, by the user. Successors: RL-92 (the CSV for Anki is the card the app draws) and RL-96 (the JSON copy and the deliberate export)._
- [x] **RL-62** — A word the network answered (RL-44) is recorded with the whole answer that arrived: its translations, its
  definition when it carried one, and its example sentence with the example's Spanish translation, each cut to what the
  copy admits. Its page on `/registro` draws that answer from the device, with or without a connection, as the box drew
  it. The answer travels in the copy and comes down to the reader's other devices with the row. A row recorded before
  keeps its translation alone. Decided by the user 2026-10-09.
  _Retired 2026-11-08, by the user. Successor: RL-90. Examples are the reader's own phrases alone; the answer records and draws none._

- [x] **RL-68** — The reader reviews the words in their record inside the app, scheduled by spaced repetition (FSRS). Decided by the user 2026-10-15; built straight from these words, no boards, decided by the user 2026-10-30.
  - `/repaso`, reached from `/registro`: the words already learning whose time came, then up to 20 new ones a day, the most looked up first; a sentence, a miss and a pending row stay out. The word, «Mostrar respuesta», then «Otra vez» · «Difícil» · «Bien» · «Fácil», each naming its interval. The cards live on the device (`reading-review`); the copy (RL-22) does not carry them yet.
  _Retired 2026-11-08, by the user. Successor: RL-78 (the review of words and phrases). The daily cap of 20 is RL-88's; the tap on a sense is RL-85's._
- [x] **RL-58** *(successor of RL-47)* — The form the reader typed leads the answer with its own translation and one
  example sentence, resolved over the network when the dictionary has no row for the form itself. The headword it
  inflects from sits named as such, with its own sense groups, **right under the form's first group**, not at the end:
  `left` answers its own first group and the `leave` block follows it. An exact entry the reader typed on purpose still
  wins the top of the screen: `bed` answers as `bed` and offers nothing. When the form's suffix pins a part of speech —
  only a verb takes `-ing` or `-ed`, only an adjective takes `-ly` — that group leads the headword's own, ahead of any
  frequency order. It is answered from the device and touches the network on no keystroke. Decided by the user
  2026-10-08.
  _Retired 2026-11-08, by the user. Successor: RL-87. The form's own translation came from the network call RL-86 no longer makes._
- [x] **RL-44** *(successor of RL-29)* — When a search finds nothing, the word is answered over the
  network on its own, and the reader asks for nothing. A suggestion RL-28 finds is offered above it
  and never instead of it: `whereat` offers `whereas` and still answers `whereat`. The answer carries the
  word's translation, its definition and one example sentence with its Spanish translation. It says
  it did not come from the dictionary, and says plainly when it could not be produced. A hyphenated
  string the dictionary has no entry for reaches this answer like any other word.
  _Retired 2026-11-08, by the user. Successor: RL-86. A form, an inflection and a slip one edit from a headword no longer spend a paid call._
- [x] **RL-42** — A word can carry **one example sentence using it**, with its Spanish translation,
  resolved and cached the same way and under the same decoration clause. This is not RL-08's path:
  RL-08 translates a sentence the reader typed, this shows the word in use.

  **The daily cap is the on-switch, not just a limit.** `WORD_TEXT_DAILY_CALL_CAP` is optional, and
  left unset the route answers `204` to every cold word: generated text is off until a number is set.
  **That number is 500, raised from 50 by the user 2026-09-11.** Measured against a real reading
  session: ~76 calls in 43 minutes, so 50 emptied mid-chapter. It bounds distinct new words per day, not
  words lacking a definition — the example generates for every word looked up, so a word that already
  has a definition still costs one call. A cap that bites costs nothing: the reader gets the screen
  RL-35 already draws.

  **The four numbers in production, kept by the user 2026-09-19.** `WORD_TEXT_DAILY_CALL_CAP` 500 is
  the whole day's budget: the three model routes — this one, RL-44's unlisted word and RL-46's phrase
  notes — all spend from the same `reading.model_spend` row, whichever claims it first.
  `PHRASE_NOTES_DAILY_CALL_CAP` 200 is a second, lower ceiling the notes route alone stops at.
  Per device and per day, `WORD_UNLISTED_DAILY_CLIENT_CAP` is 100 and `PHRASE_NOTES_DAILY_CLIENT_CAP`
  is 50, **both read against one shared `reading.client_spend` row**: a reader who spends 50 calls on
  unlisted words gets no phrase notes that day, having asked for none. That is the accepted price of
  one counter per caller.
  _Retired 2026-11-08, by the user. No successor. Examples are the reader's own phrases alone; the text route writes no example and the screen draws none. The caps above still bind the route for RL-41 and RL-45._

- [x] **RL-81** *(refines RL-43 and RL-79)* — Inside a sense, a translation that a Spanish word-frequency list does not vouch for (none of its content words among the 20,000 commonest) moves behind the rest; the dictionary's order stands for every other and nothing is promoted over a sibling. The order is written into the dictionary asset when it is built, so the answer, the three shown with «ver N más» and the line saved for a new lookup all follow it and the device receives no list. The list is hermitdave/FrequencyWords, OpenSubtitles 2018 Spanish, CC BY-SA 4.0; its credit is on `/cuenta`. Decided by the user 2026-10-30.
  - Seen working 2026-10-31 by the deploy critic on 5f8fd352. The order of the first three translations is RL-83.
  _Retired 2026-10-31, by the user. Successor: RL-83. The order of a sense's translations is now chosen by one offline model pass, with the frequency demotion kept beneath it._

- [ ] **RL-79** *(supersedes the «all of its Spanish translations» clause of RL-04)* — A word's translations show the first three on one comma-separated line and «ver N más» for the rest, in the answer to a word, in its row of `/registro` and in its history. Decided by the user 2026-10-30.
  _Retired 2026-10-31, by the user. Successor: RL-82. The row of `/registro` is one compact line with the main translation; the three translations and «ver N más» stay in the answer and in the history._

- [ ] **RL-01** — The app opens on one search box. It has focus, it sits in the thumb's reach, and it answers as the person types.
  _Retired 2026-10-30, by the user. Successor: RL-77. The box opens focused, so the keyboard covers the lower half of a phone: the box stays at the top, where the eye already is and the answer lands under it._

- [x] **RL-55** *(successor of RL-39)* — A lookup a reader settles on is recorded on the device,
  from the app's first day, only when it found something: an entry in the dictionary, a translation for a
  sentence, or, for a word the dictionary has no entry for, the network's answer (RL-44) once that
  answer arrived. A word whose network answer failed or never arrived, and a sentence that could not
  be translated, leave no row. A row holds what was typed, whether it was answered as a word or a
  sentence, the headword it actually reached when an inflected form was typed, and when. The record gains rows on its own and nothing edits one, but the reader can
  delete a row (RL-99) or empty it whole: on this device alone, or in the copy their account holds as well. Emptying this
  device alone leaves the account's copy standing, and a device that signs in afterwards sees it
  again. No screen on the read path shows the record. It is read to take it off the device — to a
  file, or to the copy held by the reader's account — and to bring back what the same reader's other
  devices recorded; never on the path that answers a lookup. Decided by the user 2026-10-08.
  _Retired 2026-10-18. Successor: RL-76. Offline, the word the dictionary has no entry for and the sentence that could not be translated left no row: the lookups a reader on a train needed most._

- [ ] **RL-71** *(successor of RL-52)* — With an account open on the device, nothing leaves it until the reader
  confirms the copy to that account, by its address, with one tap. From then on it sends up what this device already
  had and brings down what the others recorded, with no further act. When the device last copied for another reader, it sends up only what is searched after this
  confirmation; the earlier rows stay on the device and never reach this account. Signing out stops it. A device the reader
  retired stays retired: it offers no copy until the reader signs out and signs in, and then it copies as a new
  device. The sign-in link works only in the browser that asked for it. With no account, nothing leaves the device. Decided by the user
  2026-10-08. _Retired 2026-10-17, by the user. Successor: RL-73 (the reader signs in with a six-digit code typed on the device; the link works only in the browser that asked)._
- [x] **RNL-09** — The copy is never on the read path: **with no account turned on the app opens not
  one connection, and the box still opens, focuses and answers the same**; with the box in view not
  one request leaves while typing; the copy fires only when the reader confirms or retries it, when the tab
  is hidden, or once each time the reader opens `/registro` or `/cuenta` with the copy on; and a lookup answers in the same time with a ten-thousand-row merge in flight as without
  one. _Retired 2026-10-17, by the user. Successor: RNL-11 (a delete with the copy on starts one round of its own)._
- [x] **RL-65** *(successor of RL-20)* — The log can be exported from the app as a file the reader saves onto their device: every recorded search, with its date and the headword it reached, in a documented and versioned JSON shape, which is the complete copy. The export also offers a CSV for Anki beside it. The export is deliberate: it is reached from outside the search screen and nothing triggers it on its own. Decided by the user 2026-10-15.
  - Proved 2026-10-16, CI run 38960715884 on 9f50d5d1: `apps/wordbook/e2e/export.spec.ts:397,408,423,441,487,526,586,639` (the Anki controls, the file and its name, its type, pending, failed, zero, rows landed by a sync, no Worker), green.
  _Retired 2026-10-17, by the user. Successor: RL-72 (a network word's card carries its definition; no card, no CSV)._
- [x] **RL-24** — The copy never edits a row. A row names the device that recorded it and the number
  it carried there, so copying it twice does not duplicate it, going up or coming down, and what one
  device copies never overwrites what another wrote. An interrupted merge leaves the record whole in
  every sense that matters: what came down is valid, what did not comes down next time.

  The only thing it deletes is retiring a device, and it deletes exactly this: the searches that
  device had copied leave the copy, and that device stops syncing. **What had already come down to
  another device stays on that device**, and leaves it by clearing the app's data in that browser.
  The app says this before confirming and promises no more. _Retired 2026-10-16, by the user. Successor: RL-70 (a row the reader deletes leaves every device through a mark in the account copy)._
- [x] **RL-52** *(successor of RL-30)* — With an account open on the device, nothing leaves it until the reader
  confirms the copy to that account, by its address, with one tap. From then on it sends up what this device already
  had and brings down what the others recorded, with no further act. When the device last copied for another reader, it sends up only what is searched after this
  confirmation; the earlier rows stay on the device and never reach this account. Signing out stops it. A device the reader
  retired stays retired: it offers no copy until the reader signs out and signs in, and then it copies as a new
  device. The sign-in link works in any browser. With no account, nothing leaves the device. Decided by the user
  2026-10-08. _Retired 2026-10-16, by the user. Successor: RL-71 (the sign-in link works only in the browser that asked for it)._
- [x] **RL-50** — A translation the provider's public memory supplies is judged before the reader
  reads it, and sexual or obscene content is never drawn. The reader either gets a translation that
  answers what they typed, or is told the phrase could not be answered — never the provider's
  memory verbatim. A phrase the reader themselves typed is not the target: what is filtered is what
  comes back, not what goes out.
  - Measured 2026-09-20, `i love you`, `en|es`: `responseStatus: 200`, and
    `responseData.translatedText` holds an explicit sexual sentence at `match: 1`, `quality: 74`.
    It passes every gate `isUsableTranslation` applies — non-empty, not an echo, no warning prefix —
    so `app/api/translate/route.ts:118-120` returns it and `bestAlternativeTranslation`, RL's own
    fix for the empty primary field, is never reached.
  - **Choosing by score cannot do this.** `te quiero` sits in `matches[1]` with the *same* `match: 1`
    and the *same* `quality: 74`. The explicit entry wins on position alone, so no ordering by the
    provider's own numbers separates them.
  - **The model judges it. Decided by the user 2026-09-20**, over a length-disproportion rule and a
    word list. Disproportion would have caught this one — 67 characters answering 10 — and misses a
    short obscenity; a list has to be kept and vetoes the word when a reader looks it up on purpose.
    The model is the same one already in use, and this is the second place it is asked to judge
    content rather than produce it (`docs/wordbook/DESIGN.md`, the lazy gloss prune).
  - Not built. No board drawn for the state a reader sees when every candidate is refused.
  _Retired 2026-10-15. Successor: RL-64. The user overturned the 2026-09-20 pick of the model as judge for a word list: the model costs a call per answer and a list is deterministic._

- [x] **RL-20** — The log can be exported from the app as a single file the reader saves onto their
  device: every recorded search, with its date and the headword it reached, in a documented and
  versioned shape. The export is deliberate: it is reached from outside the search screen and
  nothing triggers it on its own. _Retired 2026-10-15, by the user. Successor: RL-65 (the export adds a CSV for Anki beside the JSON, which stays the complete copy)._
- [x] **RL-53** — When the provider's best pick for a sentence is unusable — empty, the quota warning, or an echo of
  what was typed — the route does not give up on the reply: it reads the provider's other candidates (`matches`)
  through the same gate and answers with the usable one of highest `match` score, whatever its position. Only when
  none is usable does the route answer 502. A quota refusal (`responseStatus` not 200) stops before `matches` is
  read. Measured live: MyMemory's best pick for «the cat sat on the mat» is empty while a lower entry answers it in
  full.
  _Retired 2026-10-09. Successor: RL-60. MyMemory prepended a word the sentence never had («it would be there» came back «Sin embargo, estaría ahí.»); the paid model now translates first and MyMemory is the fallback._
- [ ] **RL-57** *(successor of RL-37)* — A sentence the app cannot translate gets the same answer a string it never
  tried to translate gets: the app names what it could not answer and offers, underneath, the dictionary's own answer
  for each of its words. For a function word, that answer reads a hand-written table of about a hundred words, each
  with its common translation, before the dictionary's order; the table serves this fallback alone. It answers from
  the device, so it holds with no network at all. Decided by the user 2026-10-08.
  _Retired 2026-10-09. Successor: RL-59. The table also leads the word typed alone, with the dictionary folded beneath._
- [x] **RL-32** — The reader reads their record grouped by word: one row per word, with how many
  times it was searched, ordered by frequency, case-insensitive; and tapping a word opens every one
  of its searches with its date. This replaces the chronological list.
  _Retired 2026-10-08. Successor: RL-56. Grouped by spelling, `linger` and `lingered` were two rows with the same translations; the record is read to study the word, not the form._
- [x] **RL-37** — A sentence the app cannot translate gets the same answer a string it never tried
  to translate gets: the app names what it could not answer and offers, underneath, the dictionary's
  own answer for each of its words. This replaces the notice that only said the translation failed —
  a reader who typed a sentence and got nothing back now gets the dictionary's own words instead.
  It answers from the device, so it holds with no network at all.
  _Retired 2026-10-08. Successor: RL-57. A function word in the per-word fallback came out of the dictionary's frequency order (`something` as «basurita», `nobody` without «nadie»); a hand table now answers it first._
- [x] **RL-47** *(successor of RL-40)* — The form the reader typed leads the answer with its own
  translation and one example sentence, resolved over the network when the dictionary has no row for
  the form itself. The headword it inflects from sits **underneath**, named as such, with its own
  sense groups: `swishing` answers «silbando» and offers `swish` under it. An exact entry the reader
  typed on purpose still wins the top of the screen: `bed` answers as `bed` and offers nothing.
  **When the form's suffix pins a part of speech — only a verb takes `-ing` or `-ed`, only an
  adjective takes `-ly` — that group leads the headword's own, ahead of any frequency order.** It is
  answered from the device and touches the network on no keystroke.
  - Measured by `apps/wordbook/scripts/check-dictionary.ts` (D7, D12), the figures and the two filter rules
    are RL-40's: see its Measured sub-point under «Retired». D12 reads 23 candidates before the filter, 0 after.
  - Driven, not asserted: `bed` answers with its own entry and offers nothing; `left` offers `leave`,
    `faster` offers `fast`, `gone` offers `go`, `women` offers `woman`, `people` offers `person`.
    `word` offers nothing, so an answered query gains no clutter.
  _Retired 2026-10-08. Successor: RL-58. The headword block sat at the end of the answer, below every group of the form; it now rises under the form's first group._
- [x] **RL-39** *(successor of RL-38)* — A lookup a reader settles on is recorded on the device,
  from the app's first day, only when it found something: what was typed, whether it was answered as
  a word or a sentence, the headword it actually reached when an inflected form was typed, and when.
  A word that matched nothing and a sentence that could not be translated leave no row — neither had
  an answer to record. The record gains rows on its own and nothing edits one, but the reader can
  empty it whole: on this device alone, or in the copy their account holds as well. Emptying this
  device alone leaves the account's copy standing, and a device that signs in afterwards sees it
  again. No screen on the read path shows the record. It is read to take it off the device — to a
  file, or to the copy held by the reader's account — and to bring back what the same reader's other
  devices recorded; never on the path that answers a lookup. Decided by the user 2026-09-10.
  _Retired 2026-10-08. Successor: RL-55. A word the network answered had an answer to record; leaving it out hid from the record the words a reader needed most._

- [ ] **RL-36** — The answer to a concrete noun can carry an image, requested as the answer draws and
  only with a connection. The image never blocks or delays the answer; offline, with no result, or on
  failure, the answer draws just the same, with no gap left for it. The image comes from Openverse, a
  search over permissively licensed photos, and the request no longer goes straight from the device to
  a party of its own: it passes through a route handler of this app's own, the shape RL-09 already
  uses for the sentence path, and the bytes it returns are re-served from storage this app owns. The
  price moves with it: the image's original host stops seeing which word a reader looked up or from
  which address, and this app's own server starts — once per word, because the result is cached for
  every reader after the first. Each image's author, licence, licence link and source stay attached to
  it and are credited by file in `/cuenta`, next to RL-33's own credit.

  **«Concrete noun» is a test the code runs, not a phrase in this line.** Written 2026-09-11, after
  the reader hit `grudge` and got a photograph of someone underwater. The headword must carry a noun
  sense **and** score at least 3.0 for concreteness; a headword with no concreteness score is asked
  for no image at all. Absence is already a screen this app draws, so a word with no photo costs the
  reader nothing. Measured that day against the live Openverse and the built index: of 36 headwords
  probed, concrete nouns came back relevant **12 of 12**, abstract nouns **2 of 12**, non-nouns
  **6 of 12** — 55.6% overall. A noun-only filter buys almost nothing, because **12 of the 12
  abstract headwords probed carry a noun sense too**; concreteness separates them cleanly, every
  concrete probe scoring 4.58 or above and every abstract one 2.37 or below. The scores come from
  Brysbaert, Warriner and Kuperman's 40,000-lemma norms, which cover 14,533 of the dictionary's
  37,429 noun headwords, so at the 3.0 threshold an image is possible for **9,942 headwords — 16.9%
  of the dictionary** rather than all of it. **That source states no licence**, unlike SUBTLEX-US in
  RL-43; the user took it knowingly on 2026-09-11 and it is credited in `/cuenta` all the same.
  _Retired 2026-09-14. No successor. The user's own words: «no me interesan las imágenes, habíamos
  decidido sacarlas y al parecer ahora hay un loading de ella». Measured against production at 390px,
  for `sleep`: the empty 76px square appeared at 643 ms and was gone at 847 ms — **204 ms of a grey
  square that can never fill**, because production carries no `SUPABASE_STORAGE_*` and no
  `WORD_PHOTO_DAILY_CAP`, so `/api/word/photo` answers 204 for every word outside the 26 rows already
  cached._

- [x] **RL-40** — An inflected form resolves to its headword, and the answer names both the form
  typed and the headword reached: `went` finds `go`, `children` finds `child`, `studies` finds
  `study`. When the form typed is itself a headword, its own entry answers first and the headword it
  also inflects from is **offered below it, never instead of it**: `left` answers as «izquierda» and
  offers `leave` under it. Board: `PalabraConFlexion`.
  - Measured 2026-09-10 by `apps/wordbook/scripts/check-dictionary.ts`: **D7 back to 53/53** from the
    34 that `#128` left, and **D12 new — 23 candidates carried a defect before the filter, 0 after** (written as 27 on 2026-09-10; re-measured 2026-10-08).
    The filter is two rules, both driven against the shipped asset: a one-letter lemma is not a lemma
    (`bed` → `b`), and a regular suffix rule loses to `IRREGULAR_FORMS` where the table governs that
    category (`bed` → `be`, whose real past is `was`/`were`). Matched by rule family, not blindly:
    `running` → `run` survives, because `-ing` has no irregular family to lose to even though `run`
    is in the table for `ran`.
  - Driven, not asserted: `bed` answers with its own entry and offers nothing; `left` offers `leave`,
    `faster` offers `fast`, `gone` offers `go`, `women` offers `woman`, `people` offers `person`.
    `word` offers nothing, so an answered query gains no clutter.
  _Retired 2026-09-11. Successor: RL-47. Its lemma resolution and its one-letter and irregular-family
  filters all survive; what changed is the order. Measured in production that night: `swishing`
  answered `swish` · ADJETIVO · «sofisticado, refinado», and `sternly` answered `stern` ·
  SUSTANTIVO · «popa». The exact entry winning the top is right for `bed` and wrong for a form that
  is only a form, and RL-40 could not tell the two apart. The `bed` half is written into RL-47._

- [ ] **RL-29** — When a search finds nothing and no suggestion fits, the reader can ask for the word
  to be answered over the network, and only by asking: nothing is sent until they do. The answer says
  it did not come from the dictionary, and says plainly when it could not be produced.
  _Retired 2026-09-11. Successor: RL-44. Never built. The reader measured the dead end in production
  the night of the deploy — `whereat`, `coccidiosis`, `mangels` and `milk-pails`, four real words,
  none of them a typo — and took the control out: the answer comes on its own. The half that says
  the answer did not come from the dictionary, and says plainly when it failed, survives in RL-44._

- [x] **RL-06** — An inflected form resolves to its headword, and the answer names both the form typed and the headword reached: `left` finds `leave`, `went` finds `go`, `children` finds `child`, `studies` finds `study`.
  - Measured 2026-09-07 by `apps/wordbook/scripts/check-dictionary.ts` (D9), over a sample of 2,345 regular surface forms generated from 301 stride-sampled single-word letter headwords by applying the regular suffix rules, plus all 386 `IRREGULAR_FORMS` surfaces: the real coverage figure is the **irregular-only rate, 367/386 = 95.1%**, the only non-circular signal since those surfaces come from a hand-written table no rule can reach. The generated forms resolve at 2345/2345 = 100.0%, a closed loop that proves the resolver inverts its own suffix rules, not real coverage. Blended (generated + irregular together, the number that includes the closed loop): 2712/2731 = 99.3%.
  _Retired 2026-09-10. Successor: RL-40. `#128` stopped guessing at a word the dictionary already
  carries, which was right for `bed` — it was drawing «"bed" es una forma de "b"» — and wrong for
  every surface form that is also a headword. Measured that day: **19 of the 53 `INFLECTION_FIXTURE`
  pairs stopped resolving** and `check:dict`'s D7 sat red on `integracion` for a day, unseen because
  `check:dict` was not in CI. The reader of «he ran faster» was answered «ayunador»; of «he has
  gone», «ido, ha muerto»; of `women`, «Femenil». RL-40 keeps the exact entry first and puts the
  inflection back underneath it._
  _Its D9 numbers above are what 2026-09-07 measured and are kept as that. Read today they differ —
  generated 1880/2345 = 80.2%, blended 2247/2731 = 82.3%, irregular unchanged at 95.1% — and **that
  drift is not `#128`'s**: the three figures come out identical with and without its line. Whatever
  moved them is older and unfound. RL-40 takes no number from here; it measures its own._

- [x] **RL-38** — A lookup a reader settles on is recorded on the device, from the app's first day,
  only when it found something: what was typed, whether it was answered as a word or a sentence, the
  headword it actually reached when an inflected form was typed, and when. A word that matched
  nothing and a sentence that could not be translated leave no row — neither had an answer to record.
  The record only ever gains rows: nothing edits or deletes one. No screen on the read path shows it.
  It is read to take it off the device — to a file, or to the copy held by the reader's account — and
  to bring back what the same reader's other devices recorded; never on the path that answers a
  lookup.
  _Retired 2026-09-10. Successor: RL-39. The reader's own way to empty the record, decided the same
  day, is the reason "nothing edits or deletes one" stopped being true._

- [x] **RL-14** — Once installed, looking a word up touches the network in no way, on no keystroke.
  _Retired 2026-09-08. Successor: RL-35. The word's image (RL-36), decided the same day, is the
  reason this stopped being true: it reaches the network as the answer draws._
- [x] **RL-19** — Every lookup a reader settles on is recorded on the device, from the app's first
  day: what was typed, whether it was answered as a word or a sentence, the headword it actually
  reached when an inflected form was typed, whether it found anything at all, and when. The record
  is append-only. It is read back only where the reader asks for it — to carry the words they looked
  up into practice, or to take them off the device — and never on the path that answers a lookup. _Retired 2026-09-08. Successor: RL-21._
- [ ] **RL-05** — While the string is being treated as a word, up to ten headwords that begin with
  it are offered. Choosing one answers it. _Retired 2026-09-07. Successor: RL-18._
- [x] **RL-17** — Every lookup a reader settles on is recorded on the device, from the app's first
  day: what was typed, whether it was answered as a word or a sentence, the headword it actually
  reached when an inflected form was typed, whether it found anything at all, and when. The record
  is append-only and nothing in the interface shows it. _Retired 2026-09-07. Successor: RL-19._
- [ ] **RL-23** — Turning the copy on in a device sends up the record already there and brings down
  what the reader's other devices recorded. The reader knows both figures before anything happens:
  they are told how many searches will go up and how many will come down, and turning it on is what
  authorises it. _Retired 2026-09-08. Successor: RL-30._
- [x] **RL-15** — The dictionary's source, its edition and its CC BY-SA 3.0 licence are named in the interface, one tap from the box, linking to the source and to the licence text, and stating that what the app ships is a reformatted extract distributed under the same licence. _Retired 2026-09-08. Successor: RL-33._
- [x] **RL-21** — Every lookup a reader settles on is recorded on the device, from the app's first
  day: what was typed, whether it was answered as a word or a sentence, the headword it actually
  reached when an inflected form was typed, whether it found anything at all, and when. The record
  only ever gains rows: nothing edits or deletes one. No screen on the read path shows it. It is read
  to take it off the device — to a file, or to the copy held by the reader's account — and to bring
  back what the same reader's other devices recorded; never on the path that answers a lookup.
  _Retired 2026-09-09. Successor: RL-38._

- [ ] **RL-48** — A search that found nothing is recorded like any other the reader settled on, so the
  record holds what the dictionary could not answer and not only what it could. The same settling rule
  governs it: a word half-typed is never a row.
  _Retired 2026-10-08. Successor: none — superseded by RL-39, which the user kept: a search that found nothing leaves no row. Never built._

- [ ] **RL-30** — With an account open on the device, the copy starts on its own and is never asked
  about: it sends up what this device already had and brings down what the others recorded, with no
  act from the reader and no switch that turns it off. Signing out is the only way to stop it. With
  no account, nothing leaves the device.
  _Retired 2026-10-08. Successor: RL-52. A copy that starts on its own cannot tell the reader's own sign-in from a link someone else opened for them; the copy now waits for one confirmation._

- [ ] **RL-31** — A string of more than one word that the dictionary has no entry for, and that is
  not treated as a sentence, never gets silence: the app names what it did not find and offers,
  underneath, the dictionary's own answer for each of its words. It answers from the device, and
  touches the network on no keystroke.
  _Retired 2026-10-08. Successor: RL-54. With `PHRASE_MIN_TOKENS = 2` its branch was unreachable: any string of two or more words without an entry goes to the phrase route._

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
| Extracted payload | 8,389,666 bytes = 8.0 MiB raw, 2.9 MiB gzipped |

Every figure in this table is read from `apps/wordbook/public/dictionary/manifest.json`, which the
build writes beside the asset. Re-read it after a rebuild; do not carry a number forward. Corrected
2026-09-09, when four of them had drifted from the shipped asset: headwords 58,946 → **58,944**,
entries with IPA 36,320 → **36,359**, entries without 27,938 → **27,899**, and a payload written as
«8.2 MB» that is neither 8.39 MB nor 8.00 MiB.

The 16,112 multi-word entries are why RL-03 looks the whole string up before it
counts tokens: `give up` is a headword, not a sentence.

### Invariants

Rules the model must always guarantee, regardless of how they are implemented:

- The dictionary is data, never state. Nothing the reader does mutates it.
- A headword is a group of senses, never a row. Its senses, its parts of speech,
  its pronunciations and its translations answer together or not at all.
- A word's answer never touches the network (RL-35). Its definition and its network translations (RL-41, RL-45)
  do, and only with a connection: decoration, never a condition of the answer. That request goes to
  a route handler of this app's own, never straight to a party of its own.
- The payload is installed whole or not at all. There is no partial dictionary
  a lookup could read from.
- The interface never asserts a browser capability it has not asked for at
  runtime.
- The device holds exactly one copy of the payload.
- The record gains rows on its own; only the reader removes one (RL-99, RL-70) or empties it, on the device and in the copy alike. A row is identified by the
  device that wrote it and the number it carried there.

---

## 3. Architecture

A Next.js application whose data lives on the device.

Principles, not recipes:

- **The read path has no backend for its text.** The dictionary ships as a static asset and is read
  locally; a word's answer touches the network on no keystroke (RL-35). The app has three server
  surfaces and none of them is on that path: the sentence translation (RL-09); the copy of the
  reader's record — its sync, its wipe, the devices that hold it and, since 2026-11-12, the review's cards (RL-22, RL-25, RL-93) — which runs on the
  same Supabase as `apps/homefund`, in a schema of its own, and only once the reader opened an account on
  purpose; and the word's decoration (RL-41, RL-45), which reaches the network only after the text is
  already drawn and never changes or delays it. With no account, nothing of the reader's record leaves
  the device (RNL-11); the decoration reaches the network with or without one, because it is not the
  reader's record.
- **A word's definition and its network translations are the things on that path that do reach the network**
  (RL-41, RL-45), and each goes through a route handler of the app's own, not straight to a party of
  its own. Decided by the user 2026-09-10: hiding the request behind a route of the app's own is
  exactly what RL-09 already does for the sentence path, and it is what keeps a third party from
  learning which word a reader is looking up. The request reaches the network only as the answer
  draws and only with a connection, and never blocks or delays the text.
- **The server surface is nine route handlers, five pages and one file of server actions, and nothing else** (`/repaso` added 2026-10-30, RL-68; `/mcp` 2026-12-09, RL-100). Counted
  2026-09-14 against the files `apps/wordbook/app` serves, correcting a figure stale since before this
  slice: the text here read «five route handlers and one page … becoming seven» and had fallen three
  handlers and three pages behind what had already shipped.
  - `app/api/translate/route.ts` — the sentence path (RL-09). Justified by two things a client
    cannot do: keep the provider's identity and key off the client, and make swapping the provider a
    one-file change.
  - `app/api/log/sync/route.ts`, `app/api/log/clear/route.ts` and `app/api/devices/route.ts` — the
    copy of the reader's record, its wipe, and the devices that hold it (RL-22, RL-25). The sync route also carries deletion marks (RL-70) and, since 2026-11-12, the review's cards, senses and deletions (RL-93), in the same request and the same answer: the review is the reader's too, and a round stays one request. They answer
    **only** a request that carries a session the reader opened on purpose; with no account they
    answer 401 without opening a connection.
  - `app/auth/confirm/route.ts` — landing the sign-in link (RL-22).
  - `app/mcp/route.ts` — the copy of the reader's record over MCP (RL-100). It answers only a request whose bearer is an
    invited reader's Supabase access token, and reads and writes the copy under that reader's policies; with no token
    it answers 401 without opening a connection.
  - `app/actions/account.ts` — the server actions of `/cuenta`: the sign-in link request (RL-22, RL-69, RL-75, RL-89), the
    code check (RL-73) and sign out. Added to this list 2026-11-08; it was already serving.
  - `app/api/word/text/route.ts` — the word's decoration (RL-41, RL-45): a definition for the entries
    that carry none, and the network translations of a thin one. Answers with no session, caches what it resolves, and
    answers with nothing rather than a provider's own error on any failure.
  - `app/api/word/unlisted/route.ts` — a word the dictionary has no entry for, answered over the
    network on its own (RL-86).
  - `app/api/phrase/notes/route.ts` — the terms a translated sentence names as not obvious (RL-46).
  - `app/cuenta/page.tsx` — a server component that reads the session and queries nothing.
  - `app/page.tsx`, `app/registro/page.tsx` and `app/registro/[palabra]/page.tsx` — the box and the
    reader's own record.
  - `app/repaso/page.tsx` — the review (RL-78): a shell; the record and its cards are read on the device.
- **The word's text never passes through any of them.** That is the claim "no backend" actually
  protects, and it is the one to check before adding a ninth: not how many handlers exist, but whether
  the answer's text still touches none of them (RL-35, RNL-11). The word's decoration — its
  definition and its network translations (RL-41, RL-45) — does touch one of them, but only once the text already
  stands on its own: it arrives late, arrives only sometimes, and its absence never changes or delays
  the text it decorates.
- **A local MCP server (RL-27) is not part of the deployed app.** It is a
  script the reader runs on their own machine, over the file `/registro`
  exported (RL-72), never over the deployed app's network. It does not
  contradict "there is no backend": nothing about it ships, runs on Vercel,
  or answers a request from a browser.
- **IndexedDB is the durable payload cache.** It is the only store with the
  volume for 8.0 MiB and the transaction boundary RL-13 needs to make the install
  whole-or-nothing.
- **A Worker is the query engine.** The dictionary is parsed and searched off
  the main thread, so that RNL-01 and RL-01 hold on the same keystroke.
- **A service worker caches the shell**, and only the shell: everything except
  the payload and the translate route. The payload has its own store and its own
  progress; the route must never answer from a cache.

---

## 4. Stack

| Need | Choice | What it saves |
|---|---|---|
| Framework | **Next 16.4.1** | Routing (bumped from 16.3.3 on 2026-10-15: CVE set in 16.0.0–16.3.7), the static export of the payload, and the one route handler the sentence path needs. |
| UI | **React 19.2.8** | The version Next 16.4.1 pairs with. |
| Language | **next-intl 4** (`^4.13.7`) | The Spanish catalogue RNL-02 requires, with date and number formatting. |
| Validation | **Zod 4** (`^4.4.3`) | One schema serves the translate route's input and its types. |
| Components | **Radix Themes 3** (`@radix-ui/themes ^3.3.0`) | Layout, typography, controls and theming as components with props, one stylesheet, no build step. |
| Icons | **lucide-react** (`^1.34.0`) | An icon set, chosen independently of the component library. |
| Types | **TypeScript**, with **@typescript/native-preview** | `tsgo` checks the project in seconds. |
| Lint | **eslint**, with **eslint-config-next** | The rules the framework's own conventions need. |
| Browser verification | **Playwright** (`@playwright/test ^1.62.1`, dev) | Drives a real browser for the facts no server-side check reaches: the offline open, the install progress, the 360 px viewport and the tap targets. |
| Postgres | **postgres 3 + drizzle-orm 0.45** (`^3.4.9`, `^0.45.2`) | The copy of the record over the Supabase orbit already has, with the same client and the same ORM. |
| Migrations | **drizzle-kit 0.31** (`^0.31.10`, dev) | The `reading` schema versioned in the repository, with a migration journal of its own. |
| Auth | **@supabase/ssr 0.12** (`^0.12.5`) | The cookie session and the magic link, with the same claim verification orbit uses. |
| Environment | **@t3-oss/env-nextjs** (`^0.13.11`) | Fails at build time on a missing variable, not in production. |
| Supabase client | **@supabase/supabase-js** (`^2.112.4`) | The retryable-error test the sign-in code check uses; the sessions themselves ride on `@supabase/ssr`. |
| Shared auth | **@repo/supabase-auth** (workspace `*`) | The cookie session and claim verification the apps share, already written and proved. |
| Harness registry | **@repo/harness-registry** (workspace `*`, dev) | Records every identity and run a suite creates, so a purge names only its own rows. |
| Script runner | **tsx** (`^4.23.12`, dev) | Runs the dictionary build, the checks and the harness scripts under `node --import tsx`. |
| Type packages | **@types/node** (`^22`), **@types/react**, **@types/react-dom** (`^19`, dev) | The types `tsgo` and `eslint` read. |
| MCP | **mcp-handler 2** (`^2.4.0`), **@modelcontextprotocol/server 2** (`^2.4.0`) | `/mcp` (RL-100): the protocol, the transport and the bearer door, as HomeFund, Nodex and TimeLog serve theirs. |
| Spaced repetition | **ts-fsrs 5** (`^5.4.2`) | The FSRS scheduler RL-68 reviews with; 6.0.0 was two days old when chosen. |
| TEI parse | **fast-xml-parser** (`^5.11.1`, dev) | Streams the source TEI into the payload; the build script's only dependency. |

Playwright and `fast-xml-parser` are development dependencies. `fast-xml-parser`
is build-time only: it runs in the script RNL-04 names and never reaches the
bundle.

### Do not install

| Library | Use instead |
|---|---|
| Any client-side database or ORM | IndexedDB directly: the payload is one store, read-only after install. |
| Tailwind, shadcn/ui | Radix Themes is the system. |
| Zustand / Redux | State is one worker and one hook. |
| `localStorage` for the payload | IndexedDB: 8.0 MiB does not fit and would not survive. |
| A wrapper library around IndexedDB | The store is 80 lines. |
| Workbox, or any service-worker framework | The worker is 80 lines, and caching a hashed build output needs no library. |
| Any NLP or stemming package | The inflection module is 200 lines and a table. |
