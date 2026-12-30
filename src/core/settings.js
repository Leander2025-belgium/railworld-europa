// Instellingen + grafische profielen (opgeslagen in localStorage).
import { autoProfile, deviceInfo } from './perf98.js';
export const PROFILES = {
  battery:   { lightVolumes: false, clouds: 0, pixelRatio: 0.6,  shadows: 0,    smaa: false, bloom: false, gtao: false, view: 2400, ahead: 2600, behind: 900,  lateral: 500,  trees: 0.25, grass: 0,    buildings: 0.4,  texSize: 256, fog: 0.7, rainDrops: 800,  aiRender: 4, assets: 0.5, fpsCap: 30 },
  verylow:   { lightVolumes: false, clouds: 0, pixelRatio: 0.5,  shadows: 0,    smaa: false, bloom: false, gtao: false, view: 2000, ahead: 2200, behind: 800,  lateral: 450,  trees: 0.15, grass: 0,    buildings: 0.3,  texSize: 256, fog: 0.65, rainDrops: 500, aiRender: 3, assets: 0 },
  low:       { clouds: 0, pixelRatio: 0.75, shadows: 0,    smaa: false, bloom: false, gtao: false, view: 3200, ahead: 3500, behind: 1200, lateral: 600,  trees: 0.35, grass: 0,    buildings: 0.55, texSize: 256, fog: 0.8, rainDrops: 1500, aiRender: 6, assets: 0.5 },
  medium:    { ssr: false, motionBlur: true, clouds: 12, pixelRatio: 1.0,  shadows: 1024, smaa: true,  bloom: false, gtao: false, view: 4800, ahead: 5000, behind: 1600, lateral: 800,  trees: 0.65, grass: 0.4,  buildings: 0.8,  texSize: 512, fog: 1.0, rainDrops: 3000, aiRender: 10, assets: 1 },
  high:      { taa: true, ssr: true, motionBlur: true, clouds: 20, pixelRatio: 1.5,  shadows: 2048, smaa: true,  bloom: true,  gtao: false, view: 6500, ahead: 6500, behind: 2000, lateral: 1000, trees: 0.9,  grass: 0.8,  buildings: 1.0,  texSize: 512, fog: 1.1, rainDrops: 5000, aiRender: 14, grade: true, assets: 1 },
  ultra:     { taa: true, csm: true, ssr: true, motionBlur: true, clouds: 28, pixelRatio: 1.75, shadows: 4096, smaa: true,  bloom: true,  gtao: true,  view: 8500, ahead: 8000, behind: 2500, lateral: 1200, trees: 1.0,  grass: 1.0,  buildings: 1.0,  texSize: 1024, fog: 1.2, rainDrops: 7000, aiRender: 20, grade: true, assets: 1 },
  cinematic: { taa: true, csm: true, ssr: true, motionBlur: true, clouds: 40, scan: '4k', pixelRatio: 2.0,  shadows: 4096, smaa: true,  bloom: true,  gtao: true,  view: 9500, ahead: 9000, behind: 3000, lateral: 1300, trees: 1.0,  grass: 1.0,  buildings: 1.0,  texSize: 1024, fog: 1.3, rainDrops: 9000, aiRender: 24, grade: true, assets: 1 },
  // 7.0: Apple Silicon (MacBook Air M4, passief gekoeld) en mobiel (iPhone/iPad, Safari). dynRes: dynamische resolutie actief.
  m4battery:  { clouds: 0, pixelRatio: 0.85, shadows: 0,    smaa: false, bloom: false, gtao: false, view: 2800, ahead: 3000, behind: 1000, lateral: 550,  trees: 0.35, grass: 0,   buildings: 0.55, texSize: 256, fog: 0.75, rainDrops: 1000, aiRender: 5, assets: 0.5, fpsCap: 30, dynRes: true },
  m4balanced: { ssr: false, motionBlur: true, clouds: 12, pixelRatio: 1.25, shadows: 1024, smaa: true,  bloom: false, gtao: false, view: 4800, ahead: 5000, behind: 1600, lateral: 800,  trees: 0.65, grass: 0.4, buildings: 0.85, texSize: 512, fog: 1.0, rainDrops: 3000, aiRender: 10, assets: 1, fpsCap: 60, dynRes: true },
  m4quality:  { taa: true, ssr: true, motionBlur: true, clouds: 20, pixelRatio: 1.75, shadows: 2048, smaa: true,  bloom: true,  gtao: false, view: 6500, ahead: 6500, behind: 2000, lateral: 1000, trees: 0.9,  grass: 0.8, buildings: 1.0,  texSize: 1024, fog: 1.1, rainDrops: 5000, aiRender: 14, grade: true, assets: 1, fpsCap: 60, dynRes: true },
  // 9.4 Mobile Edition: van Mobile Battery Saver tot tablet (geen FPS-belofte: niet gemeten op echte toestellen)
  mobileSaver: { lightVolumes: false, clouds: 0, pixelRatio: 0.6, shadows: 0,    smaa: false, bloom: false, gtao: false, view: 1600, ahead: 1800, behind: 600,  lateral: 350,  trees: 0.15, grass: 0,   buildings: 0.35, texSize: 256, fog: 0.7, rainDrops: 200, aiRender: 2, assets: 0.2, fpsCap: 30, dynRes: true, crowdMax: 20},
  mobile:     { msaa: true, clouds: 0, pixelRatio: 0.75, shadows: 0,    smaa: false, bloom: false, gtao: false, view: 2200, ahead: 2400, behind: 800,  lateral: 450,  trees: 0.25, grass: 0,   buildings: 0.45, texSize: 256, fog: 0.7, rainDrops: 500, aiRender: 3, assets: 0.3, fpsCap: 30, dynRes: true, crowdMax: 40 },
  mobileQuality: { msaa: true, clouds: 0, pixelRatio: 1.0, shadows: 1024,    smaa: false, bloom: false, gtao: false, view: 3200, ahead: 3400, behind: 1100,  lateral: 600,  trees: 0.45, grass: 0.2,   buildings: 0.65, texSize: 512, fog: 0.7, rainDrops: 500, aiRender: 4, assets: 0.45, fpsCap: 30, dynRes: true, crowdMax: 60},
  tablet: { msaa: true, clouds: 0, pixelRatio: 1.0, shadows: 1024,    smaa: false, bloom: false, gtao: false, view: 4000, ahead: 4200, behind: 1300,  lateral: 700,  trees: 0.55, grass: 0.3,   buildings: 0.75, texSize: 512, fog: 0.7, rainDrops: 500, aiRender: 5, assets: 0.55, fpsCap: 30, dynRes: true, crowdMax: 80},
  // 10.2 Mobile HD: scherp beeld op geschikte smartphones. Eerst betere rendertechniek, dan pas resolutie: 4× MSAA (op de tegel-GPU's van
  // telefoons goedkoop, lost kartelranden van bovenleiding, sporen en gevels op), 1,5 renderpixels per CSS-pixel, geen dure nabewerking
  // (bloom/SSR/bewegingsonscherpte/TAA), 30 FPS. resFloor: de dynamische resolutie zakt niet onder 80 %; bij te weinig snelheid gaan eerst
  // schaduwen, vegetatie en zichtafstand omlaag (kwaliteitstrappen) in plaats van de scherpte.
  mobileHD:  { msaa: true, clouds: 0, pixelRatio: 1.5, shadows: 1024, smaa: false, bloom: false, gtao: false, ssr: false, motionBlur: false, taa: false, view: 3600, ahead: 3800, behind: 1200, lateral: 650, trees: 0.5, grass: 0.25, buildings: 0.7, texSize: 512, fog: 0.75, rainDrops: 600, aiRender: 5, assets: 0.5, fpsCap: 30, dynRes: true, resFloor: 0.8, crowdMax: 60 },
  // 10.2 Ultra Mobile: voor de snelste telefoons (handmatige keuze, geen automatische). 2 renderpixels per CSS-pixel + 4× MSAA, ruimer
  // zicht, 60 FPS waar het toestel ze volhoudt – anders automatisch stabiele 30 (core/fpsCap.js). Niet gemeten op echte telefoons.
  mobileUltra: { msaa: true, clouds: 0, pixelRatio: 2.0, shadows: 1024, smaa: false, bloom: false, gtao: false, ssr: false, motionBlur: false, taa: false, view: 4500, ahead: 4700, behind: 1400, lateral: 750, trees: 0.6, grass: 0.35, buildings: 0.8, texSize: 512, fog: 0.8, rainDrops: 800, aiRender: 6, assets: 0.6, fpsCap: 60, fps30Fallback: true, dynRes: true, resFloor: 0.75, crowdMax: 70 },
  photo:     { taa: true, csm: true, ssr: true, motionBlur: false, clouds: 40, scan: '4k', pixelRatio: 2.0,  shadows: 4096, smaa: true,  bloom: true,  gtao: true,  view: 11000, ahead: 10500, behind: 3500, lateral: 1500, trees: 1.0, grass: 1.0, buildings: 1.0, texSize: 1024, fog: 1.4, rainDrops: 9000, aiRender: 24, grade: true, assets: 1 },
  // 9.0: Extreme Reality – maximale zichtafstand en detail voor krachtige gaming-pc's (niet voor laptops zonder actieve koeling)
  extreme:     { taa: true, csm: true, ssr: true, motionBlur: true, clouds: 40, scan: '4k', pixelRatio: 2.0,  shadows: 4096, smaa: true,  bloom: true,  gtao: true,  view: 14000, ahead: 13000, behind: 4000, lateral: 1800, trees: 1.0, grass: 1.0, buildings: 1.0, texSize: 1024, fog: 1.4, rainDrops: 9000, aiRender: 24, grade: true, assets: 1 }
};
// 10.2 Adaptive Graphics: zes hoofdprofielen (de keuzelijst toont ze bovenaan; alle bestaande profielen blijven onder
// 'Meer profielen' en in opgeslagen instellingen geldig). Ultra Light en Balanced zijn nieuw: hun waarden komen uit de
// bestaande, geteste profielen (Very low resp. Medium) – Ultra Light begrenst daarnaast op 30 FPS en tekent minder AI-treinen.
PROFILES.ultralight = { ...PROFILES.verylow, pixelRatio: 0.5, aiRender: 2, fpsCap: 30 };
PROFILES.balanced = { ...PROFILES.medium };
export const MAIN_PROFILES = ['ultralight', 'mobile', 'balanced', 'high', 'ultra', 'cinematic'];
// bij welk hoofdprofiel hoort een (oud of automatisch gekozen) profiel – voor weergave in het Performance Control Center
const MAIN_OF = { verylow: 'ultralight', battery: 'ultralight', mobileSaver: 'ultralight', mobileQuality: 'mobile', mobileHD: 'mobile', mobileUltra: 'mobile', tablet: 'mobile', low: 'balanced', medium: 'balanced', m4battery: 'balanced', m4balanced: 'balanced', m4quality: 'high', extreme: 'ultra', photo: 'cinematic' };
export const mainProfileOf = (id) => MAIN_PROFILES.includes(id) ? id : MAIN_OF[id] || (id === 'custom' ? 'custom' : 'high');
const KEY = 'tsd2.settings';
const DEFAULTS = { renderer: 'auto', cabFov: 62, cabPitch: -5, camMotion: 0.5, camPreset: 'stable', camShake: 0, camSway: 0, camVert: 0, camTilt: 0, camSmooth: 0.3, camHeight: 0, camDist: 1, walkBob: 0, autoExposure: true, motionBlur: 'subtle', wetReflections: true, lightVolumes: true, trainGrime: 0.35, walkSpeed: 1.45, runMul: 2.3, devCollision: false, fpsLimit: 0, dynRes: true, energySaver: 'off', hudMode: 'realistic', lang: 'nl', profile: 'high', custom: null, hud: 'full', difficulty: 'beginner', speedMode: 'balanced', freeAtp: true, freeDerail: false, volume: { master: 0.8, train: 0.9, env: 0.7, voice: 0.9 }, voice: true, subtitles: true, sensitivity: 1, invertY: false, showDiag: false, traffic: true, events: true, eventRate: 1, eventSeverity: 'normal', autoSave: true, brakeAdvisor: true, worldMode: 'sim', liveHub: '', memProfile: 'auto' };
export const AUTO_V = 102; // versie van de regels in autoProfile (perf98.js)
export const settings = load();
function load() {
  let s = {}; try { s = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { s = {}; }
  const out = { ...DEFAULTS, ...s, volume: { ...DEFAULTS.volume, ...(s.volume || {}) } };
  if (!s.lang) { const nl = (navigator.language || 'nl').slice(0, 2); out.lang = ['nl', 'de', 'en', 'fr'].includes(nl) ? nl : 'en'; }
  if (!s.profile) { try { const a = autoProfile(deviceInfo()); out.profile = a.profile; out.profileAuto = { profile: a.profile, why: a.why, gpuClass: a.gpuClass, v: AUTO_V }; } catch (e) { out.profile = 'high'; } }
  /* 10.2: was het profiel automatisch gekozen en nooit door de speler gewijzigd, dan één keer opnieuw kiezen met de 10.2-regels
     (o.a. Mobile HD op geschikte smartphones). Een zelf gekozen profiel blijft altijd staan. */
  else if (s.profileAuto && s.profileAuto.profile === s.profile && s.profileAuto.v !== AUTO_V) { try { const a = autoProfile(deviceInfo()); out.profileAuto = { profile: a.profile, why: a.why, gpuClass: a.gpuClass, v: AUTO_V, was: s.profile }; out.profile = a.profile; } catch (e) { /* oud profiel blijft */ } } // 9.8 Performance 4.0: automatisch beginprofiel (GPU, geheugen, kernen, scherm, mobiel)
  return out;
}
export function saveSettings() { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch (e) { /* opslag niet beschikbaar */ } }
function gfxBase() { const base = PROFILES[settings.profile] || PROFILES.high; return settings.profile === 'custom' && settings.custom ? { ...PROFILES.high, ...settings.custom } : base; }
// 8.0: adaptieve kwaliteitstrappen (0 = profiel ongewijzigd). Niet alleen resolutie: schaduwen, AO/bloom, vegetatie,
// zichtafstand, reizigers, AI-treinweergave, neerslagdeeltjes en anti-aliasing. Wordt gezet door App.dynRes (met hysterese).
export const ADAPT = { level: 0 };
const _ad = { key: null, val: null };
export function adaptOverrides(b, L) {
  if (!L) return b; const o = { ...b };
  o.gtao = false; o.bloom = false; o.ssr = false; /* 10.0: SSR is het duurste effect */ o.shadows = Math.min(b.shadows || 0, 1024); o.crowdMax = Math.min(b.crowdMax || 80, 40); o.rainDrops = Math.round((b.rainDrops || 3000) * 0.5);
  if (L >= 2) { o.shadows = Math.min(o.shadows, 512); o.trees = (b.trees ?? 1) * 0.7; o.grass = (b.grass ?? 1) * 0.5; o.view = Math.round((b.view || 4000) * 0.8); o.crowdMax = 25; o.aiRender = Math.min(b.aiRender ?? 10, 6); }
  if (L >= 3) { o.shadows = 0; o.trees = (b.trees ?? 1) * 0.5; o.grass = (b.grass ?? 1) * 0.25; o.view = Math.round((b.view || 4000) * 0.65); o.crowdMax = 15; o.aiRender = Math.min(b.aiRender ?? 10, 4); o.smaa = false; o.grade = false; o.motionBlur = false; }
  return o;
}
// 9.0 fase 3: resolutie van de gescande CC0-texturen per profiel (0 = procedureel)
export function scanRes(p = gfx()) { return p.scan ?? (p.texSize <= 256 ? 0 : p.texSize <= 512 ? '1k' : '2k'); }
export function gfx() { const b = gfxBase(); if (!ADAPT.level) return b; if (_ad.key !== b || _ad.level !== ADAPT.level) { _ad.key = b; _ad.level = ADAPT.level; _ad.val = adaptOverrides(b, ADAPT.level); } return _ad.val; }
export function isMobile() { return /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && innerWidth < 1000); }
