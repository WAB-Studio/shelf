# Traps

What the code does not tell you and has already cost time. Read the sections that touch your work before writing a
query, a migration or a spec. Working rules live in `AGENTS.md`; this file holds only the traps behind them.

## Postgres and Drizzle

### An embedded column renders bare in a projection
- `${table.id}` inside a `sql` fragment in a `.select({...})` projection renders unqualified; Postgres binds it to the
  innermost relation and the subquery becomes a constant `InitPlan`. No error, wrong rows.
- Bind a qualified literal once (``const outerId = sql`"transactions"."id"` ``). Prove it with `EXPLAIN (VERBOSE)`: the
  outer reference must plan as a `SubPlan`.

### `.insert()` names every column, so a column-scoped GRANT refuses it
- The builder lists every column and fills the unset ones with `default`; a column-scoped `GRANT INSERT` reads that as a
  write and raises `42501`. Use `insertRow` (HomeFund; the lint rule bans the builder) or a raw statement naming only the
  granted columns.
- A column added to a table granted column by column (`reading.lookups`) needs its own `GRANT INSERT (…)`. A probe run as
  the migration's superuser passes; prove it as `authenticated`.

### An array binding is not an array
- Drizzle expands a JS array in a `sql` template into a parenthesised list: `($2,$3)::date[]` raises `42846`.
- Pass one `jsonb_to_recordset` parameter (`db/jsonb-param.ts`), `sql.param`, or an explicit `ARRAY[...]::text[]`.

### Compared as text: a JS Date would drop the microseconds
- postgres.js serialises any parameter Postgres types as `timestamptz` through a JS `Date`, flooring it to milliseconds;
  a row then compares greater than its own stamp.
- Cast inside the SQL from text (`$1::text::timestamptz`) or compare `::text` on both sides. Carry stamps as strings.

### `now()` ties a whole batch: the cursor is the tuple, not the timestamp
- `now()` is the transaction's clock, so one batch insert stamps every row identically. A `stamp > $since` cursor either
  drops the rest of the tie or repeats it forever.
- Order and compare on a unique tuple (`(stamp, device_id, local_id)`). Test with more rows than one page.

### Days and times drift across zones
- Servers run on UTC. next-intl formats in the server's zone unless given the browser's `timeZone`; prove a date
  assertion with `TZ=UTC` on the server process.
- `col::date` casts in the session zone, UTC: from 19:00 Bogotá it is tomorrow. Convert through the app's zone
  (`(col at time zone …)::date`); never compare an instant string with a day string; test with an instant at 23:30.
