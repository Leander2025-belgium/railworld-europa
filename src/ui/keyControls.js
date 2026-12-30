// 6.0: rijbediening met pijltjestoetsen (alle treintypes), aanpasbare toetsbindingen en een permanente toetsenbalk onderaan.
// ↑ tractie+ · ↓ rem+ · → tractie− · ← rem− · spatie noodrem. WASD blijft als tweede binding (W tractie+, S tractie−, D rem+, A rem−).
// Werkt met KeyboardEvent.code, dus gelijk op Windows en macOS (ook op AZERTY/QWERTZ: de fysieke toetspositie telt).
import { _t, trMap } from '../core/i18n.js';
import { icon } from './icons.js';
import { settings, saveSettings } from '../core/settings.js';

// sneltoetsen in de cabine (functie per fysieke toets); de rijfuncties hierboven hebben voorrang
export const DRIVER_KEYS = { KeyQ: 'pzbWachsam', KeyR: 'pzbFrei', KeyF: 'sifa', KeyH: 'horn', KeyV: 'reverser', KeyP: 'panto', KeyO: 'mainSwitch', KeyL: 'lights', KeyN: 'dimmer', KeyI: 'wipers', KeyK: 'afb', PageUp: 'afbUp', PageDown: 'afbDown', NumpadAdd: 'afbUp', NumpadSubtract: 'afbDown', KeyJ: 'injector', KeyG: 'firing', KeyU: 'autoFireman', KeyB: 'pzbBefehl', Digit0: 'sanding', Digit7: 'switchNext', Digit8: 'couple', Digit9: 'uncouple', Digit6: 'cabChange', KeyY: 'walk', Digit1: 'battery', Digit2: 'cabActivate', Digit3: 'auxCompressor', Digit4: 'brakeTest', Digit5: 'compressor', KeyX: 'hvac', BracketRight: 'hvacUp', BracketLeft: 'hvacDown', PadA: 'horn', PadB: 'emergency', PadY: 'pzbWachsam', PadLB: 'pzbFrei', PadRB: 'sifa' };
export const KEY_ACTIONS = ['tracUp', 'brakeUp', 'tracDn', 'brakeDn', 'emergency'];
export const DEFAULT_KEYS = { tracUp: ['ArrowUp', 'KeyW'], brakeUp: ['ArrowDown', 'KeyD'], tracDn: ['ArrowRight', 'KeyS'], brakeDn: ['ArrowLeft', 'KeyA'], emergency: ['Space'] };
const LABEL = trMap({ tracUp: 'Tractie +', brakeUp: 'Rem +', tracDn: 'Tractie −', brakeDn: 'Rem −', emergency: 'Noodrem' });
const SYM = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Space: 'Spatie' }; /* 'Spatie' wordt in keyName() vertaald */
export const keyName = (c) => (SYM[c] ? _t(SYM[c]) : '') || (c || '').replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Num ');

export function keysFor(action) { const k = settings.keys && settings.keys[action]; return Array.isArray(k) && k.length ? k : DEFAULT_KEYS[action]; }
export const virtualCode = (action) => 'VK_' + action; // muisklik op de toetsenbalk
export function allBoundKeys() { return new Set(KEY_ACTIONS.flatMap(keysFor)); }
export function setBinding(action, slot, code) {
  const cur = { ...DEFAULT_KEYS, ...(settings.keys || {}) }; const list = [...(cur[action] || [])]; list[slot] = code;
  for (const a of KEY_ACTIONS) if (a !== action) cur[a] = (cur[a] || []).filter(c => c !== code); // één toets = één functie
  cur[action] = list.filter(Boolean); settings.keys = cur; saveSettings();
}
export function resetBindings() { settings.keys = null; saveSettings(); }

// toetsenbalk onderaan het scherm: vier pijltjestoetsen + noodrem, oplichtend bij indrukken, klikbaar, met tractie-/rempercentage
export function mountKeyBar(parent, input) {
  let bar = document.getElementById('keyBar'); if (bar) { relabelKeyBar(); return bar; }
  bar = document.createElement('div'); bar.id = 'keyBar';
  bar.innerHTML = `<div class="kbPct"><span>${_t('Tractie')}</span><b id="kbTrac">0%</b><i><em id="kbTracBar"></em></i></div>` +
    ['brakeDn', 'tracUp', 'brakeUp', 'tracDn', 'emergency'].map(a => `<button class="kbKey${a === 'emergency' ? ' kbEm' : ''}" data-act="${a}"><kbd></kbd><small>${LABEL[a]}</small></button>`).join('') +
    `<div class="kbPct"><span>${_t('Rem')}</span><b id="kbBrake">0%</b><i><em id="kbBrakeBar" class="br"></em></i></div>`;
  parent.appendChild(bar);
  for (const b of bar.querySelectorAll('.kbKey')) { const a = b.dataset.act, v = virtualCode(a);
    const on = (e) => { e.preventDefault(); input.setVirtual(v, true); b.setPointerCapture?.(e.pointerId); }, off = () => input.setVirtual(v, false);
    b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('lostpointercapture', off); }
  refreshKeyBar(); return bar;
}
export function refreshKeyBar() { const bar = document.getElementById('keyBar'); if (!bar) return; for (const b of bar.querySelectorAll('.kbKey')) b.querySelector('kbd').textContent = keyName(keysFor(b.dataset.act)[0]); }
export function updateKeyBar(state) { // state = { trac 0..1, brake 0..1, held: {action: bool}, visible }
  const bar = document.getElementById('keyBar'); if (!bar) return; bar.hidden = !state.visible; document.body.classList.toggle('kbOn', !!state.visible); if (!state.visible) return;
  for (const b of bar.querySelectorAll('.kbKey')) b.classList.toggle('on', !!state.held[b.dataset.act]);
  const tp = Math.round(state.trac * 100), bp = Math.round(state.brake * 100);
  document.getElementById('kbTrac').textContent = tp + '%'; document.getElementById('kbBrake').textContent = bp + '%';
  document.getElementById('kbTracBar').style.width = tp + '%'; document.getElementById('kbBrakeBar').style.width = bp + '%';
}

