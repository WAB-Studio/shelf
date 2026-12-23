# Portal («Nexus») — design

`apps/portal`: one static page, `index.html`, that leads to the four apps, plus `privacidad.html`. No build, no
dependencies. Canvas: «Shelf» (`docs/agentes/canvas.md`).

## Look

- Calm paper: background `--paper` `#f5f3ee`, cards `#fffefb`, lines `#e2ded3`, ink `#23211d`, muted `#5f5a50`. Light
  only; no dark face.
- The page carries no colour of its own; each card wears its app's identity.
- Names (`Nexus`, each app) in the system serif stack (`Iowan Old Style`, Palatino, Georgia); text in the system sans.
  Nothing is downloaded.
- No ornament: no clock, gradient, glow or lift on hover. A card's border takes its app's colour on hover and focus.
- Text 16 px or more, buttons 48 px high; every button's ink on its fill is 4.5:1 or better. Images are lazy, sized and
  have alt text.

## Structure

- **Header:** the title «Nexus» and, to its right (under it on the phone), the shelf: four book spines on an ink ledge,
  each in its app's fill and ink, its name read bottom to top, each a link to its app. Heights differ; nothing moves on
  hover.
- **One card per app** (HomeFund, WordBook, TimeLog, Nodex): the mark in the app's colours, the name and «Abrir ›» on one
  line, one sentence below saying plainly, in the third person, what the app does, and real screenshots on a tint of the
  app. The whole card links to the app.
- **Footer:** the same ink ledge closes the page.
- **Three compositions:** phone (under 640 px) stacks the card with the phone frame at the bottom; tablet (640 to
  1099 px) puts one app per row, text left and a browser frame right; desktop (1100 px and up) is two by two, the
  browser frame with the phone frame overlapping its corner; above 1700 px the grid widens to 1400 px.

## Identities

Each from its app's `DESIGN.md`, set per `data-app` in `index.html`:

| App | Fill | Ink | Tint | Mark |
|---|---|---|---|---|
| HomeFund | `#5b2ee5` | `#c8f560` | `#ece6fc` | piggy bank (`apps/homefund/public/icons/icon.svg`) |
| WordBook | `#0c5a43` | `#f6b83a` | `#e1efe8` | open book (`apps/wordbook/app/icon.svg`) |
| TimeLog | `#232c37` | `#22d3ee` | `#e3e8ee` | three bars (`apps/timelog/app/icon.svg`) |
| Nodex | `#0b0e13` | `#5eead4` | `#dcebe8` | linked points |

## Screenshots

`apps/portal/shots/<app>-phone.webp` (390 × 720) and `<app>-desktop.webp` (1440 × 820), WebP quality 80, each under
50 KB, light face, seeded data (no «Demo», no harness emails). Replace a file when its app's look changes.

## Deploy

Vercel project `universo-apps`, https://shelfhome.vercel.app. `vercel.json` turns Git deploys off; deploy by hand from
`apps/portal` with `npx vercel deploy --prod --yes`, only when an address or the page changes.
