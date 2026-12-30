const CONCERT_A = 440;
// An eighth note is half a quarter-note beat.
const BEATS_PER_NOTE = 0.5;

const ATTACK_SECONDS = 0.005;
const RELEASE_SECONDS = 0.25;
const PEAK_GAIN = 0.35;
// ratio: multiple of the fundamental; decaySeconds: time constant of the fade.
const PARTIALS = [
  { ratio: 1, amplitude: 1, decaySeconds: 0.5 },
  { ratio: 2, amplitude: 0.5, decaySeconds: 0.35 },
  { ratio: 3, amplitude: 0.28, decaySeconds: 0.25 },
  { ratio: 4, amplitude: 0.15, decaySeconds: 0.18 },
  { ratio: 5, amplitude: 0.08, decaySeconds: 0.12 },
  { ratio: 6, amplitude: 0.04, decaySeconds: 0.08 },
];
const TOTAL_AMPLITUDE = PARTIALS.reduce((sum, { amplitude }) => sum + amplitude, 0);

export const midiToFrequency = (midi) => CONCERT_A * 2 ** ((midi - 69) / 12);

/** Lays notes out back to back; times are in seconds from the start of playback. */
export function scheduleNotes(notes, bpm) {
  const duration = (60 / bpm) * BEATS_PER_NOTE;
  return notes.map(({ midi }, index) => ({
    midi,
    frequency: midiToFrequency(midi),
    start: index * duration,
    duration,
  }));
}

export class NotePlayer {
  #context = null;
  #timers = [];
  #onEnd = null;

  get isPlaying() {
    return this.#context !== null;
  }

  /**
   * @param {{midi: number}[]} notes
   * @param {{bpm: number, onNote?: (index: number) => void, onEnd?: () => void}} options
   */
  play(notes, { bpm, onNote = () => {}, onEnd = () => {} }) {
    this.stop();
    if (notes.length === 0) return;

    this.#context = new AudioContext();
    this.#onEnd = onEnd;
    const origin = this.#context.currentTime + 0.05;
    const schedule = scheduleNotes(notes, bpm);

    schedule.forEach(({ frequency, start, duration }, index) => {
      this.#scheduleTone(frequency, origin + start, duration);
      this.#timers.push(setTimeout(() => onNote(index), (start + 0.05) * 1000));
    });

    const total = schedule.at(-1).start + schedule.at(-1).duration;
    this.#timers.push(setTimeout(() => this.stop(), (total + RELEASE_SECONDS + 0.1) * 1000));
  }

  stop() {
    if (!this.#context) return;
    this.#timers.forEach(clearTimeout);
    this.#timers = [];
    const context = this.#context;
    const onEnd = this.#onEnd;
    this.#context = this.#onEnd = null;
    context.close();
    onEnd?.();
  }

  // Additive piano-like tone: a hammer-struck attack, then each harmonic dies away at its own rate.
  #scheduleTone(frequency, start, duration) {
    const context = this.#context;
    const end = start + duration;
    const stopAt = end + RELEASE_SECONDS;

    // Notes ring a little past their slot, like a held-down key, and are damped quickly after that.
    const master = new GainNode(context, { gain: PEAK_GAIN });
    master.gain.setValueAtTime(PEAK_GAIN, end);
    master.gain.linearRampToValueAtTime(0, stopAt);
    master.connect(context.destination);

    for (const { ratio, amplitude, decaySeconds } of PARTIALS) {
      const oscillator = new OscillatorNode(context, {
        type: "sine",
        // Real strings are slightly stretched, so upper partials sit a touch sharp.
        frequency: frequency * ratio * (1 + 0.0004 * ratio * ratio),
      });
      const gain = new GainNode(context, { gain: 0 });
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(amplitude / TOTAL_AMPLITUDE, start + ATTACK_SECONDS);
      gain.gain.setTargetAtTime(0, start + ATTACK_SECONDS, decaySeconds);
      oscillator.connect(gain).connect(master);
      oscillator.start(start);
      oscillator.stop(stopAt);
    }
  }
}
