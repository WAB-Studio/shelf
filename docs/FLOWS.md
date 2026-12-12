# Shared fund app — flows

Companion to `SPEC.md`. RF and RNF codes refer to section 1 of that document.
This describes what happens and in what order, not how it is built.

---

## 1. Navigation map

```mermaid
flowchart TD
    Login["Login: email, then a six-digit code"] --> Inv{"Pending<br/>invitation?"}
    Inv -->|yes| Answer["Aceptar / Rechazar"]
    Inv -->|no| Home["Inicio"]
    Answer --> Home

    Home --> Mov["Movimientos"]
    Home --> Inbox["Bandeja (with its count)"]
    Home --> Plan["Presupuestos · Metas · Lo que viene · Deudas"]
    Home --> Rep["Reportes"]
    Home --> Lists["Cuentas · Categorías · Etiquetas"]
    Home --> Sheet["Ajustes sheet"]
    Sheet --> More["Suscripciones · Miembros · Crear un fondo<br/>Conexiones · Destinatarios · Datos"]
    Sheet --> Prefs["Tema · Sesión · Cerrar sesión · Todas las apps"]
```

On a laptop (from `sm` up) the header's pills reach Inicio, Movimientos, the four planning screens, Reportes and
Bandeja; «Más» holds Cuentas, Categorías and Etiquetas; the gear opens the Ajustes sheet. On a phone the bottom bar
reads Inicio · Movimientos · [+] · Bandeja · Ajustes, and the Ajustes sheet leads with the planning screens,
Suscripciones and Reportes (RF-354, RF-356).

Recording a movement is no destination: «Registrar» in the header and the phone's «+» open the movement form over
the current screen, the most frequent action in the app at no cost of a page change (RF-272). Taking cash out is
«Registrar → Entre mis cuentas», which opens on the person's cash account when they have one (RF-331).

«Lo que sobresale en <mes>» is a section of Reportes, not a page; `/reports/review` redirects there (RF-327).

---

## 2. First run

```mermaid
sequenceDiagram
    actor U as Person
    participant A as App

    U->>A: email
    A->>A: on the allow-list? deliverable domain? under the caps?
    A-->>U: six-digit code (and a link) by email
    U->>A: types the code
    A-->>U: Inicio, empty: add the first account
    U->>A: accounts and opening balances
    opt a household
        U->>A: Crear un fondo: name
        Note over A: becomes leader (RF-59)<br/>starts from the founder's categories (RF-297)
        U->>A: the fund's accounts
        U->>A: invites the other members
    end
```

- Only an address on the shared allow-list may sign in (RF-145); an invitation from «Miembros» or from onboarding adds
  the address to it and sends its own mail (RF-148).
- An invited person signs in at `/login` and answers «X te invitó a su fondo · Aceptar / Rechazar» before Inicio;
  nothing of theirs joins the fund until «Aceptar» (RF-154).
- The opening balance needs its date (RF-10): a movement before it is refused (RF-162).
- A member may exist with no login. Movements can be recorded for them before they ever open the app; when they
  accept, they become that member, not a duplicate (RF-06, RF-153).

---

## 3. Recording a movement

The flow that decides whether the app survives (RF-272, RF-273).

```mermaid
flowchart LR
    A["«Registrar» or «+»"] --> T["Tab: Gasto · Ingreso · Entre mis cuentas"]
    T --> B["Descripción: a phrase"]
    B --> C["Proposed: amount, day, account,<br/>category, cuotas"]
    C --> F[Save]
    F --> G{"Valid?"}
    G -->|no| H[Per-field errors]
    G -->|yes| I[Saved]
    I --> J["Toast, with «Deshacer»<br/>when a pocket covered it"]
```

What the phrase proposes is never imposed: everything stays editable and the phrase is saved as typed (RF-273). An
ambiguous figure such as «12.000.50» is asked, not guessed (RF-274). With no account yet, the form offers «Crear
cuenta» and keeps the draft (RF-275). A receipt with several products is one movement with lines (RF-175).

The toast replaces a confirmation dialog: confirming every expense is friction paid fifty times a month.

---

## 4. Cash

```mermaid
flowchart LR
    B1["My account"] -->|contribution| E(("Fund<br/>cash"))
    B2["Mum's account"] -->|contribution| E
    E --> G1[Expense]
    E --> G2[Expense]
    E -.->|return| B1
```

