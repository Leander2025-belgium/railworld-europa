// 9.4 Mobile Edition – aanraakbediening voor iPhone, Android en tablets (liggend).
//  - Machinist: verticale rijhendel links (boven = tractie, midden = 0, onder = remmen; de trein volgt geleidelijk, zie driver.js),
//    grote knoppen rechts (noodrem, deuren, hoorn, ATP-bevestiging, SIFA, camera, RailPhone, tijd, menu).
//  - Lopen/passagier/conducteur: zwevende joystick links (verschijnt waar de duim landt), rechts kijken door te slepen,
//    knoppen voor gebruiken, rennen, camera, RailPhone, menu.
//  - Multi-touch: elk bedieningselement volgt zijn eigen vinger (pointer capture); kijken en lopen tegelijk werkt.
//  - Safe area (notch, home-indicator) via env(safe-area-inset-*); alles is groot genoeg voor duimen (≥ 48 px).
import { _t, t } from '../core/i18n.js';
import { clamp } from '../core/util.js';
import { icon } from './icons.js';
import { settings, saveSettings } from '../core/settings.js';
// 10.2: mobiele beeldprofielen voor de snelle keuze in 'Bediening aanpassen' (van zuinig tot Ultra Mobile)
const MOB_PROFILES = ['mobileSaver', 'mobile', 'mobileQuality', 'mobileHD', 'mobileUltra', 'tablet'];
// 10.2 Mobile Experience 3.0: vectoricoontjes, instelbare grootte/transparantie/kant, eenvoudig- en pro-modus, volledig scherm,
// trillen uitschakelbaar, staand en liggend. De noodrem staat altijd zichtbaar op een vaste plek (nooit achter 'meer').
export const PRO_MIN = 360;
export const MOB_DEFAULTS = { scale: 1, opacity: 0.85, swap: false, mode: 'simple', haptics: true };
export const mobOpts = () => { const o = { ...MOB_DEFAULTS, ...(settings.mob || {}) }; o.scale = clamp(+o.scale || 1, 0.75, 1.4); o.opacity = clamp(+o.opacity || 0.85, 0.35, 1); o.mode = o.mode === 'pro' ? 'pro' : 'simple'; return o; };
const buzz = (ms = 8) => { if (mobOpts().haptics) navigator.vibrate?.(ms); };

export const isTouchDevice = () => (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches) || 'ontouchstart' in globalThis || (navigator.maxTouchPoints || 0) > 1;

const press = (I, code) => { I.setVirtual(code, true); setTimeout(() => I.setVirtual(code, false), 80); };

