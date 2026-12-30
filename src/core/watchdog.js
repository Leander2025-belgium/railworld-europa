// 10.2 Freeze Prevention: waakhond voor de spellus (zuivere logica, met ingespoten klok; getest in tests/freeze102.test.mjs).
// - beat(t, frameMs): na elk beeld. Een beeld dat veel langer duurt dan normaal (> max(hitchMs, 4× de lopende mediaan)) wordt als
//   hapering vastgelegd, samen met de laatste speleractie (camera wisselen, RailPhone, instellingen ...): zo is te zien wat haperde.
// - action(label): de laatste speleractie onthouden.
// - check(t, active): roept de host elke seconde. Kwam er al stallMs geen beeld terwijl het spel zichtbaar loopt, dan 'stall'
//   (eenmalig per blokkade; de host herstart dan de lus). Komt er daarna nog altijd geen beeld (recoverMs zonder beeld in totaal), dan
//   'recover' (rit veilig opnieuw opbouwen vanuit een momentopname). Trage maar lopende toestellen lokken nooit een herstel uit.
// - error(t, e): uitzondering in een beeld. ≥ 5 binnen 10 s → 'errorStorm' (host verlaagt eerst de kwaliteit, daarna 'recover').
// - log: de laatste 40 gebeurtenissen (voor diagnose en het Performance Control Center).
export function createWatchdog(opt = {}) {
  const O = { stallMs: 5000, recoverMs: 20000, hitchMs: 1000, stormN: 5, stormWindow: 10000, ...opt };
  const W = { lastBeat: null, lastAction: null, lastActionAt: null, stalled: false, recovered: false, errs: [], storms: 0, log: [], frames: [], hitches: 0, recovers: 0 };
  const push = (e) => { W.log.push(e); if (W.log.length > 40) W.log.shift(); };
  const median = () => { const a = [...W.frames].sort((x, y) => x - y); return a.length ? a[a.length >> 1] : 0; };
  W.action = (label, t) => { W.lastAction = label; W.lastActionAt = t ?? null; };
  W.beat = (t, frameMs) => {
    W.lastBeat = t; if (W.stalled) { W.stalled = false; W.recovered = false; push({ t, kind: 'resumed' }); }
    if (frameMs == null) return null; const th = Math.max(O.hitchMs, 4 * median());
    W.frames.push(frameMs); if (W.frames.length > 120) W.frames.shift();
    if (W.frames.length > 10 && frameMs > th) { W.hitches++; const e = { t, kind: 'hitch', ms: Math.round(frameMs), after: W.lastAction, sinceAction: W.lastActionAt != null ? Math.round(t - W.lastActionAt) : null }; push(e); return e; }
    return null;
  };
  W.check = (t, active) => {
    if (!active || W.lastBeat == null) { if (!active && W.lastBeat != null) W.lastBeat = t; return null; } // verborgen/pauze: geen blokkade, klok meeschuiven
    const gap = t - W.lastBeat; if (gap < O.stallMs) return null;
    if (!W.stalled) { W.stalled = true; push({ t, kind: 'stall', ms: Math.round(gap), after: W.lastAction }); return 'stall'; }
    if (!W.recovered && gap >= O.recoverMs) { W.recovered = true; W.recovers++; push({ t, kind: 'recover', why: 'stall', ms: Math.round(gap) }); return 'recover'; }
    return null;
  };
  W.error = (t, err) => {
    W.errs = W.errs.filter((x) => t - x < O.stormWindow); W.errs.push(t); push({ t, kind: 'error', msg: String(err?.message || err).slice(0, 160), after: W.lastAction });
    if (W.errs.length >= O.stormN) { W.errs = []; W.storms++; if (W.storms >= 3) { W.storms = 0; W.recovers++; push({ t, kind: 'recover', why: 'errors' }); return 'recover'; } push({ t, kind: 'errorStorm' }); return 'errorStorm'; }
    return null;
  };
  W.event = (t, kind, extra) => push({ t, kind, ...extra }); // contextverlies, herstel, enz.
  return W;
}