**What is not recorded:** handing someone cash, that person passing it to another, or who physically carries the
notes. None of it changes accounts (RF-41). With one cash account per person each of those moves would be a transfer
nobody logs, and within a week the balances would be fiction.

**Who contributed is settled on the way in, not on the way out.** Moving money from your account into the pot is
already your contribution, even before it is spent. The dashed arrow is the rare case: taking money out of the pot
for personal use, which reduces the contribution of whoever receives it (RF-42).

A fund chooses its cash in `cash_mode` (RF-56): one shared cash account, or one per member. With personal cash,
handing money to someone becomes something a person has to log again.

In Reportes' «Aportes del mes» (RF-139, RF-167):

| Figure | Where it comes from |
|---|---|
| Each member's contribution | Transfers from their personal (or held, RF-181) accounts into fund accounts, less those back, plus their incomes into fund accounts and their bills marked «del hogar» |
| Sin asignar | Incomes into fund accounts with no «De quién» |
| Fund spending | Outflows from fund accounts |
| Cash balance | The fund's cash account |

Contributions and spending have no reason to match within a month: the difference is the cash still sitting there.
The report shows them apart so it does not read as a bug.

**Discrepancies.** The real contents of a cash box never match the calculated balance. «Cuadrar» records the gap as
one «Ajuste por cuadre» on that account (RF-137), outside every expense and income total (RF-138). Because the pot
belongs to the fund and not to a person, that gap is pinned on no one, and it measures how much slips by unrecorded.

---

## 5. What comes: payments, incomes and rules

```mermaid
sequenceDiagram
    participant P as Nightly run (00:15 Bogotá)
    participant R as Due rules
    participant T as Movements

    P->>R: active rules whose next run has come
    loop each rule
        R->>T: creates the movement, marked generated
        R->>R: advances the next run
    end
```

A generated movement is marked until a person confirms it or corrects its amount (RF-31); Reportes' «Por arreglar»
counts the ones waiting (RF-330). A rule the run cannot apply is paused and says why (RF-157). These writes land in
the audit log as system writes (RF-45).

«Lo que viene» (RF-340) opens with «Este mes pagas» (RF-329) and lists, by date, what the person scheduled (planned
payments, expected incomes, rules) and each card's and loan's next payment. One «Agregar» asks «¿Pagas o recibes?»
and «¿Una vez o se repite?» (RF-291). «Pagar» and «Ya llegó» write the real movement on the day the person gives;
«Saltar este mes» asks first, writes only the next date and offers «Deshacer» (RF-292). A planned payment's reminder
also goes out by email that morning (RF-141).

Subscriptions are found, never typed: «Suscripciones» lists the monthly and yearly charges HomeFund sees in past
movements; «Confirmar» turns one into a rule and «No es una suscripción» hides it (RF-370).

---

## 6. Auditing

Cross-cutting, with no flow of its own: every write is logged by the data layer, whether it came from a person, from
Claude or from the nightly run.

```mermaid
flowchart LR
    U[Person] --> W[Write]
    C[Claude through the MCP] --> W
    S[Nightly run] --> W
    W --> AL[(Audit log)]
```

No screen shows the log (RF-353); Claude reads it with `list_audit_log`. Nobody edits or deletes it; only the
24-month purge and the test harness's own rows remove records (RF-44, RNF-14).

---

## 7. Import, export and Claude

```mermaid
flowchart TD
    subgraph Export
        X1["«Exportar todo», or «Elegir qué y desde cuándo»"] --> X2[Spreadsheet]
    end
    subgraph Import
        I1[Download template] --> I2[Fill in]
        I2 --> I3[Upload]
        I3 --> I4[Full validation]
        I4 --> I5{"All rows<br/>valid?"}
        I5 -->|no| I6["Error per row,<br/>nothing is written"]
        I5 -->|yes| I7["Preview:<br/>N new, M updated"]
        I7 --> I8[Confirm]
        I8 --> I9[All-or-nothing write]
    end
```

The sheet carries no ids: a row is recognised by its name, or a movement by its date, accounts, amount and
description, so importing the same file twice adds nothing (RF-52, RF-179). The template offers the existing
accounts, categories and every closed set as dropdowns; without them someone types a name with a trailing space and
half the rows fail. Import order follows dependencies: members and categories, then accounts, then rules and
movements.

