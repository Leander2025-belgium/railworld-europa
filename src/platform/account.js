// 9.4 Accounts. Twee situaties:
//  - online platform (/play/ achter de RailWorld-server): de poort in index.html heeft al ingelogd en zet globalThis.__RW_ONLINE
//    = { mode: 'online'|'offline', user, license, csrf }. Deze module leest dat en praat met /api (cookie + CSRF-header).
//  - lokaal (ZIP, eigen server, bestand) of desktopschil zonder login: lokale gast met een willekeurige id, geen netwerkverkeer.
import { _t } from '../core/i18n.js';
import { platformStorage } from './platform.js';

const KEY = 'rw.account';
const online = () => { const o = globalThis.__RW_ONLINE; return o && (o.mode === 'online' || o.mode === 'offline') ? o : null; };
export const ACCOUNTS_ENABLED = !!online();

function uuid() { try { return crypto.randomUUID(); } catch { return 'g-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); } }

// kleine API-client voor het online platform (zelfde oorsprong; HttpOnly-cookie, CSRF-token in een header)
export async function platformApi(method, path, body, { timeout = 15000, keepalive = false } = {}) {
  const o = online(); if (!o || o.mode !== 'online') throw Object.assign(new Error(_t('niet online')), { code: 'offline' });
  const h = { accept: 'application/json' }; if (body !== undefined) h['content-type'] = 'application/json'; if (o.csrf && method !== 'GET') h['x-csrf-token'] = o.csrf;
  const ac = new AbortController(); const t = setTimeout(() => ac.abort(), timeout);
  try {
    const r = await fetch('/api' + path, { method, headers: h, credentials: 'same-origin', cache: 'no-store', body: body === undefined ? undefined : JSON.stringify(body), signal: ac.signal, keepalive: keepalive && (body === undefined || JSON.stringify(body).length < 60000) });
    const data = await r.json().catch(() => ({})); if (data?.csrf) o.csrf = data.csrf;
    if (!r.ok) throw Object.assign(new Error(data?.message || 'HTTP ' + r.status), { status: r.status, code: data?.error, data });
    return data;
  } finally { clearTimeout(t); }
}

export class AccountService {
  constructor(storage = platformStorage()) { this.st = storage; }
  current() {
    const o = online(); if (o?.user) return { id: o.user.id || null, kind: 'account', name: o.user.username, email: o.user.email || null, mode: o.mode };
    let a = null; try { a = JSON.parse(this.st.getItem(KEY) || 'null'); } catch { }
    if (!a || !a.id) { a = { id: uuid(), kind: 'guest', name: null, created: new Date().toISOString() }; try { this.st.setItem(KEY, JSON.stringify(a)); } catch { } }
    return a;
  }
  get signedIn() { return !!online()?.user; }
  get online() { return online()?.mode === 'online'; }
  // inloggen gebeurt in de poort (index.html) of op de website; vanuit de game alleen doorverwijzen
  async signIn() { if (!ACCOUNTS_ENABLED) throw new Error(_t('Accounts zijn alleen beschikbaar in de online versie (play op de RailWorld-website).')); location.assign(location.pathname); }
  async signOut() {
    if (!this.online) return false;
    try { await platformApi('POST', '/auth/logout', {}); } catch { }
    try { localStorage.removeItem('rw.online.grace'); const ks = await caches.keys(); await Promise.all(ks.filter((k) => /^rw-/.test(k)).map((k) => caches.delete(k))); } catch { }
    location.reload(); return true;
  }
}
