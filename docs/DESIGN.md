# Shared fund app — design guide

How HomeFund looks and reads today: the rules every screen keeps, then each screen. The words in «» are the
interface's own (`messages/es.json`); requirement codes point to `SPEC.md`.

## The domain leads

- Derive every interface decision from the domain, never from a pattern borrowed for its looks.
- Put the person's experience ahead of what is convenient to build.
- Give the screen to the action the person came to perform.
- Say each thing once, where it informs. Draw nothing empty: a filter that cannot filter, a column of «—», a band
  that names the only set there is, a section with no rows.
- No screen explains the model. No «origen», «destino», «deducido de las cuentas»; a transfer reads by what happened
  (RF-277), a debt as what is owed.
- «fondo», never «grupo», for the shared fund; the leader reads «Propietario».

## Mobile first

RNF-08 sets the requirement. This is how it shows in the interface.

- Design and build every screen for the narrow viewport first. Write the unprefixed value of a responsive prop for it
  and add `xs`, `sm`, `md`, `lg` or `xl` only for what changes above it.
- A screen is done only once it holds at 360 and 390 px: no horizontal overflow, no overlapping controls, no tap
  target under 44 px on its shorter side.
- The 44 px floor lives in the `components/ui` primitives (`Button`, `TapTarget` for a link's content), never in a
  screen.
- On a phone the headline figure sits under the title and the actions follow it (RF-347).
- Installed on an iPhone, the page, the header and the bottom bar clear the notch and the home indicator; the launch
  image is the mark, a third of the screen's width, on the page's own ground (RF-188). Safari in a tab shows the
  card «Agrégala a tu inicio» (a Share icon, one gray line of steps, an «×») until it is dismissed on that device.

## The skin

A deep indigo ground, lime for the primary action and for income, a light indigo for spending (never red), a soft
coral for warnings and destructive actions, amber kept as amber. The mark is the ant.

- The raw values live in `--hf-*` in `app/theme.css`; Radix's own scales are re-pointed at them (`lime` is the accent,
  `jade` reads as lime, `violet` is spending, `red` is coral, `mauve` the grays), so every Radix component follows.
  `AppTheme` (`components/ui/theme.tsx`) fixes accent `lime`, gray `mauve`, radius `large`, solid panels; no screen
  passes or overrides them.
- Faces: Inter for text, Archivo (500–700) for titles, JetBrains Mono for amounts. Figures are tabular everywhere.
- Radius: 10 px for controls (`--hf-control-radius`), 14 px for cards (`--hf-card-radius`); a pill only where a caller
  asks for one. Every card holds the same inner padding.
- Charts: spending in the light indigo, income in lime, red only for what is over a limit. A category with no stored
  colour wears a palette colour derived from its id (RF-336); an owner's colour comes from the skin palette, never red.
- A state is never colour alone: it carries a word or a sign («Pagada», «Parcial · faltan $X», «−$80.000»).
- Light and dark follow RF-54; the ground is painted on the document itself, so a long screen never shows the
  browser's colour below it.

## Tokens

The brand values, per theme (`app/theme.css`). Everything else derives from them by `color-mix`.

