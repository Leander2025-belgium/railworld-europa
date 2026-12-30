// 9.6.2 Dynamic Train Displays: bestemmingsborden voor, zijkant en binnen, gekoppeld aan de dienstregeling en de treinstatus.
// Inhoud (displayContent) is een zuivere functie van rit + treinstatus → testbaar zonder browser.
// Weergave: tekst op een laag-resolutie raster (de LED-matrix) en daarna punt voor punt opgeschaald → echte LED-puntjes.
// Stijlen per land (herkenbaar, geen exacte namaak van een fabrikant):
//   BE (NMBS): amber LED, categorie in een amber vak;   NL (NS): witte LED, gele categoriebadge met blauwe tekst;
//   DE (DB):   oranje LED, lijn in omgekeerd vak, tijd rechts; FR (SNCF): wit-blauw TFT-achtig (geen puntjes), blauwe band.
import { stationLangs } from '../gameplay/announce.js';

export const DISPLAY_STYLES = {
  BE: { id: 'BE', fg: '#ffb21e', bg: '#070503', dim: '#2a1a05', dot: true, badgeBg: '#ffb21e', badgeFg: '#070503', band: null },
  NL: { id: 'NL', fg: '#f3f5f7', bg: '#04060a', dim: '#1b1e24', dot: true, badgeBg: '#ffc917', badgeFg: '#003082', band: null },
  DE: { id: 'DE', fg: '#ff8c1f', bg: '#060504', dim: '#2a1606', dot: true, badgeBg: null, badgeFg: null, invert: true, band: null },
  FR: { id: 'FR', fg: '#eef6ff', bg: '#0a1426', dim: '#14223a', dot: false, badgeBg: '#0088ce', badgeFg: '#ffffff', band: '#0088ce' },
  XX: { id: 'XX', fg: '#ffb21e', bg: '#070503', dim: '#2a1a05', dot: true, badgeBg: null, badgeFg: null, band: null },
};
const PREFIX = [
  [/^nmbs_|^am\d|^hle/, 'BE'],
  [/^ns_|^arriva_|^keolis_/, 'NL'],
  [/^sncf_|^tgv|^ouigo|^ter_|^eurostar/, 'FR'],
  [/^db_|^br\d|^ice|^desiro|^talent|^coradia|^lint|^mireo|^kiss|^flirt|^ic2|^ic101|^re146|^ec_|^nightjet/, 'DE'],
];
const CC_STYLE = { BE: 'BE', LU: 'BE', NL: 'NL', DE: 'DE', AT: 'DE', CH: 'DE', FR: 'FR' };
export function styleFor(specId, cc) {
  const id = String(specId || '').toLowerCase(); for (const [re, s] of PREFIX) if (re.test(id)) return DISPLAY_STYLES[s];
  return DISPLAY_STYLES[CC_STYLE[cc] || 'XX'];
}

// teksten per taal (de taal van het treinscherm volgt het station waar de trein naartoe rijdt; BE-treinen in Brussel: FR)
const TXT = {
  nl: { next: 'Volgende halte', via: 'via', delay: 'vertraging', min: 'min', terminus: 'Eindstation', end: 'Deze trein eindigt hier', notIn: 'Niet instappen', oos: 'Buiten dienst', newDest: 'Nieuwe bestemming', arr: 'Aankomst', ontime: 'op tijd', to: 'naar' },
  fr: { next: 'Prochain arrêt', via: 'via', delay: 'retard', min: 'min', terminus: 'Terminus', end: 'Ce train se termine ici', notIn: 'Ne pas monter', oos: 'Hors service', newDest: 'Nouvelle destination', arr: 'Arrivée', ontime: 'à l’heure', to: 'vers' },
  de: { next: 'Nächster Halt', via: 'über', delay: 'Verspätung', min: 'Min.', terminus: 'Endstation', end: 'Dieser Zug endet hier', notIn: 'Nicht einsteigen', oos: 'Nicht einsteigen', newDest: 'Neues Fahrtziel', arr: 'Ankunft', ontime: 'pünktlich', to: 'nach' },
  en: { next: 'Next stop', via: 'via', delay: 'delay', min: 'min', terminus: 'Terminus', end: 'This train terminates here', notIn: 'Do not board', oos: 'Not in service', newDest: 'New destination', arr: 'Arrival', ontime: 'on time', to: 'to' },
};
const LANG_OF_STYLE = { BE: 'nl', NL: 'nl', DE: 'de', FR: 'fr', XX: 'en' };
export function displayLang(style, st) {
  const L = st ? stationLangs(st) : null; const l = L && L[0];
  if (l && TXT[l]) return l; return LANG_OF_STYLE[style.id] || 'en';
}
const shortName = (n) => String(n || '').replace(/ Hbf$/, ' Hbf').replace(/\s*\(.*\)$/, '');
const hm = (t) => { t = Math.floor(((t % 86400) + 86400) % 86400); return String(Math.floor(t / 3600)).padStart(2, '0') + ':' + String(Math.floor(t / 60) % 60).padStart(2, '0'); };

