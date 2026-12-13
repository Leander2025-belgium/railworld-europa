// Minimale protobuf-decoder (proto2/proto3 wire-formaat) zonder externe afhankelijkheden.
// Levert per bericht een Map veldnummer → [waarden]; de betekenis per veld legt gtfsrt.mjs vast.
export class Reader {
  constructor(buf, start = 0, end = buf.length) { this.b = buf; this.p = start; this.end = end; }
  varint() { let r = 0n, s = 0n; for (;;) { if (this.p >= this.end) throw new Error('protobuf: varint voorbij einde'); const c = this.b[this.p++]; r |= BigInt(c & 0x7f) << s; if (!(c & 0x80)) return r; s += 7n; if (s > 70n) throw new Error('protobuf: varint te lang'); } }
  fields() { // generator over [veld, wiretype, waarde]
    const out = [];
    while (this.p < this.end) {
      const key = Number(this.varint()), f = key >>> 3, w = key & 7;
      if (w === 0) out.push([f, w, this.varint()]);
      else if (w === 1) { if (this.p + 8 > this.end) throw new Error('protobuf: fixed64 voorbij einde'); out.push([f, w, this.b.subarray(this.p, this.p + 8)]); this.p += 8; }
      else if (w === 2) { const n = Number(this.varint()); if (this.p + n > this.end) throw new Error('protobuf: lengte voorbij einde'); out.push([f, w, this.b.subarray(this.p, this.p + n)]); this.p += n; }
      else if (w === 5) { if (this.p + 4 > this.end) throw new Error('protobuf: fixed32 voorbij einde'); out.push([f, w, this.b.subarray(this.p, this.p + 4)]); this.p += 4; }
      else throw new Error('protobuf: wiretype ' + w + ' niet ondersteund');
    }
    return out;
  }
}
export function msg(buf) { const m = new Map(); for (const [f, w, v] of new Reader(buf).fields()) { if (!m.has(f)) m.set(f, []); m.get(f).push({ w, v }); } return m; }
const dv = (u8) => new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
export const get = {
  str: (m, f) => { const x = m.get(f)?.[0]; return x && x.w === 2 ? Buffer.from(x.v).toString('utf8') : undefined; },
  u: (m, f) => { const x = m.get(f)?.[0]; return x && x.w === 0 ? Number(x.v) : undefined; },
  // int32/int64 (niet-zigzag): negatieve waarden komen als 64-bits twee-complement
  i: (m, f) => { const x = m.get(f)?.[0]; return x && x.w === 0 ? Number(BigInt.asIntN(64, x.v)) : undefined; },
  float: (m, f) => { const x = m.get(f)?.[0]; return x && x.w === 5 ? dv(x.v).getFloat32(0, true) : undefined; },
  double: (m, f) => { const x = m.get(f)?.[0]; return x && x.w === 1 ? dv(x.v).getFloat64(0, true) : undefined; },
  msg: (m, f) => { const x = m.get(f)?.[0]; return x && x.w === 2 ? msg(x.v) : undefined; },
  msgs: (m, f) => (m.get(f) || []).filter(x => x.w === 2).map(x => msg(x.v)),
};
