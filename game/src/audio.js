// Procedural sound: engine hum tied to throttle, ring chime, warnings, thuds.
// No audio files — everything is synthesised after the first user gesture.
export class Sound {
  constructor() { this.ctx = null; this.muted = false; }

  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.ctx = ctx;
      this.master = ctx.createGain(); this.master.gain.value = 0.5; this.master.connect(ctx.destination);
      const osc = ctx.createOscillator(); osc.type = 'sawtooth'; osc.frequency.value = 72;
      const osc2 = ctx.createOscillator(); osc2.type = 'square'; osc2.frequency.value = 36;
      const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 420;
      this.engineGain = ctx.createGain(); this.engineGain.gain.value = 0;
      osc.connect(filter); osc2.connect(filter); filter.connect(this.engineGain); this.engineGain.connect(this.master);
      osc.start(); osc2.start();
      this.engine = osc; this.engine2 = osc2;
    } catch { this.ctx = null; }
  }

  engineUpdate(throttle, speedKt, flying) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const on = flying && !this.muted;
    this.engineGain.gain.setTargetAtTime(on ? 0.05 + throttle * 0.1 : 0, t, 0.12);
    this.engine.frequency.setTargetAtTime(58 + throttle * 74 + speedKt * 0.12, t, 0.1);
    this.engine2.frequency.setTargetAtTime(29 + throttle * 37, t, 0.1);
  }

  tone(freq, dur, type = 'sine', gain = 0.16, when = 0) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx, t = ctx.currentTime + when;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  }

  event(name) {
    if (!this.ctx || this.muted) return;
    if (name === 'ring') { this.tone(880, 0.35); this.tone(1318, 0.5, 'sine', 0.14, 0.09); }
    else if (name === 'clip' || name === 'crash') { this.tone(64, 0.5, 'triangle', 0.3); this.tone(42, 0.7, 'sine', 0.3, 0.03); }
    else if (name === 'warn' || name === 'miss') { this.tone(392, 0.18, 'square', 0.06); this.tone(392, 0.18, 'square', 0.06, 0.22); }
    else if (name === 'land') { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.5, 'sine', 0.14, i * 0.13)); }
    else if (name === 'click') this.tone(660, 0.08, 'sine', 0.08);
  }
}
