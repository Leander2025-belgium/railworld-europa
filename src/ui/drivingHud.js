// 9.0 Professionele Driving HUD (vervangt de oude #hudDriver-kaart).
// Alle waarden komen rechtstreeks uit de simulatie (game.hud, gevuld in gameplay/driver.js → hudData/tripData):
// snelheid, beperkende snelheid (limitAt), komende beperkingen en seinen (infra), haltes uit de dienstregeling van de rit,
// verwachte aankomst = geplande tijd + huidige vertraging, helling uit het routeprofiel, tractie/rem uit de bediening,
// deuren/pantograaf/hoofdschakelaar uit de treintoestand en de beveiliging (PZB/LZB of het nationale systeem van het land).
// Drie indelingen: compact, uitgebreid, realistische cabine (DMI-stijl). Panelen staan boven/naast de toetsenbalk:
// de hoogte van de toetsenbalk wordt gemeten (--kbH), zodat de bediening nooit meer iets afdekt.
import { t } from '../core/i18n.js';
import { fmtTime, fmtDist } from '../core/util.js';
import { aspectLabel } from '../signalling/protection.js';

export const HUD_MODES = ['extended', 'compact', 'cab'];
const legacy = { full: 'extended', minimal: 'compact' };
export const hudModeOf = (v) => HUD_MODES.includes(v) ? v : (v === 'off' || v === false) ? 'off' : (legacy[v] || 'extended');
const ASP_COL = { Hp0: '#ff3b30', Ks1: '#34d058', Ks2: '#ffcc00', Zs1: '#ffffff' };
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const tt = (k, nl, vars) => { const s = t(k, vars); return s === k ? nl : s; }; // vertaling met Nederlandse terugval
const fmtClock = (s) => s == null ? '–' : fmtTime(s, false);
// tijd tot het einde van de dag rond (dienstregeling na middernacht)
const delayTxt = (d) => { const m = Math.round((d || 0) / 60); return m >= 1 ? `+${m} min` : m <= -1 ? `${m} min` : tt('dh.onTime', 'op tijd'); };

// schaal van de snelheidsmeter: 0 … vmax afgerond op 40/50 km/h
export function dialMax(vmax) { const v = Math.max(80, vmax || 160); const step = v > 200 ? 50 : 40; return Math.ceil(v / step) * step; }
// hoek (graden, 0 = rechts, met de klok mee) voor snelheid v op een wijzerplaat van 270°
export const dialAngle = (v, max) => 135 + 270 * Math.max(0, Math.min(1, v / max));
const pt = (a, r) => { const q = a * Math.PI / 180; return [100 + r * Math.cos(q), 100 + r * Math.sin(q)]; };
const arc = (a0, a1, r) => { const [x0, y0] = pt(a0, r), [x1, y1] = pt(a1, r); return `M${x0.toFixed(2)} ${y0.toFixed(2)} A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`; };

