import { asc, isNull } from "drizzle-orm";
import { Zip, ZipDeflate } from "fflate";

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
  if ((await getPerson()) === null) return new Response(null, { status: 401, headers: { "Cache-Control": "no-store" } });

  const rows = await withCerebroDb((tx) =>
    tx
      .select({ folder: notes.folder, title: notes.title, body: notes.body })
      .from(notes)
      .where(isNull(notes.deletedAt))
      .orderBy(asc(notes.folder), asc(notes.title)),
  );
  const files = vaultFiles(rows);

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const zip = new Zip((error, chunk, final) => {
        if (error) return controller.error(error);
        controller.enqueue(chunk);
        if (final) controller.close();
      });
      for (const file of files) {
        const entry = new ZipDeflate(file.path, { level: 6 });
        zip.add(entry);
        entry.push(file.data, true);
      }
      zip.end();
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
