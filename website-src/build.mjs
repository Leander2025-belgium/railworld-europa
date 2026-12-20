// Bouwt de statische website (website/) in NL/EN/FR/DE uit deze bron. Geen inline scripts (strikte CSP); dynamische
// delen (account, licenties, downloads, status, nieuws, support, winkel) laden site.js/account.js die de API aanspreken.
// Gebruik: node website-src/build.mjs     (getallen komen uit de gamedata, schermafbeeldingen uit website-src/screenshots.json)
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import { LANGS, LANG_NAMES, PAGES, NAV, T } from './i18n.mjs'; import { UI } from './ui.mjs';
globalThis.localStorage ??= { getItem: () => null, setItem: () => { } }; // keyControls leest instellingen; bij het bouwen gelden de standaardtoetsen
const { controlsOverviewHtml } = await import('../src/ui/keyControls.js');

const HERE = path.dirname(fileURLToPath(import.meta.url)); const ROOT = path.resolve(HERE, '..'); const OUT = path.join(ROOT, 'website');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const J = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));

// feiten uit de gamedata (nooit met de hand)
const routes = J('data/routes/index.json').routes; const trains = J('data/trains.json').trains;
const countries = new Set(routes.flatMap(r => r.countries || [r.country]).filter(Boolean));
const FACTS = { routes: routes.length, trains: trains.length, countries: countries.size };
const GI18N = Object.fromEntries(['nl', 'en', 'fr', 'de'].map(l => [l, J(`data/i18n/${l}.json`)])); // spelteksten (modi) uit het spel zelf
// 9.7 Website 4.0: tabellen uit de echte gamedata (routes/index.json, trains.json) en bedieningsoverzicht uit de game (keyControls.js)
const W4 = {
  nl: { rIntro: 'Alle {routes} routes in het spel, rechtstreeks uit de gamedata. Afstanden en stations volgen de echte spoorlijnen (OpenStreetMap).', route: 'Route', ctry: 'Landen', km: 'km', st: 'Stations', prot: 'Beveiliging', train: 'Standaardtrein',
    tIntro: 'Alle {trains} treintypes in het spel. Snelheid = maximumsnelheid van het model in de simulatie.', name: 'Trein', model: 'Type', built: 'Bouwjaar', trac: 'Tractie', vmax: 'Vmax (km/u)', country: 'Land', tr: { electric: 'elektrisch', diesel: 'diesel', steam: 'stoom', hybrid: 'hybride', battery: 'batterij', multi: 'meerdere' },
    mIntro: 'Snel aan de slag: kies in het hoofdmenu een modus, een route en een trein. Hieronder staan de spelmodi en de volledige toetsenbediening (zoals ze in het spel staan).', modes: 'Spelmodi', keys: 'Bediening', mp: 'Multiplayer (alpha)', mpText: 'Speel samen in één sessie (machinist, conductor, treindienstleider, reizigers). De multiplayer-alpha draait momenteel alleen op een eigen, lokale server; er is nog geen publieke server.', tips: 'Tips', tipList: ['F1 toont in het spel altijd het actuele bedieningsoverzicht (ook als je toetsen hebt aangepast).', 'Met N open je de RailPhone: dienstregeling, tickets, tram & metro, kaart en meer.', 'Opslaan gaat met F5; je voortgang kan ook naar de cloud (met account).'], keyNote: '' },
  en: { rIntro: 'All {routes} routes in the game, straight from the game data. Distances and stations follow the real railway lines (OpenStreetMap).', route: 'Route', ctry: 'Countries', km: 'km', st: 'Stations', prot: 'Train protection', train: 'Default train',
    tIntro: 'All {trains} train types in the game. Speed = the model’s maximum speed in the simulation.', name: 'Train', model: 'Type', built: 'Built', trac: 'Traction', vmax: 'Vmax (km/h)', country: 'Country', tr: { electric: 'electric', diesel: 'diesel', steam: 'steam', hybrid: 'hybrid', battery: 'battery', multi: 'multi-system' },
    mIntro: 'Quick start: pick a mode, a route and a train in the main menu. Below are the game modes and the complete keyboard controls (as shown in the game).', modes: 'Game modes', keys: 'Controls', mp: 'Multiplayer (alpha)', mpText: 'Play together in one session (driver, conductor, dispatcher, passengers). The multiplayer alpha currently runs only on your own local server; there is no public server yet.', tips: 'Tips', tipList: ['F1 always shows the current controls in the game (including your own key bindings).', 'N opens the RailPhone: timetable, tickets, tram & metro, map and more.', 'F5 saves; with an account your progress can also go to the cloud.'], keyNote: 'The control labels below are shown in Dutch, as in the current game build.' },
  fr: { rIntro: 'Les {routes} lignes du jeu, directement issues des données du jeu. Distances et gares suivent les vraies lignes (OpenStreetMap).', route: 'Ligne', ctry: 'Pays', km: 'km', st: 'Gares', prot: 'Signalisation', train: 'Train par défaut',
    tIntro: 'Les {trains} types de trains du jeu. Vitesse = vitesse maximale du modèle dans la simulation.', name: 'Train', model: 'Type', built: 'Année', trac: 'Traction', vmax: 'Vmax (km/h)', country: 'Pays', tr: { electric: 'électrique', diesel: 'diesel', steam: 'vapeur', hybrid: 'hybride', battery: 'batterie', multi: 'multi' },
    mIntro: 'Démarrage rapide : choisissez un mode, une ligne et un train dans le menu principal. Ci-dessous les modes de jeu et toutes les commandes clavier (comme dans le jeu).', modes: 'Modes de jeu', keys: 'Commandes', mp: 'Multijoueur (alpha)', mpText: 'Jouez ensemble dans une session (conducteur, contrôleur, régulateur, voyageurs). L’alpha multijoueur fonctionne uniquement sur votre propre serveur local ; il n’y a pas encore de serveur public.', tips: 'Astuces', tipList: ['F1 affiche toujours les commandes actuelles dans le jeu.', 'N ouvre le RailPhone : horaires, billets, tram & métro, carte…', 'F5 enregistre ; avec un compte, la progression peut aller dans le cloud.'], keyNote: 'Les libellés des commandes ci-dessous sont en néerlandais, comme dans la version actuelle du jeu.' },
  de: { rIntro: 'Alle {routes} Strecken im Spiel, direkt aus den Spieldaten. Entfernungen und Bahnhöfe folgen den echten Strecken (OpenStreetMap).', route: 'Strecke', ctry: 'Länder', km: 'km', st: 'Bahnhöfe', prot: 'Zugsicherung', train: 'Standardzug',
    tIntro: 'Alle {trains} Zugtypen im Spiel. Geschwindigkeit = Höchstgeschwindigkeit des Modells in der Simulation.', name: 'Zug', model: 'Baureihe', built: 'Baujahr', trac: 'Traktion', vmax: 'Vmax (km/h)', country: 'Land', tr: { electric: 'elektrisch', diesel: 'Diesel', steam: 'Dampf', hybrid: 'Hybrid', battery: 'Akku', multi: 'Mehrsystem' },
    mIntro: 'Schnellstart: im Hauptmenü Modus, Strecke und Zug wählen. Unten die Spielmodi und die vollständige Tastenbelegung (wie im Spiel).', modes: 'Spielmodi', keys: 'Bedienung', mp: 'Mehrspieler (Alpha)', mpText: 'Gemeinsam in einer Sitzung spielen (Triebfahrzeugführer, Zugbegleiter, Fahrdienstleiter, Fahrgäste). Die Mehrspieler-Alpha läuft derzeit nur auf einem eigenen lokalen Server; einen öffentlichen Server gibt es noch nicht.', tips: 'Tipps', tipList: ['F1 zeigt im Spiel immer die aktuelle Bedienung.', 'N öffnet das RailPhone: Fahrplan, Tickets, Tram & Metro, Karte usw.', 'F5 speichert; mit Konto kann der Fortschritt auch in die Cloud.'], keyNote: 'Die Bezeichnungen unten sind niederländisch, wie in der aktuellen Spielversion.' },
};
const trainById = new Map(trains.map(t => [t.id, t.name]));
const VERSION = J('platform-server/package.json').version.replace(/\.0$/, '');
const fill = (s) => s.replace(/\{(\w+)\}/g, (_, k) => FACTS[k] ?? '');

