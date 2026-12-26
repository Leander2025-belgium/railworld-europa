import { _t } from '../core/i18n.js';
// 8.0 (P1): winkels met assortiment, openingsuren en een virtueel aankoopsysteem (spelgeld, geen echte betalingen).
// Winkeltype volgt uit de naam (bakker, koffie, kiosk, boekhandel, apotheek, supermarkt) of uit de plek (bordbistro/-restaurant).
// Portemonnee en gekochte artikelen staan in localStorage ('rw.wallet'); prijzen zijn indicatief, in de munt van het land.
const KEY = 'rw.wallet', START = 50;
export const CURRENCY = { CH: ['CHF', 1.0], DK: ['DKK', 7.45], default: ['€', 1] };
export const SHOP_TYPES = {
  bakery: { hours: [6, 20], items: [['Croissant', 1.6], ['Broodje kaas', 3.4], ['Pain au chocolat', 1.9], ['Appelflap', 2.2], ['Koffie', 2.6]] },
  coffee: { hours: [5.5, 21], items: [['Espresso', 2.2], ['Cappuccino', 3.4], ['Latte macchiato', 3.9], ['Muffin', 2.8], ['Thee', 2.4]] },
  kiosk: { hours: [5, 23], items: [['Krant', 3.1], ['Water 0,5 l', 2.2], ['Chocoladereep', 1.5], ['Kauwgom', 1.2], ['Tijdschrift', 5.9]] },
  books: { hours: [7, 20], items: [['Spoorwegatlas Europa', 24.9], ['Reisgids', 18.5], ['Roman (pocket)', 11.9], ['Kruiswoordboekje', 4.5]] },
  pharmacy: { hours: [8, 19], items: [['Pleisters', 3.9], ['Zonnecrème', 9.9], ['Hoofdpijntabletten', 5.5]] },
  market: { hours: [6, 22], items: [['Sandwich', 3.9], ['Fruitsalade', 3.2], ['Sap 0,33 l', 2.1], ['Chips', 1.9], ['Water 1,5 l', 1.4]] },
  bistro: { hours: [0, 24], onboard: true, items: [['Koffie', 3.6], ['Soep van de dag', 5.9], ['Croque monsieur', 6.9], ['Frisdrank', 3.4], ['Bier 0,33 l', 4.2]] },
  // 9.3: stadswinkels (soort uit Overture-categorie; namen fictief, prijzen indicatief, spelgeld)
  fashion: { hours: [10, 18], items: [['T-shirt', 19.9], ['Regenjas', 69], ['Pet', 14.5], ['Sjaal', 24.9], ['Sneakers', 79]] },
  electronics: { hours: [10, 18.5], items: [['Oortjes', 29.9], ['Powerbank', 24.9], ['USB-C-kabel', 12.9], ['Telefoonhoesje', 17.5]] },
  gifts: { hours: [10, 18], items: [['Postkaart', 1.2], ['Stripalbum', 13.5], ['Sleutelhanger', 4.9], ['Pralines 250 g', 12.5], ['Reisgids Kust', 16.9]] },
  bar: { hours: [11, 2], items: [['Pils 0,25 l', 3.0], ['Trappist 0,33 l', 5.2], ['Frisdrank', 2.9], ['Koffie', 2.8], ['Portie kaas', 7.5]] },
  eatery: { hours: [11.5, 22], items: [['Garnaalkroketten', 16.5], ['Mosselen met frieten', 27.5], ['Vispannetje', 24], ['Stoofvlees met frieten', 19.5], ['Dame blanche', 8.5]] },
  restaurant: { hours: [6, 23], onboard: true, items: [['Ontbijt', 11.9], ['Chili sin carne', 12.5], ['Schnitzel met frieten', 16.9], ['Salade', 10.9], ['Wijn 0,25 l', 7.5], ['Dessert', 5.9]] },
};
export function shopType(name = '', where = '') {
  const n = (name + ' ' + where).toLowerCase();
  if (/restaurant/.test(n)) return 'restaurant'; if (/bistro|café-bar|cafe-bar/.test(n)) return 'bistro';
  if (/bäck|bakker|boulang|bake|brot|pain|ditsch|kamps/.test(n)) return 'bakery'; if (/coffee|kaffee|koffie|café|cafe|starbucks|espresso/.test(n)) return 'coffee';
  if (/book|buch|boek|libr|relay|press|presse/.test(n)) return 'books'; if (/apothe|pharm/.test(n)) return 'pharmacy'; if (/spar|aldi|lidl|rewe|coop|migros|albert|delhaize|carrefour|7-eleven|market|markt/.test(n)) return 'market';
  return 'kiosk';
}
// open op uur h (0-24, mag fractioneel); nachtzaken over middernacht ondersteund
export function isOpen(type, h) { const T = SHOP_TYPES[type] || SHOP_TYPES.kiosk; const [a, b] = T.hours; h = ((h % 24) + 24) % 24; return a <= b ? h >= a && h < b : h >= a || h < b; }
const fmtH = (h) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`;
export const hoursText = (type) => { const [a, b] = (SHOP_TYPES[type] || SHOP_TYPES.kiosk).hours; return a === 0 && b === 24 ? '24/7' : `${fmtH(a)}–${fmtH(b)}`; };
export function currency(cc) { return CURRENCY[cc] || CURRENCY.default; }
export function catalog(type, cc) { const [sym, k] = currency(cc); return (SHOP_TYPES[type] || SHOP_TYPES.kiosk).items.map(([n, p]) => ({ name: n, price: Math.round(p * k * (sym === 'DKK' ? 1 : 10)) / (sym === 'DKK' ? 1 : 10), sym })); }
const read = () => { try { const w = JSON.parse(localStorage.getItem(KEY) || 'null'); if (w && typeof w.eur === 'number') return w; } catch (e) { /* leeg */ } return { eur: START, items: [] }; };
const write = (w) => { try { localStorage.setItem(KEY, JSON.stringify(w)); } catch (e) { /* privévenster */ } };
export const wallet = () => read();
export function resetWallet() { write({ eur: START, items: [] }); }
// koop een artikel; prijs in lokale munt wordt omgerekend naar euro-saldo
export function buy(type, cc, idx, hour, where = '') {
  if (!isOpen(type, hour)) return { ok: false, why: 'closed' }; const item = catalog(type, cc)[idx]; if (!item) return { ok: false, why: 'item' };
  const eur = Math.round(item.price / currency(cc)[1] * 100) / 100; const w = read(); if (w.eur < eur) return { ok: false, why: 'funds' };
  w.eur = Math.round((w.eur - eur) * 100) / 100; w.items = [...(w.items || []), { n: item.name, at: where, p: eur }].slice(-40); w.tx = [...(w.tx || []), { a: -eur, l: _t(item.name) + (where ? ' · ' + where : ''), c: 'shop' }].slice(-200); write(w); return { ok: true, item, eur, balance: w.eur };
}
