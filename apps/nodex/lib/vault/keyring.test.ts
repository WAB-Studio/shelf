import assert from "node:assert/strict";
import { mock, test } from "node:test";

import { createVault } from "./crypto";
import { currentKey, IDLE_MS, isUnlocked, lock, subscribe, unlockWith } from "./keyring";

test("the key is held in memory, locks after ten idle minutes and on lock()", async () => {
  const { key } = await createVault("una frase larga y secreta");
  mock.timers.enable({ apis: ["setTimeout"] });
  let changes = 0;
  const stop = subscribe(() => (changes += 1));
  try {
    unlockWith(key);
    assert.equal(isUnlocked(), true);
    mock.timers.tick(IDLE_MS - 1000);
    assert.equal(currentKey(), key, "using it keeps it");
    mock.timers.tick(IDLE_MS - 1000);
    assert.equal(isUnlocked(), true, "the use pushed the lock out");
    mock.timers.tick(1000);
    assert.equal(isUnlocked(), false);
    assert.equal(currentKey(), null);

    unlockWith(key);
    lock();
    assert.equal(isUnlocked(), false);
    assert.equal(changes, 4);
  } finally {
    stop();
    mock.timers.reset();
  }
});
