# WordBook (`apps/wordbook`): auth, `/cuenta` and keys

Read it before driving WordBook, probing its auth or touching its keys. Say its first rule in every dispatch that
drives the app.

## `/cuenta`

- Never type an address into `/cuenta`. It sends a real email and mints a real `auth.users` row, whatever the domain.
- Invite an address: `npm run allow-email -w apps/wordbook -- <address>`, with `MIGRATION_DATABASE_URL` and
  `SUPABASE_SERVICE_ROLE_KEY` set. It adds it to the shared `access.allowed_emails` and creates its Auth user,
  confirmed, without sending an email.
- Never disable the deliverability guard in `app/actions/account.ts` to prove it. Call `isDomainDeliverable` directly.

## Auth and the census

- Clean up in the same script that probes `auth` from `apps/wordbook`: it has no harness registry, so `harness:census`
  cannot see its rows and `harness:reap` cannot prune them.
- Read `auth.users` directly when you suspect a `/cuenta` row. The census matches `harness%@example.invalid` and null
  emails only.

## Keys and shared tables

- Leave `apps/wordbook/.env.local` alone: never edit, commit or rotate it. `worktree.sh --app wordbook` copies it
  unchanged into a lane.
- Never run two agents that write `reading.word_texts` or spend `reading.model_spend` at once.
- Read `npx vercel env ls production --project wordbook` before believing a slice shipped. The paid routes answer 204
  when a key is missing, so a dark feature looks like a working one.

## Contract

- `docs/wordbook/SPEC.md`. Its `RL` and `RNL` codes share no number with HomeFund's `RF`/`RNF` series.
