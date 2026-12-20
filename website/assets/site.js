// RailWorld Europe – dynamische delen van de website. Alle gebruikersgegevens worden via textContent/DOM-knopen ingevoegd
// (nooit innerHTML met gegevens), cookies zijn HttpOnly, wijzigende verzoeken sturen de CSRF-token mee.
const cfg = JSON.parse(document.getElementById('rw-ui')?.textContent || '{}'); const U = cfg.ui || {}; const LANG = cfg.lang || 'nl';
try { localStorage.setItem('rw.lang', LANG); } catch { }
let CSRF = null;

// ---------------------------------------------------------------- hulpfuncties
export function h(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) { if (v == null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'class') e.className = v; else if (k === 'style') e.style.cssText = v; else if (k === 'html') continue; else e.setAttribute(k, v === true ? '' : v); }
  for (const k of kids.flat()) if (k != null && k !== false) e.append(k instanceof Node ? k : String(k)); return e;
}
export async function api(method, path, body, { raw = false } = {}) {
  const headers = {}; if (body !== undefined && !(body instanceof Blob)) headers['Content-Type'] = 'application/json'; if (CSRF && method !== 'GET') headers['X-CSRF-Token'] = CSRF;
  let r; try { r = await fetch('/api' + path, { method, headers, credentials: 'same-origin', body: body === undefined ? undefined : body instanceof Blob ? body : JSON.stringify(body) }); }
  catch { throw Object.assign(new Error(U.offline), { code: 'offline' }); }
  if (raw) return r; const ct = r.headers.get('content-type') || ''; const data = ct.includes('json') ? await r.json() : await r.text();
  if (data?.csrf) CSRF = data.csrf; if (data?.session?.csrf) CSRF = data.session.csrf;
  if (!r.ok) throw Object.assign(new Error(U.errors?.[data?.error] || data?.message || U.error), { code: data?.error, status: r.status, data });
  return data;
}
const fmtDate = (d) => d ? new Date(d).toLocaleString(LANG, { dateStyle: 'medium', timeStyle: 'short' }) : '–';
const fmtDay = (d) => d ? new Date(d).toLocaleDateString(LANG, { dateStyle: 'medium' }) : '–';
const fmtBytes = (b) => b == null ? '–' : b > 1e9 ? (b / 1e9).toFixed(2) + ' GB' : b > 1e6 ? (b / 1e6).toFixed(1) + ' MB' : Math.round(b / 1e3) + ' kB';
const msg = (text, kind = 'err') => h('div', { class: 'msg ' + kind, role: kind === 'err' ? 'alert' : 'status' }, text);
const field = (label, attrs) => h('label', {}, label, h('input', attrs));
function form(fields, submit, onsubmit) {
  const out = h('div'); const f = h('form', { novalidate: true }, ...fields, h('button', { class: 'btn primary', type: 'submit' }, submit), out);
  f.addEventListener('submit', async (e) => { e.preventDefault(); const btn = f.querySelector('button[type=submit]'); btn.disabled = true; out.replaceChildren();
    try { const r = await onsubmit(Object.fromEntries(new FormData(f)), f); if (r) out.replaceChildren(typeof r === 'string' ? msg(r, 'ok') : r); } catch (err) { out.replaceChildren(msg(err.message)); } finally { btn.disabled = false; } });
  return f;
}
const card = (title, ...kids) => h('div', { class: 'card' }, title ? h('h2', {}, title) : null, ...kids);
const hashParams = () => new URLSearchParams(location.hash.slice(1));
const deviceName = () => { const ua = navigator.userAgent; return /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'Browser'; };

let ME = null; async function me(force) { if (ME && !force) return ME; const r = await api('GET', '/auth/session'); ME = r.user ? r : null; return ME; }

