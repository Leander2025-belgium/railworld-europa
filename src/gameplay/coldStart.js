// 9.2 Professional Cab: opstarten van een volledig uitgeschakelde trein en moeilijkheidsgraden (puur, testbaar).
//
// Volgorde (vereenvoudigd maar in de echte volgorde van een Europees elektrisch tractievoertuig / treinstel):
//  1. batterij in                      (Digit1)
//  2. stuurpost activeren (sleutel)    (Digit2)  → stuurstroom, displays, beveiliging zelftest (6 s)
//  3. hulpcompressor (pantograaf)      (Digit3)  alleen nodig als de hoofdluchtleiding < 4,5 bar: vult het pantograafreservoir
//  4. pantograaf op                    (P)       vereist ≥ 4,5 bar stuurlucht (hoofdreservoir of hulpcompressor)
//  5. hoofdschakelaar in               (O)       vereist pantograaf aan de draad
//  6. hoofdcompressor                  (automatisch na hoofdschakelaar; Digit5 = handmatig in Expert) → hoofdreservoir 10 bar
//  7. hoofdleiding vullen (5 bar)      automatisch zodra het hoofdreservoir > 5,5 bar en de remkraan niet in noodstand
//  8. remproef                         (Digit4)  remmen tot ≥ 1,5 bar daling, lossen, controle (± 20 s)
//  9. rijrichtingschakelaar            (V)
// Getallen: hoofdreservoir 10 bar (afslag 10, inslag 8,5), hoofdleiding 5 bar — gangbare UIC-waarden. Vulsnelheden zijn
// schattingen (compressor ± 2.000 l/min, reservoir ± 1.000 l → 0 → 10 bar in enkele minuten), zie docs/PHYSICS-9.2.md.
//
// Moeilijkheidsgraden:
//  beginner    – trein staat klaar, autopiloot mag, geen SIFA, geen beveiligingsgeluiden
//  advanced    – 'Normaal': trein staat klaar (rijrichting vooruit), SIFA en beveiliging actief
//  realistic   – 'Realistisch': trein in standby (batterij + stuurpost aan, hoofdreservoir 7 bar), pantograaf en
//                hoofdschakelaar neer, remproef vereist, rijrichting 0
//  expert      – volledig uitgeschakeld en koud (hoofdreservoir 2 bar), alle stappen handmatig, compressor handmatig
export const LEVELS = ['beginner', 'advanced', 'realistic', 'expert'];
export const levelOf = (d) => LEVELS.includes(d) ? d : d === 'normal' || d === 'normaal' ? 'advanced' : 'advanced';
export const MR_MAX = 10, MR_CUTIN = 8.5, BP_RUN = 5, PANTO_MIN = 4.5;
const COMP_RATE = 0.045;   // bar/s hoofdcompressor (schatting: 0 → 10 bar in ± 3,7 min)
const AUX_RATE = 0.06;     // bar/s hulpcompressor in het (kleine) pantograafreservoir
const BP_FILL = 0.35;      // bar/s hoofdleiding vullen (vulstoot)
const SELFTEST = 6;        // s zelftest beveiliging/displays

