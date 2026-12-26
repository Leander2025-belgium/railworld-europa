// 7.2 (P3): scenario's en uitdagingen.
//  - Ingebouwde uitdagingen: vaste rit (route, trein, traject, tijd, weer) met meetbare doelen uit het ritrapport.
//  - Eigen scenario's uit de scenario-editor: opgeslagen in localStorage, export/import als JSON.
//  - Willekeurige dienst: kiest een route, een toegelaten trein, een vertrekstation, tijd en weer.
// Doelen worden geëvalueerd op het rapport van ScoreKeeper.compute() (scoring.js).
import { _t, trMap } from '../core/i18n.js';
import { compat } from '../core/compat.js';
import { sanitizeStudio } from './studio.js';

export const GOALS = {
  minTotal: { field: 'total', cmp: '>=' }, minPunct: { field: 'punct', cmp: '>=' }, minAccuracy: { field: 'accuracy', cmp: '>=' },
  minSafety: { field: 'safety', cmp: '>=' }, minEnergy: { field: 'energy', cmp: '>=' }, minComfort: { field: 'comfort', cmp: '>=' },
  minStops: { stops: true, cmp: '>=' }, maxSpad: { ev: 'spad', cmp: '<=' }, maxEmergency: { ev: 'emergency', cmp: '<=' }, maxPzb: { ev: 'pzb', cmp: '<=' }
};
export const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
export const WEATHERS = ['clear', 'cloudy', 'lightRain', 'heavyRain', 'thunder', 'fog', 'snow', 'freezingRain', 'storm'];