export class DrivingHud {
  constructor(parent) {
    this.root = document.createElement('div'); this.root.id = 'dhud'; this.root.className = 'dh-extended'; this.max = 0;
    this.root.innerHTML = `
      <div class="dh-warn" hidden></div>
      <div class="dh-left dh-panel">
        <div class="dh-head"><span class="dh-sys"></span><button class="dh-mode" type="button" title="${tt('dh.modeBtn', 'HUD-indeling wisselen (compact / uitgebreid / cabine)')}">⇄</button></div>
        <div class="dh-gauge"><svg viewBox="0 0 200 200" aria-hidden="true"><g class="dh-scale"></g><path class="dh-limarc"/><path class="dh-overarc"/><path class="dh-perm"/><g class="dh-needle"><line x1="100" y1="100" x2="100" y2="24"/><circle cx="100" cy="100" r="7"/></g></svg>
          <div class="dh-num"><b class="dh-v">0</b><small>km/h</small></div><div class="dh-limbadge"><i class="dh-lim">–</i></div></div>
        <div class="dh-target"></div>
        <div class="dh-speeds"></div>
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
        <div class="dh-legend">${tt('dh.legend20', 'Routeprofiel 0–20 km: lijn = toegestane snelheid, ● sein, ▲ halte, △ doorrijden, onder: helling')}</div>
        <table class="dh-stops"><thead><tr><th>${tt('dh.stop', 'Halte')}</th><th>${tt('hud.track', 'Spoor')}</th><th>${tt('dh.sched', 'Gepland')}</th><th>${tt('dh.exp', 'Verwacht')}</th><th>${tt('dh.dist', 'Afstand')}</th></tr></thead><tbody></tbody></table>
      </div>`;
    parent.appendChild(this.root);
    this.q = (s) => this.root.querySelector(s); this.el = {}; for (const k of ['speeds', 'warn', 'sys', 'mode', 'v', 'lim', 'target', 'tr', 'trp', 'br', 'brp', 'grade', 'air', 'status', 'prot', 'compact', 'train', 'next', 'ahead', 'profile', 'cs', 'dmi', 'x', 'needle', 'limarc', 'overarc', 'perm', 'scale']) this.el[k] = this.q('.dh-' + k);
    this.el.stops = this.q('.dh-stops tbody'); this.el.left = this.q('.dh-left'); this.el.right = this.q('.dh-right');
    this.onMode = null; this.el.mode.addEventListener('click', () => this.onMode?.());
    this.watchKeyBar();
  }
  // hoogte van de toetsenbalk / aanraakknoppen meten → CSS-variabele; panelen houden die ruimte vrij
  watchKeyBar() {
    const vis = (e) => !!e && !e.hidden && e.getClientRects().length > 0 && getComputedStyle(e).display !== 'none'; // offsetParent is null bij position:fixed
    const set = () => { const kb = document.getElementById('keyBar'), tc = document.getElementById('touch'); let h = 0;
      if (vis(kb)) h = Math.max(h, innerHeight - kb.getBoundingClientRect().top);
      if (vis(tc) && tc.childElementCount) h = Math.max(h, innerHeight - tc.getBoundingClientRect().top);
      document.documentElement.style.setProperty('--kbH', Math.ceil(h) + 'px'); this.kbH = h; };
    this._kbSet = set; set(); addEventListener('resize', set);
    try { this._ro = new ResizeObserver(set); const kb = document.getElementById('keyBar'); if (kb) this._ro.observe(kb); } catch (e) { /* oud */ }
  }
  setMode(m) { if (m === this.mode) return; this.mode = m; this.root.className = 'dh-' + m; this.max = 0; this._kbSet?.(); }
  buildScale(max) {
    this.max = max; const step = max > 240 ? 50 : max > 160 ? 20 : 20, lab = max > 240 ? 50 : 40; let s = '';
    for (let v = 0; v <= max + 0.1; v += step / 2) { const a = dialAngle(v, max), major = v % step === 0, [x0, y0] = pt(a, major ? 76 : 80), [x1, y1] = pt(a, 86); s += `<line class="${major ? 'mj' : 'mn'}" x1="${x0.toFixed(1)}" y1="${y0.toFixed(1)}" x2="${x1.toFixed(1)}" y2="${y1.toFixed(1)}"/>`; }
    for (let v = 0; v <= max + 0.1; v += lab) { const [x, y] = pt(dialAngle(v, max), 63); s += `<text x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}">${v}</text>`; }
    this.el.scale.innerHTML = `<path class="dh-base" d="${arc(135, 405, 86)}"/>` + s;
  }
  update(g) {
    const H = g.hud; if (!H) return; const T = H.trip || {}, D = H.D || {}, el = this.el, m = this.mode; if (((this._n = (this._n || 0) + 1) & 7) === 0) this._kbSet?.();
    const max = dialMax(T.vmax); if (max !== this.max) this.buildScale(max);
    const v = H.v, lim = H.limit || 0, over = v > lim + 2, over2 = v > lim + 5;
    // ATP-toelating (LZB of nationaal systeem met snelheidsbewaking)
    const perm = H.lzb?.active && Number.isFinite(H.lzb.vPerm) ? H.lzb.vPerm : (H.nat?.vPerm ?? null);
    el.v.textContent = Math.round(v); el.lim.textContent = lim ? Math.round(lim) : '–';
    el.needle.setAttribute('transform', `rotate(${(dialAngle(v, max) - 270).toFixed(2)} 100 100)`);
    el.limarc.setAttribute('d', lim > 0 ? arc(135, dialAngle(lim, max), 92) : '');
    el.overarc.setAttribute('d', lim > 0 && lim < max ? arc(dialAngle(lim, max), 405, 92) : '');
    el.perm.setAttribute('d', perm != null && perm > 0 ? arc(Math.max(135, dialAngle(perm, max) - 1.2), dialAngle(perm, max) + 1.2, 96) : '');
    this.root.classList.toggle('over', over); this.root.classList.toggle('over2', over2);
    el.warn.hidden = !over; if (over) el.warn.innerHTML = `⚠ ${tt('dh.overspeed', 'Te snel')}: <b>${Math.round(v)}</b> km/h · max <b>${Math.round(lim)}</b>${over2 ? ' – ' + tt('dh.brakeNow', 'remmen!') : ''}`;
    // doel (eerstvolgende lagere snelheid: beperking, sein of halte) – zoals de doelafstandsbalk van een cabinedisplay
    const tgts = []; if (H.nextLim) tgts.push({ v: H.nextLim.v, dist: H.nextLim.dist, k: tt('dh.limit', 'beperking') });
    if (H.sig && H.sig.aspect === 'Hp0') tgts.push({ v: 0, dist: H.sig.dist, k: tt('dh.signalStop', 'sein stop') });
    if (H.stop && H.stop.dist > 0) tgts.push({ v: 0, dist: H.stop.dist, k: H.stop.name });
    const tg = tgts.sort((a, b) => a.dist - b.dist)[0];
    el.target.innerHTML = tg ? `<span>${tt('dh.target', 'Doel')}</span> <b>${Math.round(tg.v)} km/h</b> · ${fmtDist(tg.dist)} <small>${esc(tg.k)}</small><i><em style="width:${Math.max(2, Math.min(100, 100 - tg.dist / 40)).toFixed(0)}%"></em></i>` : '';
    // 9.5: baanvak-, trein- en beveiligingssnelheid apart, met de bron van de huidige zone
    if (el.speeds) { const z = H.zone; const srcTxt = z ? ({ osm: 'OSM', editor: 'editor', curve: 'boog', station: 'station', profile: 'benaderd', end: 'einde', default: 'standaard' })[z.src] || z.src : '';
      el.speeds.innerHTML = `<span title="${esc(z?.why || '')}">${tt('dh.line', 'Baanvak')} <b>${H.lineKmh != null ? Math.round(H.lineKmh) : '–'}</b>${srcTxt ? ` <small>${esc(srcTxt)}</small>` : ''}</span> · <span>${tt('dh.trainMax', 'Trein')} <b>${Math.round(T.vmax || 0)}</b></span> · <span>${tt('dh.atp', 'Beveiliging')} <b>${perm != null && perm > 0 ? Math.round(perm) : (H.freeDrive ? 'Free' : Math.round(lim))}</b></span>`; }
    // tractie / rem
    const cp = H.ctlPct || {}; const trc = cp.trac ?? Math.max(0, D.master ?? D.traction ?? 0), brk = cp.brake ?? Math.max(D.brake || 0, D.master < 0 ? -D.master : 0);
    el.tr.style.width = Math.round(trc * 100) + '%'; el.trp.textContent = Math.round(trc * 100) + '%'; el.br.style.width = Math.round(brk * 100) + '%'; el.brp.textContent = Math.round(brk * 100) + '%';
    const gpm = (H.phys?.grade || 0) * 1000; el.grade.textContent = `${gpm >= 0 ? '+' : ''}${gpm.toFixed(1).replace('.', ',')} ‰ ${gpm > 0.5 ? '↗' : gpm < -0.5 ? '↘' : '→'}`;
    el.air.textContent = H.phys ? `HL ${H.phys.hl.toFixed(1)} · C ${H.phys.c.toFixed(1)} bar` : '';
    // status deuren / pantograaf / hoofdschakelaar / omkeer
    const chip = (txt, cls) => `<span class="dh-chip ${cls}">${txt}</span>`;
    const st = [chip(`🚪 ${H.doors > 0.01 ? tt('dh.doorsOpen', 'Deuren open') : tt('dh.doorsClosed', 'Deuren dicht')}`, H.doors > 0.01 ? 'warn' : 'ok')];
    if (H.electric) st.push(chip(`⚡ ${D.panto ? tt('dh.pantoUp', 'Pantograaf op') : tt('dh.pantoDown', 'Pantograaf neer')}`, D.panto ? 'ok' : 'bad'));
    st.push(chip(`⏻ ${D.mainSwitch ? tt('dh.mainOn', 'Hoofdschakelaar in') : tt('dh.mainOff', 'Hoofdschakelaar uit')}`, D.mainSwitch ? 'ok' : 'bad'));
    st.push(chip(`↕ ${D.reverser > 0 ? tt('dh.fwd', 'Vooruit') : D.reverser < 0 ? tt('dh.rev', 'Achteruit') : tt('dh.neutral', 'Rijrichting 0')}`, D.reverser === 0 ? 'warn' : ''));
    if (H.emergency) st.push(chip('⛔ ' + tt('hud.emergency', 'Noodrem'), 'bad'));
    if (H.adhesion < 0.8) st.push(chip('❄ ' + tt('hud.lowAdh', 'Weinig adhesie'), 'warn'));
    if (H.boiler) st.push(chip(`♨ ${H.boiler.p.toFixed(1)} bar · ${Math.round(H.boiler.water * 100)}%`, ''));
    if (H.shunting) st.push(chip('↔ ' + tt('dh.shunting', 'Rangeren') + (H.siding ? ' · ' + esc(H.siding) : ''), 'warn'));
    if (H.wrongLine) st.push(chip('⇄ ' + tt('dh.wrongLine', 'Tegenspoor · max. 40') + (H.xoRes ? ' · ' + tt('dh.back', 'terug') + ' ' + esc(H.xoRes.back) : ''), 'warn'));
    if (H.cabEnd === 'rear') st.push(chip('⇆ ' + tt('dh.rearCab', 'Achterste cabine'), 'warn'));
    el.status.innerHTML = st.join('');
    this.extras(H, D);
    // beveiliging: systeemnaam + lampen
    const S = H.systems || {}; const sysName = S.nat || S.atp || 'PZB'; el.sys.textContent = [sysName, S.lzb ? 'LZB' : '', S.vig].filter(Boolean).join(' · ');
    let lamps;
    if (H.nat) { const N = H.nat; lamps = [[N.sys, true, 'b'], [N.code ? 'Code ' + N.code : N.vPerm != null ? 'V ' + N.vPerm : '', !!(N.code || N.vPerm != null), 'g'], [tt('atp.ack', 'Bevestigen'), N.ack, 'y'], [tt('atp.warn', 'Waarschuwing'), N.warn, 'y'], [tt('atp.brake', 'Remingreep'), N.service, 'r'], [N.sys + '!', N.emergency, 'r']]; }
    else { const L = H.pzb || {}; lamps = [['PZB 85', L.l85, 'b'], ['70', L.l70, 'b'], ['1000 Hz', L.h1000, 'y'], ['500 Hz', L.h500, 'r'], ['Befehl', L.befehl, 'w'], ['PZB!', L.emergency, 'r']]; }
    lamps.push(['LZB', !!H.lzb?.active, 'b'], [S.vig || 'SIFA', H.sifa && H.sifa !== 'ok', 'w'], ['AFB ' + (D.afbSet ?? ''), !!D.afb, 'g'], ['AUTO', !!H.autopilot, 'g']);
    el.prot.innerHTML = lamps.filter(x => x[0]).map(([n, on, c]) => `<span class="dh-lamp ${on ? c : ''}">${esc(n)}</span>`).join('') + (H.lzb?.active && H.lzb.target ? `<div class="dh-lzb">LZB ${Math.round(H.lzb.vPerm)} → ${Math.round(H.lzb.target.v)} km/h · ${fmtDist(H.lzb.target.dist)}</div>` : '') + (H.pzbWait ? `<div class="dh-ack">${tt('hud.pzbAck', 'Beveiliging: bevestigen!')}</div>` : '');
    // compacte regel (alleen zichtbaar in de compacte indeling)
    const sig = H.sig, ns = (T.stops || [])[0];
    const sigTxt = sig ? `<i class="dh-dot" style="background:${ASP_COL[sig.aspect] || '#ccc'}"></i>${esc(aspectLabel(sig.aspect, g.country || 'DE', sig.speed))} · ${fmtDist(sig.dist)}` : '—';
    const limTxt = H.nextLim ? `${Math.round(H.nextLim.v)} km/h · ${fmtDist(H.nextLim.dist)}` : '—';
    if (m === 'compact' || m === 'cab') el.compact.innerHTML = `<div><span>${tt('hud.nextLimit', 'Volgende beperking')}</span> <b>${limTxt}</b></div><div><span>${tt('hud.signal', 'Sein')}</span> <b>${sigTxt}</b></div>` +
      (ns ? `<div><span>${tt('dh.nextStop', 'Volgende halte')}</span> <b>${esc(ns.name)}</b> · ${fmtDist(Math.max(0, H.stop?.dist ?? ns.dist))} · ${fmtClock(ns.arr ?? ns.dep)} <b class="${(H.delay || 0) >= 60 ? 'bad' : 'ok'}">${delayTxt(H.delay)}</b></div>` : `<div>${tt('hud.noStop', 'Geen halte meer')}</div>`);
    if (m === 'compact') { this.drawProfile(g, false); return; }
    // ---- rechter paneel (uitgebreid) / planning (cabine) ----
    el.train.innerHTML = `<b>${esc(T.id || '')}</b> → <b>${esc(T.dest || '')}</b> <small>${esc(T.type || '')}</small>`;
    el.next.innerHTML = ns ? `<div class="dh-nname">${esc(ns.name)} <small>${tt('hud.track', 'spoor')} ${esc(ns.track)}</small></div>
      <div class="dh-grid"><span>${tt('dh.dist', 'Afstand')}</span><b>${fmtDist(Math.max(0, H.stop?.dist ?? ns.dist))}</b><span>${tt('dh.schedArr', 'Gepland')}</span><b>${fmtClock(ns.arr ?? ns.dep)}</b><span>${tt('dh.expArr', 'Verwacht')}</span><b>${fmtClock(ns.eta)}</b><span>${tt('dh.delay', 'Vertraging')}</span><b class="${(H.delay || 0) >= 60 ? 'bad' : 'ok'}">${delayTxt(H.delay)}</b></div>` : `<div class="dh-nname">${tt('hud.noStop', 'Geen halte meer')}</div>`;
    el.ahead.innerHTML = `<div><span>${tt('dh.curLimit', 'Toegestaan')}</span> <b>${Math.round(lim)} km/h</b></div><div><span>${tt('hud.nextLimit', 'Volgende beperking')}</span> <b>${limTxt}</b></div><div><span>${tt('hud.signal', 'Volgend sein')}</span> <b>${sigTxt}</b></div>`;
    const rows = (T.stops || []).map((x, i) => `<tr class="${i === 0 ? 'cur' : ''}"><td>${esc(x.name)}</td><td>${esc(x.track)}</td><td>${fmtClock(x.arr ?? x.dep)}</td><td class="${(H.delay || 0) >= 60 ? 'bad' : ''}">${fmtClock(x.eta)}</td><td>${fmtDist(Math.max(0, x.dist))}</td></tr>`).join('');
    if (rows !== this._rows) { this.el.stops.innerHTML = rows || `<tr><td colspan="5">${tt('hud.noStop', 'Geen halte meer')}</td></tr>`; this._rows = rows; }
    this.drawProfile(g, m === 'cab');
  }
  // 9.2: opstartlijst, ETCS-DMI en simulatiewaarden (remweg, energie, samenstelling, adhesie, koppelkrachten) – alles rechtstreeks uit de simulatie
  extras(H, D) {
    const el = this.el, S = H.startup, P = H.phys || {}, C = H.consist || {};
    const showCs = !!S && S.manual && !S.ready; el.cs.hidden = !showCs;
    if (showCs) { const lab = { battery: tt('cs.battery', 'Batterij (1)'), control: tt('cs.control', 'Stuurpost (2)'), panto: tt('cs.panto', 'Pantograaf (P)'), mainSwitch: tt('cs.main', 'Hoofdschakelaar (O)'), mr: tt('cs.mr', 'Hoofdreservoir ≥ 8,5 bar (5)'), bp: tt('cs.bp', 'Hoofdleiding 5 bar'), brakeTest: tt('cs.bt', 'Remproef (4)'), reverser: tt('cs.rev', 'Rijrichting (V)') };
      el.cs.innerHTML = `<b>${tt('cs.title', 'Opstarten')}</b> <small>HR ${S.mr.toFixed(1)} · HL ${S.bp.toFixed(1)} bar${S.comp ? ' · ' + tt('cs.comp', 'compressor') : ''}${S.aux ? ' · ' + tt('cs.aux', 'hulpcompr.') : ''}</small>` + (() => { const done = S.steps.filter(x => x.ok).length, open = S.steps.filter(x => !x.ok).slice(0, 3); return `<div class="ok">✔ ${done}/${S.steps.length}</div>` + open.map((x, i) => `<div class="${i ? '' : 'nx'}">${i ? '○' : '▶'} ${esc(lab[x.k] || x.k)}</div>`).join(''); })(); }
    const M = H.dmi; el.dmi.hidden = !M;
    if (M) { const fmt = v => v == null || !Number.isFinite(v) ? '–' : Math.round(v);
      el.dmi.innerHTML = `<div class="dh-dmih"><b>ETCS L${M.level ?? 2}</b> <span>${esc(M.mode || 'FS')}</span> <span class="st-${esc((M.status || 'CSM').toLowerCase())}">${esc(M.status || 'CSM')}</span></div>` +
        `<div class="dh-grid"><span>V perm</span><b>${fmt(M.vPerm)}</b><span>V warn</span><b>${fmt(M.vWarn)}</b><span>SBI</span><b>${fmt(M.vSbi)}</b><span>EBI</span><b>${fmt(M.vEbi)}</b>` +
        (M.vTarget != null ? `<span>${tt('dh.target', 'Doel')}</span><b>${fmt(M.vTarget)} km/h · ${fmtDist(M.distTarget || 0)}</b>` : '') + (M.release ? `<span>Release</span><b>${fmt(M.release)}</b>` : '') + `</div>`; }
    const kn = (x) => Number.isFinite(x) ? Math.round(x) : '–';
    el.x.innerHTML = `<div><span>${tt('dh.stopDist', 'Remweg (bedrijf / snel)')}</span> <b>${fmtDist(P.stopDist || 0)} / ${fmtDist(P.emDist || 0)}</b></div>` +
      `<div><span>${tt('dh.power', 'Vermogen')}</span> <b>${kn(P.kw)} kW</b> · <span>${tt('dh.energy', 'net')}</span> <b>${(P.draw || 0).toFixed(1)} kWh</b> · <span>${tt('dh.regen', 'terug')}</span> <b>${(P.regen || 0).toFixed(1)} kWh</b>${P.fuel ? ` · <b>${P.fuel.toFixed(0)} l</b>` : ''}</div>` +
      `<div><span>${tt('dh.consist', 'Trein')}</span> <b>${kn(C.lengthM)} m · ${kn(C.massT)} t</b> <small>(${C.cars || 0} ${tt('dh.cars', 'voertuigen')}, ${C.powered || 0} ${tt('dh.powered', 'aangedreven')}${C.payloadT ? ', ' + kn(C.payloadT) + ' t ' + tt('dh.payload', 'lading') : ''})</small></div>` +
      `<div><span>${tt('dh.adh', 'Adhesie')}</span> <b>${esc(P.adh || 'dry')} ${P.adhF != null ? '×' + P.adhF.toFixed(2) : ''}</b>${P.sand != null ? ` · <span>${tt('dh.sand', 'zand')}</span> <b>${Math.round(P.sand)}%${P.sanding ? ' ●' : ''}</b>` : ''} · <span>${tt('dh.coupler', 'koppeling')}</span> <b>${kn(P.cplT)} / ${kn(P.cplC)} kN</b></div>`;
  }
  // routeprofiel: toegestane snelheid (werkelijk, per 50 m), seinen met seinbeeld, haltes, helling. Cabine: verticaal (planning).
  drawProfile(g, vertical) {
    const H = g.hud, T = H.trip; const c = this.el.profile; if (!T || !c || c.offsetParent === null) return;
    const dpr = Math.min(2, devicePixelRatio || 1), W = Math.max(120, c.clientWidth), Hh = Math.max(80, c.clientHeight);
    if (c.width !== Math.round(W * dpr) || c.height !== Math.round(Hh * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(Hh * dpr); }
    const x = c.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, Hh);
    const max = dialMax(T.vmax), R = T.range, pad = 4, grH = vertical ? 0 : 14;
    // afstand → positie langs de as (cabine: logaritmisch zoals een planningsgebied, anders lineair)
    const along = vertical ? (d) => { const L = Math.log10(1 + Math.max(0, d) / 100) / Math.log10(1 + R / 100); return Hh - pad - L * (Hh - 2 * pad); } : (d) => pad + (Math.max(0, d) / R) * (W - 2 * pad);
    const across = vertical ? (v) => pad + 16 + (v / max) * (W - 2 * pad - 16) : (v) => Hh - grH - pad - (v / max) * (Hh - grH - 2 * pad);
    const P = (d, v) => vertical ? [across(v), along(d)] : [along(d), across(v)];
    x.lineWidth = 1; x.strokeStyle = 'rgba(255,255,255,.12)'; x.fillStyle = 'rgba(255,255,255,.55)'; x.font = '10px system-ui';
    for (let v = 40; v < max; v += 40) { const [ax, ay] = P(0, v), [bx, by] = P(R, v); x.beginPath(); x.moveTo(ax, ay); x.lineTo(bx, by); x.stroke(); }
    for (const km of vertical ? [0, 500, 1000, 2000, 5000, 10000, 20000] : [0, 5000, 10000, 15000, 20000]) { if (km > R) continue; const [px, py] = P(km, 0); if (vertical) x.fillText(km >= 1000 ? km / 1000 + ' km' : km + ' m', 2, py - 2); else x.fillText(km / 1000 + ' km', Math.min(px, W - 28), Hh - 2); }
    // toegestane snelheid (stapfunctie)
    const pr = T.prof || []; x.beginPath(); x.strokeStyle = '#7fd1ff'; x.lineWidth = 2;
    pr.forEach((v, i) => { const d0 = i * T.profStep; const [ax, ay] = P(d0, v); if (i === 0) x.moveTo(ax, ay); else { const [px, py] = P(d0, pr[i - 1]); x.lineTo(px, py); x.lineTo(ax, ay); } }); x.stroke();
    // huidige snelheid
    { const [px, py] = P(0, H.v); x.fillStyle = H.v > H.limit + 2 ? '#ff3b30' : '#fff'; x.beginPath(); x.arc(px, py, 4, 0, 7); x.fill(); }
    // haltes en doorrijdstations
    const tri = (d, filled, label) => { const [px, py] = P(d, 0); const yy = vertical ? py : Hh - grH - pad; x.fillStyle = x.strokeStyle = filled ? '#ffd28a' : 'rgba(255,210,138,.7)'; x.beginPath(); const xx = vertical ? pad + 8 : px; x.moveTo(xx, yy - 7); x.lineTo(xx - 5, yy + 1); x.lineTo(xx + 5, yy + 1); x.closePath(); filled ? x.fill() : x.stroke(); if (label && !vertical) { x.fillStyle = 'rgba(255,255,255,.8)'; x.fillText(label.slice(0, 14), Math.min(px + 4, W - 70), yy - 10); } };
    for (const s of T.stops || []) if (s.dist >= 0 && s.dist <= R) tri(s.dist, true, s.name);
    for (const s of T.passing || []) tri(s.dist, false, '');
    // seinen
    for (const s of T.sigs || []) { if (s.dist < 0 || s.dist > R) continue; const [px, py] = P(s.dist, vertical ? max * 0.04 : max); x.fillStyle = ASP_COL[s.aspect] || '#ccc'; x.beginPath(); if (vertical) x.arc(W - pad - 6, py, 4, 0, 7); else x.arc(px, pad + 5, 4, 0, 7); x.fill(); }
    // helling (alleen horizontaal): balkjes, rood = stijgend, blauw = dalend
    if (!vertical) for (let i = 0; i < (T.gr || []).length; i++) { const gv = T.gr[i]; const x0 = along(i * T.grStep), x1 = along(Math.min(R, (i + 1) * T.grStep)); const hgt = Math.min(6, Math.abs(gv) / 2); x.fillStyle = gv > 0 ? 'rgba(255,120,90,.8)' : 'rgba(90,160,255,.8)'; x.fillRect(x0, Hh - grH / 2 - (gv > 0 ? hgt : 0) - 2, Math.max(1, x1 - x0 - 1), hgt || 1); }
  }
  destroy() { this._ro?.disconnect(); removeEventListener('resize', this._kbSet); this.root.remove(); }
}
