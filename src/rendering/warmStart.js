// 10.2 Instant Loading 2.0 – warme start: een nieuwe rit in dezelfde sessie (terug naar het menu, opnieuw starten, andere
// route) hergebruikt de renderer van de vorige rit. Zo blijven de gecompileerde shaders/pijplijnen bestaan: het eerste
// beeld komt sneller (geen compileren van alle programma's opnieuw).
// Geheugen: geometrie en texturen van de oude wereld gaan METEEN vrij (die worden zo nodig opnieuw geüpload); alleen de
// materialen (klein; zij houden de shaderprogramma's in gebruik) blijven tot de nieuwe rit in beeld is en gaan daarna vrij,
// voor zover de nieuwe wereld ze niet zelf gebruikt. Bronnen waarvan de CPU-kopie al vrij is (gpuOnly) kunnen niet opnieuw
// geüpload worden: die blijven ook tot na de start en gaan dan vrij als de nieuwe scène ze niet gebruikt.
import { sceneResources } from './sceneFree.js';

// mag de renderer van de vorige rit hergebruikt worden? Alleen als backend en contextopties (MSAA) dezelfde zouden zijn.
export function warmKey(settings, gfx, safe) { return [safe ? 'safe' : (settings.renderer || 'auto'), gfx?.msaa ? 1 : 0].join('|'); }
export function canWarm(prev, key, settings) {
  if (settings?.warmStart === false) return false; const r = prev?.r;
  if (!r?.renderer || prev._lost || r.lost || r.renderer._lost || prev._warmKey !== key) return false;
  if (r.renderer.isWebGLRenderer) { const gl = r.renderer.getContext?.(); if (!gl || gl.isContextLost?.()) return false; }
  return true;
}
// stap 1 (vóór de nieuwe rit): geometrie + texturen vrij, materialen bewaren. Geeft de 'later'-lijst terug.
export function releaseForWarm(scene) {
  const A = sceneResources(scene); const later = { geo: [], tex: [], mat: [...A.mat] }; let n = 0;
  for (const g of A.geo) { if (g.userData?.gpuOnly) later.geo.push(g); else { try { g.dispose(); n++; } catch (e) { /* al vrij */ } } }
  for (const t of A.tex) { if (t.userData?.gpuOnly || t.userData?.placeholder) later.tex.push(t); else { try { t.dispose(); n++; } catch (e) { /* al vrij */ } } }
  later.freed = n; return later;
}
// stap 2 (na het eerste beeld van de nieuwe rit): wat de nieuwe scène niet gebruikt, vrijgeven
export function finishWarm(later, newScene) {
  if (!later) return 0; const K = newScene ? sceneResources(newScene) : { geo: new Set(), mat: new Set(), tex: new Set() }; let n = 0;
  for (const [k, list] of [['geo', later.geo], ['tex', later.tex], ['mat', later.mat]]) for (const x of list) if (!K[k].has(x)) { try { x.dispose(); n++; } catch (e) { /* al vrij */ } }
  later.geo = later.tex = later.mat = []; return n;
}
