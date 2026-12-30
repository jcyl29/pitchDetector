import assert from "node:assert/strict";
import { test } from "node:test";
import { BEATS_PER_NOTE, secondsPerBeat, secondsPerNote } from "./timing.mjs";

test("notes are eighth notes", () => {
  assert.equal(BEATS_PER_NOTE, 0.5);
});

test("at 80 BPM a beat is 0.75 s and an eighth note is 0.375 s", () => {
  assert.equal(secondsPerBeat(80), 0.75);
  assert.equal(secondsPerNote(80), 0.375);
});