// schermafbeeldingen: echte beelden uit het spel → JPEG (max. 1600 px breed) met vermelding van renderer/versie
const shots = fs.existsSync(path.join(HERE, 'screenshots.json')) ? J('website-src/screenshots.json') : [];
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(path.join(OUT, 'screenshots'), { recursive: true }); fs.mkdirSync(path.join(OUT, 'assets'), { recursive: true });
for (const s of shots) {
  const src = path.join(ROOT, s.src); const dst = path.join(OUT, 'screenshots', s.id + '.jpg'); const thumb = path.join(OUT, 'screenshots', s.id + '-t.jpg');
  if (!fs.existsSync(src)) { console.warn('ontbreekt:', s.src); s.missing = true; continue; }
  execFileSync('python3', ['-I', '-c', `import sys\nfrom PIL import Image\nim=Image.open(sys.argv[1]).convert('RGB')\nfor out,w in ((sys.argv[2],1600),(sys.argv[3],640)):\n  i=im.copy(); i.thumbnail((w,w*2)); i.save(out,'JPEG',quality=84,optimize=True,progressive=True)\nprint(im.size)`, src, dst, thumb]);
  s.size = fs.statSync(dst).size;
}

function md(src) { // minimale, veilige markdown → HTML (alles ge-escaped) voor de wijzigingslijst
  const out = []; let list = 0;
  const inline = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/`([^`]+)`/g, '<code>$1</code>');
  for (const line of src.split('\n')) {
    const m = /^(\s*)[-*] (.*)$/.exec(line); const h = /^(#{1,4}) (.*)$/.exec(line);
    if (m) { const lvl = Math.floor(m[1].length / 2) + 1; while (list < lvl) { out.push('<ul>'); list++; } while (list > lvl) { out.push('</ul>'); list--; } out.push(`<li>${inline(m[2])}</li>`); continue; }
    while (list) { out.push('</ul>'); list--; }
    if (h) out.push(`<h${h[1].length + 1}>${inline(h[2])}</h${h[1].length + 1}>`); else if (line.trim()) out.push(`<p>${inline(line)}</p>`);
  }
  while (list) { out.push('</ul>'); list--; } return out.join('\n');
}
const changelog = fs.readFileSync(path.join(ROOT, 'CHANGELOG.md'), 'utf8').split(/\n(?=## )/).slice(1, 6).join('\n'); // laatste versies

const url = (lang, page) => `/${lang}/${page === 'home' ? '' : page + '/'}`;
function layout(lang, page, body, { dynamic = null } = {}) {
  const t = T[lang]; const title = page === 'home' ? `RailWorld Europe – ${t.tagline}` : `${t.title[page]} – RailWorld Europe`;
  const nav = NAV.map(p => `<a href="${url(lang, p)}"${p === page ? ' aria-current="page"' : ''}>${esc(p === 'home' ? t.homeNav : t.title[p])}</a>`).join('');
  const langs = LANGS.map(l => `<a href="${url(l, page)}" hreflang="${l}" lang="${l}"${l === lang ? ' aria-current="true"' : ''}>${l.toUpperCase()}</a>`).join('');
  const alt = LANGS.map(l => `<link rel="alternate" hreflang="${l}" href="${url(l, page)}">`).join('');
  const ui = dynamic ? `<script type="application/json" id="rw-ui">${JSON.stringify({ lang, ui: UI[lang], t: { title: t.title } }).replace(/</g, '\\u003c')}</script>` : '';
  return `<!doctype html>
