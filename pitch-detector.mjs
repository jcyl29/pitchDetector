import { NotePlayer } from "./note-player.mjs";
import { NoteSegmenter } from "./note-segmenter.mjs";
import { DEFAULT_SETTINGS, SETTINGS, loadSettings, saveSettings } from "./settings.mjs";

const NOTE_NAMES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
const CONCERT_A = 440;
const IN_TUNE_CENTS = 5;

const PHASE_MESSAGES = {
  idle: "Hum a note…",
  settling: "Hold steady…",
  held: "Recorded. Pause or re-hum for the next note.",
};

class PitchDetector {
  #threshold = DEFAULT_SETTINGS.threshold;
  #silenceRms = DEFAULT_SETTINGS.silenceRms;

  constructor(options = {}) {
    this.configure(options);
  }

  configure({ threshold, silenceRms }) {
    if (Number.isFinite(threshold)) this.#threshold = threshold;
    if (Number.isFinite(silenceRms)) this.#silenceRms = silenceRms;
  }

  detect(samples, sampleRate) {
    const rms = rootMeanSquare(samples);
    if (rms < this.#silenceRms) return null;

    const normalizedDifference = this.#normalizedDifference(samples);
    const lag = this.#firstDipBelowThreshold(normalizedDifference);
    if (lag === -1) return null;

    const refinedLag = parabolicInterpolation(normalizedDifference, lag);
    return {
      frequency: sampleRate / refinedLag,
      clarity: 1 - normalizedDifference[lag],
      rms,
    };
  }

  #normalizedDifference(samples) {
    const maxLag = samples.length >> 1;
    const difference = new Float32Array(maxLag);
    const normalized = new Float32Array(maxLag);

    for (let lag = 1; lag < maxLag; lag++) {
      let sum = 0;
      for (let i = 0; i < maxLag; i++) {
        const delta = samples[i] - samples[i + lag];
        sum += delta * delta;
      }
      difference[lag] = sum;
    }

    let runningSum = 0;
    normalized[0] = 1;
    for (let lag = 1; lag < maxLag; lag++) {
      runningSum += difference[lag];
      normalized[lag] = (difference[lag] * lag) / runningSum;
    }
    return normalized;
  }

  #firstDipBelowThreshold(normalized) {
    for (let lag = 2; lag < normalized.length - 1; lag++) {
      if (normalized[lag] >= this.#threshold) continue;
      while (normalized[lag + 1] < normalized[lag]) lag++;
      return lag;
    }
    return -1;
  }
}

function rootMeanSquare(samples) {
  const sumOfSquares = samples.reduce((sum, value) => sum + value * value, 0);
  return Math.sqrt(sumOfSquares / samples.length);
}

function parabolicInterpolation(values, index) {
  const [before, center, after] = [values[index - 1], values[index], values[index + 1]];
  const curvature = before - 2 * center + after;
  return curvature === 0 ? index : index + (before - after) / (2 * curvature);
}

function frequencyToMidi(frequency) {
  return 69 + 12 * Math.log2(frequency / CONCERT_A);
}

