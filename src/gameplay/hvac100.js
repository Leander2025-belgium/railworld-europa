// 10.0 Cab 5.0 – verwarming, ventilatie en airco (cabine + reizigersruimte), zuiver en headless testbaar.
//
// Model (eerste orde, gedocumenteerde schattingen, niet gemeten per treintype):
//  - cabinetemperatuur T volgt de buitentemperatuur met tijdconstante TAU_LEAK (warmteverlies door wanden/ramen, sneller bij
//    rijden door luchtstroming) en de installatie met maximaal HEAT_KW/COOL_KW thermisch vermogen (warmtecapaciteit CAB_C);
//  - standen: off, vent (alleen ventilatie: buitenlucht, geen verwarming), heat, cool, auto (regelt naar het setpoint, met
//    ontwaseming van de voorruit);
//  - aanslag op de voorruit (fog 0..1): ontstaat bij koud glas (buiten < 10 °C) en vochtige binnenlucht (regen/sneeuw, adem) als
//    er niet ontwasemd wordt; warme droge lucht op de ruit (heat/auto) of ventilatie verwijdert hem;
//  - vermogen: de installatie werkt alleen met energie (hoofdschakelaar in; batterij alleen voor ventilatie). Elektrisch
//    verbruik = thermisch vermogen / COP (verwarming weerstand COP 1, airco COP 2,5) + ventilator; reizigersruimte per rijtuig
//    SALOON_KW maximaal (orde van grootte EN 14750 / leveranciersgegevens: 15–35 kW per rijtuig).
export const MODES = ['off', 'vent', 'heat', 'cool', 'auto'];
export const HEAT_KW = 4, COOL_KW = 3, FAN_KW = 0.3, CAB_C = 60, TAU_LEAK = 900, SALOON_KW = 25;

export class CabClimate {
  constructor({ outside = 12, mode = 'auto', setpoint = 21, cars = 1 } = {}) { this.mode = MODES.includes(mode) ? mode : 'auto'; this.setpoint = setpoint; this.T = outside; this.fog = 0; this.cars = cars; this.kw = 0; this.heatKW = 0; this.saloonKW = 0; }
  cycle() { this.mode = MODES[(MODES.indexOf(this.mode) + 1) % MODES.length]; return this.mode; }
  setSetpoint(v) { this.setpoint = Math.max(16, Math.min(26, v)); return this.setpoint; }
  // env: outside (°C), humid (0..1, neerslag/vocht), energy (hoofdschakelaar in), battery (stuurstroom), v (m/s), dt (s)
  step(dt, env = {}) {
    const out = env.outside ?? 12, energy = !!env.energy, fanOK = energy || !!env.battery, v = Math.abs(env.v || 0);
    const leak = (out - this.T) / (TAU_LEAK / (1 + v / 40)); // °C/s
    let q = 0; // thermisch vermogen in kW (+ = verwarmen)
    const m = this.mode, err = this.setpoint - this.T;
    if (energy && (m === 'heat' || (m === 'auto' && err > 0.3))) q = Math.min(HEAT_KW, Math.max(m === 'heat' ? HEAT_KW : 0, err * 4));
    if (energy && (m === 'cool' || (m === 'auto' && err < -0.3))) q = -Math.min(COOL_KW, Math.max(m === 'cool' ? COOL_KW : 0, -err * 4));
    const ventMix = fanOK && m !== 'off' ? (out - this.T) / 600 * (m === 'vent' ? 1 : 0.2) : 0; // ventilatie brengt buitenlucht binnen; heat/cool/auto grotendeels recirculatie
    this.T += (leak + ventMix + q / CAB_C) * dt;
    // voorruitaanslag
    const coldGlass = Math.max(0, Math.min(1, (10 - out) / 10)), humid = Math.max(0, Math.min(1, env.humid ?? 0.3));
    const defrost = energy && (m === 'heat' || m === 'auto') ? 1 : fanOK && m === 'vent' ? 0.35 : 0;
    const grow = coldGlass * (0.4 + humid) * (this.T > out + 3 ? 1 : 0.3) / 240, clear = defrost / 45;
    this.fog = Math.max(0, Math.min(1, this.fog + (grow - clear - (m === 'cool' && energy ? 1 / 60 : 0)) * dt));
    // elektrisch verbruik (kW): cabine + reizigersruimte (zelfde stand, naar setpoint 21 °C, verhouding tot het buitenverschil)
    this.heatKW = q;
    const cabEl = (q > 0 ? q : q < 0 ? -q / 2.5 : 0) + (fanOK && m !== 'off' ? FAN_KW : 0);
    const need = energy && m !== 'off' && m !== 'vent' ? Math.min(1, Math.abs(21 - out) / 20) : 0;
    this.saloonKW = need * SALOON_KW * (out < 21 ? 1 : 1 / 2.5) * this.cars;
    this.kw = energy ? cabEl + this.saloonKW : (fanOK && m !== 'off' ? FAN_KW : 0);
    return this;
  }
  snapshot() { return { mode: this.mode, setpoint: this.setpoint, T: +this.T.toFixed(1), fog: +this.fog.toFixed(2), kw: +this.kw.toFixed(1) }; }
}
