// 9.6.1 Driving HUD 6.0 – professionele machinisten-HUD.
// ÉÉN BRON: de toegestane snelheid, de bron/reden van elke beperking, de eerstvolgende wijziging en het remmoment komen
// uitsluitend uit de Speed Authority Engine (signalling/authority.js → game.hud.auth). De HUD rekent zelf niets "toegestaans" uit,
// zodat hij nooit een hogere toegestane snelheid kan tonen dan de beveiliging toelaat (tests/authority961.test.mjs).
// Verder: remassistent (gameplay/brakeAdvisor.js), noodremdiagnose met dynamische herstelprocedure, logboek van
// beveiligingsmeldingen, Beginner-uitleg. Drie indelingen: compact, uitgebreid, cabine (DMI-stijl); desktop, tablet en telefoon.
import { t, _t } from '../core/i18n.js';
import { fmtTime, fmtDist } from '../core/util.js';
import { aspectLabel } from '../signalling/protection.js';
import { serviceInfo, serviceLine } from '../gameplay/serviceInfo.js';
import { HudPanels, HUD_LEVELS } from './hudLayout.js';
import { icon } from './icons.js';

export const HUD_MODES = ['extended', 'compact', 'cab'];
const legacy = { full: 'extended', minimal: 'compact' };
export const hudModeOf = (v) => HUD_MODES.includes(v) ? v : (v === 'off' || v === false) ? 'off' : (legacy[v] || 'extended');
const ASP_COL = { Hp0: '#ff3b30', Ks1: '#34d058', Ks2: '#ffcc00', Zs1: '#ffffff' };
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fill = (s, vars) => vars ? String(s).replace(/\{(\w+)\}/g, (_, n) => vars[n] ?? '') : s;
const tt = (k, nl, vars) => { const s = t(k, vars); return s === k ? fill(nl, vars) : s; }; // vertaling met Nederlandse terugval
const fmtClock = (s) => s == null ? '–' : fmtTime(s, false);
const delayTxt = (d) => { const m = Math.round((d || 0) / 60); return m >= 1 ? `+${m} min` : m <= -1 ? `${m} min` : tt('dh.onTime', 'op tijd'); };
const kmh = (v) => Number.isFinite(v) ? Math.round(v) : '–';

// schaal van de snelheidsmeter: 0 … vmax afgerond op 40/50 km/h
export function dialMax(vmax) { const v = Math.max(80, vmax || 160); const step = v > 200 ? 50 : 40; return Math.ceil(v / step) * step; }
export const dialAngle = (v, max) => 135 + 270 * Math.max(0, Math.min(1, v / max));
const pt = (a, r) => { const q = a * Math.PI / 180; return [100 + r * Math.cos(q), 100 + r * Math.sin(q)]; };
const arc = (a0, a1, r) => { if (a1 - a0 < 0.05) return ''; const [x0, y0] = pt(a0, r), [x1, y1] = pt(a1, r); return `M${x0.toFixed(2)} ${y0.toFixed(2)} A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`; };

// korte naam en uitleg van een beperkingsbron (Speed Authority)
export function sourceLabel(s) {
  const W = s.why || {};
  switch (s.key) {
    case 'line': return tt('auth.k.line', 'Baanvak');
    case 'lzbLine': return tt('auth.k.lzbLine', 'Baanvak (LZB)');
    case 'train': return tt('auth.k.train', 'Trein');
    case 'tsr': return tt('auth.k.tsr', 'Tijdelijke beperking');
    case 'switch': return tt('auth.k.switch', 'Wissels') + (W.name ? ' ' + W.name : '');
    case 'shunt': return tt('auth.k.shunt', 'Rangeren');
    case 'wrongLine': return tt('auth.k.wrongLine', 'Tegenspoor');
    case 'zs1': return tt('auth.k.zs1', 'Vervangsein / op zicht');
    case 'rear': return tt('auth.k.rear', 'Staart in lagere zone');
    case 'atp': return s.sys || tt('auth.k.atp', 'Beveiliging');
    default: return s.key;
  }
}
const AUTH_NL = { 'auth.line': 'routegegevens', 'auth.train': 'maximumsnelheid van de trein', 'auth.lzb': 'LZB-toelating', 'auth.lzbTarget': 'LZB-remcurve naar {v} km/h over {dist} m', 'auth.nat': '{sys}-bewaking {c}', 'auth.tsr': '{why}', 'auth.switch': 'afbuigende rijweg', 'auth.shunt': 'zijspoor / rangeerbeweging', 'auth.wrongLine': 'rijden op tegenspoor', 'auth.zs1': 'vervangsein', 'auth.rear': 'treinlengte: zone wordt vrijgemaakt',
  'auth.pzb.1000': '1000 Hz-remcurve → {end} km/h over {sec} s (Zugart {z})', 'auth.pzb.r1000': 'restrictieve bewaking 1000 Hz, nog {rest} m', 'auth.pzb.500': '500 Hz-remcurve → {end} km/h (Zugart {z})', 'auth.pzb.r500': 'restrictieve bewaking 500 Hz, nog {rest} m' };
export function sourceWhy(s) { const W = s.why || {}; return W.code ? tt(W.code, AUTH_NL[W.code] || '', W) : ''; }
const KIND = { limit: ['dh.k.limit', 'snelheidsbeperking'], tsr: ['dh.k.tsr', 'tijdelijke beperking'], switch: ['dh.k.switch', 'wissels'], signal: ['dh.k.signal', 'sein stop'], stop: ['dh.k.stop', 'halte'], end: ['dh.k.end', 'einde rijweg'], pzb: ['dh.k.pzb', 'PZB-curve'], pzb500: ['dh.k.pzb500', 'PZB 500 Hz-magneet'], beacon: ['dh.k.beacon', 'baken vóór rood sein'], code: ['dh.k.code', 'lagere cabinecode'], cut: ['dh.k.end', 'einde rijweg'] };
const kindTxt = (k) => { const x = KIND[k]; return x ? tt(x[0], x[1]) : (k || ''); };

