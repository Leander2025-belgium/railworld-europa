// 6.0: rijbediening met pijltjestoetsen (alle treintypes), aanpasbare toetsbindingen en een permanente toetsenbalk onderaan.
// ↑ tractie+ · ↓ rem+ · → tractie− · ← rem− · spatie noodrem. WASD blijft als tweede binding (W tractie+, S tractie−, D rem+, A rem−).
// Werkt met KeyboardEvent.code, dus gelijk op Windows en macOS (ook op AZERTY/QWERTZ: de fysieke toetspositie telt).
import { settings, saveSettings } from '../core/settings.js';

export const KEY_ACTIONS = ['tracUp', 'brakeUp', 'tracDn', 'brakeDn', 'emergency'];
export const DEFAULT_KEYS = { tracUp: ['ArrowUp', 'KeyW'], brakeUp: ['ArrowDown', 'KeyD'], tracDn: ['ArrowRight', 'KeyS'], brakeDn: ['ArrowLeft', 'KeyA'], emergency: ['Space'] };
const LABEL = { tracUp: 'Tractie +', brakeUp: 'Rem +', tracDn: 'Tractie −', brakeDn: 'Rem −', emergency: 'Noodrem' };
const SYM = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Space: 'Spatie' };
export const keyName = (c) => SYM[c] || (c || '').replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Num ');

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
  let bar = document.getElementById('keyBar'); if (bar) return bar;
  bar = document.createElement('div'); bar.id = 'keyBar';
  bar.innerHTML = `<div class="kbPct"><span>Tractie</span><b id="kbTrac">0%</b><i><em id="kbTracBar"></em></i></div>` +
    ['brakeDn', 'tracUp', 'brakeUp', 'tracDn', 'emergency'].map(a => `<button class="kbKey${a === 'emergency' ? ' kbEm' : ''}" data-act="${a}"><kbd></kbd><small>${LABEL[a]}</small></button>`).join('') +
    `<div class="kbPct"><span>Rem</span><b id="kbBrake">0%</b><i><em id="kbBrakeBar" class="br"></em></i></div>`;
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
  return `<h4>Rijbediening (toetsen)</h4><div id="keyBinds">` + KEY_ACTIONS.map(a => { const k = keysFor(a);
    return `<div class="kbRow"><span>${LABEL[a]}</span>${[0, 1].map(i => `<button class="kbBind" data-act="${a}" data-slot="${i}">${k[i] ? keyName(k[i]) : '—'}</button>`).join('')}</div>`; }).join('') +
    `<button id="kbReset">Standaard herstellen</button></div>`;
}
export function wireKeySettings(root) {
  const redraw = () => { for (const b of root.querySelectorAll('.kbBind')) { const k = keysFor(b.dataset.act)[+b.dataset.slot]; b.textContent = k ? keyName(k) : '—'; } refreshKeyBar(); };
  for (const b of root.querySelectorAll('.kbBind')) b.onclick = () => { b.textContent = 'druk een toets…'; b.classList.add('wait');
    const cap = (e) => { e.preventDefault(); e.stopPropagation(); removeEventListener('keydown', cap, true); b.classList.remove('wait'); if (e.code !== 'Escape') setBinding(b.dataset.act, +b.dataset.slot, e.code); redraw(); };
    addEventListener('keydown', cap, true); };
  const r = root.querySelector('#kbReset'); if (r) r.onclick = () => { resetBindings(); redraw(); };
}
