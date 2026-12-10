import assert from "node:assert/strict";
import { test } from "node:test";

import { untrackedOf, withBlocks, type Block } from "./blocks";

const block = (kind: Block["kind"], seconds: number, tracked: number): Block => ({ id: kind, day: "2026-10-27", kind, title: "x", startedAt: new Date(), seconds, tracked, project: null });

test("a block's tracked time is relabelled, not added: the day grows by the rest alone, in the block's class (RT-38)", () => {
  // 40 min of Zoom already counted under «Reuniones y trabajo»; the hour-long meeting adds the 20 it never saw.
  const blocks = [block("meeting", 3600, 2400), block("study", 1800, 1800)];
  assert.equal(untrackedOf(blocks), 1200);
  assert.deepEqual(withBlocks([{ kind: "code", seconds: 7200 }, { kind: "work", seconds: 2400 }, { kind: "study", seconds: 1800 }], blocks), [
    { kind: "code", seconds: 7200 },
    { kind: "work", seconds: 3600 },
    { kind: "study", seconds: 1800 },
  ]);
  assert.deepEqual(withBlocks([], [block("study", 600, 0)]), [{ kind: "study", seconds: 600 }]);
});
