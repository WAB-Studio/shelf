import { env } from "@/lib/env";
import { alertDue, cronAuthorized } from "@/lib/secrets/alert";
import { revealSender } from "@/lib/secrets/mailer";
import { ownersWithPendingAlerts, takeAlerts } from "@/lib/secrets/pending";

// RC-49: every 15 minutes, each owner whose last mail is older than the window gets one summary of the reads that waited.
export async function GET(request: Request) {
  if (!cronAuthorized(request.headers.get("authorization"), env.CRON_SECRET)) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  const send = revealSender();
  // Nothing is claimed without a way to send, so the reads wait for the credentials.
  if (!send) return Response.json({ mailed: 0, failed: 0, skipped: "smtp" });

  try {
    const logUrl = `${env.NEXT_PUBLIC_SITE_URL.replace(/\/+$/, "")}/claude/lecturas`;
    let mailed = 0;
    let failed = 0;
    for (const owner of await ownersWithPendingAlerts()) {
      const outcome = await alertDue({ claim: () => takeAlerts(owner), justRead: null, logUrl, send });
      if (outcome === "sent") mailed += 1;
      if (outcome === "failed") failed += 1;
    }
    return Response.json({ mailed, failed });
  } catch (error) {
    console.error("alert run failed:", error instanceof Error ? error.name : "unknown");
    return Response.json({ error: "unavailable" }, { status: 503 });
  }
}
