import { _t } from '../core/i18n.js';
// 9.7 Multiplayer Alpha – client: WebSocket naar de eigen multiplayerserver (geen standaard-URL van een productieserver).
// Opnieuw verbinden met de hervattingssleutel (sessionStorage, alleen dit tabblad) met oplopende wachttijd tot 2 min.
const KEY = 'rw.mp.v1';
// 9.7: via de website (https) dezelfde host met wss://…/mp (nginx-route, alleen actief als de eigenaar multiplayer publiek zet); lokaal ws://localhost:8096/mp
export const DEFAULT_URL = (typeof location !== 'undefined' && location.protocol === 'https:') ? `wss://${location.host}/mp` : 'ws://localhost:8096/mp';
export const savedConn = () => { try { return JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch (e) { return null; } };
const saveConn = (o) => { try { o ? sessionStorage.setItem(KEY, JSON.stringify(o)) : sessionStorage.removeItem(KEY); } catch (e) { /* privévenster */ } };
export class MpClient {
  constructor(url, opts = {}) { this.url = url; this.openTimeout = opts.openTimeout ?? 10000; /* 9.7: handshake die vastloopt (geen open/fout/sluiten) */ this.ws = null; this.h = new Map(); this.me = null; this.code = null; this.state = 'idle'; this.retry = 0; this.closedByUser = false; this.lobby = null; this.staleMs = opts.staleMs ?? 20000; this.lastMsg = 0; this.wd = null; }
  // 9.7.1: waakhond – een verbinding die stil 'hangt' (wifi weg zonder sluiten, NAT-time-out) geeft in de browser geen close-gebeurtenis.
  // Tijdens een lopende sessie stuurt de server elke 5 s de klok; blijft alles langer dan staleMs stil, dan zelf opnieuw verbinden.
  watch() { clearInterval(this.wd); this.wd = setInterval(() => this.stale(), Math.max(250, Math.min(2000, this.staleMs / 4))); }
  stale() { if (this.state !== 'online' || this.lobby?.status !== 'running' || Date.now() - this.lastMsg < this.staleMs) return false;
    const ws = this.ws; this.ws = null; try { ws?.close(4004, 'stil'); } catch (e) { /* al dicht */ } this.emit('close', { code: 4004, stale: true }); this.reconnect(); return true; }
  on(t, f) { if (!this.h.has(t)) this.h.set(t, []); this.h.get(t).push(f); return () => { const a = this.h.get(t); a.splice(a.indexOf(f), 1); }; }
  emit(t, m) { for (const f of this.h.get(t) || []) { try { f(m); } catch (e) { console.error(e); } } for (const f of this.h.get('*') || []) { try { f(m); } catch (e) { console.error(e); } } }
  // wachtend op een nieuwe poging? Ook bij elke verzendpoging (spellus) proberen: timers kunnen onder zware belasting of in een
  // achtergrondtabblad sterk vertraagd worden; de spellus (requestAnimationFrame) en 'online'/'visibilitychange' halen dat in.
  send(m) { if (this.ws?.readyState === 1) { this.ws.send(JSON.stringify(m)); return true; } this.kick(); return false; }
  kick() { this.stale(); if (this.state === 'reconnecting' && this.nextAt && Date.now() >= this.nextAt) this.attempt(); }
  open(first) { return new Promise((res, rej) => { let ws; try { ws = new WebSocket(this.url); } catch (e) { return rej(e); } this.ws = ws; this.state = 'connecting'; let done = false;
    // zonder time-out bleef een vastgelopen verbindingspoging eeuwig 'connecting' (gezien in e2e/mp97); nu: afwijzen → volgende poging
    const to = setTimeout(() => { if (done) return; done = true; if (this.ws === ws) this.ws = null; rej(Object.assign(new Error(_t('Time-out bij verbinden met ') + this.url), { code: 'timeout' })); try { ws.close(); } catch (e) { /* al dicht */ } }, this.openTimeout);
    ws.onopen = () => ws.send(JSON.stringify(first));
    ws.onmessage = (e) => { if (this.ws === ws) this.lastMsg = Date.now(); let m; try { m = JSON.parse(e.data); } catch (er) { return; }
      if (m.t === 'welcome') { this.me = m.you; this.code = m.code; this.state = 'online'; this.retry = 0; this.lobby = m; this.lastMsg = Date.now(); this.watch(); saveConn({ url: this.url, code: m.code, token: m.you.token }); if (!done) { done = true; clearTimeout(to); res(m); } }
      else if (m.t === 'err' && !done) { done = true; clearTimeout(to); rej(Object.assign(new Error(m.msg), { code: m.code })); ws.close(); return; }
      if (m.t === 'lobby') this.lobby = { ...this.lobby, ...m }; if (m.t === 'started' && this.lobby) this.lobby.status = 'running'; if (m.t === 'kicked') { this.closedByUser = true; saveConn(null); } this.emit(m.t, m); };
    ws.onerror = () => { if (!done) { done = true; clearTimeout(to); rej(new Error(_t('Geen verbinding met ') + this.url)); } };
    ws.onclose = (e) => { clearTimeout(to); if (!done) { done = true; rej(Object.assign(new Error(_t('Verbinding gesloten (') + e.code + ')'), { code: 'closed' })); }
      if (this.ws !== ws || this.state === 'reconnecting') return; // oudere verbinding of mislukte poging (wachttijd loopt al): toestand niet overschrijven
      const was = this.state; this.state = 'offline'; this.emit('close', { code: e.code });
      // alleen na een geslaagde aanmelding hier opnieuw verbinden; mislukte pogingen lopen via de catch in attempt()
      if (was === 'online' && !this.closedByUser && this.code && this.me && e.code !== 4001) this.reconnect(); }; }); }
  create(name, cfg) { this.closedByUser = false; return this.open({ t: 'create', name, cfg }); }
  join(code, name) { this.closedByUser = false; return this.open({ t: 'join', code: String(code).trim().toUpperCase(), name }); }
  resume(code, token) { this.closedByUser = false; return this.open({ t: 'resume', code, token }); }
  reconnect() { const wait = Math.min(120000, 1000 * 2 ** this.retry++); this.state = 'reconnecting'; this.nextAt = Date.now() + wait; this.emit('reconnecting', { wait });
    clearTimeout(this.tm); this.tm = setTimeout(() => this.attempt(), wait);
    if (!this.wake && typeof window !== 'undefined') { this.wake = () => this.kick(); window.addEventListener('online', this.wake); document.addEventListener('visibilitychange', this.wake); } }
  attempt() { if (this.closedByUser || this.state !== 'reconnecting') return; clearTimeout(this.tm); this.nextAt = 0;
    this.resume(this.code, this.me.token).then(m => this.emit('resumed', m)).catch(e => { if (e.code === 'token' || e.code === 'nosession') { this.state = 'offline'; saveConn(null); this.emit('lost', e); } else this.reconnect(); }); }
  leave() { this.closedByUser = true; clearTimeout(this.tm); clearInterval(this.wd); if (this.wake) { window.removeEventListener('online', this.wake); document.removeEventListener('visibilitychange', this.wake); this.wake = null; } saveConn(null); try { this.ws?.close(1000); } catch (e) { /* al dicht */ } }
}