| Token | Dark | Light | Use |
|---|---|---|---|
| `--hf-page` | `#141322` | `#f3f0f5` | The ground |
| `--hf-card` | `#1d1b30` | `#ffffff` | Cards, panels, dialogs |
| `--hf-card-raised` | `#232040` | `#ece8f6` | A raised tile |
| `--hf-field` | `#16142a` | `#ffffff` | Inputs |
| `--hf-line` / `--hf-line-strong` | `#2c2945` / `#3a3560` | `#e2ddeb` / `#cfc8e0` | Borders, table rules |
| `--hf-text` | `#ecebf5` | `#221f3d` | Ink |
| `--hf-soft` / `--hf-muted` / `--hf-faint` | `#d4d0e6` / `#a9a5c2` / `#8e8aa8` | `#3b3566` / `#625d80` / `#6e6989` | Secondary text; faint holds 4.6:1 on the light page |
| `--hf-lime` / `--hf-lime-hover` | `#c9d58f` / `#d6e0a3` | `#b7c66b` / `#a9b95a` | Primary fill, income |
| `--hf-lime-text` | `#c9d58f` | `#56621a` | Lime as text and the focus ring (`--focus-8`), about 6:1 on white |
| `--hf-on-lime` | `#1d1b30` | `#1d1b30` | Label on a lime fill |
| `--hf-on-strong` | `#1d1b30` | `#ffffff` | Label on a solid indigo or coral fill |
| `--hf-spend` | `#b9b4ec` | `#5a52b5` | Spending |
| `--hf-coral` | `#f2a49a` | `#b0442f` | Warnings, destructive actions (5.0:1 on the light page) |
| `--hf-amber` | `#e6c37a` | `#8f5a00` | Cautions (5.2:1 on the light page) |
| `--brand-lime` / `--brand-ink` | `#c9d58f` / `#1d1b30` | same | The mark and the ink tile |

A control with its own colour rings at its own step 11.

## Navigation

- Name every destination once, in `components/fund/destinations.ts`; each surface picks its order from it.
- **Phone (below `sm`):** a top bar with the mark, the fund's name and the eye (RF-174); a fixed bottom bar, `BottomNav`
  in `components/ui` wired in `AppTabs`: Inicio · Movimientos · [+] · Bandeja · Ajustes. The raised «+» opens the
  movement form in place. Bandeja carries its count, hidden at zero (RF-200). Ajustes opens the sheet, which leads
  with Presupuestos, Metas, Lo que viene, Suscripciones, Deudas and Reportes, then a rule and the lists (RF-354).
- **Laptop (from `sm`):** a sticky 64 px header: the mark, the pills Inicio, Movimientos, Presupuestos, Metas, Lo que
  viene, Deudas, Reportes and Bandeja (with its count), «Más» (Cuentas, Categorías, Etiquetas), then «Registrar», the
  eye and the gear that opens the Ajustes sheet (RF-356).
- **The Ajustes sheet** (`SettingsPanel`, a `NavPanel`) holds what the bars do not reach: «Ajustes del fondo» with a
  fund, Suscripciones on the laptop, Miembros, «Crear un fondo» while there is none (RF-355), Conexiones,
  Destinatarios, Datos; then «Todas las apps» (the Nexus portal, `lib/nexus.ts`), «Tema», «Sesión: …» and «Cerrar
  sesión». The laptop's sheet leads with the person: a name or the email before the «@», over «Ajustes y sesión».
- Every page is a `Page` from `components/ui`: one left edge of 32 px on a laptop, shared by the header, the filters
  and the tables (`--band-gutter`), at most 1440 px wide; the bottom gutter clears the phone's bar. Never write a
  page's padding at the page.
- A settings page lights its «Más» entry, or the gear. Its action sits in the title row; an empty state sits on the
  title's left edge with the button that fills it.

## Inicio

One centred column (at most 880 px) that answers: how much do I have, how did the month go, who owes me, what moved.

- **The dark card:** «Tienes en tus cuentas» large, one figure per currency; under it, small, the net worth as a
  button that opens «Cómo sale tu patrimonio» (what is in the accounts, what is owed to the person, what is owed in
  cards and credits); a pill per owner, «Tu parte» for the person's own, only with two owners or more.
- **«En <mes>»** in the same card: one line per currency, «Entró $X · salió $Y · −$Z», the three largest categories in
  gray (each opens its expenses of the month) and «Ver reportes». «Ajuste por cuadre del mes» is a button under its
  line, opening each account with what its count moved.
