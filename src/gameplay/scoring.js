// Rijrapport: stiptheid, veiligheid, energie en comfort (0–100), XP en virtueel salaris.
export class DriveReport {
  constructor(sim, mode) { this.sim = sim; this.mode = mode; this.stops = []; this.events = []; this.overspeed = 0; this.spad = 0; this.pzb = 0; this.emerg = 0; this.sifa = 0; this.startE = 0; this.startOdo = sim ? sim.odometer || 0 : 0; this.start = Date.now(); this.comfort0 = sim ? sim.phys.comfortPenalty : 0; this.hardBrake = 0; }
  snapshot() { const { sim, ...o } = this; return JSON.parse(JSON.stringify(o)); } // 9.7.1: rapport loopt door over delen van een doorgaande dienst en in saves
  restore(o) { if (o) { const sim = this.sim; Object.assign(this, o); this.sim = sim; } }
  stop(name, delay, err) { this.stops.push({ name, delay, err }); }
  ev(kind, txt) { this.events.push({ kind, txt }); if (kind === 'spad') this.spad++; if (kind === 'pzb') this.pzb++; if (kind === 'emergency') this.emerg++; if (kind === 'sifa') this.sifa++; }
  compute() {
    const s = this.sim; const km = Math.max(0.1, ((s?.odometer || 0) - this.startOdo) / 1000);
    const punct = this.stops.length ? this.stops.reduce((a, x) => a + (x.delay <= 60 ? 100 : x.delay <= 180 ? 75 : x.delay <= 300 ? 50 : 20), 0) / this.stops.length : 100;
    const acc = this.stops.length ? this.stops.reduce((a, x) => a + (Math.abs(x.err) < 2 ? 100 : Math.abs(x.err) < 6 ? 80 : Math.abs(x.err) < 15 ? 55 : 25), 0) / this.stops.length : 100;
    const safety = Math.max(0, 100 - this.spad * 60 - this.pzb * 25 - this.emerg * 8 - this.sifa * 15 - this.overspeed * 0.8);
    const net = s ? (s.phys.energyIn - s.phys.energyRegen) : 0; const perKm = net / km; const ref = (s?.spec.phys.massT || 400) * 0.028; const energy = Math.max(0, Math.min(100, 100 - (perKm - ref) / ref * 60));
    const comfort = Math.max(0, 100 - ((s?.phys.comfortPenalty || 0) - this.comfort0) * 6 - this.hardBrake * 5);
    const total = Math.round(punct * 0.3 + acc * 0.15 + safety * 0.3 + energy * 0.12 + comfort * 0.13);
    const xp = Math.round(total * km / 8 + this.stops.length * 10); const pay = Math.round(km * 0.9 + this.stops.length * 4 + total * 0.5);
    return { km, punct: Math.round(punct), accuracy: Math.round(acc), safety: Math.round(safety), energy: Math.round(energy), comfort: Math.round(comfort), total, kwh: net, perKm, xp, pay, stops: this.stops, events: this.events, stars: total > 88 ? 3 : total > 70 ? 2 : total > 45 ? 1 : 0 };
  }
}