export class DrivingHud {
  constructor(parent) {
    this.root = document.createElement('div'); this.root.id = 'dhud'; this.root.className = 'dh-extended'; this.max = 0;
    this.root.innerHTML = `
      <div class="dh-warn" hidden></div>
      <div class="dh-adv" hidden></div>
      <div class="dh-diag" hidden role="alertdialog" aria-live="assertive"></div>
      <div class="dh-left dh-panel">
        <div class="dh-head"><span class="dh-sys"></span><span class="dh-dmode"></span><button class="dh-mode" type="button" title="${tt('dh.modeBtn', 'HUD-indeling wisselen (compact / uitgebreid / cabine)')}">⇄</button></div>
        <div class="dh-gauge"><svg viewBox="0 0 200 200" aria-hidden="true"><g class="dh-scale"></g><path class="dh-okarc"/><path class="dh-tolarc"/><path class="dh-overarc"/><path class="dh-limarc"/><path class="dh-tgtmark"/><path class="dh-perm"/><g class="dh-needle"><line x1="100" y1="100" x2="100" y2="24"/><circle cx="100" cy="100" r="7"/></g></svg>
          <div class="dh-num"><b class="dh-v">0</b><small>km/h</small></div><div class="dh-limbadge"><i class="dh-lim">–</i><small class="dh-limsrc"></small></div><div class="dh-dirind"></div></div>
        <div class="dh-auth"></div>
        <div class="dh-target"></div>
        <div class="dh-speeds"></div>
        <div class="dh-hint" hidden></div>
        <div class="dh-bars"><div><span>${tt('hud.traction', 'Tractie')}</span><i><em class="dh-tr"></em></i><b class="dh-trp">0%</b></div><div><span>${tt('hud.brake', 'Rem')}</span><i><em class="dh-br"></em></i><b class="dh-brp">0%</b></div></div>
        <div class="dh-row dh-gradrow"><span>${tt('dh.grade', 'Helling')}</span><b class="dh-grade">–</b><span class="dh-air"></span></div>
        <div class="dh-chips dh-status"></div>
        <div class="dh-chips dh-prot"></div>
        <div class="dh-compact"></div>
        <div class="dh-cs" hidden></div>
        <div class="dh-dmi" hidden></div>
      </div>
      <div class="dh-right dh-panel">
        <div class="dh-train"></div>
        <div class="dh-next"></div>
        <div class="dh-ahead"></div>
        <div class="dh-x"></div>
        <canvas class="dh-profile" width="640" height="200"></canvas>
        <div class="dh-legend">${tt('dh.legend961', 'Profiel 0–20 km: lijn = toegestane snelheid (Speed Authority), oranje = remmoment, ● sein, ▲ halte, △ doorrijden, onder: helling')}</div>
        <table class="dh-stops"><thead><tr><th>${tt('dh.stop', 'Halte')}</th><th>${tt('hud.track', 'Spoor')}</th><th>${tt('dh.sched', 'Gepland')}</th><th>${tt('dh.exp', 'Verwacht')}</th><th>${tt('dh.dist', 'Afstand')}</th></tr></thead><tbody></tbody></table>
        <details class="dh-logbox"><summary>${tt('dh.log', 'Beveiligingslogboek')}</summary><ol class="dh-log"></ol></details>
      </div>`;
    parent.appendChild(this.root);
    this.q = (s) => this.root.querySelector(s); this.el = {};
    for (const k of ['speeds', 'warn', 'adv', 'diag', 'sys', 'dmode', 'mode', 'v', 'lim', 'limsrc', 'dirind', 'auth', 'target', 'hint', 'tr', 'trp', 'br', 'brp', 'grade', 'air', 'status', 'prot', 'compact', 'train', 'next', 'ahead', 'profile', 'cs', 'dmi', 'x', 'needle', 'limarc', 'okarc', 'tolarc', 'overarc', 'tgtmark', 'perm', 'scale', 'log']) this.el[k] = this.q('.dh-' + k);
    this.el.stops = this.q('.dh-stops tbody'); this.el.left = this.q('.dh-left'); this.el.right = this.q('.dh-right');
    this.onMode = null; this.el.mode.addEventListener('click', () => this.onMode?.());
    this.el.diag.addEventListener('click', (e) => { if (e.target.closest('.dh-dclose')) { this.diagDismissed = this._diagAt; this.el.diag.hidden = true; } });
    this.level = 'standard'; this.panelsCtl = new HudPanels(this, tt);
    this.watchKeyBar();
  }
  // 9.7.1 HUD 7.1: niveau beginner/standard/expert/immersive (zie hudLayout.js)
  setLevel(l) { if (!HUD_LEVELS.includes(l) || l === this.level) return; this.level = l; this.cls(); try { document.body.classList.toggle('hudImmersive', l === 'immersive'); /* 9.7.1: ook de toetsenbalk weg (aanraakknoppen blijven) */ } catch (e) { /* geen DOM */ } const lb = this.q('.dh-logbox'); if (lb) lb.open = l === 'expert'; this.fitPanels(); }
  cls() { const keep = ['over', 'over2'].filter(c => this.root.classList.contains(c)); this.root.className = ['dh-' + (this.mode || 'extended'), 'lvl-' + this.level, ...keep].join(' '); }
  // 9.7.1: niets mag onderaan afgeknipt worden. De toetsenbalk telt alleen mee voor een paneel dat er horizontaal boven staat;
  // past de inhoud dan nog niet, dan krimpt de snelheidsmeter (min. 55 %) zodat de onderste knoppen/indicatoren zichtbaar blijven.
  fitPanels() {
    const kb = document.getElementById('keyBar'), tc = document.getElementById('touch'), vis = (e) => !!e && !e.hidden && e.getClientRects().length > 0 && getComputedStyle(e).display !== 'none';
    const bars = [kb, tc].filter(e => vis(e) && (e !== tc || e.childElementCount)).map(e => e.getBoundingClientRect());
    for (const el of [this.el.left, this.el.right]) {
      if (!el || el.classList.contains('dh-collapsed')) { if (el) el.style.maxHeight = ''; continue; }
      const r = el.getBoundingClientRect(); if (!r.width) continue; let bottom = innerHeight - 8;
      for (const b of bars) if (b.left < r.right && b.right > r.left && b.top > r.top + 40) bottom = Math.min(bottom, b.top - 8);
      const maxH = Math.max(120, Math.floor(bottom - r.top)); el.style.maxHeight = maxH + 'px';
      if (el === this.el.left) { let f = +el.style.getPropertyValue('--gfit') || 1; // iteratief passend maken (enkele reflows, kleine DOM)
        for (let it = 0; it < 6; it++) { const over = el.scrollHeight - el.clientHeight, gh = this.q('.dh-gauge')?.getBoundingClientRect().height || 0, slack = maxH - el.offsetHeight; if (!gh) break;
          let nf = f; if (over > 1) nf = Math.max(0.55, f * (gh - over - 2) / gh); else if (slack > 16 && f < 1) nf = Math.min(1, f * (gh + slack - 10) / gh);
          if (Math.abs(nf - f) < 0.004) break; f = nf; el.style.setProperty('--gfit', f.toFixed(3)); } }
    }
  }
  watchKeyBar() {
    const vis = (e) => !!e && !e.hidden && e.getClientRects().length > 0 && getComputedStyle(e).display !== 'none';
    const set = () => { const kb = document.getElementById('keyBar'), tc = document.getElementById('touch'); let h = 0;
      if (vis(kb)) h = Math.max(h, innerHeight - kb.getBoundingClientRect().top);
      if (vis(tc) && tc.childElementCount) h = Math.max(h, innerHeight - tc.getBoundingClientRect().top);
      document.documentElement.style.setProperty('--kbH', Math.ceil(h) + 'px'); this.kbH = h; this.fitPanels(); };
    this._kbSet = set; set(); addEventListener('resize', set);
    try { this._ro = new ResizeObserver(set); const kb = document.getElementById('keyBar'); if (kb) this._ro.observe(kb); } catch (e) { /* oud */ }
  }
  setMode(m) { if (m === this.mode) return; this.mode = m; this.cls(); this.max = 0; this._kbSet?.(); }
  buildScale(max) {
    this.max = max; const step = 20, lab = max > 240 ? 50 : 40; let s = '';
    for (let v = 0; v <= max + 0.1; v += step / 2) { const a = dialAngle(v, max), major = v % step === 0, [x0, y0] = pt(a, major ? 76 : 80), [x1, y1] = pt(a, 86); s += `<line class="${major ? 'mj' : 'mn'}" x1="${x0.toFixed(1)}" y1="${y0.toFixed(1)}" x2="${x1.toFixed(1)}" y2="${y1.toFixed(1)}"/>`; }
    for (let v = 0; v <= max + 0.1; v += lab) { const [x, y] = pt(dialAngle(v, max), 63); s += `<text x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}">${v}</text>`; }
    this.el.scale.innerHTML = `<path class="dh-base" d="${arc(135, 405, 86)}"/>` + s;
  }
  update(g) {
    const H = g.hud; if (!H) return; const T = H.trip || {}, D = H.D || {}, el = this.el, m = this.mode, A = H.auth; if (((this._n = (this._n || 0) + 1) & 7) === 0) this._kbSet?.();
    const max = dialMax(T.vmax); if (max !== this.max) this.buildScale(max);
    const v = H.v, lim = H.limit || 0, over = v > lim + 2, over2 = v > lim + 5;
    const interv = A && Number.isFinite(A.interv) ? Math.max(lim, A.interv) : lim + 3; // ingreepdrempel van het actieve systeem
    el.v.textContent = Math.round(v); el.lim.textContent = lim ? Math.round(lim) : '–';
    const gov = A?.governing; el.limsrc.textContent = gov ? (gov.key === 'atp' ? (gov.sys || '') : sourceLabel(gov)) : '';
    el.needle.setAttribute('transform', `rotate(${(dialAngle(v, max) - 270).toFixed(2)} 100 100)`);
    // snelheidszones op de meter: groen = toegestaan, geel = tolerantie tot de ingreep, rood = ingreep
    el.okarc.setAttribute('d', lim > 0 ? arc(135, dialAngle(lim, max), 92) : '');
    el.tolarc.setAttribute('d', lim > 0 ? arc(dialAngle(lim, max), dialAngle(Math.min(max, interv), max), 92) : '');
    el.overarc.setAttribute('d', lim > 0 && interv < max ? arc(dialAngle(interv, max), 405, 92) : '');
    const nx = A?.next; el.tgtmark.setAttribute('d', nx && nx.v < max ? (() => { const a = dialAngle(nx.v, max), [x0, y0] = pt(a, 97), [x1, y1] = pt(a - 3, 105), [x2, y2] = pt(a + 3, 105); return `M${x0.toFixed(1)} ${y0.toFixed(1)}L${x1.toFixed(1)} ${y1.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}Z`; })() : '');
    this.root.classList.toggle('over', over); this.root.classList.toggle('over2', over2);
    el.warn.hidden = !over || !!H.diag?.open; if (over) el.warn.innerHTML = `${icon('warn', 14)} ${tt('dh.overspeed', 'Te snel')}: <b>${Math.round(v)}</b> ${_t('km/h · max')} <b>${Math.round(lim)}</b>${gov ? ' <small>(' + esc(sourceLabel(gov)) + ')</small>' : ''}${over2 ? ' – ' + tt('dh.brakeNow', 'remmen!') : ''}`;
    el.dirind.textContent = H.cabRear ? '◀' : D.reverser > 0 ? '▲' : D.reverser < 0 ? '▼' : '●';
    el.dirind.title = D.reverser > 0 ? tt('dh.fwd', 'Vooruit') : D.reverser < 0 ? tt('dh.rev', 'Achteruit') : tt('dh.neutral', 'Rijrichting 0');
    // toegestane snelheid met bron en reden van iedere actieve beperking
    if (A) { const rows = A.sources.slice(0, 5);
      el.auth.innerHTML = `<div class="dh-authh"><span>${tt('dh.allowed', 'Toegestaan')}</span> <b>${kmh(lim)} km/h</b>${A.free ? ' <small>Free Drive</small>' : ''}</div>` +
        rows.map(s => `<div class="dh-src${s === gov ? ' gov' : ''}"><b>${kmh(s.v)}</b><span>${esc(sourceLabel(s))}</span><small>${esc(sourceWhy(s))}</small></div>`).join('') +
        (A.clear ? `<div class="dh-src clr"><b>${kmh(A.clear.v)}</b><span>${tt('dh.clear', 'na vrijmaken')}</span><small>${tt('dh.clearIn', 'staart nog {m} m in de lagere zone', { m: A.clear.dist })}</small></div>` : ''); }
    else el.auth.innerHTML = '';
    // eerstvolgende wijziging + remmoment
    const B = A?.brake; const adv = H.adv;
    el.target.innerHTML = nx ? `<span>${tt('dh.next', 'Volgende')}</span> <b>${kmh(nx.v)} km/h</b> · ${fmtDist(nx.dist)} <small>${esc(kindTxt(nx.kind))}</small><i><em style="width:${Math.max(2, Math.min(100, 100 - nx.dist / 40)).toFixed(0)}%"></em></i>` +
      (B && H.driveMode !== 'expert' ? `<div class="dh-bp ${B.inM <= 0 ? 'now' : B.inM < 300 ? 'soon' : ''}">${B.inM <= 0 ? tt('dh.brakeNowPt', 'Remmoment bereikt') : tt('dh.brakeIn', 'Remmen over {m}', { m: fmtDist(B.inM) })} <small>(${tt('dh.need', 'remweg')} ${fmtDist(B.need)})</small></div>` : '') : `<span class="dh-muted">${tt('dh.noChange', 'Geen lagere snelheid binnen 6 km')}</span>`;
    if (el.speeds) { const z = H.zone; const srcTxt = z ? ({ osm: 'OSM', editor: 'editor', curve: tt('dh.src.curve', 'boog'), station: 'station', profile: tt('dh.src.profile', 'benaderd'), end: tt('dh.src.end', 'einde'), default: tt('dh.src.default', 'standaard') })[z.src] || z.src : '';
      const pc = A && Number.isFinite(A.protCap) ? Math.round(A.protCap) : null;
      el.speeds.innerHTML = `<span title="${esc(z?.why || '')}">${tt('dh.line', 'Baanvak')} <b>${A ? kmh(A.line) : kmh(H.lineKmh)}</b>${srcTxt ? ` <small>${esc(srcTxt)}</small>` : ''}</span> · <span>${tt('dh.trainMax', 'Trein')} <b>${Math.round(T.vmax || 0)}</b></span> · <span>${esc(A?.sys || tt('dh.atp', 'Beveiliging'))} <b>${pc != null ? pc : '—'}</b></span>`; }
    // remassistent (optioneel; vervangt de beveiliging niet)
    const showAdv = adv && !adv.quiet && adv.state !== 'ok' && !H.diag?.open;
    el.adv.hidden = !showAdv; if (showAdv) { const AT = adv.target;
      const msg = { prepare: tt('adv.prepare', 'Remmen voorbereiden: {v} km/h over {d}', { v: kmh(AT?.v), d: fmtDist(AT?.dist || 0) }), brake: tt('adv.brake', 'Nu remmen naar {v} km/h – vertraging {a} m/s²', { v: kmh(AT?.v), a: adv.reqDecel.toFixed(2) }), low: tt('adv.low', 'Onvoldoende remmen! Nodig {a} m/s², nu {n} m/s²', { a: adv.reqDecel.toFixed(2), n: Math.max(0, -(H.accel || 0)).toFixed(2) }), over: tt('adv.over', 'Boven de toegestane snelheid – remmen tot {v} km/h', { v: kmh(lim) }), hold: tt('adv.hold', 'Stilstaan: doel 0 km/h') }[adv.state] || '';
      el.adv.className = 'dh-adv st-' + adv.state; el.adv.innerHTML = `<b>${tt('adv.title', 'Remassistent')}</b> ${esc(msg)}${adv.adh < 0.95 ? ` <small>· ${tt('adv.adh', 'adhesie')} ×${adv.adh.toFixed(2)}</small>` : ''}`; }
    const hint = H.hint; el.hint.hidden = !hint; if (hint) el.hint.innerHTML = icon('bulb', 14) + ' ' + esc(tt(hint.code, HINT_NL[hint.code] || '', hint));
    el.dmode.textContent = tt('mode961.' + (H.driveMode || 'realistic'), ({ beginner: 'Beginner', realistic: 'Realistic', expert: 'Expert' })[H.driveMode || 'realistic']);
    // tractie / rem (kN) / druk
    const cp = H.ctlPct || {}; const trc = cp.trac ?? Math.max(0, D.master ?? D.traction ?? 0), brk = cp.brake ?? Math.max(D.brake || 0, D.master < 0 ? -D.master : 0); const P = H.phys || {};
    el.tr.style.width = Math.round(trc * 100) + '%'; el.trp.textContent = `${Math.round(trc * 100)}% · ${Math.round((P.trac || 0) / 1000)} kN`; el.br.style.width = Math.round(brk * 100) + '%'; el.brp.textContent = `${Math.round(brk * 100)}% · ${Math.round(((P.pn || 0) + (P.ed || 0)) / 1000)} kN`;
    const gpm = (P.grade || 0) * 1000; el.grade.textContent = `${gpm >= 0 ? '+' : ''}${gpm.toFixed(1).replace('.', ',')} ‰ ${gpm > 0.5 ? '↗' : gpm < -0.5 ? '↘' : '→'}`;
    el.air.textContent = H.phys ? `HL ${P.hl.toFixed(1)} · C ${P.c.toFixed(1)} bar` : '';
    const chip = (txt, cls) => `<span class="dh-chip ${cls}">${txt}</span>`;
    const st = [chip(`${icon('doors', 14)} ${H.doors > 0.01 ? tt('dh.doorsOpen', 'Deuren open') : tt('dh.doorsClosed', 'Deuren dicht')}`, H.doors > 0.01 ? 'warn' : 'ok')];
    if (H.electric) st.push(chip(`${icon('bolt', 14)} ${D.panto ? tt('dh.pantoUp', 'Pantograaf op') : tt('dh.pantoDown', 'Pantograaf neer')}`, D.panto ? 'ok' : 'bad'));
    st.push(chip(`⏻ ${D.mainSwitch ? tt('dh.mainOn', 'Hoofdschakelaar in') : tt('dh.mainOff', 'Hoofdschakelaar uit')}`, D.mainSwitch ? 'ok' : 'bad'));
    if (H.climate && (H.climate.fog > 0.3 || H.climate.mode === 'off' || this.level === 'expert')) { const C = H.climate; st.push(chip(`${icon('thermo', 14)} ${String(C.T).replace('.', ',')} °C · ${tt('dh.hvac.' + C.mode, ({ off: _t('klimaat uit'), vent: 'ventilatie', heat: 'verwarming', cool: 'airco', auto: 'auto' })[C.mode])}${C.fog > 0.3 ? ' · ' + tt('dh.fogged', 'ruit beslagen') : ''}`, C.fog > 0.3 ? 'warn' : C.mode === 'off' ? 'bad' : 'ok')); } // 10.0: alleen bij beslagen ruit/klimaat uit of in Expert (past op 1024×600)
    if (H.wind && (Math.abs(H.wind.head) >= 15 || H.wind.cross >= 25)) st.push(chip(`${icon('wind', 14)} ${H.wind.head >= 0 ? tt('dh.headwind', 'tegenwind') : tt('dh.tailwind', 'meewind')} ${Math.abs(H.wind.head)} · ${tt('dh.crosswind', 'zijwind')} ${H.wind.cross} km/h${H.wind.live ? '' : ' (' + tt('dh.simulated', 'gesimuleerd') + ')'}`, H.wind.cross >= 60 ? 'warn' : 'info'));
    st.push(chip(`↕ ${D.reverser > 0 ? tt('dh.fwd', 'Vooruit') : D.reverser < 0 ? tt('dh.rev', 'Achteruit') : tt('dh.neutral', 'Rijrichting 0')}`, D.reverser === 0 ? 'warn' : ''));
    if (H.emergency) st.push(chip(icon('stop', 14) + ' ' + tt('hud.emergency', 'Noodrem'), 'bad'));
    if (H.adhesion < 0.8 || (P.adhF != null && P.adhF < 0.8)) st.push(chip(icon('snow', 14) + ' ' + tt('hud.lowAdh', 'Weinig adhesie'), 'warn'));
    if (H.boiler) st.push(chip(`${icon('steam', 14)} ${H.boiler.p.toFixed(1)} bar · ${Math.round(H.boiler.water * 100)}%`, ''));
    if (H.shunting) st.push(chip('↔ ' + tt('dh.shunting', 'Rangeren') + (H.siding ? ' · ' + esc(H.siding) : ''), 'warn'));
    if (H.wrongLine) st.push(chip('⇄ ' + tt('dh.wrongLine', 'Tegenspoor · max. 40') + (H.xoRes ? ' · ' + tt('dh.back', 'terug') + ' ' + esc(H.xoRes.back) : ''), 'warn'));
    if (H.cabEnd === 'rear') st.push(chip('⇆ ' + tt('dh.rearCab', 'Achterste cabine'), 'warn'));
    el.status.innerHTML = st.join('');
    this.extras(H, D);
    // actieve beveiligingssystemen + lampen
    const S = H.systems || {}; const sysName = S.nat || S.atp || H.atp || 'PZB'; el.sys.textContent = [sysName, H.lzb?.active ? 'LZB' : '', S.vig].filter(Boolean).join(' · ');
    let lamps;
    if (H.nat) { const N = H.nat; lamps = [[N.sys, true, 'b'], [N.code ? 'Code ' + N.code : N.vPerm != null ? 'V ' + N.vPerm : '', !!(N.code || N.vPerm != null), 'g'], [tt('atp.ack', 'Bevestigen'), N.ack, 'y'], [tt('atp.warn', 'Waarschuwing'), N.warn, 'y'], [tt('atp.brake', 'Remingreep'), N.service, 'r'], [N.sys + '!', N.emergency, 'r']]; }
    else { const L = H.pzb || {}; lamps = [['55', L.l55, 'b'], ['70', L.l70, 'b'], ['85', L.l85, 'b'], ['1000 Hz', L.h1000, 'y'], ['500 Hz', L.h500, 'r'], ['Befehl', L.befehl, 'w'], ['PZB!', L.emergency, 'r'], ['Zugart ' + (L.zugart || 'O'), false, '']]; }
    lamps.push(['LZB', !!H.lzb?.active, 'b'], [S.vig || 'SIFA', H.sifa && H.sifa !== 'ok', 'w'], ['AFB ' + (D.afbSet ?? ''), !!D.afb, 'g'], ['AUTO', !!H.autopilot, 'g']);
    el.prot.innerHTML = lamps.filter(x => x[0]).map(([n, on, c]) => `<span class="dh-lamp ${on ? c : ''}">${esc(n)}</span>`).join('') + (H.lzb?.active && H.lzb.target ? `<div class="dh-lzb">LZB ${Math.round(H.lzb.vPerm)} → ${Math.round(H.lzb.target.v)} km/h · ${fmtDist(H.lzb.target.dist)}</div>` : '') + (H.pzbWait ? `<div class="dh-ack">${tt('hud.pzbAck', 'Beveiliging: bevestigen!')}</div>` : '');
    this.diagPanel(H);
    this.logList(H);
    const sig = H.sigHidden ? null : H.sig, ns = (T.stops || [])[0];
    const sigTxt = sig ? `<i class="dh-dot" style="background:${ASP_COL[sig.aspect] || '#ccc'}"></i>${esc(aspectLabel(sig.aspect, g.country || 'DE', sig.speed))} · ${fmtDist(sig.dist)}` : (H.sigHidden ? tt('dh.sigUnseen', 'nog niet zichtbaar') : '—');
    const limTxt = nx ? `${kmh(nx.v)} km/h · ${fmtDist(nx.dist)}` : '—';
    if (m === 'compact' || m === 'cab') el.compact.innerHTML = `<div><span>${tt('hud.nextLimit', 'Volgende beperking')}</span> <b>${limTxt}</b></div><div><span>${tt('hud.signal', 'Sein')}</span> <b>${sigTxt}</b></div>` +
      (ns ? `<div><span>${tt('dh.nextStop', 'Volgende halte')}</span> <b>${esc(ns.name)}</b> · ${fmtDist(Math.max(0, H.stop?.dist ?? ns.dist))} · ${fmtClock(ns.arr ?? ns.dep)} <b class="${(H.delay || 0) >= 60 ? 'bad' : 'ok'}">${delayTxt(H.delay)}</b></div>` : `<div>${tt('hud.noStop', 'Geen halte meer')}</div>`);
    if (m === 'compact') { this.drawProfile(g, false); return; }
    { const si = serviceInfo(g), sl = serviceLine(si, t); // 9.7.1 Destination Intelligence: zelfde bron als displays en omroepen
      const h = `<b>${esc(si?.trainNo || T.id || '')}</b> → <b>${esc(si?.finalDest || T.dest || '')}</b> <small>${esc(T.type || '')}</small>` + (sl ? `<div class="dh-svc"><small>${esc(sl)}</small></div>` : '');
      if (h !== this._trainH) { el.train.innerHTML = h; this._trainH = h; } }
    el.next.innerHTML = ns ? `<div class="dh-nname">${esc(ns.name)} <small>${tt('hud.track', 'spoor')} ${esc(ns.track)}</small></div>
      <div class="dh-grid"><span>${tt('dh.dist', 'Afstand')}</span><b>${fmtDist(Math.max(0, H.stop?.dist ?? ns.dist))}</b><span>${tt('dh.schedArr', 'Gepland')}</span><b>${fmtClock(ns.arr ?? ns.dep)}</b><span>${tt('dh.expArr', 'Verwacht')}</span><b title="${tt('dh.etaInfo', 'berekend uit snelheid, afstand, beperkingen, helling, massa en halteertijd')}">${ns.etaLow ? '≥ ' : ''}${fmtClock(ns.eta)}${ns.early ? ' <small>' + tt('dh.early', 'te vroeg – wachten') + '</small>' : ''}</b><span>${tt('dh.delay', 'Vertraging')}</span><b class="${(H.delay || 0) >= 60 ? 'bad' : 'ok'}">${delayTxt(H.delay)}</b></div>` : `<div class="dh-nname">${tt('hud.noStop', 'Geen halte meer')}</div>`;
    el.ahead.innerHTML = `<div><span>${tt('dh.curLimit', 'Toegestaan')}</span> <b>${kmh(lim)} km/h</b> <small>${gov ? esc(sourceLabel(gov)) : ''}</small></div><div><span>${tt('hud.nextLimit', 'Volgende beperking')}</span> <b>${limTxt}</b></div><div><span>${tt('hud.signal', 'Volgend sein')}</span> <b>${sigTxt}</b></div>`;
    const rows = (T.stops || []).map((x, i) => `<tr class="${i === 0 ? 'cur' : ''}"><td>${esc(x.name)}</td><td>${esc(x.track)}</td><td>${fmtClock(x.arr ?? x.dep)}</td><td class="${x.arr != null && x.eta != null && x.eta - x.arr >= 60 ? 'bad' : ''}">${x.etaLow ? '≥' : ''}${fmtClock(x.eta)}</td><td>${fmtDist(Math.max(0, x.dist))}</td></tr>`).join('');
    if (rows !== this._rows) { this.el.stops.innerHTML = rows || `<tr><td colspan="5">${tt('hud.noStop', 'Geen halte meer')}</td></tr>`; this._rows = rows; }
    this.drawProfile(g, m === 'cab');
  }
  // noodremdiagnose: oorzaak, systeem, snelheden, zone, dynamische herstelstappen, remdruk, tractieblokkering
  diagPanel(H) {
    const G = H.diag, el = this.el.diag; this._diagAt = G?.at;
    if (!G || this.diagDismissed === G.at) { el.hidden = true; return; }
    el.hidden = false; el.className = 'dh-diag' + (G.open ? '' : ' done');
    const zone = G.zone ? ({ '1000': tt('diag.z.1000', '1000 Hz-bewaking'), '500': tt('diag.z.500', '500 Hz-bewaking'), r1000: tt('diag.z.r1000', 'restrictieve 1000 Hz-bewaking'), r500: tt('diag.z.r500', 'restrictieve 500 Hz-bewaking'), '2000': tt('diag.z.2000', '2000 Hz (rood sein)') })[G.zone] || G.zone : '—';
    const cause = tt(G.code, DIAG_NL[G.code] || G.reason || '', { r: G.reason, v: G.v, lim: G.allowed });
    const steps = (G.steps || []).map(s => `<li>${esc(tt(s.code, DIAG_NL[s.code] || s.code, s))}</li>`).join('');
    el.innerHTML = `<div class="dh-dh"><b>${icon('stop', 14)} ${tt('diag.title', 'Noodremming – diagnose')}</b><button class="dh-dclose" type="button" aria-label="${tt('diag.close', 'Sluiten')}">${icon('close', 14)}</button></div>
      <div class="dh-dc">${esc(cause)}</div>${G.reason && G.code !== 'diag.manual' ? `<div class="dh-dr"><small>${esc(G.reason)}</small></div>` : ''}
      <div class="dh-grid"><span>${tt('diag.sys', 'Systeem')}</span><b>${esc(G.sys)}${G.zugart ? ' · Zugart ' + esc(G.zugart) : ''}</b><span>${tt('diag.zone', 'Bewakingszone')}</span><b>${esc(zone)}${G.restrictive ? ' (' + tt('diag.restr', 'restrictief') + ')' : ''}</b>
      <span>${tt('diag.vAt', 'Snelheid bij ingreep')}</span><b>${kmh(G.v)} km/h</b><span>${tt('diag.vAllowed', 'Toegestaan op dat moment')}</span><b>${G.allowed != null ? kmh(G.allowed) + ' km/h' : '—'}</b>
      <span>${tt('diag.pressure', 'Remdruk')}</span><b>HL ${(G.hl ?? 0).toFixed(1)} · C ${(G.c ?? 0).toFixed(1)} bar</b><span>${tt('diag.traction', 'Tractie')}</span><b class="${G.tracBlocked ? 'bad' : 'ok'}">${G.tracBlocked ? tt('diag.blocked', 'geblokkeerd') : tt('diag.free', 'vrij')}</b></div>
      <div class="dh-dsteps"><b>${G.open ? tt('diag.todo', 'Om verder te rijden:') : tt('diag.resolved', 'Opgelost – je mag verder rijden.')}</b><ol>${steps}</ol></div>`;
  }
  logList(H) {
    const L = H.protLog || []; const key = L.length + ':' + (L[L.length - 1]?.t ?? '') + ':' + (L[L.length - 1]?.code ?? ''); if (key === this._logKey) return; this._logKey = key;
    this.el.log.innerHTML = L.slice().reverse().map(e => `<li><time>${fmtClock(e.t)}</time> <b>${esc(e.sys || '')}</b> ${esc(tt(e.code, LOG_NL[e.code] || DIAG_NL[e.code] || e.code, e))}${e.why ? ' – ' + esc(tt(e.why, WHY_NL[e.why] || e.why, { m: e.rest })) : ''}</li>`).join('') || `<li>${tt('dh.logEmpty', 'Nog geen meldingen')}</li>`;
  }
  extras(H, D) {
    const el = this.el, S = H.startup, P = H.phys || {}, C = H.consist || {};
    const showCs = !!S && S.manual && !S.ready; el.cs.hidden = !showCs;
    if (showCs) { const lab = { battery: tt('cs.battery', 'Batterij (1)'), control: tt('cs.control', 'Stuurpost (2)'), panto: tt('cs.panto', 'Pantograaf (P)'), mainSwitch: tt('cs.main', 'Hoofdschakelaar (O)'), mr: tt('cs.mr', 'Hoofdreservoir ≥ 8,5 bar (5)'), bp: tt('cs.bp', 'Hoofdleiding 5 bar'), brakeTest: tt('cs.bt', 'Remproef (4)'), reverser: tt('cs.rev', 'Rijrichting (V)') };
      el.cs.innerHTML = `<b>${tt('cs.title', 'Opstarten')}</b> <small>HR ${S.mr.toFixed(1)} · HL ${S.bp.toFixed(1)} bar${S.comp ? ' · ' + tt('cs.comp', 'compressor') : ''}${S.aux ? ' · ' + tt('cs.aux', 'hulpcompr.') : ''}</small>` + (() => { const done = S.steps.filter(x => x.ok).length, open = S.steps.filter(x => !x.ok).slice(0, 3); return `<div class="ok">${icon('check', 14)} ${done}/${S.steps.length}</div>` + open.map((x, i) => `<div class="${i ? '' : 'nx'}">${i ? '○' : '▶'} ${esc(lab[x.k] || x.k)}</div>`).join(''); })(); }
    const M = H.dmi; el.dmi.hidden = !M;
    if (M) { const fmt = v => v == null || !Number.isFinite(v) ? '–' : Math.round(v);
      el.dmi.innerHTML = `<div class="dh-dmih"><b>${_t('ETCS L')}${M.level ?? 2}</b> <span>${esc(M.mode || 'FS')}</span> <span class="st-${esc((M.status || 'CSM').toLowerCase())}">${esc(M.status || 'CSM')}</span></div>` +
        `<div class="dh-grid"><span>${_t('V perm')}</span><b>${fmt(M.vPerm)}</b><span>${_t('V warn')}</span><b>${fmt(M.vWarn)}</b><span>${_t('SBI')}</span><b>${fmt(M.vSbi)}</b><span>${_t('EBI')}</span><b>${fmt(M.vEbi)}</b>` +
        (M.vTarget != null ? `<span>${tt('dh.target', 'Doel')}</span><b>${fmt(M.vTarget)} km/h · ${fmtDist(M.distTarget || 0)}</b>` : '') + (M.release ? `<span>${_t('Release')}</span><b>${fmt(M.release)}</b>` : '') + `</div>`; }
    const kn = (x) => Number.isFinite(x) ? Math.round(x) : '–';
    el.x.innerHTML = `<div><span>${tt('dh.stopDist', 'Remweg (bedrijf / snel)')}</span> <b>${fmtDist(P.stopDist || 0)} / ${fmtDist(P.emDist || 0)}</b>${H.auth ? ` · <span>${tt('dh.bTrain', 'remvermogen')}</span> <b>${H.auth.bTrain.toFixed(2)} m/s²</b>` : ''}</div>` +
      `<div><span>${tt('dh.power', 'Vermogen')}</span> <b>${kn(P.kw)} kW</b> · <span>${tt('dh.energy', 'net')}</span> <b>${(P.draw || 0).toFixed(1)} kWh</b> · <span>${tt('dh.regen', 'terug')}</span> <b>${(P.regen || 0).toFixed(1)} kWh</b>${P.fuel ? ` · <b>${P.fuel.toFixed(0)} l</b>` : ''}</div>` +
      `<div><span>${tt('dh.consist', 'Trein')}</span> <b>${kn(C.lengthM)} m · ${kn(C.massT)} t</b> <small>(${C.cars || 0} ${tt('dh.cars', 'voertuigen')}, ${C.powered || 0} ${tt('dh.powered', 'aangedreven')}${C.payloadT ? ', ' + kn(C.payloadT) + ' t ' + tt('dh.payload', 'lading') : ''})</small></div>` +
      `<div><span>${tt('dh.adh', 'Adhesie')}</span> <b>${esc(P.adh || 'dry')} ${P.adhF != null ? '×' + P.adhF.toFixed(2) : ''}</b>${P.sand != null ? ` · <span>${tt('dh.sand', 'zand')}</span> <b>${Math.round(P.sand)}%${P.sanding ? ' ●' : ''}</b>` : ''} · <span>${tt('dh.coupler', 'koppeling')}</span> <b>${kn(P.cplT)} / ${kn(P.cplC)} kN</b></div>`;
  }
  drawProfile(g, vertical) {
    const H = g.hud, T = H.trip; const c = this.el.profile; if (!T || !c || c.offsetParent === null) return;
    const dpr = Math.min(2, devicePixelRatio || 1), W = Math.max(120, c.clientWidth), Hh = Math.max(80, c.clientHeight);
    if (c.width !== Math.round(W * dpr) || c.height !== Math.round(Hh * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(Hh * dpr); }
    const x = c.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, Hh);
    const max = dialMax(T.vmax), R = T.range, pad = 4, grH = vertical ? 0 : 14;
    const along = vertical ? (d) => { const L = Math.log10(1 + Math.max(0, d) / 100) / Math.log10(1 + R / 100); return Hh - pad - L * (Hh - 2 * pad); } : (d) => pad + (Math.max(0, d) / R) * (W - 2 * pad);
    const across = vertical ? (v) => pad + 16 + (v / max) * (W - 2 * pad - 16) : (v) => Hh - grH - pad - (v / max) * (Hh - grH - 2 * pad);
    const P = (d, v) => vertical ? [across(v), along(d)] : [along(d), across(v)];
    x.lineWidth = 1; x.strokeStyle = 'rgba(255,255,255,.12)'; x.fillStyle = 'rgba(255,255,255,.55)'; x.font = '10px system-ui';
    for (let v = 40; v < max; v += 40) { const [ax, ay] = P(0, v), [bx, by] = P(R, v); x.beginPath(); x.moveTo(ax, ay); x.lineTo(bx, by); x.stroke(); }
    for (const km of vertical ? [0, 500, 1000, 2000, 5000, 10000, 20000] : [0, 5000, 10000, 15000, 20000]) { if (km > R) continue; const [px, py] = P(km, 0); if (vertical) x.fillText(km >= 1000 ? km / 1000 + ' km' : km + ' m', 2, py - 2); else x.fillText(km / 1000 + ' km', Math.min(px, W - 28), Hh - 2); }
    // toegestane snelheid: statisch profiel; het eerste stuk is begrensd door de Speed Authority (bewakingscurve)
    const cap = H.limit || Infinity, pr = (T.prof || []).map((v, i) => i === 0 ? Math.min(v, cap) : v); x.beginPath(); x.strokeStyle = '#7fd1ff'; x.lineWidth = 2;
    pr.forEach((v, i) => { const d0 = i * T.profStep; const [ax, ay] = P(d0, v); if (i === 0) x.moveTo(ax, ay); else { const [px, py] = P(d0, pr[i - 1]); x.lineTo(px, py); x.lineTo(ax, ay); } }); x.stroke();
    const B = H.auth?.brake; if (B && B.inM > 0 && B.inM < R && H.driveMode !== 'expert') { const [bx, by] = P(B.inM, 0), [tx, ty] = P(B.inM, max); x.strokeStyle = '#ffb000'; x.setLineDash([4, 3]); x.beginPath(); x.moveTo(bx, by); x.lineTo(tx, ty); x.stroke(); x.setLineDash([]); }
    { const [px, py] = P(0, H.v); x.fillStyle = H.v > H.limit + 2 ? '#ff3b30' : '#fff'; x.beginPath(); x.arc(px, py, 4, 0, 7); x.fill(); }
    const tri = (d, filled, label) => { const [px, py] = P(d, 0); const yy = vertical ? py : Hh - grH - pad; x.fillStyle = x.strokeStyle = filled ? '#ffd28a' : 'rgba(255,210,138,.7)'; x.beginPath(); const xx = vertical ? pad + 8 : px; x.moveTo(xx, yy - 7); x.lineTo(xx - 5, yy + 1); x.lineTo(xx + 5, yy + 1); x.closePath(); filled ? x.fill() : x.stroke(); if (label && !vertical) { x.fillStyle = 'rgba(255,255,255,.8)'; x.fillText(label.slice(0, 14), Math.min(px + 4, W - 70), yy - 10); } };
    for (const s of T.stops || []) if (s.dist >= 0 && s.dist <= R) tri(s.dist, true, s.name);
    for (const s of T.passing || []) tri(s.dist, false, '');
    if (!H.sigHidden) for (const s of T.sigs || []) { if (s.dist < 0 || s.dist > R) continue; const [px, py] = P(s.dist, vertical ? max * 0.04 : max); x.fillStyle = ASP_COL[s.aspect] || '#ccc'; x.beginPath(); if (vertical) x.arc(W - pad - 6, py, 4, 0, 7); else x.arc(px, pad + 5, 4, 0, 7); x.fill(); }
    if (!vertical) for (let i = 0; i < (T.gr || []).length; i++) { const gv = T.gr[i]; const x0 = along(i * T.grStep), x1 = along(Math.min(R, (i + 1) * T.grStep)); const hgt = Math.min(6, Math.abs(gv) / 2); x.fillStyle = gv > 0 ? 'rgba(255,120,90,.8)' : 'rgba(90,160,255,.8)'; x.fillRect(x0, Hh - grH / 2 - (gv > 0 ? hgt : 0) - 2, Math.max(1, x1 - x0 - 1), hgt || 1); }
  }
  destroy() { try { document.body.classList.remove('hudImmersive'); } catch (e) { /* geen DOM */ } this._ro?.disconnect(); removeEventListener('resize', this._kbSet); this.panelsCtl?.dispose?.(); /* RC2: resize-luisteraar van HudPanels hield de oude HUD (en rit) vast */ this.root.remove(); }
}