// zuivere inhoud: rit (run), status { stopIdx, state, delay (s), dwelling }, soort 'front' | 'side' | 'inside'
export function displayContent(run, status, kind, now, lang = 'nl') {
  const L = TXT[lang] || TXT.en, stops = run?.stops || [], k = Math.max(0, status?.stopIdx ?? 0);
  const idp = String(run?.id || '').split(' '), useId = !run?.num; // speler-/extra ritten (num 0): categorie en nummer uit de rit-id
  const cat = String((useId ? idp[0] : run?.product) || idp[0] || '').trim(), num = useId ? idp.slice(1).join(' ') : String(run.num);
  const dest = shortName(run?.dest || (stops.length ? stops[stops.length - 1].name : ''));
  const delayMin = Math.max(0, Math.round((status?.delay || 0) / 60));
  const ended = stops.length > 0 && k >= stops.length && status?.state !== 'run';
  const atTerminus = stops.length > 0 && k === stops.length - 1 && status?.state === 'dwell';
  const next = stops[k] || null; const viaList = stops.slice(k + (status?.state === 'dwell' ? 1 : 0), stops.length - 1).map(s => shortName(s.name));
  const changed = run?.destPlanned && run.destPlanned !== run.dest ? shortName(run.destPlanned) : null;
  if (run?.freight) return { kind, badge: null, lines: [L.oos], scroll: '' };
  if (run?.cancelled || ended || atTerminus) {
    const msg = atTerminus ? L.end : L.notIn; return { kind, badge: null, lines: kind === 'inside' ? [atTerminus ? `${L.terminus}: ${dest}` : msg, msg] : [msg], scroll: '', terminus: atTerminus };
  }
  const via = viaList.length ? `${L.via} ${viaList.slice(0, 6).join(' – ')}` : '';
  const delayTxt = delayMin >= 2 ? `+${delayMin} ${L.min} ${L.delay}` : '';
  if (kind === 'front') return { kind, badge: cat ? (num && cat.length <= 3 ? `${cat} ${num}`.slice(0, 9) : cat.slice(0, 6)) : null, lines: [dest], pages: changed ? [[`${L.newDest}:`], [dest]] : via ? [[dest], [via]] : [[dest]], scroll: '' };
  if (kind === 'side') return { kind, badge: cat ? `${cat} ${num}`.trim() : null, lines: [dest], scroll: [changed ? `${L.newDest}: ${dest}` : '', via, delayTxt].filter(Boolean).join('   ·   ') };
  // binnen: bovenste regel volgende halte (bij stilstand de huidige), onderste regel lichtkrant met tussenstations, vertraging, aankomst
  const top = status?.state === 'dwell' && next ? shortName(next.name) : next ? `${L.next}: ${shortName(next.name)}` : dest;
  const arr = stops.length ? stops[stops.length - 1].arr : null;
  const scroll = [`${cat} ${num} ${L.to} ${dest}`.trim(), changed ? `${L.newDest}: ${dest}` : '', via, delayTxt || (arr != null ? `${L.arr} ${dest} ${hm(arr + (status?.delay || 0))}` : ''), next && k === stops.length - 1 ? `${L.terminus}: ${dest}` : ''].filter(Boolean).join('   ·   ');
  return { kind, badge: null, lines: [top], scroll, clock: hm(now) };
}

