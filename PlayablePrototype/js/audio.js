// Procedural Web Audio arcade sound synthesizer (zero external audio files needed)

export class SoundFX {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
  }

  _tone(type, startFreq, endFreq, duration, gainVal, delay = 0) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainVal, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  _noise(duration, gainVal, filterFreq = 1200) {
    if (this.muted || !this.ctx) return;
    const sampleRate = this.ctx.sampleRate;
    const length = Math.floor(sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (length * 0.35));
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = filterFreq;

    const gain = this.ctx.createGain();
    gain.gain.value = gainVal;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start();
  }

  playPickup() {
    this._tone("triangle", 420, 680, 0.09, 0.14);
    this._tone("sine", 680, 960, 0.10, 0.10, 0.05);
  }

  playJump() {
    this._tone("sine", 210, 440, 0.14, 0.10);
  }

  playThrow(chargeAlpha) {
    const pitch = 240 + chargeAlpha * 260;
    this._noise(0.14, 0.14 + chargeAlpha * 0.08, 900 + chargeAlpha * 900);
    this._tone("triangle", pitch, pitch * 0.45, 0.13, 0.13);
  }

  playFullChargeReady() {
    this._tone("sine", 780, 1080, 0.11, 0.09);
  }

  playBounce() {
    this._tone("triangle", 190, 85, 0.09, 0.14);
    this._noise(0.06, 0.08, 650);
  }

  playHit(isHeadshot) {
    if (isHeadshot) {
      this._tone("sine", 1046, 1568, 0.18, 0.22);
      this._tone("triangle", 1568, 2093, 0.20, 0.16, 0.05);
    } else {
      this._tone("sawtooth", 240, 110, 0.11, 0.15);
      this._tone("sine", 540, 380, 0.08, 0.12);
    }
  }

  playElimination() {
    this._tone("triangle", 523, 659, 0.12, 0.16, 0.0);
    this._tone("triangle", 659, 784, 0.12, 0.16, 0.08);
    this._tone("sine", 784, 1046, 0.24, 0.18, 0.16);
  }

  playHurt() {
    this._tone("sawtooth", 170, 75, 0.18, 0.18);
  }
}
