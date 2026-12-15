// 9.6.2 Intelligent Station Displays: grote vertrekborden in de hal en perronschermen (DSA), per land een herkenbare stijl.
// Gegevens komen uit game.departures() (= het echte AI-verkeer, of Live-gegevens), nooit verzonnen.
// Inhoud per rij (boardRows) is een zuivere functie → testbaar; tekenen gebeurt op de canvas van het bord.
import { stationLangs } from '../gameplay/announce.js';

export const BOARD_STYLES = {
  BE: { id: 'BE', bg: '#0b2c63', alt: '#0e3473', head: '#9fc0ff', fg: '#ffffff', warn: '#ffd400', bad: '#ff5a4f', font: 'Arial' },          // donkerblauw, wit, gele vertraging
  NL: { id: 'NL', bg: '#003082', alt: '#0a3a8f', head: '#ffc917', fg: '#ffffff', warn: '#ffc917', bad: '#ff6b5a', font: 'Arial' },          // NS-blauw met gele kop
  DE: { id: 'DE', bg: '#f4f5f7', alt: '#e6e9ee', head: '#0a2a5c', fg: '#0a1e3c', warn: '#d0021b', bad: '#d0021b', font: 'Arial', light: true }, // licht bord, donkerblauwe tekst, rode afwijkingen
  FR: { id: 'FR', bg: '#06121f', alt: '#0a1b2e', head: '#f2c200', fg: '#f2c200', warn: '#ffffff', bad: '#ff5a4f', font: 'Arial' },          // donker met gele letters
  XX: { id: 'XX', bg: '#0b2c63', alt: '#0e3473', head: '#9fc0ff', fg: '#ffffff', warn: '#ffd400', bad: '#ff5a4f', font: 'Arial' },
};
const CC = { BE: 'BE', LU: 'BE', NL: 'NL', DE: 'DE', AT: 'DE', CH: 'DE', FR: 'FR' };
export const boardStyle = (st) => BOARD_STYLES[CC[st?.cc] || 'XX'];

const W = {
  nl: { from: 'Herkomst', arrived: 'Aangekomen', dep: 'Vertrek', arr: 'Aankomst', time: 'Uur', train: 'Trein', dest: 'Bestemming', track: 'Spoor', via: 'via', cancelled: 'Afgeschaft', change: 'Spoorwijziging', delay: 'min vertraging', arriving: 'Trein komt binnen', boarding: 'Instappen', next: 'Volgende', none: 'Geen vertrekken', keep: 'Blijf achter de witte lijn', ontime: 'Op tijd' },
  fr: { from: 'Provenance', arrived: 'Arrivé', dep: 'Départs', arr: 'Arrivées', time: 'Heure', train: 'Train', dest: 'Destination', track: 'Voie', via: 'via', cancelled: 'Supprimé', change: 'Changement de voie', delay: 'min de retard', arriving: 'Train à l’approche', boarding: 'Embarquement', next: 'Suivant', none: 'Aucun départ', keep: 'Éloignez-vous de la bordure du quai', ontime: 'À l’heure' },
  de: { from: 'Von', arrived: 'Angekommen', dep: 'Abfahrt', arr: 'Ankunft', time: 'Zeit', train: 'Zug', dest: 'Ziel', track: 'Gleis', via: 'über', cancelled: 'Fällt aus', change: 'Gleiswechsel', delay: 'Min. später', arriving: 'Zug fährt ein', boarding: 'Einsteigen', next: 'Danach', none: 'Keine Abfahrten', keep: 'Bitte zurückbleiben', ontime: 'Pünktlich' },
  en: { from: 'From', arrived: 'Arrived', dep: 'Departures', arr: 'Arrivals', time: 'Time', train: 'Train', dest: 'Destination', track: 'Platform', via: 'via', cancelled: 'Cancelled', change: 'Platform change', delay: 'min late', arriving: 'Train approaching', boarding: 'Boarding', next: 'Next', none: 'No departures', keep: 'Stand behind the yellow line', ontime: 'On time' },
};
export function boardWords(st) { const L = stationLangs(st || {}); return { a: W[L[0]] || W.en, b: L[1] && W[L[1]] ? W[L[1]] : null, lang: L[0] in W ? L[0] : 'en' }; }
export const hm = (t) => { t = Math.floor(((t % 86400) + 86400) % 86400); return String(Math.floor(t / 3600)).padStart(2, '0') + ':' + String(Math.floor(t / 60) % 60).padStart(2, '0'); };