// instellingen: per functie twee bindingen; klik en druk een toets (Escape = annuleren)
export function keySettingsHtml() {
  return `<h4>${_t('Rijbediening (toetsen)')}</h4><div id="keyBinds">` + KEY_ACTIONS.map(a => { const k = keysFor(a);
    return `<div class="kbRow"><span>${LABEL[a]}</span>${[0, 1].map(i => `<button class="kbBind" data-act="${a}" data-slot="${i}">${k[i] ? keyName(k[i]) : '—'}</button>`).join('')}</div>`; }).join('') +
    `<button id="kbReset">${_t('Standaard herstellen')}</button></div>`;
}
export function wireKeySettings(root) {
  const redraw = () => { for (const b of root.querySelectorAll('.kbBind')) { const k = keysFor(b.dataset.act)[+b.dataset.slot]; b.textContent = k ? keyName(k) : '—'; } refreshKeyBar(); };
  for (const b of root.querySelectorAll('.kbBind')) b.onclick = () => { b.textContent = _t('druk een toets…'); b.classList.add('wait');
    const cap = (e) => { e.preventDefault(); e.stopPropagation(); removeEventListener('keydown', cap, true); b.classList.remove('wait'); if (e.code !== 'Escape') setBinding(b.dataset.act, +b.dataset.slot, e.code); redraw(); };
    addEventListener('keydown', cap, true); };
  const r = root.querySelector('#kbReset'); if (r) r.onclick = () => { resetBindings(); redraw(); };
}

// 7.0: tweede rij met de belangrijkste functietoetsen. De toets wordt opgezocht in DRIVER_KEYS (of de vaste spelbediening),
// dus de balk toont altijd de werkelijke binding. Klikken/tikken = dezelfde invoer als de toets (input.pressed + virtual).
const keyOf = (action) => Object.keys(DRIVER_KEYS).find(k => DRIVER_KEYS[k] === action && k.startsWith('Key')) || null;
/* i18n-lijst:2 – labels worden bij gebruik met _t() vertaald */
export const FUNC_BTNS = [
  ['doors', icon('doors', 18), 'Deuren', () => 'KeyT'], ['horn', icon('horn', 18), 'Hoorn', () => keyOf('horn')], ['lights', icon('bulb', 18), 'Licht', () => keyOf('lights')],
  ['wipers', icon('wipers', 18), 'Wissers', () => keyOf('wipers')], ['panto', icon('bolt', 18), 'Pantograaf', () => keyOf('panto')], ['main', icon('power', 18), 'Hoofdschak.', () => keyOf('mainSwitch')],
  ['atp', icon('shield', 18), 'Beveiliging', () => keyOf('pzbWachsam')], ['cam', icon('camera', 18), 'Camera', () => 'KeyC'], ['map', icon('map', 18), 'Kaart', () => 'KeyN'], ['help', icon('help', 18), 'Bediening', () => 'F1']];
