import assert from "node:assert/strict";
import { test } from "node:test";

import type { RevealMail } from "@/lib/secrets/alert";
import { composeReviewMail, mailReview } from "./review-mail";
import type { ReviewItem } from "./review";

const touched = new Date("2026-12-07T12:00:00Z");
const items: ReviewItem[] = [
  { kind: "hint", noteId: "a", title: "Plan A", otherId: "b", otherTitle: "Plan B", touched },
  { kind: "stale", noteId: "c", title: "Pendientes", lines: 3, since: "2026-01-10", touched },
  { kind: "replaced", noteId: "d", title: "Cita", replacedId: "e", replacedTitle: "Vieja", byId: "f", byTitle: "Nueva", touched },
  { kind: "pending", noteId: "g", title: "Enlazadora", folder: "", targets: ["Uno", "Dos"], touched },
];

test("the mail counts the things, names each note and links «Cambios»", () => {
  const mail = composeReviewMail("ana@example.com", items, "https://nodex.example/cambios");
  assert.equal(mail.to, "ana@example.com");
  assert.equal(mail.subject, "Nodex: 4 cosas por revisar");
  for (const part of ["«Plan A» y «Plan B»", "3 líneas sin tocar desde 2026-01-10", "«Vieja», reemplazada por «Nueva»", "«Uno», «Dos»", "https://nodex.example/cambios"]) assert.ok(mail.text.includes(part), part);
  assert.equal(composeReviewMail("ana@example.com", items.slice(0, 1), "u").subject, "Nodex: 1 cosa por revisar");
});

test("nothing to review sends nothing, and a failing sender is swallowed", async () => {
  const sent: RevealMail[] = [];
  assert.equal(await mailReview("ana@example.com", [], "u", async (mail) => void sent.push(mail)), "none");
  assert.equal(sent.length, 0);
  assert.equal(await mailReview("ana@example.com", items, "u", async (mail) => void sent.push(mail)), "sent");
  assert.equal(sent.length, 1);
  const original = console.error;
  console.error = () => undefined;
  try {
    assert.equal(await mailReview("ana@example.com", items, "u", async () => { throw new Error("boom"); }), "failed");
  } finally {
    console.error = original;
  }
});
