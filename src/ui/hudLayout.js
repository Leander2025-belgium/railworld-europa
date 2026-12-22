// 9.7.1 HUD 7.1 – weergaveniveaus en verplaatsbare panelen.
// Vier niveaus (onafhankelijk van de indeling compact/uitgebreid/cabine):
//   beginner  – uitleg, legenda en eenvoudige weergave; technische details verborgen
//   standard  – de normale machinisten-HUD (gedrag van 9.7)
//   expert    – alle technische gegevens (fysica, bronnen, logboek open), geen uitleg
//   immersive – geen panelen; alleen veiligheidsmeldingen (waarschuwing, noodremdiagnose) en de echte cabine-instrumenten
// Panelen: slepen (greep ⠿), grootte (hoek ◢), transparantie (◐), inklappen (–). Instellingen worden per apparaatklasse
// (telefoon / tablet / desktop) in localStorage bewaard. Sneltoets F7 = volgend niveau, Shift+F7 = indeling herstellen.
export const HUD_LEVELS = ['beginner', 'standard', 'expert', 'immersive'];
export const hudLevelOf = (S = {}) => HUD_LEVELS.includes(S.hudLevel) ? S.hudLevel : (S.difficulty === 'beginner' ? 'beginner' : 'standard');
export const nextLevel = (l) => HUD_LEVELS[(HUD_LEVELS.indexOf(l) + 1) % HUD_LEVELS.length];
export const OPACITIES = [1, 0.85, 0.7, 0.55, 0.4];
export const SCALE_MIN = 0.6, SCALE_MAX = 1.6;
export const LAYOUT_KEY = 'rw.hudLayout.v1';

// apparaatklasse: telefoon (kleinste zijde < 500 px), tablet (aanraakscherm of < 600 px), anders desktop
export function deviceClass(w, h, coarse) { const m = Math.min(w, h); return m < 500 ? 'phone' : (coarse || m < 600) ? 'tablet' : 'desktop'; }
export const defaultPanel = () => ({ x: null, y: null, scale: 1, op: 1, col: false });

// paneel altijd (deels) op het scherm houden: minstens 60 px breed en de kop (28 px) zichtbaar
export function clampPanel(p, vw, vh, w, h) {
  const o = { ...defaultPanel(), ...p }; o.scale = Math.min(SCALE_MAX, Math.max(SCALE_MIN, +o.scale || 1)); o.op = OPACITIES.includes(o.op) ? o.op : 1;
  if (o.x != null) { const keep = Math.min(60, w); o.x = Math.round(Math.min(vw - keep, Math.max(keep - w, o.x))); }
  if (o.y != null) o.y = Math.round(Math.min(vh - 28, Math.max(0, o.y)));
  return o;
}

function store() { try { return globalThis.localStorage || null; } catch (e) { return null; } }
export function loadLayouts() { const st = store(); try { return JSON.parse(st?.getItem(LAYOUT_KEY) || '{}') || {}; } catch (e) { return {}; } }
export function loadLayout(dev) { const L = loadLayouts()[dev] || {}; return { left: { ...defaultPanel(), ...(L.left || {}) }, right: { ...defaultPanel(), ...(L.right || {}) } }; }
export function saveLayout(dev, layout) { const st = store(); if (!st) return false; try { const all = loadLayouts(); all[dev] = layout; st.setItem(LAYOUT_KEY, JSON.stringify(all)); return true; } catch (e) { return false; } }
export function resetLayout(dev) { const st = store(); if (!st) return; try { const all = loadLayouts(); delete all[dev]; st.setItem(LAYOUT_KEY, JSON.stringify(all)); } catch (e) { /* geen opslag */ } }

