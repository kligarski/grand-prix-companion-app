import assert from "node:assert/strict";
import { it } from "node:test";

import { formatDelay } from "./formatDelay.ts";

it("shows seconds under a minute and minutes from there", () => {
  assert.deepEqual([0, 8, 59, 60, 65, 900, 1800].map(formatDelay), ["0 s", "8 s", "59 s", "1:00", "1:05", "15:00", "30:00"]);
});
