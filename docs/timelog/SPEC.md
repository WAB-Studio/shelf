# TimeLog — specification

> Section 1 is the contract: what the code does today. Codes are never renumbered nor reused.

---

## 1. Specification

### Context

A person wants to know where the computer's hours go. Nexus, the desktop app (`WAB-Studio/nexus-desktop`), records it on
the PC, minute by minute, and only its daily summary leaves the machine. TimeLog keeps that summary where the person and
Claude can read it.

The unit is the **app-day**: the seconds one app was in front while the person was at the computer, on one civil day in
Bogotá, from one device. The same upload also carries the **site-day** (seconds per website hostname), the **page-day**
and **window-day** (per page and per window title), the **Claude Code day** and its sessions: seconds per day, classified
on the PC, with private windows and an exclusion list left behind. Nothing finer is ever sent or stored.

Interface language: Spanish or English, the person's choice (RT-12). A person reads only their own log.

### Functional requirements

**Upload**

- [x] **RT-02** An upload replaces that device's day whole: sending the same day twice leaves one copy, and a later
  upload of a day already sent corrects it.
- [x] **RT-16** An upload is classified on the PC and carries, per device and day, only seconds in buckets: per app; per
  window title inside an app (never a browser's: its titles are its pages, and the server drops one that arrives); per
  website hostname and per page (its address without credentials, query and fragment, and its title); and Claude Code's
  seconds per day and per session (id, project folder, first and last message of the day). It never carries an event, a
  URL's query or fragment, or the content of a Claude Code message.
- [x] **RT-13** An upload may carry, per device and day, the seconds each website was in front, by hostname alone
  (`github.com`, `claude.ai`; no `www.`). A day that names its sites replaces them whole for that device; a day that
  does not leaves them as they are.
- [x] **RT-14** An upload may carry, per device and day, the seconds Claude Code was working: the stretches between
  consecutive messages of its session logs at most five minutes apart (a lone message one minute), merged across
  sessions and cut at the Bogotá day. A day naming it replaces it whole; a zero stores no row.
- [x] **RT-18** A day may carry the person's window titles per app and their pages; each part a day names replaces that
  device's day whole, a part it does not name is left alone. The server refuses a page that is not a bare `http(s)`
  address under its own hostname.
- [x] **RT-19** A day may carry its Claude Code sessions: id, project folder, first and last message and active seconds,
  on the same replace rule.
- [x] **RT-20** The PC drops, before building anything, private windows and everything on a local exclusion list of
  hosts (with their subdomains) and apps. The list ships with Colombian banks (bancolombia.com, davivienda.com,
  bbva.com.co, nequi.com.co, daviplata.com) and password managers, and the person edits Nexus's copy of it on the PC.
- [x] **RT-40** Uploads come from Nexus: with TimeLog on, it uploads every hour to `/api/ingest` signed with the person's
  own sign-in (their Supabase access token, RT-37), so it needs no key. Wherever the interface explains how data arrives
  (an empty «Hoy», «Semana» or day, a site list that never arrived, «Llaves») it says to install Nexus and turn TimeLog
  on, and links Nexus's latest release (`github.com/WAB-Studio/nexus-desktop/releases/latest`). The ingest door also
  takes a key.

**Access**

- [x] **RT-08** A person signs in by email. Only an address on the shared allow-list (`access.allowed_emails`, read as
  `timelog.allowed_emails`) may: an address added once may sign in to HomeFund, Nodex, TimeLog and WordBook.
- [x] **RT-37** An upload and the MCP server name their person by a key or by an invited person's Supabase access token,
  never by a cookie. A key is shown once, kept as its hash, named by the person, and can be revoked; a revoked key
  uploads, reads and writes nothing. A token (`Authorization: Bearer <token>`) opens both as that person: signature,
  expiry, issuer, audience and role are checked, and an address off RT-08's list is refused. The MCP server answers a
  day's apps, a week's days and apps, a range of days' totals (`get_daily`, RT-25) and the person's projects
  (`list_projects`: the VS Code-family folders of RT-23 seen in the last 90 days, `archived` when unseen in the last 30),
  and writes one thing: a block (`log_block`), a meeting or a study session Nexus logs by its title alone, its start, its
  seconds, an optional project and the seconds TimeLog already tracked during it. Those tracked seconds are relabelled
  into the block, never added again. A transcript, notes or any other field is refused. A block answers its
  `nexus/commandId` once.

**Screens**

- [x] **RT-41** Every signed-in screen shares one header: the logo and «TimeLog», the sections «Hoy», «Semana», «Llaves»
  and «Nexus» (the portal, same tab), the theme switch (RT-39) and the language switch (RT-12). Under 720 wide the
  sections sit in a bar at the foot. The content runs to 1100; from 900 wide «Hoy», a day and «Semana» put their
  sections in two columns: Apps and «Por clase» in the wide one; «Reuniones y estudio», Sitios, Proyectos and Claude in
  the narrow one, each a raised panel. Under 900 they stack in that order.
- [x] **RT-04** «Hoy» lists today's apps, longest first, with each one's time and the day's total. A day with no upload
  says so and says when the last upload arrived.
- [x] **RT-11** Any past day opens on its own screen (`/dia/<day>`), the same as «Hoy»; from «Semana» a day is reached by
  touching it. A day that is not a real date, or is still to come, is a 404; a past day nothing arrived on opens the
  empty day.
- [x] **RT-29** «Hoy» and a day open on the top line: ‹ and › («Día anterior», «Día siguiente»), the title («Jueves 19
  nov»), a «Hoy» link when the day is not today and, on today, «Actualizado hace…». Then the four figures (RT-35), the
  day's stacked bar by class (RT-32) and the sections of RT-41: Apps (eight rows, each a name and one bar, then «y N apps
  más · X»), Sitios (each site opening onto its pages), Proyectos (RT-23) and one Claude line «26 min en pantalla ·
  Claude Code trabajó 1 h 7 min» that opens Claude Code's sessions named by project, with their span (RT-19). An app
  row opens onto its longest window titles. claude.ai is a site like any other; a source that never arrived says so
  once, in a sentence. A row that opens carries its › at the row's start. An app reads under its readable name: a
  `-Win64-Shipping` suffix is dropped, `VALORANT` reads «Valorant» and `javaw` «Minecraft». When more than one device
  uploaded, a line names the sum and each device.
