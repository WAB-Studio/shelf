import { say } from "@/lib/mcp/shape";
import type { RevealMail, SendMail } from "@/lib/secrets/alert";
import type { ReviewItem } from "./review";

// RC-62: plain text, one line per item, and the address of «Cambios». It names notes, never their text.
export function composeReviewMail(email: string, items: ReviewItem[], url: string): RevealMail {
  const count = items.length;
  const line = (item: ReviewItem): string => {
    switch (item.kind) {
      case "hint":
        return say("review.mail.hint", { title: item.title, other: item.otherTitle });
      case "stale":
        return say("review.mail.stale", { title: item.title, lines: item.lines, since: item.since });
      case "replaced":
        return say("review.mail.replaced", { title: item.title, replaced: item.replacedTitle, by: item.byTitle });
      case "pending":
        return say("review.mail.pending", { title: item.title, targets: item.targets.map((target) => `«${target}»`).join(", ") });
    }
  };
  return {
    to: email,
    subject: say("review.mail.subject", { count }),
    text: [say("review.mail.intro", { count }), items.map(line).join("\n"), say("review.mail.link", { url })].join("\n\n"),
  };
}

/** Mails the owner what asks for a review; nothing goes out when nothing does. It never throws and logs only an error's name. */
export async function mailReview(email: string, items: ReviewItem[], url: string, send: SendMail): Promise<"sent" | "none" | "failed"> {
  if (items.length === 0) return "none";
  try {
    await send(composeReviewMail(email, items, url));
    return "sent";
  } catch (error) {
    console.error("review mail failed:", error instanceof Error ? error.name : "unknown");
    return "failed";
  }
}
