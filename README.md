# Shelf

Cuatro apps personales en un solo repositorio, sobre un mismo proyecto de Supabase, y la página que las reúne.

| App | Carpeta | Qué hace |
|---|---|---|
| **HomeFund** | `apps/homefund` | Las cuentas de un hogar: cuentas, movimientos, deudas, presupuestos, metas y recurrentes, con un fondo compartido y los saldos derivados de los movimientos. |
| **Nodex** | `apps/nodex` | Notas en carpetas, enlazadas entre sí y dibujadas en un mapa. |
| **TimeLog** | `apps/timelog` | Adónde se van las horas del computador: lo que sube Nexus, por día y por semana. |
| **WordBook** | `apps/wordbook` | Un diccionario inglés–español que se instala en el teléfono, funciona sin conexión y recuerda lo que buscaste para repasarlo. |
| Portal | `apps/portal` | Una página estática, sin build, con el enlace a cada app. |

Las direcciones, los contratos (`SPEC.md`, `DESIGN.md`) y cómo se despliega cada app están en `AGENTS.md` § Apps.

## Stack

Next.js 16 (App Router), React 19, TypeScript, Supabase (Postgres y Auth), Drizzle para el esquema, las políticas y las
migraciones, Zod, next-intl y Playwright. La lista completa, y lo que no se instala, está en `docs/SPEC.md` §4.

El código que dos apps comparten vive en `packages/`. Son workspaces de npm, con un solo lockfile y `node_modules` en la
raíz.

## Arrancar

Requiere Node 22 y Docker (para el Supabase local).

```bash
npm install
scripts/supabase-local.sh start            # Postgres y Auth locales
scripts/supabase-local.sh migrate          # aplica las migraciones de cada app

cd apps/homefund
PORT=3000 ../../scripts/supabase-local.sh exec npm run dev
```

WordBook corre en :3100, TimeLog en :3300 y Nodex en :3400, con el mismo `scripts/supabase-local.sh exec npm run dev`
desde su carpeta. Sin el envoltorio, la app lee el proyecto remoto.

## Verificar

```bash
npm run typecheck      # tsgo, segundos
npm run lint           # eslint con caché
```

Cada app trae sus propios `check:*`, que corren dentro de `scripts/supabase-local.sh exec`. Ninguna prueba llama a un
modelo de pago. Las suites corren en CI (`.github/workflows/ci.yml`) sobre el PR de `integracion` a `main`.

## Ramas y despliegue

Se trabaja en ramas que entran por PR a `integracion`. Un PR de `integracion` a `main` es el despliegue: al mergearlo,
`.github/workflows/deploy.yml` llama al deploy hook de Vercel de cada app que cambió. Las reglas están en `AGENTS.md`, y
el detalle en `docs/agentes/`.
