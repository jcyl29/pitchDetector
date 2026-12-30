import assert from "node:assert/strict";
import { test } from "node:test";
import { scrubbedValue } from "./scrub.mjs";

const hold = { min: 50, max: 1000, step: 10 };
const tolerance = { min: 0.1, max: 1, step: 0.05 };

test("dragging up raises the value by one step per 6 pixels, down lowers it", () => {
  assert.equal(scrubbedValue({ start: 200, pixels: 6, ...hold }), 210);
  assert.equal(scrubbedValue({ start: 200, pixels: 30, ...hold }), 250);
  assert.equal(scrubbedValue({ start: 200, pixels: -12, ...hold }), 180);
  assert.equal(scrubbedValue({ start: 200, pixels: 2, ...hold }), 200);
});

test("never leaves the min–max range", () => {
  assert.equal(scrubbedValue({ start: 990, pixels: 600, ...hold }), 1000);
  assert.equal(scrubbedValue({ start: 60, pixels: -600, ...hold }), 50);
});

test("decimal steps carry no floating-point noise", () => {
  assert.equal(scrubbedValue({ start: 0.35, pixels: 6, ...tolerance }), 0.4);
  assert.equal(scrubbedValue({ start: 0.35, pixels: 12, ...tolerance }), 0.45);
  assert.equal(scrubbedValue({ start: 0.35, pixels: -6, ...tolerance }), 0.3);
  const clarity = { min: 0.5, max: 0.99, step: 0.01 };
  assert.equal(scrubbedValue({ start: 0.85, pixels: 18, ...clarity }), 0.88);
  const tiny = { min: 0.001, max: 0.1, step: 0.001 };
  assert.equal(scrubbedValue({ start: 0.009, pixels: 6, ...tiny }), 0.01);
});

test("holding Shift is four times finer", () => {
  assert.equal(scrubbedValue({ start: 200, pixels: 24, fine: true, ...hold }), 210);
  assert.equal(scrubbedValue({ start: 200, pixels: 24, ...hold }), 240);
});

test("a typed value off the step grid snaps onto it", () => {
  assert.equal(scrubbedValue({ start: 203, pixels: 0, ...hold }), 200);
  assert.equal(scrubbedValue({ start: 205, pixels: 6, ...hold }), 220);
});

test("stops at the last value on the grid when max is not on it", () => {
  assert.equal(scrubbedValue({ start: 6, pixels: 600, min: 0, max: 10, step: 3 }), 9);
});
