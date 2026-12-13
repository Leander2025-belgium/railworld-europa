// ZIP-lezer (alleen lezen, stored/deflate, ZIP64) die met willekeurige bytebereiken werkt:
// een bron is een functie (start, end) → Promise<Buffer>, zodat uit een groot GTFS-archief op een server
// via HTTP-Range alleen de nodige bestanden worden opgehaald.
import zlib from 'node:zlib'; import { promisify } from 'node:util';
const inflateRaw = promisify(zlib.inflateRaw);
export const bufferSource = (buf) => async (a, b) => buf.subarray(a, b);
export async function listZip(read, size) {
  const tailLen = Math.min(size, 65557 + 20), tail = await read(size - tailLen, size);
  let e = -1; for (let i = tail.length - 22; i >= 0; i--) if (tail.readUInt32LE(i) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error('zip: geen centrale map gevonden');
  let n = tail.readUInt16LE(e + 10), cdSize = tail.readUInt32LE(e + 12), cdOff = tail.readUInt32LE(e + 16);
  if (cdOff === 0xffffffff || n === 0xffff) { // ZIP64
    const l = e - 20; if (l < 0 || tail.readUInt32LE(l) !== 0x07064b50) throw new Error('zip: ZIP64-locator ontbreekt');
    const z64 = Number(tail.readBigUInt64LE(l + 8)); const r = await read(z64, z64 + 56); if (r.readUInt32LE(0) !== 0x06064b50) throw new Error('zip: ZIP64-einde ongeldig');
    n = Number(r.readBigUInt64LE(32)); cdSize = Number(r.readBigUInt64LE(40)); cdOff = Number(r.readBigUInt64LE(48)); }
  const cd = await read(cdOff, cdOff + cdSize); const out = []; let p = 0;
  for (let i = 0; i < n; i++) {
    if (cd.readUInt32LE(p) !== 0x02014b50) throw new Error('zip: centrale map beschadigd');
    const method = cd.readUInt16LE(p + 10), crc = cd.readUInt32LE(p + 16); let csize = cd.readUInt32LE(p + 20), usize = cd.readUInt32LE(p + 24);
    const nl = cd.readUInt16LE(p + 28), xl = cd.readUInt16LE(p + 30), cl = cd.readUInt16LE(p + 32); let off = cd.readUInt32LE(p + 42);
    const name = cd.toString('utf8', p + 46, p + 46 + nl); let x = p + 46 + nl; const xe = x + xl;
    while (x + 4 <= xe) { const id = cd.readUInt16LE(x), sz = cd.readUInt16LE(x + 2); if (id === 1) { let q = x + 4; if (usize === 0xffffffff) { usize = Number(cd.readBigUInt64LE(q)); q += 8; } if (csize === 0xffffffff) { csize = Number(cd.readBigUInt64LE(q)); q += 8; } if (off === 0xffffffff) { off = Number(cd.readBigUInt64LE(q)); } } x += 4 + sz; }
    out.push({ name, method, crc, csize, usize, off }); p = xe + cl;
  }
  return out;
}
export async function readEntry(read, ent) {
  const h = await read(ent.off, ent.off + 30); if (h.readUInt32LE(0) !== 0x04034b50) throw new Error('zip: lokale kop ongeldig voor ' + ent.name);
  const start = ent.off + 30 + h.readUInt16LE(26) + h.readUInt16LE(28); const raw = await read(start, start + ent.csize);
  const data = ent.method === 0 ? raw : ent.method === 8 ? await inflateRaw(raw) : null; if (!data) throw new Error('zip: methode ' + ent.method + ' niet ondersteund');
  if (data.length !== ent.usize) throw new Error('zip: grootte klopt niet voor ' + ent.name);
  if (zlib.crc32 && zlib.crc32(data) >>> 0 !== ent.crc >>> 0) throw new Error('zip: CRC klopt niet voor ' + ent.name);
  return data;
}