- **«Te deben $X: Luis $Y · Carlos $Z»**, a button per name that opens the breakdown; absent when nobody owes.
- **The recent movements:** eight rows on a laptop, three cards on a phone, never a reconciliation's adjustment.
- **Empty:** a guide to the first account (bank, cash, card tiles) and «Crear un fondo» with the line «Un fondo es una
  cuenta compartida: invitas a otras personas y llevan juntos los gastos del hogar.»
- An invitation waiting for the person replaces Inicio until answered: «X te invitó a su fondo «Casa»», what each
  side will see, «Aceptar» (primary) over «Rechazar».

## Movimientos

- One header at every width: the title, the net figure with its period («Neto de diciembre de 2026», «, con los
  filtros» when they narrow it), no counter. The pager says «1–20 de N»; its steps are 44 px.
- Filters on one grid of equal tracks; on a phone they fold, the kind tabs wrap so «Entre mis cuentas» and «Ajuste por
  cuadre» are never cut. The text search sits above the kind chips on a phone, in the filter row on a laptop
  (RF-199).
- A row is 44 px plus a hair: the tile, the description with the label as a chip under it, «para Ana» as a quiet tag,
  «N líneas» for a receipt, the other account, the amount. A generated movement still waiting offers «Confirmar» in
  its menu.

## The movement form («Registrar»)

- One sheet with three filled tabs, «Gasto», «Ingreso», «Entre mis cuentas»; it closes with an ✕ at the head's end and
  «Guardar movimiento» stays on the sheet's bottom edge (RF-334).
- Order: «Descripción» (the phrase, saved as typed), «Monto» and currency, the account («Cuenta», or «Sale de» and
  «Entra a»), the categories, «Para quién», the labels, the date. No amount shows before there is one.
- The category is a grid of the person's most frequent categories (`CategoryTile`; «Más» shows all). «Dividir» opens
  the split editor: each line a category, an amount and an optional «Detalle»; under the total «Falta asignar $X»,
  over it «Te pasaste $X», balanced «Todo asignado».
- With a card, «Cuotas» is an optional field. With no account, the slot says «Aún no tienes cuentas donde anotar esto.
  Lo que escribiste se queda aquí.» and offers «Crear cuenta».
- A pocket that will cover the movement is said first, in an amber strip under the account: «Se tomarán $300.000 de
  Viajes»; the toast after saving offers «Deshacer».
- No validation message shows before a submit attempt. A stale edit reads «Esto cambió mientras lo editabas. Vuelve a
  abrirlo.» (RF-156).

## A movement's detail

The same at 390 and 1280: the amount over its tile, the description (or the category) as the title; one card with the
account, the category, the lines of a receipt, the date, who made it, who recorded it («Tú»), «Para quién» and the
labels. A generated movement says why it is there and offers «Confirmar» as the one solid button, «Editar» beside an
outlined «Eliminar». Deleting a movement that settled a planned payment names it: «Este movimiento saldó «{name}». Al
eliminarlo, el pago vuelve a «Por pagar».»

## Bandeja

- Cards grouped under «Listos para anotar», «Les falta algo» and «Ya registrados»; on a laptop the same groups as card
  rows.
- A card reads the business, «Fecha: 14 nov 2026» (the day the message prints), the amount, «Llegó por SMS / por
  notificación del celular / por correo del banco» with the key's name, and «Cerca de <sitio>» when the delivery
  carries a place (RF-320).
- On the card: the kind (Gasto · Ingreso · Entre mis cuentas), the account (or «Sale de» and «Entra a»), a «Categoría»
  select (a child as «Padre › Hijo»; «Falta la categoría» in amber when empty) and «Para quién». «Anotar» saves in
  one tap; «Completar y anotar» opens the form; «Descartar» is a soft red button that asks first and offers «Descartar
  y no volver a preguntar». The ⋮ menu holds «Olvidar el comercio» only.
- Several at once: «Marcar las N que están listas para anotarlas juntas», then «N elegidas», «Anotar N» and «Quitar la
  selección»; one write, all or none.
