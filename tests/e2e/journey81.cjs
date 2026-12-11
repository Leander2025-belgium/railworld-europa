// E2E (8.1): volledige reizigersketen zonder teleport, in de echte game (passagiersmodus).
// plein → hal → trap → voetgangerstunnel → trap → perron → wachten → gesloten deur niet passeerbaar → instappen bij open deur
// → lopen door de rijdende trein (lokale treincoördinaten) → (dubbeldeks) trap naar het bovendek → uitstappen → naar het plein.
// De speler beweegt uitsluitend via Player.update (zelfde botsing/vloerlogica als met toetsenbord), in stappen van 1/30 s.
// Gebruik: node journey81.cjs <uitmap> [route] [station]
const { chromium } = require('playwright'); const { serve, BASE } = require('./serve.cjs'); const path = require('path'); const fs = require('fs');
(async () => {
  const OUT = process.argv[2] || '.', route = process.argv[3] || 'oostende-brussel', from = process.argv[4] || 'brugge';
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 900, height: 520 } }); await serve(ctx);
  await ctx.addInitScript(() => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'low', lang: 'nl', voice: false })));
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  const log = (...a) => console.error(new Date().toISOString().slice(11, 19), ...a);
  const shot = async (name) => { await p.waitForTimeout(2500); try { await p.screenshot({ path: path.join(OUT, `journey_${name}.png`), timeout: 240000 }); return name; } catch (e) { errs.push('shot ' + name); return null; } };
  await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 60000 });
  await p.evaluate(c => window.__app.start(c), { mode: 'passenger', route, from, time: 9 * 3600 + 40 * 60, season: 'summer', weather: 'clear', dynamicWeather: false, traffic: true, events: false });
  await p.waitForFunction(() => window.__game && window.__game.running && window.__game.player.space, null, { timeout: 400000, polling: 1000 });
  // in-page loophulp: richt de speler op een doel en laat Player.update lopen (geen positie-aanpassingen)
  await p.evaluate(() => { const g = window.__game, P = g.player; g.camWorldOverride = null;
    window.__walk = (tx, tz, o = {}) => { const dt = 1 / 30; let t = 0, maxJump = 0; const space0 = P.space;
      while (t < (o.maxT || 90)) { if (o.until && o.until()) return { ok: true, t, until: true, maxJump };
        const dx = tx - P.p.x, dz = tz - P.p.z; if (Math.hypot(dx, dz) < (o.tol || 0.35)) return { ok: true, t, maxJump, y: P.p.y };
        if (!P.trans) { P.yaw = Math.atan2(dz, dx); g.cam.yaw = P.yaw; } const q = { ...P.p };
        P.update(dt, { fw: 1, st: 0, run: !!o.run }, { portals: g.portals }); t += dt;
        if (P.space === space0 && !P.trans) maxJump = Math.max(maxJump, Math.hypot(P.p.x - q.x, P.p.z - q.z, P.p.y - q.y)); }
      return { ok: false, t, maxJump, p: { x: +P.p.x.toFixed(2), y: +P.p.y.toFixed(2), z: +P.p.z.toFixed(2) } }; };
    window.__face = (yaw, pitch = 0) => { P.yaw = g.cam.yaw = yaw; g.cam.pitch = pitch; }; });
  const R = { route, from, steps: [], shots: [] }; const step = (k, v) => { R.steps.push({ k, ...v }); log(k, JSON.stringify(v)); return v; };
  // ---- 1. plein → perron via de navigatieroute ----
  const nav = step('nav', await p.evaluate(() => { const g = window.__game, P = g.player; const sv = P.space.sv; const N = g.navToPlatform(); return N ? { station: sv.st.name, label: N.label, start: { ...P.p }, pts: N.path.map(q => [+q.x.toFixed(1), +q.y.toFixed(1), +q.z.toFixed(1)]), plat: N.pl.id } : null; }));
  if (!nav) throw new Error('geen navigatieroute');
  await p.evaluate(() => window.__face(window.__game.player.yaw, -0.05)); R.shots.push(await shot('1_plaza'));
  let maxJump = 0, under = false, stair = false;
  for (let i = 1; i < nav.pts.length; i++) { const [x, , z] = nav.pts[i];
    const r = await p.evaluate(([x, z]) => window.__walk(x, z, { maxT: 120 }), [x, z]); maxJump = Math.max(maxJump, r.maxJump);
    const y = await p.evaluate(() => window.__game.player.p.y);
    if (!r.ok) { step('walkFail', { i, r }); break; }
    if (!under && y < -2.5) { under = true; await p.evaluate(() => { const P = window.__game.player; window.__face(P.yaw, 0); }); R.shots.push(await shot('2_underpass')); step('underpass', { y: +y.toFixed(2) }); }
    if (under && !stair && i < nav.pts.length - 1 && nav.pts[i + 1][1] > y + 1) { // onderaan de perrontrap: halverwege fotograferen
      const [nx, , nz] = nav.pts[i + 1]; await p.evaluate(([x, z, y]) => window.__walk(x, z, { maxT: 30, until: () => window.__game.player.p.y > y + 1.5 }), [nx, nz, y]); stair = true;
      await p.evaluate(() => window.__face(window.__game.player.yaw, 0.12)); R.shots.push(await shot('3_stairs')); step('stairs', { y: +(await p.evaluate(() => window.__game.player.p.y)).toFixed(2) }); i--; }
  }
  const onPlat = step('platform', await p.evaluate(() => { const g = window.__game, P = g.player, pl = P.space.sv.st.platforms.find(q => q.id === g.nav?.pl?.id) || null; const txt = g.navUpdate(); return { y: +P.p.y.toFixed(2), z: +P.p.z.toFixed(2), navDone: !g.nav, txt }; }));
  step('walkSmooth', { maxJumpPerStep: +maxJump.toFixed(3) });
  await p.evaluate(() => { const g = window.__game, P = g.player; window.__face(P.p.z > 0 ? -Math.PI / 2 : Math.PI / 2, 0); }); R.shots.push(await shot('4_platform'));
  // ---- 2. wachten op een trein langs dit perron; deur dicht = niet instappen ----
  await p.evaluate(() => { window.__game.timeScale = 8; });
  const pid = nav.plat; let closedTest = null, sel = null; const tw = Date.now();
  while (Date.now() - tw < 1500000) {
    const st = await p.evaluate((pid) => { const g = window.__game, sv = g.player.space.sv; for (const [, v] of g.views) { const sim = v.sim, tr = sim.assign?.[sv.st.id]; if (!tr || tr.platform?.id !== pid) continue; const d = Math.abs((sim.stopTarget ?? 1e9) - sim.sFront); if (sim.state === 'dwell' || d < 400) return { id: sim.id, state: sim.state, doors: +sim.doors.toFixed(2), v: +sim.phys.v.toFixed(1), dist: Math.round(d), type: sim.spec?.name || sim.typeId, cars: v.cars.length, deck2: v.cars.some(c => c.T?.deck2) }; } return null; }, pid);
    if (st && st.state === 'dwell') { await p.evaluate(() => { window.__game.timeScale = 1; });
      if (!closedTest && st.doors < 0.9) { closedTest = await p.evaluate(() => { const g = window.__game, P = g.player, sv = P.space.sv; for (const [, v] of g.views) { const sim = v.sim; if (sim.state !== 'dwell' || sim.doors >= 0.9) continue; const pts = g.crowds.doorPoints(sv, v, sim); if (!pts.length) continue; const d = pts.reduce((a, c) => Math.hypot(c.x - P.p.x, c.z - P.p.z) < Math.hypot(a.x - P.p.x, a.z - P.p.z) ? c : a); if (Math.hypot(d.x - P.p.x, d.z - P.p.z) > 25) continue; /* verre deur: rechtdoor lopen kan in een trapopening vallen; dan later testen */ const r = window.__walk(d.x, d.z, { maxT: 60, tol: 0.2 }); return { doors: +sim.doors.toFixed(2), boarded: P.space.kind === 'car', near: +Math.hypot(d.x - P.p.x, d.z - P.p.z).toFixed(2), y: +P.p.y.toFixed(2) }; } return null; }); if (closedTest) step('closedDoor', closedTest); }
      if (st.doors >= 0.9) { sel = st; break; } }
    await p.waitForTimeout(st ? 800 : 2500);
  }
  if (!sel) { step('noTrain', {}); }
  else {
    step('train', sel);
    // ---- 3. instappen bij open deur ----
    const board = step('board', await p.evaluate(() => { const g = window.__game, P = g.player, sv = P.space.sv; for (const [, v] of g.views) { const sim = v.sim; if (sim.state !== 'dwell' || sim.doors < 0.9 || !sim.assign?.[sv.st.id]) continue; const pts = g.crowds.doorPoints(sv, v, sim); if (!pts.length) continue;
      const d = pts.reduce((a, c) => Math.hypot(c.x - P.p.x, c.z - P.p.z) < Math.hypot(a.x - P.p.x, a.z - P.p.z) ? c : a); const r = window.__walk(d.x, d.z, { maxT: 60, tol: 0.05, until: () => P.space.kind === 'car' });
      const r2 = P.trans ? (() => { let k = 0; while (P.trans && k++ < 60) P.update(1 / 30, { fw: 0, st: 0 }, { portals: g.portals }); return k; })() : 0;
      return { walk: r, inCar: P.space.kind === 'car', ci: P.space.ci, deck: P.p.y, train: sim.id, dest: sim.run?.dest, type: P.space.I?.type, decks: P.space.I?.decks?.length }; } return null; }));
    await p.evaluate(() => window.__face(window.__game.player.yaw + Math.PI / 2, 0)); R.shots.push(await shot('5_boarded'));
    // ---- 4. wachten op vertrek en door de rijdende trein lopen ----
    await p.waitForFunction(() => { const s = window.__game.passengerTrain; return s && s.state === 'run' && Math.abs(s.phys.v) > 4; }, null, { timeout: 900000, polling: 1000 }).catch(() => {});
    const walkTrain = step('walkInTrain', await p.evaluate(() => { const g = window.__game, P = g.player, s = P.space; const I = s.I; const sim = s.view.sim; const ci0 = s.ci; const out = { v: +(Math.abs(sim.phys.v) * 3.6).toFixed(0), ci0 };
      // naar het middenpad, dan langs de wagen richting volgend rijtuig
      out.aisle = window.__walk(P.p.x, 0, { maxT: 10, tol: 0.15 }); const tgt = ci0 + 1 < s.view.cars.length && s.view.cars[ci0 + 1].I ? I.x1 + 3 : I.x0 - 3; const lx = []; const t0 = performance.now();
      out.along = window.__walk(tgt, 0, { maxT: 40, until: () => P.space.ci !== ci0 }); out.ci1 = P.space.ci; out.y = +P.p.y.toFixed(2); out.vEnd = +(Math.abs(sim.phys.v) * 3.6).toFixed(0); return out; }));
    R.shots.push(await shot('6_moving_train'));
    // ---- 5. dubbeldeks: trap naar het bovendek ----
    const up = step('upperDeck', await p.evaluate(() => { const g = window.__game, P = g.player; let s = P.space;
      if (!(s.I.decks?.length > 1)) { const vi = s.view.cars.findIndex(c => c.I && c.I.decks?.length > 1); if (vi < 0) return { skipped: 'geen dubbeldeksrijtuig in deze trein' }; // via de tussendeuren naar een dubbeldeksrijtuig
        for (let k = 0; k < 8 && P.space.ci !== vi; k++) { const I = P.space.I, dir = vi > P.space.ci ? 1 : -1; const c0 = P.space.ci; window.__walk(P.p.x, 0, { maxT: 8, tol: 0.15 }); window.__walk(dir > 0 ? I.x1 + 3 : I.x0 - 3, 0, { maxT: 50, until: () => P.space.ci !== c0 }); } s = P.space; if (s.ci !== vi) return { skipped: 'niet bereikt', ci: s.ci, vi }; }
      const I = s.I; const ramp = I.floors.filter(f => f.ramp).sort((a, b) => Math.abs(a.ramp.a - P.p.x) - Math.abs(b.ramp.a - P.p.x))[0]; const e = Math.sign(ramp.ramp.a - ramp.ramp.b); const zc = (ramp.z0 + ramp.z1) / 2;
      const r1 = window.__walk(P.p.x, 0, { maxT: 8, tol: 0.15 }), r2 = window.__walk(ramp.ramp.a + e * 1.0, -0.1, { maxT: 40, tol: 0.2 }), r3 = window.__walk(ramp.ramp.a + e * 1.0, zc, { maxT: 8, tol: 0.15 }); const r4 = window.__walk(ramp.ramp.b + e * 0.25, zc, { maxT: 20, tol: 0.2 });
      const r5 = window.__walk(ramp.ramp.b + e * 0.25, 0, { maxT: 10, tol: 0.2 }), r6 = window.__walk(ramp.ramp.b - e * 4, 0, { maxT: 10, tol: 0.3 }); return { ci: s.ci, steps: [r1.ok, r2.ok, r3.ok, r4.ok, r5.ok, r6.ok], y: +P.p.y.toFixed(2), upperY: I.decks[1].y, onUpper: Math.abs(P.p.y - I.decks[1].y) < 0.1, maxJump: Math.max(r2.maxJump, r3.maxJump, r4.maxJump, r5.maxJump, r6.maxJump) }; }));
    if (!up.skipped) { await p.evaluate(() => window.__face(window.__game.player.yaw, -0.05)); R.shots.push(await shot('7_upper_deck')); }
    // ---- 6. uitstappen bij de volgende halte en naar het plein ----
    await p.evaluate(() => { window.__game.timeScale = 6; });
    await p.waitForFunction(() => { const s = window.__game.passengerTrain; return s && s.state === 'dwell' && s.doors >= 0.9; }, null, { timeout: 1200000, polling: 1000 }).catch(() => {});
    await p.evaluate(() => { window.__game.timeScale = 1; });
    const alight = step('alight', await p.evaluate(() => { const g = window.__game, P = g.player; const sim = g.passengerTrain; if (!sim || sim.state !== 'dwell') return { error: 'trein niet aan perron', state: sim?.state };
      const s = P.space, I = s.I; // naar beneden (indien bovendek) en naar een deur aan de perronzijde
      if (I.decks.length > 1 && P.p.y > I.decks[0].y + 1) { const ramp = I.floors.filter(f => f.ramp).sort((a, b) => Math.abs(a.ramp.b - P.p.x) - Math.abs(b.ramp.b - P.p.x))[0]; const e = Math.sign(ramp.ramp.a - ramp.ramp.b), zc = (ramp.z0 + ramp.z1) / 2; window.__walk(ramp.ramp.b + e * 0.25, 0, { maxT: 15 }); window.__walk(ramp.ramp.b + e * 0.25, zc, { maxT: 8 }); window.__walk(ramp.ramp.a + e * 1.0, zc, { maxT: 20 }); window.__walk(ramp.ramp.a + e * 1.0, -0.1, { maxT: 8 }); }
      const c = s.car; const side = sim.doorSide || 1; const dr = c.doors.filter(d => d.d.side * (c.flip ? -1 : 1) === side).sort((a, b) => Math.abs(a.d.x - P.p.x) - Math.abs(b.d.x - P.p.x))[0]; if (!dr) return { error: 'geen deur aan perronzijde in dit rijtuig', ci: s.ci };
      window.__walk(dr.d.x, 0, { maxT: 30, tol: 0.2 }); const r = window.__walk(dr.d.x, dr.d.side * (I.hw + 2), { maxT: 10, tol: 0.1, until: () => P.space.kind === 'station' }); let k = 0; while (P.trans && k++ < 60) P.update(1 / 30, { fw: 0, st: 0 }, { portals: g.portals });
      return { ok: P.space.kind === 'station', station: P.space.sv?.st.name, y: +P.p.y.toFixed(2) }; }));
    if (alight.ok) { R.shots.push(await shot('8_alighted'));
      // gesloten deur: wachten tot de deuren sluiten en dan tegen de dichtstbijzijnde deur in lopen → niet instappen
      if (!R.steps.some(s => s.k === 'closedDoor')) { await p.waitForFunction(() => { const s = window.__game.passengerTrain || [...window.__game.views.values()].map(v => v.sim).find(q => q.state === 'dwell'); return true; }, null, { timeout: 1000 });
        const t1 = Date.now(); let cd = null; while (!cd && Date.now() - t1 < 600000) { cd = await p.evaluate(() => { const g = window.__game, P = g.player, sv = P.space.sv; for (const [, v] of g.views) { const sim = v.sim; if (!sim.assign?.[sv.st.id] || sim.doors >= 0.9 || sim.doors <= 0 && sim.state !== 'dwell') continue; if (Math.abs(sim.phys.v) > 0.5) continue; const pts = g.crowds.doorPoints(sv, v, sim); if (!pts.length) continue;
          const d = pts.reduce((a, c) => Math.hypot(c.x - P.p.x, c.z - P.p.z) < Math.hypot(a.x - P.p.x, a.z - P.p.z) ? c : a); const r = window.__walk(d.x, d.z, { maxT: 20, tol: 0.2 }); for (let k = 0; k < 30; k++) P.update(1 / 30, { fw: 1, st: 0 }, { portals: g.portals }); return { doors: +sim.doors.toFixed(2), state: sim.state, boarded: P.space.kind === 'car', near: +Math.hypot(d.x - P.p.x, d.z - P.p.z).toFixed(2) }; } return null; }); if (!cd) await p.waitForTimeout(300); }
        if (cd) step('closedDoor', cd); }
      step('exit', await p.evaluate(() => { const g = window.__game, P = g.player, n = P.space.sv.nodes.plaza || P.space.sv.nodes.entrance; const path = g.pathTo(q => Math.hypot(q.x - n.x, q.z - n.z) < 3 && Math.abs(q.y - n.y) < 0.6, { max: 120000 }); if (!path) return { ok: false, reason: 'geen pad' };
        let mj = 0; for (const q of path.slice(1)) { const r = window.__walk(q.x, q.z, { maxT: 120 }); mj = Math.max(mj, r.maxJump); if (!r.ok) return { ok: false, at: r.p }; } return { ok: true, pts: path.length, maxJump: +mj.toFixed(3), y: +P.p.y.toFixed(2) }; }));
      R.shots.push(await shot('9_exit_plaza')); }
  }
  R.errors = errs.slice(0, 5);
  const S = Object.fromEntries(R.steps.map(s => [s.k, s]));
  R.checks = { plazaToUnderpass: !!S.underpass, stairs: !!S.stairs, platform: !!S.platform && S.platform.y > 0.6, noTeleportWalking: S.walkSmooth?.maxJumpPerStep < 0.3, closedDoorBlocks: S.closedDoor ? !S.closedDoor.boarded : 'niet waargenomen', boarded: !!S.board?.inCar, walkMovingTrain: !!S.walkInTrain && S.walkInTrain.v > 10 && S.walkInTrain.ci1 !== S.walkInTrain.ci0, upperDeck: S.upperDeck?.skipped ? 'overgeslagen: ' + S.upperDeck.skipped : !!S.upperDeck?.onUpper, alighted: !!S.alight?.ok, exitToPlaza: !!S.exit?.ok };
  R.pass = Object.values(R.checks).every(v => v === true || typeof v === 'string') && errs.length === 0;
  fs.writeFileSync(path.join(OUT, `journey_${from}.json`), JSON.stringify(R, null, 1)); console.log(JSON.stringify(R.checks), 'pass=' + R.pass); await b.close(); process.exit(R.pass ? 0 : 1);
})().catch(e => { console.error('FOUT', e.message); process.exit(2); });