// koppelt de bediening aan de panelen van een DrivingHud
export class HudPanels {
  constructor(hud, tt) {
    this.hud = hud; this.tt = tt; this.panels = { left: hud.el.left, right: hud.el.right };
    this.dev = this.curDev(); this.layout = loadLayout(this.dev);
    for (const [name, el] of Object.entries(this.panels)) this.decorate(name, el);
    this.apply();
    this._onResize = () => { const d = this.curDev(); if (d !== this.dev) { this.dev = d; this.layout = loadLayout(d); } this.apply(); };
    addEventListener('resize', this._onResize);
  }
  curDev() { let coarse = false; try { coarse = matchMedia('(pointer: coarse)').matches; } catch (e) { /* oud */ } return deviceClass(innerWidth, innerHeight, coarse); }
  decorate(name, el) {
    const tt = this.tt; let bar = el.querySelector('.dh-head');
    if (!bar) { bar = document.createElement('div'); bar.className = 'dh-head dh-ph'; el.prepend(bar); }
    const tools = document.createElement('span'); tools.className = 'dh-tools';
    tools.innerHTML = `<button type="button" class="dh-grip" title="${tt('hud.drag', 'Verplaatsen (slepen)')}" aria-label="${tt('hud.drag', 'Verplaatsen (slepen)')}">⠿</button>` +
      `<button type="button" class="dh-opb" title="${tt('hud.opacity', 'Transparantie')}" aria-label="${tt('hud.opacity', 'Transparantie')}">◐</button>` +
      `<button type="button" class="dh-colb" title="${tt('hud.collapse', 'In-/uitklappen')}" aria-label="${tt('hud.collapse', 'In-/uitklappen')}">–</button>`;
    bar.appendChild(tools);
    const rs = document.createElement('i'); rs.className = 'dh-rs'; rs.title = tt('hud.resize', 'Grootte aanpassen (slepen)'); el.appendChild(rs);
    tools.querySelector('.dh-opb').addEventListener('click', () => { const P = this.layout[name]; P.op = OPACITIES[(OPACITIES.indexOf(P.op) + 1) % OPACITIES.length]; this.commit(); });
    tools.querySelector('.dh-colb').addEventListener('click', () => { const P = this.layout[name]; P.col = !P.col; this.commit(); });
    this.dragger(tools.querySelector('.dh-grip'), el, name, 'move'); this.dragger(rs, el, name, 'size');
  }
  dragger(handle, el, name, kind) {
    handle.style.touchAction = 'none';
    handle.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation(); const r = el.getBoundingClientRect(), P = this.layout[name], sx = e.clientX, sy = e.clientY, s0 = P.scale || 1, w0 = r.width;
      try { handle.setPointerCapture(e.pointerId); } catch (er) { /* synthetisch */ }
      el.classList.add('dh-dragging');
      const mv = (ev) => { if (kind === 'move') { P.x = r.left + ev.clientX - sx; P.y = r.top + ev.clientY - sy; } else P.scale = Math.round(Math.min(SCALE_MAX, Math.max(SCALE_MIN, s0 * (w0 + ev.clientX - sx) / Math.max(40, w0))) * 100) / 100;
        if (kind === 'size' && P.x == null) { P.x = r.left; P.y = r.top; } this.apply(); };
      const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); el.classList.remove('dh-dragging'); this.commit(); };
      addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up);
    });
  }
  commit() { this.apply(); saveLayout(this.dev, this.layout); }
  reset() { resetLayout(this.dev); this.layout = loadLayout(this.dev); this.apply(); }
  apply() {
    for (const [name, el] of Object.entries(this.panels)) {
      const P = this.layout[name], r = el.getBoundingClientRect(), C = clampPanel(P, innerWidth, innerHeight, r.width || 200, r.height || 100);
      Object.assign(P, { x: C.x, y: C.y, scale: C.scale, op: C.op });
      el.style.setProperty('--ps', P.scale); el.style.setProperty('--pop', P.op); el.classList.toggle('dh-collapsed', !!P.col); el.classList.toggle('dh-moved', P.x != null);
      if (P.x != null) { el.style.left = P.x + 'px'; el.style.top = P.y + 'px'; el.style.right = 'auto'; el.style.bottom = 'auto'; }
      else { el.style.left = el.style.top = el.style.right = el.style.bottom = ''; }
      const c = el.querySelector('.dh-colb'); if (c) c.textContent = P.col ? '+' : '–';
      const o = el.querySelector('.dh-opb'); if (o) o.textContent = Math.round(P.op * 100) + '%';
    }
    this.hud.fitPanels?.();
  }
  state() { return { dev: this.dev, layout: JSON.parse(JSON.stringify(this.layout)) }; }
  dispose() { removeEventListener('resize', this._onResize); }
}