// ---------- tekenen ----------
// LED-matrix: rasterbreedte cols × rows (bv. 160 × 16 voor de kop). Tekst wordt op dat raster gezet en per punt getekend.
const _ras = typeof document !== 'undefined' ? document.createElement('canvas') : null;
function rasterText(cols, rows, draw) {
  _ras.width = cols; _ras.height = rows; const g = _ras.getContext('2d', { willReadFrequently: true }); g.clearRect(0, 0, cols, rows); g.fillStyle = '#fff'; g.textBaseline = 'middle'; draw(g);
  return g.getImageData(0, 0, cols, rows).data;
}
function pixelFont(px) { return `bold ${px}px "Courier New", monospace`; }
export function drawDisplay(ctx, W, H, content, style, t) {
  const S = style, rows = content.kind === 'front' ? 16 : 20, cols = Math.round(rows * W / H);
  ctx.fillStyle = S.bg; ctx.fillRect(0, 0, W, H);
  const cell = W / cols;
  if (!S.dot) { // FR: TFT-achtig, vloeiende letters, blauwe band links
    if (S.band) { ctx.fillStyle = S.band; ctx.fillRect(0, 0, Math.round(W * 0.03), H); }
    ctx.fillStyle = S.fg; ctx.textBaseline = 'middle';
    const page = pageOf(content, t);
    if (content.badge) { ctx.fillStyle = S.badgeBg; const bw = H * 1.6; ctx.fillRect(W * 0.04, H * 0.15, bw, H * 0.7); ctx.fillStyle = S.badgeFg; ctx.font = `bold ${Math.round(H * 0.32)}px Arial`; ctx.textAlign = 'center'; ctx.fillText(content.badge.slice(0, 8), W * 0.04 + bw / 2, H / 2); ctx.textAlign = 'left'; }
    const x0 = content.badge ? W * 0.04 + H * 1.8 : W * 0.05; ctx.fillStyle = S.fg;
    if (content.scroll && content.kind !== 'front') { ctx.font = `bold ${Math.round(H * 0.36)}px Arial`; ctx.fillText(page[0], x0, H * 0.32); ctx.save(); ctx.beginPath(); ctx.rect(x0, H * 0.55, W - x0, H * 0.45); ctx.clip(); ctx.font = `${Math.round(H * 0.28)}px Arial`; const tw = ctx.measureText(content.scroll).width; const off = scrollOff(t, tw, W - x0); ctx.fillStyle = '#9fc7ff'; ctx.fillText(content.scroll, x0 + off, H * 0.76); ctx.restore(); }
    else { ctx.font = `bold ${Math.round(H * (page.length > 1 ? 0.34 : 0.5))}px Arial`; page.forEach((ln, i) => ctx.fillText(ln, x0, page.length > 1 ? H * (0.3 + i * 0.42) : H / 2)); }
    if (content.clock) { ctx.font = `bold ${Math.round(H * 0.3)}px Arial`; ctx.textAlign = 'right'; ctx.fillStyle = S.fg; ctx.fillText(content.clock, W - W * 0.02, H * 0.32); ctx.textAlign = 'left'; }
    return;
  }
  // dot-matrix
  const page = pageOf(content, t);
  const data = rasterText(cols, rows, (g) => {
    let x = 1;
    if (content.badge) { const bw = Math.min(cols * 0.28, content.badge.length * rows * 0.42 + 4); if (S.invert || S.badgeBg) { g.fillRect(x, 1, bw, rows - 2); g.globalCompositeOperation = 'destination-out'; } g.font = pixelFont(Math.round(rows * 0.62)); g.fillText(content.badge, x + 2, rows / 2 + 0.5); g.globalCompositeOperation = 'source-over'; x += bw + 3; }
    if (content.scroll && content.kind !== 'front') {
      g.font = pixelFont(Math.round(rows * 0.5)); g.fillText(page[0], x, rows * 0.27);
      g.save(); g.beginPath(); g.rect(x, rows * 0.52, cols - x, rows * 0.48); g.clip(); g.font = pixelFont(Math.round(rows * 0.42)); const tw = g.measureText(content.scroll).width; g.fillText(content.scroll, x + Math.round(scrollOff(t, tw, cols - x)), rows * 0.77); g.restore();
      if (content.clock) { g.font = pixelFont(Math.round(rows * 0.42)); g.textAlign = 'right'; g.fillText(content.clock, cols - 1, rows * 0.27); g.textAlign = 'left'; }
    } else {
      const sz = page.length > 1 ? 0.46 : 0.78; g.font = pixelFont(Math.round(rows * sz));
      page.forEach((ln, i) => { let txt = ln; while (txt.length > 3 && g.measureText(txt).width > cols - x - 1) txt = txt.slice(0, -1); g.fillText(txt, x, page.length > 1 ? rows * (0.27 + i * 0.5) : rows / 2 + 0.5); });
    }
  });
  const r = cell * 0.36;
  ctx.fillStyle = S.dim; for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i += 1) { /* gedoofde leds: subtiel raster */ if ((i + j) % 2) continue; ctx.fillRect(i * cell + cell * 0.3, j * cell + cell * 0.3, cell * 0.4, cell * 0.4); }
  const badgeCols = content.badge ? Math.min(cols * 0.28, content.badge.length * rows * 0.42 + 4) + 1 : 0;
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const a = data[(j * cols + i) * 4 + 3]; if (a < 90) continue;
    ctx.fillStyle = S.badgeBg && i < badgeCols ? S.badgeBg : S.fg; ctx.beginPath(); ctx.arc(i * cell + cell / 2, j * cell + cell / 2, r, 0, Math.PI * 2); ctx.fill();
  }
}
// wisselende pagina's (kop: bestemming ↔ via) om de 3 s; lichtkrant: 30 px/s, start rechts, herhaalt
function pageOf(c, t) { if (c.pages && c.pages.length > 1) return c.pages[Math.floor(t / 3) % c.pages.length]; return (c.pages ? c.pages[0] : c.lines) || []; } // 10.2: bord zonder tekst (nog geen dienst) gaf een TypeError in rasterText
export function scrollOff(t, textW, boxW) { const speed = Math.max(18, boxW / 7), span = textW + boxW * 0.6; return boxW - ((t * speed) % (span + boxW)); }
// automatische helderheid: overdag fel (zonlicht), 's nachts gedimd tegen verblinding; tunnels tellen als nacht
export function displayBrightness(night) { return 1.25 - Math.min(1, Math.max(0, night)) * 0.6; }
