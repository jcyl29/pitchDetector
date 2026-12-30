import assert from "node:assert/strict";
import { test } from "node:test";
import { attachScrub, scrubbedValue } from "./scrub.mjs";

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

// attachScrub drives any element through these events, so a plain EventTarget is enough here.
function press(target, props) {
  target.dispatchEvent(Object.assign(new Event("pointerdown"), props));
}
function move(target, props) {
  target.dispatchEvent(Object.assign(new Event("pointermove"), props));
}
function release(target) {
  target.dispatchEvent(new Event("pointerup"));
}

function scrubHarness(overrides = {}) {
  const target = new EventTarget();
  const written = [];
  const ended = [];
  let value = 50;
  attachScrub(target, {
    read: () => value,
    bounds: () => ({ min: 40, max: 60, step: 1 }),
    write: (next) => {
      value = next;
      written.push(next);
    },
    onEnd: (moved) => ended.push(moved),
    ...overrides,
  });
  return { target, written, ended };
}

const mouse = { pointerType: "mouse", button: 0, shiftKey: false };

test("a mouse drag writes each new value and reports the end as a drag", () => {
  const { target, written, ended } = scrubHarness();
  press(target, { ...mouse, clientY: 100 });
  move(target, { ...mouse, clientY: 94 });
  move(target, { ...mouse, clientY: 82 });
  release(target);
  assert.deepEqual(written, [51, 53]);
  assert.deepEqual(ended, [true]);
});

test("the drag is limited to the bounds given when it started", () => {
  const { target, written } = scrubHarness();
  press(target, { ...mouse, clientY: 100 });
  move(target, { ...mouse, clientY: -500 });
  move(target, { ...mouse, clientY: 700 });
  assert.deepEqual(written, [60, 40]);
});

test("a click without movement writes nothing and reports a plain click", () => {
  const { target, written, ended } = scrubHarness();
  press(target, { ...mouse, clientY: 100 });
  move(target, { ...mouse, clientY: 101 });
  release(target);
  assert.deepEqual(written, []);
  assert.deepEqual(ended, [false]);
});

test("touch and pen presses are ignored", () => {
  for (const pointerType of ["touch", "pen"]) {
    const { target, written, ended } = scrubHarness();
    press(target, { pointerType, button: 0, shiftKey: false, clientY: 100 });
    move(target, { pointerType, button: 0, shiftKey: false, clientY: 0 });
    release(target);
    assert.deepEqual([written, ended], [[], []]);
  }
});

test("only the main mouse button drags, and enabled() can veto a press", () => {
  const right = scrubHarness();
  press(right.target, { ...mouse, button: 2, clientY: 100 });
  move(right.target, { ...mouse, clientY: 0 });
  assert.deepEqual(right.written, []);

  const disabled = scrubHarness({ enabled: () => false });
  press(disabled.target, { ...mouse, clientY: 100 });
  move(disabled.target, { ...mouse, clientY: 0 });
  assert.deepEqual(disabled.written, []);
});

test("holding Shift mid-drag re-bases so the value does not jump", () => {
  const { target, written } = scrubHarness();
  press(target, { ...mouse, clientY: 100 });
  move(target, { ...mouse, clientY: 76 }); // 24 px = 4 steps
  move(target, { ...mouse, shiftKey: true, clientY: 76 }); // Shift: no change
  move(target, { ...mouse, shiftKey: true, clientY: 52 }); // 24 px fine = 1 step
  assert.deepEqual(written, [54, 55]);
});

test("mousedown is prevented only after a mouse press, so touch keeps native behaviour", () => {
  const { target } = scrubHarness();
  const mousedown = () => {
    const event = Object.assign(new Event("mousedown", { cancelable: true }), { button: 0 });
    target.dispatchEvent(event);
    return event.defaultPrevented;
  };
  press(target, { ...mouse, clientY: 0 });
  assert.equal(mousedown(), true);
  release(target);
  press(target, { pointerType: "touch", button: 0, shiftKey: false, clientY: 0 });
  assert.equal(mousedown(), false);
});
