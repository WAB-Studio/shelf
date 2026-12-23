<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Shelf: HomeFund, Nodex, TimeLog, WordBook

This file is the core every agent loads. Read the file the index names before the work it names.

## Apps

| App | Folder | Contract | Production | Migrates production |
|---|---|---|---|---|
| **HomeFund** | `apps/homefund` | `docs/SPEC.md`, `docs/FLOWS.md`, `docs/DESIGN.md` | https://homefundapp.vercel.app | in its Vercel build |
| **Nodex** | `apps/nodex` | `docs/nodex/SPEC.md`, `docs/nodex/DESIGN.md` | https://nodexshelf.vercel.app | in its Vercel build |
| **TimeLog** | `apps/timelog` | `docs/timelog/SPEC.md`, `docs/timelog/DESIGN.md` | https://timelog-delta.vercel.app | by hand |
| **WordBook** | `apps/wordbook` | `docs/wordbook/SPEC.md`, `docs/wordbook/DESIGN.md` | https://wordbookapp.vercel.app | by hand |
| Portal | `apps/portal` | `docs/portal/DESIGN.md` | https://shelfhome.vercel.app | no database |

- Call the apps by these names. Vercel projects: `homefund`, `nodex`, `timelog`, `wordbook`, `universo-apps` (portal).
  Each app has its own Postgres schema on one Supabase project and its own design; never carry a pattern across.
- One list of who may sign in serves all four apps: `access.allowed_emails`. Add an address with
  `npm run allow-email -w apps/homefund` (or `-w apps/wordbook`).
- `apps/` holds the apps, `packages/` the code two of them share: npm workspaces, one lockfile, `node_modules` hoisted
  to the root (a script reaches a binary as `../../node_modules/...`). Promote nothing until a second app asks for it.
- The portal is one static page with no build. Deploy it by hand from `apps/portal` with `npx vercel deploy --prod --yes`;
  update its links when an app's URL changes.
- Add `https://<the app's URL>/auth/confirm` to Supabase's Redirect URLs before an app that signs in by email first deploys.

## Index

- `docs/TRAPS.md`: read it before writing a query, a migration or a spec.
- `docs/RECUPERACION.md`: the database backup and how to restore it.
- `docs/agentes/lanes.md`: opening, working in and dropping a lane; `HARNESS_LANE`; the harness.
- `docs/agentes/verificacion.md`: suites, judges, CI, what a session spends.
- `docs/agentes/nube.md`: working from a cloud session (claude.ai/code).
- `docs/agentes/canvas.md`: the canvases, when the user asks for a drawing.
- `docs/agentes/lecciones-agenda-amiga.md`: the user's design critiques, as rules. Read it before a critique or a restyle.
- `docs/agentes/wordbook.md`: WordBook's `/cuenta`, auth and keys.
- `apps/<app>/AGENTS.md`: what holds inside one app. Loaded when you work there.
- «iniciemos» and «cerremos handoff»: the `handoff` skill. To develop: the `orchestrator` skill.

## Working here

- Ask only what the user alone can decide, whole (options, costs, pick), in the chat; work on what does not wait for it.
- Work the whole list through in one turn. Never stop to report a step or to ask «¿sigo?»; stop only when it is done
  or every item left waits on the user.
- Use the credential the user hands you. Never tell the user to rotate, revoke or replace one.
- Work in your own lane: its worktree, its port, its `HARNESS_LANE`, its `private/` (never `/tmp`). Wrap every suite
  and dev server in `scripts/supabase-local.sh exec`.

## Modules

- Fan independent work out to parallel agents, one lane each (`scripts/worktree.sh`). Write the code and its tests together.
- Build a screen straight from its `DESIGN.md` words, whole and working. Draw no board first; show the screen when it
  is done and refine after.
- Review before merging: run `/code-review` on the branch's diff, then `/simplify`. Fix what they find; that is the review.
- Keep a module to one diff a person reads at once: about 400 changed lines of code, tests not counted.
- Report in two lines: what landed and what blocks. No report files.

## Code

- Store money as integer cents, never floating point. Derive balances from movements; never store them in a column.
- Revoke ALL from `anon`, `authenticated` and `service_role` in every migration that creates a table.
- Prove a policy fires by driving it. Never assert it from the migration.
- Count round trips to Postgres, not queries. Settle the session in one statement, never one per `set_config`.
- Fan a screen's queries out with `Promise.all`, the fund guard included. Never chain the awaits.
- Validate on the server with the same Zod schema that validates the form.
- Move every interface string into next-intl. Hardcoding is forbidden.
- Compose a screen from `components/ui` and its props. Never write a utility class, an inline `style={{…}}` or a CSS
  module outside it. Add a prop to the primitive for a variant; never patch one from outside.
- Reach `localStorage`, `sessionStorage` and IndexedDB from `lib/` alone. Never silence the lint rule with a disable.
- Install only from `docs/SPEC.md` §4, nothing on its «Do not install» list. Leave `apps/wordbook/.env.local` alone.
- Write code and identifiers in English. Write user-facing copy in the user's language.
- Comments: say what the code does not, one idea each. Never log a change, a date, an author or a ticket.

## Requirements

- Each SPEC lists what the code does today under its codes (`RF`/`RNF` HomeFund, `RC`/`RNC` Nodex, `RT`/`RNT` TimeLog,
  `RL`/`RNL` WordBook), and what is planned but not built under «Not built yet».
- Never renumber a code. Never reuse a retired one: each SPEC lists its retired numbers on one line. Take the next
  free number.
- Edit wording that leaves the built behaviour identical. When the behaviour changes, ask the user, move the old code
  to the retired list and open a new one.

## Git and deploys

- Enforced by hooks in `.claude/settings.json` (`scripts/hooks/guard-bash.py`): no `git stash`, the commit identity
  the hook names, no Claude trailer of any kind, PRs to `integracion`, no `pkill -f`, no `gh pr merge` chained with a
  delete, no push to `main`.
- Do git work without asking: commit, push, open a PR to `integracion`; report it. Ride a docs change along with the
  work that produced it. In a cloud session use `scripts/gh-rest.sh` for PRs.
- Deploy is a PR from `integracion` into `main`. Ask the user before opening it; at most one a day. CI runs on that PR.
  On the merge, `.github/workflows/deploy.yml` calls the Vercel deploy hook of each app that changed (Vercel's own
  Git deploys are off).
- HomeFund and Nodex migrate production in their Vercel build (`scripts/vercel-build.sh`), before `next build`: the
  merge to `main` is the authorization. TimeLog and WordBook production migrations are run by hand, with the user's word.
- Fetch before you compare. Ask GitHub whether a branch landed: a squash merge is never an ancestor.

## Verification

- `npm run typecheck` is tsgo, `npm run lint` is eslint cached. Both take seconds. Run them freely.
- Run only `typecheck` and `lint` locally. Write the tests; CI runs every `check:*` and spec. Chase a red with the
  one spec that failed and the server log, never by repeating the suite.
- Stub every paid model in a test, a check and a CI job. No proof calls OpenAI or spends a key.
- The rest: `docs/agentes/verificacion.md`.

## Writing skills, agents and docs

- Command in verbs. List, never paragraph. Cut the rationale and every sentence that does not change what someone does.
- Describe the code as it is today. No dates, no «was/now», no history: git holds it.
- Say each fact in one file; point to it from the others.
- Put a rule where its reader loads it: here only what every agent needs; the rest in `docs/agentes/`, an app's
  `AGENTS.md` or a skill.
- Keep this file at 120 lines or fewer.