// rij voor één vertrek: tijd, verwachte tijd, trein, bestemming, via, spoor, status-tekst + kleur
export function boardRow(dp, words, mode = 'dep') {
  const w = words.a, delayMin = Math.round((dp.delay || 0) / 60);
  let status = null, tone = null;
  if (dp.cancelled) { status = w.cancelled; tone = 'bad'; }
  else if (mode === 'arr' && dp.boarding) { status = w.arrived; tone = 'ok'; }
  else if (dp.changedFrom) { status = `${w.change} → ${dp.track}`; tone = 'warn'; }
  else if (dp.arriving) { status = w.arriving; tone = 'warn'; }
  else if (dp.boarding) { status = w.boarding; tone = 'ok'; }
  else if (delayMin >= 2) { status = `+${delayMin} ${w.delay}`; tone = 'warn'; }
  return { time: hm(dp.time), expected: !dp.cancelled && delayMin >= 2 ? hm(dp.time + dp.delay) : null, arr: dp.arr != null ? hm(dp.arr) : null, train: dp.train, dest: dp.dest, via: dp.via ? `${w.via} ${dp.via}` : '', track: String(dp.track ?? ''), status, tone, delayMin, cancelled: !!dp.cancelled };
}
export function boardRows(deps, words, n = 9, mode = 'dep') { return deps.slice(0, n).map(d => boardRow(d, words, mode)); }

function fitText(c, txt, maxW) { if (!txt) return ''; if (c.measureText(txt).width <= maxW) return txt; let s = txt; while (s.length > 2 && c.measureText(s + '…').width > maxW) s = s.slice(0, -1); return s + '…'; }
function toneCol(S, tone) { return tone === 'bad' ? S.bad : tone === 'warn' ? S.warn : tone === 'ok' ? (S.light ? '#0a7a2f' : '#7dff9a') : S.fg; }