- `postgres@3` on a pool with no `drizzle()` over it (a script's own) parses a `date` into local midnight. Carry days as
  strings or cast `::text`.

### A plpgsql body is text, checked only when it runs
- Widening a `returns table` shadows the columns below it: a bare column named like an OUT variable raises `42702` at
  runtime, not at `CREATE`. Audit the body; run `db:check-rls` whenever a migration replaces a function.
- `ALTER TABLE … SET SCHEMA` carries indexes, constraints and policies, never function bodies, and `search_path = ''`
  gives them no fallback. Rewrite them from `pg_get_functiondef`, filtered to your own schemas.

### A data-modifying CTE always runs; an unreferenced `SELECT` CTE may never run
- A function called for its side effect in a plain `SELECT` CTE nobody reads can be pruned silently.
- Join it into the final select, or make it a data-modifying statement.

### The advisory lock and snapshot order: lock in a statement of its own first
- `pg_advisory_xact_lock` inside the same statement that counts waits, but the count keeps the snapshot from before the
  wait and misses the rows the other writer committed.
- Take the lock in its own statement (or first inside a `VOLATILE` plpgsql function); under READ COMMITTED the next
  statement then sees the committed rows.

### One unindexed `OR` branch in a policy turns the whole scan sequential
- Postgres builds a `BitmapOr` only when every branch has an index; one missing index, or an `in (select …)` branch
  (`= any(hashed SubPlan)`), drops the whole `OR` to a Seq Scan.
- Index every branch; write a per-caller lookup as `= (select …)` so it plans as one InitPlan. Read the plan as a real
  identity before shipping a policy.

### Constraints and probes that stay green on broken code
- A CHECK whose predicate goes NULL passes, and `array_length('{}', 1)` is NULL: use `coalesce(array_length(a, 1), 0) > 0`.
- The 0059 trigger (`private.set_account_subtype()`) rewrites any subtype on INSERT, so a fixture with an old account
  word lands translated and no suite goes red: prove fixture words with a grep.
- A `using(true)` UPDATE policy hides behind the SELECT policy: `UPDATE … WHERE` and `RETURNING` need the row visible
  anyway. Prove an UPDATE policy with no `WHERE` and no `RETURNING`, inside a savepoint.
- A SECURITY INVOKER trigger missing its `user_id` filter looks right under the person's RLS. Plant the intruder's row
  and insert in the privileged part of the transaction, then roll back.

### A trusted-pointer check turns `on delete set null` into a refusal
- A CHECK tying a state to a nullable FK (`ingest_merchants.trusted_category_id`) makes the delete fail with `23514`
  instead of nulling. Where a state mirrors the pointer, cascade or demote it in a trigger.

### postgres.js and template quirks
- `void sql`...`` never runs: the query dispatches only on `.then`, `.catch` or `.execute`. Fire and forget with
  `.catch(() => {})`.
- With `prepare: false`, every statement with parameters is described first: two round trips, connection blocked
  meanwhile. Count round trips on the wire, never `await`s. `.inlineParams()` skips it; escape the values.
- `\d` in a TS template literal collapses to `d`: write `\\d` in embedded SQL.

### A migration's success message is not a measurement
- `db:migrate` applies what the checkout's journal holds and reports success even when that is nothing. Run it from the
  right branch, then read the database: count `drizzle.__drizzle_migrations*` rows against `meta/_journal.json`.
- HomeFund's applied table holds one stray row from a renumbered migration, so its count runs one above the journal.
- Production HomeFund and Nodex migrate in `vercel-build`; WordBook and TimeLog do not, and the person runs their
  `db:migrate` from a checkout of `main`.
- The live HomeFund database does not equal the migrations: some files were edited after being applied, and some policies
  on `transaction_splits` and `transaction_labels` exist in no snapshot. A rebuild will not equal production.
- Renumbering a migration is safe (drizzle matches on the SQL's hash): keep `when`, rename the file, tag and snapshot.
- Drizzle never re-runs an edited file: alter an applied constraint by hand in the same words as the edited SQL.

## Supabase, Auth and the pooler

### Production Auth settings are not `supabase/config.toml`
- The local stack mirrors `config.toml` (6-digit codes, `max_frequency`); production's dashboard can differ. Read the
  dashboard before blaming code for a sign-in failure. Every app's code field takes exactly six digits.
- Auth's per-address mail window outlives a faked browser clock (`page.clock` moves only the browser): keep
  `max_frequency = "1ms"` under `[auth.email]` (`"0s"` reads as unset). A change loads only on a stack restart.

### `reading` carries no default ACL from Supabase
- Supabase sets default privileges only on schemas it creates. Tables in WordBook's `reading` get no auto-grant, so a
  negative control that drops the `REVOKE` proves nothing there. Keep revoking (AGENTS.md); prove a grant by reading
  `information_schema.role_table_grants`.

### Supavisor overwrites `application_name`
- Both remote endpoints (`:6543` and `:5432`) report `Supavisor` for every pooled connection, even to itself.
- Never query `application_name` or `pg_stat_activity` to find a harness process; `harness.runs` answers that.

### Two parameterless statements queued on one pooled connection never answer
- On the remote transaction pooler, a `max: 1` client with two parameterless statements in one `Promise.all` hangs with no
  error. Await them in turn; wrap a remote script's first run in `timeout`.

### A session-scoped setting outlives its connection through the pooler
- A `set_config(..., false)` or `set role` leaks to the next client that draws that backend. Settle with `is_local = true`
  in one statement (`settleSessionSql`). `DISCARD ALL`, not `RESET ALL`, clears a poisoned backend.
- An assertion comparing a settled connection with a later bare one may land on another backend; compare
  `pg_backend_pid()` before concluding.
- `scripts/check-rls.ts` sets `search_path` on its own connection, never through `db/session.ts`: prove a change to the
  session statement with `check:queries` or `check:http`.

### linkInvalid is a 504 and the code may be spent: never verify twice
- `verifyOtp` failing with a gateway timeout says nothing about whether the token was spent. Never retry it; ask Auth once
  per typed code.
- Tell the person which failure happened; a timeout is not a broken link.

## Next.js and React

### server-only resolves under Next and nowhere else
- Next aliases `server-only` itself; under plain Node (`tsx`, a probe, a `node --test` file) the import fails. Stub it in
  the harness (`TSX_TSCONFIG_PATH`). Never add it to a `package.json`, and keep it out of a file a client also imports.

### A streamed page answers 200 to `notFound()`
- Once a `loading.tsx` fallback or the shell has streamed, `notFound()` and `redirect()` cannot change the status.
- Assert a not-found by what the page draws, never by the status. Refuse a route above the boundary (in the layout) when
  the status matters.

### StrictMode doubles a Worker count in `next dev`, and only there
- Dev double-invokes effects, so mount and effect counts double and specs that count them go red.
- Measure against `next build && next start`. WordBook's suite is written for a production build.

### A running server serves stale code
- `next dev` does not always pick up an edit or a branch switch: a mutant stays green, existing routes 404. Restart it
  (and `rm -rf .next` on a branch switch) before reading any red or green.
- `next start` serves the build it started with. Rebuild and restart; the failure's `error-context.md` shows what was served.

### Stale generated types redden a correct typecheck
- `.next/dev/types` written by an older `next dev` keeps the old route list; `rm -rf apps/<app>/.next/dev/types`.
- A lane that never built an app has no `.next/types`: `PageProps`/`LayoutProps` errors. Run `npx next typegen` there, never
  with that app's dev server up (they race and splice `routes.d.ts`).
- tsgo caches diagnostics in `tsconfig.tsbuildinfo` and `.next/cache/.tsbuildinfo`; delete both when a restored file stays red.

### `<Button asChild><LocaleLink/></Button>` in a server component crashes some loads
- Radix Slot receives the link unresolved on some loads and throws during hydration. Use `ButtonLink`
  (`components/ui/button-link.tsx`). Prove a hydration fix over many fresh contexts.

### A sheet closed after its action resolves reopens on the page before the refresh
- A server action's promise resolves before the router applies the revalidated page. Close the sheet inside the same
  `startTransition` as the action.

### A malformed `%` in a dynamic segment 500s inside Next's router
- `/registro/100%` fails in Next's route matcher before the page runs; only middleware could catch it. Decode in the
  page with a fallback; `100%25` works.

### A production build differs from `next dev`
- A client import of a schema from `app/api/**/route.ts` pulls the route into the browser bundle; once it reaches
  `db/client.ts`, `next build` fails while `next dev` serves. Keep shared schemas in a `lib/**/types.ts`.
- Production CSS-module class names drop the module name: select through a `data-*` hook, never a generated class.
- `<Link>` prefetches once in view; `prefetch={false}` on links a spec forbids to request.

## Tests and harness

### A test seeded with the answer passes whether or not the code works
- Seed a probe with what the producer really writes, never the string you expect to read. Prefer a type that makes the
  bad seed impossible. Validate a screen on `npm run seed:demo`'s data, never an empty database.
- Hydration repaints a leaked server render: assert privacy on the response bytes, never the DOM alone.

### An unscoped locator finds both bands at once
- Desktop layouts keep the mobile subtree in the DOM; `getByText` resolves both and dies on strict mode.
- Use a role locator (a `display: none` subtree is out of the accessibility tree), or scope to the visible band. A
  `VisuallyHidden` count joins a row's accessible name: locate such a row by `href`.
- Two screens sharing an accessible name: after navigating, wait on the URL or the request, never on that control.

### `addInitScript` reinjects on every navigation, not once
- A store wiped in an init script is wiped again on the next `goto`. Read the store in the same document, before any
  further navigation.

### Chromium's built-in `Translator` hangs `availability()` forever
- Playwright's Chromium exposes `Translator`, and `availability()` never settles. Any spec loading a screen that calls
  `deviceTranslatorState()` deletes or fakes `window.Translator` in an `addInitScript`.

### `context.route` also routes the service worker
- `context.route` intercepts the worker's own fetches; `page.route` does not. Never route the worker's own script; end such
  a test with `page.unrouteAll({ behavior: "ignoreErrors" })`, or its callback fails the next test.

### This machine cannot test a reserved scrollbar
- Playwright's Chromium uses overlay scrollbars: `innerWidth - clientWidth` is 0, and no Firefox is installed. A
  viewport-unit fix lands on reasoning; say so, and do not read a green as evidence.

### Playwright waits that race under load
- `boundingBox()` does not wait: it returns `null` before the element is drawn. Await `toBeVisible()` first.
- A fixed budget over a debounce flakes: wait for the response the screen asks for (`page.waitForResponse`).
- A one-shot fault armed at load can be spent by the page itself: arm it on the action that must meet it.

### A spec that counts a number another spec moves in parallel is a race
- Assert on rows the spec owns, never on a count of a shared table or of the lane identity's whole collection.
- Derive days through the app's zone helpers; run a new spec once with `TZ=UTC` (CI is UTC). Never put a computed date in a
  test title: a run crossing midnight Bogotá loses the test.

### Reading a red
- A timeout followed by `CONNECTION_ENDED` is a locator that never matched: read the `error-context.md` snapshot first;
  grep `e2e/` for labels a change renames in `messages/`.
- A `statement_timeout` (`57014`) renders the error boundary with status 200: look for it in the server log before
  touching a locator. Under several lanes' load `check:queries` can abort this way; rerun once.
- A `test.fail()` prints ✘ and still passes: read the summary block, never the ✘ lines alone.
- A `check:*` script CI never runs rots in silence: find it in `.github/workflows/ci.yml` before trusting its green.

### `check-queries.ts`'s `Q` numbers are assigned at call time
- `next()` increments a counter when called, so an assertion inserted mid-suite renumbers every later case (the same
  holds for `check-http.ts`'s `H`). Add new assertions after the existing ones.
- Two branches appending a suite at the end interleave on merge: take one side whole, paste the other after it.

### Playwright run bare reaches the wrong app
- `npx playwright test` reads no `.env.local`: extend `check:e2e`'s own command line to run one spec.
- Without `HARNESS_BASE_URL`, HomeFund's suite drives `:3000`, the main checkout's server. Set the lane's base URL.

### `pesosOf` throws the sign away
- It strips `\D`, the U+2212 minus included. Assert a sign against the raw `innerText`.

### Unit checks under `node --test`
- Files run in parallel: files that write a table another file counts race. Serialise only those.
- Patching `Module._load` misses `await import()`: double through `module.registerHooks`, and make the double throw once.
- Measure growth as a count over small inputs, never a real-size dataset; run such a test with
  `node --max-old-space-size=512`.

### A mutant leaves rows the cleanup cannot find
- A mutant that changes a key writes rows the check's cleanup never names: read the table for the day's rows and delete
  what is left. A `WIP:` commit can carry a mutant: read its app diff before finishing it.

### Harness identities and deletes
- A harness row is proved by `harness.identities`, never by email pattern or age. `harness:census` counts only
  `harness%@example.invalid` and null-email rows: a probe that creates any other address deletes it itself.
- `private.capture_audit()` takes the actor from `auth.uid()`; a delete with no settled claim on a table with no
  `owner_user_id` writes a null-keyed audit row no purge can name. Settle claims (`asOwner`/`asUser`) first.
- `accounts`, `transactions`, `planned_payments` and `recurring_rules` are `ON DELETE RESTRICT` against `app_users`: give
  each identity its own `try` in a multi-identity delete loop, as `cleanup()` does.
- The owner connection bypasses RLS and fixture names repeat: delete by the run's ids, never by name alone.
- `registeredIdentities(sql, "shared")` reads every lane; scope to the lane's identity before deleting.
- A run that leaked must not stamp `finished_at`, or `harness:reap` never finds it. `harness:adopt` blocking on its own
  run for 30 minutes is the quarantine, not a bug.

### The harness refuses the remote, except for RNF-09
- `assertSuiteDatabase()` exits with `harness: <host> is not the local stack` outside `scripts/supabase-local.sh exec`.
- The RNF-09 timing runs against the remote with `HARNESS_DATABASE=remote` exactly, on `npm run build` plus `npm start`
  with `HARNESS_TARGET` set, never `next dev`. `seed:year` is resumable: rerun it when it dies on `57014`.

### A rate-limited route shares one bucket across every lane
- Every lane reaches the local stack from one address. Give each run its own `x-forwarded-for` (a random /64 in
  `2001:db8::/32`); never wipe the limit's table to pass.

## The local stack and lanes

### Every lane shares one local Postgres
- A migration, a DDL mutant or a rewritten function on the local stack reaches every lane at once; a policy mutant inside
  a rolled-back transaction still holds `ACCESS EXCLUSIVE` locks meanwhile.
- Run such work alone. Before trusting a local red, compare the object with its migration (`pg_get_functiondef`).
- Generate a migration early, apply it last. Run every `check:*` that writes the table before applying it locally.
- Global tables (`reading.word_texts`, `reading.model_spend`) are not lane-scoped: never run two agents that write them.

### A lane's server or build outside `supabase-local.sh exec` reads the remote project
- `.env.local` points at the remote; the harness mints sessions on the local stack, so sign-in reads `linkInvalid` or
  `otp_expired`. `NEXT_PUBLIC_SUPABASE_URL` is inlined at build time.
- The wrapper exports the variables once: restart a lane's server after any change to `supabase-local.sh` or `.env.local`.

### Ports
- Windows reserves blocks of 49152–65535 after a boot and Docker binds nothing there silently, so a healthy stack refuses
  connections. Keep every port in `supabase/config.toml` below 49152; read the blocks with
  `netsh.exe interface ipv4 show excludedportrange protocol=tcp`.
- Another lane's server can answer on your port: a red that moves between runs with no pattern is the wrong server.
  Check which worktree the process started from; kill only your own processes, one by one.

### `scripts/worktree.sh` cuts from the local base and cannot open an existing branch
- It resolves the base to the local branch: `git fetch` and fast-forward (and push) `integracion` before opening a lane.
- It always passes `-b`: for an existing branch, delete the local copy and open from `origin/<b>`.
- A worktree made by hand (`git worktree add`) lacks `supabase/signing_keys.json` and `node_modules`: use the script.
- `private/` is per worktree and untracked: copy reports and logs out before `git worktree remove`.

### A dependency merged on a branch is not on disk
- Merging changes the manifest, not `node_modules`, and lanes hardlink the main checkout's. Run `npm install` at the
  root after a dependency change; check `node -p "require('next/package.json').version"` against the lockfile.
- Regenerating `package-lock.json` on one machine drops every other platform's packages: edit stale entries in place.

## CI and Vercel

### One build failure hides the next
- A fixed build error can reveal the next (missing required env vars). Read the new log and confirm the deployment went
  green. CI's build jobs are the only `next build` before production.

### Vercel installs one workspace, so a hoisted dependency is invisible until the deploy
- An import another workspace declares resolves locally and in CI and dies on Vercel. Declare what each workspace
  imports; prove it by hiding the package from `node_modules` and building.

### Renaming an app folder
- Re-root the Vercel project before pushing the rename (the build fails with `ROOTDIR_NOT_EXIST`); the project name and
  URL do not follow.
- Ignored files (`.next/`, `.env.local`, `private/`) stay under the old folder: delete or copy them (`git status --ignored`).
- Rebase older branches with `git -c merge.directoryRenames=true rebase`, or their new files land unmerged.

### CI reds and cancels that are not the branch
- `Can't resolve '@vercel/turbopack-next/internal/font/google/font'` is the runner's network: rerun the failed job.
- A job «cancelled» with nobody cancelling it hit its timeout: read its duration; shard the suite if it grew.
- Cancel a branch's queued run before firing the next (`gh run list --branch <b> --status queued`, `gh run cancel`).
- `gh api …/jobs/<id>/logs` prints nothing without `--allow-escape-sequences`, and a grep reads that as no failures.
- A `workflow_dispatch` runs the ref's own `ci.yml`; cut a throwaway one at the `jobs:` line by match, never by count.

### A green check belongs to a SHA, not to a branch
- `gh pr checks` shows the latest bucket, not its commit. Compare the run's `head_sha` with `git rev-parse HEAD`, and
  confirm a push landed with `git ls-remote`.

## Git and GitHub

### `git diff main` moves when someone merges
- For scope, use `git diff main...HEAD` (or the merge-base). To compare trees regardless of history, use two dots on
  the paths in question and `git show --stat <sha>` for the worker's own commit.

### Stacked branches
- A stacked branch may not carry its parent's tip: check each link with `git merge-base --is-ancestor`, and merge the
  middle branches too.
- A branch cut from a branch conflicts after the parent squash-merges. Confirm
  `git diff origin/<parent> origin/integracion -- <app>` is empty, merge with `-X ours`, then check
  `git diff HEAD^1 HEAD -- <app>` is empty.

### The deploy merge deletes `integracion`
- The repo deletes merged branches. Recreate it from main (`git push origin <main sha>:refs/heads/integracion`). Merge the
  deploy PR with `--merge`, never `--squash`.

### A merge or push can fail quietly and the next step runs anyway
- A `;` chain runs the delete after a failed push or merge; killing `gh pr checks --watch` runs the command after it.
  Push and check `git ls-remote` in one command; remove a worktree or delete a branch in a later one.
- A push by URL leaves `origin/<branch>` stale: merge a module by its SHA, then check
  `git merge-base --is-ancestor <sha> origin/<train>`.
- `git switch -q -C` on a branch checked out in another worktree fails without a word: merge a train in the worktree
  that holds it (`git worktree list`).

### `gh` answers 403
- In a cloud session the proxy blocks GraphQL, so `gh pr` fails: use `scripts/gh-rest.sh` or `gh api` (`docs/agentes/nube.md`).
- The active account can change under a running session: read `gh auth status`; use
  `GH_TOKEN=$(gh auth token -u <account>)` rather than switching accounts.

### A hook committed 644 dies on the next checkout
- `chmod +x` fixes the disk only: `git update-index --chmod=+x .claude/hooks/*.sh` and check `100755`.

## Tools and docs

### Grepping a leaked secret writes it back into the usage log
- `.claude/usage-log.tsv` logs every command. Redact on a short anchor, and verify with `grep -r --no-ignore`.

### Reading and republishing the design canvas
- A read returns ~30k–40k tokens of head; read once from the main session and parse the saved file
  (`<script id="appifact-doc">`).
- `JSON.stringify` does not escape `</script`: escape it to `<\/script` and assert no bare `</script` remains, or the
  page truncates into one that looks empty. Strip the publish skeleton before `<!doctype html>`.

### The plan hook reads a `Depende de:` line only up to its first period
- `.claude/hooks/plan-watch.sh` drops ids after a `.`: write the ids first, bare, then a period, then the reasons.

## WordBook

### Normalising before you check the shape launders markup into a real word
- `normaliseHeadword("<script>")` is `script`. `admitWord` rejects any input its normalisation changed before testing
  the shape; a gate after a cleaner gates the cleaner's output.
- A token ceiling measures length, never intent: `/api/phrase/notes` refuses long injections only. A short one is an
  accepted cost (one paid call, three short notes, for the reader alone).

### The OpenAI CSV does not say what this app spent
- The API key is shared with other work. `reading.model_spend` is this app's figure: every paid route claims a slot
  (`claimDailyCall`) before calling.
- A paid route answers 204 when its key is absent, which the screen shows as an ordinary miss. Check
  `npx vercel env ls production --project wordbook` before calling a feature shipped.

### The service worker's cache
- A deploy does not change `sw.js`; `retireOtherBuilds` sweeps old chunks. `CACHE_NAME` lives in `public/sw.js` and in
  `e2e/despliegue.spec.ts`: bump both together.
- A shell route whose HTML calls `getReader()` must be in `NO_OVERWRITE_ROUTES`, or the cache replays one reader's session
  to the next.
- Return a cached chunk as `new Response(cached.body, …)`: a stored response loses the Turbopack Worker's `#params`.

### The log's relay and a dying document
- A killed tab commits its IndexedDB write but never runs `oncomplete`; a reload, a URL navigation or a history traversal
  can lose it. The `localStorage` relay holds a list, because one flush can commit two rows.
- `writeRow` checks `at` and `normalised` inside its own transaction, so recovering a relayed row twice writes it once.
- `recordLookup` runs for every settled query; the miss guard belongs in `commit`, or the prefix chain stops advancing.

### Seeding `sync` from `/registro` races its round on open
- `/registro` and `/cuenta` read `sync` on mount. Seed it from `/`, anchored on the search box.
- `indexedDB.open("reading-dictionary")` in a spec creates an empty v1 database and the dictionary never builds: check
  `indexedDB.databases()` first.

### Everything a sync round carries rides `/api/log/sync`
- A second request breaks the specs that stub the round and read its end. Keep `lastSyncedAt` the round's last write.
- A field made required on the wire breaks specs that seed a peer's old shape (`recordSchema`, `foreign`): grep
  `apps/wordbook/e2e` in the same change.

### A census over the raw asset is not what the screen draws
- Measure a claim about the screen through the function that feeds it (`buildIndex`, `groupFor`), not a parse of the asset.
