// Control Center 2.0 – beheerpaneel. Vereist een account met rol support/admin/owner én actieve tweestapsverificatie
// (afgedwongen door de API; deze pagina toont alleen wat de API toestaat). Alle acties worden op de server gelogd.
const $ = (s) => document.querySelector(s);
let CSRF = null;
function h(tag, attrs = {}, ...kids) { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs || {})) { if (v == null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'class') e.className = v; else if (k === 'style') e.style.cssText = v; else e.setAttribute(k, v === true ? '' : v); } for (const k of kids.flat()) if (k != null && k !== false) e.append(k instanceof Node ? k : String(k)); return e; }
async function api(method, path, body) {
  const headers = {}; if (body !== undefined) headers['Content-Type'] = 'application/json'; if (CSRF && method !== 'GET') headers['X-CSRF-Token'] = CSRF;
  const r = await fetch('/api' + path, { method, headers, credentials: 'same-origin', body: body === undefined ? undefined : JSON.stringify(body) });
  const d = (r.headers.get('content-type') || '').includes('json') ? await r.json() : await r.text(); if (!r.ok) throw Object.assign(new Error(d?.message || d?.error || 'fout ' + r.status), { code: d?.error, status: r.status }); return d;
}
const dt = (d) => d ? new Date(d).toLocaleString('nl-BE', { dateStyle: 'short', timeStyle: 'short' }) : '–';
const msg = (t, k = 'err') => h('div', { class: 'msg ' + k }, t);
const card = (t, ...k) => h('div', { class: 'card' }, t ? h('h2', {}, t) : null, ...k);
function table(rows, cols) { return h('div', { class: 'table-wrap' }, h('table', {}, h('tr', {}, ...cols.map(c => h('th', {}, c[0]))), ...rows.map(r => h('tr', {}, ...cols.map(c => h('td', {}, c[1](r))))))); }
function form(fields, label, fn) { const out = h('div'); const f = h('form', {}, ...fields.map(([n, l, a = {}]) => a.type === 'select' ? h('label', {}, l, h('select', { name: n }, ...a.options.map(o => h('option', { value: o[0], selected: o[0] === a.value }, o[1])))) : a.type === 'checkbox' ? h('label', { class: 'check' }, h('input', { type: 'checkbox', name: n, checked: a.checked }), l) : a.type === 'textarea' ? h('label', {}, l, h('textarea', { name: n }, a.value || '')) : h('label', {}, l, h('input', { name: n, ...a }))), h('button', { class: 'btn primary' }, label), out);
  f.addEventListener('submit', async (e) => { e.preventDefault(); const v = Object.fromEntries(new FormData(f)); for (const [n, , a = {}] of fields) if (a.type === 'checkbox') v[n] = !!v[n]; out.replaceChildren(); try { const r = await fn(v); out.replaceChildren(r instanceof Node ? r : msg(r || 'Opgeslagen.', 'ok')); } catch (err) { out.replaceChildren(msg(err.message)); } }); return f; }
const act = (label, fn, cls = 'btn small') => h('button', { class: cls, onclick: async (e) => { e.target.disabled = true; try { await fn(); await show(current); } catch (err) { alert(err.message); } finally { e.target.disabled = false; } } }, label);
const bar = (v, max) => h('div', { style: `height:8px;background:var(--line);border-radius:4px;overflow:hidden` }, h('div', { style: `height:100%;width:${Math.min(100, Math.round(100 * v / Math.max(1, max)))}%;background:var(--acc)` }));

