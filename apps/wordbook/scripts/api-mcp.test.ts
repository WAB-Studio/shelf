// RL-100: `/mcp` opens to an invited reader's access token alone, and its tools run as that reader. The token
// check, the session and the database are stand-ins: no `reading.*` row is touched, Auth is never asked.
//
// Requires --experimental-test-module-mocks (see package.json's check:unit).
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import Module from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, mock, test } from "node:test";

const here = (relative: string) => new URL(relative, import.meta.url).href;

const stubRoot = mkdtempSync(path.join(tmpdir(), "server-only-"));
mkdirSync(path.join(stubRoot, "server-only"));
writeFileSync(path.join(stubRoot, "server-only", "index.js"), "module.exports = {};\n");
process.env.NODE_PATH = stubRoot;
(Module as unknown as { _initPaths: () => void })._initPaths();
after(() => rmSync(stubRoot, { recursive: true, force: true }));

const READER = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";

// The verifier's four answers, by the token sent: a reader, nobody, or Auth down.
mock.module("@repo/supabase-auth/bearer", {
  namedExports: {
    accessTokenVerifier: () => async (authorization: string | null) => {
      if (authorization === "Bearer reader.token.ok") return { id: READER, email: "lectora@example.invalid" };
      if (authorization === "Bearer auth.is.down") return "unavailable";
      if (authorization?.startsWith("Bearer ")) return null;
      return undefined;
    },
    unavailable: () => Response.json({ error: "unavailable" }, { status: 503 }),
  },
});
mock.module(here("../lib/auth/allowlist.ts"), { namedExports: { isEmailAllowed: async () => true } });

// Who each database call ran as: the claims `actAsReader` set, read where `withReaderDb` would settle them.
let actingAs: string | null = null;
const ranAs: string[] = [];
mock.module(here("../lib/session.ts"), {
  namedExports: {
    supabaseConfig: { url: "http://localhost:54321", publishableKey: "sb_publishable_test" },
    actAsReader: async <T>(userId: string, fn: () => Promise<T>) => {
      actingAs = userId;
      try {
        return await fn();
      } finally {
        actingAs = null;
      }
    },
    withReaderDb: async <T>(fn: (tx: unknown) => Promise<T>) => {
      if (actingAs === null) throw new Error("no reader settled");
      ranAs.push(actingAs);
      return fn({});
    },
  },
});

let saveAnswer: { status: string } = { status: "ok" };
const saves: { reader: string; word: string }[] = [];
mock.module(here("../lib/mcp/queries.ts"), {
  namedExports: {
    searchWords: async () => [],
    getWord: async () => ({ word: "x", found: false, searches: [], phrases: [] }),
    saveWord: async (_tx: unknown, reader: string, input: { word: string }) => {
      saves.push({ reader, word: input.word });
      return saveAnswer.status === "ok" ? { status: "ok", word: input.word, sentence: false } : saveAnswer;
    },
  },
});

async function call(authorization: string | null, method: string, params?: unknown) {
  const { POST } = await import("../app/mcp/route");
  const response = await POST(
    new Request("http://localhost/mcp", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...(authorization ? { authorization } : {}) },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, ...(params ? { params } : {}) }),
    }),
  );
  const raw = await response.text();
  const frame = raw.startsWith("{") ? raw : (raw.split("\n").find((line) => line.startsWith("data:")) ?? "").slice(5);
  return { status: response.status, cache: response.headers.get("cache-control"), body: frame ? JSON.parse(frame) : null };
}

test("no token and a token that opens nothing answer 401; Auth down answers 503", async () => {
  assert.equal((await call(null, "tools/list")).status, 401);
  assert.equal((await call("Bearer someone.else.token", "tools/list")).status, 401);
  assert.equal((await call("Bearer auth.is.down", "tools/list")).status, 503);
  assert.deepEqual(saves, []);
});

test("a reader's token lists the three tools, the two reads marked read-only, and nothing is cached", async () => {
  const listed = await call("Bearer reader.token.ok", "tools/list");
  assert.equal(listed.status, 200);
  assert.equal(listed.cache, "no-store");
  const hints = (listed.body.result.tools as { name: string; annotations?: { readOnlyHint?: boolean } }[])
    .map((tool) => [tool.name, tool.annotations?.readOnlyHint === true])
    .sort();
  assert.deepEqual(hints, [["get_word", true], ["save_word", false], ["search_words", true]]);
});

test("save_word writes as the token's reader, whatever the arguments carry, and a full day says so as an error", async () => {
  saves.length = 0;
  ranAs.length = 0;
  saveAnswer = { status: "ok" };
  const saved = await call("Bearer reader.token.ok", "tools/call", {
    name: "save_word",
    arguments: { word: "grudge", translations: ["rencor"], readerId: OTHER, userId: OTHER },
  });
  assert.equal(saved.status, 200);
  assert.notEqual(saved.body.result.isError, true);
  assert.deepEqual(saves, [{ reader: READER, word: "grudge" }]);
  assert.deepEqual(ranAs, [READER]);

  saveAnswer = { status: "quota" };
  const full = await call("Bearer reader.token.ok", "tools/call", { name: "save_word", arguments: { word: "grudge", translations: ["rencor"] } });
  assert.equal(full.body.result.isError, true);
  assert.match(full.body.result.content[0].text, /tope/);
});

test("a save with a sentence but no translation never reaches the database", async () => {
  saves.length = 0;
  const refused = await call("Bearer reader.token.ok", "tools/call", {
    name: "save_word",
    arguments: { word: "grudge", translations: ["rencor"], sentence: "He held a grudge." },
  });
  // The SDK refuses arguments its schema rejects as an error result, before the tool runs.
  assert.equal(refused.body?.result?.isError, true, JSON.stringify(refused.body));
  assert.deepEqual(saves, []);
});
