// 9.7 Multiplayer Alpha – in het spel: klok, weer, sessietrein (machinist → server → anderen), deuren, vertreksein,
// rijwegen van de treindienstleider, posities van spelers (avatars met naam), tekstchat. De server valideert elke actie.
import { _t, trMap } from '../core/i18n.js';
import * as THREE from 'three';
import { ORIGIN } from '../world/origin.js';
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ROLE_NL = trMap({ driver: '🚆 machinist', conductor: '🎫 conducteur', passenger: '🧳 reiziger', dispatcher: '🗺 treindienstleider' }); /* RC2: vertaald bij lezen */
export const roleNl = (r) => ROLE_NL[r] || r;
function worldPos(g) { const P = g.player; if (P?.space?.kind === 'city') return { x: P.p.x, y: P.p.y, z: P.p.z, yaw: P.yaw || 0, space: 'city' }; if (P?.space?.kind === 'station') { const w = P.space.sv.toWorld(P.p.x, P.p.y, P.p.z); return { x: w.x, y: w.y, z: w.z, yaw: P.yaw || 0, space: 'station' }; }
  const c = g.cameraWorld?.(); return c ? { x: c.x, y: c.y ?? 0, z: c.z, yaw: g.cam?.yaw || 0, space: P?.space?.kind === 'train' || g.mode === 'driver' ? 'train' : 'world' } : null; }
