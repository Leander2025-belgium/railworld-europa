// Gedeelde opzet voor Node-tests: bouwt route, infra, interlocking, dienstregeling en verkeer.
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { Route } from '../src/world/routeCore.js';
import { Infra } from '../src/railway/infra.js';
import { Interlocking } from '../src/signalling/interlocking.js';
import { buildDrops } from '../src/traffic/driverAI.js';
import { generateTimetable, makeCatalog } from '../src/traffic/timetable.js';
import { TrafficSim } from '../src/traffic/traffic.js';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const readJSON = p => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
export function buildWorld(id = 'hamburg-hannover') {
  const route = new Route(readJSON(`data/routes/${id}.json`));
  const infra = new Infra(route); const ilk = new Interlocking(infra);
  const ctx = { route, infra, ilk, drops: buildDrops(route), tsr: [], adhesion: 1 };
  const catalog = makeCatalog(readJSON('data/trains.json'));
  return { id, route, infra, ilk, ctx, catalog };
}
export function buildTraffic(w, startTime, opts = {}) {
  if (opts.dayType) w.ctx.dayType = opts.dayType; // 9.8: reizigersvraag volgt het dagtype (zoals game.js)
  const runs = generateTimetable(w.ctx, readJSON(`data/timetables/${w.id || 'hamburg-hannover'}.json`), w.catalog, { seed: 7, dayType: opts.dayType });
  const tr = new TrafficSim(w.ctx, runs, w.catalog, opts); tr.warmStart(startTime); return { runs, tr };
}