- «Ya registrado» leads with a red «Descartar como repetido» (one tap) and keeps «Anotar igual» as gray text.
- Under the list: «Por completar (n)» (one-sided movements, one account select each), «Mensajes que no entraron» with
  their reason in plain words, and the silenced shapes.
- Empty: the title's left edge, and the four ways in (Android, iPhone, bank emails, Claude) as links to their cards
  in Conexiones.

## Lo que viene

- Opens with «Este mes pagas $X»: one line per card, loan cuota, payment and plan run of the month, soonest first,
  each a link; past its day in red, «venció el 3 dic» (RF-329).
- Then one list by date of what the person scheduled and each card's and loan's next payment (RF-340). On a laptop a
  table, one line per row: Fecha · Nombre (what it is and what is wrong, under it) · Cuenta · Monto (one right edge) ·
  one outlined action (amber when late) · menu. On a phone a compact list in one `Card`, its menu leading with the
  action.
- Actions: «Pagar», «Ya llegó», «Saltar este mes / esta semana / este año», «Editar» (a paused rule). «Saltar» asks
  first: «Mercado semanal pasa del 30 dic al 6 ene 2027. Después puedes deshacerlo.»
- One «Agregar» in the title row: «¿Pagas o recibes?» and «¿Una vez o se repite?», then the fields the answers need.
  Editing does not ask the two questions again.
- Empty: «Aún no tienes nada por venir», with the button.

## Suscripciones

The same table as «Lo que viene»: Próximo cobro · Nombre (with «Cada mes» or «Cada año», «Confirmada», and «Subió ·
antes $X» in amber) · Cuenta · Último cobro · an outlined «Confirmar» · a menu with «No es una suscripción». On a phone
the compact list, «Confirmar» first in the menu. No headline figure.

## Presupuestos and Metas

- **Presupuestos:** the headline «Quedan $X de $Y» per currency and per period (weekly and yearly have their own named
  line). No «Estado» column and no total row: the bar and the sign of «Quedan» carry the state (amber past the
  warning, coral with a minus when over). A currency is named only when the list holds two. The archived tab has no
  month selector.
- **Metas:** the headline «Apartado $X de $Y» once per currency; an «Objetivo» column, no «Faltan» and no total row. A
  goal past its date reads «Atrasada · venció el 9 oct 2026». A goal's account is an asset, never a card.

## Debts

- **Deudas** opens on one row of four tiles: «Deuda total», «Interés mensual», «Próximo pago» and «Cupo disponible», in
  the base currency; a debt in another currency folds into the total's note («y US$ 55,48 en otras monedas»). No
  counters, no «Totales por moneda». «Nueva tarjeta» and «Nuevo préstamo» are both primary. At 1280 a row's name opens
  its detail; a phone card's buttons never overlap. A credit somebody else pays says «Lo paga Luis» under its name.
- **A card in credit:** the figure reads «A favor $ 150.000» (`debts.inFavour`) in the accent, never «Debes», and is
  added to the available credit, which never shows more than the limit without «a favor $X». At zero, «$ 0» in ink.
  No «Pago mínimo» and no interest for a card in credit or at zero; «Deuda total» and «Interés mensual» never count a
  credit. A pocket in another currency reads by its own sign under the settlement figure. With a foreign purchase
  still to bill: «A favor $ 8.000 · Debes US$ 25 (≈ $ 105.000 por facturar)», wrapping only at « · » or before the
  parenthesis. With only cards in credit or at zero, «Próximo pago» reads «—».
- **A card without a rate** reads «Rotativo · sin tasa» and «Sin tasa» where its interest goes; its menu says
  «Completar datos». **Without a cupo** it says «Falta el cupo», a gray text button that opens «Cupo de <tarjeta>» (one
  field, «Cupo total», «El cupo total que te dio el banco, no el disponible.»).
