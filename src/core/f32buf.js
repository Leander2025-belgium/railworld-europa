// RC2 Memory Engine 2.0: groeiende Float32Array-buffer met dezelfde push-interface als een JS-array.
// 4 bytes per waarde i.p.v. 8 en geen herhaald kopiëren van steeds grotere arrays tijdens de opbouw van geometrie.
// De uitvoer is identiek aan Float32BufferAttribute(array), die de waarden toch al naar Float32 omzette.
export class F32 {
  constructor(n = 1536) { this.a = new Float32Array(n); this.length = 0; }
  grow(k) { if (this.length + k <= this.a.length) return; let n = this.a.length * 2; while (n < this.length + k) n *= 2; const b = new Float32Array(n); b.set(this.a.subarray(0, this.length)); this.a = b; }
  push2(x, y) { if (this.length + 2 > this.a.length) this.grow(2); const a = this.a, i = this.length; a[i] = x; a[i + 1] = y; this.length = i + 2; }
  push3(x, y, z) { if (this.length + 3 > this.a.length) this.grow(3); const a = this.a, i = this.length; a[i] = x; a[i + 1] = y; a[i + 2] = z; this.length = i + 3; }
  push() { const k = arguments.length; if (this.length + k > this.a.length) this.grow(k); for (let j = 0; j < k; j++) this.a[this.length++] = arguments[j]; return this.length; }
  get(i) { return this.a[i]; }
  hasNaN() { const a = this.a; for (let i = 0; i < this.length; i++) if (a[i] !== a[i] || a[i] === Infinity || a[i] === -Infinity) return true; return false; }
  done() { return this.a.slice(0, this.length); }
}
