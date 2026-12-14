// 9.0 platformlaag: herkenning per omgeving, opslag-terugval, gastaccount zonder netwerk, licentiesysteem uitgeschakeld.
import test from 'node:test'; import assert from 'node:assert/strict';
import { detectPlatform, platformStorage } from '../src/platform/platform.js';
import { AccountService, ACCOUNTS_ENABLED } from '../src/platform/account.js';
import { licenseStatus, can, LICENSING_ENABLED } from '../src/platform/license.js';
const env = (ua, extra = {}) => ({ navigator: { userAgent: ua, maxTouchPoints: extra.touch || 0, gpu: extra.gpu }, location: extra.loc || { protocol: 'http:', hostname: 'localhost' }, matchMedia: () => ({ matches: !!extra.standalone }), __RW_HOST: extra.host });
test('platform: besturingssysteem en soort', () => {
  assert.equal(detectPlatform(env('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130')).os, 'windows');
  assert.equal(detectPlatform(env('Mozilla/5.0 (X11; Linux x86_64) Chrome/130')).os, 'linux');
  const ipad = detectPlatform(env('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605', { touch: 5 })); assert.equal(ipad.os, 'ios'); assert.equal(ipad.mobile, true);
  const mac = detectPlatform(env('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605')); assert.equal(mac.os, 'macos'); assert.equal(mac.mobile, false);
  assert.equal(detectPlatform(env('Mozilla/5.0 (Linux; Android 14) Mobile Chrome/130')).mobile, true);
  assert.equal(detectPlatform(env('x', { standalone: true })).kind, 'pwa');
  const el = detectPlatform(env('x', { host: { kind: 'electron', os: 'windows' }, loc: { protocol: 'rw:', hostname: 'game' } })); assert.equal(el.kind, 'electron'); assert.equal(el.os, 'windows'); assert.equal(el.origin, 'app'); assert.equal(el.desktopShell, true);
  assert.equal(detectPlatform(env('x', { loc: { protocol: 'https:', hostname: 'play.example.org' } })).origin, 'online');
});
test('opslag: werkt ook zonder localStorage (geheugen)', () => { const s = platformStorage(); s.setItem('a', 1); assert.equal(s.getItem('a'), '1'); s.removeItem('a'); assert.equal(s.getItem('a'), null); });
test('account: lokaal gastprofiel, stabiele id, geen inloggen in 9.0', async () => {
  const mem = new Map(), st = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  const A = new AccountService(st), a = A.current(), b = new AccountService(st).current();
  assert.equal(a.kind, 'guest'); assert.equal(a.id, b.id); assert.equal(A.signedIn, false); assert.equal(ACCOUNTS_ENABLED, false); await assert.rejects(A.signIn());
});
test('licentie: uitgeschakeld, nooit beperkend', () => { assert.equal(LICENSING_ENABLED, false); const s = licenseStatus(); assert.equal(s.enabled, false); assert.equal(s.active, false); assert.equal(can('anything'), true); });
test('9.4 licentie online: interface volgt de rechten van de server (controle zelf gebeurt op de server)', () => {
  globalThis.__RW_ONLINE = { mode: 'online', user: { username: 'x' }, license: { valid: true, type: 'demo', entitlements: ['play', 'route:oostende-brussel', 'train:am96'] } };
  try {
    assert.equal(licenseStatus().active, true); assert.equal(licenseStatus().edition, 'demo');
    assert.equal(can('route:oostende-brussel'), true); assert.equal(can('route:koeln-frankfurt'), false); assert.equal(can('train:am96'), true); assert.equal(can('premium'), false);
    globalThis.__RW_ONLINE.license.entitlements = ['play', 'pack:*', 'train:*']; assert.equal(can('route:koeln-frankfurt'), true); assert.equal(can('pack:DE'), true);
    globalThis.__RW_ONLINE.license.entitlements = []; assert.equal(can('play'), false);
    assert.equal(new AccountService({ getItem: () => null, setItem() { } }).current().kind, 'account');
  } finally { delete globalThis.__RW_ONLINE; }
  assert.equal(can('anything'), true, 'lokaal weer vrij');
});
