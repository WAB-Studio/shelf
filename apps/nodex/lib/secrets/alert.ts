import { timingSafeEqual } from "node:crypto";

import { say } from "@/lib/mcp/shape";

export type RevealMail = { to: string; subject: string; text: string };
export type SendMail = (mail: RevealMail) => Promise<void>;

export type RevealFacts = { email: string; note: string; label: string; via: string; at: Date; logUrl: string };

// A read waiting for its mail, as `takeAlerts` claims it.
export type PendingRead = { id: string; email: string; note: string; label: string; via: string; at: Date };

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

// RC-49: the reads of one window in one mail, oldest first, each with its label, note, key and time.
export function composeSummaryMail(reads: PendingRead[], logUrl: string): RevealMail {
  const lines = reads.map((read) => say("secrets.alert.summaryLine", { label: read.label, note: read.note, via: read.via, when: whenOf(read.at) }));
  return {
    to: reads[0].email,
    subject: say("secrets.alert.summarySubject", { count: reads.length }),
    text: [say("secrets.alert.summaryBody", { count: reads.length }), lines.join("\n"), say("secrets.alert.log", { url: logUrl }), say("secrets.alert.footer")].join("\n\n"),
  };
}

export type RevokeFacts = { email: string; via: string; count: number; period: "hour" | "day"; logUrl: string };

// RC-48: the key was revoked for reading too much; names the key and the count, never a value.
export function composeRevokeMail(facts: RevokeFacts): RevealMail {
  const values = { via: facts.via, count: facts.count, period: say(`secrets.alert.period.${facts.period}`), url: facts.logUrl };
  return {
    to: facts.email,
    subject: say("secrets.alert.revokedSubject", values),
    text: [say("secrets.alert.revokedBody", values), say("secrets.alert.log", values), say("secrets.alert.revokedFooter")].join("\n\n"),
  };
}

type Outcome = "sent" | "skipped" | "failed";

// A missing sender or a failed send is told by its error's name alone, so the read it follows is neither blocked nor leaked.
async function deliver(mail: RevealMail, send: SendMail | null): Promise<Outcome> {
  if (send === null) return "skipped";
  try {
    await send(mail);
    return "sent";
  } catch (error) {
    console.error("secret reveal alert failed:", error instanceof Error ? error.name : "unknown");
    return "failed";
  }
}

/** Mails the owner that Claude read a secret. It never throws and never touches the value. */
export function alertReveal(facts: RevealFacts, send: SendMail | null): Promise<Outcome> {
  return deliver(composeRevealMail(facts), send);
}

/** Mails the owner that a key was revoked for reading too much (RC-48). It never throws. */
export function alertRevoked(facts: RevokeFacts, send: SendMail | null): Promise<Outcome> {
  return deliver(composeRevokeMail(facts), send);
}

/**
 * RC-49: claims the reads due a mail and mails them: the read just made alone, as its own mail, or every read of the
 * window in one summary. `claim` marks what it returns as mailed, so no read is mailed twice. It never throws: a claim
 * that fails is told by its error's name and the read it follows goes on.
 */
export async function alertDue(args: { claim: () => Promise<PendingRead[]>; justRead: string | null; logUrl: string; send: SendMail | null }): Promise<Outcome | "none"> {
  if (args.send === null) return "skipped";
  let due: PendingRead[];
  try {
    due = await args.claim();
  } catch (error) {
    console.error("secret reveal alert failed:", error instanceof Error ? error.name : "unknown");
    return "failed";
  }
  if (due.length === 0) return "none";
  const [first] = due;
  if (due.length === 1 && first.id === args.justRead) return alertReveal({ email: first.email, note: first.note, label: first.label, via: first.via, at: first.at, logUrl: args.logUrl }, args.send);
  return deliver(composeSummaryMail(due, args.logUrl), args.send);
}

// The scheduled job's bearer, compared in constant time; an unset secret opens nothing.
export function cronAuthorized(header: string | null, secret: string | undefined): boolean {
  if (!secret || !header) return false;
  const given = Buffer.from(header);
  const wanted = Buffer.from(`Bearer ${secret}`);
  return given.length === wanted.length && timingSafeEqual(given, wanted);
}
