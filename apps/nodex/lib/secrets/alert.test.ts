import assert from "node:assert/strict";
import { test } from "node:test";

import { alertDue, alertReveal, composeRevealMail, composeRevokeMail, composeSummaryMail, cronAuthorized, type RevealMail } from "./alert";

const facts = { email: "ana@example.com", note: "Casa", label: "Wi-Fi", via: "Claude Code", at: new Date("2026-12-10T03:30:00Z"), logUrl: "https://nodex.example/claude/lecturas" };

test("the mail names the label, the note, the key, Bogotá's clock and the log, never a value", () => {
  const mail = composeRevealMail(facts);
  assert.equal(mail.to, "ana@example.com");
  assert.match(mail.subject, /Wi-Fi/);
  for (const part of ["Wi-Fi", "Casa", "Claude Code", "https://nodex.example/claude/lecturas"]) assert.ok(mail.text.includes(part), part);
  // 03:30 UTC is 22:30 the day before in Bogotá.
  assert.match(mail.text, /9 de diciembre/);
  assert.match(mail.text, /10:30/);
});

test("the sender is called once with the composed mail", async () => {
  const sent: RevealMail[] = [];
  assert.equal(await alertReveal(facts, async (mail) => void sent.push(mail)), "sent");
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, facts.email);
});

test("no sender skips, and a failing one is swallowed and logs only the error's name", async () => {
  assert.equal(await alertReveal(facts, null), "skipped");
  const logged: unknown[][] = [];
  const original = console.error;
  console.error = (...args: unknown[]) => void logged.push(args);
  try {
    const outcome = await alertReveal(facts, async () => {
      throw Object.assign(new Error("535 password hunter2 rejected"), { name: "SmtpError" });
    });
    assert.equal(outcome, "failed");
  } finally {
    console.error = original;
  }
  assert.deepEqual(logged, [["secret reveal alert failed:", "SmtpError"]]);
});

const read = (id: string, label: string, at: string) => ({ id, email: "ana@example.com", note: "Casa", label, via: "Claude Code", at: new Date(at) });

test("a summary names every read with its label, note, key and time, and its count", () => {
  const mail = composeSummaryMail([read("1", "Wi-Fi", "2026-12-10T03:30:00Z"), read("2", "PIN", "2026-12-10T03:35:00Z")], facts.logUrl);
  assert.equal(mail.to, "ana@example.com");
  assert.match(mail.subject, /2 secretos más/);
  for (const part of ["Wi-Fi", "PIN", "Casa", "Claude Code", facts.logUrl, "10:30", "10:35"]) assert.ok(mail.text.includes(part), part);
});

test("the revoke mail names the key, the count and the period", () => {
  const hour = composeRevokeMail({ email: "ana@example.com", via: "Claude Code", count: 11, period: "hour", logUrl: facts.logUrl });
  assert.match(hour.subject, /Claude Code/);
  assert.match(hour.text, /intentó leer 11 secretos en una hora/);
  assert.match(composeRevokeMail({ email: "a@b.c", via: "k", count: 31, period: "day", logUrl: "u" }).text, /31 secretos en un día/);
});

test("the read that opens a window is mailed alone; a window's reads leave in one summary", async () => {
  const sent: RevealMail[] = [];
  const send = async (mail: RevealMail) => void sent.push(mail);
  assert.equal(await alertDue({ claim: async () => [read("1", "Wi-Fi", "2026-12-10T03:30:00Z")], justRead: "1", logUrl: "u", send }), "sent");
  assert.match(sent[0].subject, /«Wi-Fi»/);
  const waiting = [read("2", "A", "2026-12-10T03:31:00Z"), read("3", "B", "2026-12-10T03:32:00Z"), read("4", "C", "2026-12-10T03:46:00Z")];
  assert.equal(await alertDue({ claim: async () => waiting, justRead: "4", logUrl: "u", send }), "sent");
  assert.match(sent[1].subject, /3 secretos más/);
  assert.equal(sent.length, 2);
});

test("a scheduled run mails even one waiting read as a summary, and an empty claim sends nothing", async () => {
  const sent: RevealMail[] = [];
  const send = async (mail: RevealMail) => void sent.push(mail);
  assert.equal(await alertDue({ claim: async () => [read("1", "Wi-Fi", "2026-12-10T03:30:00Z")], justRead: null, logUrl: "u", send }), "sent");
  assert.match(sent[0].subject, /un secreto más/);
  assert.equal(await alertDue({ claim: async () => [], justRead: "9", logUrl: "u", send }), "none");
  assert.equal(sent.length, 1);
});

test("without a sender nothing is claimed, and a claim that fails is swallowed", async () => {
  let claims = 0;
  const claim = async () => {
    claims += 1;
    throw Object.assign(new Error("connection string"), { name: "PostgresError" });
  };
  assert.equal(await alertDue({ claim, justRead: null, logUrl: "u", send: null }), "skipped");
  assert.equal(claims, 0);
  const original = console.error;
  console.error = () => {};
  try {
    assert.equal(await alertDue({ claim, justRead: null, logUrl: "u", send: async () => {} }), "failed");
  } finally {
    console.error = original;
  }
});

test("the cron bearer opens only with the exact secret, and never when none is set", () => {
  const secret = "0123456789abcdef-secret";
  assert.equal(cronAuthorized(`Bearer ${secret}`, secret), true);
  assert.equal(cronAuthorized("Bearer wrong-secret-0123456789", secret), false);
  assert.equal(cronAuthorized(null, secret), false);
  assert.equal(cronAuthorized("Bearer undefined", undefined), false);
  assert.equal(cronAuthorized("Bearer ", undefined), false);
});