// groot hal-/overzichtsbord (1024 × 512): titel, klok, kolommen, tot 9 vertrekken; afwisselend via-regels
export function drawHallBoard(c, Wd, H, deps, st, now, live, tReal = 0, mode = 'dep') {
  const S = boardStyle(st), words = boardWords(st), w = words.a; const rows = boardRows(deps, words, 8, mode); const A = mode === 'arr';
  c.fillStyle = S.bg; c.fillRect(0, 0, Wd, H); c.textBaseline = 'alphabetic';
  c.fillStyle = S.head; c.font = `bold 36px ${S.font}`; c.textAlign = 'left'; c.fillText(words.b ? `${A ? w.arr : w.dep} / ${A ? words.b.arr : words.b.dep}` : (A ? w.arr : w.dep), 24, 48);
  c.textAlign = 'right'; c.fillStyle = S.fg; c.font = `bold 38px ${S.font}`; c.fillText(hm(now) + ':' + String(Math.floor(((now % 60) + 60) % 60)).padStart(2, '0'), Wd - 24, 48);
  if (live) { c.font = `bold 18px ${S.font}`; c.fillStyle = live.kind === 'realtime' ? S.warn : S.head; c.fillText((live.kind === 'realtime' ? '● LIVE ' : '○ ') + (live.source || ''), Wd - 220, 48); }
  c.textAlign = 'left'; c.font = `20px ${S.font}`; c.fillStyle = S.head; c.fillText(w.time, 24, 84); c.fillText(w.train, 150, 84); c.fillText(A ? w.from : w.dest, 330, 84); c.textAlign = 'right'; c.fillText(w.track, Wd - 24, 84); c.textAlign = 'left';
  const showVia = Math.floor(tReal / 4) % 2 === 1; // om de 4 s afwisselend: status ↔ tussenstations
  if (!rows.length) { c.fillStyle = S.fg; c.font = `bold 30px ${S.font}`; c.fillText(w.none, 24, 150); return rows; }
  rows.forEach((r, i) => {
    const y = 124 + i * 48; c.fillStyle = i % 2 ? S.alt : S.bg; c.fillRect(0, y - 32, Wd, 48);
    c.fillStyle = r.cancelled ? S.bad : S.fg; c.font = `bold 28px ${S.font}`; c.fillText(r.time, 24, y);
    if (r.expected) { c.fillStyle = S.warn; c.font = `bold 18px ${S.font}`; c.fillText(r.expected, 100, y - 8); }
    c.fillStyle = S.fg; c.font = `bold 24px ${S.font}`; c.fillText(fitText(c, r.train, 170), 150, y);
    c.font = `bold 28px ${S.font}`; c.fillText(fitText(c, r.dest, 400), 330, y);
    if (r.cancelled) { c.strokeStyle = S.bad; c.lineWidth = 3; c.beginPath(); c.moveTo(330, y - 9); c.lineTo(330 + Math.min(400, c.measureText(r.dest).width), y - 9); c.stroke(); }
    c.font = `18px ${S.font}`; const sub = r.status && !(showVia && r.via) ? r.status : r.via; c.fillStyle = r.status && sub === r.status ? toneCol(S, r.tone) : S.head; c.fillText(fitText(c, sub, 500), 740 - 0, y - 6 + 0);
    c.textAlign = 'right'; c.font = `bold 30px ${S.font}`; c.fillStyle = r.status && r.tone === 'warn' && /→/.test(r.status) ? S.warn : S.fg; c.fillText(r.track, Wd - 24, y); c.textAlign = 'left';
  });
  return rows;
}
// perronscherm (1024 × 200) voor één spoor: eerstvolgende trein groot, daaronder de volgende; binnenrijdend knippert
export function drawPlatformBoard(c, Wd, H, deps, st, trackNo, now, tReal = 0) {
  const S = boardStyle(st), words = boardWords(st), w = words.a; const rows = boardRows(deps, words, 2);
  c.fillStyle = S.bg; c.fillRect(0, 0, Wd, H); c.textBaseline = 'alphabetic'; c.textAlign = 'left';
  c.textAlign = 'right'; c.font = `bold 88px ${S.font}`; c.fillStyle = S.fg; c.fillText(String(trackNo), Wd - 20, 112); c.font = `18px ${S.font}`; c.fillStyle = S.head; c.fillText(w.track, Wd - 20, 26); c.textAlign = 'left';
  const r = rows[0];
  if (!r) { c.fillStyle = S.fg; c.font = `bold 40px ${S.font}`; c.fillText(`${w.track} ${trackNo}`, 24, 70); c.font = `24px ${S.font}`; c.fillStyle = S.head; c.fillText(hm(now), 24, 120); return rows; }
  c.fillStyle = r.cancelled ? S.bad : S.fg; c.font = `bold 50px ${S.font}`; c.fillText(r.time, 24, 66);
  if (r.expected) { c.fillStyle = S.warn; c.font = `bold 26px ${S.font}`; c.fillText(r.expected, 24, 98); }
  c.fillStyle = S.fg; c.font = `bold 30px ${S.font}`; c.fillText(fitText(c, r.train, 220), 200, 40);
  c.font = `bold 52px ${S.font}`; c.fillText(fitText(c, r.dest, Wd - 200 - 190), 200, 96);
  c.font = `22px ${S.font}`; c.fillStyle = S.head; c.fillText(fitText(c, r.via, Wd - 200 - 190), 200, 128);
  if (r.status) { const blink = r.tone === 'warn' && /komt|approach|fährt|approche/i.test(r.status) ? Math.floor(tReal * 2) % 2 === 0 : true; c.fillStyle = toneCol(S, r.tone); c.fillRect(0, 140, Wd - 180, 30); if (blink) { c.fillStyle = S.light ? '#ffffff' : S.bg; c.font = `bold 22px ${S.font}`; c.fillText(fitText(c, r.status, Wd - 210), 24, 163); } }
  const n2 = rows[1]; if (n2) { c.fillStyle = S.head; c.font = `19px ${S.font}`; c.fillText(fitText(c, `${w.next}: ${n2.time} ${n2.train} → ${n2.dest}${n2.status ? ' · ' + n2.status : ''}`, Wd - 40), 24, 192); }
  return rows;
}
