import { env } from "@/lib/env";
import { mailReview } from "@/lib/notes/review-mail";
import { readReview } from "@/lib/notes/review-queries";
import { cronAuthorized } from "@/lib/secrets/alert";
import { revealSender } from "@/lib/secrets/mailer";
import { allowedOwners } from "@/lib/secrets/pending";
import { actAsKeyOwner } from "@/lib/session";

// RC-62: every Monday, each owner with something to review gets one mail naming it; with nothing, none.
export async function GET(request: Request) {
  if (!cronAuthorized(request.headers.get("authorization"), env.CRON_SECRET)) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  const send = revealSender();
  if (!send) return Response.json({ mailed: 0, failed: 0, skipped: "smtp" });

  try {
    const url = `${env.NEXT_PUBLIC_SITE_URL.replace(/\/+$/, "")}/cambios`;
    let mailed = 0;
    let failed = 0;
    for (const owner of await allowedOwners()) {
      try {
        const items = await actAsKeyOwner(owner.id, () => readReview());
        const outcome = await mailReview(owner.email, items, url, send);
        if (outcome === "sent") mailed += 1;
        if (outcome === "failed") failed += 1;
      } catch (error) {
        // One owner's read failing never stops the others'.
        console.error("review run failed:", error instanceof Error ? error.name : "unknown");
        failed += 1;
      }
    }
    return Response.json({ mailed, failed });
  } catch (error) {
    console.error("review run failed:", error instanceof Error ? error.name : "unknown");
    return Response.json({ error: "unavailable" }, { status: 503 });
  }
}
