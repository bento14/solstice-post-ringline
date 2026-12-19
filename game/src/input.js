// Input abstraction: raw keys and mouse become flight actions, so the model
// never cares which device the pilot is holding.
export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.mouseSteer = null;      // {pitch, roll} once the mouse has moved
    this.wheelThrottle = 0;
    this.pressed = new Set();    // one-shot keys, consumed each frame
    addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      if (!e.repeat) this.pressed.add(k);
      this.keys.add(k);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    canvas.addEventListener('mousemove', (e) => {
      const r = canvas.getBoundingClientRect();
      const nx = ((e.clientX - r.left) / r.width) * 2 - 1;
      const ny = ((e.clientY - r.top) / r.height) * 2 - 1;
      // Gentle dead-zone so a parked cursor does not fight the keyboard.
      this.mouseSteer = {
        roll: Math.abs(nx) < 0.08 ? 0 : nx * 1.15,
        pitch: Math.abs(ny) < 0.08 ? 0 : -ny * 1.05,
      };
    });
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.wheelThrottle += e.deltaY < 0 ? 0.09 : -0.09;
    }, { passive: false });
    this.clicks = [];
    canvas.addEventListener('click', (e) => {
      const r = canvas.getBoundingClientRect();
      this.clicks.push({ x: e.clientX - r.left, y: e.clientY - r.top });
    });
  }

  takePressed() { const p = this.pressed; this.pressed = new Set(); return p; }
  takeClicks() { const c = this.clicks; this.clicks = []; return c; }

  actions() {
    const k = this.keys;
    let pitch = (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0);
    let roll = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0);
    if (pitch === 0 && roll === 0 && this.mouseSteer) { pitch = this.mouseSteer.pitch; roll = this.mouseSteer.roll; }
    let throttleDelta = (k.has('shift') || k.has('r') ? 1 : 0) - (k.has('control') || k.has('f') ? 1 : 0);
    if (this.wheelThrottle !== 0) { throttleDelta += Math.sign(this.wheelThrottle) * 2.2; this.wheelThrottle *= 0.55; if (Math.abs(this.wheelThrottle) < 0.01) this.wheelThrottle = 0; }
    const clamp = (v) => Math.max(-1, Math.min(1, v));
    return { pitch: clamp(pitch), roll: clamp(roll), throttleDelta: clamp(throttleDelta), brake: k.has(' ') };
  }
}