// ---------------------------------------------------------------- account
async function viewAccount(root) {
  const p = hashParams();
  if (p.get('verify')) { try { await api('POST', '/auth/verify', { token: p.get('verify') }); root.append(msg(U.verified, 'ok')); } catch (e) { root.append(msg(e.message)); } history.replaceState(null, '', location.pathname); }
  if (p.get('reset')) return resetForm(root, p.get('reset'));
  if (p.has('setup')) return setupForm(root);
  const m = await me(true);
  if (!m) return loginRegister(root, p.has('register') ? 'register' : 'login');
  if (m.session.mfaPending) return mfaStep(root);
  return dashboard(root, m);
}
function loginRegister(root, start) {
  const tabs = h('div', { class: 'tabs', role: 'tablist' }); const body = h('div');
  const show = (k) => { for (const b of tabs.children) b.setAttribute('aria-selected', b.dataset.k === k); body.replaceChildren(k === 'login' ? loginForm() : k === 'register' ? registerForm() : forgotForm()); };
  for (const [k, l] of [['login', U.login], ['register', U.register], ['forgot', U.forgot]]) tabs.append(h('button', { role: 'tab', 'data-k': k, onclick: () => show(k) }, l));
  root.append(tabs, body); show(start);
  function loginForm() { return form([field(U.loginOrEmail, { name: 'login', autocomplete: 'username', required: true }), field(U.password, { name: 'password', type: 'password', autocomplete: 'current-password', required: true })], U.login, async (v) => {
    const r = await api('POST', '/auth/login', { login: v.login, password: v.password, device: { name: deviceName() } }); const next = new URLSearchParams(location.search).get('next');
    if (r.mfaRequired) { root.replaceChildren(); return void mfaStep(root); } if (next && next.startsWith('/') && !next.startsWith('//')) location.href = next; else location.reload(); }); }
  function registerForm() { return form([field(U.email, { name: 'email', type: 'email', autocomplete: 'email', required: true }), field(U.username, { name: 'username', autocomplete: 'username', required: true, pattern: '[A-Za-z0-9_.-]{3,24}' }),
    field(U.password, { name: 'password', type: 'password', autocomplete: 'new-password', required: true, minlength: 10 }), h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'terms', required: true }), h('span', {}, U.acceptTerms, ' ', h('a', { href: `/${LANG}/terms/` }, '↗')))], U.register,
    async (v) => { await api('POST', '/auth/register', { email: v.email, username: v.username, password: v.password, locale: LANG, acceptTerms: v.terms === 'on' }); return U.registered; }); }
  function forgotForm() { return form([field(U.email, { name: 'email', type: 'email', autocomplete: 'email', required: true })], U.sendReset, async (v) => { await api('POST', '/auth/forgot', { email: v.email }); return U.resetSent; }); }
}
function mfaStep(root) {
  root.append(card(U.mfa, form([field(U.mfaCode, { name: 'code', inputmode: 'numeric', autocomplete: 'one-time-code', pattern: '[0-9]{6}' }), field(U.mfaRecovery, { name: 'recovery', autocomplete: 'off' })], U.confirm, async (v) => {
    await api('POST', '/auth/mfa', v.code ? { code: v.code } : { recoveryCode: v.recovery }); location.reload(); }), h('button', { class: 'btn ghost', onclick: async () => { await api('POST', '/auth/logout', {}); location.reload(); } }, U.logout)));
}
function resetForm(root, token) {
  root.append(card(U.setPassword, form([field(U.passwordNew, { name: 'password', type: 'password', autocomplete: 'new-password', required: true, minlength: 10 })], U.save, async (v) => {
    await api('POST', '/auth/reset', { token, password: v.password }); history.replaceState(null, '', location.pathname); setTimeout(() => location.reload(), 1500); return U.verified ? '✓' : 'ok'; })));
}
function setupForm(root) {
  root.append(card(U.setup, form([field(U.setupToken, { name: 'setupToken', required: true, autocomplete: 'off' }), field(U.email, { name: 'email', type: 'email', required: true }), field(U.username, { name: 'username', required: true }), field(U.password + ' (≥ 14)', { name: 'password', type: 'password', minlength: 14, autocomplete: 'new-password', required: true })], U.confirm,
    async (v) => { await api('POST', '/setup/first-admin', v); history.replaceState(null, '', location.pathname); return U.setupDone; })));
}
async function dashboard(root, m) {
  const u = m.user; const L = m.license;
  const head = h('div', { class: 'card' }, h('div', { style: 'display:flex;gap:14px;align-items:center;flex-wrap:wrap' },
    u.avatar ? h('img', { src: u.avatar + '?t=' + Date.now(), alt: '', width: 64, height: 64, style: 'border-radius:50%;object-fit:cover' }) : null,
    h('div', { style: 'flex:1' }, h('h2', {}, u.username), h('div', { class: 'small' }, u.email, ' · ', u.role)),
    h('a', { class: 'btn primary', href: '/play/' }, U.play), h('button', { class: 'btn', onclick: async () => { await api('POST', '/auth/logout', {}); location.reload(); } }, U.logout)));
  root.append(head);
  if (!u.emailVerified) root.append(msg([U.notVerified, ' '].join(''), 'err'), h('button', { class: 'btn small', onclick: async (e) => { await api('POST', '/auth/resend-verification', {}); e.target.textContent = U.sent; } }, U.resend));
  if (u.role !== 'player') root.append(h('p', {}, h('a', { class: 'btn', href: '/admin/' }, 'Control Center')));
  const tabs = h('div', { class: 'tabs', role: 'tablist' }); const body = h('div');
  const T = { license: [U.license, () => licensePanel(body)], orders: [U.S.myOrders, () => ordersPanel(body)], saves: [U.saves, () => savesPanel(body)], downloads: [U.downloads, () => downloadsPanel(body)], profile: [U.profile, () => profilePanel(body, u)], security: [U.security, () => securityPanel(body, u)], data: [U.data, () => dataPanel(body)] };
  const show = async (k) => { for (const b of tabs.children) b.setAttribute('aria-selected', b.dataset.k === k); body.replaceChildren(h('p', {}, U.loading)); try { body.replaceChildren(); await T[k][1](); } catch (e) { body.replaceChildren(msg(e.message)); } };
  for (const [k, [l]] of Object.entries(T)) tabs.append(h('button', { role: 'tab', 'data-k': k, onclick: () => show(k) }, l));
  root.append(tabs, body); show(location.hash.slice(1) in T ? location.hash.slice(1) : 'license');
}
async function licensePanel(body) {
  const d = await api('GET', '/licenses'); const s = d.summary;
  body.append(card(U.license, s.valid ? h('p', {}, h('span', { class: 'pill ok' }, s.name), ' ', s.expiresAt ? `${U.validUntil} ${fmtDay(s.expiresAt)}` : U.permanent, h('br'), h('small', {}, `${U.deviceLimit}: ${s.deviceLimit} · ${U.saves}: ${s.saveSlots}`)) : h('p', {}, U.noLicense)));
  body.append(card(U.redeem, form([field(U.code, { name: 'code', placeholder: 'RW-XXXXX-XXXXX-XXXXX-XXXXX', autocomplete: 'off', required: true })], U.redeem, async (v) => { await api('POST', '/licenses/redeem', { code: v.code }); setTimeout(() => location.reload(), 1200); return U.redeemed; })));
  if (d.licenses.length) body.append(card(U.history, h('div', { class: 'table-wrap' }, h('table', {}, ...d.licenses.map(l => h('tr', {}, h('td', {}, l.name), h('td', {}, l.source), h('td', {}, fmtDay(l.starts_at), ' → ', l.expires_at ? fmtDay(l.expires_at) : '∞'), h('td', {}, h('span', { class: 'pill ' + (l.active ? 'ok' : 'bad') }, l.active ? '✓' : (l.revoked_at ? '×' : '⌛')))))))));
}
async function savesPanel(body) {
  const d = await api('GET', '/saves'); const st = await api('GET', '/stats/me');
  body.append(card(U.stats, h('p', {}, `${Math.round(st.seconds / 360) / 10} h · ${Math.round(st.km)} ${U.km}`)));
  body.append(card(`${U.saves} (${d.saves.length}/${d.slots})`, d.saves.length ? h('div', { class: 'table-wrap' }, h('table', {}, ...d.saves.map(s => h('tr', {}, h('td', {}, s.name || s.slot), h('td', {}, s.summary?.routeName || s.summary?.route || ''), h('td', {}, `${U.updated} ${fmtDate(s.updated_at)}`, h('br'), h('small', {}, s.device || '')),
    h('td', {}, h('button', { class: 'btn small danger', onclick: async () => { if (!confirm(U.del + '?')) return; await api('DELETE', '/saves/' + encodeURIComponent(s.slot)); body.replaceChildren(); savesPanel(body); } }, U.del)))))) : h('p', {}, U.noSaves)));
}
async function downloadsPanel(body) {
  const d = await api('GET', '/downloads');
  body.append(card(U.downloads, d.downloads.length ? h('div', { class: 'table-wrap' }, h('table', {}, ...d.downloads.map(x => h('tr', {}, h('td', {}, x.name, h('br'), h('small', {}, [x.platform, x.version, fmtBytes(x.size)].filter(Boolean).join(' · '))),
    h('td', {}, x.sha256 ? h('code', { style: 'font-size:.7rem;word-break:break-all' }, x.sha256) : ''),
    h('td', {}, !x.present ? h('small', {}, U.missing) : !x.allowed ? h('small', {}, U.notInLicense) : h('button', { class: 'btn small primary', onclick: async () => { const r = await api('POST', '/downloads/link', x.release ? { release: x.release } : { file: x.file }); location.href = r.path || r.url; } }, U.getLink))))))
    : h('p', {}, U.missing)));
}
async function profilePanel(body, u) {
  body.append(card(U.profile, form([field(U.username, { name: 'username', value: u.username, required: true }), h('label', {}, U.language, h('select', { name: 'locale' }, ...['nl', 'en', 'fr', 'de'].map(l => h('option', { value: l, selected: l === u.locale }, l.toUpperCase()))))], U.save,
    async (v) => { await api('PATCH', '/me', v); return '✓'; })));
  const file = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp' });
  body.append(card(U.avatar, file, h('p', {}, h('button', { class: 'btn small', onclick: async () => { if (!file.files[0]) return; await api('PUT', '/me/avatar', file.files[0]); location.reload(); } }, U.upload), ' ',
    u.avatar ? h('button', { class: 'btn small danger', onclick: async () => { await api('DELETE', '/me/avatar'); location.reload(); } }, U.del) : null)));
}
async function securityPanel(body, u) {
  body.append(card(U.changePw, form([field(U.passwordCur, { name: 'current', type: 'password', autocomplete: 'current-password', required: true }), field(U.passwordNew, { name: 'password', type: 'password', autocomplete: 'new-password', required: true, minlength: 10 })], U.save, async (v) => { await api('POST', '/me/password', v); return '✓'; })));
  const mfa = card(`${U.mfa}: ${u.mfaEnabled ? U.mfaOn : U.mfaOff}`); body.append(mfa);
  if (!u.mfaEnabled) mfa.append(h('button', { class: 'btn', onclick: async (e) => { e.target.remove(); const s = await api('POST', '/me/mfa/setup', {}); const qr = h('div', { class: 'qr' });
    qr.append(new DOMParser().parseFromString(s.qrSvg, 'image/svg+xml').documentElement); // SVG van de eigen server (QR-bibliotheek), geen gebruikersinvoer
    mfa.append(h('p', {}, U.mfaScan), qr, h('p', {}, h('code', {}, s.secret)), form([field(U.mfaCode, { name: 'code', inputmode: 'numeric', autocomplete: 'one-time-code', required: true })], U.confirm, async (v) => { const r = await api('POST', '/me/mfa/enable', v); return h('div', {}, msg(U.recoveryCodes, 'ok'), h('div', { class: 'codes' }, ...r.recoveryCodes.map(c => h('span', {}, c)))); })); } }, U.mfaSetup));
  else { mfa.append(form([field(U.password, { name: 'password', type: 'password', required: true }), field(U.mfaCode, { name: 'code', inputmode: 'numeric' })], U.mfaDisable, async (v) => { await api('POST', '/me/mfa/disable', v); setTimeout(() => location.reload(), 800); return '✓'; }),
    h('hr'), form([field(U.password, { name: 'password', type: 'password', required: true })], U.newCodes, async (v) => { const r = await api('POST', '/me/recovery-codes', v); return h('div', { class: 'codes' }, ...r.recoveryCodes.map(c => h('span', {}, c))); })); }
  const [ss, dv, lg] = await Promise.all([api('GET', '/me/sessions'), api('GET', '/me/devices'), api('GET', '/me/logins')]);
  body.append(card(U.sessions, h('div', { class: 'table-wrap' }, h('table', {}, ...ss.sessions.map(s => h('tr', {}, h('td', {}, s.device || s.kind, s.current ? h('small', {}, ` (${U.current})`) : ''), h('td', {}, h('small', {}, (s.user_agent || '').slice(0, 60))), h('td', {}, fmtDate(s.last_seen)),
    h('td', {}, s.current ? '' : h('button', { class: 'btn small', onclick: async () => { await api('DELETE', '/me/sessions/' + s.id); body.replaceChildren(); securityPanel(body, u); } }, U.revoke)))))),
    h('button', { class: 'btn small', onclick: async () => { await api('POST', '/me/sessions/revoke-others', {}); body.replaceChildren(); securityPanel(body, u); } }, U.revokeOthers)));
  body.append(card(U.devices, h('div', { class: 'table-wrap' }, h('table', {}, ...dv.devices.map(d => h('tr', {}, h('td', {}, d.name, d.current ? h('small', {}, ` (${U.current})`) : ''), h('td', {}, d.platform), h('td', {}, fmtDate(d.last_seen)), h('td', {}, d.licensed ? '🔑' : ''),
    h('td', {}, d.revoked_at ? h('button', { class: 'btn small', onclick: async () => { await api('POST', `/me/devices/${d.id}/restore`, {}); body.replaceChildren(); securityPanel(body, u); } }, U.restore) : d.current ? '' : h('button', { class: 'btn small danger', onclick: async () => { await api('DELETE', '/me/devices/' + d.id); body.replaceChildren(); securityPanel(body, u); } }, U.del))))))));
  body.append(card(U.logins, h('div', { class: 'table-wrap' }, h('table', {}, ...lg.logins.slice(0, 20).map(l => h('tr', {}, h('td', {}, fmtDate(l.at)), h('td', {}, h('span', { class: 'pill ' + (l.success ? 'ok' : 'bad') }, l.success ? U.ok : U.failed)), h('td', {}, h('small', {}, l.ip_prefix || '')), h('td', {}, h('small', {}, (l.user_agent || '').slice(0, 50)))))))));
}
async function dataPanel(body) {
  body.append(card(U.export, h('a', { class: 'btn', href: '/api/me/export', download: true }, U.export)));
  body.append(card(U.deleteAccount, h('p', {}, U.deleteWarn), form([field(U.password, { name: 'password', type: 'password', required: true }), field(U.mfaCode, { name: 'code', inputmode: 'numeric' }), field('DELETE', { name: 'confirm', required: true, autocomplete: 'off' })], U.deleteAccount,
    async (v) => { await api('POST', '/me/delete', v); location.href = `/${LANG}/`; })));
}

