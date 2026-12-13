// 9.0 Platformlaag – voorbereiding op de toekomstige doelen: online webversie, mobiele webversie, Windows-EXE en Linux-AppImage
// (desktop-schil), accounts en licenties. In 9.0 draait de game nog steeds als lokale webapp; deze laag verandert daar niets aan,
// maar geeft nieuwe code één plek om te vragen "waar draai ik en wat kan ik": geen verspreide userAgent-checks meer.
//
// Een desktop-schil (zie platform/desktop/) zet vóór het laden `globalThis.__RW_HOST` = { kind: 'electron', os, version, appVersion,
// storage?: { getItem, setItem, removeItem }, openExternal?(url) }. Zonder schil is kind 'web' (of 'pwa' als geïnstalleerde webapp).

const host = () => globalThis.__RW_HOST || null;

export function detectPlatform(env = globalThis) {
  const nav = env.navigator || {}, ua = nav.userAgent || '', loc = env.location || {}, H = env.__RW_HOST || null;
  const touch = (nav.maxTouchPoints || 0) > 1;
  // iPadOS meldt zich als Mac; aanraakscherm + Mac = iPad
  const os = H?.os || (/Windows/.test(ua) ? 'windows' : /Android/.test(ua) ? 'android' : /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touch) ? 'ios' : /Mac OS X|Macintosh/.test(ua) ? 'macos' : /Linux|X11|CrOS/.test(ua) ? 'linux' : 'unknown');
  const mobile = os === 'android' || os === 'ios' || /Mobile/.test(ua);
  let standalone = false; try { standalone = !!env.matchMedia?.('(display-mode: standalone)').matches; } catch { }
  const kind = H?.kind || (standalone ? 'pwa' : 'web');
  return {
    kind, os, mobile, touch, desktopShell: !!H,
    origin: loc.protocol === 'file:' ? 'file' : loc.protocol === 'rw:' ? 'app' : /^(localhost|127\.|\[::1\])/.test(loc.hostname || '') ? 'local-server' : 'online',
    caps: {
      webgpu: !!nav.gpu, webgl2: typeof env.WebGL2RenderingContext !== 'undefined', serviceWorker: 'serviceWorker' in nav,
      persistentStorage: !!nav.storage?.persist, hostStorage: !!H?.storage, gamepad: typeof nav.getGamepads === 'function',
    },
    appVersion: H?.appVersion || null,
  };
}
export const PLATFORM = detectPlatform();

// Sleutel-waardeopslag: de desktop-schil kan eigen (bestand-gebaseerde) opslag leveren; anders localStorage; anders geheugen.
// Bestaande code (instellingen, savegames) gebruikt nog direct localStorage; SaveStore accepteert al een storage-object en
// kan in een schil zonder wijziging overstappen: new SaveStore(platformStorage()).
const mem = new Map();
const memStore = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => { mem.set(k, String(v)); }, removeItem: (k) => { mem.delete(k); }, key: (i) => [...mem.keys()][i] ?? null, get length() { return mem.size; } };
export function platformStorage() {
  if (host()?.storage) return host().storage;
  try { const ls = globalThis.localStorage; if (ls) { const k = '__rw_probe'; ls.setItem(k, '1'); ls.removeItem(k); return ls; } } catch { }
  return memStore;
}
// Vraagt de browser om de opslag niet automatisch op te ruimen (belangrijk voor grote offline wereldpakketten). Geen prompt in
// Chromium; Firefox kan een vraag tonen, daarom alleen op een bewuste actie van de speler aanroepen (bv. "offline kopie maken").
export async function requestPersistentStorage() {
  try { if (await navigator.storage?.persisted?.()) return true; return !!(await navigator.storage?.persist?.()); } catch { return false; }
}
