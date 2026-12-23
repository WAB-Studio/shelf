<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Nodex

- Contract `docs/nodex/SPEC.md`, design `docs/nodex/DESIGN.md`. Dev port `${PORT:-3400}`.
- Dark and light, the system's or the one chosen in «Tema» (`lib/theme.ts`; `app/theme.css` holds both token sets); Spanish only: every string in `messages/es.json`, none in a component.
- Compose screens from `components/ui`. Write no utility class, inline style or CSS module outside it.
- A folder's colour comes from `components/ui/theme`, never from a literal in a screen.
- Reach the tables through `withNodexDb` from `@/lib/session`. `db/client` is `postgres` and bypasses RLS.
- Sign in is an email code, six digits, and only an address on the shared `access.allowed_emails` (read as `nodex.allowed_emails`) may ask for one (RC-27).