<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title><meta name="description" content="${esc(t.tagline)}">${alt}
<meta name="theme-color" content="#0f1720"><link rel="icon" href="/assets/icon.svg" type="image/svg+xml"><link rel="stylesheet" href="/assets/site.css">${ui}
${dynamic ? `<script type="module" src="/assets/site.js"></script>` : ''}</head>
<body data-page="${page}" data-lang="${lang}">
<a class="skip" href="#main">↓</a>
<header class="top"><a class="brand" href="${url(lang, 'home')}"><img src="/assets/icon.svg" alt="" width="28" height="28"><span>RailWorld Europe</span></a>
<nav class="main-nav" aria-label="menu">${nav}</nav><div class="langs">${langs}</div><a class="btn small account-link" href="${url(lang, 'account')}">${esc(t.title.account)}</a></header>
<main id="main">${body}</main>
<footer><nav>${['about', 'requirements', 'changelog', 'licenses', 'privacy', 'terms', 'status', 'shop'].map(p => `<a href="${url(lang, p)}">${esc(t.title[p])}</a>`).join('')}</nav>
<p>${esc(t.footer)} · ${esc('v' + VERSION)}</p></footer>
</body></html>`;
}
const section = (h, inner, cls = '') => `<section class="${cls}"><h1>${esc(h)}</h1>${inner}</section>`;
const ps = (a) => a.map(p => `<p>${esc(p)}</p>`).join('');
const shotCap = (s, lang) => `${esc(s.caption[lang] || s.caption.en)} <small>(${esc(s.renderer)}, ${esc(s.version)})</small>`;

function page(lang, p) {
  const t = T[lang];
  switch (p) {
    case 'home': {
      const hero = shots.find(s => s.hero && !s.missing) || shots.find(s => !s.missing);
      return layout(lang, p, `<section class="hero">${hero ? `<img class="hero-img" src="/screenshots/${hero.id}.jpg" alt="${esc(hero.caption[lang] || hero.caption.en)}" width="1600" height="900">` : ''}