const v0 = (v) => v ?? '–';
const TABS = {
  dashboard: ['Dashboard', async (m) => {
    const d = await api('GET', '/admin/dashboard'); const c = d.counts; const s = d.system; const al = await api('GET', '/admin/alerts').catch(() => null);
    const tile = (l, v, sub) => h('div', { class: 'card' }, h('div', { class: 'small' }, l), h('div', { style: 'font-size:1.8rem;font-weight:700' }, String(v)), sub ? h('div', { class: 'small' }, sub) : null);
    m.append(h('div', { class: 'features' }, tile('Accounts', c.users, `+${c.new24h} vandaag · +${c.new7d} deze week`), tile('Actief (15 min)', c.active15m, `${c.active24h} in 24 u`), tile('Geldige licenties', c.licenses, d.licensesByType.map(x => `${x.type_id} ${x.n}`).join(' · ')),
      tile('Downloads', c.downloads24h, `${c.downloads7d} in 7 dagen`), tile('Open tickets', c.openTickets), tile('Cloud saves', c.saves), tile('Open storingen', al ? al.open.length : '?', al ? (al.open.filter(x => x.level === 'error').length + ' fout · zie Server') : 'niet beschikbaar')));
    m.append(h('div', { class: 'grid2' },
      card('API', h('p', {}, `verzoeken ${d.api.requests} · 5xx ${d.api.errors5xx} · 4xx ${d.api.errors4xx} · afgewezen (druk) ${d.api.rejected}`), h('p', {}, `latentie p50 ${d.api.latencyMs.p50} ms · p90 ${d.api.latencyMs.p90} ms · p99 ${d.api.latencyMs.p99} ms`), h('p', { class: 'small' }, `uptime ${Math.round(d.api.uptimeS / 3600)} u · versie ${d.version}`),
        d.api.recentErrors.length ? table(d.api.recentErrors, [['tijd', r => dt(r.at)], ['waar', r => r.where], ['fout', r => r.msg]]) : h('p', { class: 'small' }, 'geen recente fouten')),
      card('Server', h('p', {}, `CPU ${s.host.cpuPct ?? '…'} % · load ${s.host.loadavg.join(' / ')} · ${s.host.cores} kernen`), h('p', {}, `RAM host ${s.host.memTotalMB - s.host.memFreeMB}/${s.host.memTotalMB} MB`), bar(s.host.memTotalMB - s.host.memFreeMB, s.host.memTotalMB),
        h('p', {}, `container ${s.container.memMB ?? s.container.rssMB} MB${s.container.memLimitMB ? ' / ' + s.container.memLimitMB + ' MB' : ''} · netwerk ↓${s.network.rxMB} MB ↑${s.network.txMB} MB`),
        ...s.disks.map(x => h('div', {}, h('small', {}, `${x.path}: ${x.freeGB} GB vrij van ${x.totalGB} GB`), bar(x.usedPct, 100))),
        h('p', {}, `database ${(c.dbBytes / 1048576).toFixed(1)} MB · ${c.dbConnections} verbindingen · ping ${d.db.pingMs} ms`))));
    m.append(card('Registraties (30 dagen)', h('div', { style: 'display:flex;align-items:flex-end;gap:2px;height:80px' }, ...d.signups30d.map(x => h('div', { title: `${x.d}: ${x.n}`, style: `flex:1;background:var(--acc);height:${Math.max(4, 80 * x.n / Math.max(...d.signups30d.map(y => y.n)))}px` })))));
  }],
  users: ['Accounts', async (m) => {
    const q = h('input', { placeholder: 'zoek e-mail, naam of id', value: sessionStorage.getItem('rw.q') || '' }); const res = h('div');
    const load = async () => { sessionStorage.setItem('rw.q', q.value); const d = await api('GET', '/admin/users?q=' + encodeURIComponent(q.value));
      res.replaceChildren(table(d.users, [['gebruiker', u => h('a', { href: '#', onclick: (e) => { e.preventDefault(); detail(u.id); } }, u.username)], ['e-mail', u => u.email], ['rol', u => u.role], ['status', u => u.status], ['✉', u => u.verified ? '✓' : '–'], ['2FA', u => u.mfa ? '✓' : '–'], ['aangemaakt', u => dt(u.created_at)], ['laatst', u => dt(u.last_login_at)]])); };
    q.addEventListener('change', load); m.append(card('Accounts', q, res)); await load();
    async function detail(id) { const d = await api('GET', '/admin/users/' + id); const u = d.user; res.replaceChildren(
      card(`${u.username} (${u.email})`, h('p', {}, `rol ${u.role} · status ${u.status} · e-mail ${u.email_verified_at ? 'bevestigd' : 'niet bevestigd'} · 2FA ${u.totp_enabled_at ? 'aan' : 'uit'} · mislukte logins ${u.failed_logins}`),
        h('p', {}, `licentie: ${d.license.valid ? d.license.name : 'geen'} · speeltijd ${Math.round((d.stats?.seconds || 0) / 3600)} u · ${Math.round(d.stats?.km || 0)} km`),
        h('div', { class: 'cta' }, act(u.status === 'blocked' ? 'Deblokkeren' : 'Blokkeren', () => api('PATCH', '/admin/users/' + id, { status: u.status === 'blocked' ? 'active' : 'blocked' })), act('Sessies beëindigen', () => api('POST', `/admin/users/${id}/revoke-sessions`, {})),
          act('E-mail bevestigen', () => api('POST', `/admin/users/${id}/verify-email`, {})), act('Ontgrendelen', () => api('POST', `/admin/users/${id}/unlock`, {})), act('2FA resetten', () => confirm('2FA resetten?') && api('POST', `/admin/users/${id}/reset-mfa`, {})),
          h('select', { onchange: async (e) => { try { await api('PATCH', '/admin/users/' + id, { role: e.target.value }); detail(id); } catch (err) { alert(err.message); } } }, ...['player', 'support', 'admin'].map(r => h('option', { value: r, selected: r === u.role }, 'rol: ' + r))),
          act('Verwijderen', async () => { if (prompt('Typ DELETE om dit account te verwijderen') === 'DELETE') await api('POST', `/admin/users/${id}/delete`, { confirm: 'DELETE' }); }, 'btn small danger'))),
      card('Licenties', table(d.licenses, [['type', l => l.name], ['bron', l => l.source], ['van', l => dt(l.starts_at)], ['tot', l => l.expires_at ? dt(l.expires_at) : '∞'], ['status', l => l.revoked_at ? 'ingetrokken' : '✓'], ['', l => licActions(l)]]),
        form([['typeId', 'type', { type: 'select', options: TYPES.map(t => [t.id, t.name]) }], ['days', 'dagen (leeg = standaard van het type)', { type: 'number', min: 1 }], ['permanent', 'permanent', { type: 'checkbox' }]], 'Licentie toekennen (gratis)', (v) => api('POST', '/admin/licenses', { user: id, typeId: v.typeId, days: v.days || undefined, permanent: v.permanent }).then(() => 'Toegekend.'))),
      card('Apparaten', table(d.devices, [['naam', x => x.name], ['platform', x => x.platform], ['laatst', x => dt(x.last_seen)], ['', x => x.revoked_at ? 'verwijderd' : '']])),
      card('Sessies', table(d.sessions, [['soort', x => x.kind], ['IP-prefix', x => x.ip_prefix], ['laatst', x => dt(x.last_seen)]])),
      card('Inloggeschiedenis', table(d.logins, [['tijd', x => dt(x.at)], ['ok', x => x.success ? '✓' : '×'], ['reden', x => x.reason], ['IP-prefix', x => x.ip_prefix]])),
      card('Saves', table(d.saves, [['slot', x => x.slot], ['versie', x => x.version], ['grootte', x => Math.round(x.size / 1024) + ' kB'], ['bijgewerkt', x => dt(x.updated_at)]]))); }
  }],
  licenses: ['Licenties', async (m) => {
    const d = await api('GET', '/admin/licenses'); m.append(card('Laatste licenties', table(d.licenses, [['account', l => l.email], ['type', l => l.type_id], ['bron', l => l.source], ['tot', l => l.expires_at ? dt(l.expires_at) : '∞'], ['apparaten', l => l.devices], ['status', l => l.revoked_at ? 'ingetrokken: ' + (l.revoke_reason || '') : '✓'], ['', l => licActions(l)]])));
    m.append(card('Gratis licentie toekennen', form([['user', 'e-mailadres of account-id', { required: true }], ['typeId', 'type', { type: 'select', options: TYPES.map(t => [t.id, t.name]) }], ['days', 'dagen (leeg = standaard)', { type: 'number', min: 1 }], ['permanent', 'permanent', { type: 'checkbox' }]], 'Toekennen', (v) => api('POST', '/admin/licenses', { ...v, days: v.days || undefined }).then(() => 'Toegekend.'))));
    m.append(card('Licentietypes', ...TYPES.map(t => h('details', {}, h('summary', {}, `${t.name} (${t.id}) – ${t.active ? 'actief' : 'inactief'}`), form([['name', 'naam', { value: t.name }], ['entitlements', 'rechten (komma-gescheiden: play, route:<id>, pack:BE, pack:*, train:*, downloads:desktop, beta, premium, dev)', { value: t.entitlements.join(', ') }],
      ['deviceLimit', 'apparaatlimiet', { type: 'number', value: t.device_limit }], ['defaultDays', 'standaardduur in dagen (leeg = permanent)', { type: 'number', value: t.default_days ?? '' }], ['saveSlots', 'save-slots', { type: 'number', value: t.save_slots }], ['rank', 'rang', { type: 'number', value: t.rank }], ['description', 'omschrijving', { value: t.description }], ['active', 'actief', { type: 'checkbox', checked: t.active }]], 'Opslaan',
      (v) => api('PUT', '/admin/license-types/' + t.id, { ...v, entitlements: v.entitlements.split(',').map(x => x.trim()).filter(Boolean), defaultDays: v.defaultDays === '' ? null : +v.defaultDays, deviceLimit: +v.deviceLimit, saveSlots: +v.saveSlots, rank: +v.rank }).then(() => 'Opgeslagen.'))))));
  }],
  codes: ['Codes', async (m) => {
    m.append(card('Licentiecodes aanmaken', h('p', { class: 'small' }, 'De codes worden maar één keer getoond; in de database staat alleen een HMAC.'),
      form([['typeId', 'type', { type: 'select', options: TYPES.map(t => [t.id, t.name]) }], ['count', 'aantal (1–5000)', { type: 'number', value: 1, min: 1, max: 5000 }], ['days', 'geldigheid licentie in dagen (leeg = standaard)', { type: 'number', min: 1 }], ['maxUses', 'gebruik per code', { type: 'number', value: 1, min: 1 }], ['expiresAt', 'code vervalt op', { type: 'date' }], ['batch', 'batchnaam'], ['note', 'notitie']], 'Aanmaken',
        async (v) => { const r = await api('POST', '/admin/codes', { ...v, count: +v.count, maxUses: +v.maxUses, days: v.days || null, expiresAt: v.expiresAt || null }); const csv = 'code\n' + r.codes.join('\n');
          return h('div', {}, msg(`${r.codes.length} code(s) in batch ${r.batch}`, 'ok'), h('a', { class: 'btn small', download: `railworld-codes-${r.batch}.csv`, href: URL.createObjectURL(new Blob([csv], { type: 'text/csv' })) }, 'CSV downloaden'), h('div', { class: 'codes' }, ...r.codes.slice(0, 200).map(c => h('span', {}, c)))); })));
    const d = await api('GET', '/admin/codes');
    m.append(card('Batches', table(d.batches, [['batch', b => b.batch], ['type', b => b.type_id], ['codes', b => b.n], ['gebruikt', b => b.used], ['aangemaakt', b => dt(b.created)], ['', b => act('Batch intrekken', () => confirm('Alle codes van deze batch intrekken?') && api('POST', '/admin/codes/revoke-batch', { batch: b.batch }), 'btn small danger')]])));
    m.append(card('Codes', table(d.codes, [['…', c => '…' + c.hint], ['type', c => c.type_id], ['dagen', c => c.days ?? 'std'], ['gebruik', c => `${c.uses}/${c.max_uses}`], ['vervalt', c => dt(c.expires_at)], ['batch', c => c.batch], ['', c => c.revoked_at ? 'ingetrokken' : act('Intrekken', () => api('POST', `/admin/codes/${c.id}/revoke`, {}))]])));
  }],
  game: ['Game', async (m) => {
    const st = (await api('GET', '/admin/settings')).settings;
    m.append(h('div', { class: 'grid2' },
      card('Onderhoudsmodus', form([['enabled', 'onderhoud aan (spelers geweigerd, beheer werkt)', { type: 'checkbox', checked: st.maintenance?.enabled }], ['message', 'bericht', { value: st.maintenance?.message || '' }]], 'Opslaan', (v) => api('PUT', '/admin/settings/maintenance', v).then(() => 'Opgeslagen.'))),
      card('Registratie', form([['open', 'registratie open', { type: 'checkbox', checked: st.registration?.open !== false }]], 'Opslaan', (v) => api('PUT', '/admin/settings/registration', v).then(() => 'Opgeslagen.')),
        h('p', { class: 'small' }, 'De winkel opent en sluit je in het tabblad Winkel.'),
        form([['type', 'gratis licentie bij registratie', { type: 'select', value: st.free_license_on_signup?.type || '', options: [['', 'geen'], ...TYPES.map(t => [t.id, t.name])] }], ['days', 'dagen (leeg = standaard)', { type: 'number', value: st.free_license_on_signup?.days || '' }]], 'Opslaan', (v) => api('PUT', '/admin/settings/free_license_on_signup', { type: v.type || null, days: v.days || null }).then(() => 'Opgeslagen.'))),
      card('Bètafuncties', form([['flags', 'functies (komma-gescheiden namen die aan staan)', { value: Object.entries(st.beta_features || {}).filter(([, x]) => x).map(([k]) => k).join(', ') }]], 'Opslaan', (v) => api('PUT', '/admin/settings/beta_features', Object.fromEntries(v.flags.split(',').map(x => x.trim()).filter(Boolean).map(k => [k, true]))).then(() => 'Opgeslagen.'))),
      card('Aankondiging', form([['message', 'tekst', { required: true }], ['level', 'soort', { type: 'select', options: [['info', 'info'], ['warning', 'waarschuwing'], ['maintenance', 'onderhoud']] }], ['endsAt', 'eindigt op', { type: 'datetime-local' }]], 'Plaatsen', (v) => api('POST', '/admin/announcements', { ...v, endsAt: v.endsAt || null }).then(() => 'Geplaatst.')))));
    const an = await api('GET', '/admin/announcements'); m.append(card('Aankondigingen', table(an.announcements, [['tekst', a => a.message], ['soort', a => a.level], ['van', a => dt(a.starts_at)], ['tot', a => dt(a.ends_at)], ['', a => (!a.ends_at || new Date(a.ends_at) > new Date()) ? act('Beëindigen', () => api('DELETE', '/admin/announcements/' + a.id)) : '']])));
    const nw = await api('GET', '/admin/news'); m.append(card('Nieuws', form([['slug', 'slug (bv. versie-9-4)', { required: true, pattern: '[a-z0-9-]{2,80}' }], ['lang', 'taal', { type: 'select', options: [['nl', 'NL'], ['en', 'EN'], ['fr', 'FR'], ['de', 'DE']] }], ['title', 'titel', { required: true }], ['body', 'tekst (lege regel = nieuwe alinea)', { type: 'textarea' }], ['published', 'publiceren', { type: 'checkbox' }]], 'Opslaan', (v) => api('POST', '/admin/news', v).then(() => 'Opgeslagen.')),
      table(nw.news, [['slug', n => n.slug], ['taal', n => n.lang], ['titel', n => n.title], ['gepubliceerd', n => dt(n.published_at)], ['', n => act('Verwijderen', () => confirm('Verwijderen?') && api('DELETE', '/admin/news/' + n.id), 'btn small danger')]])));
    const vs = await api('GET', '/admin/versions'); m.append(card('Versies en updates', form([['version', 'versie (bv. 9.4)', { required: true }], ['channel', 'kanaal', { type: 'select', options: [['stable', 'stabiel'], ['beta', 'bèta']] }], ['notes', 'notities', { type: 'textarea' }], ['published', 'gepubliceerd', { type: 'checkbox' }]], 'Opslaan', (v) => api('POST', '/admin/versions', v).then(() => 'Opgeslagen.')),
      table(vs.versions, [['versie', x => x.version], ['kanaal', x => x.channel], ['gepubliceerd', x => dt(x.published_at)]])));
    const ct = await api('GET', '/admin/content'); const flags = new Map(ct.flags.map(f => [f.kind + ':' + f.id, f]));
    const flagRow = (kind, id, label) => { const f = flags.get(kind + ':' + id); return h('tr', {}, h('td', {}, label), h('td', {}, f ? (f.enabled ? (f.entitlement ? 'vereist ' + f.entitlement : 'aan') : 'UIT') : 'standaard'),
      h('td', {}, act(f && !f.enabled ? 'Aanzetten' : 'Uitzetten', () => api('PUT', `/admin/content/${kind}/${id}`, { enabled: !!(f && !f.enabled), entitlement: f?.entitlement || null })), ' ', act('Extra recht…', async () => { const e = prompt('Extra vereist recht (bv. premium), leeg = geen', f?.entitlement || ''); if (e !== null) await api('PUT', `/admin/content/${kind}/${id}`, { enabled: f ? f.enabled : true, entitlement: e || null }); }))); };
    m.append(card(`Inhoud: ${ct.routes.length} routes, ${ct.trains.length} treinen, ${ct.packs.length} landenpakketten`, h('p', { class: 'small' }, 'Uitzetten blokkeert de bestanden op de server voor iedereen; een extra recht maakt ze bv. alleen voor Premium beschikbaar.'),
      h('details', {}, h('summary', {}, 'Landenpakketten'), h('table', {}, ...ct.packs.map(p => flagRow('pack', p, p)))), h('details', {}, h('summary', {}, 'Routes'), h('table', {}, ...ct.routes.map(r => flagRow('route', r.id, `${r.name || r.id} (${r.country})`)))), h('details', {}, h('summary', {}, 'Treinen'), h('table', {}, ...ct.trains.map(t => flagRow('train', t, t))))));
  }],
  support: ['Support', async (m) => {
    const sel = h('select', {}, ...[['', 'alle'], ['open', 'open'], ['pending', 'in behandeling'], ['answered', 'beantwoord'], ['closed', 'gesloten']].map(([v, l]) => h('option', { value: v }, l))); const res = h('div');
    const load = async () => { const d = await api('GET', '/admin/tickets?status=' + sel.value); res.replaceChildren(...d.tickets.map(t => { const det = h('details', {}, h('summary', {}, `#${t.id} [${t.kind}] ${t.subject} – ${t.status} – ${t.username || '?'} (${dt(t.updated_at)})`));
      det.addEventListener('toggle', async () => { if (!det.open || det.dataset.l) return; det.dataset.l = 1; const x = await api('GET', '/admin/tickets/' + t.id); det.append(h('pre', { class: 'small' }, JSON.stringify(x.ticket.meta)));
        for (const mm of x.messages) det.append(h('div', { class: 'msg ' + (mm.staff ? 'ok' : '') }, h('small', {}, `${mm.username || '?'}${mm.staff ? ' (support)' : ''} · ${dt(mm.created_at)}`), h('div', { style: 'white-space:pre-wrap' }, mm.body)));
        det.append(form([['body', 'antwoord', { type: 'textarea' }]], 'Antwoorden', (v) => api('POST', `/admin/tickets/${t.id}/reply`, v).then(() => 'Verstuurd.')), h('div', { class: 'cta' }, ...['open', 'pending', 'closed'].map(s => act('→ ' + s, () => api('PATCH', '/admin/tickets/' + t.id, { status: s }))))); });
      return det; })); };
    sel.addEventListener('change', load); m.append(card('Tickets, fouten, feedback en meldingen', sel, res)); await load();
  }],
  downloads: ['Downloads', async (m) => {
    // 9.5 Download Center: installers uploaden (hervatbaar), publiceren/intrekken, statistiek, schijfruimte en limieten
    const d = await api('GET', '/admin/downloads'); const owner = ME?.user?.role === 'owner'; const PL = { 'windows-x64': 'Windows x64 (.exe)', 'linux-appimage': 'Linux AppImage', 'linux-deb': 'Linux DEB', 'zip-full': 'Volledige ZIP' };
    const gb = (b) => (b / 1e9).toFixed(2) + ' GB';
    m.append(h('div', { class: 'grid2' },
      card('Opslag', d.disk ? h('div', {}, h('p', {}, `${d.disk.path}: ${d.disk.freeGB} GB vrij van ${d.disk.totalGB} GB · installers ${d.disk.usedByDownloadsGB} GB`), bar(d.disk.totalGB - d.disk.freeGB, d.disk.totalGB)) : msg('Downloadmap niet gevonden.'),
        d.writable ? null : msg('De downloadmap is niet beschrijfbaar voor de API. Voer de update uit (zet de rechten van /srv/railworld/downloads).'),
        h('p', { class: 'small' }, d.active.mode === 'nginx' ? 'Downloads worden door nginx geserveerd (hervatbaar). Harde limieten in nginx: 3 gelijktijdige downloads per IP, 40 in totaal; bandbreedte per download volgens de instelling hieronder.' : `Downloads via de API: nu ${d.active.total} actief.`)),
      card('Limieten', form([['perDownloadKBs', 'Bandbreedte per download (KiB/s, 0 = onbeperkt)', { type: 'number', min: 0, value: d.settings.perDownloadKBs }], ['maxConcurrent', 'Max. gelijktijdige downloads (API-modus)', { type: 'number', min: 1, value: d.settings.maxConcurrent }],
        ['perUserConcurrent', 'Max. per account', { type: 'number', min: 1, max: 10, value: d.settings.perUserConcurrent }], ['linkMinutes', 'Geldigheid link (minuten)', { type: 'number', min: 2, max: 60, value: d.settings.linkMinutes }], ['minFreeGB', 'Minimale vrije schijfruimte na upload (GB)', { type: 'number', min: 1, value: d.settings.minFreeGB }]],
        'Opslaan', async (v) => { for (const k in v) v[k] = Number(v[k]); await api('PUT', '/admin/downloads/settings', v); return 'Opgeslagen.'; }))));
    // upload
    const prog = h('div'), out = h('div'); const fileIn = h('input', { type: 'file', accept: '.exe,.AppImage,.deb,.zip' });
    const f = form([['version', 'Versie (bv. 9.5)', { required: true, pattern: '[0-9.]+(-[A-Za-z0-9.]+)?' }], ['platform', 'Platform', { type: 'select', value: 'windows-x64', options: Object.entries(PL) }], ['channel', 'Kanaal', { type: 'select', value: 'stable', options: [['stable', 'stabiel'], ['beta', 'bèta (alleen bètatesters)']] }],
      ['sha256', 'SHA-256 uit SHA256SUMS van de build (aanbevolen; de server controleert)', { pattern: '[0-9a-fA-F]{64}' }], ['codeSigned', 'Dit bestand is met een echt codesigning-certificaat ondertekend', { type: 'checkbox' }],
      ['nl', 'Wijzigingen (NL)', { type: 'textarea' }], ['en', 'Changes (EN)', { type: 'textarea' }], ['fr', 'Modifications (FR)', { type: 'textarea' }], ['de', 'Änderungen (DE)', { type: 'textarea' }]], 'Uploaden als concept', async (v) => {
      const file = fileIn.files[0]; if (!file) throw new Error('Kies eerst een bestand.');
      const key = 'rw.upload.' + file.name + ':' + file.size; let id = null, off = 0; try { id = localStorage.getItem(key); } catch { }
      if (id) { try { const u = await api('GET', '/admin/uploads/' + id); if (u.status === 'open' && u.size === file.size) off = u.offset; else id = null; } catch { id = null; } }
      if (!id) { const u = await api('POST', '/admin/uploads', { file: file.name, size: file.size }); id = u.id; off = 0; try { localStorage.setItem(key, id); } catch { } }
      const CH = 16 * 1024 * 1024; let fails = 0; const t0 = Date.now(), off0 = off;
      while (off < file.size) {
        try { const r = await fetch('/api/admin/uploads/' + id, { method: 'PUT', credentials: 'same-origin', headers: { 'Upload-Offset': String(off), 'X-CSRF-Token': CSRF, 'Content-Type': 'application/octet-stream' }, body: file.slice(off, off + CH) });
          const j = await r.json().catch(() => ({})); if (r.status === 409 && j.offset != null) { off = j.offset; continue; } if (!r.ok) throw new Error(j.message || 'fout ' + r.status); off = j.offset; fails = 0; }
        catch (e) { if (++fails > 8) throw new Error('Upload onderbroken (' + e.message + '). Kies hetzelfde bestand opnieuw om te hervatten.'); await new Promise(r => setTimeout(r, Math.min(30000, 1000 * 2 ** fails))); }
        const sp = (off - off0) / Math.max(1, (Date.now() - t0) / 1000); prog.replaceChildren(h('p', { class: 'small' }, `${gb(off)} / ${gb(file.size)} · ${(sp / 1e6).toFixed(1)} MB/s`), bar(off, file.size)); }
      prog.replaceChildren(h('p', { class: 'small' }, 'Controlesom berekenen op de server…'));
      const r = await api('POST', `/admin/uploads/${id}/complete`, { version: v.version, platform: v.platform, channel: v.channel, sha256: v.sha256 || undefined, codeSigned: v.codeSigned, notes: { nl: v.nl, en: v.en, fr: v.fr, de: v.de } });
      try { localStorage.removeItem(key); } catch { } prog.replaceChildren(); await show('downloads'); return `Concept ${r.release.version} aangemaakt (SHA-256 ${r.release.sha256}). Publiceer het hieronder.`; });
    f.prepend(h('label', {}, 'Installatiebestand', fileIn));
    m.append(card('Nieuwe versie uploaden', h('p', { class: 'small' }, 'Grote bestanden worden in stukken van 16 MB verstuurd; bij een onderbreking kies je hetzelfde bestand opnieuw en gaat de upload verder waar hij stopte. De server berekent zelf grootte en SHA-256 en controleert het bestandstype.'), f, prog, out));
    if (d.uploads.length) m.append(card('Onvoltooide uploads', table(d.uploads, [['bestand', u => u.file], ['ontvangen', u => `${gb(u.received_bytes)} / ${gb(u.size_bytes)}`], ['laatst', u => dt(u.updated_at)], ['', u => act('Afbreken', () => confirm('Upload afbreken en deel verwijderen?') && api('DELETE', '/admin/uploads/' + u.id))]])));
    const st = { draft: 'concept', published: 'gepubliceerd', revoked: 'ingetrokken' };
    m.append(card('Versies', d.releases.length ? table(d.releases, [['versie', x => h('span', {}, x.version, x.channel === 'beta' ? h('small', {}, ' bèta') : '')], ['platform', x => PL[x.platform] || x.platform], ['bestand', x => h('span', {}, x.file, x.present ? '' : h('small', { style: 'color:var(--err)' }, ' ontbreekt!'))],
      ['grootte', x => gb(x.size)], ['SHA-256', x => h('code', { title: x.sha256 }, x.sha256.slice(0, 12) + '…')], ['ondertekend', x => x.codeSigned ? 'ja' : 'nee'], ['status', x => h('span', { class: 'pill' }, st[x.status] || x.status)], ['downloads', x => `${x.downloadsTotal} (${x.downloads7d} in 7 d)`],
      ['', x => h('span', {}, x.status !== 'published' ? act('Publiceren', () => confirm(`${x.version} (${PL[x.platform]}) publiceren? Spelers met een downloadlicentie kunnen het dan downloaden.`) && api('POST', `/admin/releases/${x.id}/publish`, {})) : act('Intrekken', async () => { const reason = prompt('Reden van intrekken (bestaande links werken meteen niet meer):'); if (reason) await api('POST', `/admin/releases/${x.id}/revoke`, { reason }); }, 'btn small danger'),
        ' ', owner && x.status !== 'published' ? act('Verwijderen', async () => { const c = prompt(`Bestand definitief verwijderen? Typ de bestandsnaam ${x.file}:`); if (c) await api('DELETE', `/admin/releases/${x.id}`, { confirm: c }); }, 'btn small danger') : '')]]) : h('p', {}, 'Nog geen versies. Upload hierboven een installatiebestand uit de GitHub Build Factory.')));
    if (d.perDay.length) { const mx = Math.max(...d.perDay.map(x => x.n)); m.append(card('Downloads per dag (30 dagen)', table(d.perDay, [['dag', x => x.day], ['aantal', x => String(x.n)], ['', x => bar(x.n, mx)]]))); }
  }],
  store: ['Winkel', async (m) => {
    const owner = ME.user.role === 'owner', admin = owner || ME.user.role === 'admin';
    const d = await api('GET', '/admin/store');
    const MODE = { closed: ['Gesloten', 'bad'], test: ['Testmodus (alleen beheerders kunnen bestellen)', 'warn'], live: ['Echte verkoop', 'ok'] };
    const MISS = { payments_allow_live: 'PAYMENTS_ALLOW_LIVE staat niet in /srv/railworld/.env (eigenaarsbevestiging dat alle commerciële licenties zijn nagekeken)', bank: 'bankgegevens ontbreken', seller: 'verkopergegevens onvolledig (naam, adres, e-mail, ondernemingsnummer, btw-vermelding)', checklist: 'commerciële checklist niet volledig afgevinkt: ' + d.openItems.join(', ') };
    const eur = (c, cur = 'EUR') => (c / 100).toLocaleString('nl-BE', { style: 'currency', currency: cur });
    const cents = (v) => { const n = Math.round(parseFloat(String(v).replace(/\s/g, '').replace(',', '.')) * 100); return Number.isFinite(n) ? n : NaN; };
    const code = ['code', '2FA-code (verplicht, verse code uit je authenticator-app)', { inputmode: 'numeric', autocomplete: 'one-time-code', required: true, pattern: '[0-9]{6}' }];
    const [mo, cl] = MODE[d.mode];
    m.append(card('Status van de winkel', h('p', {}, h('span', { class: 'pill ' + cl }, mo), ' ', h('small', {}, `e-mail: ${d.mail}`)),
      d.missing.length ? h('div', {}, h('p', {}, 'Nog nodig voor echte verkoop:'), h('ul', {}, ...d.missing.map(x => h('li', {}, MISS[x] || x)))) : h('p', {}, msg('Alle voorwaarden voor echte verkoop zijn vervuld.', 'ok')),
      d.blocked.length ? h('p', { class: 'small' }, 'Uitgeschakeld voor commercieel gebruik: ' + d.blocked.join(', ')) : null,
      owner ? form([['mode', 'openen als', { type: 'select', value: 'test', options: [['test', 'testmodus (alleen beheerders, niets betalen)'], ['live', 'echte verkoop']] }], code], 'Winkel openen', async (v) => { await api('POST', '/admin/store/open', v); await show('store'); }) : h('p', { class: 'small' }, 'Alleen de eigenaar kan de winkel openen.'),
      d.mode !== 'closed' && admin ? h('p', {}, act('Winkel sluiten', () => confirm('Winkel sluiten? Openstaande bestellingen blijven bevestigbaar.') && api('POST', '/admin/store/close', {}), 'btn small danger')) : null));

    // ---- openstaande bestellingen: betaling bevestigen
    const open = (await api('GET', '/admin/store/orders?status=awaiting_payment')).orders;
    m.append(card(`Openstaande bestellingen (${open.length})`, h('p', { class: 'small' }, 'Bevestig pas als het bedrag effectief op de bankrekening staat. Een betalingsbewijs of screenshot van de klant is geen bevestigde betaling. Bedrag en mededeling moeten overeenkomen.'),
      ...open.map(o => h('details', {}, h('summary', {}, `${o.order_no} · ${eur(o.amount_cents, o.currency)} · ${o.reference} · ${o.email || '–'} · ${dt(o.created_at)}${o.test_mode ? ' · TEST' : ''}`),
        h('p', {}, `${o.product_snapshot?.name || o.product_id} · account ${o.username || '–'} (${o.email || '–'})`),
        admin ? form([['amount', `ontvangen bedrag in euro (verwacht ${eur(o.amount_cents, o.currency)})`, { required: true, inputmode: 'decimal' }], ['reference', `mededeling op het rekeninguittreksel (verwacht ${o.reference})`, { autocomplete: 'off' }], ['bankDate', 'datum op het rekeninguittreksel', { type: 'date' }], ['payerName', 'naam van de betaler'], ['refOverride', 'mededeling ontbreekt of wijkt af, maar ik heb de betaling handmatig gekoppeld', { type: 'checkbox' }], ['note', 'toelichting (verplicht bij handmatig koppelen)']], 'Betaling bevestigen en licentie activeren',
          async (v) => { const amountCents = cents(v.amount); if (!confirm(`Bevestig je dat ${eur(amountCents)} voor ${o.order_no} op de rekening is ontvangen? De licentie wordt meteen geactiveerd.`)) return 'Niet bevestigd.';
            const r = await api('POST', `/admin/store/orders/${o.id}/confirm`, { ...v, amountCents, bankDate: v.bankDate || null }); setTimeout(() => show('store'), 1500);
            return `OK – status ${r.status}, bevestiging ${r.confirmationNo}${r.mailed ? ', e-mail verstuurd' : ', geen e-mail verstuurd'}${r.license ? '' : ' – LET OP: account inactief, licentie niet geactiveerd'}`; }) : null,
        admin ? h('p', {}, act('Annuleren', async () => { const r = prompt('Reden van annulering'); if (r !== null) await api('POST', `/admin/store/orders/${o.id}/cancel`, { reason: r }); }, 'btn small danger')) : null))));

    // ---- alle bestellingen
    const ST = { awaiting_payment: 'Wacht op betaling', payment_received: 'Betaling ontvangen', license_active: 'Licentie geactiveerd', cancelled: 'Geannuleerd', refunded: 'Terugbetaald', paid: 'Betaald (9.4)', pending: 'In behandeling', created: 'Aangemaakt', failed: 'Mislukt', canceled: 'Geannuleerd', expired: 'Verlopen' };
    const sel = h('select', {}, h('option', { value: '' }, 'alle statussen'), ...Object.entries(ST).slice(0, 5).map(([k, l]) => h('option', { value: k }, l))); const q = h('input', { placeholder: 'zoek bestelnummer, mededeling of e-mail' }); const res = h('div');
    const load = async () => { const r = await api('GET', `/admin/store/orders?status=${sel.value}&q=${encodeURIComponent(q.value)}`);
      res.replaceChildren(table(r.orders, [['nr.', x => x.order_no || '–'], ['datum', x => dt(x.created_at)], ['account', x => x.email || '–'], ['editie', x => x.product_snapshot?.name || x.product_id], ['bedrag', x => eur(x.amount_cents, x.currency)], ['mededeling', x => x.reference || '–'], ['pdf', x => x.order_no ? h('a', { href: `/api/admin/store/orders/${x.id}/confirmation.pdf` }, 'PDF') : ''],
        ['status', x => h('span', { class: 'pill ' + (x.status === 'license_active' ? 'ok' : x.status === 'awaiting_payment' || x.status === 'payment_received' ? 'warn' : 'bad') }, (ST[x.status] || x.status) + (x.test_mode ? ' (test)' : ''))],
        ['betaling', x => x.payment ? `${eur(x.payment.amount_cents)} ${x.payment.bank_date ? dt(x.payment.bank_date) : ''} ${x.payment.ref_override ? '(handmatig)' : ''}` : x.confirmation_no || ''],
        ['', x => !admin ? '' : x.status === 'payment_received' ? act('Licentie activeren', () => api('POST', `/admin/store/orders/${x.id}/activate`, {})) : x.status === 'cancelled' && x.provider === 'bank_transfer' ? act('Heropenen', () => api('POST', `/admin/store/orders/${x.id}/reopen`, {}))
          : (x.status === 'license_active' || x.status === 'payment_received') && x.provider === 'bank_transfer' ? act('Terugbetaling registreren', async () => { const a = prompt(`Teruggestort bedrag in euro (max. ${eur(x.amount_cents)}). Stort eerst zelf terug via je bank; dit trekt de licentie in.`, (x.amount_cents / 100).toFixed(2)); if (a === null) return; const n = prompt('Notitie (bv. datum en reden)') || ''; if (prompt('Typ REFUND ter bevestiging') !== 'REFUND') return; await api('POST', `/admin/store/orders/${x.id}/refund`, { amountCents: cents(a), note: n, confirm: 'REFUND' }); }, 'btn small danger') : '']])); };
    sel.addEventListener('change', load); q.addEventListener('change', load);
    m.append(card('Alle bestellingen', h('div', { class: 'cta' }, sel, q, admin ? h('a', { class: 'btn small', href: '/api/admin/store/orders.csv', download: true }, 'Exporteren (CSV)') : null), res)); await load();
    // 9.7 Store 4.0: journaal voor de boekhouding (betalingen +, terugbetalingen −; geen btw-berekening)
    if (admin) { const f = h('input', { type: 'date' }), t = h('input', { type: 'date' }), tm = h('input', { type: 'checkbox' });
      const go = () => { const p = new URLSearchParams(); if (f.value) p.set('from', f.value); if (t.value) p.set('to', t.value); if (tm.checked) p.set('test', '1'); location.href = '/api/admin/store/journal.csv?' + p; };
      m.append(card('Boekhoudexport (voorbereiding)', h('p', { class: 'small' }, 'Eén regel per geregistreerde betaling (+) of terugbetaling (−), met boekdatum, bestelnummer, gestructureerde mededeling en de ingestelde btw-vermelding. Er wordt geen btw berekend: laat de btw-behandeling door je boekhouder bepalen.'),
        h('div', { class: 'cta' }, h('label', {}, 'van ', f), h('label', {}, 'tot ', t), h('label', {}, tm, ' testbestellingen'), h('button', { class: 'btn small', onclick: go }, 'Journaal downloaden (CSV)')))); }

    // ---- omzet
    const rv = await api('GET', '/admin/store/revenue'), rt = await api('GET', '/admin/store/revenue?test=1');
    const rev = (r) => h('div', {}, h('p', {}, `ontvangen ${eur(r.total.received)} · terugbetaald ${eur(r.total.refunded)} · netto ${eur(r.total.net)} · openstaand ${r.open.n} (${eur(r.open.cents)})`),
      table(r.months, [['maand', x => x.month], ['bestellingen', x => x.orders], ['ontvangen', x => eur(x.received)], ['terugbetaald', x => eur(x.refunded)]]), table(r.products, [['editie', x => x.product_id], ['bestellingen', x => x.orders], ['ontvangen', x => eur(x.received)]]));
    m.append(h('div', { class: 'grid2' }, card('Omzet (echte bestellingen)', rev(rv), h('p', { class: 'small' }, rv.note)), card('Testbestellingen', rev(rt))));

    // ---- producten
    const p = await api('GET', '/admin/products');
    m.append(card('Edities (producten)', h('p', { class: 'small' }, 'Toegangsrechten komen van het licentietype (tabblad Licenties → Licentietypes). Een prijswijziging geldt niet voor al geplaatste bestellingen.'),
      ...p.products.map(x => h('details', {}, h('summary', {}, `${x.name} – ${eur(x.price_cents, x.currency)} – ${x.license_type_id}${x.active ? '' : ' (inactief)'}`),
        form([['name', 'naam', { value: x.name }], ['priceEur', 'prijs in euro (incl. btw)', { value: (x.price_cents / 100).toFixed(2), inputmode: 'decimal' }], ['licenseTypeId', 'licentietype (toegangsrechten)', { type: 'select', value: x.license_type_id, options: TYPES.map(t => [t.id, `${t.name} – ${t.entitlements.join(', ')}`]) }],
          ['days', 'looptijd in dagen (leeg = permanent)', { type: 'number', value: x.days ?? '' }], ['description', 'omschrijving', { type: 'textarea', value: x.description }], ['features', 'kenmerken (één per regel)', { type: 'textarea', value: (x.features || []).join('\n') }],
          ['sort', 'volgorde', { type: 'number', value: x.sort ?? 100 }], ['highlight', 'uitgelicht', { type: 'checkbox', checked: x.highlight }], ['active', 'te koop', { type: 'checkbox', checked: x.active }]], 'Opslaan',
          (v) => api('PUT', '/admin/products/' + x.id, { ...v, priceCents: cents(v.priceEur), days: v.days || null, sort: +v.sort }).then(() => 'Opgeslagen.'))))));

    if (!owner) return m.append(msg('Bankgegevens, verkopergegevens, checklist en databronnen kan alleen de eigenaar wijzigen.', 'ok'));
    // ---- bankgegevens (alleen eigenaar, verse 2FA-code)
    const b = d.bank || {};
    m.append(h('div', { class: 'grid2' },
      card('Bankgegevens', b.iban ? h('p', {}, `${b.beneficiary} · ${b.iban.replace(/(.{4})/g, '$1 ').trim()}${b.bic ? ' · ' + b.bic : ''}`, h('br'), h('small', {}, `gewijzigd ${dt(b.updatedAt)}`)) : msg('Nog geen bankgegevens. Zonder bankgegevens blijft de winkel gesloten.'),
        h('p', { class: 'small' }, 'Wijzigingen worden gelogd en alle eigenaars krijgen een e-mail. Nieuwe gegevens gelden alleen voor nieuwe bestellingen.'),
        form([['beneficiary', 'begunstigde (naam rekeninghouder)', { value: b.beneficiary || '', required: true }], ['iban', 'IBAN', { value: b.iban || '', required: true, autocomplete: 'off' }], ['bic', 'BIC (optioneel)', { value: b.bic || '' }], ['bankName', 'bank (optioneel)', { value: b.bankName || '' }], code], 'Bankgegevens opslaan',
          async (v) => { await api('PUT', '/admin/store/bank', v); setTimeout(() => show('store'), 1200); return 'Opgeslagen.'; })),
      card('Verkopergegevens', form([['name', 'naam / handelsnaam', { value: d.seller.name || '' }], ['address', 'adres', { value: d.seller.address || '' }], ['country', 'land (BE, NL …)', { value: d.seller.country || '' }], ['email', 'contact-e-mail', { type: 'email', value: d.seller.email || '' }],
        ['companyNo', 'ondernemingsnummer', { value: d.seller.companyNo || '' }], ['vatNo', 'btw-nummer (optioneel)', { value: d.seller.vatNo || '' }], ['vatNote', 'btw-vermelding bij de prijzen (bv. "incl. 21 % btw" of "vrijgesteld – kleine onderneming")', { value: d.seller.vatNote || '' }],
        ['payWithinDays', 'betaaltermijn in dagen', { type: 'number', value: d.seller.payWithinDays || 14 }], ['termsUrl', 'link naar de verkoopvoorwaarden', { value: d.seller.termsUrl || '' }], ['extraInstructions', 'extra betaalinstructies (optioneel)', { type: 'textarea', value: d.seller.extraInstructions || '' }]], 'Opslaan',
        async (v) => { const r = await api('PUT', '/admin/store/seller', v); return r.complete ? 'Opgeslagen.' : 'Opgeslagen (nog onvolledig voor echte verkoop).'; }))));
    // ---- 9.5 Store 3.0: herinneringen en automatisch annuleren (de termijn zelf staat bij de verkopergegevens)
    try { const tm = (await api('GET', '/admin/store/terms')).terms;
      m.append(card('Betaaltermijn: herinneringen en annuleren', h('p', { class: 'small' }, `Openstaande overschrijvingen krijgen een herinnering (HTML + tekst, in de taal van de speler) en worden na de betaaltermijn (${d.seller.payWithinDays || 14} dagen, zie verkopergegevens) + de extra dagen automatisch geannuleerd. Er wordt nooit automatisch iets op "betaald" gezet; een geannuleerde bestelling kun je heropenen. De controle loopt elk uur.`),
        form([['reminderDays', 'herinneringen na … dagen (komma-gescheiden, max. 3)', { value: tm.reminderDays.join(', ') }], ['autoCancel', 'onbetaalde bestellingen automatisch annuleren', { type: 'checkbox', checked: !!tm.autoCancel }], ['graceDays', 'extra dagen na de betaaltermijn', { type: 'number', value: tm.graceDays }]], 'Opslaan',
          async (v) => { await api('PUT', '/admin/store/terms', { reminderDays: String(v.reminderDays || '').split(/[ ,;]+/).filter(Boolean).map(Number), autoCancel: !!v.autoCancel, graceDays: Number(v.graceDays) }); return 'Opgeslagen.'; }),
        h('button', { class: 'ghost', onclick: async (e) => { const r = await api('POST', '/admin/store/sweep', {}); e.target.textContent = `Nu gecontroleerd: ${r.reminded} herinnering(en), ${r.cancelled} geannuleerd`; } }, 'Nu controleren'))); } catch (e) { /* oudere server */ }
    // ---- commerciële checklist
    const groups = [...new Set(d.checklist.map(i => i.group))];
    const fields = d.checklist.flatMap(i => [[`done_${i.id}`, i.label, { type: 'checkbox', checked: !!i.state?.done }], [`note_${i.id}`, 'notitie / bewijs (waar vastgelegd)', { value: i.state?.note || '' }]]);
    m.append(card('Commerciële checklist (vóór echte verkoop)', h('p', { class: 'small' }, `Rubrieken: ${groups.join(' · ')}. Zie docs/STORE-941.md. Afvinken is jouw verklaring; de server controleert alleen dat alles is afgevinkt.`),
      form(fields, 'Checklist opslaan', (v) => api('PUT', '/admin/store/checklist', { items: Object.fromEntries(d.checklist.map(i => [i.id, { done: !!v['done_' + i.id], note: v['note_' + i.id] || '' }])) }).then(r => r.open.length ? 'Opgeslagen; nog open: ' + r.open.join(', ') : 'Opgeslagen; alles afgevinkt.'))));
    // ---- databronnen
    m.append(card('Databronnen en commercieel gebruik', h('p', { class: 'small' }, 'Bij echte verkoop schakelt de server elke live bron zonder commerciële toestemming uit. Vink een bron alleen aan als je schriftelijke toestemming of een betaald abonnement hebt.'),
      table(d.sources, [['bron', x => `${x.name || x.id}`], ['licentie', x => x.license || ''], ['standaard', x => x.autoOk ? 'commercieel toegestaan' : 'geen toestemming'], ['toestemming', x => x.granted ? `✓ ${x.granted.note} (${dt(x.granted.at)})` : '–'],
        ['', x => x.autoOk ? '' : x.granted ? act('Intrekken', () => api('PUT', '/admin/store/sources', { sources: { [x.id]: { granted: false } } }), 'btn small danger') : act('Toestemming vastleggen…', async () => { const n = prompt(`Toestemming voor ${x.id}: wie, wanneer, waar vastgelegd?`); if (n) await api('PUT', '/admin/store/sources', { sources: { [x.id]: { granted: true, note: n } } }); })]])));
  }],
  payments: ['Betalingen/korting', async (m) => {
    const [o, dc] = await Promise.all([api('GET', '/admin/orders'), api('GET', '/admin/discounts')]);
    m.append(msg('Bestellingen via bankoverschrijving, producten en bankgegevens staan in het tabblad Winkel. Hieronder: alle bestellingen (ook oude 9.4-testbetalingen) en kortingscodes.', 'ok'));
    m.append(card('Bestellingen', table(o.orders, [['datum', x => dt(x.created_at)], ['account', x => x.email || '–'], ['product', x => x.product_id], ['bedrag', x => (x.amount_cents / 100).toFixed(2) + ' ' + x.currency], ['provider', x => x.provider + (x.test_mode ? ' (test)' : '')], ['status', x => x.status],
      ['', x => x.status === 'pending' && x.provider === 'test' ? h('span', {}, act('Test: betaald', () => api('POST', `/payments/test/${x.id}/complete`, { outcome: 'paid' })), ' ', act('Test: mislukt', () => api('POST', `/payments/test/${x.id}/complete`, { outcome: 'failed' }))) : x.status === 'paid' ? act('Terugbetalen', () => confirm('Terugbetalen en licentie intrekken?') && api('POST', `/admin/orders/${x.id}/refund`, {}), 'btn small danger') : '']])));
    m.append(card('Kortingscodes', table(dc.discounts, [['code', x => x.code], ['korting', x => x.percent ? x.percent + ' %' : (x.amount_cents / 100).toFixed(2) + ' €'], ['gebruik', x => `${x.uses}/${x.max_uses ?? '∞'}`], ['vervalt', x => dt(x.expires_at)], ['actief', x => x.active ? '✓' : '–']]),
      form([['code', 'code', { required: true }], ['percent', 'percentage', { type: 'number', min: 1, max: 100 }], ['amountCents', 'of vast bedrag (cent)', { type: 'number' }], ['maxUses', 'max. gebruik', { type: 'number' }], ['expiresAt', 'vervalt op', { type: 'date' }], ['active', 'actief', { type: 'checkbox', checked: true }]], 'Opslaan', (v) => api('PUT', '/admin/discounts/' + encodeURIComponent(v.code), v).then(() => 'Opgeslagen.'))));
  }],
  server: ['Server', async (m) => {
    const d = await api('GET', '/admin/server');
    // 9.7 Control Center 4.0: storingsmeldingen, multiplayerstatus, softwareversies
    const [al, mp, sw] = await Promise.all([api('GET', '/admin/alerts'), api('GET', '/admin/multiplayer').catch(e => ({ error: e.message })), api('GET', '/admin/software')]);
    m.append(card(`Meldingen (${al.open.length} open)`, al.open.length ? table(al.open, [['niveau', x => h('span', { class: 'pill ' + (x.level === 'error' ? 'bad' : 'warn') }, x.level === 'error' ? 'fout' : 'let op')], ['melding', x => x.message], ['sinds', x => dt(x.first_at)], ['gemaild', x => x.notified_at ? dt(x.notified_at) : '–'], ['', x => x.acked_at ? `gezien door ${x.acked_by || '?'}` : act('Gezien', () => api('POST', '/admin/alerts/ack', { key: x.key }))]]) : msg('Geen open storingen.', 'ok'),
      h('p', { class: 'small' }, `Drempels: schijf ≥ ${al.thresholds.diskPct} % of < ${al.thresholds.diskFreeGB} GB vrij · back-up ouder dan ${al.thresholds.backupMaxH} u · mislukte e-mails. Gecontroleerde URL's: ${al.urls.join(', ') || 'geen (HEALTH_URLS / MP_STATUS_URL)'}. Nieuwe storingen worden één keer gemaild aan beheerders met bevestigd e-mailadres.`),
      h('div', { class: 'cta' }, act('Nu controleren', () => api('POST', '/admin/alerts/check', {}))),
      al.recent.length ? h('details', {}, h('summary', {}, 'Recent opgelost'), table(al.recent, [['melding', x => x.message], ['van', x => dt(x.first_at)], ['opgelost', x => dt(x.resolved_at)]])) : null));
    m.append(h('div', { class: 'grid2' },
      card('Multiplayer (alpha)', mp.error ? msg(mp.error, 'err') : !mp.configured ? h('p', { class: 'small' }, 'Niet ingesteld (MP_STATUS_URL leeg). De multiplayerserver draait alleen lokaal/in de sandbox.') :
        h('div', {}, h('p', {}, h('span', { class: 'pill ' + (mp.ok ? 'ok' : 'bad') }, mp.ok ? 'bereikbaar' : (mp.error || 'HTTP ' + mp.status)), ` ${mp.ms} ms · ${mp.stats.version || ''}`),
          mp.ok ? h('p', {}, `sessies ${mp.stats.sessions} (${mp.stats.running} actief) · spelers online ${mp.stats.players} · verbindingen ${mp.stats.connections} · geweigerd ${mp.stats.rejected ?? 0} · geheugen ${mp.stats.rssMB ?? '?'} MB · uptime ${Math.round((mp.stats.uptimeS || 0) / 60)} min`) : null)),
      card('Softwareversies', table([['Game', sw.game], ['Platformserver', sw.platform], ['Node.js', sw.node], ['PostgreSQL', sw.postgres], ['Besturingssysteem', sw.os], ['Databasemigraties', sw.migrations.length + ' (laatste ' + (sw.migrations.at(-1)?.name || '–') + ')']].map(([k, v]) => ({ k, v })), [['onderdeel', x => x.k], ['versie', x => String(v0(x.v))]]))));
    m.append(h('div', { class: 'grid2' }, card('Gezondheid', table(d.health, [['dienst', x => x.service || x.url], ['status', x => h('span', { class: 'pill ' + (x.ok ? 'ok' : 'bad') }, x.ok ? 'OK' : (x.error || x.status || 'fout'))], ['ms', x => x.pingMs ?? x.ms ?? '']]), h('p', { class: 'small' }, `e-mail: ${d.mail ? (d.mail.ok ? 'OK (' + d.mail.transport + ')' : 'FOUT ' + (d.mail.error || '')) : '–'}`)),
      card('Containers (via monitor.sh, geen Docker-toegang vanuit de API)', d.status.containers ? table([].concat(d.status.containers), [['dienst', x => x.service || x.Service], ['status', x => x.status || x.Status], ['gezond', x => x.health || x.Health || '']]) : h('p', { class: 'small' }, 'nog geen status (monitor.sh draait elke 5 min)'),
        d.status.storage ? h('p', { class: 'small' }, `database ${d.status.storage.database_mb} MB · releases ${d.status.storage.releases_mb} MB · back-ups ${d.status.storage.backups_mb} MB · vrij ${d.status.storage.free_gb} GB`) : null)));
    m.append(card('Back-ups', d.status.backup ? msg(`laatste automatische back-up: ${d.status.backup.ok ? 'OK' : 'MISLUKT'} – ${d.status.backup.file} (${Math.round(d.status.backup.bytes / 1024)} kB) op ${dt(d.status.backup.at)}`, d.status.backup.ok ? 'ok' : 'err') : msg('nog geen automatische back-up gemeld'),
      d.status.offsite ? h('p', { class: 'small' }, `versleutelde kopie: ${d.status.offsite.target} ${dt(d.status.offsite.at)}`) : h('p', { class: 'small' }, 'geen versleutelde externe kopie ingesteld (scripts/backup-offsite.sh)'), table(d.backups, [['bestand', x => x.file], ['MB', x => x.sizeMB], ['datum', x => dt(x.at)]])));
    m.append(card('Configuratiecontrole (geen geheimen zichtbaar)', table(d.config, [['instelling', x => x.key], ['waarde', x => String(x.value)], ['', x => h('span', { class: 'pill ' + (x.level === 'ok' ? 'ok' : x.level === 'error' ? 'bad' : x.level === 'warn' ? 'warn' : '') }, x.level)]])));
    const logs = h('pre', { style: 'max-height:420px;overflow:auto;font-size:.75rem;background:var(--bg);padding:8px' });
    m.append(card('Logboeken', h('div', { class: 'cta' }, ...d.logs.map(l => h('button', { class: 'btn small', onclick: async () => { const r = await api('GET', `/admin/logs/${l.name}?lines=300`); logs.textContent = r.lines.join('\n'); } }, `${l.name} (${l.sizeKB} kB)`))), logs));
  }],
  // 9.7 Mail 2.0: diagnose, wachtrij met herpogingen, testbericht (alleen naar je eigen adres; nooit naar spelers)
  mail: ['E-mail', async (m) => {
    const d = await api('GET', '/admin/mail'); const v = d.verify || {};
    m.append(card('Verbinding', h('p', {}, `transport: ${d.transport}${d.host ? ` · ${d.host}:${d.port} · ${d.secure ? 'TLS' : 'STARTTLS/geen'}` : ''} · afzender: ${d.from}`),
      v.ok ? msg('Verbinding met de mailserver OK.', 'ok') : msg(`Verbinding mislukt: ${v.diagnosis?.hint || v.error || 'onbekend'}`, 'bad'),
      d.lastError ? msg(`Laatste verzendfout (${dt(d.lastError.at)}): ${d.hints?.[0] || d.lastError.code}`, 'warn') : null,
      h('div', { class: 'cta' }, act('Testbericht naar mijn adres', async () => { const r = await api('POST', '/admin/mail/test', {}); alert(r.ok ? `Verzonden naar ${r.to}` : `Mislukt (${r.error}); staat in de wachtrij.`); }))));
    m.append(card('Laatste 7 dagen', h('p', {}, ['sent', 'retry', 'failed', 'expired'].map(k => `${({ sent: 'verzonden', retry: 'in wachtrij', failed: 'mislukt', expired: 'vervallen' })[k]}: ${d.counts[k] || 0}`).join(' · ')),
      table(d.recent, [['tijd', x => dt(x.created_at)], ['soort', x => x.kind], ['aan', x => x.to_addr], ['status', x => h('span', { class: 'pill ' + (x.status === 'sent' ? 'ok' : x.status === 'retry' ? 'warn' : 'bad') }, x.status)], ['pogingen', x => x.attempts], ['fout', x => x.last_error || ''], ['volgende', x => dt(x.next_at)],
        ['', x => (x.status === 'retry' || x.status === 'failed') ? act('Nu opnieuw', () => api('POST', `/admin/mail/${x.id}/retry`, {})) : '']])));
  }],
  audit: ['Audit', async (m) => { const d = await api('GET', '/admin/audit'); m.append(card('Auditlog (alle beheeracties)', table(d.audit, [['tijd', x => dt(x.at)], ['wie', x => x.username || 'systeem'], ['actie', x => x.action], ['doel', x => `${x.target_type || ''} ${x.target_id || ''}`], ['gegevens', x => JSON.stringify(x.data).slice(0, 120)]]))); }],
};
function licActions(l) { if (l.revoked_at) return act('Herstellen', () => api('POST', `/admin/licenses/${l.id}/restore`, {}));
  return h('span', {}, act('+30 d', () => api('POST', `/admin/licenses/${l.id}/extend`, { days: 30 })), ' ', l.expires_at ? act('Permanent', () => api('POST', `/admin/licenses/${l.id}/permanent`, {})) : '', ' ', act('Upgrade…', async () => { const t = prompt('Nieuw type (' + TYPES.map(x => x.id).join(', ') + ')'); if (t) await api('POST', `/admin/licenses/${l.id}/upgrade`, { typeId: t }); }), ' ', act('Intrekken', async () => { const r = prompt('Reden'); if (r !== null) await api('POST', `/admin/licenses/${l.id}/revoke`, { reason: r }); }, 'btn small danger')); }