export class Startup {
  constructor(level, traction = 'electric') {
    this.level = levelOf(level); this.traction = traction; this.log = [];
    const cold = this.level === 'expert', standby = this.level === 'realistic';
    this.manual = cold || standby;
    this.battery = !cold; this.control = !cold; this.selfTest = cold ? 0 : SELFTEST;
    this.mr = cold ? 2 : standby ? 7 : MR_MAX; this.bp = cold ? 0 : standby ? 3.5 : BP_RUN; this.pantoRes = cold ? 1.5 : standby ? 5 : 6;
    this.aux = false; this.comp = false; this.compAuto = !cold; this.brakeTest = this.manual ? 'todo' : 'done'; this.btT = 0;
  }
  // 9.7.1 doorgaande dienst: de trein staat al onder spanning en met gevulde leidingen; na kopmaken (andere stuurpost) vraagt
  // het niveau met handmatige procedures opnieuw een remproef (zoals bij een cabinewissel in de praktijk)
  warm(cabChange) { this.battery = true; this.control = true; this.selfTest = SELFTEST; this.mr = MR_MAX; this.bp = BP_RUN; this.pantoRes = 6; this.compAuto = true; this.brakeTest = this.manual && cabChange ? 'todo' : 'done'; this.log.push(cabChange ? 'cabChange' : 'through'); }
  get powered() { return this.battery && this.control && this.selfTest >= SELFTEST; }
  canPanto() { return !this.powered ? 'msg.csNoControl' : this.pantoRes < PANTO_MIN ? 'msg.csNoAir' : null; }
  canMain(D) { return !this.powered ? 'msg.csNoControl' : this.traction === 'electric' && !D.panto ? 'msg.pantoFirst' : null; }
  // acties: geven een i18n-sleutel terug (toast) of null
  toggleBattery(D) { if (this.battery && (D.mainSwitch || D.panto)) return 'msg.csMainFirst'; this.battery = !this.battery; if (!this.battery) { this.control = false; this.selfTest = 0; } this.log.push('battery'); return this.battery ? 'msg.csBatOn' : 'msg.csBatOff'; }
  toggleControl() { if (!this.battery) return 'msg.csNoBattery'; this.control = !this.control; this.selfTest = 0; this.log.push('control'); return this.control ? 'msg.csCtlOn' : 'msg.csCtlOff'; }
  toggleAux() { if (!this.powered) return 'msg.csNoControl'; this.aux = !this.aux; return this.aux ? 'msg.csAuxOn' : 'msg.csAuxOff'; }
  toggleCompressor() { if (!this.powered) return 'msg.csNoControl'; this.compAuto = !this.compAuto; return this.compAuto ? 'msg.csCompAuto' : 'msg.csCompOff'; }
  startBrakeTest(v) { if (Math.abs(v) > 0.05) return 'msg.doorsMoving'; if (!this.powered) return 'msg.csNoControl'; if (this.bp < BP_RUN - 0.1) return 'msg.csBpLow'; this.brakeTest = 'apply'; this.btT = 0; this.log.push('brakeTest'); return 'msg.csBtStart'; }
  // energie aanwezig voor compressor: elektrisch = hoofdschakelaar in (en pantograaf op); diesel = motor (hoofdschakelaar) aan
  step(dt, D) {
    if (this.battery && this.control && this.selfTest < SELFTEST) this.selfTest = Math.min(SELFTEST, this.selfTest + dt);
    const energy = this.powered && D.mainSwitch && (this.traction !== 'electric' || D.panto);
    // hoofdcompressor met drukschakelaar
    if (energy && this.compAuto) { if (this.mr < MR_CUTIN) this.comp = true; else if (this.mr >= MR_MAX) this.comp = false; } else this.comp = false;
    if (this.comp) this.mr = Math.min(MR_MAX, this.mr + COMP_RATE * dt);
    // hulpcompressor (batterij) vult alleen het pantograafreservoir; vanuit het hoofdreservoir via terugslagklep
    if (this.aux && this.powered) { this.pantoRes = Math.min(7, this.pantoRes + AUX_RATE * dt); if (this.pantoRes >= 7) this.aux = false; }
    if (this.mr > this.pantoRes) this.pantoRes = Math.min(this.mr, this.pantoRes + 0.5 * dt);
    if (D.panto) this.pantoRes = Math.max(0, this.pantoRes - 0.002 * dt);
    // hoofdleiding: gevuld uit het hoofdreservoir (stuurventiel), tenzij noodrem of remproef-remfase
    const target = this.brakeTest === 'apply' ? BP_RUN - 1.6 : D.emergencyLever ? 0 : BP_RUN;
    if (!this.powered) { /* geen stuurstroom: leiding houdt druk, lekt langzaam */ this.bp = Math.max(0, this.bp - 0.001 * dt); }
    else if (this.bp < target && this.mr > this.bp + 0.5) { const fill = Math.min(BP_FILL * dt, target - this.bp); this.bp += fill; this.mr -= fill * 0.25; }
    else if (this.bp > target) this.bp = Math.max(target, this.bp - 0.8 * dt);
    if (this.brakeTest === 'apply') { this.btT += dt; if (this.btT > 8 && this.bp <= BP_RUN - 1.5) { this.brakeTest = 'release'; this.btT = 0; } }
    else if (this.brakeTest === 'release') { this.btT += dt; if (this.btT > 10 && this.bp >= BP_RUN - 0.05) { this.brakeTest = 'done'; this.log.push('brakeTestOk'); return 'msg.csBtOk'; } }
    return null;
  }
  // automatische luchtrem: een niet gevulde hoofdleiding remt (fail-safe). 0..1
  airBrake() { return Math.max(0, Math.min(1, (BP_RUN - this.bp) / 1.5)); }
  tractionAllowed(D) { return this.powered && D.mainSwitch && (this.traction !== 'electric' || D.panto) && this.bp >= BP_RUN - 0.2 && (this.brakeTest === 'done' || !this.manual); }
  ready(D) { return this.tractionAllowed(D) && D.reverser !== 0; }
  // checklist voor HUD/DMI
  steps(D) {
    const s = [['battery', this.battery], ['control', this.powered], ['panto', this.traction !== 'electric' || !!D.panto], ['mainSwitch', !!D.mainSwitch], ['mr', this.mr >= MR_CUTIN - 0.01], ['bp', this.bp >= BP_RUN - 0.2], ['brakeTest', this.brakeTest === 'done'], ['reverser', D.reverser !== 0]];
    return s.map(([k, ok]) => ({ k, ok }));
  }
  snapshot() { const { level, traction, log, ...r } = this; return r; }
}
