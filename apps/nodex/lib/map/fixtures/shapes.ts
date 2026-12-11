import type { NoteRow } from "../graph";

// Two map shapes taken from real accounts: the folder tree, the notes per folder and how many of their links reach a
// written note. Every name and title here is invented.
type Shape = { folder: string; notes: number; resolved: number; pending?: number }[];

export const SHAPE_A: Shape = [
  { folder: "Acme/Alpha", notes: 11, resolved: 0, pending: 27 },
  { folder: "Acme/Beta", notes: 1, resolved: 0, pending: 3 },
  { folder: "Acme/Beta/Gamma", notes: 1, resolved: 0, pending: 3 },
  { folder: "Acme/Beta/Delta", notes: 1, resolved: 0, pending: 3 },
  { folder: "Acme/Epsilon", notes: 6, resolved: 0, pending: 14 },
  { folder: "Acme/Epsilon/Zeta", notes: 1, resolved: 0, pending: 2 },
  { folder: "Acme/Epsilon/Eta", notes: 1, resolved: 0, pending: 3 },
];

export const SHAPE_B: Shape = [
  { folder: "", notes: 2, resolved: 37 },
  { folder: "Shopping", notes: 3, resolved: 5 },
  { folder: "Journal", notes: 13, resolved: 51 },
  { folder: "Teams", notes: 2, resolved: 5 },
  { folder: "Money", notes: 4, resolved: 10 },
  { folder: "Ideas", notes: 1, resolved: 3 },
  { folder: "Home", notes: 5, resolved: 17 },
  { folder: "Projects", notes: 5, resolved: 30 },
  ...Array.from({ length: 10 }, (_, i) => ({ folder: `Projects/P${i + 1}`, notes: 1, resolved: [3, 4, 3, 7, 1, 9, 10, 6, 2, 5][i] })),
  { folder: "Work/Client", notes: 1, resolved: 11 },
  ...[1, 1, 2, 12, 1, 1, 1, 1].map((notes, i) => ({ folder: `Work/Client/C${i + 1}`, notes, resolved: [1, 0, 8, 32, 1, 2, 3, 2][i] })),
];

const SUBJECTS = ["sprint tasks", "the budget plan", "client onboarding", "weekly groceries", "the garden fence", "reading list", "API migration", "team retrospective", "tax documents", "holiday ideas", "the release checklist", "kitchen repairs", "database backups", "the design review", "quarterly goals", "the support queue"];
const VERBS = ["Review of", "Notes on", "Plan for", "Questions about", "Summary of", "Draft of", "Ideas for", "Follow-up on"];

function random(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Notes shaped like `shape`: titles of 20–40 characters, links spread over the folder's notes, most of them inside the folder. */
export function shapeRows(shape: Shape, seed = 7): NoteRow[] {
  const next = random(seed);
  const pick = <T>(list: readonly T[]) => list[Math.floor(next() * list.length)];
  let n = 0;
  const rows = shape.flatMap(({ folder, notes }) =>
    Array.from({ length: notes }, () => {
      n++;
      const day = `2026-${String(1 + (n % 12)).padStart(2, "0")}-${String(1 + ((n * 7) % 28)).padStart(2, "0")}`;
      const title = n % 3 === 0 ? `${day} ${pick(VERBS)} ${pick(SUBJECTS)}` : `${pick(VERBS)} ${pick(SUBJECTS)} ${n}`;
      return { id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`, title, folder, linkTargets: [] as string[], lead: "", savedAt: "2026-12-01T10:00:00Z", savedFrom: "web" };
    }),
  );
  for (const { folder, resolved, pending = 0 } of shape) {
    const own = rows.filter((row) => row.folder === folder);
    for (let i = 0; i < resolved; i++) {
      const from = own[i % own.length];
      const pool = next() < 0.6 && own.length > 1 ? own : rows;
      const to = pick(pool.filter((row) => row !== from));
      if (to) from.linkTargets.push(to.title);
    }
    for (let i = 0; i < pending; i++) own[i % own.length].linkTargets.push(`Unwritten note ${folder} ${i}`);
  }
  return rows;
}
