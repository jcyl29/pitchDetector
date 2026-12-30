import { Microphone } from "../audio/microphone.mjs";
import { NotePlayer } from "../audio/note-player.mjs";
import { PitchDetector } from "../audio/pitch-detector.mjs";
import { downloadFile } from "../lib/download.mjs";
import { encodeMidi } from "../music/midi.mjs";
import { describeNote, frequencyToMidi } from "../music/notes.mjs";
import { NoteSegmenter } from "../music/note-segmenter.mjs";
import { DEFAULT_SETTINGS, loadSettings, saveSettings } from "../settings/settings.mjs";
import { TunerView } from "../ui/tuner-view.mjs";

const PHASE_MESSAGES = {
  idle: "Hum a note…",
  settling: "Hold steady…",
  held: "Recorded. Pause or re-hum for the next note.",
};

export class TunerController {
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
    this.#view.onExport(() => this.#exportMidi());
    this.#view.onPlay(() => (this.#player.isPlaying ? this.#player.stop() : this.#play()));

    this.#view.sequence.onPress(() => this.#player.stop());
    this.#view.sequence.onDelete((index) => this.#deleteNote(index));
    this.#view.sequence.onEdit((index, midi) => {
      this.#notes[index] = { midi, cents: 0 };
    });

    this.#view.settings.onChange((key, value) =>
      this.#applySettings({ ...this.#settings, [key]: value }),
    );
    this.#view.settings.onRestoreDefaults(() => {
      this.#applySettings({ ...DEFAULT_SETTINGS });
      this.#view.settings.render(this.#settings);
    });
    this.#view.settings.render(this.#settings);

    this.#renderSequence();
  }

  get #maxNotes() {
    return this.#settings.noteCount;
  }

  get #isRunning() {
    return this.#frameId !== null;
  }

  get #fullMessage() {
    return `All ${this.#maxNotes} notes recorded. Reset to start over.`;
  }

  get #restingStatus() {
    if (this.#notes.length >= this.#maxNotes) return this.#fullMessage;
    return this.#isRunning ? PHASE_MESSAGES.idle : "";
  }

  #renderSequence() {
    this.#view.showSequence(this.#notes, this.#maxNotes, this.#settings.editOctaves);
  }

  #applySettings(next) {
    const noteCountChanged = next.noteCount !== this.#settings.noteCount;
    const editRangeChanged = next.editOctaves !== this.#settings.editOctaves;
    this.#settings = next;
    saveSettings(next);
    this.#detector.configure(next);
    this.#segmenter.configure(next);
    if (noteCountChanged) this.#reset();
    else if (editRangeChanged) this.#renderSequence();
  }

  #newSegmenter() {
    this.#segmenter = new NoteSegmenter(this.#settings);
    this.#phase = null;
  }

  #play() {
    this.#view.showPlayback(true);
    this.#view.showStatus("Playing…");
    this.#player.play(this.#notes, {
      bpm: this.#settings.bpm,
      onNote: (index) => this.#view.sequence.highlight(index),
      onEnd: () => this.#onPlaybackEnd(),
    });
  }

  #exportMidi() {
    const midi = encodeMidi(this.#notes, { bpm: this.#settings.bpm });
    downloadFile("pitch-detector-notes.mid", midi, "audio/midi");
  }

  #onPlaybackEnd() {
    this.#view.showPlayback(false);
    this.#view.sequence.highlight(null);
    // The microphone may have heard the speakers; start segmentation from a clean state.
    this.#newSegmenter();
    this.#view.showStatus(this.#restingStatus);
  }

  #deleteNote(index) {
    this.#player.stop();
    this.#notes.splice(index, 1);
    this.#renderSequence();
    // A freed slot means recording can continue.
    this.#phase = null;
    this.#view.showStatus(this.#restingStatus);
  }

  #reset() {
    this.#player.stop();
    this.#notes = [];
    this.#newSegmenter();
    this.#renderSequence();
    this.#view.showPhase("idle", 0);
    this.#view.showStatus(this.#isRunning ? PHASE_MESSAGES.idle : "");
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
