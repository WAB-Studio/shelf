import { z } from "zod";

import { APP_CLASSES, type AppClass } from "@/lib/app-classes";
import { civilDay } from "@/lib/zone";

// A block Nexus logs (RT-37): a meeting or a study session, named by its title alone. `.strict()` refuses any other field,
// so a transcript or a session's content never reaches the table.
export const blockInput = z
  .object({
    kind: z.enum(["meeting", "study"]),
    title: z.string().trim().min(1).max(120).regex(/^[^\r\n]*$/),
    start: z.iso.datetime({ offset: true }),
    durationSeconds: z.number().int().min(1).max(86400),
    projectId: z.string().trim().min(1).max(120).optional(),
    trackedSeconds: z.number().int().min(0).optional(),
  })
  .strict()
  .refine((input) => (input.trackedSeconds ?? 0) <= input.durationSeconds, { path: ["trackedSeconds"] });

export type BlockInput = z.infer<typeof blockInput>;

export type Block = { id: string; day: string; kind: "meeting" | "study"; title: string; startedAt: Date; seconds: number; tracked: number; project: string | null };

export type NewBlock = Omit<Block, "id">;

export function newBlock(input: BlockInput): NewBlock {
  const startedAt = new Date(input.start);
  return {
    day: civilDay(startedAt),
    kind: input.kind,
    title: input.title,
    startedAt,
    seconds: input.durationSeconds,
    tracked: input.trackedSeconds ?? 0,
    project: input.projectId ?? null,
  };
}

// The class a block's time belongs to (RT-32): a meeting is «Reuniones y trabajo», a study session «Estudio».
export const classOfBlock = (block: Pick<Block, "kind">): AppClass => (block.kind === "meeting" ? "work" : "study");

// What a block adds to its day: the time the uploader never saw. The tracked part is already in an app's seconds,
// so it is relabelled into the block, never counted twice.
export const untracked = (block: Pick<Block, "seconds" | "tracked">) => Math.max(0, block.seconds - block.tracked);

export const untrackedOf = (blocks: Pick<Block, "seconds" | "tracked">[]) => blocks.reduce((total, block) => total + untracked(block), 0);

// The class split with each block's untracked time added to its class, longest first.
export function withBlocks(classes: { kind: AppClass; seconds: number }[], blocks: Block[]): { kind: AppClass; seconds: number }[] {
  const seconds = new Map(classes.map((one) => [one.kind, one.seconds]));
  for (const block of blocks) seconds.set(classOfBlock(block), (seconds.get(classOfBlock(block)) ?? 0) + untracked(block));
  return [...seconds].map(([kind, total]) => ({ kind, seconds: total })).filter((one) => one.seconds > 0).sort((a, b) => b.seconds - a.seconds || APP_CLASSES.indexOf(a.kind) - APP_CLASSES.indexOf(b.kind));
}
