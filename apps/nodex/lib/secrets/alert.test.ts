import assert from "node:assert/strict";
import { test } from "node:test";

import { alertReveal, composeRevealMail, type RevealMail } from "./alert";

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
