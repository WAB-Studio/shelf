import assert from "node:assert/strict";
import { test } from "node:test";

import { authorizeReturn, safeNext } from "./return";

test("the consent request round-trips through the sign-in", () => {
  const next = authorizeReturn({ client_id: "c", redirect_uri: "https://claude.ai/cb?x=1", state: ["a", "b"], resource: undefined });
  assert.equal(safeNext(next), next);
  const url = new URL(next, "https://cerebro.example");
  assert.equal(url.searchParams.get("redirect_uri"), "https://claude.ai/cb?x=1");
  assert.equal(url.searchParams.get("state"), "a", "a repeated parameter keeps its first value");
});

test("only the consent's own path is followed", () => {
  for (const next of ["https://evil.example/oauth/authorize?x=1", "//evil.example", "/claude", "/oauth/authorizer?x", "", null, undefined]) {
    assert.equal(safeNext(next), null);
  }
});