// ---------------------------------------------------------------- andere pagina's
async function viewLicenses(root) { const m = await me(); if (!m) return root.append(h('p', {}, h('a', { class: 'btn primary', href: `/${LANG}/account/?next=${encodeURIComponent(location.pathname)}` }, U.login))); await licensePanel(root); }
// 9.5 Download Center: publieke catalogus (echte versies, groottes en controlesommen van de server), OS-detectie, downloaden met licentie
function detectOs() { const ua = navigator.userAgent, p = (navigator.userAgentData?.platform || navigator.platform || '');
  if (/Android|iPhone|iPad|iPod/.test(ua) || (/Mac/.test(p) && navigator.maxTouchPoints > 1)) return 'mobile';
  if (/Win/.test(p) || /Windows/.test(ua)) return 'windows'; if (/Mac/.test(p) || /Mac OS/.test(ua)) return 'mac'; if (/Linux|X11|CrOS/.test(p + ua)) return 'linux'; return 'other'; }
async function viewDownloads(root) {
  const D = U.D || {}; const os = detectOs(); root.replaceChildren(h('p', {}, U.loading));
  let cat; try { cat = await (await fetch(`/api/downloads/catalog?lang=${LANG}`, { credentials: 'same-origin' })).json(); } catch { root.replaceChildren(msg(U.offline)); return; }
  const m = await me().catch(() => null); let mine = null; if (m) { try { mine = (await api('GET', '/downloads')).downloads; } catch { } }
  const want = os === 'windows' ? ['windows-x64'] : os === 'linux' ? ['linux-appimage', 'linux-deb'] : [];
  const latest = (cat.latest || []).filter(x => x.channel === 'stable' || mine?.some(y => y.release === x.id));
  const row = (x) => { const own = mine?.find(y => y.release === x.id);
    const btn = !m ? h('a', { class: 'btn primary', href: `/${LANG}/account/#next=${encodeURIComponent(location.pathname)}` }, D.loginToDownload)
      : own && own.allowed ? h('button', { class: 'btn primary', onclick: async (e) => { e.target.disabled = true; try { const r = await api('POST', '/downloads/link', { release: x.id }); location.href = r.path || r.url; } catch (err) { e.target.after(msg(err.message)); } finally { e.target.disabled = false; } } }, D.download)
      : h('span', {}, h('small', {}, D.needLicense + ' · '), h('a', { href: `/${LANG}/shop/` }, D.toShop));
    return h('div', { class: 'card dl-item' }, h('h3', {}, D.platforms?.[x.platform] || x.platform, x.channel === 'beta' ? h('small', {}, ' (' + D.beta + ')') : null),
      h('dl', { class: 'kv' }, h('dt', {}, D.version), h('dd', {}, x.version), h('dt', {}, D.size), h('dd', {}, fmtBytes(x.size)), h('dt', {}, D.published), h('dd', {}, fmtDay(x.publishedAt)),
        h('dt', {}, D.sha), h('dd', {}, h('code', { class: 'sha' }, x.sha256))),
      h('p', { class: 'small' }, x.codeSigned ? '✓ ' + D.signed : '⚠ ' + D.unsigned), x.notes ? h('details', {}, h('summary', {}, D.changes), h('p', { style: 'white-space:pre-line' }, x.notes)) : null, btn); };
  const rec = latest.filter(x => want.includes(x.platform)), rest = latest.filter(x => !want.includes(x.platform));
  const out = [];
  if (os === 'mac' || os === 'mobile') out.push(card(D.yourOs, h('p', {}, D.onlineOnly), h('a', { class: 'btn primary', href: `/${LANG}/play/` }, D.playOnline)));
  else if (want.length) out.push(card(D.yourOs, ...(rec.length ? rec.map(row) : [h('p', {}, D.notYet), h('a', { class: 'btn', href: `/${LANG}/play/` }, D.playOnline)])));
  if (!latest.length) out.push(msg(D.noneYet, 'ok'));
  if (rest.length) out.push(h('h2', {}, D.other), ...rest.map(row));
  out.push(card(D.verify, h('p', { class: 'small' }, D.linkNote), h('pre', {}, D.verifyWin + '\n' + D.verifyLinux), h('p', {}, h('a', { href: `/${LANG}/requirements/` }, D.reqs), ' · ', h('a', { href: `/${LANG}/changelog/` }, D.changes))));
  if (cat.history?.length) out.push(card(D.changes, h('div', { class: 'table-wrap' }, h('table', {}, ...cat.history.map(x => h('tr', {}, h('td', {}, x.version), h('td', {}, D.platforms?.[x.platform] || x.platform), h('td', {}, fmtDay(x.publishedAt)), h('td', { style: 'white-space:pre-line' }, x.notes || '')))))));
  root.replaceChildren(...out);
}
async function viewPlay(root) { const m = await me(); if (!m) return root.append(h('p', {}, h('a', { class: 'btn', href: `/${LANG}/account/?next=/play/` }, U.login))); const c = await api('GET', '/licenses/check');
  root.append(c.valid ? msg(`${U.license}: ${c.name}`, 'ok') : msg(c.reason === 'device_limit' ? U.errors.device_limit : U.noLicense)); }
