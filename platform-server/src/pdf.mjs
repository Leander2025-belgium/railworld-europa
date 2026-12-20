// 9.7 Store 4.0 – minimale PDF-schrijver zonder afhankelijkheden (PDF 1.4, standaardlettertype Helvetica, WinAnsi-codering).
// Alleen tekst en lijnen; genoeg voor een bestelbevestiging. Tekens buiten WinAnsi worden vervangen door '?'.
const WIN = { 0x20ac: 0x80, 0x201a: 0x82, 0x201e: 0x84, 0x2026: 0x85, 0x2018: 0x91, 0x2019: 0x92, 0x201c: 0x93, 0x201d: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97, 0x2122: 0x99 };
export function winAnsi(s) {
  const out = []; for (const ch of String(s)) { const c = ch.codePointAt(0); if (c >= 0x20 && c < 0x7f) out.push(c); else if (c >= 0xa0 && c <= 0xff) out.push(c); else if (WIN[c]) out.push(WIN[c]); else if (c === 0x09) out.push(0x20); else out.push(0x3f); }
  // escape \ ( ) als PDF-tekenreeks; andere bytes rechtstreeks (latin1)
  return Buffer.from(out).toString('latin1').replace(/[\\()]/g, (m) => '\\' + m);
}
// Helvetica-tekenbreedtes (1/1000 em) voor ASCII 32..126; rest ≈ 556
const HW = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
export const textWidth = (s, size, bold = false) => { let w = 0; for (const ch of String(s)) { const c = ch.codePointAt(0); w += (c >= 32 && c <= 126 ? HW[c - 32] : 556) * (bold ? 1.05 : 1); } return w * size / 1000; };
export function wrap(s, size, max) { const out = []; for (const para of String(s).split('\n')) { let line = ''; for (const w of para.split(/\s+/)) { const t = line ? line + ' ' + w : w; if (textWidth(t, size) > max && line) { out.push(line); line = w; } else line = t; } out.push(line); } return out; }