- **The forms:** «Nueva tarjeta» asks name, institution, currency, what is owed today, «Cupo» (required), cut-off day,
  payment day, the minimum («Monto fijo» or «% del saldo») and «Tasa E.A. (%)» (optional); «Nuevo préstamo» asks name,
  institution, currency, what is owed today, the monthly cuota, payment day, «Plazo (cuotas)» and «Tasa E.A. (%)». One
  column on a phone; on a laptop two for what pairs. «¿Desde cuándo la tienes?» defaults to today.
- **«Pagar tarjeta»:** «Pagar desde» offers the accounts of the debt's currency; «Cuánto pagas» is a segmented control,
  «Mínimo $X», «Total $Y», «Otro». Paying more than is owed warns in amber and still saves; a covered minimum reads
  «Mínimo de <mes> pagado». **«Pagar cuota»** on a loan offers «Cuota $X» and «Abono extra», says under the amount how
  interest and capital are split, and the toast says how much went to each.
- **A debt's detail:** the balance once, in the header; the next payment with its due day and cut-off in one tile.
  «Compras en otra moneda» appears with the first purchase to settle, its rate with its unit («4.001 COP por USD»).
  A card with no statement offers «Registrar extracto»; «Extractos» lets only the latest be edited or deleted.
- **Deferred purchases:** «Compras diferidas» lists the purchases deferred by hand, «Cuota 3 de 36 · $ 12.345 al mes»
  or «Extinguida»; «Diferidos de la tarjeta» lists what the issuer printed, «Cuota 7 de 24 · $ 335.000 al mes · 28,1 %
  E.A.», with «Si lo pagas hoy te ahorras ~$ X» and, when it charges interest, the amber notice «Esta compra quedó a 36
  cuotas; te costará ~$ X de interés. Págala completa o cámbiala a 1 cuota en tu banco». Neither changes the balance
  or the minimum.
- **A loan** leads with one figure, «Falta pagar $X en N cuotas» («No debes nada» at zero), and «De dónde sale», which
  opens each figure in words. «Plan de pagos» lists one line per cuota with capital, interest, insurance, total and
  capital left, and its state in words: «Pagada», «Parcial · faltan $X», «Vencida», «Por pagar». With no schedule it
  says «Pídele a Claude que lea tu plan de pagos». A loan never shows a card's blocks; a card never offers «Lo paga
  otra persona».
- **«Lo paga <persona>»** on a credit somebody else pays: «Este crédito lo paga Luis. Él te manda la cuota y tú le pagas
  a <banco>.», what Luis sent and still owes (capital, «Ver cómo se calcula»), this month, and «Mes a mes» (Mes · Luis
  te mandó · Pagaste a <banco> · Diferencia, signed). Its buttons: «Registrar pago de Luis», «Cambiar persona»,
  «Desunir». No account of its own is ever shown.

## Reportes

The title and the month stepper on the left edge. «Lo que sobresale en <mes>» comes first when something stands out:
«Por arreglar · N» folded (the current month), the movements the rules flag with «Está bien» and «Corregir», the
marked ones under «Revisados (N)». Each flag says what it was compared with: «Tus gastos en «Mercado en Ara» suelen
ser de $ 40.000 a $ 80.000, según 12 veces en los últimos 6 meses.», never «mediana». Then «Gastos por categoría» (the
whole width without a fund; each row opens its movements; a share under 1 % reads «<1 %» in a fixed track), «Para
quién», «Aportes del mes» with a fund, and the six-month chart, headed by its currency when there are two, its legend
listing only the series with a bar and «Promedio $X».

## Cuentas

- Bands by type, each with its subtotal per currency, ending on the balance column's edge: «Cuentas», «Por cobrar»,
  «Tarjetas de crédito», «Préstamos», and «Te deben»; a debt's band and rows carry the minus. A band names the scope
  only where it separates («Cuentas · Personal», «Cuentas · <fondo>»).