async function viewStatus(root) {
  const draw = async () => { let s; try { s = await api('GET', '/status'); } catch { root.replaceChildren(msg(U.offline)); return; }
    const pill = (v) => h('span', { class: 'pill ' + (v === true ? 'ok' : v === false ? 'bad' : 'warn') }, v === true ? U.operational : v === false ? U.down : U.unknown);
    root.replaceChildren(s.maintenance?.enabled ? msg(`${U.maintenance}: ${s.maintenance.message || ''}`) : '',
      h('table', {}, ...Object.entries(s.components).map(([k, v]) => h('tr', {}, h('th', {}, U.components[k] || k), h('td', {}, pill(v))))),
      h('p', { class: 'small' }, `${U.latency}: ${s.latencyMs?.p50 ?? '–'} ms · v${s.version} · ${U.lastCheck}: ${fmtDate(s.at)}`)); };
  await draw(); setInterval(draw, 30000);
}
async function viewNews(root, mini) {
  const d = await api('GET', '/news?lang=' + LANG); if (!d.news.length) { if (!mini) root.append(h('p', {}, root.dataset.empty || '')); return; }
  for (const n of d.news.slice(0, mini ? 3 : 30)) root.append(h('article', { class: 'card' }, h('h2', {}, n.title), h('p', { class: 'small' }, fmtDay(n.published_at)), ...n.body.split(/\n{2,}/).map(p => h('p', {}, p))));
}
async function viewSupport(root) {
  const m = await me(); if (!m) return root.append(h('p', {}, h('a', { class: 'btn primary', href: `/${LANG}/account/` }, U.login)));
  const meta = { platform: navigator.platform, userAgent: navigator.userAgent.slice(0, 200) };
  root.append(card(U.newTicket, form([h('label', {}, U.kind, h('select', { name: 'kind' }, ...Object.entries(U.kinds).map(([k, l]) => h('option', { value: k }, l)))), field(U.subject, { name: 'subject', required: true, maxlength: 200 }), h('label', {}, U.message, h('textarea', { name: 'body', required: true, maxlength: 10000 }))], U.send,
    async (v) => { await api('POST', '/support/tickets', { ...v, meta }); setTimeout(() => location.reload(), 800); return '✓'; })));
  const d = await api('GET', '/support/tickets'); const list = card(U.tickets); root.append(list);
  for (const t of d.tickets) { const det = h('details', {}, h('summary', {}, `#${t.id} ${t.subject} – ${U.statuses[t.status] || t.status} (${fmtDate(t.updated_at)})`));
    det.addEventListener('toggle', async () => { if (!det.open || det.dataset.l) return; det.dataset.l = 1; const x = await api('GET', '/support/tickets/' + t.id);
      for (const mm of x.messages) det.append(h('div', { class: 'msg ' + (mm.staff ? 'ok' : '') }, h('small', {}, (mm.staff ? U.staff : m.user.username) + ' · ' + fmtDate(mm.created_at)), h('div', { style: 'white-space:pre-wrap' }, mm.body)));
      if (t.status !== 'closed') det.append(form([h('label', {}, U.reply, h('textarea', { name: 'body', required: true }))], U.send, async (v) => { await api('POST', `/support/tickets/${t.id}/reply`, v); return '✓'; })); });
    list.append(det); }
}
// ---------------------------------------------------------------- winkel (9.4.1): bankoverschrijving, licentie pas na bevestiging door de beheerder
const S = U.S || {};
const money = (c, cur = 'EUR') => (c / 100).toLocaleString(LANG, { style: 'currency', currency: cur });
const stLabel = (s) => S.statuses?.[s] || s;
const stClass = (s) => s === 'license_active' || s === 'paid' ? 'ok' : s === 'awaiting_payment' || s === 'payment_received' ? 'warn' : 'bad';
function copyBtn(text) { return h('button', { class: 'btn small', type: 'button', onclick: async (e) => { try { await navigator.clipboard.writeText(text); e.target.textContent = S.copied; } catch { } } }, S.copy); }
// betaalinstructies (momentopname van de bestelling: bedrag, begunstigde, IBAN, BIC, mededeling)
function instructionsBlock(o) {
  const i = o.instructions || {}; const row = (k, v, copy) => h('tr', {}, h('th', {}, k), h('td', {}, h('b', { class: 'mono' }, v)), h('td', {}, copy ? copyBtn(copy) : ''));
  return h('div', { class: 'instructions' },
    i.test ? msg(S.testOrder, 'err') : null,
    h('h3', {}, S.instrTitle), h('p', {}, S.instrText),
    h('div', { class: 'table-wrap' }, h('table', {},
      row(S.amount, money(i.amountCents ?? o.amountCents, i.currency || o.currency), ((i.amountCents ?? o.amountCents) / 100).toFixed(2)),
      row(S.beneficiary, i.beneficiary || '–', i.beneficiary), row(S.iban, i.ibanFormatted || i.iban || '–', i.iban), i.bic ? row(S.bic, i.bic, i.bic) : null,
      row(S.reference, i.reference || o.reference || '–', i.reference || o.reference),
      row(S.orderNo, o.orderNo, null), row(S.orderDate, fmtDate(o.createdAt), null))),
    h('p', { class: 'small' }, (S.payWithin || '').replace('{d}', i.payWithinDays || 14), ' ', S.proofNote),
    i.extra ? h('p', { class: 'small', style: 'white-space:pre-wrap' }, i.extra) : null,
    i.seller?.name ? h('p', { class: 'small' }, `${S.seller}: ${[i.seller.name, i.seller.address, i.seller.companyNo && `${S.company} ${i.seller.companyNo}`, i.seller.vatNo && `${S.vat} ${i.seller.vatNo}`].filter(Boolean).join(' · ')}`) : null,
    i.vatNote ? h('p', { class: 'small' }, i.vatNote) : null);
}
function orderCard(o, reload) {
  const c = h('article', { class: 'card order', id: 'order-' + o.id },
    h('div', { class: 'order-head' }, h('h2', {}, `${o.product} – ${money(o.amountCents, o.currency)}`), h('span', { class: 'pill ' + stClass(o.status) }, stLabel(o.status))),
    h('p', { class: 'small' }, `${S.orderNo} ${o.orderNo || '–'} · ${S.orderDate} ${fmtDate(o.createdAt)}`, o.reference ? ` · ${S.reference} ${o.reference}` : '', o.test ? ` · ${S.testOrder}` : ''));
  if (o.status === 'awaiting_payment') {
    c.append(instructionsBlock(o), h('p', {}, h('button', { class: 'btn small', onclick: () => print() }, S.print), ' ',
      h('button', { class: 'btn small danger', onclick: async (e) => { if (!confirm(S.cancelConfirm)) return; e.target.disabled = true; try { await api('POST', `/shop/orders/${o.id}/cancel`, {}); reload(); } catch (err) { c.append(msg(err.message)); e.target.disabled = false; } } }, S.cancelOrder)));
  }
  if (o.orderNo) c.append(h('p', {}, h('a', { class: 'btn small', href: `/api/shop/orders/${o.id}/confirmation.pdf` }, '📄 PDF')));
  if (o.confirmationNo) c.append(h('p', {}, h('span', { class: 'pill ok' }, `${S.confirmationNo} ${o.confirmationNo}`), ' ', h('small', {}, `${S.receivedAt} ${fmtDate(o.receivedAt)}`, o.activatedAt ? ` · ${S.activatedAt} ${fmtDate(o.activatedAt)}` : '')));
  if (o.status === 'license_active' && !o.confirmationNo) c.append(h('p', { class: 'small' }, `${S.activatedAt} ${fmtDate(o.activatedAt)}`));
  if (o.cancelledAt) c.append(h('p', { class: 'small' }, fmtDate(o.cancelledAt)));
  if (o.refundedAt) c.append(h('p', { class: 'small' }, `${stLabel('refunded')}: ${fmtDate(o.refundedAt)}`));
  return c;
}
async function ordersPanel(body) {
  const [d, l] = await Promise.all([api('GET', '/shop/orders'), api('GET', '/licenses')]);
  const reload = () => { body.replaceChildren(); ordersPanel(body).catch(e => body.append(msg(e.message))); };
  const act = l.licenses.filter(x => x.active);
  body.append(card(S.licenses, act.length ? h('ul', {}, ...act.map(x => h('li', {}, h('span', { class: 'pill ok' }, x.name), ' ', x.expires_at ? `${U.validUntil} ${fmtDay(x.expires_at)}` : U.permanent))) : h('p', {}, U.noLicense)));
  if (!d.orders.length) return body.append(card(S.myOrders, h('p', {}, S.noOrders), h('a', { class: 'btn', href: `/${LANG}/shop/` }, U.products)));
  body.append(h('h2', {}, S.myOrders)); for (const o of d.orders) body.append(orderCard(o, reload));
  const hl = hashParams().get('order'); if (hl) document.getElementById('order-' + hl)?.scrollIntoView();
}
async function viewShop(root) {
  const d = await api('GET', '/shop/products'); const m = await me();
  if (d.mode === 'test' && d.canOrder) root.append(msg(S.staffTest, 'err'));
  if (!d.canOrder) root.append(msg(S.closed, 'err'));
  const result = h('div', { id: 'shop-result' });
  root.append(h('div', { class: 'features editions' }, ...d.products.map(x => {
    const free = x.price_cents === 0;
    const art = h('article', { class: x.highlight ? 'highlight' : '' }, h('h2', {}, x.name), h('p', { class: 'price' }, h('b', {}, free ? S.free : money(x.price_cents, x.currency))), h('p', {}, x.description),
      Array.isArray(x.features) && x.features.length ? h('ul', {}, ...x.features.map(f => h('li', {}, f))) : null);
    if (!d.canOrder) return art;
    if (!m) { art.append(h('a', { class: 'btn', href: `/${LANG}/account/?next=${encodeURIComponent(location.pathname)}` }, S.loginToOrder)); return art; }
    const fields = [h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'terms', required: true }), h('span', {}, S.consentTerms, d.seller?.termsUrl ? [' ', h('a', { href: d.seller.termsUrl, target: '_blank', rel: 'noopener' }, '↗')] : ' ', !d.seller?.termsUrl ? h('a', { href: `/${LANG}/terms/` }, '↗') : null))];
    if (!free) fields.push(h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'immediate', required: true }), h('span', {}, S.consentImmediate)), field(U.discount, { name: 'discountCode', autocomplete: 'off' }));
    art.append(form(fields, free ? S.getFree : S.order, async (v) => {
      const r = await api('POST', '/shop/orders', { productId: x.id, discountCode: v.discountCode || undefined, consent: { terms: v.terms === 'on', immediate: v.immediate === 'on' } });
      const o = r.order; result.replaceChildren(msg(o.status === 'license_active' ? S.activated : S.placed, 'ok'), orderCard(o, () => location.reload()), h('p', {}, h('a', { class: 'btn', href: `/${LANG}/account/#orders` }, S.viewOrders)));
      result.scrollIntoView({ behavior: 'smooth' }); return null; }));
    return art; })), result);
  if (d.seller?.name) root.append(h('p', { class: 'small' }, `${S.seller}: ${[d.seller.name, d.seller.address, d.seller.companyNo && `${S.company} ${d.seller.companyNo}`, d.seller.email].filter(Boolean).join(' · ')}`));
  if (d.vatNote) root.append(h('p', { class: 'small' }, d.vatNote));
}

const VIEWS = { account: viewAccount, licenses: viewLicenses, downloads: viewDownloads, play: viewPlay, status: viewStatus, news: (r) => viewNews(r, false), 'news-mini': (r) => viewNews(r, true), support: viewSupport, shop: viewShop };
for (const el of document.querySelectorAll('[data-view]')) { const v = VIEWS[el.dataset.view]; if (v) v(el).catch(e => el.append(msg(e.message))); }
// aangemeld? knop in de kop aanpassen
me().then(m => { const a = document.querySelector('.account-link'); if (m && a) a.textContent = m.user.username; }).catch(() => { });
