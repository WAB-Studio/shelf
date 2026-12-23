# Verification and what a session spends

How to size a proof is in `AGENTS.md` § Verification. This file holds the rest: suites, judges, CI and cost.

## Running a suite

- Verify once at the end of a module or batch. Never after a micro-edit.
- Run suites against the local Supabase in Docker through `scripts/supabase-local.sh exec`. The remote project serves
  the apps and the RNF-09 timing alone.
- Run at most two whole suites at once against the remote pool: a third exhausts it (`EMAXCONNSESSION`, 15 clients).
- Run `next build` at a milestone, never per step. Preview deployments are off, so CI's build jobs are the only place a
  broken build is caught before production.
- Install with `.github/actions/npm-install` and `.github/actions/playwright-chromium` in a new CI job, never a bare
  `npm ci` or `playwright install`.
- Append an assertion at the end of its suite in `apps/homefund/scripts/check-queries.ts` and `check-http.ts` alike.
  `Q` and `H` count calls at runtime; inserting in the middle renumbers everything below.
- Copy `<app>/private/playwright-results/` into the lane's `private/` before rerunning a red suite. A passing run wipes it.
- Never buy quiet on a flake: no `retry`, no `waitFor`, no `sleep`, no serialized lanes. `retries: 0` is deliberate.
- Never propose a separate Supabase project for e2e, unless a quota error code is captured or the suite locks a real
  user out of signing in.

## E2E scope

- Write a HomeFund e2e test only for a happy path of a screen or flow, or for the regression of a bug only a browser
  caught.
- Put a rule about money, data, scope, permission, refusal or arithmetic in `check:queries`, `check-rls`,
  `check:http` or a unit test, never in e2e.
- The phone project runs only tests tagged `@mobile` in the title. Tag only what is phone-specific: card lists, the
  bottom sheet, the 360 px fit, the phone's navigation.
- Never write a variant per role, scope, width, theme or state of one screen.

## Harness accounting

- Run `npm run harness:census` before and after a session that runs suites. The two numbers are its footprint.
- Register every `auth.users` row a script creates through `@repo/harness-registry`. A probe that does not is a leak
  nothing can prune.
- Verify a number a subagent reports before repeating it.

## Judging

- The review is `/code-review` then `/simplify` on the branch (`AGENTS.md` § Modules). The `validator`, `mutator` and
  `critic` agents run only when the user asks for one.
- A validator reads the worker's saved logs and re-runs only the train's own tests, never a suite logged green.
- The mutator runs each mutation against the one test that kills it (`spec:line` or `-g`), never the suite.

## CI (`.github/workflows/ci.yml`)

- CI runs on the pull request from `integracion` into `main`, and on demand (`gh workflow run ci.yml --ref <branch>`).
  A PR into `integracion` runs nothing. A newer push cancels the older run of the same ref.
- `fast`: `next typegen` per app, `typecheck`, `lint`, `check:dict` and every `check:unit`. No database, browser or secret.
- `policies` (WordBook's model-free database checks), `timelog-db`, `nodex-db`: each on its own local stack.
- `changes` decides which app jobs run: HomeFund's (`build-orbit`, `orbit-checks`, `e2e-shard` × 4 merged by `e2e`)
  when `apps/homefund`, `packages/`, the lockfile or `ci.yml` changed; WordBook's (`voyager-e2e-shard` × 2 merged by
  `voyager-e2e`) on the same rule for `apps/wordbook`. A skipped job does not block the merge.
- HomeFund's e2e runs on `next start` over the job's own build. Cache only `.next/cache`, never `.next/dev/cache`.
- `check:decoration` and `check:notes` run on WordBook's shard 1 after the suite, with a blank `OPENAI_API_KEY`.
- Fix a red on `integracion` before anything else.

## What a session spends

- Send a suite's output to a file and grep it. Never read a long log into the conversation.
- Read a range, not a file: `sed -n 200,260p`. Read a whole file only when you will change most of it.
- Fan out only across tracks that share no file.
- Every tool call lands in `.claude/usage-log.tsv`. The `uso` skill reads it.
