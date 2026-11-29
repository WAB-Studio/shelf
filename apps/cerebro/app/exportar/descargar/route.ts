import { asc, isNull } from "drizzle-orm";
import { Zip, ZipDeflate } from "fflate";
import { redirect } from "next/navigation";

import { notes } from "@/db/schema";
import { vaultFiles } from "@/lib/export/vault";
import { getPerson, withCerebroDb } from "@/lib/session";

export const dynamic = "force-dynamic";

// The Bogotá calendar day, as the file name carries it.
function bogotaDay(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(now);
}

// RC-30: the live notes only, the trash and the histories stay out. The policy limits the rows to the person's.
export async function GET(): Promise<Response> {
  if ((await getPerson()) === null) redirect("/entrar");

  const rows = await withCerebroDb((tx) =>
    tx
      .select({ folder: notes.folder, title: notes.title, body: notes.body })
      .from(notes)
      .where(isNull(notes.deletedAt))
      .orderBy(asc(notes.folder), asc(notes.title)),
  );
  const files = vaultFiles(rows);

  // One entry is compressed per `pull`, so a large vault never sits compressed in memory at once.
  let next = 0;
  let zip: Zip;
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      zip = new Zip((error, chunk, final) => {
        if (error) return controller.error(error);
        controller.enqueue(chunk);
        if (final) controller.close();
      });
    },
    pull() {
      const file = files[next];
      next += 1;
      if (file === undefined) return zip.end();
      const entry = new ZipDeflate(file.path, { level: 6 });
      zip.add(entry);
      entry.push(file.data, true);
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="cerebro-${bogotaDay(new Date())}.zip"`,
      "Cache-Control": "no-store",
    },
  });
}