const C = (id, name, route, trainId, from, to, time, season, weather, goals, extra = {}) => ({ id, name, route, trainId, from, to, dir: 1, time, season, weather, dynamicWeather: false, difficulty: 'advanced', traffic: true, events: false, goals, builtin: true, ...extra });
// RC2: titels van ingebouwde uitdagingen pas bij het tonen vertalen (volgt een taalwissel)
export const CHALLENGE_NAMES = trMap({
  'ch-rhein': 'Stipt langs de Rijn',
  'ch-gotthard': 'Gotthard in de winter',
  'ch-berlin': 'Nachtregen naar Berlijn',
  'ch-bernina': 'Comfortabel over de Bernina',
  'ch-polder': 'Zuinig door Utrecht',
  'ch-kyst': 'Kystbanen op de seconde',
  'ch-semmering': 'Semmering-precisie',
  'ch-storing': 'Storingsdag in het Zwarte Woud',
  'ch-kust': 'Ochtendtrein van de kust',
  'ch-antwerpen': 'Kopstation Antwerpen-Centraal',
  'ch-ourthe': 'Door het Ourthedal naar Guillemins',
  'ch-luxemburg': 'Grensoverschrijdend naar Luxemburg',
});
export const scenarioName = (sc) => { const b = sc && CHALLENGES.find(c => c.id === sc.id && c.name === sc.name); return b ? CHALLENGE_NAMES[b.id] : (sc?.name || ''); };
export const CHALLENGES = [
  C('ch-rhein', 'Stipt langs de Rijn', 'koeln-mainz', 'ic101', 'koln-hauptbahnhof', 'bruhl', 7 * 3600 + 40 * 60, 'autumn', 'cloudy', { minPunct: 90, maxSpad: 0, minStops: 3 }),
  C('ch-gotthard', 'Gotthard in de winter', 'gotthard', 'sbb_re460', 'arth-goldau', 'brunnen', 9 * 3600, 'winter', 'snow', { minSafety: 90, minTotal: 70, maxSpad: 0 }),
  C('ch-berlin', 'Nachtregen naar Berlijn', 'hamburg-berlin', 'ice4', 'hamburg-hauptbahnhof', 'schwarzenbek', 22 * 3600 + 50 * 60, 'autumn', 'heavyRain', { minPunct: 80, maxEmergency: 0 }),
  C('ch-bernina', 'Comfortabel over de Bernina', 'bernina', 'rhb_allegra', 'st-moritz', 'morteratsch', 11 * 3600, 'winter', 'snow', { minComfort: 85, maxEmergency: 0 }),
  C('ch-polder', 'Zuinig door Utrecht', 'amsterdam-arnhem', 'ns_virm', 'amsterdam-centraal', 'breukelen', 14 * 3600, 'summer', 'clear', { minEnergy: 80, minAccuracy: 80 }),
  C('ch-kyst', 'Kystbanen op de seconde', 'kystbanen', 'dsb_ir4', 'k-benhavn-h', 'klampenborg', 8 * 3600, 'spring', 'lightRain', { minPunct: 95, minAccuracy: 85 }),
  C('ch-semmering', 'Semmering-precisie', 'semmering', 'obb_railjet', 'wien-meidling', 'baden', 10 * 3600 + 15 * 60, 'summer', 'clear', { minAccuracy: 90, minTotal: 75 }),
  C('ch-storing', 'Storingsdag in het Zwarte Woud', 'schwarzwald', 'ic2', 'offenburg', 'haslach', 16 * 3600, 'autumn', 'fog', { minTotal: 65, maxSpad: 0 }, { events: true, difficulty: 'expert' }),
  // 8.0 (P3): uitdagingen rond de nieuwe stations en cabines
  C('ch-kust', 'Ochtendtrein van de kust', 'oostende-brussel', 'nmbs_am08', 'oostende', 'brugge', 6 * 3600 + 50 * 60, 'spring', 'fog', { minPunct: 90, minComfort: 80, maxSpad: 0 }),
  C('ch-antwerpen', 'Kopstation Antwerpen-Centraal', 'brussel-antwerpen', 'nmbs_hle18', 'mortsel-oude-god', 'antwerpen-centraal', 17 * 3600 + 30 * 60, 'autumn', 'lightRain', { minAccuracy: 85, maxSpad: 0, maxEmergency: 0 }),
  C('ch-ourthe', 'Door het Ourthedal naar Guillemins', 'gouvy-liege', 'nmbs_am96', 'tilff', 'liege-guillemins', 19 * 3600, 'winter', 'snow', { minSafety: 90, minComfort: 80 }),
  C('ch-luxemburg', 'Grensoverschrijdend naar Luxemburg', 'brussel-namen-luxembourg', 'nmbs_hle18', 'mamer', 'luxembourg', 8 * 3600 + 20 * 60, 'summer', 'clear', { minPunct: 85, minEnergy: 75 })
];

// evaluatie: [{ key, target, value, ok }]
export function evaluateGoals(goals, report) {
  const out = [];
  for (const [key, target] of Object.entries(goals || {})) {
    const G = GOALS[key]; if (!G || target == null) continue;
    const value = G.field ? report[G.field] : G.stops ? (report.stops || []).length : (report.events || []).filter(e => e.kind === G.ev).length;
    out.push({ key, target, value, ok: G.cmp === '>=' ? value >= target : value <= target });
  }
  return out;
}
export const passed = (res) => res.length > 0 && res.every(r => r.ok);

// validatie van een (geïmporteerd) scenario; geeft een opgeschoond object of gooit een fout
export function sanitizeScenario(s) {
  if (!s || typeof s !== 'object') throw new Error(_t('geen scenario-object'));
  const str = (v, max = 80) => String(v ?? '').slice(0, max);
  const o = { id: str(s.id || 'sc-' + Date.now().toString(36), 40).replace(/[^\w-]/g, ''), name: str(s.name || 'Scenario'), route: str(s.route, 60), trainId: str(s.trainId, 40), from: str(s.from, 60), to: s.to ? str(s.to, 60) : null,
    dir: s.dir === -1 ? -1 : 1, time: Math.max(0, Math.min(86399, Math.round(+s.time || 8 * 3600))), season: SEASONS.includes(s.season) ? s.season : 'summer', weather: WEATHERS.includes(s.weather) ? s.weather : 'clear',
    dynamicWeather: !!s.dynamicWeather, difficulty: ['beginner', 'advanced', 'realistic', 'expert'].includes(s.difficulty) ? s.difficulty : 'advanced', traffic: s.traffic !== false, events: !!s.events, goals: {} };
  if (!o.route || !o.from) throw new Error(_t('route en vertrekstation zijn verplicht'));
  for (const [k, v] of Object.entries(s.goals || {})) if (GOALS[k] && Number.isFinite(+v)) o.goals[k] = Math.max(0, Math.min(100, +v));
  Object.assign(o, sanitizeStudio(s)); // 9.7 Studio (v2); v1-scenario's krijgen lege lijsten
  return o;
}

