// 9.2: importprocedure voor eigen opnames (WAV/FLAC/MP3/M4A) – licentiecontrole, conversie, manifest met checksums
import test from 'node:test'; import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'child_process'; import fs from 'fs'; import os from 'os'; import path from 'path';
const has = spawnSync('ffmpeg', ['-version']).status === 0;
test('importeert alle vier formaten, weigert NC/SA, schrijft checksums', { skip: !has && 'ffmpeg ontbreekt' }, () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'snd-')), out = path.join(d, 'out'), src = path.join(d, 'src'); fs.mkdirSync(src);
  const gen = (f, hz) => execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', `sine=frequency=${hz}:duration=3`, path.join(src, f)]);
  gen('a.wav', 220); gen('b.flac', 330); gen('c.mp3', 440); gen('d.m4a', 550); gen('e.wav', 660); gen('f.wav', 770);
  const list = { sounds: [
    { file: 'a.wav', id: 'traction_motor', loop: true, dur: 2, license: 'eigen-opname', author: 'test' },
    { file: 'b.flac', id: 'compressor', loop: true, license: 'CC0-1.0', author: 'test' },
    { file: 'c.mp3', id: 'doors_close', license: 'CC-BY-4.0', author: 'test', url: 'https://example.invalid/x' },
    { file: 'd.m4a', id: 'brake_squeal', license: 'PD', author: 'test' },
    { file: 'e.wav', id: 'nc_test', license: 'CC-BY-NC-4.0', author: 'test' },
    { file: 'f.wav', id: 'sa_test', license: 'CC-BY-SA-4.0', author: 'test' }] };
  fs.writeFileSync(path.join(d, 'list.json'), JSON.stringify(list));
  const r = spawnSync('python3', ['tools/assets/import_sounds.py', src, '--list', path.join(d, 'list.json')], { env: { ...process.env, RW_AUDIO_OUT: out }, encoding: 'utf8' });
  assert.equal(r.status, 1, 'fouten gemeld'); assert.match(r.stdout, /4 geïmporteerd, 2 fouten/); assert.match(r.stdout, /NC/); assert.match(r.stdout, /share-alike/);
  const man = JSON.parse(fs.readFileSync(path.join(out, 'manifest.json'), 'utf8'));
  assert.deepEqual(man.sounds.map(s => s.id).sort(), ['brake_squeal', 'compressor', 'doors_close', 'traction_motor']);
  for (const s of man.sounds) { assert.ok(fs.existsSync(path.join(out, s.file))); assert.match(s.sha256, /^[0-9a-f]{64}$/); assert.match(s.sourceSha256, /^[0-9a-f]{64}$/); assert.ok(s.changes.length >= 3); }
  assert.ok(man.sounds.find(s => s.id === 'traction_motor').changes.some(c => /crossfade/.test(c)));
  assert.match(fs.readFileSync(path.join(out, 'CREDITS.md'), 'utf8'), /doors_close.*CC-BY-4.0/);
  const c = spawnSync('python3', ['tools/assets/import_sounds.py', '--check'], { env: { ...process.env, RW_AUDIO_OUT: out }, encoding: 'utf8' }); assert.equal(c.status, 0, c.stdout);
  fs.appendFileSync(path.join(out, 'compressor.m4a'), 'x'); const c2 = spawnSync('python3', ['tools/assets/import_sounds.py', '--check'], { env: { ...process.env, RW_AUDIO_OUT: out }, encoding: 'utf8' }); assert.equal(c2.status, 1); assert.match(c2.stdout, /CHECKSUM/);
  fs.rmSync(d, { recursive: true, force: true });
});
