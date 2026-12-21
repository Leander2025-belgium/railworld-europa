// Invoer: toetsenbord, muis (slepen/pointer lock), gamepad (Gamepad API) en touch (virtuele joystick + knoppen).
export class Input {
  constructor(canvas) {
    this._ls = []; this._on = (ev, fn, o) => { this._ls.push([ev, fn, o]); this.canvas.addEventListener(ev, fn, o); }; // 9.0: herbindbaar (ander canvas bij rendererwissel)
    this.keys = new Set(); this.pressed = new Set(); this.canvas = canvas; this.look = { dx: 0, dy: 0 }; this.wheel = 0; this.mouse = { x: 0, y: 0, down: false, button: 0, clicked: false, dragging: false };
    this.touchMove = { x: 0, y: 0 }; this.touchActive = false; this.pad = null; this.padPrev = []; this.virtual = new Set();
    addEventListener('keydown', e => { if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA')) return; if (!this.keys.has(e.code)) this.pressed.add(e.code); this.keys.add(e.code); if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'F1', 'F3', 'F4', 'F5', 'F7', 'F9', 'Tab'].includes(e.code) || (this.block && this.block.has(e.code) && !e.metaKey && !e.ctrlKey)) e.preventDefault(); /* geen scrollen tijdens het rijden (ook voor eigen bindingen) */ });
    addEventListener('keyup', e => this.keys.delete(e.code));
    // 8.0: bij focusverlies of tabwissel ALLE ingedrukte toestanden wissen (toetsen, touch-/gamepadknoppen, muis, joystick)
    const reset = () => this.releaseAll(); addEventListener('blur', reset); document.addEventListener('visibilitychange', () => { if (document.hidden) reset(); }); addEventListener('pointercancel', reset);
    this._on('pointerdown', e => { this.mouse.down = true; this.mouse.button = e.button; this.mouse.sx = e.clientX; this.mouse.sy = e.clientY; this.mouse.x = e.clientX; this.mouse.y = e.clientY; this.mouse.dragging = false; this.onDown && this.onDown(e); canvas.setPointerCapture?.(e.pointerId); });
    // 8.0 touch: per vinger volgen; twee vingers = knijpen (zoom externe camera's), geen kijkdraai tijdens knijpen
    this.tp = new Map(); this.pinchD = 0;
    const tpDist = () => { const a = [...this.tp.values()]; return a.length >= 2 ? Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) : 0; };
    this._on('pointerdown', e => { if (e.pointerType === 'touch') { this.tp.set(e.pointerId, { x: e.clientX, y: e.clientY }); this.pinchD = tpDist(); } });
    const tpEnd = e => { if (this.tp.delete(e.pointerId)) this.pinchD = tpDist(); };
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) this._on(ev, tpEnd);
    this._on('pointermove', e => { if (e.pointerType === 'touch' && this.tp.has(e.pointerId)) { const t = this.tp.get(e.pointerId), dx = e.clientX - t.x, dy = e.clientY - t.y; t.x = e.clientX; t.y = e.clientY;
        if (this.tp.size >= 2) { const d = tpDist(); if (this.pinchD && Math.abs(d - this.pinchD) > 28) { this.wheel += d < this.pinchD ? 1 : -1; this.pinchD = d; } return; }
        this.mouse.x = e.clientX; this.mouse.y = e.clientY; if (this.mouse.down && (this.mouse.dragging || Math.hypot(e.clientX - this.mouse.sx, e.clientY - this.mouse.sy) > 6)) { this.mouse.dragging = true; if (!this.dragCapture) { this.look.dx += dx * 1.3; this.look.dy += dy * 1.3; } else this.dragCapture(dx, dy); } return; }
      const dx = e.movementX ?? (e.clientX - this.mouse.x), dy = e.movementY ?? (e.clientY - this.mouse.y); this.mouse.x = e.clientX; this.mouse.y = e.clientY; if (document.pointerLockElement === this.canvas || (this.mouse.down && (this.mouse.dragging || Math.hypot(e.clientX - this.mouse.sx, e.clientY - this.mouse.sy) > 4))) { if (this.mouse.down) this.mouse.dragging = true; if (!this.dragCapture) { this.look.dx += dx; this.look.dy += dy; } else this.dragCapture(dx, dy); } });
    this._on('pointerup', e => { if (!this.mouse.dragging) this.mouse.clicked = true; this.mouse.down = false; this.dragCapture = null; this.onUp && this.onUp(e); });
    this._on('wheel', e => { this.wheel += Math.sign(e.deltaY); }, { passive: true });
    this._on('contextmenu', e => e.preventDefault());
    addEventListener('gamepadconnected', e => { this.pad = e.gamepad.index; });
  }
  attach(canvas) { if (canvas === this.canvas) return; for (const [ev, fn, o] of this._ls) { this.canvas.removeEventListener(ev, fn, o); canvas.addEventListener(ev, fn, o); } this.canvas = canvas; }
  releaseAll() { this.keys.clear(); this.virtual.clear(); this.pressed.clear(); this.padPrev = []; this.mouse.down = false; this.mouse.dragging = false; this.dragCapture = null; this.touchMove.x = this.touchMove.y = 0; this.touchActive = false; if (this.tp) this.tp.clear(); this.look.dx = this.look.dy = 0; }
  down(code) { return this.keys.has(code) || this.virtual.has(code); }
  hit(code) { return this.pressed.has(code); }
  consumeLook() { const l = { ...this.look }; this.look.dx = this.look.dy = 0; return l; }
  endFrame() { this.pressed.clear(); this.mouse.clicked = false; this.wheel = 0; }
  // gamepad uitlezen -> virtuele toetsen + assen
  pollPad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : []; const p = pads && (pads[this.pad ?? 0] || [...pads].find(Boolean)); if (!p) { this.axes = null; return; }
    const dz = v => Math.abs(v) < 0.15 ? 0 : v; this.axes = { lx: dz(p.axes[0]), ly: dz(p.axes[1]), rx: dz(p.axes[2]), ry: dz(p.axes[3]), lt: p.buttons[6]?.value || 0, rt: p.buttons[7]?.value || 0 };
    const map = { 0: 'PadA', 1: 'PadB', 2: 'PadX', 3: 'PadY', 4: 'PadLB', 5: 'PadRB', 8: 'PadBack', 9: 'PadStart', 12: 'PadUp', 13: 'PadDown', 14: 'PadLeft', 15: 'PadRight' };
    p.buttons.forEach((b, i) => { const code = map[i]; if (!code) return; if (b.pressed) { if (!this.padPrev[i]) this.pressed.add(code); this.virtual.add(code); } else this.virtual.delete(code); this.padPrev[i] = b.pressed; });
    if (this.axes.rx || this.axes.ry) { this.look.dx += this.axes.rx * 12; this.look.dy += this.axes.ry * 10; }
  }
  setVirtual(code, on) { if (on) { if (!this.virtual.has(code)) this.pressed.add(code); this.virtual.add(code); } else this.virtual.delete(code); }
}