// opslag (localStorage kan ontbreken of geblokkeerd zijn)
const KEY = 'rw.scenarios', BEST = 'rw.challengeBest';
const ls = { get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } } };
export const loadScenarios = () => (ls.get(KEY, []) || []).map(x => { try { return sanitizeScenario(x); } catch (e) { return null; } }).filter(Boolean);
export function saveScenario(s) { const all = loadScenarios().filter(x => x.id !== s.id); all.push(sanitizeScenario(s)); return ls.set(KEY, all); }
export function deleteScenario(id) { return ls.set(KEY, loadScenarios().filter(x => x.id !== id)); }
export const bestScores = () => ls.get(BEST, {}) || {};
export function recordResult(id, report, ok) { const b = bestScores(); const prev = b[id]; const better = !prev || report.total > prev.total; if (better || (ok && !prev.ok)) { b[id] = { total: better ? report.total : prev.total, ok: ok || !!prev?.ok, date: better ? new Date().toISOString().slice(0, 10) : prev.date }; ls.set(BEST, b); } return b[id]; }
export const exportJSON = (s) => JSON.stringify({ format: 'railworld-scenario', version: 2, scenario: sanitizeScenario(s) }, null, 2);
export function importJSON(text) { const j = JSON.parse(text); return sanitizeScenario(j && j.format === 'railworld-scenario' ? j.scenario : j); }

// scenario -> startconfig voor App.start
export const toStartCfg = (s) => ({ route: s.route, mode: 'driver', trainId: s.trainId, from: s.from, to: s.to, dir: s.dir, time: s.time, season: s.season, weather: s.weather, dynamicWeather: s.dynamicWeather, difficulty: s.difficulty, traffic: s.traffic, events: s.events, weatherPlan: s.weatherPlan, disruptions: s.disruptions, services: s.services, stopPlan: s.stopPlan, scenario: { id: s.id, name: s.name, goals: s.goals } });

// willekeurige dienst: deterministisch bij een gegeven rng (tests), anders Math.random
export function randomService(index, trains, rng = Math.random, opts = {}) {
  const pick = (a) => a[Math.floor(rng() * a.length) % a.length];
  const routes = index.filter(r => !r.journey && r.km);
  for (let tries = 0; tries < 40; tries++) {
    const r = pick(routes); const ok = trains.filter(tr => compat(tr, r, { sandbox: !!opts.sandbox }).ok && tr.cat !== 'freight');
    if (!ok.length) continue;
    const def = ok.find(x => x.id === r.defaultTrain); const tr = def && rng() < 0.4 ? def : pick(ok);
    const season = pick(SEASONS); const wx = season === 'winter' ? ['clear', 'cloudy', 'snow', 'fog', 'freezingRain'] : ['clear', 'clear', 'cloudy', 'lightRain', 'heavyRain', 'fog', 'thunder'];
    return { route: r.id, trainId: tr.id, dir: rng() < 0.5 ? 1 : -1, time: (5 + Math.floor(rng() * 18)) * 3600 + Math.floor(rng() * 4) * 15 * 60, season, weather: pick(wx), dynamicWeather: true, difficulty: 'advanced', traffic: true, events: rng() < 0.5 };
  }
  return null;
}
