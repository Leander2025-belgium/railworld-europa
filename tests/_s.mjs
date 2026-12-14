import fs from 'fs'; import { Route } from '../src/world/routeCore.js'; import { CityData } from '../src/city/cityData.js';
const R = new Route(JSON.parse(fs.readFileSync('data/routes/oostende-brussel.json', 'utf8'))); const C = new CityData('oostende', JSON.parse(fs.readFileSync('data/world/city/oostende.json', 'utf8')), R);
const st = R.stations.find(s => s.id === 'oostende'); const p = R.pos(st.s, 0, 0, {}); console.log('station s', st.s, 'pos', Math.round(p.x), Math.round(p.z), 'platLen', st.platLen);
const bs = C.buildings.filter(b => Math.hypot(b.cx - p.x, b.cz - p.z) < 400 && (b.cls === 'train_station' || /station/i.test(b.n || '') || b.h > 15 || b.blocked)).slice(0, 30);
for (const b of bs) console.log(b.id, b.cls, b.sub, JSON.stringify(b.n), 'h', b.h, 'lv', b.lv, 'roof', b.rs, b.rh, 'c', Math.round(b.cx), Math.round(b.cz), 'pts', b.P.length, 'blk', b.blocked);
console.log(Object.keys(C.buildings[0]).join(','));
const b = C.buildings.find(b => b.id === 22156); const n = R.nearest(b.cx, b.cz, 300); console.log('fp centre s', n && n.s.toFixed(0), 'lat', n && n.lat.toFixed(0), 'area', Math.round(b.area));
const loc = b.P.map(([x, z]) => { const q = R.nearest(x, z, 400); return q ? [Math.round(q.s - st.s), Math.round(q.lat)] : null; }); console.log(JSON.stringify(loc));
console.log('route stations', R.stations.slice(0,2).map(s => s.id + ':' + s.s), 'platLen', st.platLen, Object.keys(st).join(','));
