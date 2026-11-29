import assert from "node:assert/strict";
import { test } from "node:test";

import { requestHost, servedOrigin, servedOrigins } from "./hosts";

const SITE = "https://app.test";
const OLD = ["old.vercel.app"];

test("the served origins are the configured one and the old production address", () => {
  assert.deepEqual(servedOrigins(SITE, OLD), [SITE, "https://old.vercel.app"]);
  assert.deepEqual(servedOrigins("https://old.vercel.app", OLD), ["https://old.vercel.app"]);
  assert.deepEqual(servedOrigins("http://localhost:3000", OLD), ["http://localhost:3000", "https://old.vercel.app"]);
});

test("the issuer follows the host the request came on when the app serves it", () => {
  assert.equal(servedOrigin("old.vercel.app", SITE, OLD), "https://old.vercel.app");
  assert.equal(servedOrigin("app.test", SITE, OLD), SITE);
});

test("any other host, or none, is answered with the configured origin", () => {
  assert.equal(servedOrigin("evil.example", SITE, OLD), SITE);
  assert.equal(servedOrigin("old.vercel.app.evil.example", SITE, OLD), SITE);
  assert.equal(servedOrigin(null, SITE, OLD), SITE);
});

test("the host is the Host header, else the URL's", () => {
  assert.equal(requestHost({ headers: new Headers({ host: "a.test" }), url: "https://b.test/x" }), "a.test");
  assert.equal(requestHost({ headers: new Headers(), url: "https://b.test/x" }), "b.test");
});

test("an app with no other address serves only its configured origin", () => {
  assert.deepEqual(servedOrigins(SITE, []), [SITE]);
  assert.equal(servedOrigin("old.vercel.app", SITE, []), SITE);
});