function button(parent, { label, title, cls = '', code, hold, onTap, I }) {
  const b = document.createElement('button'); b.className = 'mBtn ' + cls; b.innerHTML = label; if (title) { b.title = title; b.setAttribute('aria-label', title); }
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); b.setPointerCapture?.(e.pointerId); b.classList.add('on');
    if (onTap) onTap(); else if (hold) I.setVirtual(code, true); else press(I, code); buzz(cls.includes('em') ? 30 : 8); });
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
  const O = mobOpts(), I = game.input, drv = game.mode === 'driver'; const root = document.createElement('div'); root.id = 'mobileUI'; const mode = O.mode === 'pro' && Math.min(innerWidth, innerHeight) >= PRO_MIN ? 'pro' : 'simple'; /* pro (alle knoppen tegelijk) past pas vanaf 360 px; kleiner: eenvoudig met 'meer' */ root.className = (drv ? 'drv' : 'walk') + (O.swap ? ' swap' : '') + ' m-' + mode;
  const msEff = () => Math.max(Math.min(O.scale, 0.9), Math.min(O.scale, Math.min(innerWidth, innerHeight) / 375)); /* kleine schermen: grootte begrensd zodat alles past */ root.style.setProperty('--ms', msEff().toFixed(3)); root.style.setProperty('--mo', O.opacity);
  (document.getElementById('hud') || document.body).appendChild(root); document.body.classList.add('mobileUI');
  const left = document.createElement('div'), right = document.createElement('div'), top = document.createElement('div'), em = document.createElement('div'), pro = document.createElement('div');
  left.className = 'mLeft'; right.className = 'mRight'; top.className = 'mTop'; em.className = 'mEm'; pro.className = 'mPro';
  root.append(left, right, top, em);
  const phone = () => ui.phone?.(); const menu = () => press(I, 'Escape');
  button(top, { label: icon('menu'), title: _t('Menu'), onTap: menu, I });
  if (drv) { const info = button(top, { label: icon('info'), title: _t('Rit-informatie'), onTap: () => { const on = !document.body.classList.contains('mInfo'); document.body.classList.toggle('mInfo', on); info.classList.toggle('lock', on); requestAnimationFrame(() => fitHud(document.getElementById('mobileUI'))); }, I }); }
  button(top, { label: icon('phone'), title: _t('RailPhone'), onTap: phone, I }); button(top, { label: icon('camera'), title: _t('Camera'), code: 'KeyC', I });
  button(top, { label: icon('settings'), title: _t('Bediening aanpassen'), onTap: () => mobileSettings(ui, game), I });
  let tick = null;
  if (drv) {
    tick = lever(left, game);
    button(em, { label: icon('emergency', 34), title: _t('Noodrem'), cls: 'em', code: 'VK_emergency', I });
    button(right, { label: icon('doors'), title: _t('Deuren'), code: 'KeyT', I }); button(right, { label: icon('horn'), title: _t('Hoorn'), code: 'KeyH', hold: true, I });
    // pro: beveiliging en tijd altijd zichtbaar; eenvoudig: achter 'meer' (de waarschuwingen in het beeld blijven, de toetsen ook)
    button(pro, { label: 'ATP<small>' + icon('check', 12) + '</small>', title: _t('Beveiliging bevestigen'), code: 'KeyQ', I }); button(pro, { label: 'SIFA', title: _t('Dodemansknop'), code: 'KeyF', I });
    button(pro, { label: 'Frei', title: _t('PZB Frei / vrijgave'), code: 'KeyR', I }); button(pro, { label: icon('fast'), title: _t('Tijd versnellen'), code: 'KeyZ', I });
    right.append(pro);
    if (mode === 'simple') { const more = button(right, { label: icon('more'), title: _t('Meer knoppen'), onTap: () => { const on = !root.classList.contains('mMore'); root.classList.toggle('mMore', on); more.classList.toggle('lock', on); }, I }); }
  } else {
    stick(left, game);
    button(right, { label: icon('hand', 34), title: _t('Gebruiken'), cls: 'big', code: 'KeyE', I });
    const run = button(right, { label: icon('run'), title: _t('Rennen aan/uit'), onTap: () => { const on = !I.virtual.has('ShiftLeft'); I.setVirtual('ShiftLeft', on); run.classList.toggle('lock', on); }, I });
    if (game.mode === 'conductor') { button(right, { label: icon('doors'), title: _t('Deuren sluiten'), code: 'KeyT', I }); button(right, { label: icon('flag'), title: _t('Vertreksein'), code: 'KeyG', I }); }
  }
  // 10.2: rij-HUD vrij van de bediening houden (elke grootte, kant en modus); opnieuw bij draaien of formaatwijziging
  const refit = () => requestAnimationFrame(() => requestAnimationFrame(() => fitHud(root)));
  // direct opnieuw schikken als 'Overstappen' of een melding verschijnt (fitHud wijzigt alleen body/#dhud/#mobileUI: geen lus)
  ui._mobMo?.disconnect(); const fitSoon = () => { if (root.isConnected) fitHud(root); }; /* microtaak vóór het tekenen: nooit een beeld met de oude indeling */
  if (typeof MutationObserver === 'function') { ui._mobMo = new MutationObserver(fitSoon); for (const id of ['btnTransfer', 'toasts']) { const e = document.getElementById(id); if (e) ui._mobMo.observe(e, { attributes: true, childList: true }); } }
  refit(); root._msEff = msEff; clearInterval(ui._mobFitIv); ui._mobFitIv = setInterval(() => { if (!root.isConnected) return clearInterval(ui._mobFitIv); fitHud(root); }, 1000); /* HUD-inhoud verandert (meldingen, panelen) */
  if (!ui._mobFitOn) { ui._mobFitOn = true; addEventListener('resize', () => { const r = document.getElementById('mobileUI'); if (r) { if (r._msEff) r.style.setProperty('--ms', r._msEff().toFixed(3)); cancelAnimationFrame(ui._mobFitR); ui._mobFitR = requestAnimationFrame(() => fitHud(r)); } /* vóór het volgende beeld, geen verouderde indeling na draaien */ }); }
  if (tick) ui._mobIv = setInterval(() => { if (!root.isConnected) return clearInterval(ui._mobIv); tick(); }, 100);
  return root;
}
// Meet de bediening en verschuift de rij-HUD-panelen (alleen niet zelf versleepte) tot ze niets bedekken; past het paneel
// dan niet meer tussen linker- en rechterbediening, dan wordt de HUD kleiner (tot 0,6×). Pure DOM-meting, geen schatting.
const ov = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
export function fitHud(root) {
  const D = document.getElementById('dhud'); if (!root?.isConnected || !D) return null; const B = document.body;
  for (const k of ['--mobHL', '--mobHLT', '--mobHR', '--mobHT']) B.style.removeProperty(k); D.style.removeProperty('--dhs0');
  const vw0 = innerHeight; let EB = null;
  // noodrem: overlapt hij toch een andere knop (veel knoppen, grote stand, kleine telefoon), dan schuift hij erboven
  root.style.removeProperty('--emB'); root.style.removeProperty('--emX'); const EM = root.querySelector('.mEm .mBtn');
  if (EM) { const er = EM.getBoundingClientRect(); const hit = [...root.querySelectorAll('.mBtn, .mLever')].filter(e => e !== EM).map(e => e.getBoundingClientRect()).filter(c => c.width > 0 && ov(c, er));
    if (hit.length) { // eerst opzij (weg van de geraakte knoppen, binnen beeld en vrij), anders erboven
      const others = [...root.querySelectorAll('.mBtn, .mLever')].filter(e => e !== EM).map(e => e.getBoundingClientRect()).filter(c => c.width > 0);
      const cx = er.left + er.width / 2, fromLeft = hit.every(c => c.left + c.width / 2 <= cx);
      const dx = fromLeft ? Math.max(...hit.map(c => c.right)) + 8 - er.left : Math.min(...hit.map(c => c.left)) - 8 - er.right;
      const nr = { left: er.left + dx, right: er.right + dx, top: er.top, bottom: er.bottom };
      if (nr.left >= 0 && nr.right <= innerWidth && !others.some(c => ov(c, nr))) { root.style.setProperty('--emX', Math.round(dx) + 'px'); EB = 'x' + Math.round(dx); }
      else { EB = Math.ceil(vw0 - Math.min(...hit.map(c => c.top)) + 8); root.style.setProperty('--emB', EB + 'px'); } } }
  const vw = innerWidth, vh = innerHeight; const ctl = [...root.querySelectorAll('.mBtn, .mLever')].map(e => e.getBoundingClientRect()).filter(r => r.width > 0);
  const out = EB != null ? { EB } : {}; const L = D.querySelector('.dh-left:not(.dh-moved)'), R = D.querySelector('.dh-right:not(.dh-moved)');
  for (let pass = 0; pass < 4; pass++) {
    let changed = false;
    if (L && L.getClientRects().length) { const r = L.getBoundingClientRect(); const hit = ctl.filter(c => ov(c, r));
      if (hit.length) { const s = parseFloat(getComputedStyle(D).getPropertyValue('--dhs0')) || 0.8;
        const below = hit.filter(c => c.top > r.top + r.height * 0.4), up = hit.filter(c => c.bottom < r.top + 60), side = hit.filter(c => !below.includes(c) && !up.includes(c));
        if (below.length && !side.length && !up.length && s > 0.6) { out.S = Math.max(0.6, Math.round(s * Math.min(0.95, (Math.min(...below.map(c => c.top)) - 8 - r.top) / r.height) * 100) / 100); D.style.setProperty('--dhs0', out.S); changed = true; }
        else if (up.length) { out.LT = Math.ceil(Math.max(...up.map(c => c.bottom)) + 6); B.style.setProperty('--mobHLT', out.LT + 'px'); changed = true; }
        else { const lft = side.filter(c => c.left + c.width / 2 < vw / 2), rgt = side.filter(c => c.left + c.width / 2 >= vw / 2);
          if (lft.length) { out.L = Math.ceil(Math.max(...lft.map(c => c.right)) + 8); B.style.setProperty('--mobHL', out.L + 'px'); changed = true; }
          else if (rgt.length && s > 0.6) { const room = Math.min(...rgt.map(c => c.left)) - 8 - r.left; if (room > 60) { out.S = Math.max(0.6, Math.round(s * Math.min(0.95, room / r.width) * 100) / 100); D.style.setProperty('--dhs0', out.S); changed = true; } } } } }
    if (R && R.getClientRects().length) { const r = R.getBoundingClientRect(); const hit = ctl.filter(c => ov(c, r));
      if (hit.length) { const top = hit.filter(c => c.top < vh * 0.3); const side = hit.filter(c => c.top >= vh * 0.3);
        if (top.length) { out.T = Math.ceil(Math.max(...top.map(c => c.bottom)) + 6); B.style.setProperty('--mobHT', out.T + 'px'); changed = true; }
        if (side.length) { out.R = Math.ceil(vw - Math.min(...side.map(c => c.left)) + 8); B.style.setProperty('--mobHR', out.R + 'px'); changed = true; } } }
    // beide panelen naast elkaar te breed (tablet staand, bediening verwisseld): HUD kleiner tot ze elkaar niet meer raken
    if (!changed && L && R && L.getClientRects().length && R.getClientRects().length) { const a = L.getBoundingClientRect(), b = R.getBoundingClientRect(); const s = parseFloat(getComputedStyle(D).getPropertyValue('--dhs0')) || 0.8;
      if (ov(a, b) && s > 0.6) { const need = Math.max(0.6, Math.min(0.95, (b.left - 8) / Math.max(1, a.right))); out.S = Math.max(0.6, Math.round(s * need * 100) / 100); D.style.setProperty('--dhs0', out.S); changed = true; } }
    if (!changed) break;
  }
  // klok (telefoon liggend: rechts onder de bovenknoppen) en de knop 'Overstappen' vrij van de bediening
  const top = [...root.querySelectorAll('.mTop .mBtn')].map(e => e.getBoundingClientRect()).filter(r => r.width > 0);
  if (top.length) { out.CT = Math.ceil(Math.max(...top.map(c => c.bottom)) + 6); B.style.setProperty('--mobCT', out.CT + 'px'); }
  const X = document.getElementById('btnTransfer'); B.style.removeProperty('--mobXL'); B.style.removeProperty('--mobXB'); B.classList.remove('mobXTop');
  if (X && X.getClientRects().length) { let r = X.getBoundingClientRect();
    if (ctl.some(c => ov(c, r))) { const low = ctl.filter(c => c.bottom > vh - r.height - 24); const lw = low.filter(c => c.left + c.width / 2 < vw / 2), rw = low.filter(c => c.left + c.width / 2 >= vw / 2);
      const a = lw.length ? Math.max(...lw.map(c => c.right)) + 8 : 10, b = rw.length ? Math.min(...rw.map(c => c.left)) - 8 : vw - 10;
      if (b - a >= r.width) { out.XL = Math.round(a); B.style.setProperty('--mobXL', out.XL + 'px'); }
      r = X.getBoundingClientRect(); const all = [...root.querySelectorAll('.mBtn, .mLever')].map(e => e.getBoundingClientRect());
      if (out.XL == null || all.some(c => ov(c, r))) { B.style.removeProperty('--mobXL'); delete out.XL; B.classList.add('mobXTop'); out.XT = true; } } }
  // meldingen (toasts) tussen linker- en rechterbediening op hun hoogte
  const TS = document.getElementById('toasts'); B.style.removeProperty('--mobTL'); B.style.removeProperty('--mobTR');
  if (TS) { const tr = TS.getBoundingClientRect(); const band = { top: tr.top, bottom: Math.max(tr.bottom, tr.top + 160) };
    const inBand = ctl.filter(c => c.top < band.bottom && c.bottom > band.top); const lw = inBand.filter(c => c.left + c.width / 2 < vw / 2), rw = inBand.filter(c => c.left + c.width / 2 >= vw / 2);
    if (lw.length) { out.TL = Math.ceil(Math.max(...lw.map(c => c.right)) + 6); B.style.setProperty('--mobTL', out.TL + 'px'); }
    if (rw.length) { out.TR = Math.ceil(vw - Math.min(...rw.map(c => c.left)) + 6); B.style.setProperty('--mobTR', out.TR + 'px'); } }
  root.dataset.fitWH = innerWidth + 'x' + innerHeight; root.dataset.fit = JSON.stringify(out); return out;
}
// instellingen van de aanraakbediening (grootte, transparantie, kant, modus, trillen); direct toegepast en bewaard
export function mobileSettings(ui, game) {
  const O = mobOpts(); const was = game.paused; game.paused = true;
  const m = ui.modal(`<h3>${_t('Bediening aanpassen')}</h3>
    <label>${_t('Grootte')} <input id="mobScale" type="range" min="0.75" max="1.4" step="0.05" value="${O.scale}"></label>
    <label>${_t('Zichtbaarheid')} <input id="mobOpacity" type="range" min="0.35" max="1" step="0.05" value="${O.opacity}"></label>
    <label class="chk"><input id="mobSwap" type="checkbox" ${O.swap ? 'checked' : ''}> ${_t('Hendel rechts, knoppen links')}</label>
    <label>${_t('Modus')} <select id="mobMode"><option value="simple" ${O.mode === 'simple' ? 'selected' : ''}>${_t('Eenvoudig')}</option><option value="pro" ${O.mode === 'pro' ? 'selected' : ''}>${_t('Pro (alle knoppen)')}</option></select></label>
    <label class="chk"><input id="mobHap" type="checkbox" ${O.haptics ? 'checked' : ''}> ${_t('Trillen bij aanraken')}</label>
    <label>${_t('Beeldkwaliteit')} <select id="mobProf">${MOB_PROFILES.map(p => `<option value="${p}" ${settings.profile === p ? 'selected' : ''}>${t('prof.' + p)}</option>`).join('')}${MOB_PROFILES.includes(settings.profile) ? '' : `<option value="${settings.profile}" selected>${t('prof.' + settings.profile)}</option>`}</select></label>
    <label>${_t('Energiebesparing')} <select id="mobEco">${[['off', _t('Uit')], ['auto', _t('Automatisch op batterij (< 50 %)')], ['on', _t('Altijd aan')]].map(([v, l]) => `<option value="${v}" ${(settings.energySaver === true ? 'on' : (settings.energySaver || 'off')) === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <p class="small muted">${_t('Energiebesparing: max. 30 FPS en resolutie ≤ 85 % – minder warmte en langer spelen op batterij.')}</p>
    ${document.fullscreenEnabled && document.documentElement.requestFullscreen ? `<p><button id="mobFull">${_t('Volledig scherm')}</button></p>` : ''}
    <p class="small muted">${_t('De noodrem blijft altijd zichtbaar.')} ${Math.min(innerWidth, innerHeight) < PRO_MIN ? _t('Op dit kleine scherm staan de extra knoppen achter "meer".') : ''}</p>
    <div class="row"><button id="mobReset">${_t('Standaard')}</button><button id="mobOk">${_t('Sluiten')}</button></div>`);
  const $ = (id) => m.querySelector('#' + id);
  const apply = () => { settings.mob = { scale: +$('mobScale').value, opacity: +$('mobOpacity').value, swap: $('mobSwap').checked, mode: $('mobMode').value, haptics: $('mobHap').checked }; saveSettings(); mountMobileControls(ui, game); };
  for (const id of ['mobScale', 'mobOpacity', 'mobSwap', 'mobMode', 'mobHap']) $(id).addEventListener('change', apply);
  $('mobProf').addEventListener('change', () => { settings.profile = $('mobProf').value; saveSettings(); try { game.r?.applyProfile?.(); } catch (e) { /* volgende rit */ } ui.toast?.(_t('Beeldkwaliteit aangepast – texturen en zichtafstand volledig vanaf de volgende rit'), 'good'); });
  $('mobEco').addEventListener('change', () => { settings.energySaver = $('mobEco').value; saveSettings(); });
  const fs = $('mobFull'); if (fs) fs.onclick = () => { if (document.fullscreenElement) document.exitFullscreen?.(); else document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {}); };
  $('mobReset').onclick = () => { settings.mob = { ...MOB_DEFAULTS }; saveSettings(); ui.closeModal(); game.paused = was; mountMobileControls(ui, game); };
  $('mobOk').onclick = () => { ui.closeModal(); game.paused = was; };
}
export function unmountMobileControls() { document.getElementById('mobileUI')?.remove(); const B = document.body; B.classList.remove('mobileUI', 'mInfo', 'mobXTop'); for (const k of ['--mobHL', '--mobHLT', '--mobHR', '--mobHT', '--mobCT', '--mobXL', '--mobTL', '--mobTR']) B.style.removeProperty(k); document.getElementById('dhud')?.style.removeProperty('--dhs0'); }
