// 10.2 Mobile Experience 3.0: vectoricoontjes (eigen werk, CC0) in plaats van emoji. Emoji zien er per platform anders uit
// (Apple/Google/Samsung), zijn op sommige Android-toestellen zwart-wit of ontbreken, en schalen niet scherp mee.
// 24×24 viewBox, lijnen in currentColor zodat ze de knopkleur volgen.
const P = {
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  phone: '<rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18.5h2"/>',
  camera: '<path d="M3 8h4l2-2.5h6L17 8h4v11H3z"/><circle cx="12" cy="13" r="3.5"/>',
  emergency: '<circle cx="12" cy="12" r="9"/><path d="M7 12h10"/>',
  doors: '<rect x="4" y="3" width="16" height="18" rx="1"/><path d="M12 3v18M9 12h1M14 12h1"/>',
  horn: '<path d="M4 10v4h3l8 4V6L7 10z"/><path d="M18 9.5a3.5 3.5 0 0 1 0 5"/>',
  fast: '<path d="M4 6l7 6-7 6zM12 6l7 6-7 6z"/>',
  hand: '<path d="M8 13V6.5a1.5 1.5 0 0 1 3 0V12M11 11V5a1.5 1.5 0 0 1 3 0v6M14 11V6.5a1.5 1.5 0 0 1 3 0V14a6 6 0 0 1-6 6h-.5A5.5 5.5 0 0 1 6 16.5L4.5 13a1.4 1.4 0 0 1 2.4-1.4L8 13"/>',
  run: '<circle cx="14" cy="4.5" r="1.8"/><path d="M6 20l4-6 3 2 1 5M9 10l3-3 3 3 3 1M12 7l-2 7"/>',
  flag: '<path d="M6 21V4M6 4h11l-2 4 2 4H6"/>',
  more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
  fullscreen: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
};
export const ICON_NAMES = Object.keys(P);
export function icon(name, size = 26) {
  const d = P[name]; if (!d) return '';
  return `<svg class="ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
}
