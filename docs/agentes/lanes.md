# Lanes

Read it before you open, work in or drop a lane.

## Every agent in a lane

- Lane 1 is the main checkout; lanes 2 and up are worktrees at `../<checkout>-l<n>`.
- Ports: homefund :300<n-1>, wordbook :310<n-1>, timelog :330<n-1>, nodex :340<n-1>.
- Run an app's npm scripts from its own directory, or from the root with `-w apps/<app>`.
- Work one track per lane. Never run a lane's suite while another track holds it.
- Run one dev server per worktree. Take `Another next dev server is already running` as: one is up, use it.
- Start a lane's dev server inside `scripts/supabase-local.sh exec`. Bare, it reads the remote project and every
  minted session fails with `linkInvalid`.
- Take a change out with `git diff > private/neg.patch && git apply -R`; put it back with `git apply private/neg.patch`.
  Keep the patch inside the lane, never in `/tmp`: `/tmp` is one directory for every lane.
- Free a port with `fuser -k <port>/tcp`.
- Run `npm install` at the lane's root when a workspace package landed after the lane opened.
- Generate a migration early. Apply it last, after typecheck and lint are clean over every file it touches.
- Never run two agents that write `reading.word_texts` or spend `reading.model_spend` at once. `HARNESS_LANE` does not
  scope those tables.
- Workers never merge `integracion` into their branch nor merge their PR: each pushes once and leaves the PR open.
  One integrator merges the batch into `integracion`, renumbers RFs and migrations, and opens the PR to `main`.
  CI runs there, once; chase its reds on `integracion`.

## Harness lanes

- Set `HARNESS_LANE=n` to give a track its own identities, session files, storage states and seeded rows. Leave it
  unset for lane 1 and in a cloud session (`worktree.sh` refuses there).
- Run any suite through the local stack: `HARNESS_LANE=2 scripts/supabase-local.sh exec npm run check:e2e`.
- Take `harness: <host> is not the local stack` as: wrap the command in `scripts/supabase-local.sh exec`. Set
  `HARNESS_DATABASE=remote` only for the RNF-09 timing (`check:http`, `check:queries`), and run that timing alone.
- Point a lane at its own dev server with the base-URL variable its Playwright reads: `HARNESS_BASE_URL` (HomeFund),
  `VOYAGER_BASE_URL` (WordBook), `NODEX_BASE_URL` (Nodex).
- Bootstrap a lane by hand only outside a worktree: `HARNESS_LANE=2 scripts/supabase-local.sh exec npm run harness:token`
  (HomeFund). Land a fresh token the same way when a lane's session file is lost.
- Never age a harness run by hand. `heartbeat_at`, `started_at` and `finished_at` in `harness.runs` are written by
  `@repo/harness-registry` alone.
- Run `harness:reap` only when every lane is quiet; it refuses while any heartbeat is fresh.
- Run `harness:census` from the main checkout when the lane is not HomeFund's: such a lane copies no
  `apps/homefund/.env.local`.

## The session that opens lanes

- Open a lane: `scripts/worktree.sh <lane> <branch> [base] [--app homefund|wordbook|nodex]`. The base defaults to
  `integracion`.
- Cut a lane's branch from `integracion`, never `main`.
- `worktree.sh` copies `private/` plans at birth only: re-copy a plan before you dispatch.
- Split the work before you start it: a track per defect, module or screen, sharing no file.
- Rebase a branch onto its base before merging when another branch moved a file it names.
- Assign the migration number by hand when two lanes may generate one. Renumbering after is safe (drizzle matches on
  the SQL's hash: keep the entry's `when`, rename file, tag and snapshot), but the merge collides in `meta/_journal.json`.
- Run at most two lanes with a dev server or a suite at once: each takes 1.5 to 2 GB. Keep lane 1's dev server down
  while lanes run.
- Copy what an agent left in the lane's `private/` and `apps/*/private/` before you drop it:
  `git worktree remove --force` deletes them.
- Stop a lane's dev server when its agent returns; drop the lane when its branch merges.
