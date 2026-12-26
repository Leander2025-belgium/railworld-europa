// RC2: geheugenlek bij een nieuwe rit zonder herladen (overstap, keren, job vanuit de RailPhone, save laden).
// Oorzaken die hier afgedekt worden: globale floating-origin-set en globale event-bus hielden de vorige rit vast.
import test from 'node:test'; import assert from 'node:assert/strict';
import * as THREE from 'three';
import { anchor, anchoredCount, unanchorTree } from '../src/world/origin.js';
import { bus, listenOn } from '../src/core/util.js';

test('origin: unanchorTree laat alle verankerde objecten van een scène los en spaart de scène die blijft', () => {
  const base = anchoredCount(); const oud = new THREE.Scene(), nieuw = new THREE.Scene();
  for (let i = 0; i < 5; i++) { const g = new THREE.Group(); oud.add(g); anchor(g, i * 10, 0); const c = new THREE.Object3D(); g.add(c); anchor(c, 1, 1); }
  const k = new THREE.Group(); nieuw.add(k); anchor(k, 5, 5);
  assert.equal(anchoredCount(), base + 11);
  assert.equal(unanchorTree(oud, nieuw), 10); assert.equal(anchoredCount(), base + 1);
  assert.equal(unanchorTree(nieuw, nieuw), 0, 'keep beschermt de nieuwe wereld'); assert.equal(unanchorTree(nieuw), 1); assert.equal(anchoredCount(), base);
});

test('bus: abonnementen via listenOn horen bij de rit en worden bij dispose opgezegd', () => {
  const offs = []; const game = { listen(ev, fn) { const o = bus.on(ev, fn); offs.push(o); return o; } };
  let n = 0; listenOn(game, 'rc2:test', () => n++); listenOn(game, 'rc2:test', () => n++);
  bus.emit('rc2:test'); assert.equal(n, 2);
  for (const o of offs) o(); bus.emit('rc2:test'); assert.equal(n, 2, 'na opzeggen geen oproepen meer');
  assert.equal(bus.h.get('rc2:test').size, 0, 'geen achtergebleven handlers (die hielden de oude rit vast)');
  let m = 0; const off = listenOn({}, 'rc2:test2', () => m++); bus.emit('rc2:test2'); off(); bus.emit('rc2:test2'); assert.equal(m, 1, 'zonder game.listen: gewone bus.on');
});