function avatar(name, colour) { const grp = new THREE.Group(); const m = new THREE.MeshStandardMaterial({ color: colour, roughness: 0.6 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.3, 1.25, 12), m); body.position.y = 0.75; const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), new THREE.MeshStandardMaterial({ color: 0xf1c7a1 })); head.position.y = 1.58; grp.add(body, head);
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64; const c = cv.getContext('2d'); c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillRect(0, 8, 256, 48); c.fillStyle = '#fff'; c.font = 'bold 30px sans-serif'; c.textAlign = 'center'; c.fillText(name.slice(0, 16), 128, 43);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthTest: false, transparent: true })); sp.scale.set(1.6, 0.4, 1); sp.position.y = 2.15; grp.add(sp); grp.userData.dispose = () => { grp.traverse(o => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); }); }; return grp; }
const COLOURS = [0x1e88e5, 0xe53935, 0x43a047, 0xfb8c00, 0x8e24aa, 0x00897b, 0xfdd835, 0x6d4c41];
// 10.1: een stilstaande speler herhaalt zijn positie elke 2 s. Vroeger alleen bij beweging: wie later klaar was met laden
// (bv. tragere pc, of de eerste belichtingsmeting vóór het eerste beeld) miste de enige melding en zag die speler nooit (mp97).
const POS_HEARTBEAT = 2000;
export function installMpGame(app, g, client, start) {
  const cfg = start.cfg, role = g.cfg.mp.role, T0 = g.time, G0 = cfg.time; const others = new Map(); const st = { lastTrain: 0, lastPos: 0, lastSent: null, lastSentAt: 0, doorSeen: null, drift: [] };
  g.mp = { client, role, others, T0, log: [], departOk: false };
  const setClock = (gs) => { const want = T0 + (gs - G0), d = want - g.time; st.drift.push(+d.toFixed(2)); if (st.drift.length > 20) st.drift.shift(); if (Math.abs(d) > 1.5) { g.time = want; g.traffic.time = want; } };
  if (start.clock != null) setClock(start.clock);
  const players = () => client.lobby?.players || [];
  const hud = document.createElement('div'); hud.id = 'mpHud'; // machinist/conductor: rechtsonder (links zitten snelheidsmeter en HUD), anderen: linksboven
  const role0 = g.cfg?.mp?.role || start?.cfg?.mp?.role || ''; const cab = role0 === 'driver' || role0 === 'conductor';
  hud.style.cssText = (cab ? 'position:fixed;right:8px;bottom:8px;max-height:34vh;overflow:auto;width:228px;' : 'position:fixed;left:10px;top:60px;width:270px;') + 'z-index:30;background:rgba(10,16,24,.82);color:#e8eef5;border-radius:10px;padding:8px;font:12px system-ui;pointer-events:auto';
  document.body.appendChild(hud);
  const draw = () => { const me = client.me?.id; hud.innerHTML = `<b>${_t('👥 Multiplayer-alpha ·')} ${esc(client.code)}</b> <span style="color:${client.state === 'online' ? '#7c7' : '#fc6'}">● ${client.state}</span>
    <div>${players().map(p => `<div>${p.online ? '🟢' : '⚪'} ${esc(p.name)}${p.id === me ? _t(' (jij)') : ''} · ${roleNl(p.role)}</div>`).join('')}</div>
    ${role === 'conductor' || role === 'driver' ? `<div style="margin:4px 0"><button data-mp="open">${_t('🚪 Deuren open')}</button> <button data-mp="close">${_t('Deuren dicht')}</button>${role === 'conductor' ? ' <button data-mp="depart">' + _t('🟢 Vertreksein') + '</button>' : ''}</div>` : ''}
    <div id="mpChat" style="max-height:110px;overflow:auto;margin:4px 0">${g.mp.log.slice(-8).map(c => `<div><b>${esc(c.name)}:</b> ${esc(c.text)}</div>`).join('')}</div>
    <input id="mpMsg" maxlength="300" placeholder="Bericht… (Enter)" style="width:100%">`;
    hud.querySelectorAll('[data-mp]').forEach(b => b.onclick = () => { const a = b.dataset.mp; if (a === 'open' || a === 'close') client.send({ t: 'doors', open: a === 'open' }); else client.send({ t: 'depart' }); });
    const inp = hud.querySelector('#mpMsg'); inp.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter' && inp.value.trim()) { client.send({ t: 'chat', text: inp.value }); inp.value = ''; } }; inp.onkeyup = (e) => e.stopPropagation(); };
  draw();
  const offs = [
    client.on('lobby', () => { for (const [id, o] of others) if (!players().some(p => p.id === id && p.online)) { o.mesh.parent?.remove(o.mesh); o.mesh.userData.dispose(); others.delete(id); } draw(); }),
    client.on('chat', (m) => { g.mp.log.push(m); if (!hud.contains(document.activeElement)) draw(); else { const c = hud.querySelector('#mpChat'); c.insertAdjacentHTML('beforeend', `<div><b>${esc(m.name)}:</b> ${esc(m.text)}</div>`); } }),
    client.on('clock', (m) => setClock(m.g)),
    client.on('weather', (m) => { g.weather.set(m.weather); app.ui.toast(_t('🌦 Weer gewijzigd door de gastheer'), 'info'); }),
    client.on('train', (m) => { const sim = g.mpTrain; if (sim?.remote) { sim.remote.s = m.s; sim.remote.v = m.v; sim.remote.doors = m.doors; sim.remote.at = g.time; } }),
    client.on('doors', (m) => { const sim = g.mpTrain; if (!sim) return; if (sim.remote) sim.remote.doors = m.open ? 1 : 0; else { sim.doorTarget = m.open ? 1 : 0; st.doorSeen = sim.doorTarget; } g.mp.departOk = false; app.ui.toast(m.open ? _t('🚪 Deuren open') : _t('🚪 Deuren dicht'), 'info'); }),
    client.on('depart', () => { g.mp.departOk = true; app.ui.toast(_t('🟢 Vertreksein van de conducteur'), 'good'); }),
    client.on('route', (m) => { if (role === 'dispatcher' && m.by === client.me?.id) return; const sim = g.traffic.byId.get(m.train), stn = g.infra.stationById[m.from]; if (!sim || !stn) return; const ilk = g.traffic.ilk;
      if (m.kind === 'entry') { const tr = stn.tracks.find(x => x.id === m.to); if (tr) ilk.setEntry(stn, sim.dir, sim, tr); } else ilk.setExit(stn, sim.dir, sim); }),
    client.on('pos', (m) => { let o = others.get(m.id); if (!o) { const p = players().find(q => q.id === m.id); const i = players().indexOf(p); o = { mesh: avatar(p?.name || m.id, COLOURS[(i < 0 ? 0 : i) % 8]) }; g.scene.add(o.mesh); others.set(m.id, o); }
      o.pos = m; o.mesh.visible = m.space !== 'train'; o.mesh.position.set(m.x - ORIGIN.x, m.y, m.z - ORIGIN.z); o.mesh.rotation.y = -m.yaw; }),
    client.on('err', (m) => { if (m.code !== 'pos' && m.code !== 'train') app.ui.toast('⛔ ' + m.msg, 'bad'); g.mp.lastErr = m; }),
    client.on('reconnecting', () => draw()), client.on('resumed', () => draw()), client.on('close', () => draw()),
  ];
  g.mpRoute = (r) => { if (role === 'dispatcher') client.send({ t: 'route', ...r }); };
  const prevFrame = app.onFrame; app.onFrame = (dt) => { prevFrame?.(dt); if (app.game !== g) return; const now = performance.now();
    client.kick(); // 9.7: ook een stilstaande speler (die niets verstuurt) probeert op tijd opnieuw te verbinden, zelfs als timers vertraagd zijn
    for (const o of others.values()) if (o.pos) o.mesh.position.set(o.pos.x - ORIGIN.x, o.pos.y, o.pos.z - ORIGIN.z);
    if (role === 'driver' && g.playerTrain && now - st.lastTrain > 100) { st.lastTrain = now; const sim = g.playerTrain; client.send({ t: 'train', s: +sim.sFront.toFixed(2), v: +Math.abs(sim.phys.v).toFixed(3) });
      const dtg = sim.doorTarget ? 1 : 0; if (st.doorSeen == null) st.doorSeen = dtg; if (dtg !== st.doorSeen) { st.doorSeen = dtg; client.send({ t: 'doors', open: !!dtg }); } }
    if (now - st.lastPos > 100) { st.lastPos = now; const p = worldPos(g); if (p && (!st.lastSent || now - st.lastSentAt > POS_HEARTBEAT || Math.hypot(p.x - st.lastSent.x, p.z - st.lastSent.z) > 0.05 || p.space !== st.lastSent.space)) { const jump = st.lastSent && p.space === st.lastSent.space && Math.hypot(p.x - st.lastSent.x, p.z - st.lastSent.z) > 60; client.send({ t: 'pos', ...p, jump: jump || undefined }); st.lastSent = p; st.lastSentAt = now; } } };
  g.mp.stats = () => ({ drift: st.drift.slice(-5), others: [...others.entries()].map(([id, o]) => ({ id, x: Math.round(o.pos?.x), z: Math.round(o.pos?.z), space: o.pos?.space })), train: g.mpTrain ? { s: Math.round(g.mpTrain.sFront), v: +g.mpTrain.phys.v.toFixed(2), doors: g.mpTrain.doors, remote: !!g.mpTrain.remote } : null });
  g.mp.dispose = () => { offs.forEach(f => f()); hud.remove(); for (const o of others.values()) { o.mesh.parent?.remove(o.mesh); o.mesh.userData.dispose(); } others.clear(); app.onFrame = prevFrame; };
  return g.mp;
}
