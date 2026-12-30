export const CONCERT_A = 440;
export const SEMITONES_PER_OCTAVE = 12;
export const NOTE_NAMES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];

const A4_MIDI = 69;
const MIDI_MIN = 0;
const MIDI_MAX = 127;

/** Fractional MIDI number (69 = A4) for a frequency in Hz. */
export const frequencyToMidi = (frequency) =>
  A4_MIDI + SEMITONES_PER_OCTAVE * Math.log2(frequency / CONCERT_A);

export const midiToFrequency = (midi) => CONCERT_A * 2 ** ((midi - A4_MIDI) / SEMITONES_PER_OCTAVE);

/** Name and scientific-pitch octave for a whole MIDI number (60 = C4). */
export function noteName(midi) {
  return {
    name: NOTE_NAMES[((midi % SEMITONES_PER_OCTAVE) + SEMITONES_PER_OCTAVE) % SEMITONES_PER_OCTAVE],
    octave: Math.floor(midi / SEMITONES_PER_OCTAVE) - 1,
  };
}

export function formatMidi(midi) {
  const { name, octave } = noteName(midi);
  return `${name}${octave}`;
}

/** Nearest note for a frequency, with how many cents sharp (+) or flat (-) it is. */
export function describeNote(frequency) {
  const exactMidi = frequencyToMidi(frequency);
  const midi = Math.round(exactMidi);
  return { ...noteName(midi), cents: Math.round((exactMidi - midi) * 100) };
}

/** Every whole MIDI number within `octaves` octaves of `center`, kept inside 0–127. */
export function midiRange(center, octaves) {
  const reach = octaves * SEMITONES_PER_OCTAVE;
  const low = Math.max(MIDI_MIN, center - reach);
  const high = Math.min(MIDI_MAX, center + reach);
  return Array.from({ length: high - low + 1 }, (_, index) => low + index);
}
