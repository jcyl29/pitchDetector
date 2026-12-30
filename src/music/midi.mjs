import { clamp } from "../lib/math.mjs";
import { BEATS_PER_NOTE } from "./timing.mjs";

const TICKS_PER_BEAT = 480;
const VELOCITY = 80;
const MICROSECONDS_PER_MINUTE = 60_000_000;

const ascii = (text) => [...text].map((character) => character.charCodeAt(0));
const uint32 = (value) => [value >>> 24, (value >>> 16) & 255, (value >>> 8) & 255, value & 255];
const uint16 = (value) => [value >> 8, value & 255];

/** MIDI variable-length quantity: 7 bits per byte, high bit set on all but the last. */
export function variableLength(value) {
  const bytes = [value & 0x7f];
  for (let rest = value >>> 7; rest > 0; rest >>>= 7) bytes.unshift((rest & 0x7f) | 0x80);
  return bytes;
}

/**
 * Encodes notes as a Standard MIDI File (format 0, one track, piano on channel 1).
 * Notes play back to back, each lasting one eighth note at the given tempo.
 *
 * @param {{midi: number}[]} notes
 * @param {{bpm: number}} options
 * @returns {Uint8Array}
 */
export function encodeMidi(notes, { bpm }) {
  const ticksPerNote = Math.round(TICKS_PER_BEAT * BEATS_PER_NOTE);
  const microsecondsPerBeat = Math.round(MICROSECONDS_PER_MINUTE / bpm);

  const events = [
    // Tempo, then 4/4 time so editors lay out bars sensibly.
    [0, 0xff, 0x51, 0x03, ...uint32(microsecondsPerBeat).slice(1)],
    [0, 0xff, 0x58, 0x04, 4, 2, 24, 8],
    [0, 0xc0, 0], // program 0: acoustic grand piano
  ];
  for (const { midi } of notes) {
    const key = clamp(Math.round(midi), 0, 127);
    // Each note ends on the tick the next one starts, so repeats re-trigger.
    events.push([0, 0x90, key, VELOCITY], [...variableLength(ticksPerNote), 0x80, key, 0]);
  }
  events.push([0, 0xff, 0x2f, 0]);

  const track = events.flat();
  return Uint8Array.from([
    ...ascii("MThd"),
    ...uint32(6),
    ...uint16(0), // format 0
    ...uint16(1), // one track
    ...uint16(TICKS_PER_BEAT),
    ...ascii("MTrk"),
    ...uint32(track.length),
    ...track,
  ]);
}
