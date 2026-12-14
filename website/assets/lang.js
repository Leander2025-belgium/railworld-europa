// Taalkeuze voor taalonafhankelijke ingangen (/, /account/, /shop/): opgeslagen voorkeur, anders de browsertaal. Hash blijft behouden.
const L = ['nl', 'en', 'fr', 'de']; let pref = null; try { pref = localStorage.getItem('rw.lang'); } catch { }
const nav = (navigator.languages || [navigator.language || 'en']).map(x => x.slice(0, 2).toLowerCase()).find(x => L.includes(x));
const lang = L.includes(pref) ? pref : nav || 'en';
location.replace(`/${lang}/${document.body.dataset.target || ''}${location.search}${location.hash}`);
