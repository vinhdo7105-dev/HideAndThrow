// Procedural Web Audio arcade sound synthesizer (zero external audio files needed)

export class SoundFX {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.volume = 0.8;
  }

  setVolume(val) {
    this.volume = Math.max(0, Math.min(1, Number(val) || 0));
  }

  setMuted(muted) {
    this.muted = !!muted;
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
    if (this.muted || this.volume <= 0.001 || !this.ctx) return;
    const scaledGain = gainVal * this.volume;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(scaledGain, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  _noise(duration, gainVal, filterFreq = 1200) {
    if (this.muted || this.volume <= 0.001 || !this.ctx) return;
    const scaledGain = gainVal * this.volume;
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
    gain.gain.value = scaledGain;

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

  playUiClick() {
    this.unlock();
    this._tone("sine", 540, 720, 0.05, 0.08);
  }

  playUnlock() {
    this.unlock();
    this._tone("triangle", 523, 659, 0.10, 0.14, 0.0);
    this._tone("triangle", 659, 784, 0.10, 0.14, 0.08);
    this._tone("sine", 784, 1046, 0.22, 0.16, 0.16);
  }

  playChatPing() {
    this.unlock();
    this._tone("sine", 740, 920, 0.08, 0.08);
  }

  playShieldActivate() {
    this.unlock();
    this._tone("sine", 320, 640, 0.18, 0.16);
    this._tone("triangle", 640, 920, 0.16, 0.10, 0.08);
  }

  playShieldBlock() {
    this.unlock();
    this._tone("triangle", 980, 420, 0.14, 0.18);
    this._noise(0.08, 0.10, 2200);
  }

  playMarkPlace() {
    this.unlock();
    this._tone("sine", 587, 880, 0.12, 0.13);
    this._tone("sine", 880, 1175, 0.14, 0.10, 0.06);
  }

  playTeleport() {
    this.unlock();
    this._noise(0.16, 0.16, 1600);
    this._tone("sine", 300, 1180, 0.16, 0.16);
    this._tone("triangle", 1180, 520, 0.12, 0.12, 0.08);
  }

  playScopeToggle(entering) {
    this.unlock();
    if (entering) {
      this._tone("sine", 620, 960, 0.07, 0.11);
    } else {
      this._tone("sine", 780, 440, 0.06, 0.09);
    }
  }

  playEmpowerActivate() {
    this.unlock();
    this._tone("sawtooth", 220, 660, 0.18, 0.11);
    this._tone("triangle", 440, 880, 0.16, 0.12, 0.04);
    this._noise(0.10, 0.08, 1900);
  }

  playEmpowerImpact() {
    this.unlock();
    this._tone("sine", 150, 42, 0.22, 0.22);
    this._noise(0.18, 0.16, 750);
  }
}
