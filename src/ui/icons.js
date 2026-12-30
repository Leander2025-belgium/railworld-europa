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
  // 10.2 Mobile UI 3.0: rij-HUD, functiebalk en noodremdiagnose (vervangen de resterende emoji tijdens het rijden)
  warn: '<path d="M12 3.5L2.5 20h19z"/><path d="M12 10v4.5M12 17.2v.3"/>',
  bulb: '<path d="M9 17.5h6M10 20.5h4M8.5 14a5.5 5.5 0 1 1 7 0c-.9.8-1.5 1.8-1.5 3h-4c0-1.2-.6-2.2-1.5-3z"/>',
  bolt: '<path d="M13 2.5L5 13.5h6l-1 8 8-11h-6z"/>',
  thermo: '<path d="M10 14.5V5a2 2 0 0 1 4 0v9.5a4 4 0 1 1-4 0z"/><path d="M12 9v7"/>',
  wind: '<path d="M3 9h11a2.5 2.5 0 1 0-2.5-2.5M3 13h15a2.5 2.5 0 1 1-2.5 2.5M3 17h7"/>',
  stop: '<path d="M8 2.5h8L21.5 8v8L16 21.5H8L2.5 16V8z"/><path d="M7.5 12h9"/>',
  snow: '<path d="M12 2.5v19M3.8 7.2l16.4 9.6M3.8 16.8l16.4-9.6M9.5 4.5L12 7l2.5-2.5M9.5 19.5L12 17l2.5 2.5"/>',
  steam: '<path d="M8 20c-2-2 2-4 0-6s2-4 0-6M12 20c-2-2 2-4 0-6s2-4 0-6M16 20c-2-2 2-4 0-6s2-4 0-6"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  check: '<path d="M4.5 12.5l5 5L19.5 7"/>',
  shield: '<path d="M12 2.5l8 3v6c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10v-6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7v.5M12 17.2v.3"/>',
  map: '<path d="M3 6l6-2.5 6 2.5 6-2.5v14.5l-6 2.5-6-2.5-6 2.5z"/><path d="M9 3.5v14.5M15 6v14.5"/>',
  wipers: '<path d="M3 19a9 9 0 0 1 18 0"/><path d="M12 19L6.5 9.5"/><circle cx="12" cy="19" r="1"/>',
  power: '<path d="M12 3v8"/><path d="M7 6.3a7.5 7.5 0 1 0 10 0"/>',
  // 10.2 Mobile UI 3.0 (menu's, meldingen, RailPhone): vervangen de emoji via iconize()/EMOJI hieronder
  train: '<rect x="6" y="3" width="12" height="14" rx="3"/><path d="M6 10h12M9 14h.01M15 14h.01M8.5 17l-2 4M15.5 17l2 4"/>',
  station: '<path d="M3 9l9-5 9 5M5 9v11M19 9v11M3 20h18M9 20v-6h6v6"/>',
  bag: '<rect x="4" y="7" width="16" height="13" rx="2"/><path d="M9 7V4.5h6V7M9 11v5M15 11v5"/>',
  ticket: '<path d="M3 7h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4z"/><path d="M14 7v10" stroke-dasharray="2 2"/>',
  cloud: '<path d="M7 18h10.5a4 4 0 0 0 .4-8 6 6 0 0 0-11.5 1.5A3.3 3.3 0 0 0 7 18z"/>',
  weather: '<path d="M8 7.5a3.5 3.5 0 0 1 6.3-1.5"/><path d="M8 5V3M3.5 8.5H2M4.6 4.6L3.5 3.5"/><path d="M8 20h9.5a3.5 3.5 0 0 0 .3-7 5 5 0 0 0-9.6 1.3A2.9 2.9 0 0 0 8 20z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
  rain: '<path d="M7 14h10.5a3.5 3.5 0 0 0 .3-7 5 5 0 0 0-9.6 1.3A2.9 2.9 0 0 0 7 14z"/><path d="M8 17l-1 3M12 17l-1 3M16 17l-1 3"/>',
  clipboard: '<rect x="5" y="4.5" width="14" height="17" rx="2"/><path d="M9 3h6v3H9zM8.5 11h7M8.5 15h5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
  timer: '<circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4l2.5 1.5M10 2.5h4M18.5 6.5l1.5-1.5"/>',
  hourglass: '<path d="M6.5 3h11M6.5 21h11M7.5 3c0 5 9 6 9 9s-9 4-9 9M16.5 3c0 5-9 6-9 9s9 4 9 9"/>',
  pulse: '<path d="M2.5 12h4l2-5 4 10 2.5-7 1.5 2h5"/>',
  users: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.5 2.7-6 6-6s6 2.5 6 6"/><circle cx="17" cy="9" r="2.5"/><path d="M16.5 14c2.7 0 4.5 2.2 4.5 5"/>',
  user: '<circle cx="12" cy="8" r="3.8"/><path d="M4.5 21c0-4.2 3.4-7 7.5-7s7.5 2.8 7.5 7"/>',
  walk: '<circle cx="13" cy="4.5" r="1.8"/><path d="M9 21l2.5-6.5 3 3V21M11.5 14.5l1-5.5-3.5 2v3.5M12.5 9l2.5 3h3"/>',
  dot: '<circle cx="12" cy="12" r="6" fill="currentColor"/>',
  bell: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>',
  unlock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 7.7-1.5"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
  building: '<path d="M4 21V5l8-2.5V21M12 8.5l8 2.5v10M2.5 21h19M7 8h2M7 12h2M7 16h2M15 13h2M15 17h2"/>',
  home: '<path d="M3.5 11L12 4l8.5 7M6 9.5V20h12V9.5M10 20v-5h4v5"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.5 3.8 5.5 3.8 9s-1.3 6.5-3.8 9c-2.5-2.5-3.8-5.5-3.8-9S9.5 5.5 12 3z"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  moon: '<path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z"/>',
  signal: '<rect x="8" y="2.5" width="8" height="15" rx="2"/><circle cx="12" cy="6.3" r="1.3"/><circle cx="12" cy="10" r="1.3"/><circle cx="12" cy="13.7" r="1.3"/><path d="M12 17.5v4"/>',
  idcard: '<rect x="2.5" y="5" width="19" height="14" rx="2"/><circle cx="8.5" cy="11" r="2"/><path d="M5.5 16c.5-1.5 1.7-2.3 3-2.3s2.5.8 3 2.3M14 10h4.5M14 13.5h3"/>',
  chart: '<path d="M3.5 3.5v17h17"/><path d="M7 15l4-4.5 3 2.5 5.5-6.5"/>',
  download: '<path d="M12 3.5v11M7.5 10l4.5 4.5 4.5-4.5M4.5 19.5h15"/>',
  plane: '<path d="M10.5 20.5l1.5-1 1.5 1V16l7 2v-2l-7-4.5V5a1.5 1.5 0 0 0-3 0v6.5l-7 4.5v2l7-2z"/>',
  scale: '<path d="M12 3.5v17M7 20.5h10M4.5 7h15M4.5 7l-2.5 6a3 3 0 0 0 5 0zM19.5 7l-2.5 6a3 3 0 0 0 5 0z"/>',
  tools: '<path d="M14.5 6.5a4 4 0 0 0 5 5L12 19a2.1 2.1 0 0 1-3-3l7.5-7.5a4 4 0 0 1-2-2z"/><path d="M4 4l5 5M3 7l4-4"/>',
  box: '<path d="M3.5 7.5L12 3l8.5 4.5v9L12 21l-8.5-4.5z"/><path d="M3.5 7.5L12 12l8.5-4.5M12 12v9"/>',
  save: '<path d="M4.5 3.5h12l3 3v14h-15z"/><path d="M8 3.5v5h7v-5M7.5 20.5v-6h9v6"/>',
  ban: '<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/>',
  palette: '<path d="M12 3a9 9 0 0 0 0 18c1.2 0 1.8-.8 1.8-1.7 0-1.2-1-1.5-1-2.6 0-1 .8-1.7 1.8-1.7H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3z"/><circle cx="7.5" cy="11" r="1.1"/><circle cx="10" cy="7" r="1.1"/><circle cx="15" cy="7" r="1.1"/>',
  speaker: '<path d="M4 9.5v5h3.5L13 19V5L7.5 9.5z"/><path d="M16.5 9a4.5 4.5 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11"/>',
  repeat: '<path d="M4 11V9a3 3 0 0 1 3-3h12M16 3l3 3-3 3M20 13v2a3 3 0 0 1-3 3H5M8 21l-3-3 3-3"/>',
  pause: '<path d="M8.5 5v14M15.5 5v14"/>',
  access: '<circle cx="12" cy="4.5" r="1.8"/><path d="M12 7.5V13h5l2 5M7.5 10.5h9M9.5 12.5a5 5 0 1 0 6.2 6.3"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/>',
  trophy: '<path d="M7 3.5h10v5a5 5 0 0 1-10 0zM7 5.5H4a3 3 0 0 0 3 4M17 5.5h3a3 3 0 0 1-3 4M12 13.5v4M8 20.5h8M9.5 17.5h5v3h-5z"/>',
  edit: '<path d="M4 20l1-4.5L16 4.5l3.5 3.5L8.5 19z"/><path d="M13.5 7l3.5 3.5"/>',
  trash: '<path d="M4 6.5h16M9.5 6.5V4h5v2.5M6 6.5l1 14h10l1-14M10 10.5v6.5M14 10.5v6.5"/>',
  grad: '<path d="M2 9l10-4.5L22 9l-10 4.5z"/><path d="M6 11v5c0 1.5 3 3 6 3s6-1.5 6-3v-5M22 9v5.5"/>',
  monitor: '<rect x="2.5" y="4" width="19" height="12.5" rx="1.5"/><path d="M8.5 20.5h7M12 16.5v4"/>',
  wifi: '<path d="M2.5 9a14 14 0 0 1 19 0M5.5 12.3a9.5 9.5 0 0 1 13 0M8.5 15.5a5 5 0 0 1 7 0"/><circle cx="12" cy="19" r="1"/>',
  battery: '<rect x="2.5" y="7.5" width="17" height="9" rx="2"/><path d="M21.5 10.5v3M5.5 10.5v3M9 10.5v3"/>',
  chat: '<path d="M4 4.5h16v11H10l-5 4v-4H4z"/>',
  bike: '<circle cx="6" cy="16" r="3.8"/><circle cx="18" cy="16" r="3.8"/><path d="M6 16l4-7h6l2 7M10 9L8 5.5H6M14 5.5h2.5"/>',
  bus: '<rect x="4" y="3" width="16" height="15" rx="2.5"/><path d="M4 11h16M8 18v2.5M16 18v2.5M8 14.5h.01M16 14.5h.01"/>',
  star: '<path d="M12 3l2.7 5.6 6.1.8-4.5 4.3 1.1 6.1L12 16.9l-5.4 2.9 1.1-6.1L3.2 9.4l6.1-.8z"/>',
  wc: '<circle cx="7" cy="4.5" r="1.6"/><circle cx="17" cy="4.5" r="1.6"/><path d="M7 8v12M4.5 8h5l1 6M17 8l-3 8h6zM16 16v4M18 16v4M12 3v18"/>',
  film: '<rect x="3" y="4" width="18" height="16" rx="1.5"/><path d="M3 9h18M7 4l2 5M12 4l2 5M17 4l2 5"/>',
};
export const ICON_NAMES = Object.keys(P);
export function icon(name, size = 26) {
  const d = P[name]; if (!d) return '';
  return `<svg class="ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
}

// 10.2 Mobile UI 3.0: emoji → vectoricoon. Overal waar de game tekst met emoji toont (meldingen, menu's, vertaalde knopteksten,
// RailPhone) zet iconize() bekende emoji om naar hetzelfde icoon, ongeacht het platform. Onbekende tekens blijven staan.
export const EMOJI = {
  '⚠': 'warn', '✅': 'check', '✔': 'check', '✓': 'check', '✕': 'close', '✖': 'close', '❌': 'close', '✗': 'close',
  '🎓': 'grad', '🎫': 'ticket', '☁': 'cloud', '🚆': 'train', '🚋': 'train', '🚃': 'train', '🚉': 'station', '🚏': 'bus', '🚌': 'bus',
  '📋': 'clipboard', '🧾': 'clipboard', '⏱': 'timer', '🕒': 'clock', '⏳': 'hourglass', '🩺': 'pulse', '👥': 'users', '👤': 'user', '🧑': 'user', '🧍': 'user', '🚶': 'walk',
  '📷': 'camera', '🎥': 'film', '🎬': 'film', '🚪': 'doors', '🟢': 'dot', '⚪': 'dot', '🌦': 'weather', '⛅': 'weather', '🌧': 'rain', '⛈': 'rain', '🌨': 'snow', '❄': 'snow', '☀': 'sun',
  '🔔': 'bell', '📯': 'horn', '🔊': 'speaker', '🔒': 'lock', '🔓': 'unlock', '🧭': 'compass', '🏢': 'building', '🏨': 'building', '🏦': 'building', '🏠': 'home',
  '🗺': 'map', '🏁': 'flag', '🌍': 'globe', '📅': 'calendar', '🗓': 'calendar', '😴': 'moon', '🚦': 'signal', '🪪': 'idcard', '📈': 'chart', '📊': 'chart',
  '⏬': 'download', '✈': 'plane', '⚖': 'scale', '🛠': 'tools', '⚙': 'settings', '🎛': 'settings', '📦': 'box', '💾': 'save', '⛔': 'ban', '📴': 'ban', '🎨': 'palette', '🖼': 'palette',
  '🧠': 'bulb', '💡': 'bulb', '⏩': 'fast', '🔁': 'repeat', '⏸': 'pause', '♿': 'access', '🎯': 'target', '🏆': 'trophy', '✎': 'edit', '🗑': 'trash',
  '🖥': 'monitor', '📶': 'wifi', '🔋': 'battery', '💬': 'chat', '🚲': 'bike', '⭐': 'star', '🧳': 'bag', '🚻': 'wc', '📱': 'phone', '⚡': 'bolt', '☰': 'menu', '📍': 'map',
};
const EMO_RE = new RegExp('(' + Object.keys(EMOJI).map(k => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')\\uFE0F?', 'u');
const EMO_RE_G = new RegExp(EMO_RE.source, 'gu');
// tekst (zonder HTML) → HTML met iconen; de tekst zelf wordt ge-escaped
export function iconText(text, size = 16) {
  const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  return esc(text).replace(EMO_RE_G, (m, e) => icon(EMOJI[e], size));
}
// tekst met emoji in een element zetten; alleen als de tekst verandert (klok/HUD worden vaak bijgewerkt)
export function setIconText(el, text, size = 16) { if (!el) return; const v = String(text); if (el._icoTxt === v) return; el._icoTxt = v; el.innerHTML = iconText(v, size); }
// alle tekstknopen onder el: emoji → <svg>. Niet in invoervelden, scripts, stijlen, canvas of al omgezette iconen.
export function iconize(el, size) {
  if (!el || typeof document === 'undefined') return el;
  const skip = /^(SCRIPT|STYLE|TEXTAREA|INPUT|SELECT|OPTION|CANVAS|SVG|svg|CODE|PRE)$/;
  const w = document.createTreeWalker(el, 4 /* NodeFilter.SHOW_TEXT */); const hits = [];
  for (let n = w.nextNode(); n; n = w.nextNode()) { if (!EMO_RE.test(n.nodeValue)) continue; let p = n.parentNode, bad = false; for (; p && p !== el.parentNode; p = p.parentNode) if (p.nodeName && skip.test(p.nodeName)) { bad = true; break; } if (!bad) hits.push(n); }
  for (const n of hits) {
    const px = size || Math.max(12, Math.min(22, Math.round(parseFloat(getComputedStyle(n.parentNode).fontSize) * 1.05) || 16));
    const span = document.createElement('span'); span.className = 'icoTxt'; span.innerHTML = iconText(n.nodeValue, px); n.replaceWith(...span.childNodes);
  }
  return el;
}
