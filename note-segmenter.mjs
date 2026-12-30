import { DEFAULT_SETTINGS } from "./settings.mjs";

const SEGMENTER_KEYS = [
  "holdMs",
  "toleranceSemitones",
  "minClarity",
  "gapMs",
  "dipRatio",
  "reattackRatio",
  "newNoteSemitones",
  "peakDecayMs",
];

const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

/**
 * Turns a noisy per-frame pitch stream into discrete notes.
 *
 * A note is recorded once the pitch has stayed within `toleranceSemitones` of
 * its own median for `holdMs` (so the wobble at the start of a hum is ignored).
 * After recording, the segmenter will not record again until the note is
 * "released", which happens when:
 *   - the voice goes silent/unvoiced for `gapMs`        (hum ... hum)
 *   - the volume dips below `dipRatio` of its recent peak and then rises
 *     again by `reattackRatio`                            (mm-mm-mm, no pause)
 *   - the pitch settles on a different note (>= `newNoteSemitones` away)
 */
export class NoteSegmenter {
  #options;

  #window = [];
  #unvoicedSince = null;
  #lastTime = null;
  #lockedMidi = null;
  #armed = true;
  #peakRms = 0;
  #dipMin = null;
  #status = { state: "idle", progress: 0, note: null };

  constructor(options = {}) {
    this.#options = { ...DEFAULT_SETTINGS };
    this.configure(options);
  }

  /** Applies any recognised options; takes effect from the next frame. */
  configure(options) {
    for (const key of SEGMENTER_KEYS) {
      if (Number.isFinite(options[key])) this.#options[key] = options[key];
    }
  }

  /**
   * @param {{time: number, midi: number | null, clarity?: number, rms?: number}} frame
   *   time in ms; midi is fractional (69 = A4), null when no pitch was found.
   * @returns {{state: "idle" | "settling" | "held", progress: number, note: null | {midi: number, cents: number}}}
   *   progress is 0..1 toward recording; note is set only on the frame it is recorded.
   */
  update({ time, midi, clarity = 1, rms = 0 }) {
    const voiced = midi !== null && clarity >= this.#options.minClarity;
    const result = voiced ? this.#onVoiced(time, midi, rms) : this.#onUnvoiced(time);
    this.#lastTime = time;
    this.#status = { ...result, note: null };
    return result;
  }

  #onUnvoiced(time) {
    this.#unvoicedSince ??= time;
    if (time - this.#unvoicedSince >= this.#options.gapMs) {
      this.#window = [];
      this.#armed = true;
      this.#dipMin = null;
      return { state: "idle", progress: 0, note: null };
    }
    // Brief dropout inside a hum: keep the previous state.
    return { ...this.#status, note: null };
  }

  #onVoiced(time, midi, rms) {
    this.#unvoicedSince = null;
    this.#trackVolume(time, rms);

    this.#window.push({ time, midi });
    while (this.#window[0].time < time - this.#options.holdMs) this.#window.shift();

    const center = median(this.#window.map((frame) => frame.midi));
    const isSteady = this.#window.every(
      (frame) => Math.abs(frame.midi - center) <= this.#options.toleranceSemitones,
    );
    const span = time - this.#window[0].time;
    const needed = this.#options.holdMs * 0.85;
    const progress = isSteady ? Math.min(1, span / needed) : 0;

    const isNew =
      this.#armed || Math.abs(center - this.#lockedMidi) >= this.#options.newNoteSemitones;
    if (isSteady && span >= needed && this.#window.length >= 4 && isNew) {
      this.#armed = false;
      this.#lockedMidi = center;
      this.#peakRms = rms;
      this.#dipMin = null;
      const rounded = Math.round(center);
      return {
        state: "held",
        progress: 1,
        note: { midi: rounded, cents: Math.round((center - rounded) * 100) },
      };
    }

    if (!this.#armed) return { state: "held", progress: 1, note: null };
    return { state: "settling", progress, note: null };
  }

  // Detects "mm-mm" style re-articulation of a note without a silent gap.
  #trackVolume(time, rms) {
    if (this.#armed) return;
    const elapsed = this.#lastTime === null ? 0 : time - this.#lastTime;
    this.#peakRms = Math.max(rms, this.#peakRms * Math.exp(-elapsed / this.#options.peakDecayMs));

    if (this.#dipMin === null) {
      if (rms < this.#options.dipRatio * this.#peakRms) this.#dipMin = rms;
      return;
    }
    this.#dipMin = Math.min(this.#dipMin, rms);
    if (rms > this.#dipMin * this.#options.reattackRatio) {
      this.#armed = true;
      this.#window = [];
      this.#dipMin = null;
      this.#peakRms = rms;
    }
  }
}