- [x] **RT-35** «Hoy», a day and «Semana» open on four figures side by side (two a row on the phone): «En la computadora»
  (the total and «en N apps»), «Clase principal» (its name in its colour, its time and share), «App que más usaste» and
  «Claude Code» (the agent's time and «N de Claude en pantalla»; «—» and «Sin datos de Claude» when neither arrived).
  Under them the class bar, with no legend: «Por clase» writes every class with its share and time.
- [x] **RT-05** «Semana» shows Monday to Sunday: each day's total and the week's apps, longest first. ‹ › step a week at
  a time back to the first upload and forward to this week.
- [x] **RT-30** «Semana» opens on «16 – 22 nov» with ‹ and › («Semana anterior», «Semana siguiente») and «Esta semana»
  when it is not this week; then the four figures, the seven days in one panel (rows on the phone, seven standing bars
  from 900 wide), each a link to its day with its figure («9 h 52 min») against the week's longest day; a day not reached
  is dimmed and reads «—». Each day is floored to whole minutes and the total is the sum of those minutes. Then the
  sections of RT-41 for the week and, at the foot, «Exportar esta semana» and «Exportar otras fechas».
- [x] **RT-23** The day shows «Proyectos»: the seconds in VS Code-family windows (VS Code, Insiders, OSS, VSCodium,
  Cursor) grouped by the workspace folder their window title names, read from the window rows RT-18 stores.
- [x] **RT-32** Time is split into ten classes, each written wherever it shows: Programar, IA, Reuniones y trabajo,
  Mensajes, Juegos, Videos y redes, Compras y pagos, Estudio, Sistema, Otras. An app takes its class by its readable
  name; a game is also any `*-Win64-Shipping` process, and `javaw` is Minecraft. A browser's seconds are split across the
  classes of the day's sites in proportion to each site's seconds, a subdomain taking its parent's rule; browser time no
  site accounts for counts in Otras. A page whose title names studyAid («… · studyAid» or exactly «studyAid», any case)
  is Estudio whatever its host. These sites are Estudio: wordbookapp.vercel.app (`*.vercel.app` stays Programar),
  duolingo.com, ankiweb.net, coursera.org, udemy.com, platzi.com, khanacademy.org; the Anki app is too. A screen with
  sites but no pages falls back to the host's class. The browser's own row stays in Apps, drawn in its sites' main
  class.
- [x] **RT-38** «Hoy», a day and «Semana» list the blocks (RT-37) under «Reuniones y estudio», each its title, start and
  time, a meeting in the colour of «Reuniones y trabajo» and a study session in that of «Estudio». A block adds to the
  day's total and to its class only the seconds TimeLog had not tracked.
- [x] **RT-06** «Llaves» creates a key, names it, shows it once, lists the keys with their last use, and revokes one
  after a confirmation. It says its keys are for Claude Code and that Nexus needs none.
- [x] **RT-33** «Llaves» opens on the key name and «Crear llave», shows a new key once, then lists the keys. «Conectar
  Claude» is a collapsed section: one sentence and the command that adds the MCP server to Claude Code with the key (the
  key just created, else a placeholder), its copy button on the row of what it copies; a key revoked on the screen leaves
  it at once, with its commands. «Exportar» opens with one sentence; what the file holds is a collapsed «Qué trae el
  archivo». Both are one raised card, 760 wide at most.
- [x] **RT-25** «Exportar» downloads a CSV with a row per day of a range of up to 366 days, cut at today: `day`, seconds
  at the computer, in Claude Code, on claude.ai, in the Claude app, `claude_seconds` (the three added),
  `claude_screen_seconds` (claude.ai and the app), the top app and its seconds, and `uploaded` (1 when any upload
  reached the day, 0 when none did). Shortcuts: this week, last 30 days, this month. The MCP server answers the same
  rows (`get_daily`).
- [x] **RT-12** The interface is served in Spanish and in English. The language is the person's choice, kept in a cookie,
  else the browser's, else Spanish; no address changes with it.
- [x] **RT-39** The header holds a theme switch: one press steps «sistema» → «claro» → «oscuro», its glyph (a screen, a
  sun, a moon) shows the choice in force and its label names it and the next. «Sistema» is the default and follows the
  system's mode, live. The choice is kept on the device, applies before the first paint and reaches another open tab.

### Non-functional requirements

- [x] **RNT-01** Every row is the person's alone: RLS on every table, read as `authenticated`, and no role reaches a table
  but through a policy or a definer function.
- [x] **RNT-02** An upload is one transaction: a day is never half replaced.
- [x] **RNT-03** Seconds are integers. Hours and minutes are derived for display, never stored.
- [x] **RNT-04** A screen fans its reads out at once and pays one session settle per read.
- [x] **RNT-05** No proof calls a paid service.
- [x] **RNT-06** A screen that waits on the server draws its shape (a skeleton) once the wait passes 200 ms, and a button
  that calls the server says what it is doing and takes no second press until it answers. A refresh keeps the screen on
  view.

### Not built yet

- Retiring the key on the ingest door (RT-40): Nexus signs with the person's token; the key path stays for now.

### Retired codes (never reuse)

RT-01, RT-03, RT-07, RT-09, RT-10, RT-15, RT-17, RT-22, RT-24, RT-26, RT-27, RT-28, RT-31, RT-34, RT-36.

---

## 4. Stack

The monorepo's: Next.js 16, React 19, next-intl, drizzle-orm on Supabase Postgres, `@repo/supabase-auth`, `mcp-handler`.
Nothing else is installed for TimeLog.
