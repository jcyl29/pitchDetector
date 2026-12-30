import { NoteSequence } from "./note-sequence.mjs";
import { SettingsPanel } from "./settings-panel.mjs";

const IN_TUNE_CENTS = 5;

/** The page's DOM: tuner readout, hold progress, buttons and status. Holds no app logic. */
export class TunerView {
  #root = document.querySelector(".tuner");
  #refs = Object.fromEntries(
    [...document.querySelectorAll("[data-ref]")].map((el) => [el.dataset.ref, el]),
  );
  sequence = new NoteSequence(this.#refs.sequence);
  settings = new SettingsPanel(this.#refs.settings, this.#refs.defaults);

  onToggle(handler) {
    this.#refs.toggle.addEventListener("click", handler);
  }

  onReset(handler) {
    this.#refs.reset.addEventListener("click", handler);
  }

  onPlay(handler) {
    this.#refs.play.addEventListener("click", handler);
  }

  onExport(handler) {
    this.#refs.export.addEventListener("click", handler);
  }

  showPlayback(isPlaying) {
    this.#refs.play.textContent = isPlaying ? "Stop" : "Play";
  }

  showSequence(notes, capacity, octaves) {
    this.sequence.render(notes, capacity, octaves);
    this.#refs.play.disabled = this.#refs.export.disabled = notes.length === 0;
  }

  showPhase(phase, progress) {
    this.#root.dataset.phase = phase;
    this.#root.style.setProperty("--hold", progress);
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
