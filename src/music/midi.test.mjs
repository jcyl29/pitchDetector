import assert from "node:assert/strict";
import { test } from "node:test";
import { encodeMidi, variableLength } from "./midi.mjs";

// Minimal reader for the single-track files encodeMidi produces.
function parse(bytes) {
  const text = (start, length) => String.fromCharCode(...bytes.slice(start, start + length));
  const u16 = (at) => (bytes[at] << 8) | bytes[at + 1];
  const u32 = (at) => ((u16(at) << 16) | u16(at + 2)) >>> 0;

  const header = {
    id: text(0, 4),
    length: u32(4),
    format: u16(8),
    tracks: u16(10),
    division: u16(12),
  };
  const trackId = text(14, 4);
  const trackLength = u32(18);
  const events = [];
  let tick = 0;
  for (let at = 22; at < 22 + trackLength;) {
    let delta = 0;
    while (bytes[at] & 0x80) delta = (delta << 7) | (bytes[at++] & 0x7f);
    delta = (delta << 7) | bytes[at++];
    tick += delta;
    const status = bytes[at++];
    if (status === 0xff) {
      const type = bytes[at++];
      const length = bytes[at++];
      events.push({ tick, meta: type, data: [...bytes.slice(at, at + length)] });
      at += length;
    } else if (status === 0xc0) {
      events.push({ tick, program: bytes[at++] });
    } else {
      events.push({ tick, status, key: bytes[at], velocity: bytes[at + 1] });
      at += 2;
    }
  }
  return { header, trackId, trackLength, events, totalLength: 22 + trackLength };
}

const noteEvents = (events) => events.filter((event) => event.status !== undefined);

test("variable-length quantities match the MIDI spec examples", () => {
  assert.deepEqual(variableLength(0), [0x00]);
  assert.deepEqual(variableLength(0x40), [0x40]);
  assert.deepEqual(variableLength(0x7f), [0x7f]);
  assert.deepEqual(variableLength(0x80), [0x81, 0x00]);
  assert.deepEqual(variableLength(0x2000), [0xc0, 0x00]);
  assert.deepEqual(variableLength(0x3fff), [0xff, 0x7f]);
  assert.deepEqual(variableLength(240), [0x81, 0x70]);
});

test("writes a valid format 0 header and a track whose length matches the file", () => {
  const bytes = encodeMidi([{ midi: 60 }], { bpm: 80 });
  const { header, trackId, totalLength } = parse(bytes);
  assert.deepEqual(header, { id: "MThd", length: 6, format: 0, tracks: 1, division: 480 });
  assert.equal(trackId, "MTrk");
  assert.equal(totalLength, bytes.length);
});

test("stores the tempo as microseconds per quarter note", () => {
  const tempo = (bpm) => {
    const { events } = parse(encodeMidi([], { bpm }));
    const [a, b, c] = events.find((event) => event.meta === 0x51).data;
    return (a << 16) | (b << 8) | c;
  };
  assert.equal(tempo(80), 750000);
  assert.equal(tempo(120), 500000);
  assert.equal(tempo(60), 1000000);
});

test("each note is an eighth note (240 ticks) and notes follow back to back", () => {
  const { events } = parse(encodeMidi([{ midi: 60 }, { midi: 62 }, { midi: 64 }], { bpm: 80 }));
  assert.deepEqual(
    noteEvents(events).map(({ tick, status, key }) => [tick, status, key]),
    [
      [0, 0x90, 60],
      [240, 0x80, 60],
      [240, 0x90, 62],
      [480, 0x80, 62],
      [480, 0x90, 64],
      [720, 0x80, 64],
    ],
  );
  assert.ok(
    noteEvents(events)
      .filter((e) => e.status === 0x90)
      .every((e) => e.velocity > 0),
  );
});

test("a repeated pitch is released before it is struck again", () => {
  const { events } = parse(encodeMidi([{ midi: 60 }, { midi: 60 }], { bpm: 80 }));
  assert.deepEqual(
    noteEvents(events).map(({ status }) => status),
    [0x90, 0x80, 0x90, 0x80],
  );
});

test("ends with the end-of-track marker and handles no notes", () => {
  const { events } = parse(encodeMidi([], { bpm: 80 }));
  assert.equal(noteEvents(events).length, 0);
  assert.equal(events.at(-1).meta, 0x2f);
});

test("clamps out-of-range notes to valid MIDI keys", () => {
  const { events } = parse(encodeMidi([{ midi: 200 }, { midi: -5 }], { bpm: 80 }));
  assert.deepEqual(
    noteEvents(events)
      .filter((e) => e.status === 0x90)
      .map((e) => e.key),
    [127, 0],
  );
});