function formatMidi(midi) {
  return `${NOTE_NAMES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
}

function describeNote(frequency) {
  const exactMidi = frequencyToMidi(frequency);
  const midi = Math.round(exactMidi);
  return {
    name: NOTE_NAMES[((midi % 12) + 12) % 12],
    octave: Math.floor(midi / 12) - 1,
    cents: Math.round((exactMidi - midi) * 100),
  };
}

class Microphone {
  #context = null;
  #stream = null;
  #analyser = null;
  #buffer = null;

  async start() {
    this.#stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
    this.#context = new AudioContext();
    this.#analyser = new AnalyserNode(this.#context, { fftSize: 2048 });
    this.#context.createMediaStreamSource(this.#stream).connect(this.#analyser);
    this.#buffer = new Float32Array(this.#analyser.fftSize);
  }

  get sampleRate() {
    return this.#context.sampleRate;
  }

  read() {
    this.#analyser.getFloatTimeDomainData(this.#buffer);
    return this.#buffer;
  }

  async stop() {
    this.#stream?.getTracks().forEach((track) => track.stop());
    await this.#context?.close();
    this.#context = this.#stream = this.#analyser = this.#buffer = null;
  }
}

const SEMITONES_PER_OCTAVE = 12;
const DELETE = "delete";

// Offers every semitone within `octaves` octaves above and below `midi`.
function fillNoteOptions(select, midi, octaves) {
  const options = [];
  const reach = octaves * SEMITONES_PER_OCTAVE;
  for (let value = Math.max(0, midi - reach); value <= Math.min(127, midi + reach); value++) {
    options.push(new Option(formatMidi(value), value, false, value === midi));
  }
  // <hr> is a native separator inside a <select>.
  select.replaceChildren(
    ...options,
    document.createElement("hr"),
    new Option("Delete note", DELETE),
  );
}

class TunerView {
  #onNoteEdit = null;
  #onNoteDelete = null;
  #root = document.querySelector(".tuner");
  #refs = Object.fromEntries(
    [...document.querySelectorAll("[data-ref]")].map((el) => [el.dataset.ref, el]),
  );

  onToggle(handler) {
    this.#refs.toggle.addEventListener("click", handler);
  }

  onReset(handler) {
    this.#refs.reset.addEventListener("click", handler);
  }

  onPlay(handler) {
    this.#refs.play.addEventListener("click", handler);
  }

  showPlayback(isPlaying) {
    this.#refs.play.textContent = isPlaying ? "Stop" : "Play";
  }

  showPlayingNote(index) {
    [...this.#refs.sequence.children].forEach((slot, i) => {
      slot.dataset.playing = i === index;
    });
  }

  onDefaults(handler) {
    this.#refs.defaults.addEventListener("click", handler);
  }

  showSettings(values, onChange) {
    const row = ({ key, label, unit, min, max, step, hint }) => {
      const element = document.createElement("label");
      element.title = hint;
      const text = document.createElement("span");
      text.textContent = unit ? `${label} (${unit})` : label;
      const input = document.createElement("input");
      Object.assign(input, {
        type: "number",
        name: key,
        min,
        max,
        step,
        value: values[key],
        placeholder: DEFAULT_SETTINGS[key],
        required: true,
        autocomplete: "off",
        inputMode: Number.isInteger(step) ? "numeric" : "decimal",
      });
      // The browser's own constraint validation (min, max, step, required) decides validity.
      input.addEventListener("change", () => {
        if (input.reportValidity()) onChange(key, input.valueAsNumber);
      });
      element.append(text, input);
      return element;
    };

    const advanced = document.createElement("details");
    advanced.className = "advanced";
    const summary = document.createElement("summary");
    summary.textContent = "Advanced";
    const advancedGrid = document.createElement("div");
    advancedGrid.className = "settings-grid";
    advancedGrid.append(...SETTINGS.filter((s) => s.advanced).map(row));
    advanced.append(summary, advancedGrid);

    // Re-rendering on every change must not collapse an open Advanced section.
    advanced.open = this.#refs.settings.querySelector(".advanced")?.open ?? false;
    this.#refs.settings.replaceChildren(...SETTINGS.filter((s) => !s.advanced).map(row), advanced);
  }

  showPhase(phase, progress) {
    this.#root.dataset.phase = phase;
    this.#root.style.setProperty("--hold", progress);
  }

  onNoteEdit(handler) {
    this.#onNoteEdit = handler;
  }

  onNoteDelete(handler) {
    this.#onNoteDelete = handler;
  }

  // A native <select> styled as the slot: clicking the note opens the menu directly.
  #noteSelect(index, midi, octaves) {
    const select = document.createElement("select");
    select.ariaLabel = `Note ${index + 1}`;
    fillNoteOptions(select, midi, octaves);
    select.addEventListener("change", () => {
      if (select.value === DELETE) {
        this.#onNoteDelete?.(index);
        return;
      }
      const edited = Number(select.value);
      this.#onNoteEdit?.(index, edited);
      // Re-centre the choices on the new note; keeps focus because the element is reused.
      fillNoteOptions(select, edited, octaves);
    });
    return select;
  }

  showSequence(notes, capacity, octaves) {
    const slots = Array.from({ length: capacity }, (_, index) => {
      const slot = document.createElement("li");
      const midi = notes[index]?.midi;
      if (midi === undefined) {
        slot.textContent = "–";
      } else {
        slot.append(this.#noteSelect(index, midi, octaves));
      }
      slot.dataset.filled = midi !== undefined;
      slot.dataset.next = index === notes.length;
      return slot;
    });
    this.#refs.sequence.replaceChildren(...slots);
    this.#refs.play.disabled = notes.length === 0;
  }

  showRunning(isRunning) {
    this.#root.dataset.active = isRunning;
    this.#refs.toggle.textContent = isRunning ? "Stop" : "Start";
    if (!isRunning) {
      this.clear();
      this.showPhase("idle", 0);
    }
  }

  showStatus(message) {
    this.#refs.status.textContent = message;
  }

  showNote({ frequency }, { name, octave, cents }) {
    this.#refs.name.textContent = name;
    this.#refs.octave.textContent = octave;
    this.#refs.frequency.textContent = `${frequency.toFixed(1)} Hz`;
    this.#refs.cents.textContent = `${cents > 0 ? "+" : ""}${cents} cents`;
    this.#root.style.setProperty("--offset", cents / 50);
    this.#root.dataset.inTune = Math.abs(cents) <= IN_TUNE_CENTS;
  }

  clear() {
    this.#refs.name.textContent = "–";
    this.#refs.octave.textContent = "";
    this.#refs.frequency.textContent = "– Hz";
    this.#refs.cents.innerHTML = "&nbsp;";
    this.#root.style.setProperty("--offset", 0);
    this.#root.dataset.inTune = false;
  }
}

class TunerController {
  #microphone = new Microphone();
  #settings = loadSettings();
  #detector = new PitchDetector(this.#settings);
  #view = new TunerView();
  #segmenter = new NoteSegmenter(this.#settings);
  #player = new NotePlayer();
  #notes = [];
  #phase = null;
  #frameId = null;

  constructor() {
    this.#view.onToggle(() => (this.#isRunning ? this.#stop() : this.#start()));
    this.#view.onReset(() => this.#reset());
    this.#view.onNoteDelete((index) => this.#deleteNote(index));
    this.#view.onNoteEdit((index, midi) => {
      this.#notes[index] = { midi, cents: 0 };
    });
    this.#view.onPlay(() => (this.#player.isPlaying ? this.#player.stop() : this.#play()));
    this.#view.onDefaults(() => this.#applySettings({ ...DEFAULT_SETTINGS }));
    this.#view.showSettings(this.#settings, (key, value) =>
      this.#applySettings({ ...this.#settings, [key]: value }),
    );
    this.#renderSequence();
  }

  #renderSequence() {
    this.#view.showSequence(this.#notes, this.#maxNotes, this.#settings.editOctaves);
  }

  get #maxNotes() {
    return this.#settings.noteCount;
  }

  #applySettings(next) {
    const noteCountChanged = next.noteCount !== this.#settings.noteCount;
    const editRangeChanged = next.editOctaves !== this.#settings.editOctaves;
    this.#settings = next;
    saveSettings(next);
    this.#detector.configure(next);
    this.#segmenter.configure(next);
    this.#view.showSettings(next, (key, value) =>
      this.#applySettings({ ...this.#settings, [key]: value }),
    );
    if (noteCountChanged) this.#reset();
    else if (editRangeChanged) this.#renderSequence();
  }

  #play() {
    this.#view.showPlayback(true);
    this.#view.showStatus("Playing…");
    this.#player.play(this.#notes, {
      bpm: this.#settings.bpm,
      onNote: (index) => this.#view.showPlayingNote(index),
      onEnd: () => this.#onPlaybackEnd(),
    });
  }

  #deleteNote(index) {
    this.#player.stop();
    this.#notes.splice(index, 1);
    this.#renderSequence();
    // A freed slot means recording can continue.
    this.#phase = null;
    this.#view.showStatus(this.#restingStatus);
  }

  get #restingStatus() {
    if (this.#notes.length >= this.#maxNotes) return this.#fullMessage;
    return this.#isRunning ? PHASE_MESSAGES.idle : "";
  }

  #onPlaybackEnd() {
    this.#view.showPlayback(false);
    this.#view.showPlayingNote(null);
    // The microphone may have heard the speakers; start segmentation from a clean state.
    this.#segmenter = new NoteSegmenter(this.#settings);
    this.#phase = null;
    this.#view.showStatus(this.#restingStatus);
  }

  get #fullMessage() {
    return `All ${this.#maxNotes} notes recorded. Reset to start over.`;
  }

  #reset() {
    this.#player.stop();
    this.#notes = [];
    this.#segmenter = new NoteSegmenter(this.#settings);
    this.#phase = null;
    this.#renderSequence();
    this.#view.showPhase("idle", 0);
    this.#view.showStatus(this.#isRunning ? PHASE_MESSAGES.idle : "");
  }

  get #isRunning() {
    return this.#frameId !== null;
  }

  async #start() {
    try {
      await this.#microphone.start();
    } catch (error) {
      this.#view.showStatus(`Microphone unavailable: ${error.message}`);
      return;
    }
    this.#view.showStatus(this.#notes.length < this.#maxNotes ? PHASE_MESSAGES.idle : "");
    this.#view.showRunning(true);
    this.#frameId = requestAnimationFrame(this.#tick);
  }

  async #stop() {
    cancelAnimationFrame(this.#frameId);
    this.#frameId = null;
    await this.#microphone.stop();
    this.#phase = null;
    this.#view.showStatus("");
    this.#view.showRunning(false);
  }

  #segment(pitch) {
    const { state, progress, note } = this.#segmenter.update({
      time: performance.now(),
      midi: pitch ? frequencyToMidi(pitch.frequency) : null,
      clarity: pitch?.clarity,
      rms: pitch?.rms,
    });
    this.#view.showPhase(state, progress);

    if (note) {
      this.#notes.push(note);
      this.#renderSequence();
    }
    if (this.#notes.length === this.#maxNotes) {
      this.#phase = "done";
      this.#view.showStatus(this.#fullMessage);
    } else if (state !== this.#phase) {
      this.#phase = state;
      this.#view.showStatus(PHASE_MESSAGES[state]);
    }
  }

  #tick = () => {
    const pitch = this.#detector.detect(this.#microphone.read(), this.#microphone.sampleRate);
    if (pitch) this.#view.showNote(pitch, describeNote(pitch.frequency));
    if (this.#notes.length < this.#maxNotes && !this.#player.isPlaying) this.#segment(pitch);
    this.#frameId = requestAnimationFrame(this.#tick);
  };
}

new TunerController();
