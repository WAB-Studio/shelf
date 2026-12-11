import assert from "node:assert/strict";
import { runInNewContext } from "node:vm";
import { test } from "node:test";

import { themeScript } from "./theme";

// The class the boot script leaves on <html> for what storage holds and whether the system is light; `null` throws.
function classOf(stored: string | null, systemLight: boolean | null): string[] {
  const classes = new Set<string>();
  const fail = () => {
    throw new Error("unavailable");
  };
  runInNewContext(themeScript, {
    document: { documentElement: { classList: { toggle: (name: string, on: boolean) => (on ? classes.add(name) : classes.delete(name)) } } },
    localStorage: { getItem: () => (stored === "throws" ? fail() : stored) },
    matchMedia: () => (systemLight === null ? fail() : { matches: systemLight, addEventListener: () => {} }),
    addEventListener: () => {},
  });
  return [...classes];
}

test("a chosen theme wins over the system's, and the system's decides otherwise", () => {
  assert.deepEqual(classOf("light", false), ["light"]);
  assert.deepEqual(classOf("dark", true), ["dark"]);
  assert.deepEqual(classOf("system", true), ["light"]);
  assert.deepEqual(classOf(null, false), ["dark"]);
  assert.deepEqual(classOf("blue", true), ["light"]);
  assert.deepEqual(classOf("throws", true), ["light"]);
  assert.deepEqual(classOf("light", null), ["light"]);
  assert.deepEqual(classOf(null, null), ["dark"]);
});
