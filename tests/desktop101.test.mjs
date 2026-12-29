// 10.1 eindvalidatie: de macOS-app (Build Factory, echte macOS-runner) meldde zich als "linux-deb".
// Gevolg: de updatecontrole zou een Linux-.deb aanbieden met "sudo apt install". De updateserver kent (nog) geen macOS-platform.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const main = fs.readFileSync(new URL('../platform/desktop/main.cjs', import.meta.url), 'utf8');
const line = main.split('\n').find(l => l.startsWith('const PLATFORM_ID'));
const platformId = (platform, env = {}, arch = 'arm64') => new Function('process', line.replace('const PLATFORM_ID =', 'return').replace(/;\s*$/, ''))({ platform, env, arch });

test('10.1 desktop: platform-ID per besturingssysteem (macOS niet meer als linux-deb)', () => {
  assert.equal(platformId('win32'), 'windows-x64');
  assert.equal(platformId('linux', { APPIMAGE: '/x.AppImage' }), 'linux-appimage');
  assert.equal(platformId('linux'), 'linux-deb');
  assert.equal(platformId('darwin'), 'macos-arm64');
});

test('10.1 desktop: geen updatecontrole met een Linux-pakket op macOS; melding in 4 talen', () => {
  const fn = main.slice(main.indexOf('async function checkUpdate'), main.indexOf('// ---------------------------------------------------------------- venster'));
  const mac = fn.indexOf("PLATFORM_ID.startsWith('macos')"), fetchAt = fn.indexOf('/api/update/check');
  assert.ok(mac > 0 && mac < fetchAt, 'macOS wordt vóór de serveraanvraag afgehandeld');
  const i = createRequire(import.meta.url)('../platform/desktop/lib/i18n.cjs');
  assert.equal(i.D.macUpdate?.length, 4); assert.ok(i.D.macUpdate.every(s => s.length > 20));
});