let TYPES = []; let ME = null; let current = 'dashboard';
async function show(k) { current = k; for (const b of $('#tabs').children) b.setAttribute('aria-current', b.dataset.k === k ? 'page' : null) || (b.dataset.k !== k && b.removeAttribute('aria-current')); const m = $('#admin'); m.replaceChildren(h('p', {}, 'Laden…')); try { const box = h('div'); await TABS[k][1](box); m.replaceChildren(box); } catch (e) { m.replaceChildren(msg(e.message)); } }
(async () => {
  let me; try { me = await api('GET', '/auth/session'); if (!me.user) throw 0; CSRF = me.session.csrf; ME = me; } catch { $('#admin').replaceChildren(msg('Niet ingelogd.'), h('a', { class: 'btn primary', href: '/nl/account/?next=/admin/' }, 'Inloggen')); return; }
  if (me.user.role === 'player') { $('#admin').replaceChildren(msg('Geen beheerrechten.')); return; }
  if (!me.user.mfaEnabled) { $('#admin').replaceChildren(msg('Beheer vereist tweestapsverificatie. Schakel die eerst in bij Account → Beveiliging.'), h('a', { class: 'btn primary', href: '/nl/account/#security' }, 'Naar beveiliging')); return; }
  try { TYPES = (await api('GET', '/admin/license-types')).types; } catch (e) { $('#admin').replaceChildren(msg(e.message)); return; }
  for (const [k, [l]] of Object.entries(TABS)) $('#tabs').append(h('a', { href: '#' + k, 'data-k': k, onclick: (e) => { e.preventDefault(); history.replaceState(null, '', '#' + k); show(k); } }, l));
  show(location.hash.slice(1) in TABS ? location.hash.slice(1) : 'dashboard');
})();
