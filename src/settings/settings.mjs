import { pickFiniteNumbers } from "../lib/options.mjs";

// Every tunable value lives here. The Settings panel in the page is generated from this list.
export const SETTINGS = [
  {
    key: "noteCount",
    label: "Notes to record",
    min: 1,
    max: 32,
    step: 1,
    value: 8,
    hint: "Number of slots. Changing it resets the recording.",
  },
  {
    key: "bpm",
    label: "Playback tempo",
    unit: "BPM",
    min: 30,
    max: 240,
    step: 1,
    value: 80,
    hint: "Speed of playback. Each recorded note plays as an eighth note.",
  },
  {
    key: "holdMs",
    label: "Hold time",
    unit: "ms",
    min: 50,
    max: 1000,
    step: 10,
    value: 200,
    hint: "How long the pitch must stay steady before a note is recorded. Shorter catches shorter notes but accepts more wobble.",
  },
  {
    key: "toleranceSemitones",
    advanced: true,
    label: "Steadiness tolerance",
    unit: "semitones",
    min: 0.1,
    max: 1,
    step: 0.05,
    value: 0.35,
    hint: "How far the pitch may drift from its median during the hold time and still count as steady.",
  },
  {
    key: "gapMs",
    advanced: true,
    label: "Gap to release",
    unit: "ms",
    min: 40,
    max: 500,
    step: 10,
    value: 120,
    hint: "Silence this long releases the note so the same pitch can be recorded again.",
  },
  {
    key: "silenceRms",
    advanced: true,
    label: "Silence level",
    min: 0.001,
    max: 0.1,
    step: 0.001,
    value: 0.01,
    hint: "Input quieter than this (RMS) is ignored.",
  },
  {
    key: "minClarity",
    advanced: true,
    label: "Minimum clarity",
    min: 0.5,
    max: 0.99,
    step: 0.01,
    value: 0.85,
    hint: "Frames less periodic than this are treated as unvoiced (breath, noise).",
  },
  {
    key: "dipRatio",
    advanced: true,
    label: "Volume dip",
    min: 0.1,
    max: 0.9,
    step: 0.05,
    value: 0.5,
    hint: "Volume must fall below this fraction of its recent peak to count as a repeat (mm-mm).",
  },
  {
    key: "reattackRatio",
    advanced: true,
    label: "Volume re-attack",
    unit: "×",
    min: 1.1,
    max: 4,
    step: 0.1,
    value: 1.5,
    hint: "After a dip, volume must rise by this factor to re-arm the same note.",
  },
  {
    key: "newNoteSemitones",
    advanced: true,
    label: "New note distance",
    unit: "semitones",
    min: 0.5,
    max: 2,
    step: 0.1,
    value: 0.7,
    hint: "A steady pitch this far from the held note is recorded without needing a pause.",
  },
  {
    key: "peakDecayMs",
    advanced: true,
    label: "Peak memory",
    unit: "ms",
    min: 200,
    max: 5000,
    step: 100,
    value: 1500,
    hint: "How quickly the remembered volume peak fades. Used for dip detection.",
  },
  {
    key: "threshold",
    advanced: true,
    label: "YIN threshold",
    min: 0.02,
    max: 0.4,
    step: 0.01,
    value: 0.12,
    hint: "Pitch detector strictness. Lower is stricter (fewer octave errors, more dropouts).",
  },
  {
    key: "editOctaves",
    advanced: true,
    label: "Edit range",
    unit: "octaves each way",
    min: 1,
    max: 3,
    step: 1,
    value: 1,
    hint: "When editing a recorded note, the menu offers this many octaves above and below it.",
  },
];

export const DEFAULT_SETTINGS = Object.fromEntries(SETTINGS.map(({ key, value }) => [key, value]));

const STORAGE_KEY = "pitchDetector.settings";

export function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return { ...DEFAULT_SETTINGS, ...pickFiniteNumbers(saved, Object.keys(DEFAULT_SETTINGS)) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Storage can be unavailable; settings then last for this page load only.
  }
}
