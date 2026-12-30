// Every recorded note is played, and exported, as an eighth note.
// Beats are quarter notes, so an eighth note is half a beat.
export const BEATS_PER_NOTE = 0.5;

export const secondsPerBeat = (bpm) => 60 / bpm;

export const secondsPerNote = (bpm) => secondsPerBeat(bpm) * BEATS_PER_NOTE;
