// 10.0.1 Startup Engine (bron van het inline opstartscript in index.html; tools/boot/inline.mjs zet dit bestand in index.html).
// Draait als gewoon script (geen module, geen import/export, ES2017) vóór de online-poort en vóór de gamecode, zodat het
// ook werkt wanneer de modules niet laden (oude browser, netwerkfout, verkeerd MIME-type, CSP, kapotte cache).
// Taken:
//  - zichtbaar laadscherm met echte voortgang (geladen codebestanden + stappen die main.js meldt);
//  - hoofdmenu vertalen zonder de gamecode (data/i18n/<taal>.json) - de HTML heeft al Nederlandse terugvalteksten;
//  - geen dode knoppen: een klik vóór het menu klaar is geeft altijd een zichtbare reactie;
//  - tijdelijke laadfouten automatisch opnieuw proberen (max. 2 keer, de tweede keer zonder service worker);
//  - duidelijke foutmelding met Opnieuw proberen, Noodmodus, Service worker herstellen en Diagnose;
//  - noodmodus (WebGL2, geen 3D-showroom, geen service worker) en een diagnosescherm dat altijd bereikbaar is
//    (?diag, Ctrl+Shift+D, link op het laadscherm, de foutmelding en de inlogpoort).
// Opslag: dit script leest/schrijft alleen rw.boot.* (sessionStorage) en rw.safeMode (localStorage). Saves, instellingen,
// accounts en licenties worden nooit aangeraakt; "Service worker herstellen" verwijdert geen wereldpakketten.
(function () {
  'use strict';
  var W = window, D = document;
  var meta = D.querySelector('meta[name="rw-version"]'); var VERSION = meta ? meta.content : '?';
  var T = {
    nl: { chain: 'importketen', modlimit: 'Alle {n} codebestanden laden afzonderlijk correct. De server weigerde dus bestanden toen de browser ze tegelijk opvroeg (verbindingslimiet of tijdelijke netwerkfout), of de fout zit in de code zelf (zie de foutmelding hieronder).', htmlNotJs: 'HTML in plaats van JavaScript', modcheck: 'Modules controleren', modok: 'in orde', modbad: 'fout', codeErr: 'Codefout', cloud: 'Cloud Save synchroniseren', modfail: 'src/main.js of een module die het nodig heeft kon niet laden', modhint: 'zie Diagnose → Bestanden controleren', load: 'Laden', code: 'Code laden', files: 'bestanden', lang: 'Taal laden', data: 'Routes en treinen laden', menu: 'Hoofdmenu klaarzetten', ready: 'Klaar',
      failT: 'RailWorld Europe kon niet volledig starten', stage: 'Stap', err: 'Fout', retry: 'Opnieuw proberen', safe: 'Start in noodmodus', safeOff: 'Noodmodus uitschakelen',
      sw: 'Service worker herstellen en herladen', diag: 'Diagnose', close: 'Sluiten', copy: 'Kopiëren', copied: 'Gekopieerd', check: 'Bestanden controleren',
      wait: 'Nog aan het laden', autoRetry: 'Tijdelijke laadfout. Nieuwe poging', inSec: 'over', sec: 's', stalled: 'Het opstarten staat stil sinds',
      safeOn: 'Noodmodus actief: WebGL2, geen 3D-showroom, geen service worker.', old: 'Deze browser ondersteunt geen import maps. Nodig: Safari 16.4 of nieuwer, Chrome/Edge 89+, Firefox 108+. Werk de browser of het besturingssysteem bij.',
      tryAnyway: 'Toch proberen', saves: 'Je saves, instellingen, account en licentie blijven bewaard.', none: 'geen', yes: 'ja', no: 'nee' },
    en: { chain: 'import chain', modlimit: 'All {n} code files load correctly one by one. So the server refused files while the browser requested them at the same time (connection limit or temporary network error), or the error is in the code itself (see the error message below).', htmlNotJs: 'HTML instead of JavaScript', modcheck: 'Checking modules', modok: 'OK', modbad: 'failed', codeErr: 'Code error', cloud: 'Syncing Cloud Save', modfail: 'src/main.js or a module it needs could not be loaded', modhint: 'see Diagnostics → Check files', load: 'Loading', code: 'Loading code', files: 'files', lang: 'Loading language', data: 'Loading routes and trains', menu: 'Preparing main menu', ready: 'Ready',
      failT: 'RailWorld Europe could not start completely', stage: 'Step', err: 'Error', retry: 'Try again', safe: 'Start in safe mode', safeOff: 'Turn off safe mode',
      sw: 'Repair service worker and reload', diag: 'Diagnostics', close: 'Close', copy: 'Copy', copied: 'Copied', check: 'Check files',
      wait: 'Still loading', autoRetry: 'Temporary loading error. Retrying', inSec: 'in', sec: 's', stalled: 'Startup has stalled since',
      safeOn: 'Safe mode is on: WebGL2, no 3D showroom, no service worker.', old: 'This browser does not support import maps. Required: Safari 16.4 or newer, Chrome/Edge 89+, Firefox 108+. Please update the browser or operating system.',
      tryAnyway: 'Try anyway', saves: 'Your saves, settings, account and licence are kept.', none: 'none', yes: 'yes', no: 'no' },
    fr: { chain: 'chaîne d’import', modlimit: 'Les {n} fichiers de code se chargent correctement un par un. Le serveur a donc refusé des fichiers demandés simultanément par le navigateur (limite de connexions ou erreur réseau temporaire), ou l’erreur se trouve dans le code lui-même (voir le message ci-dessous).', htmlNotJs: 'HTML au lieu de JavaScript', modcheck: 'Vérification des modules', modok: 'OK', modbad: 'en erreur', codeErr: 'Erreur de code', cloud: 'Synchronisation de la sauvegarde cloud', modfail: 'src/main.js ou un module dont il a besoin n’a pas pu être chargé', modhint: 'voir Diagnostic → Vérifier les fichiers', load: 'Chargement', code: 'Chargement du code', files: 'fichiers', lang: 'Chargement de la langue', data: 'Chargement des lignes et des trains', menu: 'Préparation du menu principal', ready: 'Prêt',
      failT: 'RailWorld Europe n’a pas pu démarrer complètement', stage: 'Étape', err: 'Erreur', retry: 'Réessayer', safe: 'Démarrer en mode sans échec', safeOff: 'Désactiver le mode sans échec',
      sw: 'Réparer le service worker et recharger', diag: 'Diagnostic', close: 'Fermer', copy: 'Copier', copied: 'Copié', check: 'Vérifier les fichiers',
      wait: 'Chargement en cours', autoRetry: 'Erreur de chargement temporaire. Nouvel essai', inSec: 'dans', sec: 's', stalled: 'Le démarrage est bloqué depuis',
      safeOn: 'Mode sans échec actif : WebGL2, pas de vitrine 3D, pas de service worker.', old: 'Ce navigateur ne prend pas en charge les import maps. Requis : Safari 16.4 ou plus récent, Chrome/Edge 89+, Firefox 108+. Mettez à jour le navigateur ou le système.',
      tryAnyway: 'Essayer quand même', saves: 'Vos sauvegardes, réglages, compte et licence sont conservés.', none: 'aucune', yes: 'oui', no: 'non' },
    de: { chain: 'Importkette', modlimit: 'Alle {n} Codedateien laden einzeln korrekt. Der Server hat also Dateien abgelehnt, als der Browser sie gleichzeitig anforderte (Verbindungslimit oder vorübergehender Netzwerkfehler), oder der Fehler liegt im Code selbst (siehe Fehlermeldung unten).', htmlNotJs: 'HTML statt JavaScript', modcheck: 'Module werden geprüft', modok: 'in Ordnung', modbad: 'fehlerhaft', codeErr: 'Codefehler', cloud: 'Cloud Save wird synchronisiert', modfail: 'src/main.js oder ein benötigtes Modul konnte nicht geladen werden', modhint: 'siehe Diagnose → Dateien prüfen', load: 'Laden', code: 'Code wird geladen', files: 'Dateien', lang: 'Sprache wird geladen', data: 'Strecken und Züge werden geladen', menu: 'Hauptmenü wird vorbereitet', ready: 'Bereit',
      failT: 'RailWorld Europe konnte nicht vollständig starten', stage: 'Schritt', err: 'Fehler', retry: 'Erneut versuchen', safe: 'Im abgesicherten Modus starten', safeOff: 'Abgesicherten Modus beenden',
      sw: 'Service Worker reparieren und neu laden', diag: 'Diagnose', close: 'Schließen', copy: 'Kopieren', copied: 'Kopiert', check: 'Dateien prüfen',
      wait: 'Wird noch geladen', autoRetry: 'Vorübergehender Ladefehler. Neuer Versuch', inSec: 'in', sec: 's', stalled: 'Der Start hängt seit',
      safeOn: 'Abgesicherter Modus aktiv: WebGL2, kein 3D-Showroom, kein Service Worker.', old: 'Dieser Browser unterstützt keine Import Maps. Erforderlich: Safari 16.4 oder neuer, Chrome/Edge 89+, Firefox 108+. Bitte Browser oder Betriebssystem aktualisieren.',
      tryAnyway: 'Trotzdem versuchen', saves: 'Spielstände, Einstellungen, Konto und Lizenz bleiben erhalten.', none: 'keine', yes: 'ja', no: 'nein' }
  };
  var lang = 'nl'; try { var st = JSON.parse(localStorage.getItem('tsd2.settings') || '{}'); lang = st.lang || (navigator.language || 'nl').slice(0, 2); } catch (e) { /* geen opslag */ }
  var L = T[lang] || T.en;
  var q = (function () { try { return new URLSearchParams(location.search); } catch (e) { return { has: function () { return false; } }; } })();
  var sget = function (k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }, sset = function (k, v) { try { if (v == null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch (e) { /* geen opslag */ } };
  var lget = function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, lset = function (k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* geen opslag */ } };
  if (q.has('safe')) lset('rw.safeMode', '1'); if (q.has('nosafe')) lset('rw.safeMode', null);

  var B = W.RWBoot = {
    version: VERSION, lang: lang, safe: lget('rw.safeMode') === '1', ready: false, failed: null, started: 0, stage: 'wait', pct: 0,
    steps: [], errors: [], resources: { n: 0, bytes: 0, failed: [] }, attempt: Number(sget('rw.boot.try') || 0)
  };
  var t0 = (W.performance && performance.now) ? function () { return Math.round(performance.now()); } : function () { return Date.now(); };
  var lastProgress = t0();
  function err(kind, msg, src) { B.errors.push({ t: t0(), kind: kind, msg: String(msg || '').slice(0, 400), src: src ? String(src).slice(0, 200) : '' }); if (B.errors.length > 60) B.errors.shift(); }

  // ---- fouten vóór en tijdens het opstarten (ook laadfouten van <script>/<link>, via de capture-fase)
  W.addEventListener('error', function (e) {
    var tg = e.target; if (tg && tg !== W && (tg.src || tg.href)) { var u = tg.src || tg.href; B.resources.failed.push(u); err('resource', 'error', u); return; }
    err('error', e.message, (e.filename || '') + (e.lineno ? ':' + e.lineno : '')); // alleen vastleggen: de waakhond en main.js beslissen
    // 10.0.2: eerste codefout vóór 'klaar' met alles wat de browser meegeeft (SyntaxError, ontbrekende export, fout bij uitvoeren van een module)
    if (!B.ready && !B.moduleError && e.filename && /\/(src|vendor)\//.test(e.filename)) B.moduleError = { message: String(e.message || ''), file: e.filename, line: e.lineno || null, col: e.colno || null, stack: e.error && e.error.stack ? String(e.error.stack).slice(0, 1500) : null };
  }, true);
  W.addEventListener('unhandledrejection', function (e) {
    var m = String((e.reason && (e.reason.message || e.reason)) || ''); err('promise', m);
  });

  // ---- echte voortgang: geladen code- en gegevensbestanden (PerformanceObserver) + stappen uit main.js
  var EXPECT = Number(lget('rw.boot.files')) || 140;
  try {
    new PerformanceObserver(function (list) {
      list.getEntries().forEach(function (en) { lastProgress = t0(); if (en.responseStatus >= 400) { B.resources.failed.push(en.name + ' (HTTP ' + en.responseStatus + ')'); err('resource', 'HTTP ' + en.responseStatus, en.name); } if (/\/(src|vendor)\/.*\.js(\?|$)/.test(en.name)) { B.resources.n++; B.resources.bytes += en.transferSize || en.encodedBodySize || 0; if (B.stage === 'code') render(); } });
    }).observe({ type: 'resource', buffered: true });
  } catch (e) { /* oude browser: alleen stappen */ }

  // ---- interface
  var css = '#rwBoot{position:fixed;inset:0;z-index:9990;display:grid;place-items:center;background:radial-gradient(circle at 30% 20%,#1b2a3a,#0b1118 70%);color:#e8eef5;font:16px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}' +
    '#rwBoot[hidden],#rwDiag[hidden]{display:none}#rwBoot .bx{width:min(520px,92vw);background:#121c27;border:1px solid #263646;border-radius:16px;padding:22px 24px;box-shadow:0 20px 60px #0008}' +
    '#rwBoot h1{font-size:21px;margin:0 0 12px}#rwBoot .bar{height:8px;background:#0b1118;border-radius:6px;overflow:hidden;border:1px solid #263646}#rwBoot .bar i{display:block;height:100%;width:0;background:#3aa0ff;transition:width .2s}' +
    '#rwBoot .tx{margin:10px 0 0;color:#b8c6d4;min-height:1.4em}#rwBoot .er{color:#ff8a80;white-space:pre-wrap;word-break:break-word;font:13px/1.4 ui-monospace,Menlo,monospace;background:#0b1118;border-radius:8px;padding:8px;margin:10px 0;max-height:30vh;overflow:auto}' +
    '#rwBoot button,#rwDiag button{display:block;width:100%;margin-top:10px;min-height:46px;font-size:16px;font-weight:600;border-radius:10px;border:0;background:#3aa0ff;color:#06121e;cursor:pointer}' +
    '#rwBoot button.g,#rwDiag button.g{background:transparent;border:1px solid #33475b;color:#e8eef5;font-weight:500}#rwBoot a,#rwDiag a,#rwGateDiag{color:#7cc4ff}#rwBoot .lk{display:inline-block;margin-top:12px;font-size:14px}' +
    '#rwBoot .muted{color:#8aa0b4;font-size:14px}#rwSafe{position:fixed;left:50%;bottom:8px;transform:translateX(-50%);z-index:9980;background:#5a3b00;color:#fff;padding:6px 12px;border-radius:8px;font:600 13px system-ui}#rwSafe button{margin-left:8px}' +
    '#rwDiag{position:fixed;inset:0;z-index:9995;background:#0b1118f2;color:#e8eef5;overflow:auto;font:14px/1.45 system-ui,-apple-system,sans-serif}#rwDiag .in{max-width:900px;margin:0 auto;padding:20px}#rwDiag pre{white-space:pre-wrap;word-break:break-word;background:#121c27;border:1px solid #263646;border-radius:8px;padding:10px;font:12px/1.4 ui-monospace,Menlo,monospace}' +
    '#rwDiag .row{display:flex;gap:10px;flex-wrap:wrap}#rwDiag .row button{width:auto;flex:1 1 180px}#rwGateDiag{position:fixed;right:12px;bottom:10px;z-index:10000;font:13px system-ui}#rwGate[hidden]~#rwGateDiag{display:none}';
  var sty = D.createElement('style'); sty.textContent = css; D.head.appendChild(sty);
  var box, bar, txt, act;
  function el(tag, attrs, kids) { var e = D.createElement(tag); for (var k in (attrs || {})) { if (k === 'text') e.textContent = attrs[k]; else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), attrs[k]); else e.setAttribute(k, attrs[k]); } (kids || []).forEach(function (c) { if (c) e.appendChild(c); }); return e; }
  function ensureBox() {
    if (box) return; var root = el('div', { id: 'rwBoot', role: 'status', 'aria-live': 'polite', hidden: '' });
    bar = el('i'); txt = el('div', { class: 'tx' }); act = el('div');
    root.appendChild(el('div', { class: 'bx' }, [el('h1', { text: 'RailWorld Europe ' + VERSION }), el('div', { class: 'bar' }, [bar]), txt, act,
      el('a', { href: '#', class: 'lk', text: L.diag, onclick: function (e) { e.preventDefault(); B.diag(); } })]));
    D.body.appendChild(root); box = root;
  }
  var STAGES = { code: [2, 58], lang: [60, 64], data: [65, 88], menu: [90, 93], cloud: [94, 98], ready: [100, 100] };
  function render() {
    if (!box || B.failed) return; var s = STAGES[B.stage] || [0, 0], p = s[0];
    if (B.stage === 'code') p = s[0] + (s[1] - s[0]) * Math.min(1, B.resources.n / EXPECT);
    if (B.stage === 'data' && B.sub) p = s[0] + (s[1] - s[0]) * Math.min(1, B.sub);
    B.pct = Math.round(p); bar.style.width = B.pct + '%';
    txt.textContent = (L[B.stage] || L.load) + (B.stage === 'code' ? ' · ' + B.resources.n + ' ' + L.files : '') + ' · ' + B.pct + '%' + (B.attempt ? ' · #' + (B.attempt + 1) : '');
  }
  function showBox() { ensureBox(); box.hidden = false; render(); }

  // ---- stappen (aangeroepen door main.js)
  B.step = function (stage, sub) { if (B.ready && stage !== 'ready') return; B.stage = stage; B.sub = sub || 0; lastProgress = t0(); B.steps.push({ stage: stage, t: t0(), sub: sub || 0 }); if (box) render(); };
  B.menuReady = function () {
    if (B.ready) return; B.ready = true; B.step('ready'); sset('rw.boot.try', null); lset('rw.boot.files', String(Math.max(40, B.resources.n)));
    clearInterval(B._wd); if (box) box.hidden = true; if (B.safe) safeBanner(); var gd = D.getElementById('rwGateDiag'); if (gd) gd.remove();
  };
  var NET = /Importing a module script failed|Failed to fetch|dynamically imported module|Load failed|NetworkError|network|HTTP 5\d\d|HTTP 429|timeout/i;
  B.fail = function (stage, e, transient) { var m = (e && (e.message || String(e))) || ''; failNow(stage, m + (e && e.stack ? '\n' + String(e.stack).split('\n').slice(0, 4).join('\n') : ''), transient == null ? NET.test(m) : !!transient); };
  // klik op een menuknop voordat de game klaar is: altijd een zichtbare reactie
  B.notReady = function () { if (B.failed) return showFail(); showBox(); if (txt) { txt.textContent = L.wait + ': ' + (L[B.stage] || L.load) + ' · ' + B.pct + '%'; } };
  D.addEventListener('click', function (e) {
    if (B.ready || !B.started) return; var b = e.target && e.target.closest && e.target.closest('#menu button'); if (!b) return;
    e.preventDefault(); e.stopPropagation(); B.notReady();
  }, true);

  var pendingFail = null;
  function failSoon(stage, msg, transient) { if (pendingFail || B.failed) return; pendingFail = setTimeout(function () { pendingFail = null; if (!B.ready) failNow(stage, msg, transient); }, 1500); }
  function failNow(stage, msg, transient) {
    if (B.ready || B.failed) return; err('fail', stage + ': ' + msg);
    if (transient && B.attempt < 2) { // automatisch opnieuw (1,5 s en 4 s); de tweede keer zonder service worker
      var n = B.attempt + 1, wait = n === 1 ? 1500 : 4000; sset('rw.boot.try', String(n)); B.failed = { stage: stage, msg: msg, retrying: n };
      showBox(); bar.style.width = B.pct + '%'; txt.textContent = L.autoRetry + ' (' + n + '/2) ' + L.inSec + ' ' + Math.round(wait / 1000) + ' ' + L.sec + '…';
      setTimeout(function () { (n === 2 ? unregisterSW() : Promise.resolve()).then(function () { location.reload(); }); }, wait); return;
    }
    B.failed = { stage: stage, msg: msg }; showFail();
  }
  function showFail() {
    ensureBox(); box.hidden = false; clearInterval(B._wd); var f = B.failed || { stage: B.stage, msg: '' };
    bar.style.width = B.pct + '%'; bar.style.background = '#ff6b6b'; txt.textContent = ''; var lk = box.querySelector('.lk'); if (lk) lk.hidden = true;
    act.textContent = '';
    act.appendChild(el('h2', { text: L.failT, style: 'font-size:18px;margin:12px 0 4px' }));
    act.appendChild(el('div', { class: 'muted', text: L.stage + ': ' + (L[f.stage] || f.stage) + ' · ' + VERSION + (B.attempt ? ' · #' + (B.attempt + 1) : '') }));
    if (f.msg) act.appendChild(el('div', { class: 'er', text: L.err + ': ' + f.msg }));
    act.appendChild(el('div', { class: 'muted', text: L.saves }));
    act.appendChild(el('button', { type: 'button', text: L.retry, onclick: function () { sset('rw.boot.try', null); location.reload(); } }));
    act.appendChild(el('button', { type: 'button', class: 'g', text: B.safe ? L.safeOff : L.safe, onclick: function () { lset('rw.safeMode', B.safe ? null : '1'); sset('rw.boot.try', null); location.reload(); } }));
    act.appendChild(el('button', { type: 'button', class: 'g', text: L.sw, onclick: function () { unregisterSW().then(function () { sset('rw.boot.try', null); location.reload(); }); } }));
    act.appendChild(el('button', { type: 'button', class: 'g', text: L.diag, onclick: function () { B.diag(); } }));
  }
  function unregisterSW() {
    try { if (!navigator.serviceWorker) return Promise.resolve(); return navigator.serviceWorker.getRegistrations().then(function (rs) { return Promise.all(rs.map(function (r) { return r.unregister(); })); }).catch(function () { }); } catch (e) { return Promise.resolve(); }
  }
  B.unregisterSW = unregisterSW;
  function safeBanner() {
    if (D.getElementById('rwSafe')) return; D.body.appendChild(el('div', { id: 'rwSafe', role: 'status' }, [D.createTextNode(L.safeOn),
      el('button', { type: 'button', text: L.safeOff, onclick: function () { lset('rw.safeMode', null); location.reload(); } })]));
  }

  // ---- hoofdmenu vertalen zonder gamecode (de HTML heeft Nederlandse terugvalteksten)
  function menuI18n() {
    if (lang === 'nl') return; var f = function () { return fetch('data/i18n/' + lang + '.json', { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }); };
    f().catch(function () { return new Promise(function (res) { setTimeout(res, 1200); }).then(f); }).then(function (d) {
      if (B.ready) return; D.querySelectorAll('#menu [data-i18n]').forEach(function (e) { var v = d[e.getAttribute('data-i18n')]; if (typeof v === 'string' && v.indexOf('{') < 0) e.textContent = v; });
      D.documentElement.lang = lang;
    }).catch(function (e) { err('i18n', 'menuvertaling: ' + e.message); });
  }

  // ---- 10.0.2: controle van alle codebestanden uit src/modules.json (gegenereerd door tools/boot/modules.mjs), 4 tegelijk.
  // Noemt per fout het bestand, HTTP-status, MIME-type, of er HTML in plaats van JavaScript terugkwam, en de importketen vanaf src/main.js.
  function chainTo(edges, target) {
    var prev = { 'src/main.js': null }, qu = ['src/main.js'];
    while (qu.length) { var f = qu.shift(); if (f === target) break; (edges[f] || []).forEach(function (t) { var dyn = t.charAt(0) === '?', u = dyn ? t.slice(1) : t; if (!(u in prev)) { prev[u] = { from: f, dyn: dyn }; qu.push(u); } }); }
    if (!(target in prev)) return [target]; var out = [target], c = target; while (prev[c]) { out.unshift(prev[c].from + (prev[c].dyn ? ' (import())' : '')); c = prev[c].from; } return out;
  }
  B.checkModules = function (progress) {
    return fetch('src/modules.json?v=' + encodeURIComponent(VERSION) + '&t=' + Date.now(), { cache: 'no-store', credentials: 'same-origin' }).then(function (r) { if (!r.ok) throw new Error('src/modules.json → HTTP ' + r.status); return r.json(); }).then(function (G) {
      var list = G.static.concat(G.dynamic || []), i = 0, done = 0, bad = [];
      function one(p) { return fetch(p + '?modcheck=' + Date.now(), { cache: 'no-store', credentials: 'same-origin' }).then(function (r) { var ct = r.headers.get('content-type') || '';
        return r.text().then(function (t) { var html = /^\s*</.test(t); return { file: p, status: r.status, type: ct, bytes: t.length, html: html, ok: r.ok && /javascript/.test(ct) && !html && t.length > 0 }; }); })
        .catch(function (e) { return { file: p, status: 0, error: String(e && e.message || e), ok: false }; }); }
      function worker() { if (i >= list.length) return Promise.resolve(); var p = list[i++]; return one(p).then(function (x) { done++; if (!x.ok) { x.chain = chainTo(G.edges || {}, p); bad.push(x); } if (progress) progress(done, list.length); return worker(); }); }
      var ws = []; for (var k = 0; k < 4; k++) ws.push(worker());
      return Promise.all(ws).then(function () { B.moduleCheck = { total: list.length, static: G.static.length, ok: list.length - bad.length, bad: bad.slice(0, 20) }; return B.moduleCheck; });
    });
  };
  function badLine(x) { return x.file + ' → ' + (x.status ? 'HTTP ' + x.status : x.error) + (x.type ? ' · ' + x.type : '') + (x.html ? ' · ' + L.htmlNotJs : '') + (x.chain && x.chain.length > 1 ? '\n  ' + L.chain + ': ' + x.chain.join(' → ') : ''); }
  function modErrLine() { var m = B.moduleError; return m ? L.codeErr + ': ' + m.message + ' @ ' + m.file + (m.line ? ':' + m.line + (m.col ? ':' + m.col : '') : '') : ''; }

  // ---- gamecode starten (aangeroepen door de poort of meteen bij lokaal spelen)
  function supportsImportMap() { try { return !!(W.HTMLScriptElement && HTMLScriptElement.supports && HTMLScriptElement.supports('importmap')); } catch (e) { return false; } }
  B.start = function (force) {
    if (B.started && !force) return; B.started = t0(); showBox(); menuI18n(); if (B.safe) unregisterSW();
    if (!supportsImportMap() && !force && !q.has('noimportmapcheck')) {
      B.failed = { stage: 'code', msg: L.old }; showFail();
      act.appendChild(el('button', { type: 'button', class: 'g', text: L.tryAnyway, onclick: function () { B.failed = null; act.textContent = ''; bar.style.background = ''; B.start(true); } })); return;
    }
    B.step('code');
    var link = D.createElement('link'); link.rel = 'stylesheet'; link.href = 'src/ui/style.css'; D.head.appendChild(link);
    var sc = D.createElement('script'); sc.type = 'module'; sc.src = 'src/main.js';
    // laadfout van main.js of een van zijn imports (netwerk, 404, MIME-type) -> 'error' op het scriptelement
    // 10.0.2: Safari meldt alleen dat main.js mislukte (geen HTTP-status in Resource Timing) → zelf alle modules nagaan en het echte bestand noemen
    sc.addEventListener('error', function () { setTimeout(function () {
      var bad = B.resources.failed.filter(function (u) { return !/src\/main\.js$/.test(u); }).slice(-3), me = modErrLine();
      var fallback = L.modfail + (bad.length ? ':\n' + bad.join('\n') : ' (' + L.modhint + ')') + (me ? '\n' + me : '');
      txt.textContent = L.modcheck + '…';
      B.checkModules(function (n, t) { txt.textContent = L.modcheck + ' · ' + n + '/' + t; }).then(function (res) {
        failSoon('code', res.bad.length ? L.modfail + ':\n' + res.bad.slice(0, 3).map(badLine).join('\n') + (me ? '\n' + me : '') : L.modlimit.replace('{n}', res.total) + (me ? '\n' + me : ''), true);
      }, function (e) { err('modcheck', e.message); failSoon('code', fallback, true); }); }, 300); });
    D.body.appendChild(sc);
    // waakhond: menu niet klaar en al 30 s geen voortgang (of na 180 s nog niet klaar) -> foutmelding met de laatste fouten
    B._wd = setInterval(function () {
      if (B.ready || B.failed) return clearInterval(B._wd); var idle = t0() - lastProgress, total = t0() - B.started;
      if (idle > 30000 || total > 180000) { var last = B.errors.slice(-3).map(function (x) { return x.kind + ': ' + x.msg + (x.src ? ' @ ' + x.src : ''); }).join('\n');
        var me2 = modErrLine(); failNow(B.stage, L.stalled + ' ' + Math.round(idle / 1000) + ' ' + L.sec + (me2 ? '\n' + me2 : '') + (last ? '\n' + last : ''), false); }
    }, 1000);
  };

  // ---- diagnose (werkt zonder gamecode)
  function info() {
    var gl2 = false; try { gl2 = !!D.createElement('canvas').getContext('webgl2'); } catch (e) { /* geen WebGL2 */ }
    return { version: VERSION, url: location.origin + location.pathname, ua: navigator.userAgent, lang: lang, safeMode: B.safe, secure: !!W.isSecureContext,
      importMap: supportsImportMap(), modules: 'noModule' in D.createElement('script'), webgl2: gl2, webgpu: !!navigator.gpu,
      serviceWorker: !!(navigator.serviceWorker && navigator.serviceWorker.controller), swScript: navigator.serviceWorker && navigator.serviceWorker.controller ? navigator.serviceWorker.controller.scriptURL : null,
      online: navigator.onLine, stage: B.stage, pct: B.pct, ready: B.ready, attempt: B.attempt, failed: B.failed, codeFiles: B.resources.n, codeBytes: B.resources.bytes,
      failedResources: B.resources.failed.slice(-10), steps: B.steps.slice(-20), errors: B.errors.slice(-25), pageVersion: VERSION, codeVersion: W.__version ? W.__version.code : null,
      backend: W.__backend ? { requested: W.__backend.requested, active: W.__backend.active, fallback: W.__backend.fallback } : null,
      moduleError: B.moduleError || null, moduleCheck: B.moduleCheck || null };
  }
  B.info = info;
  B.diag = function () {
    var d = D.getElementById('rwDiag'); if (d) d.remove();
    var pre = el('pre'), files = el('pre'), I = info(); pre.textContent = JSON.stringify(I, null, 1);
    var extra = function () {
      var out = {}; var ps = [];
      if (W.caches && caches.keys) ps.push(caches.keys().then(function (ks) { return Promise.all(ks.map(function (k) { return caches.open(k).then(function (c) { return c.keys(); }).then(function (r) { out['cache:' + k] = r.length; }); })); }).catch(function () { }));
      if (navigator.storage && navigator.storage.estimate) ps.push(navigator.storage.estimate().then(function (e) { out.storageMB = Math.round((e.usage || 0) / 1048576) + ' / ' + Math.round((e.quota || 0) / 1048576); }).catch(function () { }));
      try { out.localStorageKeys = Object.keys(localStorage).length; } catch (e) { out.localStorageKeys = 'n/a'; }
      return Promise.all(ps).then(function () { I.storage = out; pre.textContent = JSON.stringify(I, null, 1); });
    };
    var check = function () {
      var F = ['index.html', 'sw.js', 'src/main.js', 'src/core/i18n.js', 'src/ui/style.css', 'vendor/three/three.module.js', 'vendor/three/three.webgpu.js', 'data/i18n/' + lang + '.json', 'data/routes/index.json'];
      files.textContent = '…';
      Promise.all(F.map(function (p) { var s = t0(); return fetch(p + (p.indexOf('?') < 0 ? '?diag=' : '&diag=') + Date.now(), { cache: 'no-store', credentials: 'same-origin' }).then(function (r) {
        var ct = r.headers.get('content-type') || '', want = /\.js$/.test(p) ? /javascript/ : /\.json$/.test(p) ? /json/ : /\.css$/.test(p) ? /css/ : /html|javascript/;
        return p + ' → HTTP ' + r.status + ' · ' + (ct || '-') + ' · ' + (t0() - s) + ' ms' + (r.ok && !want.test(ct) ? '  ⚠ MIME-type' : '') + (r.ok ? '' : '  ⚠'); }).catch(function (e) { return p + ' → ' + e.message + '  ⚠'; }); }))
        .then(function (rows) { files.textContent = rows.join('\n') + '\n' + L.modcheck + '…';
          B.checkModules(function (n, t) { files.textContent = rows.join('\n') + '\n' + L.modcheck + ' · ' + n + '/' + t; }).then(function (res) {
            files.textContent = rows.join('\n') + '\n\n' + L.modcheck + ': ' + res.ok + '/' + res.total + ' ' + L.modok + (res.bad.length ? ' · ' + res.bad.length + ' ' + L.modbad + ':\n' + res.bad.map(badLine).join('\n') : '') + (modErrLine() ? '\n' + modErrLine() : '');
            I.moduleCheck = res; I.moduleError = B.moduleError || null; pre.textContent = JSON.stringify(I, null, 1);
          }, function (e) { files.textContent = rows.join('\n') + '\n' + L.modcheck + ': ' + e.message + '  ⚠'; }); });
    };
    var copy = function (ev) { var s = pre.textContent + '\n\n' + files.textContent; (navigator.clipboard ? navigator.clipboard.writeText(s) : Promise.reject()).then(function () { ev.target.textContent = L.copied; }, function () { var ta = el('textarea'); ta.value = s; D.body.appendChild(ta); ta.select(); try { D.execCommand('copy'); ev.target.textContent = L.copied; } catch (e) { /* niet gelukt */ } ta.remove(); }); };
    d = el('div', { id: 'rwDiag', role: 'dialog', 'aria-modal': 'true' }, [el('div', { class: 'in' }, [el('h1', { text: L.diag + ' · RailWorld Europe ' + VERSION, style: 'font-size:20px' }),
      el('div', { class: 'row' }, [el('button', { type: 'button', text: L.check, onclick: check }), el('button', { type: 'button', class: 'g', text: L.copy, onclick: copy }),
        el('button', { type: 'button', class: 'g', text: L.close, onclick: function () { d.remove(); } })]), files, pre])]);
    D.body.appendChild(d); extra(); check();
  };
  D.addEventListener('keydown', function (e) { if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'D' || e.key === 'd')) { e.preventDefault(); B.diag(); } });
  function domReady(f) { if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', f); else f(); }
  domReady(function () {
    var g = D.getElementById('rwGate'); if (g) D.body.appendChild(el('a', { id: 'rwGateDiag', href: '#', text: L.diag, onclick: function (e) { e.preventDefault(); B.diag(); } }));
    if (q.has('diag')) B.diag();
  });
})();
