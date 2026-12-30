import assert from "node:assert/strict";
import { test } from "node:test";
import { scheduleNotes } from "./note-player.mjs";

test("at 80 BPM each eighth note lasts 0.375 seconds, back to back", () => {
  const schedule = scheduleNotes([{ midi: 60 }, { midi: 60 }, { midi: 64 }], 80);
  assert.deepEqual(
    schedule.map(({ start, duration }) => [start, duration]),
    [
      [0, 0.375],
      [0.375, 0.375],
      [0.75, 0.375],
    ],
  );
  assert.deepEqual(
    schedule.map(({ midi }) => midi),
    [60, 60, 64],
  );
});

test("a faster tempo shortens the notes", () => {
  assert.equal(scheduleNotes([{ midi: 60 }], 120)[0].duration, 0.25);
});
