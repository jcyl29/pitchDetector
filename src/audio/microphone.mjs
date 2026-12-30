const FFT_SIZE = 2048;

/** Raw microphone input, read as time-domain sample buffers. */
export class Microphone {
  #context = null;
  #stream = null;
  #analyser = null;
  #buffer = null;

  async start() {
    this.#stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
    this.#context = new AudioContext();
    this.#analyser = new AnalyserNode(this.#context, { fftSize: FFT_SIZE });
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
