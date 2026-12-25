const NOTE_NAMES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
const FIXED_DO_NAMES = ["Do", "Di", "Re", "Ri", "Mi", "Fa", "Fi", "Sol", "Si", "La", "Li", "Ti"];
const CONCERT_A = 440;
const IN_TUNE_CENTS = 5;

class PitchDetector {
  #threshold;
  #silenceRms;

  constructor({ threshold = 0.12, silenceRms = 0.01 } = {}) {
    this.#threshold = threshold;
    this.#silenceRms = silenceRms;
  }

  detect(samples, sampleRate) {
    if (rootMeanSquare(samples) < this.#silenceRms) return null;

    const normalizedDifference = this.#normalizedDifference(samples);
    const lag = this.#firstDipBelowThreshold(normalizedDifference);
    if (lag === -1) return null;

    const refinedLag = parabolicInterpolation(normalizedDifference, lag);
    return {
      frequency: sampleRate / refinedLag,
      clarity: 1 - normalizedDifference[lag],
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

function describeNote(frequency) {
  const exactMidi = 69 + 12 * Math.log2(frequency / CONCERT_A);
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

class TunerView {
  #root = document.querySelector(".tuner");
  #refs = Object.fromEntries(
    [...document.querySelectorAll("[data-ref]")].map((el) => [el.dataset.ref, el]),
  );

  onToggle(handler) {
    this.#refs.toggle.addEventListener("click", handler);
  }

  onFixedDoChange(handler) {
    this.#refs.fixedDo.addEventListener("change", handler);
  }

  showRunning(isRunning) {
    this.#root.dataset.active = isRunning;
    this.#refs.toggle.textContent = isRunning ? "Stop" : "Start";
    if (!isRunning) this.clear();
  }

  showStatus(message) {
    this.#refs.status.textContent = message;
  }

  showNote({ frequency }, { name, octave, cents }) {
    const noteIndex = NOTE_NAMES.indexOf(name);
    this.#refs.name.textContent = this.#refs.fixedDo.checked ? FIXED_DO_NAMES[noteIndex] : name;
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
  #detector = new PitchDetector();
  #view = new TunerView();
  #frameId = null;
  #lastPitch = null;

  constructor() {
    this.#view.onToggle(() => (this.#isRunning ? this.#stop() : this.#start()));
    this.#view.onFixedDoChange(() => {
      if (this.#lastPitch) this.#view.showNote(this.#lastPitch.pitch, this.#lastPitch.note);
    });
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
    this.#view.showStatus("Listening…");
    this.#view.showRunning(true);
    this.#frameId = requestAnimationFrame(this.#tick);
  }

  async #stop() {
    cancelAnimationFrame(this.#frameId);
    this.#frameId = null;
    await this.#microphone.stop();
    this.#view.showStatus("");
    this.#view.showRunning(false);
  }

  #tick = () => {
    const pitch = this.#detector.detect(this.#microphone.read(), this.#microphone.sampleRate);
    if (pitch) {
      this.#lastPitch = { pitch, note: describeNote(pitch.frequency) };
      this.#view.showNote(pitch, this.#lastPitch.note);
    }
    this.#frameId = requestAnimationFrame(this.#tick);
  };
}

new TunerController();
