import assert from "node:assert/strict";
import { test } from "node:test";

import type { WriteResult } from "./results";
import { badId, doorCaller, restoreReply, trashReply } from "./trash-reply";

const ID = "6f1c2b0e-8a4d-4c39-9e57-2d1b3a4c5e6f";
const trashed = { ok: true, status: "trashed", note: { title: "2026-12-10 Weekly" }, changed: null } as unknown as WriteResult;
const miss = (reason: "note_not_found" | "failed"): WriteResult => ({ ok: false, reason, otherId: null, detail: null });

test("a trash answers 200, a retry on a note already in Papelera 200 with already, a gone note 404 and a failure 500", () => {
  assert.deepEqual(trashReply(trashed, ID, null), { status: 200, body: { status: "trashed", id: ID, title: "2026-12-10 Weekly", already: false } });
  assert.deepEqual(trashReply(miss("note_not_found"), ID, "2026-12-10 Weekly"), { status: 200, body: { status: "trashed", id: ID, title: "2026-12-10 Weekly", already: true } });
  assert.deepEqual(trashReply(miss("note_not_found"), ID, null), { status: 404, body: { error: "note_not_found" } });
  assert.deepEqual(trashReply(miss("failed"), ID, null), { status: 500, body: { error: "server" } });
  assert.deepEqual(badId("../notas"), { status: 400, body: { error: "id" } });
  assert.equal(badId(ID), null);
});

test("the door opens only to a person's token: a Nodex key is 401 and Auth down is 503", async () => {
  // The real verifier answers undefined for anything that is not a JWT, a Nodex key included, without asking Auth.
  const verify = async (authorization: string | null) => (authorization === "Bearer a.b.c" ? { id: "u1", email: "a@b.co" } : authorization === "Bearer down.b.c" ? ("unavailable" as const) : undefined);
  assert.deepEqual(await doorCaller("Bearer ndk_0123456789abcdef", verify), { status: 401, body: { error: "token" } });
  assert.deepEqual(await doorCaller(null, verify), { status: 401, body: { error: "token" } });
  assert.deepEqual(await doorCaller("Bearer down.b.c", verify), { status: 503, body: { error: "unavailable" } });
  assert.deepEqual(await doorCaller("Bearer a.b.c", verify), { userId: "u1" });
});

test("a restore answers 200 (again 200 on a retry), 409 with the note that took the title, 404 and 500", () => {
  const restored = { ok: true, status: "restored", note: { title: "2026-12-10 Weekly" }, changed: null } as unknown as WriteResult;
  const taken: WriteResult = { ok: false, reason: "title_taken", otherId: "0b7e1c2d-3f4a-4b5c-8d6e-7f8091a2b3c4", detail: null };
  assert.deepEqual(restoreReply(restored, ID), { status: 200, body: { status: "restored", id: ID, title: "2026-12-10 Weekly" } });
  assert.deepEqual(restoreReply(taken, ID), { status: 409, body: { error: "title_taken", otherId: "0b7e1c2d-3f4a-4b5c-8d6e-7f8091a2b3c4" } });
  assert.deepEqual(restoreReply(miss("note_not_found"), ID), { status: 404, body: { error: "note_not_found" } });
  assert.deepEqual(restoreReply(miss("failed"), ID), { status: 500, body: { error: "server" } });
});