/* i18n-lijst:1 – labels worden bij gebruik met _t() vertaald */
const OTHER_KEYS = [['KeyT', 'Deuren open/dicht'], ['KeyC', 'Volgende camera'], ['KeyZ', 'Tijdversnelling'], ['KeyN', 'Smartphone (dienstregeling, tickets, kaart)'], ['KeyM', 'Geluid aan/uit'], ['F1', 'Bedieningsoverzicht'], ['F3', 'Diagnose'], ['F4', 'Diagnoserapport exporteren'], ['F5', 'Opslaan'], ['Escape', 'Pauze/menu'], ['ShiftLeft', 'Ingedrukt: sneller regelen']];
const ACT_NL = trMap({ pzbWachsam: 'Beveiliging bevestigen (PZB Wachsam / TBL1+ / ATB)', pzbFrei: 'Beveiliging vrijgeven', sifa: 'Dodemansknop (SIFA/VACMA)', horn: 'Hoorn', reverser: 'Rijrichtingschakelaar', panto: 'Pantograaf', mainSwitch: 'Hoofdschakelaar', lights: 'Frontverlichting (uit / dimlicht / grootlicht)', dimmer: 'Instrumentdimmer (100 / 65 / 35 %)', wipers: 'Ruitenwissers', afb: 'Snelheidsregeling (AFB) aan/uit', afbUp: 'AFB-snelheid +', afbDown: 'AFB-snelheid −', injector: 'Injector (stoom)', firing: 'Stoken (stoom)', autoFireman: 'Automatische stoker', pzbBefehl: 'Befehl (PZB)', sanding: 'Zand strooien', switchNext: 'Volgende wissel omleggen', couple: 'Koppelen', uncouple: 'Ontkoppelen', cabChange: 'Kopmaken (cabine wisselen)', walk: 'Door de trein naar de andere cabine lopen (E = cabine innemen)', battery: 'Batterij aan/uit', cabActivate: 'Stuurpost activeren (sleutel)', auxCompressor: 'Hulpcompressor (pantograaf)', brakeTest: 'Remproef', compressor: 'Hoofdcompressor automatisch/uit', horn2: 'Hoorn', emergency: 'Noodrem' , hvac: 'Klimaatregeling: stand (uit/ventilatie/verwarming/airco/auto)', hvacUp: 'Cabinetemperatuur +', hvacDown: 'Cabinetemperatuur −'});
export function controlsOverviewHtml() {
  const row = (k, l) => `<tr><td><kbd>${keyName(k)}</kbd></td><td>${l}</td></tr>`;
  return `<h3>${_t('Bediening')}</h3><div class="ctlOv"><table><tr><th colspan="2">${_t('Rijden (aanpasbaar in Instellingen)')}</th></tr>${KEY_ACTIONS.map(a => `<tr><td>${keysFor(a).map(k => `<kbd>${keyName(k)}</kbd>`).join(' ')}</td><td>${LABEL[a]}</td></tr>`).join('')}</table>
  <table><tr><th colspan="2">${_t('Cabine')}</th></tr>${Object.entries(DRIVER_KEYS).filter(([k, a]) => a && !k.startsWith('Pad') && !KEY_ACTIONS.some(x => keysFor(x).includes(k))).map(([k, a]) => row(k, ACT_NL[a] || a)).join('')}</table>
  <table><tr><th colspan="2">${_t('Spel')}</th></tr>${OTHER_KEYS.map(([k, l]) => row(k, _t(l))).join('')}</table></div>
  <p class="small">${_t('Alle knoppen op de balk onderaan zijn ook aanklikbaar en werken met aanraking. Toetsen gebruiken de fysieke positie, dus AZERTY, QWERTY en QWERTZ werken gelijk. Gamepad: linkerstick tractie/rem, B noodrem, A hoorn.')}</p>`;
}
// RC2: labels van de toetsenbalk opnieuw zetten in de huidige taal (na een taalwissel zonder herstart)
export function relabelKeyBar() {
  const bar = document.getElementById('keyBar'); if (!bar) return;
  const pct = bar.querySelectorAll('.kbPct > span'); if (pct[0]) pct[0].textContent = _t('Tractie'); if (pct[1]) pct[1].textContent = _t('Rem');
  for (const b of bar.querySelectorAll('.kbKey[data-act]')) { const sm = b.querySelector('small'); if (sm && LABEL[b.dataset.act]) sm.textContent = LABEL[b.dataset.act]; }
  for (const b of bar.querySelectorAll('.kbF[data-f]')) { const f = FUNC_BTNS.find(x => x[0] === b.dataset.f); if (!f) continue; const l = _t(f[2]); b.title = l; const sm = b.querySelector('small'); if (sm) sm.textContent = l; }
}
export function mountFuncRow(bar, input, onSpecial) {
  /* RC2: de rij blijft bestaan tussen ritten; alleen de callback van de huidige rit bewaren (anders hield de eerste callback de eerste rit vast) */
  const had = bar.querySelector('.kbFunc'); if (had) { had._onSpecial = onSpecial; return; } const row = document.createElement('div'); row.className = 'kbFunc'; row._onSpecial = onSpecial;
  row.innerHTML = FUNC_BTNS.map(([id, ic, l0, k]) => { const l = _t(l0); return `<button class="kbF" data-f="${id}" data-code="${k() || ''}" title="${l}"><span>${ic}</span><small>${l}</small><kbd>${keyName(k() || '')}</kbd></button>`; }).join('');
  bar.prepend(row);
  for (const b of row.querySelectorAll('.kbF')) { const code = b.dataset.code, f = b.dataset.f;
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); const cb = row._onSpecial; if (cb && cb(f)) return; if (code) { input.pressed.add(code); input.virtual.add(code); } });
    const up = () => code && input.virtual.delete(code); b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', up); }
}
export function updateFuncRow(input, state) {
  const bar = document.getElementById('keyBar'); if (!bar) return;
  for (const b of bar.querySelectorAll('.kbF')) { const c = b.dataset.code; const f = b.dataset.f; b.classList.toggle('on', !!(c && input.down(c))); b.classList.toggle('act', !!(state && state[f])); }
}
