// 9.4 Mobile Edition – aanraakbediening voor iPhone, Android en tablets (liggend).
//  - Machinist: verticale rijhendel links (boven = tractie, midden = 0, onder = remmen; de trein volgt geleidelijk, zie driver.js),
//    grote knoppen rechts (noodrem, deuren, hoorn, ATP-bevestiging, SIFA, camera, RailPhone, tijd, menu).
//  - Lopen/passagier/conducteur: zwevende joystick links (verschijnt waar de duim landt), rechts kijken door te slepen,
//    knoppen voor gebruiken, rennen, camera, RailPhone, menu.
//  - Multi-touch: elk bedieningselement volgt zijn eigen vinger (pointer capture); kijken en lopen tegelijk werkt.
//  - Safe area (notch, home-indicator) via env(safe-area-inset-*); alles is groot genoeg voor duimen (≥ 48 px).
import { _t } from '../core/i18n.js';
import { clamp } from '../core/util.js';

export const isTouchDevice = () => (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches) || 'ontouchstart' in globalThis || (navigator.maxTouchPoints || 0) > 1;

const press = (I, code) => { I.setVirtual(code, true); setTimeout(() => I.setVirtual(code, false), 80); };

function button(parent, { label, title, cls = '', code, hold, onTap, I }) {
  const b = document.createElement('button'); b.className = 'mBtn ' + cls; b.innerHTML = label; if (title) { b.title = title; b.setAttribute('aria-label', title); }
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); b.setPointerCapture?.(e.pointerId); b.classList.add('on');
    if (onTap) onTap(); else if (hold) I.setVirtual(code, true); else press(I, code); navigator.vibrate?.(8); });
  const up = () => { b.classList.remove('on'); if (hold) I.setVirtual(code, false); };
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, up);
  parent.appendChild(b); return b;
}

// verticale hendel: waarde -1 (rem) … +1 (tractie); midden heeft een kleine vergrendeling op 0
function lever(parent, game) {
  const w = document.createElement('div'); w.className = 'mLever'; w.innerHTML = '<span class="mLvT">T</span><div class="mLvTrack"><i class="mLvZero"></i><b class="mLvKnob"></b></div><span class="mLvB">B</span><output class="mLvVal">0</output>';
  parent.appendChild(w); const track = w.querySelector('.mLvTrack'), knob = w.querySelector('.mLvKnob'), out = w.querySelector('.mLvVal');
  let id = null;
  const setFromY = (y) => { const r = track.getBoundingClientRect(); let v = 1 - 2 * clamp((y - r.top) / r.height, 0, 1); if (Math.abs(v) < 0.06) v = 0; game.touchLever = v; game.touchLeverHeld = true; };
  track.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); id = e.pointerId; track.setPointerCapture(id); setFromY(e.clientY); });
  track.addEventListener('pointermove', (e) => { if (e.pointerId === id) setFromY(e.clientY); });
  const end = (e) => { if (e.pointerId !== id) return; id = null; game.touchLeverHeld = false; };
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) track.addEventListener(ev, end);
  // weergave volgt de echte stand (ook als toetsen of gamepad de trein bedienen)
  return () => { const D = game.D || {}; const trac = Math.max(D.traction || 0, D.master > 0 ? D.master : 0), brake = D.brake || 0;
    const v = game.touchLeverHeld && game.touchLever != null ? game.touchLever : trac > 0.005 ? trac : -brake;
    knob.style.top = (50 - 50 * clamp(v, -1, 1)) + '%'; w.classList.toggle('trac', v > 0.02); w.classList.toggle('brake', v < -0.02);
    out.textContent = v > 0.02 ? 'T ' + Math.round(trac * 100) + '%' : v < -0.02 ? 'B ' + Math.round(brake * 100) + '%' : '0'; };
}

