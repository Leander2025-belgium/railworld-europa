// RailWorld Europe 9.4 – platformconfiguratie. Alles komt uit omgevingsvariabelen (zie deploy/.env.example);
// geheime sleutels staan NOOIT in de code of in de repository. In productie weigert de server te starten zonder
// sterke geheimen; de ontwikkelmodus kan uitsluitend lokaal (127.0.0.1) en nooit met NODE_ENV=production.
import fs from 'node:fs';
import crypto from 'node:crypto';
const PKG_VERSION = (() => { try { return JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version; } catch (e) { return '0.0.0'; } })();

const env = process.env;
const num = (k, d) => { const v = env[k]; if (v == null || v === '') return d; const n = Number(v); if (!Number.isFinite(n)) throw new Error(`${k} moet een getal zijn`); return n; };
const bool = (k, d = false) => { const v = env[k]; if (v == null || v === '') return d; return /^(1|true|yes|on)$/i.test(v); };
const str = (k, d = '') => (env[k] == null || env[k] === '' ? d : String(env[k]));
// geheim uit omgevingsvariabele of uit een bestand (Docker secrets: X_FILE=/run/secrets/...)
function secret(k) { const f = env[k + '_FILE']; if (f) { try { return fs.readFileSync(f, 'utf8').trim(); } catch (e) { throw new Error(`${k}_FILE onleesbaar: ${e.message}`); } } return str(k); }

export function loadConfig() {
  const production = str('NODE_ENV', 'development') === 'production';
  const devMode = bool('RW_DEV_MODE') && !production;
  const c = {
    production, devMode,
    version: PKG_VERSION, // 9.7.1: uit platform-server/package.json (gesynchroniseerd met tools/version-sync.mjs)
    host: str('API_HOST', production ? '0.0.0.0' : '127.0.0.1'),
    port: num('API_PORT', 8095),
    publicUrl: str('PUBLIC_URL', 'http://localhost:8094').replace(/\/+$/, ''), // website + game (configureerbaar domein)
    apiPublicUrl: str('API_PUBLIC_URL', '').replace(/\/+$/, ''),             // leeg = <PUBLIC_URL>/api
    trustProxy: bool('TRUST_PROXY', production),                             // achter nginx/Cloudflare: X-Forwarded-For en CF-Connecting-IP
    db: { url: secret('DATABASE_URL'), poolMax: num('DB_POOL_MAX', 10), statementTimeoutMs: num('DB_STATEMENT_TIMEOUT_MS', 5000) },
    appSecret: secret('APP_SECRET'),                 // HMAC/sleutelafleiding (min. 32 bytes)
    signingKey: secret('LICENSE_SIGNING_KEY'),       // Ed25519 private sleutel (PEM) voor offline licenties
    cookieSecure: bool('COOKIE_SECURE', production),
    sessionDays: num('SESSION_DAYS', 30), desktopSessionDays: num('DESKTOP_SESSION_DAYS', 90),
    offlineLicenseDays: num('OFFLINE_LICENSE_DAYS', 14),
    mail: { transport: str('MAIL_TRANSPORT', production ? 'smtp' : 'file'), host: str('SMTP_HOST'), port: num('SMTP_PORT', 587), secure: bool('SMTP_SECURE', false),
      user: str('SMTP_USER'), pass: secret('SMTP_PASS'), from: str('MAIL_FROM', 'RailWorld Europe <no-reply@localhost>'), dir: str('MAIL_DIR', './var/mail'), failForTests: !production && bool('MAIL_TEST_FAIL', false) /* 9.7: alleen tests – nooit in productie */ },
    paths: { game: str('GAME_DIR', '../'), website: str('WEBSITE_DIR', '../website'), downloads: str('DOWNLOADS_DIR', './var/downloads'), avatars: str('AVATAR_DIR', './var/avatars'),
      logs: str('LOG_DIR', './var/logs'), backups: str('BACKUP_DIR', './var/backups') },
    serveStatic: bool('SERVE_STATIC', !production),   // ontwikkeling: API serveert ook website en game; productie: nginx doet dat (X-Accel-Redirect)
    accel: bool('USE_X_ACCEL', production),
    storage: { driver: str('ASSET_STORAGE', 'local'), r2: { account: str('R2_ACCOUNT_ID'), bucket: str('R2_BUCKET'), key: str('R2_ACCESS_KEY_ID'), secret: secret('R2_SECRET_ACCESS_KEY'), endpoint: str('R2_ENDPOINT') } },
    deviceQuotaMB: num('DEVICE_STORAGE_QUOTA_MB', 4096),
    payments: { provider: str('PAYMENT_PROVIDER', 'test'), mollieKey: secret('MOLLIE_API_KEY'), stripeKey: secret('STRIPE_SECRET_KEY'), stripeWebhookSecret: secret('STRIPE_WEBHOOK_SECRET'),
      // echte betalingen blijven uit tot de eigenaar dit expliciet zet (en de licenties van alle assets, API's en data gecontroleerd zijn)
      allowLive: str('PAYMENTS_ALLOW_LIVE') === 'yes-i-have-checked-all-commercial-licenses' },
    hub: { enabled: bool('LIVE_HUB', true), wheaterflowUrl: str('WHEATERFLOW_URL'), ovflowUrl: str('OVFLOW_URL') },
    retention: { loginEventsDays: num('RETAIN_LOGIN_EVENTS_DAYS', 90), auditDays: num('RETAIN_AUDIT_DAYS', 365), deletedAccountDays: num('RETAIN_DELETED_ACCOUNT_DAYS', 30), saveVersions: num('SAVE_VERSIONS_KEPT', 20) },
    limits: { bodyKB: num('MAX_BODY_KB', 256), saveKB: num('MAX_SAVE_KB', 2048), avatarKB: num('MAX_AVATAR_KB', 512), rps: num('RATE_LIMIT_RPS', 20), burst: num('RATE_LIMIT_BURST', 60),
      maxConcurrent: num('MAX_CONCURRENT_REQUESTS', 200), routeScale: production ? 1 : num('RATE_LIMIT_ROUTE_SCALE', 1) }, // >1 alleen voor tests (nooit in productie)
    firstAdminToken: secret('FIRST_ADMIN_TOKEN'),   // eenmalige code voor de eerste beheerder (install.sh genereert die)
  };
  if (!c.apiPublicUrl) c.apiPublicUrl = c.publicUrl + '/api';
  validate(c); return c;
}

