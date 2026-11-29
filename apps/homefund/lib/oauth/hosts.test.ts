import assert from "node:assert/strict";
import { test } from "node:test";

import { servedOrigin, servedOrigins } from "./hosts";

const SITE = "https://homefund.test";

test("HomeFund still answers on its old production address", () => {
  assert.deepEqual(servedOrigins(SITE), [SITE, "https://our-piggy-bank.vercel.app"]);
  assert.equal(servedOrigin("our-piggy-bank.vercel.app", SITE), "https://our-piggy-bank.vercel.app");
  assert.equal(servedOrigin("evil.example", SITE), SITE);
});
