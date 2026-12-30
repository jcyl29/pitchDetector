import assert from "node:assert/strict";
import { test } from "node:test";
import {
  describeNote,
  formatMidi,
  frequencyToMidi,
  midiRange,
  midiToFrequency,
  noteName,
} from "./notes.mjs";

test("A4 is 440 Hz and MIDI 69, in both directions", () => {
  assert.equal(frequencyToMidi(440), 69);
  assert.equal(midiToFrequency(69), 440);
});

test("converts MIDI numbers to frequencies", () => {
  assert.ok(Math.abs(midiToFrequency(60) - 261.6256) < 0.001);
  assert.ok(Math.abs(midiToFrequency(57) - 220) < 1e-9);
});

test("frequency and MIDI conversions round-trip", () => {
  for (const midi of [24, 48, 60, 72, 96]) {
    assert.ok(Math.abs(frequencyToMidi(midiToFrequency(midi)) - midi) < 1e-9);
  }
});

test("names notes by scientific pitch", () => {
  assert.deepEqual(noteName(60), { name: "C", octave: 4 });
  assert.deepEqual(noteName(61), { name: "C♯", octave: 4 });
  assert.deepEqual(noteName(0), { name: "C", octave: -1 });
  assert.equal(formatMidi(69), "A4");
  assert.equal(formatMidi(57), "A3");
});

test("describeNote reports the nearest note and cents off", () => {
  assert.deepEqual(describeNote(440), { name: "A", octave: 4, cents: 0 });
  const sharp = describeNote(440 * 2 ** (20 / 1200));
  assert.deepEqual([sharp.name, sharp.octave, sharp.cents], ["A", 4, 20]);
  assert.equal(describeNote(440 * 2 ** (-30 / 1200)).cents, -30);
});

test("midiRange spans the requested octaves around a note", () => {
  const range = midiRange(60, 1);
  assert.equal(range.length, 25);
  assert.deepEqual([range[0], range.at(-1)], [48, 72]);
  assert.equal(midiRange(60, 2).length, 49);
});

test("midiRange stays within the valid MIDI range", () => {
  assert.deepEqual([midiRange(5, 1)[0], midiRange(5, 1).at(-1)], [0, 17]);
  assert.deepEqual([midiRange(125, 1)[0], midiRange(125, 1).at(-1)], [113, 127]);
});
