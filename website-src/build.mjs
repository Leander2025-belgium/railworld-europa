// Bouwt de statische website (website/) in NL/EN/FR/DE uit deze bron. Geen inline scripts (strikte CSP); dynamische
// delen (account, licenties, downloads, status, nieuws, support, winkel) laden site.js/account.js die de API aanspreken.
// Gebruik: node website-src/build.mjs     (getallen komen uit de gamedata, schermafbeeldingen uit website-src/screenshots.json)
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import { LANGS, LANG_NAMES, PAGES, NAV, T } from './i18n.mjs'; import { UI } from './ui.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url)); const ROOT = path.resolve(HERE, '..'); const OUT = path.join(ROOT, 'website');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const J = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));

// feiten uit de gamedata (nooit met de hand)
const routes = J('data/routes/index.json').routes; const trains = J('data/trains.json').trains;
const countries = new Set(routes.flatMap(r => r.countries || [r.country]).filter(Boolean));
const FACTS = { routes: routes.length, trains: trains.length, countries: countries.size };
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
fs.writeFileSync(path.join(OUT, 'admin', 'index.html'), `<!doctype html><html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Control Center – RailWorld Europe</title><link rel="stylesheet" href="/assets/site.css"><link rel="stylesheet" href="/assets/admin.css"><script type="module" src="/assets/admin.js"></script></head><body class="admin"><header class="top"><a class="brand" href="/admin/"><img src="/assets/icon.svg" alt="" width="28" height="28"><span>Control Center 2.0</span></a><nav class="main-nav" id="tabs"></nav><a class="btn small" href="/nl/account/">Account</a></header><main id="main"><div id="admin">Laden…</div></main></body></html>`);
for (const f of fs.readdirSync(path.join(HERE, 'assets'))) fs.copyFileSync(path.join(HERE, 'assets', f), path.join(OUT, 'assets', f));
fs.writeFileSync(path.join(OUT, 'robots.txt'), 'User-agent: *\nDisallow: /admin/\nDisallow: /play/\nDisallow: /api/\nDisallow: /dl/\n');
fs.writeFileSync(path.join(OUT, 'build.json'), JSON.stringify({ version: VERSION, facts: FACTS, screenshots: shots.filter(s => !s.missing).length, built: new Date().toISOString() }, null, 1));
console.log('website gebouwd:', OUT, FACTS, shots.filter(s => !s.missing).length, 'schermafbeeldingen');
