import assert from "node:assert/strict";
import { test } from "node:test";
import { PitchDetector } from "./pitch-detector.mjs";

const SAMPLE_RATE = 44100;
const BUFFER_SIZE = 2048;

function sine(frequency, amplitude = 0.3) {
  return Float32Array.from(
    { length: BUFFER_SIZE },
    (_, i) => amplitude * Math.sin((2 * Math.PI * frequency * i) / SAMPLE_RATE),
  );
}

test("detects the frequency of a sine wave", () => {
  const detector = new PitchDetector();
  for (const frequency of [110, 220, 261.63, 440, 880]) {
    const pitch = detector.detect(sine(frequency), SAMPLE_RATE);
    assert.ok(pitch, `${frequency} Hz should be detected`);
    assert.ok(Math.abs(pitch.frequency - frequency) < 1, `${frequency} Hz, got ${pitch.frequency}`);
    assert.ok(pitch.clarity > 0.95);
  }
});

test("a harmonic-rich tone is still reported at its fundamental", () => {
  const samples = sine(196, 0.2).map(
    (value, i) => value + 0.1 * Math.sin((2 * Math.PI * 392 * i) / SAMPLE_RATE),
  );
  const pitch = new PitchDetector().detect(samples, SAMPLE_RATE);
  assert.ok(Math.abs(pitch.frequency - 196) < 1);
});

test("silence is ignored", () => {
  assert.equal(new PitchDetector().detect(new Float32Array(BUFFER_SIZE), SAMPLE_RATE), null);
  assert.equal(new PitchDetector().detect(sine(220, 0.005), SAMPLE_RATE), null);
});

test("the silence level can be changed on a live detector", () => {
  const detector = new PitchDetector();
  const quiet = sine(220, 0.02);
  assert.ok(detector.detect(quiet, SAMPLE_RATE));
  detector.configure({ silenceRms: 0.05 });
  assert.equal(detector.detect(quiet, SAMPLE_RATE), null);
});

test("reports the rms of the buffer", () => {
  const pitch = new PitchDetector().detect(sine(220, 0.3), SAMPLE_RATE);
  assert.ok(Math.abs(pitch.rms - 0.3 / Math.SQRT2) < 0.01);
});
