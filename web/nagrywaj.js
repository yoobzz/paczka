// Osobna, niema gałąź Web Audio. Przesyła krótkie porcje stereo do bufora w pamięci,
// każdą z ramką zegara audio, od której się zaczyna (rolka zgrywa z nią obraz).
class TapeProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.offset = 0;
    this.block = new Float32Array(8192);
    this.frame = 0;
  }

  send() {
    if (!this.offset) return;
    this.port.postMessage({ block: this.block.slice(0, this.offset), frame: this.frame });
    this.offset = 0;
  }

  process(inputs) {
    const [left, right = left] = inputs[0];
    // Po stopie nie ma wejścia. Oddaj resztkę teraz, żeby nie skleiła się z następnym graniem.
    if (!left) {
      this.send();
      return true;
    }
    for (let i = 0; i < left.length; i++) {
      if (!this.offset) this.frame = currentFrame + i;
      this.block[this.offset++] = left[i];
      this.block[this.offset++] = right[i];
      if (this.offset === this.block.length) this.send();
    }
    return true;
  }
}
registerProcessor('paczka-tape', TapeProcessor);