- A row: the name (which opens its movements), one gray line with what it has, joined by « · » (entity, «terminada en
  1234», its holder unless the name says it, another member's «De <nombre>»), and the balance. The laptop's table is
  Nombre, Saldo and the menu. «Cuádrala» and «Falta el cupo» are quiet text buttons under the name.
- Pockets sit indented under their account, whose figure is the total; «Libre $X» is a gray note only when it differs
  and no pocket is below zero. A pocket below zero says «Gastó $150.000 más de lo que tenía» with «Pasar $150.000 desde
  Ahorros».
- No total tile, no counter, no opening line; «Activas / Archivadas» only when something is archived. «Añadir cuenta»
  creates what a person holds; cards and loans are added in Deudas.

## Cuadrar todo

`/settings/accounts/reconcile`: the title with «Cuadrar N cuentas» in its row; one note on what to type for a card or
loan. Each account a `Card`: name, entity and tail, «Según HomeFund» with today's figure, «Cuadrada hace N días», then
the field «Lo que dice el banco hoy» (a card or loan: «Lo que debes hoy (cupo total − disponible)», with «Calcular con
el cupo» folded). The gap shows live with its sign; a figure with the opposite sign says «Tiene el signo contrario al
saldo. Revísala». One button writes all or none.

## Categorías and Etiquetas

- **Categorías:** a name and its menu, nothing else; with a fund, bands «Mis categorías» and «Fondo <nombre>», the
  fund's rows without a menu for a member who does not lead. «Añadir categoría» asks «Dónde va» only when there are two
  places.
- **Etiquetas:** tags and persons, the add buttons in the title row, no «Ámbito» column. A person wears «Se le cobra»
  (amber) or «No se le cobra» (gray); the person's dialog has «Se le cobra» with its help line and, under it, «Ya te
  debía» (currency, amount, since). A person's name opens their page: «Ya te debía $X desde <fecha> · gastaste $Y para
  <persona> · te devolvió $Z · falta $W».

## Conexiones

`/settings/webhooks`. A grid of cards (one column on a phone, two from `sm`, three from `lg`): «Correos del banco»,
«App para Android», «Atajo de iPhone», «Widget del iPhone», «Claude», each with its anchor (`#bank-emails`, `#android`,
`#iphone`, `#widget`, `#claude`). A card is an icon, the name, one line of what it does, «Conectado» and the last use
when on, and one button: «Conectar» (solid) or «Ver» (soft), which opens the setup in a dialog. An orange callout «N
cuentas sin avisos» shows only while an account is silent. Under the grid, «Credenciales y envío por API: N activas»
with «Ver credenciales».

- The iPhone widget draws «Disponible» large, the month as what is left («Te quedan $X este mes · $Y por día»; «Te
  pasaste $X» in coral), the Bandeja's count in amber and up to three credits somebody else pays («Luis: pagó ✓ · cuota
  en 6 días»). «privado» as its parameter draws «$ •••••».

## Datos, Miembros, Destinatarios

- **Datos:** «Exportar todo»; «Elegir qué y desde cuándo» folds the switches and dates.
- **Miembros:** «Añadir miembro» asks «Nombre» and «Correo (opcional)» («Si lo escribes, le mandamos una invitación
  para entrar a HomeFund.»); a pending row shows «Invitación pendiente» and the address in gray. Refusals sit on the
  field: «Ese correo ya tiene una invitación en este grupo.», «Esa persona ya está en este grupo.».
- **Destinatarios:** a number, a name and what it is; an empty list sits under the title row's «Añadir destinatario».

## Login

No theme selector: one left edge, the mark, the title, the card and one gray note («Por ahora se entra por invitación.
Te enviamos un código…»). The code step: «Revisa tu correo», «Código del correo» (numeric, one-time-code autofill),
«Entrar», «Pedir otro código» after a countdown, «Usar otro correo». Each refusal on the field in its own words.