<div class="hero-text"><h1>RailWorld Europe</h1><p class="lead">${esc(t.tagline)}</p><p>${esc(fill(t.heroText))}</p>
<p class="cta"><a class="btn primary" href="/play/">${esc(t.ctaPlay)}</a> <a class="btn" href="${url(lang, 'account')}#register">${esc(t.ctaAccount)}</a> <a class="btn ghost" href="${url(lang, 'screenshots')}">${esc(t.ctaShots)}</a></p>
${hero ? `<p class="small">${shotCap(hero, lang)}</p>` : ''}</div></section>
<section class="facts"><div><b>${FACTS.routes}</b><span>routes</span></div><div><b>${FACTS.countries}</b><span>${lang === 'de' ? 'Länder' : lang === 'fr' ? 'pays' : lang === 'en' ? 'countries' : 'landen'}</span></div><div><b>${FACTS.trains}</b><span>${lang === 'de' ? 'Zugtypen' : lang === 'fr' ? 'types de trains' : lang === 'en' ? 'train types' : 'treintypes'}</span></div></section>
<section class="features">${t.features.map(([h, x]) => `<article><h2>${esc(h)}</h2><p>${esc(x)}</p></article>`).join('')}</section>
<section class="gallery">${shots.filter(s => !s.missing).slice(0, 6).map(s => `<figure><a href="/screenshots/${s.id}.jpg"><img loading="lazy" src="/screenshots/${s.id}-t.jpg" alt="${esc(s.caption[lang] || s.caption.en)}"></a><figcaption>${shotCap(s, lang)}</figcaption></figure>`).join('')}</section>
<p class="honest">${esc(t.honest)}</p>
<section id="rw-news-mini" class="dyn" data-view="news-mini"></section>`, { dynamic: true });
    }
    case 'about': return layout(lang, p, section(t.title.about, ps(t.about) + `<p><a href="${url(lang, 'changelog')}">${esc(t.title.changelog)}</a> · <a href="${url(lang, 'requirements')}">${esc(t.title.requirements)}</a></p>`));
    case 'play': return layout(lang, p, section(t.title.play, ps(t.playText) + `<div id="rw-app" data-view="play"></div><p class="cta"><a class="btn primary" href="/play/">${esc(t.playBtn)}</a></p>`), { dynamic: true });
    case 'downloads': return layout(lang, p, section(t.title.downloads, `<p>${esc(t.dlText)}</p><div id="rw-app" data-view="downloads"></div><p class="small">${esc(t.dlPublic)}</p>`), { dynamic: true });
    case 'news': return layout(lang, p, section(t.title.news, `<div id="rw-app" data-view="news" data-empty="${esc(t.newsEmpty)}"></div>`), { dynamic: true });
    case 'changelog': return layout(lang, p, section(t.title.changelog, `<p class="small">${esc(t.changelogNote)}</p><div class="md" lang="nl">${md(changelog)}</div>`));
    case 'requirements': return layout(lang, p, section(t.title.requirements, `<p>${esc(t.reqIntro)}</p><table class="req">${t.req.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</table>`));
    case 'screenshots': return layout(lang, p, section(t.title.screenshots, `<p>${esc(t.shotsIntro)}</p><div class="gallery big">${shots.filter(s => !s.missing).map(s => `<figure><a href="/screenshots/${s.id}.jpg"><img loading="lazy" src="/screenshots/${s.id}-t.jpg" alt="${esc(s.caption[lang] || s.caption.en)}"></a><figcaption>${shotCap(s, lang)}</figcaption></figure>`).join('')}</div>`));
    case 'account': return layout(lang, p, `<section><h1>${esc(t.title.account)}</h1><div id="rw-app" data-view="account"></div></section>`, { dynamic: true });
    case 'licenses': return layout(lang, p, section(t.title.licenses, `<p>${esc(t.licIntro)}</p><div id="rw-app" data-view="licenses"></div>`), { dynamic: true });
    case 'support': return layout(lang, p, section(t.title.support, `<p>${esc(t.supportText)}</p><div id="rw-app" data-view="support"></div>`), { dynamic: true });
    case 'status': return layout(lang, p, section(t.title.status, `<p>${esc(t.statusText)}</p><div id="rw-app" data-view="status"></div>`), { dynamic: true });
    case 'privacy': return layout(lang, p, section(t.title.privacy, ps(t.privacy)));
    case 'terms': return layout(lang, p, section(t.title.terms, ps(t.terms)));
    case 'routes': { const w = W4[lang]; const rs = [...routes].sort((a, b) => (a.country || '').localeCompare(b.country || '') || a.name.localeCompare(b.name));
      return layout(lang, p, section(t.title.routes, `<p>${esc(fill(w.rIntro))}</p><div class="tablewrap"><table class="data"><thead><tr><th>${esc(w.route)}</th><th>${esc(w.ctry)}</th><th>${esc(w.km)}</th><th>${esc(w.st)}</th><th>${esc(w.prot)}</th><th>${esc(w.train)}</th></tr></thead><tbody>`
        + rs.map(r => `<tr><td>${esc(r.name)}</td><td>${esc((r.countries || [r.country]).join(', '))}</td><td class="num">${r.km != null ? esc(Math.round(r.km)) : '–'}</td><td class="num">${esc(r.stations ?? '–')}</td><td>${esc(r.protection || '–')}</td><td>${esc(trainById.get(r.defaultTrain) || '–')}</td></tr>`).join('') + '</tbody></table></div>')); }
    case 'trains': { const w = W4[lang]; const ts = [...trains].sort((a, b) => (a.country || '').localeCompare(b.country || '') || a.name.localeCompare(b.name));
      return layout(lang, p, section(t.title.trains, `<p>${esc(fill(w.tIntro))}</p><div class="tablewrap"><table class="data"><thead><tr><th>${esc(w.name)}</th><th>${esc(w.model)}</th><th>${esc(w.built)}</th><th>${esc(w.trac)}</th><th>${esc(w.vmax)}</th><th>${esc(w.country)}</th></tr></thead><tbody>`
        + ts.map(x => `<tr><td>${esc(x.name)}</td><td>${esc(x.model || '–')}</td><td class="num">${esc(x.built ?? '–')}</td><td>${esc(w.tr[x.traction] || x.traction || '–')}</td><td class="num">${esc(x.phys?.vmax ?? '–')}</td><td>${esc(x.country || '–')}</td></tr>`).join('') + '</tbody></table></div>')); }
    case 'manual': { const w = W4[lang]; const g = GI18N[lang]; const modes = ['driver', 'passenger', 'conductor', 'dispatcher'].map(m => `<li><b>${esc(g['mode.' + m] || m)}</b> – ${esc(g['mode.' + m + '.d'] || '')}</li>`).join('');
      return layout(lang, p, section(t.title.manual, `<p>${esc(w.mIntro)}</p><h2>${esc(w.modes)}</h2><ul>${modes}</ul><h2>${esc(w.keys)}</h2>${w.keyNote ? `<p class="small">${esc(w.keyNote)}</p>` : ''}<div class="manual-keys" lang="nl">${controlsOverviewHtml().replace(/^<h3>Bediening<\/h3>/, '')}</div>
<h2>${esc(w.mp)}</h2><p>${esc(w.mpText)}</p><h2>${esc(w.tips)}</h2><ul>${w.tipList.map(x => `<li>${esc(x)}</li>`).join('')}</ul><p><a href="${url(lang, 'requirements')}">${esc(t.title.requirements)}</a> · <a href="${url(lang, 'downloads')}">${esc(t.title.downloads)}</a> · <a href="${url(lang, 'support')}">${esc(t.title.support)}</a></p>`)); }
    case 'shop': return layout(lang, p, section(t.title.shop, `<p>${esc(t.shopText)}</p><div id="rw-app" data-view="shop"></div>`), { dynamic: true });
  }
}

for (const lang of LANGS) for (const p of PAGES) { const dir = path.join(OUT, lang, p === 'home' ? '' : p); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, 'index.html'), page(lang, p)); }
// taalonafhankelijke ingangen: / , /account/ , /shop/ , /admin/ (links in e-mails wijzen naar /account/#...)
const redirect = (target) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>RailWorld Europe</title><link rel="stylesheet" href="/assets/site.css"><script type="module" src="/assets/lang.js"></script></head><body data-target="${target}"><main class="center"><h1>RailWorld Europe</h1><p>${LANGS.map(l => `<a class="btn" href="/${l}/${target}">${LANG_NAMES[l]}</a>`).join(' ')}</p></main></body></html>`;
fs.writeFileSync(path.join(OUT, 'index.html'), redirect(''));
for (const d of ['account', 'shop']) { fs.mkdirSync(path.join(OUT, d), { recursive: true }); fs.writeFileSync(path.join(OUT, d, 'index.html'), redirect(d + '/')); }
fs.writeFileSync(path.join(OUT, '404.html'), `<!doctype html><html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>404 – RailWorld Europe</title><link rel="stylesheet" href="/assets/site.css"></head><body><main class="center"><h1>404</h1><p><a class="btn" href="/">RailWorld Europe</a></p></main></body></html>`);
// beheerpaneel (Control Center 2.0) – Nederlandstalig, eigen script
fs.mkdirSync(path.join(OUT, 'admin'), { recursive: true });
fs.writeFileSync(path.join(OUT, 'admin', 'index.html'), `<!doctype html><html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Control Center – RailWorld Europe</title><link rel="stylesheet" href="/assets/site.css"><link rel="stylesheet" href="/assets/admin.css"><script type="module" src="/assets/admin.js"></script></head><body class="admin"><header class="top"><a class="brand" href="/admin/"><img src="/assets/icon.svg" alt="" width="28" height="28"><span>Control Center 4.0</span></a><nav class="main-nav" id="tabs"></nav><a class="btn small" href="/nl/account/">Account</a></header><main id="main"><div id="admin">Laden…</div></main></body></html>`);
for (const f of fs.readdirSync(path.join(HERE, 'assets'))) fs.copyFileSync(path.join(HERE, 'assets', f), path.join(OUT, 'assets', f));
fs.writeFileSync(path.join(OUT, 'robots.txt'), 'User-agent: *\nDisallow: /admin/\nDisallow: /play/\nDisallow: /api/\nDisallow: /dl/\n');
fs.writeFileSync(path.join(OUT, 'build.json'), JSON.stringify({ version: VERSION, facts: FACTS, screenshots: shots.filter(s => !s.missing).length, built: new Date().toISOString() }, null, 1));
console.log('website gebouwd:', OUT, FACTS, shots.filter(s => !s.missing).length, 'schermafbeeldingen');