**Claude writes from the chat** (RF-169, RF-241). The person hands Claude a photo, a message or a statement. Claude
reads `list_accounts`, `list_categories`, `list_debts` and `list_movements` (a duplicate?), tells the person what it
is about to write and, once they say yes, calls `record_movement`, `record_debt_payment`, `create_account` or the
tool that fits. A bank statement goes through `preview_statement`, the person's yes, then `import_statement` (RF-144).
Anything that deletes goes one row per call (RF-238). Every refusal comes back as the form's own sentence.

---

## 8. Language

HomeFund is Spanish alone (RF-218): the language is in the URL, a bare address goes to `/es`, and every `/en/...`
address redirects to the same path under `/es` (RF-221). Neither the browser's language nor a cookie chooses it.

Each amount is shown in its own currency (RF-121, RF-125), dates and thousands separators in Colombian Spanish. Names
the person types (accounts, categories, members) are never translated.

---

## 9. States that need designing

Frequently skipped, and responsible for half the perceived quality:

| State | Where | What to show |
|---|---|---|
| Initial empty | Inicio with no account | A guide to the first account, never a chart at zero |
| Filtered empty | Any filtered list | No results, with «Quitar filtros» |
| Generated movements to confirm | Reportes, «Por arreglar» | A line linking to Movimientos already filtered |
| Deliveries awaiting review | Header pill, phone bar | The Bandeja count (RF-200) |
| Debt without terms | Deudas, a debt's detail | The balance, no interest; «Completar datos» |
| Archived member with accounts | Miembros | The accounts stay open; their owner archives them or moves them to the fund (RF-61) |
| No fund | `/settings/group`, `/settings/members` | «Esto es de un fondo» and «Crear un fondo» (RF-364) |
| Expired session | Any action | Back to login, keeping the destination |
| Waiting on the server | Any screen or button | A skeleton after 200 ms; a spinner on the button (RNF-17) |
| Service unavailable | Any query | An explicit error, never a blank screen |

---

## 10. Appearance

The theme is light, dark or whatever the system asks for (RF-54), chosen from the Ajustes sheet, never from the
signed-out login, and remembered per device: the same person may read dark on their phone and light on their laptop,
because "follow the system" is a property of the device. Hiding the amounts (RF-174) is per device too.

---

## 11. Bank alerts and the Bandeja

```mermaid
flowchart TD
    A["Alert arrives: Android app, iPhone Shortcut,<br/>bank email, Nexus Desktop"] --> R{"A movement?"}
    R -->|"no: promo, statement, bill, failed…"| X["Stored rejected,<br/>listed under «Mensajes que no entraron»"]
    R -->|yes| D{"Repeats one?"}
    D -->|"same alert by another channel,<br/>or a receipt of it"| Y["Stored as its duplicate"]
    D -->|no| B{"Shape silenced?"}
    B -->|yes| C["Stored rejected"]
    B -->|no| P["Pending in the Bandeja"]
    P --> G{"Complete?"}
    G -->|yes| F["«Anotar»: one tap, or several at once"]
    G -->|no| H["Pick on the card, or<br/>«Completar y anotar» opens the form"]
    F --> M[Movement]
    H --> M
```

Nothing becomes a movement without a person, or Claude after the person's yes, accepting it (RF-90, RF-177). The
Bandeja groups its cards under «Listos para anotar», «Les falta algo» and «Ya registrados» (RF-257); a delivery that
repeats a movement already written is marked «Ya registrado» and offers «Descartar como repetido» (RF-246).

What the proposal carries is learned, never decided: a saved recipient's number (RF-189), the category the person's
own history agrees on (RF-210), a trusted merchant (RF-93, RF-94) and the account whose last four digits the message
names (RF-97). A merchant earns its category after two consecutive agreeing approvals; the first disagreement makes
it ambiguous for good, and forgetting the merchant is the only way to teach it again.

Silencing a shape holds over every later delivery. Returning a silenced shape to the queue undoes it, and every
message the silence discarded comes back with it (RF-99).

A proposal is dated the day its message prints, and the day it arrived only when the message prints none (RF-98,
RF-257).
