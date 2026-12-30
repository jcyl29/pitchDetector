import { parabolicInterpolation, rootMeanSquare } from "../lib/math.mjs";
import { pickFiniteNumbers } from "../lib/options.mjs";
import { DEFAULT_SETTINGS } from "../settings/settings.mjs";

const DETECTOR_KEYS = ["threshold", "silenceRms"];

/** YIN pitch detection on a single buffer of samples. */
export class PitchDetector {
  #options;

  constructor(options = {}) {
    this.#options = { ...DEFAULT_SETTINGS };
    this.configure(options);
  }

  configure(options) {
    Object.assign(this.#options, pickFiniteNumbers(options, DETECTOR_KEYS));
  }

  /** @returns {{frequency: number, clarity: number, rms: number} | null} null when silent or unvoiced */
  detect(samples, sampleRate) {
    const rms = rootMeanSquare(samples);
    if (rms < this.#options.silenceRms) return null;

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
      if (normalized[lag] >= this.#options.threshold) continue;
      while (normalized[lag + 1] < normalized[lag]) lag++;
      return lag;
    }
    return -1;
  }
}