// zwevende joystick in de linkerhelft
function stick(parent, game) {
  const zone = document.createElement('div'); zone.className = 'mStickZone'; zone.innerHTML = '<div class="mStick" hidden><i></i></div>'; parent.appendChild(zone);
  const base = zone.firstChild, nub = base.firstChild; let o = null, id = null; const R = 56;
  zone.addEventListener('pointerdown', (e) => { if (id != null) return; e.preventDefault(); id = e.pointerId; zone.setPointerCapture(id); const r = zone.getBoundingClientRect();
    o = { x: e.clientX, y: e.clientY }; base.hidden = false; base.style.left = (e.clientX - r.left) + 'px'; base.style.top = (e.clientY - r.top) + 'px'; nub.style.transform = ''; });
  zone.addEventListener('pointermove', (e) => { if (e.pointerId !== id || !o) return; let dx = e.clientX - o.x, dy = e.clientY - o.y; const d = Math.hypot(dx, dy); if (d > R) { dx *= R / d; dy *= R / d; }
    nub.style.transform = `translate(${dx}px, ${dy}px)`; game.touchMove = { x: dx / R, y: -dy / R }; });
  const end = (e) => { if (e.pointerId !== id) return; id = null; o = null; base.hidden = true; game.touchMove = null; };
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(ev, end);
}

export function mountMobileControls(ui, game) {
  const old = document.getElementById('mobileUI'); old?.remove(); clearInterval(ui._mobIv);
  const I = game.input, drv = game.mode === 'driver'; const root = document.createElement('div'); root.id = 'mobileUI'; root.className = drv ? 'drv' : 'walk';
  (document.getElementById('hud') || document.body).appendChild(root); document.body.classList.add('mobileUI');
  const left = document.createElement('div'), right = document.createElement('div'), top = document.createElement('div'); left.className = 'mLeft'; right.className = 'mRight'; top.className = 'mTop';
  root.append(left, right, top);
  const phone = () => ui.phone?.(); const menu = () => press(I, 'Escape');
  button(top, { label: '☰', title: _t('Menu'), onTap: menu, I });
  if (drv) { const info = button(top, { label: 'ℹ', title: _t('Rit-informatie'), onTap: () => { const on = !document.body.classList.contains('mInfo'); document.body.classList.toggle('mInfo', on); info.classList.toggle('lock', on); }, I }); } button(top, { label: '📱', title: _t('RailPhone'), onTap: phone, I }); button(top, { label: '🎥', title: _t('Camera'), code: 'KeyC', I });
  let tick = null;
  if (drv) {
    tick = lever(left, game);
    button(right, { label: '⛔', title: _t('Noodrem'), cls: 'em', code: 'VK_emergency', I });
    button(right, { label: '🚪', title: _t('Deuren'), code: 'KeyT', I }); button(right, { label: '📯', title: _t('Hoorn'), code: 'KeyH', hold: true, I });
    button(right, { label: 'ATP<small>✓</small>', title: _t('Beveiliging bevestigen'), code: 'KeyQ', I }); button(right, { label: 'SIFA', title: _t('Dodemansknop'), code: 'KeyF', I });
    button(right, { label: 'Frei', title: _t('PZB Frei / vrijgave'), code: 'KeyR', I }); button(right, { label: '⏩', title: _t('Tijd versnellen'), code: 'KeyZ', I });
  } else {
    stick(left, game);
    button(right, { label: '✋', title: _t('Gebruiken'), cls: 'big', code: 'KeyE', I });
    const run = button(right, { label: '🏃', title: _t('Rennen aan/uit'), onTap: () => { const on = !I.virtual.has('ShiftLeft'); I.setVirtual('ShiftLeft', on); run.classList.toggle('lock', on); }, I });
    if (game.mode === 'conductor') { button(right, { label: '🚪', title: _t('Deuren sluiten'), code: 'KeyT', I }); button(right, { label: '🟢', title: _t('Vertreksein'), code: 'KeyG', I }); }
  }
  if (tick) ui._mobIv = setInterval(() => { if (!root.isConnected) return clearInterval(ui._mobIv); tick(); }, 100);
  return root;
}
export function unmountMobileControls() { document.getElementById('mobileUI')?.remove(); document.body.classList.remove('mobileUI', 'mInfo'); }
