// 9.0 Energiebesparing (MacBook op batterij): max. 30 FPS en resolutie ≤ 0,85.
// settings.energySaver: 'off' | 'on' | 'auto'. 'auto' schakelt in als de browser meldt dat het apparaat op batterij werkt
// en de lading onder 50 % is (Battery Status API: Chrome/Edge; Safari en Firefox bieden die niet, daar werkt alleen 'on').
import { settings } from './settings.js';

export const BATT = { known: false, charging: true, level: 1 };

export function ecoDecide(mode, b = BATT) {
  if (mode === true || mode === 'on') return true;
  if (mode === 'auto') return !!(b.known && !b.charging && b.level < 0.5);
  return false;
}
export function ecoActive() { return ecoDecide(settings.energySaver); }

export async function watchBattery(nav = globalThis.navigator) {
  try {
    if (!nav?.getBattery) return false; const b = await nav.getBattery();
    const upd = () => { BATT.known = true; BATT.charging = !!b.charging; BATT.level = +b.level; };
    upd(); b.addEventListener?.('chargingchange', upd); b.addEventListener?.('levelchange', upd); return true;
  } catch (e) { return false; }
}
