import assert from "node:assert/strict";
import { test } from "node:test";

import { accessTokenVerifier } from "./bearer";

const URL_ = "https://project.supabase.test";
const ISSUER = `${URL_}/auth/v1`;
const KID = "harness-key";
const ES256 = { name: "ECDSA", namedCurve: "P-256" } as const;
const SIGN = { name: "ECDSA", hash: "SHA-256" } as const;

const b64 = (bytes: Uint8Array | string) => Buffer.from(bytes).toString("base64url");

async function keyPair() {
  return crypto.subtle.generateKey(ES256, true, ["sign", "verify"]);
}

// The project's signing key, made once; the module stays CommonJS, so no top-level await.
const project = keyPair();

async function sign(payload: Record<string, unknown>, signer?: CryptoKey, header: Record<string, unknown> = { alg: "ES256", kid: KID, typ: "JWT" }) {
  const key = signer ?? (await project).privateKey;
  const head = `${b64(JSON.stringify(header))}.${b64(JSON.stringify(payload))}`;
  const signature = new Uint8Array(await crypto.subtle.sign(SIGN, key, new TextEncoder().encode(head)));
  return `${head}.${b64(signature)}`;
}

const now = () => Math.floor(Date.now() / 1000);
const claims = (over: Record<string, unknown> = {}) => ({
  iss: ISSUER,
  aud: "authenticated",
  role: "authenticated",
  sub: "7c9e6679-7425-40de-944b-e07fc1f90ae7",
  email: "ana@example.test",
  is_anonymous: false,
  exp: now() + 600,
  ...over,
});

// The project's Auth as far as a verifier reaches it: its JWKS, and a refusal for anything else (`/user` included).
function verifier(isAllowed = async (email: string) => email === "ana@example.test", authDown = false) {
  const asked: string[] = [];
  const fetch = (async (input: RequestInfo | URL) => {
    const url = String(input instanceof Request ? input.url : input);
    asked.push(url);
    if (authDown) return new Response("", { status: 503 });
    if (url === `${ISSUER}/.well-known/jwks.json`) {
      const jwk = await crypto.subtle.exportKey("jwk", (await project).publicKey);
      return Response.json({ keys: [{ ...jwk, kid: KID, alg: "ES256", use: "sig" }] });
    }
    return Response.json({ code: 401, msg: "invalid JWT" }, { status: 401 });
  }) as typeof globalThis.fetch;
  const verifyHeader = accessTokenVerifier({ url: URL_, publishableKey: "sb_publishable_test", fetch }, isAllowed);
  const verify = (token: string) => verifyHeader(`Bearer ${token}`);
  return { verify, verifyHeader, asked };
}

test("a live token of an allowed person resolves to that person", async () => {
  const { verify } = verifier();
  assert.deepEqual(await verify(await sign(claims())), { id: claims().sub, email: "ana@example.test" });
});

test("an expired token is refused", async () => {
  const { verify } = verifier();
  assert.equal(await verify(await sign(claims({ exp: now() - 1 }))), null);
});

test("a token signed by another key under the project's key id is refused", async () => {
  const { verify } = verifier();
  const forger = await keyPair();
  assert.equal(await verify(await sign(claims(), forger.privateKey)), null);
});

test("a token whose payload was changed after signing is refused", async () => {
  const { verify } = verifier();
  const [head, , signature] = (await sign(claims())).split(".");
  const swapped = `${head}.${b64(JSON.stringify(claims({ sub: "00000000-0000-0000-0000-000000000000" })))}.${signature}`;
  assert.equal(await verify(swapped), null);
});

test("an unsigned token is refused: Auth is asked and says no", async () => {
  const { verify, asked } = verifier();
  const unsigned = `${b64(JSON.stringify({ alg: "none", typ: "JWT" }))}.${b64(JSON.stringify(claims()))}.${b64("x")}`;
  assert.equal(await verify(unsigned), null);
  assert.ok(asked.some((url) => url.endsWith("/auth/v1/user")));
});

test("another issuer, another role or audience, an anonymous sign-in and a token without an email are refused", async () => {
  const { verify } = verifier();
  for (const over of [
    { iss: "https://other.supabase.test/auth/v1" },
    { role: "service_role" },
    { aud: "other" },
    { is_anonymous: true },
    { email: undefined },
  ]) {
    assert.equal(await verify(await sign(claims(over))), null, JSON.stringify(over));
  }
});

test("a person off the app's allow-list is refused", async () => {
  const { verify } = verifier(async () => false);
  assert.equal(await verify(await sign(claims())), null);
});

test("a header with an app key or no bearer token is left to the key path and never reaches Auth", async () => {
  const { verifyHeader, asked } = verifier();
  assert.equal(await verifyHeader(`Bearer whk_${"a".repeat(43)}`), undefined);
  assert.equal(await verifyHeader("Basic aaa.bbb.ccc"), undefined);
  assert.equal(await verifyHeader(null), undefined);
  assert.deepEqual(asked, []);
});

test("Auth out of reach or a failed allow-list read answers unavailable, so a door answers 503 and not 401", async () => {
  // A key id no client has cached (the JWKS cache is per project, not per client), so Auth must be asked.
  const rotated = await sign(claims(), undefined, { alg: "ES256", kid: "rotated", typ: "JWT" });
  assert.equal(await verifier(undefined, true).verify(rotated), "unavailable");

  const outage = verifier(async () => {
    throw new Error("the database did not answer");
  });
  assert.equal(await outage.verify(await sign(claims())), "unavailable");
});