// pages: [{ ops: [{ t:'text', x, y, s, size, bold, color:[r,g,b] } | { t:'line', x1,y1,x2,y2, w, color } | { t:'rect', x,y,w,h, color }] }]
export function buildPdf(pages, { title = 'Document', author = 'RailWorld Europe' } = {}) {
  const objs = []; const add = (s) => { objs.push(s); return objs.length; };
  const catalog = add(null), pagesObj = add(null), fontR = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'), fontB = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  const kids = [];
  for (const p of pages) {
    const c = []; const col = (a) => (a || [0, 0, 0]).map(v => (+v).toFixed(3)).join(' ');
    for (const o of p.ops) {
      if (o.t === 'text') c.push(`BT /${o.bold ? 'F2' : 'F1'} ${o.size || 10} Tf ${col(o.color)} rg ${(+o.x).toFixed(2)} ${(+o.y).toFixed(2)} Td (${winAnsi(o.s)}) Tj ET`);
      else if (o.t === 'line') c.push(`${col(o.color)} RG ${o.w || 0.5} w ${o.x1} ${o.y1} m ${o.x2} ${o.y2} l S`);
      else if (o.t === 'rect') c.push(`${col(o.color)} rg ${o.x} ${o.y} ${o.w} ${o.h} re f`);
    }
    const stream = Buffer.from(c.join('\n'), 'latin1'); const content = add(`<< /Length ${stream.length} >>\nstream\n${stream.toString('latin1')}\nendstream`);
    kids.push(add(`<< /Type /Page /Parent ${pagesObj} 0 R /MediaBox [0 0 595.28 841.89] /Resources << /Font << /F1 ${fontR} 0 R /F2 ${fontB} 0 R >> >> /Contents ${content} 0 R >>`));
  }
  objs[catalog - 1] = `<< /Type /Catalog /Pages ${pagesObj} 0 R >>`;
  objs[pagesObj - 1] = `<< /Type /Pages /Kids [${kids.map(k => k + ' 0 R').join(' ')}] /Count ${kids.length} >>`;
  const info = add(`<< /Title (${winAnsi(title)}) /Author (${winAnsi(author)}) /Producer (RailWorld platform-server) >>`);
  let out = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n'; const offs = [];
  objs.forEach((o, i) => { offs.push(Buffer.byteLength(out, 'latin1')); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = Buffer.byteLength(out, 'latin1');
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('');
  out += `trailer\n<< /Size ${objs.length + 1} /Root ${catalog} 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

// Bestelbevestiging (geen factuur): gegevens van de bestelling zoals opgeslagen, verkopergegevens uit de momentopname bij het bestellen.
const STATUS_NL = { awaiting_payment: 'Wacht op betaling', payment_received: 'Betaling ontvangen', license_active: 'Betaald – licentie actief', paid: 'Betaald', cancelled: 'Geannuleerd', canceled: 'Geannuleerd', expired: 'Vervallen', refunded: 'Terugbetaald', failed: 'Mislukt', pending: 'In behandeling', created: 'Aangemaakt' };
export function orderConfirmationPdf(o, { formatRef = (x) => x } = {}) {
  const ops = []; const M = 56; let y = 790; const W = 595.28 - 2 * M; const ins = o.instructions || {}; const seller = ins.seller || {};
  const money = (c, cur) => `${(c / 100).toFixed(2).replace('.', ',')} ${cur === 'EUR' ? '€' : cur}`;
  ops.push({ t: 'rect', x: 0, y: 800, w: 595.28, h: 42, color: [0.784, 0.063, 0.18] }, { t: 'text', x: M, y: 815, s: 'RailWorld Europe', size: 16, bold: true, color: [1, 1, 1] });
  y = 765; ops.push({ t: 'text', x: M, y, s: 'Bestelbevestiging', size: 20, bold: true }); y -= 16;
  ops.push({ t: 'text', x: M, y, s: 'Dit is een bevestiging van je bestelling, geen factuur.' + (o.test_mode ? ' TESTBESTELLING – geen echte verkoop.' : ''), size: 9, color: [0.36, 0.39, 0.45] }); y -= 26;
  const row = (k, v) => { ops.push({ t: 'text', x: M, y, s: k, size: 10, color: [0.36, 0.39, 0.45] }); for (const l of wrap(v ?? '–', 10, W - 170)) { ops.push({ t: 'text', x: M + 170, y, s: l, size: 10, bold: true }); y -= 15; } y -= 2; };
  row('Bestelnummer', o.order_no); row('Besteldatum', new Date(o.created_at).toISOString().slice(0, 10)); row('Product', o.product_snapshot?.name || o.product_id);
  row('Bedrag', money(o.amount_cents, o.currency)); row('Status', STATUS_NL[o.status] || o.status);
  if (o.confirmation_no) row('Betalingsbevestiging', o.confirmation_no);
  if (o.received_at) row('Betaling ontvangen', new Date(o.received_at).toISOString().slice(0, 10));
  y -= 6; ops.push({ t: 'line', x1: M, y1: y, x2: M + W, y2: y, w: 0.6, color: [0.85, 0.87, 0.9] }); y -= 22;
  if (o.status === 'awaiting_payment' && ins.iban) {
    ops.push({ t: 'text', x: M, y, s: 'Betalen via overschrijving', size: 13, bold: true }); y -= 20;
    row('Begunstigde', ins.beneficiary); row('IBAN', ins.ibanFormatted || ins.iban); if (ins.bic) row('BIC', ins.bic);
    row('Gestructureerde mededeling', o.payment_ref ? formatRef(o.payment_ref) : ins.reference); row('Te betalen binnen', `${ins.payWithinDays || 14} dagen na de bestelling`);
    y -= 4; for (const l of wrap('Gebruik exact deze mededeling, zodat je betaling automatisch aan je bestelling gekoppeld kan worden. De licentie wordt geactiveerd zodra de betaling handmatig is bevestigd.', 9, W)) { ops.push({ t: 'text', x: M, y, s: l, size: 9, color: [0.36, 0.39, 0.45] }); y -= 12; }
    y -= 12;
  }
  const sl = [seller.name, seller.address, seller.companyNo ? 'Ondernemingsnr. ' + seller.companyNo : null, seller.vatNo ? 'Btw ' + seller.vatNo : null, seller.email].filter(Boolean);
  if (sl.length) { ops.push({ t: 'text', x: M, y, s: 'Verkoper', size: 11, bold: true }); y -= 15; for (const l of sl) for (const w of wrap(l, 9, W)) { ops.push({ t: 'text', x: M, y, s: w, size: 9 }); y -= 12; } }
  if (ins.vatNote) { y -= 6; for (const l of wrap(ins.vatNote, 9, W)) { ops.push({ t: 'text', x: M, y, s: l, size: 9, color: [0.36, 0.39, 0.45] }); y -= 12; } }
  ops.push({ t: 'text', x: M, y: 40, s: `Aangemaakt op ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC`, size: 8, color: [0.5, 0.5, 0.5] });
  return buildPdf([{ ops }], { title: 'Bestelbevestiging ' + (o.order_no || '') });
}
