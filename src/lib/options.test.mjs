import assert from "node:assert/strict";
import { test } from "node:test";
import { pickFiniteNumbers } from "./options.mjs";

test("keeps only listed keys with finite numeric values", () => {
  const source = { a: 1, b: "2", c: NaN, d: Infinity, e: 0, extra: 9 };
  assert.deepEqual(pickFiniteNumbers(source, ["a", "b", "c", "d", "e", "missing"]), { a: 1, e: 0 });
});

test("tolerates a missing source", () => {
  assert.deepEqual(pickFiniteNumbers(null, ["a"]), {});
  assert.deepEqual(pickFiniteNumbers(undefined, ["a"]), {});
});