// Nederlandse terugvalteksten (vertalingen in data/i18n/*.json)
export const HINT_NL = {
  'hint.pzbTrip': 'PZB heeft een dwangremming gegeven. Stop de trein en druk dan op Frei (R).',
  'hint.restr': 'Restrictieve PZB-bewaking ({hz} Hz, Zugart {za}): na de beïnvloeding reed je langer dan 15 s onder 10 km/h. Toegestaan {v} km/h, nog {rest} m.',
  'hint.restr500': 'Restrictieve PZB-bewaking 500 Hz (Zugart {za}): toegestaan {v} km/h, nog {rest} m; daarna {v2} km/h (1000 Hz) nog {rest2} m.',
  'hint.pzb500': 'PZB 500 Hz: het hoofdsein vóór je stond op stop bij het passeren van de magneet. Toegestaan {v} km/h, daalt tot {end} km/h.',
  'hint.pzb1000': 'PZB 1000 Hz: voorsein "stop verwachten". Rem binnen {sec} s tot {end} km/h. Vrijgeven (Frei) mag pas na 700 m.',
  'hint.freiOk': 'Het hoofdsein toont rijden: je mag de 1000 Hz-bewaking nu met Frei (R) beëindigen.',
  'hint.lzb': 'LZB-geleiding: de cabine toont de toegestane snelheid; PZB-magneten zijn onderdrukt.',
  'hint.natAck': '{sys}: bevestig de waarschuwing (Q).',
  'hint.natCurve': '{sys} bewaakt een remcurve: maximaal {v} km/h.',
  'hint.clear': 'De staart van de trein rijdt nog {m} m in een lagere zone; daarna mag je {v} km/h.',
};
export const DIAG_NL = {
  'pzb.tripOver': 'PZB: snelheid {v} km/h boven de bewaakte {lim} km/h', 'pzb.trip2000': 'PZB 2000 Hz: hoofdsein op stop gepasseerd', 'pzb.tripAck': 'PZB: Wachsam niet binnen 4 s bediend', 'pzb.trip': 'PZB-dwangremming',
  'diag.natTrip': 'Beveiliging: {r}', 'diag.lzbTrip': 'LZB: snelheid {v} km/h boven de toelating {lim} km/h', 'diag.sifaTrip': 'Dodemansinrichting niet bediend', 'diag.manual': 'Noodrem door de machinist', 'diag.trailed': 'Wissel opengereden', 'diag.coupler': 'Koppeling overbelast (trein gescheiden)', 'diag.derail': 'Ontsporingsgevaar in boog', 'diag.unknown': 'Noodremming',
  'diag.stepStop': 'Wacht tot de trein stilstaat.', 'diag.stepTrac': 'Zet de tractie op 0.', 'diag.stepFrei': 'Druk op Frei / vrijgeven (R).', 'diag.stepFreiWait': 'Vrijgeven kan pas bij stilstand.', 'diag.stepRelease': '{sys}: vrijgeven (R).', 'diag.stepSifa': 'Bedien de dodemansknop ({n}).', 'diag.stepLzb': 'LZB herstelt automatisch bij stilstand.', 'diag.stepLatch': 'Los de noodrem (noodremtoets opnieuw).', 'diag.stepRefill': 'Wacht tot de hoofdleiding weer 5 bar heeft (nu {hl} bar).', 'diag.stepRestr': 'Daarna restrictieve bewaking ({hz} Hz): max. {v} km/h, nog {rest} m.', 'diag.stepRestr500': 'Daarna restrictieve bewaking 500 Hz: max. {v} km/h nog {rest} m, dan {v2} km/h nog {rest2} m.', 'diag.stepReady': 'Alles hersteld: rijden toegestaan.', 'diag.cleared': 'Noodremming opgeheven', 'diag.sysChange': 'Systeemwissel {from} → {to}',
};
export const LOG_NL = {
  'pzb.m1000': '1000 Hz-beïnvloeding bij {v} km/h', 'pzb.m500': '500 Hz-beïnvloeding bij {v} km/h', 'pzb.ack': 'Wachsam bediend', 'pzb.autoAck': 'Wachsam automatisch (Beginner)', 'pzb.frei': 'Frei: 1000 Hz-bewaking beëindigd', 'pzb.freiInvalid': 'Frei ongeldig', 'pzb.reset': 'Dwangremming vrijgegeven', 'pzb.restr': 'Restrictieve bewaking actief', 'pzb.restrEnd': 'Restrictieve bewaking beëindigd', 'pzb.end1000': '1000 Hz-bewaking beëindigd (1250 m)', 'pzb.end500': '500 Hz-bewaking beëindigd (250 m)', 'pzb.befehlPass': 'Befehl 40: sein met bevel gepasseerd ({v} km/h)', 'pzb.suppressed': 'LZB-geleiding: {hz} Hz onderdrukt',
};
export const WHY_NL = { 'pzb.why.moving': 'vrijgeven kan pas bij stilstand', 'pzb.why.in500': 'binnen de 500 Hz-bewaking is vrijgeven niet toegestaan', 'pzb.why.before700': 'vrijgeven pas 700 m na de 1000 Hz-magneet (nog {m} m)', 'pzb.why.none': 'er is geen bewaking om te beëindigen' };
