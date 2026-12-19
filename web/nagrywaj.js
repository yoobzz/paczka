// Osobna, niema gałąź Web Audio. Przesyła krótkie porcje stereo do bufora w pamięci.
class TapeProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.offset = 0;
    this.block = new Float32Array(8192);
  }

  process(inputs) {
    const [left, right = left] = inputs[0];
    if (!left) return true;
    for (let i = 0; i < left.length; i++) {
      this.block[this.offset++] = left[i];
      this.block[this.offset++] = right[i];
      if (this.offset === this.block.length) {
        this.port.postMessage(this.block);
        this.offset = 0;
      }
    }
    return true;
  }
}
registerProcessor('paczka-tape', TapeProcessor);
