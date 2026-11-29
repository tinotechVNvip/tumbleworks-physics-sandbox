// Tumbleworks sound: every effect is synthesised with WebAudio, so the game
// needs no audio files and stays fully offline.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.master = null;
  }

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  tone(freq, dur, type, vol, slideTo) {
    if (!this.ctx || !this.enabled) return;
    const t0 = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  noise(dur, vol, filterFreq, type = 'lowpass') {
    if (!this.ctx || !this.enabled) return;
    const t0 = this.ctx.currentTime;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = filterFreq;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start(t0);
  }

  thud(strength) {
    const s = Math.min(1, strength / 500);
    if (s < 0.08) return;
    this.noise(0.09, 0.25 * s, 300);
    this.tone(90, 0.1, 'sine', 0.3 * s, 45);
  }

  pop() {
    this.tone(520, 0.07, 'triangle', 0.2, 780);
  }

  explosion() {
    this.noise(0.7, 0.9, 900);
    this.tone(70, 0.6, 'sine', 0.8, 28);
    this.noise(0.25, 0.5, 3200, 'highpass');
  }

  glassBreak() {
    this.noise(0.22, 0.4, 5200, 'highpass');
    this.tone(1900, 0.18, 'triangle', 0.12, 2600);
    this.tone(2400, 0.14, 'sine', 0.08, 1800);
  }

  win() {
    const notes = [523, 659, 784, 1047];
    notes.forEach((f, i) => {
      setTimeout(() => this.tone(f, 0.35, 'triangle', 0.25), i * 110);
    });
  }

  click() {
    this.tone(700, 0.05, 'square', 0.08, 500);
  }
}
