import { fmt, _t } from '../core/i18n.js';
// 9.3: Economy 1.0 – uitsluitend VIRTUEEL spelgeld. Geen echte betalingen, geen gokmechanismen, geen microtransacties,
// geen aankopen met echt geld. Eén portemonnee voor winkels (shops.js), tickets, hotel en woning; transacties worden
// lokaal bewaard (localStorage 'rw.wallet', compatibel met 8.0/9.2: { eur, items }) en meegenomen in savegames.
// Voorbereid op Career 9.4 (inkomsten uit diensten): earn() met categorie 'job'.
const KEY = 'rw.wallet', START = 50, START_93 = 1500; // 9.3: startkapitaal in spelgeld voor kamer/huur (eenmalig, zie grant93)
const read = () => { try { const w = JSON.parse(localStorage.getItem(KEY) || 'null'); if (w && typeof w.eur === 'number') { w.items ||= []; w.tx ||= []; return w; } } catch (e) { /* leeg */ } return { eur: START, items: [], tx: [] }; };
const write = (w) => { try { localStorage.setItem(KEY, JSON.stringify(w)); } catch (e) { /* privévenster */ } };
const r2 = (x) => Math.round(x * 100) / 100;
export const balance = () => read().eur;
export const transactions = (n = 30) => read().tx.slice(-n).reverse();
// betalen met spelgeld; faalt (zonder wijziging) bij onvoldoende saldo
export function pay(eur, label, cat = 'shop', time = null) {
  eur = r2(eur); if (!(eur >= 0)) return { ok: false, why: 'amount' }; const w = read(); if (w.eur + 1e-9 < eur) return { ok: false, why: 'funds', balance: w.eur };
  w.eur = r2(w.eur - eur); w.tx = [...w.tx, { a: -eur, l: label, c: cat, t: time }].slice(-200); write(w); return { ok: true, eur, balance: w.eur };
}
export function earn(eur, label, cat = 'job', time = null) { eur = r2(eur); if (!(eur > 0)) return { ok: false }; const w = read(); w.eur = r2(w.eur + eur); w.tx = [...w.tx, { a: eur, l: label, c: cat, t: time }].slice(-200); write(w); return { ok: true, balance: w.eur }; }
// eenmalig startkapitaal 9.3 (open wereld: kamer, huur, tickets); spelgeld, niet koopbaar
export function grant93() { const w = read(); if (w.g93) return false; w.g93 = 1; w.eur = r2(w.eur + START_93 - START); w.tx = [...w.tx, { a: START_93 - START, l: _t('Startkapitaal open wereld (spelgeld)'), c: 'grant' }]; write(w); return true; }
// savegame: portemonnee meenemen en terugzetten
export const snapshot = () => read();
export function restore(w) { if (w && typeof w.eur === 'number') write({ eur: w.eur, items: w.items || [], tx: w.tx || [], g93: w.g93 }); }
/* RC2: bedragen in de notatie van de gekozen taal (nl-BE/fr-BE: € 12,50 · de-DE: 12,50 € · en-GB: €12.50) */
export const fmtEur = (x) => fmt.money(Math.round(x * 100) / 100);
