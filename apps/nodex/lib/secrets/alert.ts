import { say } from "@/lib/mcp/shape";

export type RevealMail = { to: string; subject: string; text: string };
export type SendMail = (mail: RevealMail) => Promise<void>;

export type RevealFacts = { email: string; note: string; label: string; via: string; at: Date; logUrl: string };

// The time in Bogotá, the person's own clock.
const whenOf = (at: Date) => new Intl.DateTimeFormat("es-CO", { dateStyle: "long", timeStyle: "short", timeZone: "America/Bogota" }).format(at);

// Plain text. It names the label and the note, never the value.
export function composeRevealMail(facts: RevealFacts): RevealMail {
  const values = { label: facts.label, note: facts.note, via: facts.via, when: whenOf(facts.at), url: facts.logUrl };
  return {
    to: facts.email,
    subject: say("secrets.alert.subject", { label: facts.label }),
    text: [say("secrets.alert.body", values), say("secrets.alert.log", values), say("secrets.alert.footer")].join("\n\n"),
  };
}

/**
 * Mails the owner that Claude read a secret. It never throws and never touches the value: a missing sender or a failed
 * send is told by its error's name alone, so the read it follows is neither blocked nor leaked.
 */
export async function alertReveal(facts: RevealFacts, send: SendMail | null): Promise<"sent" | "skipped" | "failed"> {
  if (send === null) return "skipped";
  try {
    await send(composeRevealMail(facts));
    return "sent";
  } catch (error) {
    console.error("secret reveal alert failed:", error instanceof Error ? error.name : "unknown");
    return "failed";
  }
}
