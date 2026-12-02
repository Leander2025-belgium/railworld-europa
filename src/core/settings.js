// Instellingen + grafische profielen (opgeslagen in localStorage).
export const PROFILES = {
  low:       { pixelRatio: 0.75, shadows: 0,    smaa: false, bloom: false, gtao: false, view: 3200, ahead: 3500, behind: 1200, lateral: 600,  trees: 0.35, grass: 0,    buildings: 0.55, texSize: 256, fog: 0.8, rainDrops: 1500, aiRender: 6 },
  medium:    { pixelRatio: 1.0,  shadows: 1024, smaa: true,  bloom: false, gtao: false, view: 4800, ahead: 5000, behind: 1600, lateral: 800,  trees: 0.65, grass: 0.4,  buildings: 0.8,  texSize: 512, fog: 1.0, rainDrops: 3000, aiRender: 10 },
  high:      { pixelRatio: 1.5,  shadows: 2048, smaa: true,  bloom: true,  gtao: false, view: 6500, ahead: 6500, behind: 2000, lateral: 1000, trees: 0.9,  grass: 0.8,  buildings: 1.0,  texSize: 512, fog: 1.1, rainDrops: 5000, aiRender: 14 },
  ultra:     { pixelRatio: 1.75, shadows: 4096, smaa: true,  bloom: true,  gtao: true,  view: 8500, ahead: 8000, behind: 2500, lateral: 1200, trees: 1.0,  grass: 1.0,  buildings: 1.0,  texSize: 1024, fog: 1.2, rainDrops: 7000, aiRender: 20 },
  cinematic: { pixelRatio: 2.0,  shadows: 4096, smaa: true,  bloom: true,  gtao: true,  view: 9500, ahead: 9000, behind: 3000, lateral: 1300, trees: 1.0,  grass: 1.0,  buildings: 1.0,  texSize: 1024, fog: 1.3, rainDrops: 9000, aiRender: 24, grade: true }
};
const KEY = 'tsd2.settings';
const DEFAULTS = { cabFov: 62, cabPitch: -5, camMotion: 0.5, hudMode: 'realistic', lang: 'nl', profile: 'high', custom: null, hud: 'full', difficulty: 'beginner', volume: { master: 0.8, train: 0.9, env: 0.7, voice: 0.9 }, voice: true, subtitles: true, sensitivity: 1, invertY: false, showDiag: false, traffic: true, events: true, eventRate: 1, autoSave: true };
export const settings = load();
function load() {
  let s = {}; try { s = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { s = {}; }
  const out = { ...DEFAULTS, ...s, volume: { ...DEFAULTS.volume, ...(s.volume || {}) } };
  if (!s.lang) { const nl = (navigator.language || 'nl').slice(0, 2); out.lang = ['nl', 'de', 'en', 'fr'].includes(nl) ? nl : 'en'; }
  if (!s.profile) { const mobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent); out.profile = mobile ? 'low' : 'high'; }
  return out;
}
export function saveSettings() { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch (e) { /* opslag niet beschikbaar */ } }
export function gfx() { const base = PROFILES[settings.profile] || PROFILES.high; return settings.profile === 'custom' && settings.custom ? { ...PROFILES.high, ...settings.custom } : base; }
export function isMobile() { return /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && innerWidth < 1000); }
