// 9.0 detectie van ontbrekende assets en licenties: de repository moet volledig zijn, en de controle moet fouten echt vinden.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { checkAssets, ROOT } from '../tools/assetcheck.mjs';

test('assetcheck: alle verwezen assets aanwezig en met toegestane licentie', () => {
  const R = checkAssets(); assert.deepEqual(R.missing, []); assert.deepEqual(R.licence, []); assert.ok(R.counts.trainModels > 300 && R.counts.routes >= 175);
});

test('assetcheck vindt een ontbrekend bestand en een verkeerde licentie', () => {
  const T = fs.mkdtempSync(path.join(os.tmpdir(), 'rwac-'));
  try {
    for (const d of ['assets/models', 'assets/trains', 'assets/pbr', 'assets/audio', 'data/routes', 'data/world/lc']) fs.mkdirSync(path.join(T, d), { recursive: true });
    const am = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/manifest.json'), 'utf8')); am.assets = am.assets.slice(0, 2); am.assets[1].licence = 'All rights reserved';
    fs.writeFileSync(path.join(T, 'assets/manifest.json'), JSON.stringify(am)); fs.copyFileSync(path.join(ROOT, 'assets/models', am.assets[1].file), path.join(T, 'assets/models', am.assets[1].file));
    if (am.assets[1].lod1) fs.copyFileSync(path.join(ROOT, 'assets/models', am.assets[1].lod1), path.join(T, 'assets/models', am.assets[1].lod1));
    fs.writeFileSync(path.join(T, 'assets/trains/manifest.json'), JSON.stringify({ license: 'CC0-1.0', models: [] }));
    fs.writeFileSync(path.join(T, 'assets/pbr/manifest.json'), JSON.stringify({ license: 'CC0', materials: {} }));
    fs.writeFileSync(path.join(T, 'assets/audio/manifest.json'), JSON.stringify({ sounds: [] }));
    fs.writeFileSync(path.join(T, 'data/routes/index.json'), JSON.stringify({ routes: [] })); fs.writeFileSync(path.join(T, 'data/trains.json'), JSON.stringify({ trains: [] }));
    fs.writeFileSync(path.join(T, 'assets/LICENSES.md'), 'x');
    const R = checkAssets(T);
    assert.ok(R.missing.some(m => m.file.endsWith(am.assets[0].file)), 'ontbrekend model niet gevonden'); assert.equal(R.licence.length, 1); assert.equal(R.ok, false);
  } finally { fs.rmSync(T, { recursive: true, force: true }); }
});
