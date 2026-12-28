// The graph requests one channel. Leave the zero-filled output untouched to
// avoid playing microphone input back to the candidate.
class OirpCapture extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.block = new Float32Array(2048);
    this.used = 0;
    this.done = false;
    // An occluded tab may delay the UI timer. Count actual input frames here.
    this.left = options?.processorOptions?.check === true ? Math.round(sampleRate * 8) : Infinity;
    this.port.onmessage = ({data}) => { if (data === 'stop') this.finish(); };
  }
  finish() {
    if (this.done) return;
    this.done = true;
    if (this.used) this.send(this.block.slice(0, this.used));
    this.port.postMessage('done');
  }
  send(samples) { this.port.postMessage(samples, [samples.buffer]); }
  process(inputs) {
    if (this.done) return false;
    const input = inputs[0]?.[0];
    if (input) {
      let start = 0;
      while (start < input.length) {
        const count = Math.min(input.length - start, this.block.length - this.used, this.left);
        this.block.set(input.subarray(start,start+count),this.used);
        this.used += count;
        this.left -= count;
        start += count;
        if (this.used === this.block.length) {
          this.send(this.block);
          this.block = new Float32Array(2048);
          this.used = 0;
        }
        if (!this.left) { this.finish(); return false; }
      }
    }
    return true;
  }
}
registerProcessor('oirp-capture', OirpCapture);
