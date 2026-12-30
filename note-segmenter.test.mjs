import assert from "node:assert/strict";
import { test } from "node:test";
import { NoteSegmenter } from "./note-segmenter.mjs";

const FRAME_MS = 16;

// Builds a frame stream from segments, then returns the recorded MIDI notes.
function run(segments) {
  const segmenter = new NoteSegmenter();
  const notes = [];
  let time = 0;
  for (const { ms, midi, rms = 0.1, rmsEnd = rms } of segments) {
    const frames = Math.round(ms / FRAME_MS);
    for (let i = 0; i < frames; i++, time += FRAME_MS) {
      const level = rms + ((rmsEnd - rms) * i) / frames;
      const jitter = midi === null ? 0 : Math.sin(i * 2.1) * 0.08;
      const result = segmenter.update({
        time,
        midi: midi === null ? null : midi + jitter,
        clarity: midi === null ? 0 : 0.95,
        rms: midi === null ? 0 : level,
      });
      if (result.note) notes.push(result.note.midi);
    }
  }
  return notes;
}

const glide = (from, to, ms) => {
  // Wobbly ramp from `from` to `to`, like the unsettled start of a hum.
  const segments = [];
  const steps = Math.round(ms / FRAME_MS);
  for (let i = 0; i < steps; i++) {
    segments.push({ ms: FRAME_MS, midi: from + ((to - from) * i) / steps + (i % 2 ? 1.2 : -1.2) });
  }
  return segments;
};

test("ignores the unsettled start of a hum and records the settled note once", () => {
  assert.deepEqual(run([...glide(57, 60, 400), { ms: 800, midi: 60 }]), [60]);
});

test("a long sustained note is recorded only once", () => {
  assert.deepEqual(run([{ ms: 3000, midi: 62 }]), [62]);
});

test("repeats separated by silence are recorded separately", () => {
  const notes = run([
    { ms: 500, midi: 60 },
    { ms: 250, midi: null },
    { ms: 500, midi: 60 },
    { ms: 250, midi: null },
    { ms: 500, midi: 60 },
  ]);
  assert.deepEqual(notes, [60, 60, 60]);
});

test("repeats with only a volume dip (no silence) are recorded separately", () => {
  const notes = run([
    { ms: 500, midi: 60, rms: 0.1 },
    { ms: 80, midi: 60, rms: 0.1, rmsEnd: 0.02 },
    { ms: 80, midi: 60, rms: 0.02, rmsEnd: 0.1 },
    { ms: 500, midi: 60, rms: 0.1 },
  ]);
  assert.deepEqual(notes, [60, 60]);
});

test("a note that fades out is not recorded twice", () => {
  assert.deepEqual(
    run([
      { ms: 500, midi: 60 },
      { ms: 800, midi: 60, rms: 0.1, rmsEnd: 0.015 },
    ]),
    [60],
  );
});

test("moving directly to a different note records it without a gap", () => {
  assert.deepEqual(
    run([
      { ms: 500, midi: 60 },
      { ms: 500, midi: 64 },
    ]),
    [60, 64],
  );
});

test("a brief dropout inside a hum does not split the note", () => {
  assert.deepEqual(
    run([
      { ms: 500, midi: 60 },
      { ms: 48, midi: null },
      { ms: 500, midi: 60 },
    ]),
    [60],
  );
});

test("notes shorter than the hold time are ignored", () => {
  assert.deepEqual(
    run([
      { ms: 120, midi: 60 },
      { ms: 300, midi: null },
    ]),
    [],
  );
});

test("holdMs can be changed on a live segmenter to catch shorter notes", () => {
  const segmenter = new NoteSegmenter();
  const frames = (ms) => Math.round(ms / FRAME_MS);
  const hum = () => {
    let recorded = 0;
    for (let i = 0, time = 0; i < frames(120); i++, time += FRAME_MS) {
      if (segmenter.update({ time, midi: 60, clarity: 0.95, rms: 0.1 }).note) recorded++;
    }
    for (let i = 0, time = 10000; i < frames(300); i++, time += FRAME_MS) {
      segmenter.update({ time, midi: null });
    }
    return recorded;
  };
  assert.equal(hum(), 0);
  segmenter.configure({ holdMs: 80 });
  assert.equal(hum(), 1);
});
