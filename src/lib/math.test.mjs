import assert from "node:assert/strict";
import { test } from "node:test";
import { clamp, median, parabolicInterpolation, rootMeanSquare } from "./math.mjs";

test("clamp keeps a value within bounds", () => {
  assert.equal(clamp(5, 0, 3), 3);
  assert.equal(clamp(-1, 0, 3), 0);
  assert.equal(clamp(2, 0, 3), 2);
});

test("median handles odd, even and unsorted input without mutating it", () => {
  const values = [5, 1, 3];
  assert.equal(median(values), 3);
  assert.deepEqual(values, [5, 1, 3]);
  assert.equal(median([4, 1, 3, 2]), 2.5);
});

test("rootMeanSquare of a constant and of a full-scale square wave", () => {
  assert.equal(rootMeanSquare(new Float32Array([0.5, 0.5, 0.5])), 0.5);
  assert.equal(rootMeanSquare(new Float32Array([1, -1, 1, -1])), 1);
});

test("parabolicInterpolation finds the true minimum between samples", () => {
  // y = (x - 1.25)^2 sampled at 0, 1, 2
  const values = [1.5625, 0.0625, 0.5625];
  assert.ok(Math.abs(parabolicInterpolation(values, 1) - 1.25) < 1e-9);
  assert.equal(parabolicInterpolation([1, 1, 1], 1), 1);
});
