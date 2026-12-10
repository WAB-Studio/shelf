import { unavailable } from "@repo/supabase-auth/bearer";

import { replaceDays, replaceDaysFor } from "@/lib/ingest";
import { bearerOf } from "@/lib/key-format";
import { resolveAccessToken } from "@/lib/keys";
import { uploadSchema, type Upload } from "@/lib/upload";

export const runtime = "nodejs";

// Far above a month of real days, far below what could exhaust the function's memory.
const MAX_BODY_BYTES = 8 * 1024 * 1024;

const json = (status: number, body: unknown) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

// The uploader's door (RT-02, RT-36, RT-13..RT-19): a key or an invited person's access token, a JSON body, one statement.
export async function POST(request: Request): Promise<Response> {
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_BODY_BYTES) return json(413, { error: "size" });

  // A token is checked before the body is read; a key is resolved inside the upload's one statement.
  const person = await resolveAccessToken(request.headers.get("authorization"));
  if (person === "unavailable") return unavailable();
  const key = person === undefined ? bearerOf(request.headers.get("authorization")) : null;
  const write = person ? (upload: Upload) => replaceDaysFor(person, upload) : key ? (upload: Upload) => replaceDays(key, upload) : null;
  if (write === null) return json(401, { error: "key" });

  let body: unknown;
  try {
    // A chunked body declares no length; the text is measured once read.
    const text = await request.text();
    if (text.length > MAX_BODY_BYTES) return json(413, { error: "size" });
    body = JSON.parse(text);
  } catch {
    return json(400, { error: "json" });
  }

  const parsed = uploadSchema().safeParse(body);
  if (!parsed.success) {
    return json(400, { error: "shape", issues: parsed.error.issues.map((issue) => ({ path: issue.path.join("."), message: issue.message })) });
  }

  let written: number | null;
  try {
    written = await write(parsed.data);
  } catch (error) {
    // The name only: a driver's message carries the statement and its parameters.
    console.error("ingest failed:", error instanceof Error ? error.name : "unknown");
    return json(500, { error: "server" });
  }
  if (written === null) return json(401, { error: "key" });

  return json(200, { written, days: parsed.data.days.length });
}