function validate(c) {
  const errs = [];
  if (!c.db.url) errs.push('DATABASE_URL ontbreekt');
  if (c.production) {
    if (!c.appSecret || Buffer.byteLength(c.appSecret) < 32) errs.push('APP_SECRET ontbreekt of is korter dan 32 tekens');
    if (!c.signingKey) errs.push('LICENSE_SIGNING_KEY ontbreekt (Ed25519 PEM)');
    if (process.env.RW_DEV_MODE && /^(1|true|yes|on)$/i.test(process.env.RW_DEV_MODE)) errs.push('RW_DEV_MODE is verboden in productie');
    if (c.mail.transport === 'smtp' && !c.mail.host) errs.push('SMTP_HOST ontbreekt (of zet MAIL_TRANSPORT=file tijdens het testen)');
  } else {
    // ontwikkeling: tijdelijke geheimen per proces (nooit hardcoded); waarschuwing in het log
    if (!c.appSecret) { c.appSecret = crypto.randomBytes(32).toString('hex'); c._ephemeral = true; }
    if (!c.signingKey) { const { privateKey } = crypto.generateKeyPairSync('ed25519'); c.signingKey = privateKey.export({ type: 'pkcs8', format: 'pem' }); c._ephemeralSigning = true; }
  }
  if (c.payments.provider !== 'test' && !c.payments.allowLive) {
    // testsleutels zijn toegestaan; livesleutels worden geweigerd zolang de eigenaar niet expliciet toestemt
    if (/^live_/.test(c.payments.mollieKey) || /^sk_live_/.test(c.payments.stripeKey)) errs.push('Livebetaalsleutel gevonden terwijl PAYMENTS_ALLOW_LIVE niet gezet is');
  }
  if (errs.length) throw new Error('Configuratiefout:\n - ' + errs.join('\n - '));
}

// publieke sleutel (voor de clients) uit de private ondertekeningssleutel
export function signingPublicKeyPem(c) { return crypto.createPublicKey(c.signingKey).export({ type: 'spki', format: 'pem' }); }
// afgeleide sleutels per doel (HKDF), zodat één APP_SECRET nooit rechtstreeks voor twee doeleinden dient
export function subKey(c, purpose, len = 32) { return Buffer.from(crypto.hkdfSync('sha256', Buffer.from(c.appSecret), Buffer.from('railworld-9.4'), Buffer.from(purpose), len)); }
