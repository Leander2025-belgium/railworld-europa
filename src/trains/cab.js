// Interactieve stuurcabine: klikbare/sleepbare bediening + werkende instrumenten (canvas-texturen).
import { _t } from '../core/i18n.js';
import * as THREE from 'three';
import { WindshieldRain } from './windshield.js';
import { buildCabVariant } from './cabVariants.js';
import { buildCab98, nightCab98, CAB98_TRAINS } from './cab98.js';
import { buildCab100, nightCab100 } from './cab100.js';
import { clamp } from '../core/util.js';

const mats = {};
const M = (k, o) => mats[k] || (mats[k] = new THREE.MeshStandardMaterial(o));
// 10.2 Mobile Graphics: cabineschermen worden schuin bekeken (lessenaar) – anisotrope filtering houdt cijfers en tekst scherp
// (zonder: wazig onder een hoek, vooral bij lagere resolutie op telefoons). Enkele kleine texturen: verwaarloosbare kost.
function screen(w, h, pw, ph) { const cv = document.createElement('canvas'); cv.width = pw; cv.height = ph; const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, toneMapped: false })); return { m, cv, ctx: cv.getContext('2d'), t }; }

// 6.0: geometrie van de cabine-schaal afgeleid van de voorruit van het GLB-model (cabEye = [oog x, oog y, ruitlengte, ruit onder y, ruit boven y])
function cabShell(ce, type, W) {
  const x0 = ce[0] + 0.35, x1 = x0 + ce[2], top = ce[4], bot = ce[3], ey = ce[1];
  const xg = y => x0 + (x1 - x0) * clamp((top - y) / (top - bot), 0, 1);
  const ex = Math.min(ce[0], xg(ey - 0.31) - 1.38), hw = Math.min(W / 2 - 0.22, { ice: 0.98, tgv: 0.9, nmbs: 1.2 }[type] ?? 1.05);
  const len = Math.hypot(x1 - x0, top - bot), tilt = Math.atan2(x1 - x0, top - bot); // tilt: 0 = verticale ruit
  const nIn = new THREE.Vector3(-(top - bot), -(x1 - x0), 0).normalize(); // normaal naar binnen (cabinezijde)
  const glassGeo = (o) => quadGeo([x0 + nIn.x * o, top + nIn.y * o, -hw], [x0 + nIn.x * o, top + nIn.y * o, hw], [x1 + nIn.x * o, bot + nIn.y * o, -hw], [x1 + nIn.x * o, bot + nIn.y * o, hw]);
  return { x0, x1, top, bot, xg, ex, ey, hw, len, tilt, nIn, glassGeo };
}
// vierhoek a-b (boven) en c-d (onder) met uv (u langs a→b, v boven = 1)
function quadGeo(a, b, c, d) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...d], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 0, 0, 1, 0], 2)); g.setIndex([0, 2, 1, 1, 2, 3]); g.computeVertexNormals(); return g; }

// 9.6: taal van het cabinescherm en storingsdiagnose (afgeleid uit de echte toestand van de simulatie, geen willekeurige storingen)
export const cabLang = (cc) => (cc === 'BE' || cc === 'NL') ? 'nl' : (cc === 'FR' || cc === 'LU') ? 'fr' : 'de';
// 9.6 GSM-R: berichten van/naar de seinpost, gebaseerd op de echte simulatietoestand (geen verzonnen gebeurtenissen)
export const GSMR_TXT = {
  nl: { net: 'GSM-R', reg: 'Geregistreerd', call: _t('Oproep seinpost…'), post: 'Seinpost', red: 'Sein {sig} gesloten: wachten op opening.', delay: 'Vertraging +{min} min genoteerd.', ok: _t('Geen bijzonderheden. Goede rit.'), wait: 'Gesloten sein {sig}: even geduld, ander treinverkeer.', emg: _t('Noodremming gemeld aan seinpost.'), btn: 'OPROEP' },
  fr: { net: 'GSM-R', reg: 'Enregistré', call: 'Appel au poste…', post: 'Poste', red: 'Signal {sig} fermé : attendre l’ouverture.', delay: 'Retard +{min} min noté.', ok: 'Rien à signaler. Bonne route.', wait: 'Signal {sig} fermé : patientez, circulation.', emg: 'Freinage d’urgence signalé au poste.', btn: 'APPEL' },
  de: { net: 'GSM-R', reg: 'Registriert', call: 'Ruf Fahrdienstleiter…', post: 'Fdl', red: 'Signal {sig} zeigt Halt: auf Fahrt warten.', delay: 'Verspätung +{min} min notiert.', ok: 'Keine Besonderheiten. Gute Fahrt.', wait: 'Signal {sig} Halt: bitte warten, Zugverkehr.', emg: 'Notbremsung an Fdl gemeldet.', btn: 'RUF' },
};
// antwoord van de seinpost op een oproep: st = { atRed: sein-id|null, delay: s }
export function gsmrReply(lang, st) {
  const T = GSMR_TXT[lang] || GSMR_TXT.de;
  if (st.atRed) return T.red.replace('{sig}', st.atRed);
  if ((st.delay || 0) >= 60) return T.delay.replace('{min}', Math.round(st.delay / 60));
  return T.ok;
}
export const STATUS_TXT = {
  de: { force: 'Zugkraft / Bremskraft', main: 'Hauptschalter', panto: 'Stromabnehmer', dir: 'Fahrtrichtung', doors: 'Türen', afb: 'AFB', energy: 'Energie', slip: 'Schleuderschutz', wsp: 'Gleitschutz', on: 'EIN', off: 'AUS', up: 'GEHOBEN', down: 'GESENKT', fwd: 'V', rev: 'R', open: 'OFFEN', closed: 'ZU', active: 'AKTIV', slipping: 'SCHLEUDERN!', faults: 'Störungen', noFaults: 'Keine Störungen',
    f: { noVoltage: 'Zugkraft ohne Hauptschalter/Spannung', pantoDown: 'Hauptschalter ein, Stromabnehmer gesenkt', doorsTraction: 'Zugkraft bei offenen Türen gesperrt', lowPipe: 'Hauptluftleitung < 4,5 bar', slip: 'Schleudern erkannt', emergency: 'Notbremsung aktiv', noDir: 'Zugkraft ohne Fahrtrichtung' } },
  nl: { force: 'Trekkracht / remkracht', main: 'Hoofdschakelaar', panto: 'Stroomafnemer', dir: 'Rijrichting', doors: 'Deuren', afb: 'Snelheidsregelaar', energy: 'Energie', slip: 'Antislip', wsp: 'Antiblokkeer', on: 'AAN', off: 'UIT', up: 'OP', down: 'NEER', fwd: 'V', rev: 'A', open: 'OPEN', closed: 'DICHT', active: 'ACTIEF', slipping: 'SLIP!', faults: 'Storingen', noFaults: _t('Geen storingen'),
    f: { noVoltage: 'Tractie gevraagd zonder hoofdschakelaar/spanning', pantoDown: _t('Hoofdschakelaar aan, stroomafnemer neer'), doorsTraction: _t('Tractie geblokkeerd: deuren open'), lowPipe: 'Hoofdleiding < 4,5 bar', slip: _t('Slippen gedetecteerd'), emergency: _t('Noodremming actief'), noDir: _t('Tractie zonder rijrichting') } },
  fr: { force: 'Effort de traction / freinage', main: 'Disjoncteur', panto: 'Pantographe', dir: 'Sens de marche', doors: 'Portes', afb: 'Vitesse imposée', energy: 'Énergie', slip: 'Anti-patinage', wsp: 'Anti-enrayage', on: 'FERMÉ', off: 'OUVERT', up: 'LEVÉ', down: 'BAISSÉ', fwd: 'AV', rev: 'AR', open: 'OUVERTES', closed: 'FERMÉES', active: 'ACTIF', slipping: 'PATINAGE !', faults: 'Défauts', noFaults: 'Aucun défaut',
    f: { noVoltage: 'Traction demandée sans disjoncteur/tension', pantoDown: 'Disjoncteur fermé, pantographe baissé', doorsTraction: 'Traction bloquée : portes ouvertes', lowPipe: 'Conduite générale < 4,5 bar', slip: 'Patinage détecté', emergency: 'Freinage d\'urgence actif', noDir: 'Traction sans sens de marche' } },
};
export function cabFaults(D, info) {
  const ph = info.phys || {}, F = [], trac = Math.max(D.traction || 0, D.master || 0) > 0.05, el = !!info.electric;
  const em = !!(info.emergency || ph.ctl?.emergency); if (em) F.push('emergency');
  if (trac && (!D.mainSwitch || (el && !D.panto))) F.push('noVoltage');
  if (el && D.mainSwitch && !D.panto) F.push('pantoDown');
  if (trac && info.doors > 0) F.push('doorsTraction');
  if (trac && D.reverser === 0) F.push('noDir');
  if (ph.hl != null && ph.hl < 4.5 && !em && (D.brake || 0) < 0.05) F.push('lowPipe'); // alleen met gelost remhendel: remmen verlaagt de HL normaal
  if (ph.slip) F.push('slip');
  return F;
}

export class Cab {
  constructor(T, spec) {
    this.T = T; this.spec = spec; this.type = spec.traction === 'steam' ? 'steam' : (T.cab || 'loco');
    const g = new THREE.Group(); this.group = g; this.controls = []; this.byId = {};
    const W = T.W, by = T.by;
    // oogpunt: zittende machinist, ±1,15 m achter de voorruit; ICE/treinstellen centraal, locomotieven links
    const ice = this.type === 'ice' || this.type === 'tgv'; const front = T.def.noseF ? T.xf + (ice ? Math.min(1.8, T.noseLen * 0.25) : 0.4) : (T.cabX ?? T.L / 2 - 1.0);
    const centre = ice || this.type === 'emu' || this.type === 'nmbs';
    this.eye = new THREE.Vector3(this.type === 'steam' ? -4.7 : front - 1.35, this.type === 'steam' ? 3.55 : by + 2.02, this.type === 'steam' ? 0.95 : (centre ? 0 : -0.42));
    // 6.0: cabine van een GLB-model sluit aan op de echte (schuine) voorruit van dat model
    const ce = T.glb?.cabEye; const GS = ce && this.type !== 'steam' ? cabShell(ce, this.type, T.W) : null; this.shell = GS;
    if (GS) this.eye.set(GS.ex, GS.ey, 0);
    this.seatH = 0;
    const ex = this.eye.x, ey = this.eye.y, ez = this.eye.z;
    // kleurthema per land/vervoerder (benadering van de echte cabine-inrichting)
    const cc = this.type === 'tgv' ? 'FR' : (spec.country || 'DE'); const TH = { BE: [0x3b4148, 0x23272c, 0xc9cdd0, 0x2c5aa0], NL: [0x3d4246, 0x24282c, 0xd2d2cc, 0xf0c000], DE: [0x45484b, 0x26292c, 0xd6d3cb, 0xd0101a], LU: [0x3c4249, 0x23272c, 0xcfd2d4, 0x0090d0], DK: [0x40444a, 0x24272b, 0xd0d0cc, 0xb01020], AT: [0x3e4247, 0x25282c, 0xd2d0ca, 0xd0101a], CH: [0x3f4246, 0x24272b, 0xd4d2cc, 0xd0101a], FR: [0x5a5f66, 0x2b2e33, 0xcfc9bd, 0x8a1538] }[cc] || [0x45484b, 0x26292c, 0xd6d3cb, 0xd0101a];
    const dark = M('cabdark' + cc, { color: TH[1], roughness: 0.7, metalness: 0.15 }), panel = M('cabpanel' + cc, { color: TH[0], roughness: 0.55, metalness: 0.1 }), wall = M('cabwall' + cc, { color: TH[2], roughness: 0.8 }), floor = M('cabfloor', { color: 0x30343a, roughness: 0.95 });
    const hood = M('cabhood', { color: 0x15171a, roughness: 0.95 }), accent = M('cabacc' + cc, { color: TH[3], roughness: 0.5 });
    const add = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0) => { const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); me.rotation.set(rx, ry, rz); g.add(me); return me; };
    if (this.type !== 'steam') {
      const CW = W - 0.24, wx = ex + 1.32; // binnenbreedte, voorruitpositie
      // lessenaar: zijprofiel geëxtrudeerd over de breedte (zonnekap, schuin instrumentenvlak, bureaublad, knieruimte)
      const prof = [[1.34, -0.31], [0.98, -0.25], [0.93, -0.29], [0.63, -0.50], [0.30, -0.55], [0.20, -0.62], [0.24, -0.80], [0.40, -1.58], [1.34, -1.58]];
      const sh = new THREE.Shape(prof.map(([x, y]) => new THREE.Vector2(x, y)));
      const dg = new THREE.ExtrudeGeometry(sh, { depth: CW - 0.1, bevelEnabled: false }); dg.translate(ex, ey, -(CW - 0.1) / 2); dg.computeVertexNormals(); add(dg, panel, 0, 0, 0);
      add(new THREE.BoxGeometry(0.38, 0.012, CW - 0.12), hood, ex + 1.15, ey - 0.27, 0, 0, 0, 0.17); // antiverblinding
      add(new THREE.BoxGeometry(0.34, 0.01, CW - 0.12), dark, ex + 0.45, ey - 0.525, 0, 0, 0, 0.15); // bureaublad
      add(new THREE.BoxGeometry(0.04, 0.025, CW - 0.12), accent, ex + 0.21, ey - 0.58, 0); // accentlijst (huiskleur)
      // voorruit, smalle stijlen en rand
      const glass = new THREE.MeshPhysicalMaterial({ color: 0xbfd4dc, transparent: true, opacity: 0.07, roughness: 0.05, metalness: 0, depthWrite: false, side: THREE.DoubleSide });
      if (GS) this.buildShell(GS, add, { glass, wall, dark, hood, floor, accent, panel }, CW);
      else {
      add(new THREE.PlaneGeometry(CW, 0.98), glass, wx, ey + 0.17, 0, 0, -Math.PI / 2, 0);
      add(new THREE.BoxGeometry(0.06, 0.09, CW), hood, wx, ey + 0.69, 0); // bovenrand
      for (const sd of [1, -1]) { add(new THREE.BoxGeometry(0.1, 1.1, 0.07), dark, wx - 0.02, ey + 0.15, sd * (CW / 2 - 0.02), 0, 0, 0.08); } // A-stijlen aan de uiterste rand
      if (!centre) add(new THREE.BoxGeometry(0.05, 0.98, 0.035), dark, wx, ey + 0.17, ez + 0.95); // middenstijl (tweedelige ruit locomotief)
      // zijwanden met zijramen, plafond met verlichting, achterwand met deur, vloer
      add(new THREE.BoxGeometry(2.8, 0.04, CW), floor, ex + 0.1, ey - 1.6, 0);
      const ceil = add(new THREE.BoxGeometry(2.7, 0.04, CW), wall, ex + 0.1, ey + 0.78, 0, 0, 0, 0.03);
      add(new THREE.BoxGeometry(0.6, 0.012, 0.4), M('cablamp', { color: 0xffffff, emissive: 0xfff4dc, emissiveIntensity: 0.25 }), ex + 0.2, ey + 0.755, 0);
      for (const sd of [1, -1]) { const z = sd * (CW / 2);
        add(new THREE.BoxGeometry(2.4, 1.0, 0.04), wall, ex + 0.05, ey - 1.08, z); add(new THREE.BoxGeometry(2.4, 0.3, 0.04), wall, ex + 0.05, ey + 0.63, z);
        add(new THREE.BoxGeometry(0.08, 0.9, 0.05), wall, ex - 0.35, ey + 0.03, z); add(new THREE.BoxGeometry(0.08, 0.9, 0.05), wall, ex - 1.15, ey + 0.03, z);
        add(new THREE.PlaneGeometry(1.4, 0.82), glass, ex + 0.38, ey + 0.06, z - sd * 0.01, 0, 0, 0);
        add(new THREE.BoxGeometry(0.9, 0.05, 0.1), dark, ex + 0.35, ey - 0.38, z - sd * 0.06); } // armsteun
      const back = add(new THREE.BoxGeometry(0.05, 2.4, CW), wall, ex - 1.25, ey - 0.4, 0); add(new THREE.BoxGeometry(0.06, 1.95, 0.7), dark, ex - 1.22, ey - 0.6, 0.2); // tussendeur
      }
      // stoel (verstelbaar)
      const seat = new THREE.Group(); seat.position.set(ex - 0.2, ey - 1.6, ez); g.add(seat); this.seat = seat; const sc = M('seatc' + cc, { color: cc === 'NL' ? 0x2a3550 : cc === 'BE' ? 0x262f3c : 0x1d2a3a, roughness: 0.9 });
      const s1 = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, 0.5), sc); s1.position.set(0, 0.62, 0); seat.add(s1); const s2 = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.75, 0.5), sc); s2.position.set(-0.27, 1.05, 0); s2.rotation.z = 0.12; seat.add(s2);
      const s3 = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.57, 10), dark); s3.position.set(0, 0.28, 0); seat.add(s3);
      // zonneklep (rolgordijn)
      this.visor = add(new THREE.BoxGeometry(0.02, 0.45, CW * 0.45), M('visor', { color: 0x222222, transparent: true, opacity: 0.8 }), wx - 0.06, ey + 0.45, ez); this.visor.userData.down = 0; this.addCtl('visor', this.visor, 'button'); if (GS) this.onGlass(this.visor, 0.18, -0.05, 0.45, CW * 0.45);
      // instrumenten op het schuine vlak (normaal naar de machinist)
      const faceN = new THREE.Vector3(-0.21, 0.30, 0).normalize(); const onFace = (m, u, zz) => { const x = ex + 0.78 - u * 0.21 / 0.366 * 0.36, y = ey - 0.395 - u * 0.30 / 0.366 * 0.36; m.position.set(x + faceN.x * 0.006, y + faceN.y * 0.006, zz); m.lookAt(m.position.x + faceN.x, m.position.y + faceN.y, zz); g.add(m); const bz = new THREE.Mesh(new THREE.BoxGeometry(m.geometry.parameters.width + 0.03, m.geometry.parameters.height + 0.03, 0.02), hood); bz.position.copy(m.position).addScaledVector(faceN, -0.011); bz.quaternion.copy(m.quaternion); g.add(bz); };
      this.speedo = screen(0.21, 0.165, 640, 504); onFace(this.speedo.m, 0, ez - 0.02);
      this.brakeG = screen(0.1, 0.1, 256, 256); onFace(this.brakeG.m, 0.02, ez - 0.25);
      this.mfd1 = screen(0.24, 0.165, 640, 440); onFace(this.mfd1.m, 0, ez + 0.27);
      this.mfd2 = screen(0.2, 0.15, 600, 450); onFace(this.mfd2.m, 0.03, ez + 0.54);
      this.lamps = screen(0.5, 0.045, 1240, 112); onFace(this.lamps.m, -0.3, ez + 0.1);
      this.gsmr = screen(0.15, 0.105, 450, 315); onFace(this.gsmr.m, 0.03, ez + (this.type === 'tgv' ? -0.73 : 0.76)); // 9.6 GSM-R-cabineradio
      // bediening op het bureaublad
      const lever = (id, x, z, col) => { const pivot = new THREE.Group(); pivot.position.set(x, ey - 0.54, z); g.add(pivot); const base = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, 0.07), hood); pivot.add(base); const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.13, 8), M('lever', { color: 0x777c82, metalness: 0.8, roughness: 0.3 })); rod.position.y = 0.065; pivot.add(rod); const knob = new THREE.Mesh(new THREE.SphereGeometry(0.034, 14, 10), M('knob' + col, { color: col, roughness: 0.4 })); knob.position.y = 0.14; knob.scale.set(1, 0.8, 1.25); pivot.add(knob); this.addCtl(id, knob, 'lever', { pivot }); this.addCtl(id, rod, 'lever', { pivot }); return pivot; };
      const deskY = (x) => ey - 0.55 + (x - (ex + 0.3)) * 0.15;
      const button = (id, x, z, col, r = 0.016, lit = false) => { const b = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.1, 0.014, 16), new THREE.MeshStandardMaterial({ color: col, emissive: lit ? col : 0x000000, emissiveIntensity: 0.2, roughness: 0.4 })); b.position.set(x, deskY(x) + 0.01, z); b.rotation.z = 0.15; g.add(b); this.addCtl(id, b, 'button'); return b; };
      const lx = ex + 0.42;
      if (this.type === 'loco' || this.type === 'tgv') { this.tracLever = lever('traction', lx, ez + 0.22, 0x222222); this.brakeLever = lever('brake', lx, ez - 0.28, 0xc8102e); this.edLever = lever('edbrake', lx + 0.1, ez - 0.42, 0xf0c400); }
      else this.masterLever = lever('master', lx, ez - 0.24, 0x222222);
      if (this.type !== 'loco' && this.type !== 'tgv') this.brakeLever = lever('brake', lx + 0.02, ez - 0.46, 0xc8102e);
      this.revKnob = button('reverser', lx + 0.1, ez + 0.36, 0x666666, 0.028);
      this.btn = {
        mainSwitch: button('mainSwitch', lx + 0.16, ez + 0.5, 0x20a040, 0.016, true), panto: button('panto', lx + 0.16, ez + 0.57, 0x3a6fb5, 0.016, true),
        lights: button('lights', lx + 0.16, ez + 0.64, 0xe0e0e0, 0.015, true), wipers: button('wipers', lx + 0.16, ez + 0.71, 0x9aa0a6, 0.015),
        doorL: button('doorL', lx + 0.12, ez - 0.62, 0x20c050, 0.02, true), doorR: button('doorR', lx + 0.12, ez + 0.82, 0x20c050, 0.02, true), doorClose: button('doorClose', lx + 0.18, ez - 0.62, 0xc0c0c0, 0.02),
        horn: button('horn', lx - 0.06, ez + 0.12, 0xf0c400, 0.022), sifa: button('sifa', lx - 0.1, ez + 0.3, 0x222222, 0.032),
        pzbW: button('pzbWachsam', lx + 0.1, ez - 0.1, 0x1f5fc8, 0.017, true), pzbF: button('pzbFrei', lx + 0.15, ez - 0.1, 0x1f5fc8, 0.017, true), pzbB: button('pzbBefehl', lx + 0.2, ez - 0.1, 0xeeeeee, 0.017, true),
        emg: button('emergency', lx + 0.12, ez - 0.78, 0xd0101a, 0.034), afb: button('afb', lx - 0.02, ez + 0.5, 0x20a0d0, 0.015, true), afbUp: button('afbUp', lx - 0.02, ez + 0.56, 0x888888, 0.012), afbDn: button('afbDown', lx - 0.02, ez + 0.44, 0x888888, 0.012),
        cabLight: button('cabLight', lx - 0.1, ez + 0.75, 0xfff0c0, 0.012), hvac: button('hvac', lx - 0.04, ez + 0.75, 0xe07a20, 0.013, true), hvacUp: button('hvacUp', lx - 0.04, ez + 0.81, 0x888888, 0.01), hvacDn: button('hvacDown', lx - 0.04, ez + 0.69, 0x888888, 0.01), gsmrCall: button('gsmrCall', lx - 0.16, ez + 0.75, 0x20b050, 0.014, true), seatUp: button('seatUp', ex - 0.25, ez + 0.4, 0x555555, 0.012), seatDn: button('seatDown', ex - 0.25, ez + 0.34, 0x555555, 0.012)
      };
      this.btn.emg.scale.y = 2.2;
      if (GS) this.buildTypeExtras(GS, add, { panel, dark, hood, wall }, onFace, lx);
      // --- type-specifieke inrichting (5.0) ---
      if (this.type === 'tgv') {
        // TVM 430-cabinesein boven de snelheidsmeter, KVB-paneel en 'manipulateur' met draaiknop; brede middenconsole (TGV Duplex)
        this.tvm = screen(0.2, 0.075, 512, 192); onFace(this.tvm.m, 0.06, ez - 0.5);
        this.kvb = screen(0.16, 0.05, 384, 120); onFace(this.kvb.m, 0.12, ez + 0.78);
        add(new THREE.BoxGeometry(0.5, 0.42, 0.34), panel, ex + 0.25, ey - 0.88, ez + 0.42); // zijconsole (radio/GSM-R)
        add(new THREE.BoxGeometry(0.22, 0.012, 0.16), M('gsmr', { color: 0x10161c, emissive: 0x1a3048, emissiveIntensity: 0.6 }), ex + 0.33, ey - 0.665, ez + 0.42);
        add(new THREE.TorusGeometry(0.05, 0.012, 8, 20), M('manip', { color: 0x1b1b1b, metalness: 0.4 }), lx - 0.02, ey - 0.47, ez + 0.22, Math.PI / 2, 0, 0); // draaigreep op de tractiemanipulator
      } else if (this.type === 'nmbs') {
        // NMBS M7-stuurstand: TBL1+-kastje met eigen lampen, DIS-reizigersinformatie en een gecombineerde rij-/remhendel
        this.tbl = screen(0.16, 0.06, 384, 144); onFace(this.tbl.m, 0.06, ez - 0.5);
        add(new THREE.BoxGeometry(0.2, 0.09, 0.14), M('tblbox', { color: 0x2a2f36, roughness: 0.6 }), ex + 0.5, ey - 0.5, ez - 0.66);
        this.dis = screen(0.18, 0.1, 432, 240); this.dis.m.position.set(ex + 0.62, ey - 0.42, ez + 0.66); this.dis.m.lookAt(this.eye); g.add(this.dis.m);
        add(new THREE.BoxGeometry(0.06, 0.06, 0.06), M('ptt', { color: 0xf6c400 }), lx - 0.1, ey - 0.52, ez - 0.36); // spreeksleutel conducteur (NMBS-geel)
      }
      buildCabVariant(this, spec, CW); // 8.0: familie-specifieke cabine-indeling
      if (CAB98_TRAINS.has(spec.id)) this.cab98 = buildCab98(this, spec, { ex, ey, ez, CW, wx, panel, dark, add }); // 9.8: vlaggenschipcabines
      buildCab100(this, { ex, ey, ez, CW }); // 10.0: Blender-cabinekit + daglicht in de cabine
      // ruitenwisser + regen op de ruit
      this.rain = screen(CW, 0.98, 768, 288); this.rain.m.material = new THREE.MeshBasicMaterial({ map: this.rain.t, transparent: true, depthWrite: false, toneMapped: false }); this.rain.m.position.set(wx - 0.01, ey + 0.17, 0); this.rain.m.rotation.y = -Math.PI / 2; g.add(this.rain.m); if (GS) { this.rain.m.geometry.dispose(); this.rain.m.geometry = GS.glassGeo(0.012); this.rain.m.position.set(0, 0, 0); this.rain.m.rotation.set(0, 0, 0); }
      this.wiperArm = new THREE.Group(); this.wiperArm.position.set(wx - 0.03, ey - 0.3, ez); g.add(this.wiperArm); const arm = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.9, 0.025), M('wiper', { color: 0x111111 })); arm.position.y = 0.45; this.wiperArm.add(arm); if (GS) { this.onGlass(this.wiperArm, 0.96, -0.035, 0, 0); arm.scale.y = GS.len * 0.75 / 0.9; arm.position.y = GS.len * 0.375; this.wiperArm.rotation.order = 'ZXY'; }
      this.fogPane = new THREE.Mesh(this.rain.m.geometry, new THREE.MeshBasicMaterial({ color: 0xdfe6ea, transparent: true, opacity: 0, depthWrite: false, toneMapped: false })); this.fogPane.position.copy(this.rain.m.position).x -= 0.004; this.fogPane.rotation.copy(this.rain.m.rotation); this.fogPane.renderOrder = 2; g.add(this.fogPane); // 10.0 voorruitaanslag (hvac100.js)
      this.drops = []; this.wipeAng = 0; this.wipeDir = 1; this.ws = new WindshieldRain(this.rain.m, this.rain.cv, this.rain.t, { group: this.wiperArm, arm: this.wiperArm.children[0], armHalf: 0.45 }); // 9.0 druppels in meters + echt veegvlak
      this.light = new THREE.PointLight(0xfff0d8, 0, 3.5, 2); this.light.position.set(ex, ey + 0.6, 0); g.add(this.light);
      // zachte vullicht zodat het paneel overdag leesbaar is (cabine is binnen)
      this.fill = new THREE.PointLight(0xdfe6ee, 0.35, 2.2, 2); this.fill.position.set(ex + 0.2, ey + 0.4, ez); g.add(this.fill);
    } else this.buildSteam(add, dark, panel);
    this.hover = null;
  }
  // plaats o op de voorruit: t = 0 bovenrand … 1 onderrand, off = afstand langs de buitennormaal (negatief = binnen)
  onGlass(o, t, off) { const S = this.shell; o.position.set(S.x0 + (S.x1 - S.x0) * t - S.nIn.x * off, S.top + (S.bot - S.top) * t - S.nIn.y * off, 0); o.rotation.z = S.tilt; }
  buildShell(S, add, m, CW) {
    const g = this.group, ex = S.ex, ey = S.ey, zW = CW / 2, fy = ey - 1.6, xb = ex - 1.25;
    const two = (k, mat) => M(k + '2s' + mat.uuid, { color: mat.color.getHex(), roughness: mat.roughness, metalness: mat.metalness, side: THREE.DoubleSide });
    const dark2 = two('d', m.dark), wall2 = two('w', m.wall), hood2 = two('h', m.hood);
    const mesh = (geo, mat) => { const me = new THREE.Mesh(geo, mat); g.add(me); return me; };
    mesh(S.glassGeo(0), m.glass);
    // A-stijlen: van de ruitrand tot de zijwand (bij een smalle neus breed), boven- en onderlijst langs de ruit
    for (const sd of [1, -1]) mesh(quadGeo([S.x0, S.top, sd * S.hw], [S.x0, S.top, sd * zW], [S.x1, S.bot, sd * S.hw], [S.x1, S.bot, sd * zW]), dark2);
    const bar = (t0, t1) => mesh(quadGeo([S.x0 + (S.x1 - S.x0) * t0, S.top + (S.bot - S.top) * t0, -S.hw], [S.x0 + (S.x1 - S.x0) * t0, S.top + (S.bot - S.top) * t0, S.hw], [S.x0 + (S.x1 - S.x0) * t1, S.top + (S.bot - S.top) * t1, -S.hw], [S.x0 + (S.x1 - S.x0) * t1, S.top + (S.bot - S.top) * t1, S.hw]), hood2);
    bar(0, 0.05 / S.len); bar(1 - 0.04 / S.len, 1);
    // plafond tot aan de ruit, met verlichting; vloer tot de neus; schot onder de ruit
    mesh(quadGeo([xb, S.top + 0.005, -zW], [xb, S.top + 0.005, zW], [S.x0, S.top + 0.005, -zW], [S.x0, S.top + 0.005, zW]), wall2);
    add(new THREE.BoxGeometry(0.6, 0.012, 0.4), M('cablamp', { color: 0xffffff, emissive: 0xfff4dc, emissiveIntensity: 0.25 }), ex + 0.1, S.top - 0.006, 0);
    add(new THREE.BoxGeometry(S.x1 - xb, 0.04, CW), m.floor, (S.x1 + xb) / 2, fy, 0);
    mesh(quadGeo([S.x1, S.bot, -zW], [S.x1, S.bot, zW], [S.x1, fy, -zW], [S.x1, fy, zW]), dark2);
    // dashboard-afdekking tussen lessenaar en ruit (antiverblinding)
    const yc = Math.max(S.bot, ey - 0.31), xi = S.xg(yc) - 0.01;
    if (xi > ex + 1.34) mesh(quadGeo([xi, yc, -zW], [xi, yc, zW], [ex + 1.34, ey - 0.31, -zW], [ex + 1.34, ey - 0.31, zW]), hood2);
    // zijwanden: één vlak per kant dat de ruitlijn volgt, met zijraam
    const wx0 = ex - 0.95, wx1 = Math.min(S.x0, ex + 0.9) - 0.05, wy0 = ey - 0.32, wy1 = Math.min(S.top - 0.1, ey + 0.45);
    const sh = new THREE.Shape([[xb, fy], [S.x1, fy], [S.x1, S.bot], [S.x0, S.top], [xb, S.top]].map(([x, y]) => new THREE.Vector2(x, y)));
    sh.holes.push(new THREE.Path([[wx0, wy0], [wx0, wy1], [wx1, wy1], [wx1, wy0]].map(([x, y]) => new THREE.Vector2(x, y))));
    const sg = new THREE.ShapeGeometry(sh);
    for (const sd of [1, -1]) { const w = mesh(sg, wall2); w.position.z = sd * zW;
      add(new THREE.PlaneGeometry(wx1 - wx0, wy1 - wy0), m.glass, (wx0 + wx1) / 2, (wy0 + wy1) / 2, sd * (zW - 0.01));
      add(new THREE.BoxGeometry(wx1 - wx0 + 0.06, 0.04, 0.05), m.dark, (wx0 + wx1) / 2, wy0, sd * (zW - 0.03)); add(new THREE.BoxGeometry(wx1 - wx0 + 0.06, 0.04, 0.05), m.dark, (wx0 + wx1) / 2, wy1, sd * (zW - 0.03));
      add(new THREE.BoxGeometry(0.9, 0.05, 0.1), m.dark, ex + 0.1, ey - 0.38, sd * (zW - 0.06)); }
    // achterwand: ICE met glazen scheidingswand (lounge-zicht), andere met deur naar de machineruimte/het rijtuig
    if (this.type === 'ice') {
      const tint = M('icePartition', { color: 0x203040, transparent: true, opacity: 0.35, roughness: 0.05, metalness: 0.2, depthWrite: false, side: THREE.DoubleSide });
      add(new THREE.PlaneGeometry(CW - 0.1, S.top - ey + 1.0), tint, xb, (S.top + ey - 1.0) / 2, 0, 0, Math.PI / 2, 0);
      add(new THREE.BoxGeometry(0.06, ey - 1.0 - fy, CW), m.wall, xb, (ey - 1.0 + fy) / 2, 0);
      for (const z of [-zW + 0.05, 0, zW - 0.05]) add(new THREE.BoxGeometry(0.07, S.top - ey + 1.0, 0.05), m.dark, xb + 0.01, (S.top + ey - 1.0) / 2, z);
      this.lcdGlass = add(new THREE.BoxGeometry(0.02, 0.06, CW - 0.2), M('lcdStrip', { color: 0x9fb8c8, emissive: 0x3a5060, emissiveIntensity: 0.4 }), xb + 0.03, S.top - 0.08, 0);
    } else {
      add(new THREE.BoxGeometry(0.05, S.top - fy, CW), m.wall, xb, (S.top + fy) / 2, 0); add(new THREE.BoxGeometry(0.06, 1.95, 0.7), m.dark, xb + 0.03, fy + 0.98, 0.25);
      add(new THREE.BoxGeometry(0.03, 0.03, 0.14), M('handle', { color: 0xb0b4b8, metalness: 0.8, roughness: 0.3 }), xb + 0.07, fy + 1.0, 0.5);
    }
  }
  // 6.0: eigen inrichting per GLB-cabine (ICE 3 · TGV Duplex · NMBS M7)
  buildTypeExtras(S, add, m, onFace, lx) {
    const ex = S.ex, ey = S.ey;
    if (this.type === 'ice') {
      // omsluitende lessenaar: twee schuine vleugels met elk een extra beeldscherm (treinbus-diagnose links, bedieningsknoppen rechts)
      for (const sd of [1, -1]) { const wing = add(new THREE.BoxGeometry(0.62, 0.06, 0.5), m.panel, ex + 0.38, ey - 0.6, sd * 0.98, 0, sd * 0.55, 0); wing.rotation.order = 'YXZ'; wing.rotation.x = sd * 0.25;
        add(new THREE.BoxGeometry(0.5, 0.7, 0.42), m.panel, ex + 0.36, ey - 0.98, sd * 1.0, 0, sd * 0.55, 0); }
      this.mfd3 = screen(0.22, 0.15, 560, 380); this.mfd3.m.position.set(ex + 0.55, ey - 0.47, -0.82); this.mfd3.m.lookAt(this.eye); this.group.add(this.mfd3.m);
      add(new THREE.BoxGeometry(0.04, 0.17, 0.24), m.hood, ex + 0.575, ey - 0.475, -0.83, 0, -0.55, 0);
      for (let i = 0; i < 8; i++) add(new THREE.CylinderGeometry(0.012, 0.012, 0.012, 12), M('icebtn' + (i % 3), { color: [0x3a6fb5, 0x20a040, 0xcfcfcf][i % 3], roughness: 0.4 }), ex + 0.42 + (i % 4) * 0.06, ey - 0.565 + (i % 4) * 0.012, 0.78 + Math.floor(i / 4) * 0.08);
    } else if (this.type === 'tgv') {
      // analoge klokken onder een gebogen kap: snelheid, manometers (CG/CF) en ampèremeter
      this.amp = screen(0.11, 0.11, 256, 256); onFace(this.amp.m, 0.0, -0.36);
      const hoodG = new THREE.CylinderGeometry(0.42, 0.42, 1.05, 24, 1, true, -0.55, 1.1); const kap = add(hoodG, M('tgvhood', { color: 0x1c2026, roughness: 0.8, side: THREE.DoubleSide }), ex + 0.62, ey - 0.62, -0.08, Math.PI / 2, 0, 0); kap.rotation.z = -0.9;
      const ringOn = (sc, r) => { const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.006, 8, 32), M('chrome', { color: 0xb8bcc0, metalness: 0.9, roughness: 0.25 })); ring.quaternion.copy(sc.m.quaternion); ring.position.copy(sc.m.position).add(new THREE.Vector3(0, 0, 0.004).applyQuaternion(sc.m.quaternion)); this.group.add(ring); };
      ringOn(this.brakeG, 0.052); ringOn(this.amp, 0.057);
      // manipulateur met kwadrant-schaal en het VACMA-pedaal op de vloer
      add(new THREE.BoxGeometry(0.2, 0.012, 0.12), M('quadrant', { color: 0xd8d4c8, roughness: 0.6 }), lx, ey - 0.535, 0.22);
      add(new THREE.BoxGeometry(0.28, 0.03, 0.16), M('vacma', { color: 0x222222, roughness: 0.6 }), ex + 0.55, ey - 1.55, -0.12, 0, 0, 0.25);
    } else if (this.type === 'nmbs') {
      // ETCS-DMI met behuizing en softkeys rond de snelheidsweergave, gecombineerde tractie-/remhendel met gele knop
      { const sp = this.speedo.m, q = sp.quaternion, at = (x, y, z) => sp.position.clone().add(new THREE.Vector3(x, y, z).applyQuaternion(q));
        const bz = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.215, 0.02), M('dmibezel', { color: 0x2d3136, roughness: 0.5 })); bz.quaternion.copy(q); bz.position.copy(at(0.02, 0, -0.012)); this.group.add(bz);
        for (let i = 0; i < 5; i++) { const k = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.022, 0.012), M('softkey', { color: 0x8d949b, roughness: 0.5 })); k.quaternion.copy(q); k.position.copy(at(0.143, 0.07 - i * 0.035, 0.002)); this.group.add(k); } }
      if (this.masterLever) { const knob = new THREE.Mesh(new THREE.SphereGeometry(0.03, 14, 10), M('m7knob', { color: 0xf6c400, roughness: 0.4 })); knob.position.y = 0.14; this.masterLever.add(knob); }
      add(new THREE.BoxGeometry(0.22, 0.012, 0.1), M('quadrantM7', { color: 0x30343a, roughness: 0.6 }), lx, ey - 0.535, -0.24);
      // brede zijconsoles en panoramische onderrand van de ruit (M7 heeft een diepe voorruit)
      for (const sd of [1, -1]) add(new THREE.BoxGeometry(0.7, 0.75, 0.3), m.panel, ex + 0.3, ey - 1.0, sd * 1.05);
    }
  }

  orient(m) { m.position.x += 0.22; m.position.y -= 0.1; m.lookAt(this.eye.x, this.eye.y, this.eye.z + (m.position.z - this.eye.z) * 0.3); }
  addCtl(id, mesh, type, extra = {}) { mesh.userData.ctl = { id, type, ...extra }; this.controls.push(mesh); }
  buildSteam(add, dark, panel) {
    const ex = this.eye.x, ey = this.eye.y, ez = this.eye.z;
    add(new THREE.BoxGeometry(0.1, 1.6, 2.6), M('backhead', { color: 0x151515, roughness: 0.5, metalness: 0.5 }), -3.45, ey - 0.4, 0);
    const fire = add(new THREE.BoxGeometry(0.05, 0.4, 0.55), M('fire', { color: 0x401000, emissive: 0xff5a10, emissiveIntensity: 1.5 }), -3.5, ey - 0.9, 0); this.fireDoor = fire; this.addCtl('firing', fire, 'button');
    this.pressG = screen(0.24, 0.24, 256, 256); this.pressG.m.position.set(-3.52, ey + 0.05, 0.15); this.pressG.m.rotation.y = -Math.PI / 2; this.eyeFix(this.pressG.m);
    this.speedo = screen(0.2, 0.2, 256, 256); this.speedo.m.position.set(-3.52, ey + 0.05, 0.6); this.speedo.m.rotation.y = -Math.PI / 2;
    this.glass = screen(0.08, 0.3, 64, 256); this.glass.m.position.set(-3.52, ey - 0.25, -0.15); this.glass.m.rotation.y = -Math.PI / 2;
    this.mfd1 = screen(0.36, 0.26, 640, 470); this.mfd1.m.position.set(-3.52, ey - 0.3, -0.75); this.mfd1.m.rotation.y = -Math.PI / 2;
    for (const s of [this.pressG, this.speedo, this.glass, this.mfd1]) { this.group.add(s.m); s.m.position.x = -3.38; s.m.rotation.y = Math.PI / 2 * -1; }
    const pivot = new THREE.Group(); pivot.position.set(-3.6, ey - 0.15, 0.5); this.group.add(pivot); const reg = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.45, 0.04), M('lever', { color: 0x777c82, metalness: 0.8, roughness: 0.3 })); reg.position.y = -0.2; pivot.add(reg); this.addCtl('regulator', reg, 'lever', { pivot }); this.regLever = pivot;
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.02, 8, 24), M('wheelc', { color: 0xa8151a, metalness: 0.4 })); wheel.position.set(-3.8, ey - 0.6, 0.85); wheel.rotation.y = Math.PI / 2; this.group.add(wheel); this.addCtl('cutoff', wheel, 'lever', { pivot: wheel, wheel: true }); this.cutWheel = wheel;
    const bp = new THREE.Group(); bp.position.set(-3.75, ey - 0.35, 1.15); this.group.add(bp); const bh = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.2, 0.03), M('brakeH', { color: 0xc8102e })); bh.position.y = 0.1; bp.add(bh); this.addCtl('brake', bh, 'lever', { pivot: bp }); this.brakeLever = bp;
    for (const [id, z, col] of [['injector', -0.5, 0x8a7a3a], ['blower', -0.65, 0x8a7a3a], ['autoFireman', -0.95, 0x20a040], ['horn', 0.9, 0xf0c400], ['emergency', 1.3, 0xd0101a], ['sifa', 1.05, 0x222222], ['pzbWachsam', 1.4, 0x1f5fc8], ['pzbFrei', 1.5, 0x1f5fc8]]) { const b = add(new THREE.CylinderGeometry(0.03, 0.03, 0.03, 12), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.2 }), -3.4, ey + 0.35 - (Math.abs(z) > 1 ? 0.25 : 0), z, 0, 0, Math.PI / 2); this.addCtl(id, b, 'button'); }
    this.btn = {}; this.light = new THREE.PointLight(0xffaa60, 0.6, 4, 2); this.light.position.set(-4.5, ey + 0.5, 0); this.group.add(this.light);
  }
  eyeFix() { }
  // --- weergave bijwerken ---
  update(dt, D, info, weather) {
    const ph = info.phys; const v = Math.abs(ph.v) * 3.6;
    if (this.masterLever) this.masterLever.rotation.z = -(D.master) * 0.6;
    if (this.tracLever) this.tracLever.rotation.z = -D.traction * 0.7;
    if (this.brakeLever) this.brakeLever.rotation.z = D.brake * 0.7 + (D.emergencyLever ? 0.3 : 0);
    if (this.edLever) this.edLever.rotation.z = D.ed * 0.6;
    if (this.regLever) this.regLever.rotation.z = -D.traction * 1.0;
    if (this.cutWheel) this.cutWheel.rotation.x = (D.cutoff || 0) * 6;
    if (this.revKnob) this.revKnob.rotation.y = D.reverser * 0.8;
    // 9.6.2 nachtcabine: automatische helderheid (nacht/tunnel) × dimmer, verlichte knoppen, instrumentgloed, leeslamp, reflectie in de voorruit
    const dark = weather?.dark ?? 0, dim = D.dim ?? 1; this.nightCab(dark, dim, D);
    const lit = (b, on) => { if (b) b.material.emissiveIntensity = on ? (1.6 - dark * 0.7) * (0.5 + dim * 0.5) : 0.1 + dark * 0.3 * dim; };
    if (this.btn) { lit(this.btn.mainSwitch, D.mainSwitch); lit(this.btn.panto, D.panto); lit(this.btn.lights, D.lights > 0); lit(this.btn.doorL, D.doorRelease === -1); lit(this.btn.doorR, D.doorRelease === 1); lit(this.btn.afb, D.afb); lit(this.btn.pzbW, info.pzb.waitAck && Math.floor(info.t * 3) % 2 === 0); lit(this.btn.pzbB, info.pzb.befehlHeld); }
    if (this.seat) this.seat.position.y = this.eye.y - 1.6 + this.seatH;
    if (this.visor) { if (!this.shell) this.visor.position.y = this.eye.y + 0.58; else this.visor.visible = !!this.visor.userData.down; this.visor.scale.y = this.visor.userData.down ? 1 : 0.15; }
    if (this.light) this.light.intensity = D.cabLight ? 1.2 : (this.type === 'steam' ? 0.5 + (info.boiler?.fire ?? 0) * 0.8 : 0);
    if (this.fireDoor) this.fireDoor.material.emissiveIntensity = 0.6 + (info.boiler?.fire ?? 0) * 2.5 + Math.random() * 0.3;
    if (this.fogPane) { const f = info?.climate?.fog || 0; this.fogPane.material.opacity = Math.min(0.6, f * 0.6); this.fogPane.visible = f > 0.01; if (this.btn?.hvac?.material?.emissive) this.btn.hvac.material.emissiveIntensity = info?.climate?.mode === 'off' ? 0.05 : 0.9; } // 10.0 voorruitaanslag + klimaatlampje
    this.t = (this.t || 0) + dt; if (this.t < 0.1) { this.updateWipers(dt, D, weather); return; } this.t = 0;
    if (info.nat && /ETCS|ATC|ZSI|KVB|TBL/.test(info.atp || '') && this.speedo.cv.width > 600) this.drawDMI(v, info); else this.drawSpeedo(v, info); if (this.brakeG) this.drawBrake(ph); if (this.mfd1) this.drawEbula(info); if (this.mfd2) this.drawStatus(D, info); if (this.lamps) this.drawLamps(D, info);
    if (this.gsmr) this.drawGsmr(info);
    if (this.pressG) this.drawSteam(info.boiler);
    if (this.amp) this.drawAmp(v, ph); if (this.mfd3) this.drawBus(D, info); if (this.tvm) this.drawTVM(v, info); if (this.kvb) this.drawKVB(v, info); if (this.tbl) this.drawTBL(info); if (this.dis) this.drawDIS(info);
    this.updateWipers(dt, D, weather);
  }
  nightCab(dark, dim, D) {
    if (!this._scr) { this._scr = []; this.group.traverse(o => { if (o.isMesh && o.material?.isMeshBasicMaterial && o.material.map?.isCanvasTexture && o !== this.rain?.m && !o.userData.refl) this._scr.push(o.material); }); }
    const b = (1 - dark * 0.55) * (0.35 + 0.65 * dim); if (Math.abs(b - (this._scrB ?? -1)) > 0.01) { this._scrB = b; for (const m of this._scr) m.color.setScalar(b); } // displays in nachtstand
    if (this.fill) this.fill.intensity = 0.35 * (1 - dark * 0.75); // daglichtvulling valt 's nachts weg
    if (!this.glow && this.light) { this.glow = new THREE.PointLight(0xffb468, 0, 1.4, 2); this.glow.position.copy(this.light.position).add(new THREE.Vector3(0, -0.45, 0)); this.light.parent.add(this.glow); }
    if (this.glow) this.glow.intensity = dark * 0.22 * dim; // zachte gloed van instrumenten en knoppen
    nightCab98(this, dark, dim, !!D.cabLight); // 9.8
    nightCab100(this, dark, dim, !!D.cabLight); // 10.0
    if (this.rain?.m && !this.refl) { const cv = document.createElement('canvas'); cv.width = 256; cv.height = 96; const g = cv.getContext('2d'); const gr = g.createLinearGradient(0, 96, 0, 0); gr.addColorStop(0, 'rgba(255,190,120,0.55)'); gr.addColorStop(0.45, 'rgba(255,190,120,0.12)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 96); g.fillStyle = 'rgba(120,200,255,0.35)'; for (const x of [70, 128, 186]) { g.beginPath(); g.ellipse(x, 80, 16, 7, 0, 0, 7); g.fill(); }
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; this.refl = new THREE.Mesh(this.rain.m.geometry, new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); this.refl.userData.refl = true; this.refl.position.copy(this.rain.m.position); this.refl.position.x += 0.004; this.refl.rotation.copy(this.rain.m.rotation); this.refl.renderOrder = 3; this.rain.m.parent.add(this.refl); }
    if (this.refl) { const o = dark * (D.cabLight ? 0.5 : 0.16) * (0.4 + 0.6 * dim); this.refl.material.opacity = o; this.refl.visible = o > 0.01; } // weerspiegeling van dashboard/leeslamp in de voorruit (benadering, geen echte spiegeling)
  }
  updateWipers(dt, D, weather) {
    if (!this.rain) return; const rain = weather?.rain || 0, snow = weather?.snow || 0;
    if (D.wipers > 0) { this.wipeAng += this.wipeDir * dt * (D.wipers === 1 ? 2.2 : 4); if (this.wipeAng > 1.5) this.wipeDir = -1; if (this.wipeAng < -1.5) this.wipeDir = 1; } else this.wipeAng += (-1.5 - this.wipeAng) * Math.min(1, dt * 3);
    this.wiperArm.rotation.x = this.wipeAng;
    this.ws.update(dt, { rain, snow, speed: (this.speedFac || 0) * 40, shelter: weather?.shelter || 0, light: weather?.light ?? 1, wiping: D.wipers > 0 });
  }
  drawSpeedo(v, info) {
    const s = this.speedo; const c = s.ctx, S = s.cv.width, cx = S / 2, cy = S / 2, R = S * 0.45; const vmax = this.spec.phys.vmax, scale = vmax <= 140 ? 160 : vmax <= 160 ? 180 : vmax <= 200 ? 250 : vmax <= 250 ? 300 : 350;
    const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25, ang = x => a0 + (a1 - a0) * clamp(x / scale, 0, 1);
    c.fillStyle = '#0b0d10'; c.fillRect(0, 0, S, S); c.beginPath(); c.arc(cx, cy, R + S * 0.03, 0, 7); c.fillStyle = '#16191e'; c.fill();
    if (info.lzb && info.lzb.active) { c.strokeStyle = '#ff2a2a'; c.lineWidth = S * 0.03; c.beginPath(); c.arc(cx, cy, R * 0.92, ang(info.lzb.vPerm), a1); c.stroke(); if (info.lzb.target) { c.strokeStyle = '#ffd000'; c.beginPath(); c.arc(cx, cy, R * 0.86, ang(info.lzb.target.v) - 0.03, ang(info.lzb.target.v) + 0.03); c.stroke(); } }
    else { c.strokeStyle = '#ff2a2a'; c.lineWidth = S * 0.02; c.beginPath(); c.arc(cx, cy, R * 0.92, ang(info.limit), a1); c.stroke(); }
    const major = scale <= 180 ? 20 : 50; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (let x = 0; x <= scale; x += 10) { const a = ang(x), mj = x % major === 0; c.strokeStyle = '#e8e8e8'; c.lineWidth = mj ? S * 0.008 : S * 0.004; c.beginPath(); c.moveTo(cx + Math.cos(a) * R * 0.98, cy + Math.sin(a) * R * 0.98); c.lineTo(cx + Math.cos(a) * R * (mj ? 0.84 : 0.9), cy + Math.sin(a) * R * (mj ? 0.84 : 0.9)); c.stroke(); if (mj) { c.fillStyle = '#fff'; c.font = `bold ${S * 0.06}px Arial`; c.fillText(x, cx + Math.cos(a) * R * 0.7, cy + Math.sin(a) * R * 0.7); } }
    const a = ang(v); c.strokeStyle = '#ff8c1a'; c.lineWidth = S * 0.018; c.lineCap = 'round'; c.beginPath(); c.moveTo(cx - Math.cos(a) * R * 0.1, cy - Math.sin(a) * R * 0.1); c.lineTo(cx + Math.cos(a) * R * 0.88, cy + Math.sin(a) * R * 0.88); c.stroke();
    c.fillStyle = '#333'; c.beginPath(); c.arc(cx, cy, R * 0.08, 0, 7); c.fill();
    c.fillStyle = '#fff'; c.font = `bold ${S * 0.12}px Arial`; c.fillText(Math.round(v), cx, cy + R * 0.42); c.font = `${S * 0.045}px Arial`; c.fillStyle = '#aaa'; c.fillText('km/h', cx, cy + R * 0.6);
    if (info.lzb && info.lzb.active && info.lzb.target) { c.fillStyle = '#ffd000'; c.font = `bold ${S * 0.055}px Arial`; c.fillText(`Ziel ${Math.round(info.lzb.target.v)} · ${(info.lzb.target.dist / 1000).toFixed(1)} km`, cx, cy - R * 0.35); }
    s.t.needsUpdate = true;
  }
  // TGV: ampèremeter (tractiestroom uit vermogen / lijnspanning, analoog)
  drawAmp(v, ph) {
    const s = this.amp, c = s.ctx, S = s.cv.width, cx = S / 2, cy = S / 2, R = S * 0.44, U = this.spec.country === 'FR' || this.spec.country === 'BE' ? 25000 : 15000;
    const I = Math.abs(ph.F.trac - ph.F.ed) * Math.abs(ph.v) / U / 0.9, sc = 1000, a0 = Math.PI * 0.75, a1 = Math.PI * 2.25, ang = x => a0 + (a1 - a0) * clamp(x / sc, 0, 1);
    c.fillStyle = '#f0ede2'; c.fillRect(0, 0, S, S); c.beginPath(); c.arc(cx, cy, R, 0, 7); c.lineWidth = 6; c.strokeStyle = '#111'; c.stroke(); c.fillStyle = '#111'; c.font = `bold ${S * 0.08}px Arial`; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (let x = 0; x <= sc; x += 100) { const a = ang(x); c.lineWidth = 3; c.beginPath(); c.moveTo(cx + Math.cos(a) * R * 0.95, cy + Math.sin(a) * R * 0.95); c.lineTo(cx + Math.cos(a) * R * 0.82, cy + Math.sin(a) * R * 0.82); c.stroke(); if (x % 200 === 0) c.fillText(x / 100, cx + Math.cos(a) * R * 0.66, cy + Math.sin(a) * R * 0.66); }
    const a = ang(I); c.strokeStyle = ph.F.ed > ph.F.trac ? '#1d6fd0' : '#111'; c.lineWidth = 5; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(a) * R * 0.8, cy + Math.sin(a) * R * 0.8); c.stroke();
    c.font = `${S * 0.065}px Arial`; c.fillStyle = '#333'; c.fillText('A ×100', cx, cy + R * 0.45); c.fillText(ph.F.ed > ph.F.trac ? 'FREIN' : 'TRACTION', cx, cy + R * 0.62); s.t.needsUpdate = true;
  }
  // ICE: treinbus-diagnose (rijtuigen, deuren, rem) op het linker vleugelscherm
  drawBus(D, info) {
    const s = this.mfd3, c = s.ctx, W = s.cv.width, H = s.cv.height, ph = info.phys, n = info.cars || 8; c.fillStyle = '#e9ecef'; c.fillRect(0, 0, W, H);
    c.fillStyle = '#5a6670'; c.fillRect(0, 0, W, 44); c.fillStyle = '#fff'; c.font = 'bold 24px Arial'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText('Zugbus · Diagnose', 12, 23);
    const w = (W - 24) / n; for (let i = 0; i < n; i++) { const x = 12 + i * w; c.fillStyle = '#c9d1d8'; c.beginPath(); c.roundRect(x + 2, 70, w - 4, 70, i === 0 || i === n - 1 ? 18 : 5); c.fill();
      c.fillStyle = info.doors > 0 ? '#e0a000' : '#2a9a4a'; c.fillRect(x + w * 0.25, 120, w * 0.5, 12); c.fillStyle = '#222'; c.font = '18px Arial'; c.textAlign = 'center'; c.fillText(String(i + 1), x + w / 2, 95); }
    c.textAlign = 'left'; c.font = '21px Arial'; const rows = [['Türen', info.doors > 0 ? 'freigegeben/offen' : 'geschlossen'], ['Bremszylinder', ph.c.toFixed(1) + ' bar'], ['Hauptluftleitung', ph.hl.toFixed(1) + ' bar'], ['Stromabnehmer', D.panto ? 'gehoben' : 'gesenkt']];
    rows.forEach(([k, v], i) => { c.fillStyle = '#4a555e'; c.fillText(k, 14, 180 + i * 46); c.fillStyle = '#111'; c.textAlign = 'right'; c.fillText(v, W - 14, 180 + i * 46); c.textAlign = 'left'; }); s.t.needsUpdate = true;
  }

  drawBrake(ph) {
    const s = this.brakeG, c = s.ctx, S = s.cv.width, cx = S / 2, cy = S / 2, R = S * 0.44; c.fillStyle = '#f2f0e8'; c.fillRect(0, 0, S, S); c.beginPath(); c.arc(cx, cy, R, 0, 7); c.strokeStyle = '#111'; c.lineWidth = 6; c.stroke();
    const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25, ang = x => a0 + (a1 - a0) * x / 10; c.fillStyle = '#111'; c.font = `bold ${S * 0.08}px Arial`; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (let x = 0; x <= 10; x++) { const a = ang(x); c.beginPath(); c.moveTo(cx + Math.cos(a) * R * 0.95, cy + Math.sin(a) * R * 0.95); c.lineTo(cx + Math.cos(a) * R * 0.82, cy + Math.sin(a) * R * 0.82); c.lineWidth = 3; c.stroke(); if (x % 2 === 0) c.fillText(x, cx + Math.cos(a) * R * 0.66, cy + Math.sin(a) * R * 0.66); }
    for (const [val, col] of [[ph.hl, '#c8102e'], [ph.c, '#111']]) { const a = ang(val); c.strokeStyle = col; c.lineWidth = 5; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(a) * R * 0.8, cy + Math.sin(a) * R * 0.8); c.stroke(); }
    c.font = `${S * 0.06}px Arial`; c.fillStyle = '#c8102e'; c.fillText('HL ' + ph.hl.toFixed(1), cx, cy + R * 0.42); c.fillStyle = '#111'; c.fillText('C ' + ph.c.toFixed(1) + ' bar', cx, cy + R * 0.6); s.t.needsUpdate = true;
  }
  drawEbula(info) {
    const s = this.mfd1, c = s.ctx, W = s.cv.width, H = s.cv.height; c.fillStyle = '#f4f1e6'; c.fillRect(0, 0, W, H);
    c.fillStyle = { BE: '#2c5aa0', NL: '#003082', DK: '#8c1020', CH: '#c00', AT: '#c00', LU: '#0090d0' }[this.spec.country] || '#0a3d91'; c.fillRect(0, 0, W, 46); c.fillStyle = '#fff'; c.font = 'bold 26px Arial'; c.fillText(({ BE: 'Dienstregeling', NL: 'Dienstregeling', DK: 'Køreplan', LU: 'Horaire', CH: 'LEA', AT: 'Fahrplan' }[this.spec.country] || 'EBuLa') + '  ' + (info.trainId || ''), 12, 32); c.textAlign = 'right'; c.fillText(info.clock || '', W - 12, 32); c.textAlign = 'left';
    const rows = info.ebula || []; c.font = '22px Arial';
    rows.slice(0, 9).forEach((r, i) => { const y = 78 + i * 42; c.fillStyle = i === 0 ? '#ffe9a8' : (i % 2 ? '#ebe7da' : '#f4f1e6'); c.fillRect(0, y - 28, W, 42); c.fillStyle = '#111'; c.fillText(r.km, 10, y); c.fillText(r.v ? String(r.v) : '', 110, y); c.font = r.stop ? 'bold 22px Arial' : '22px Arial'; c.fillText(r.name, 180, y); c.font = '22px Arial'; c.textAlign = 'right'; c.fillText(r.arr || '', W - 110, y); c.fillText(r.dep || '', W - 10, y); c.textAlign = 'left'; });
    s.t.needsUpdate = true;
  }
  // 9.6: statusscherm in de taal van het land (BE/NL: Nederlands, FR/LU: Frans, anders Duits) + storingen/diagnose uit de echte toestand
  drawGsmr(info) {
    const s = this.gsmr, c = s.ctx, W = s.cv.width, H = s.cv.height, R = info.radio || {}, T = GSMR_TXT[cabLang(this.spec.country)];
    c.fillStyle = '#0b1410'; c.fillRect(0, 0, W, H); c.fillStyle = '#7fe0a0'; c.font = 'bold 26px Arial'; c.textAlign = 'left'; c.fillText(T.net + ' ' + (this.spec.country || ''), 12, 32);
    for (let i = 0; i < 5; i++) { c.fillStyle = i < (R.bars ?? 4) ? '#7fe0a0' : '#244030'; c.fillRect(W - 90 + i * 15, 30 - i * 5, 10, 6 + i * 5); }
    c.fillStyle = '#c8e8d0'; c.font = '22px Arial'; c.fillText(T.reg + ': ' + (R.no || info.trainId || '—'), 12, 64);
    c.strokeStyle = '#2a4a38'; c.beginPath(); c.moveTo(8, 76); c.lineTo(W - 8, 76); c.stroke();
    const log = (R.log || []).slice(-5); c.font = '19px Arial';
    log.forEach((m, i) => { const y = 102 + i * 40; c.fillStyle = m.from === 'post' ? '#ffd27a' : '#9fc0ff'; c.fillText((m.time || '') + ' ' + (m.from === 'post' ? T.post : '▶'), 12, y);
      c.fillStyle = '#e6f2ea'; const words = (m.text || '').split(' '); let line = '', yy = y + 19; for (const w of words) { if (c.measureText(line + w).width > W - 30) { break; } line += w + ' '; } c.fillText(line.trim(), 22, yy); });
    if (R.pending) { c.fillStyle = '#7fe0a0'; c.fillText(T.call, 12, H - 12); }
    s.t.needsUpdate = true;
  }
  drawStatus(D, info) {
    const s = this.mfd2, c = s.ctx, W = s.cv.width, H = s.cv.height; c.fillStyle = '#0d1a2a'; c.fillRect(0, 0, W, H); const ph = info.phys;
    const lang = cabLang(this.spec.country), T = STATUS_TXT[lang];
    c.fillStyle = '#9fc0ff'; c.font = 'bold 24px Arial'; c.textAlign = 'left'; c.fillText(T.force, 14, 34);
    const ft = ph.F.trac / 1000, fb = (ph.F.ed + ph.F.pn) / 1000, fm = this.spec.phys.tractiveKN;
    c.fillStyle = '#20c060'; c.fillRect(14, 50, (W - 28) * clamp(ft / fm, 0, 1), 26); c.fillStyle = '#e04040'; c.fillRect(14, 84, (W - 28) * clamp(fb / (fm * 1.3), 0, 1), 26);
    c.fillStyle = '#fff'; c.font = '22px Arial'; c.fillText(Math.round(ft) + ' kN', 20, 70); c.fillText(Math.round(fb) + ' kN  (ED ' + Math.round(ph.F.ed / 1000) + ')', 20, 104);
    const lines = [
      [T.main, D.mainSwitch ? T.on : T.off, D.mainSwitch], [T.panto, D.panto ? T.up : T.down, D.panto], [T.dir, D.reverser > 0 ? T.fwd : D.reverser < 0 ? T.rev : '0', D.reverser !== 0],
      [T.doors, info.doors > 0 ? T.open : T.closed, info.doors === 0], [T.afb, D.afb ? D.afbSet + ' km/h' : T.off, D.afb], [T.energy, (ph.energyIn - ph.energyRegen).toFixed(1) + ' kWh', true],
      [T.slip, ph.asr ? T.active : ph.slip ? T.slipping : '—', !ph.slip], [T.wsp, ph.wsp ? T.active : '—', true]];
    lines.forEach(([k, v, ok], i) => { const y = 146 + i * 30; c.fillStyle = '#9fb0c4'; c.fillText(k, 14, y); c.fillStyle = ok ? '#fff' : '#ffb020'; c.textAlign = 'right'; c.fillText(v, W - 14, y); c.textAlign = 'left'; });
    const F = cabFaults(D, info); this.faults = F; c.fillStyle = F.length ? '#3a1414' : '#10261a'; c.fillRect(8, 386, W - 16, 58);
    c.font = 'bold 19px Arial'; c.fillStyle = F.length ? '#ff7070' : '#60d090'; c.fillText(F.length ? T.faults + ' (' + F.length + ')' : T.noFaults, 16, 408);
    c.font = '18px Arial'; c.fillStyle = '#ffd0d0'; if (F[0]) c.fillText('• ' + T.f[F[0]], 16, 434); if (F[1]) { c.textAlign = 'right'; c.fillText('+' + (F.length - 1), W - 16, 434); c.textAlign = 'left'; }
    s.t.needsUpdate = true;
  }
  drawLamps(D, info) {
    const s = this.lamps, c = s.ctx, W = s.cv.width, H = s.cv.height; c.fillStyle = '#121418'; c.fillRect(0, 0, W, H);
    const N = info.nat, sys = info.atp || 'PZB', blink = Math.floor((info.t || 0) * 2) % 2 === 0; let items;
    const common = [[info.sifa.name || 'SIFA', info.sifa.state !== 'ok', '#ffffff'], ['HS', !D.mainSwitch, '#ffffff'], [this.spec.country === 'BE' || this.spec.country === 'NL' ? 'Deur' : 'Tür', info.doors > 0, '#ffd000']];
    if (!N) { const L = info.pzb.lamps; const lz = info.lzb || {}; items = [['85', L.l85, '#3a7bff'], ['70', L.l70, '#3a7bff'], ['55', L.l55, '#3a7bff'], ['1000', L.h1000, '#ffd000'], ['500', L.h500, '#ff3030'], ['Befehl', L.befehl, '#ffffff'], ['Ü', lz.active, '#3a7bff'], ['G', lz.service, '#ffd000'], ['Ende', lz.end, '#ffd000'], ...common, ['PZB', L.emergency, '#ff3030']]; }
    else if (sys === 'TBL1+') items = [['TBL1+', true, '#e8e8e8'], ['Bevestig', N.ack, '#ffd000'], ['Geel', !!N.mem, '#ffd000'], ['Waarsch.', N.warn, '#ffd000'], ['Rem', N.service || N.emergency, '#ff3030'], ...common, ['Noodrem', N.emergency, '#ff3030']];
    else if (sys === 'ATB-EG') { const codes = [40, 60, 80, 130, 140]; items = [...codes.map(k => [String(k), N.code === k, '#ffffff']), ['Bel', N.warn && blink, '#ffd000'], ...common, ['Rem', N.emergency || !!N.latch, '#ff3030']]; }
    else items = [[sys, true, '#e8e8e8'], ['Ind.', N.warn, '#ffd000'], ['SB', N.service, '#ffd000'], ['EB', N.emergency, '#ff3030'], ['Ack', N.ack, '#ffd000'], ...common];
    const w = W / items.length; items.forEach(([t, on, col], i) => { const x = i * w + w / 2; c.fillStyle = on ? col : '#2a2d33'; c.beginPath(); c.roundRect(x - w * 0.44, H * 0.12, w * 0.88, H * 0.76, 10); c.fill(); c.fillStyle = on ? '#111' : '#8a8d93'; c.font = `bold ${Math.min(H * 0.36, w * 0.2)}px Arial`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, x, H * 0.5); });
    s.t.needsUpdate = true;
  }
  // ETCS-DMI-achtige weergave (ERA-stijl: snelheidswijzer met toegestane snelheid als band, doelafstand links)
  drawDMI(v, info) {
    const s = this.speedo, c = s.ctx, W = s.cv.width, H = s.cv.height, N = info.nat || {}; c.fillStyle = '#031122'; c.fillRect(0, 0, W, H);
    const cx = W * 0.58, cy = H * 0.5, R = H * 0.42, vmax = this.spec.phys.vmax, scale = vmax <= 160 ? 180 : vmax <= 250 ? 300 : 400;
    const a0 = Math.PI * 0.72, a1 = Math.PI * 2.28, ang = x => a0 + (a1 - a0) * clamp(x / scale, 0, 1);
    const vp = N.vPerm ?? info.limit ?? 0; c.lineWidth = R * 0.09; c.strokeStyle = '#c3c3c3'; c.beginPath(); c.arc(cx, cy, R * 0.95, a0, ang(vp)); c.stroke();
    if (N.warn || v > vp + 2) { c.strokeStyle = N.service || N.emergency ? '#bf0002' : '#ff7f00'; c.beginPath(); c.arc(cx, cy, R * 0.95, ang(vp), ang(Math.max(vp, v))); c.stroke(); }
    c.textAlign = 'center'; c.textBaseline = 'middle'; const step = scale <= 180 ? 20 : 50;
    for (let x = 0; x <= scale; x += 10) { const a = ang(x), mj = x % step === 0; c.strokeStyle = '#fff'; c.lineWidth = mj ? 3 : 1.5; c.beginPath(); c.moveTo(cx + Math.cos(a) * R * 0.86, cy + Math.sin(a) * R * 0.86); c.lineTo(cx + Math.cos(a) * R * (mj ? 0.74 : 0.8), cy + Math.sin(a) * R * (mj ? 0.74 : 0.8)); c.stroke(); if (mj) { c.fillStyle = '#fff'; c.font = `${R * 0.11}px Arial`; c.fillText(x, cx + Math.cos(a) * R * 0.62, cy + Math.sin(a) * R * 0.62); } }
    const a = ang(v); c.fillStyle = v > vp + 2 ? '#ff7f00' : '#c3c3c3'; c.beginPath(); c.moveTo(cx + Math.cos(a + 1.57) * R * 0.05, cy + Math.sin(a + 1.57) * R * 0.05); c.lineTo(cx + Math.cos(a) * R * 0.84, cy + Math.sin(a) * R * 0.84); c.lineTo(cx + Math.cos(a - 1.57) * R * 0.05, cy + Math.sin(a - 1.57) * R * 0.05); c.fill();
    c.beginPath(); c.arc(cx, cy, R * 0.2, 0, 7); c.fill(); c.fillStyle = '#031122'; c.font = `bold ${R * 0.2}px Arial`; c.fillText(Math.round(v), cx, cy);
    // doelafstand (staafje) en systeem
    c.fillStyle = '#c3c3c3'; c.font = `${H * 0.06}px Arial`; c.textAlign = 'left'; c.fillText(info.atp || 'ETCS', W * 0.03, H * 0.07); c.fillText('Vperm ' + (vp ? Math.round(vp) : '—'), W * 0.03, H * 0.93);
    if (info.target) { const d = info.target.dist, hh = clamp(Math.log10(Math.max(10, d)) / 3.6, 0, 1) * H * 0.62; c.fillStyle = '#c3c3c3'; c.fillRect(W * 0.08, H * 0.82 - hh, W * 0.05, hh); c.fillText(Math.round(d) + ' m', W * 0.03, H * 0.16); c.fillText('→ ' + Math.round(info.target.v), W * 0.03, H * 0.24); }
    s.t.needsUpdate = true;
  }
  // TVM 430: blokcode als getal; groen = vrije baan (VL), wit-op-zwart = aankondiging, zwart-op-wit = uitvoering, rood = stop
  drawTVM(v, info) {
    const s = this.tvm, c = s.ctx, W = s.cv.width, H = s.cv.height, N = info.nat || {}; c.fillStyle = '#060708'; c.fillRect(0, 0, W, H);
    const vp = Math.round(N.vPerm ?? info.limit ?? 0), tv = info.target ? Math.round(info.target.v) : null, vmax = this.spec.phys.vmax;
    let bg = '#1d9a3a', fg = '#ffffff', txt = 'VL';
    if (vp <= 0) { bg = '#c0141a'; fg = '#fff'; txt = '000'; }
    else if (tv != null && tv < vp) { bg = '#000'; fg = '#fff'; txt = String(tv).padStart(3, '0'); } // aankondiging
    else if (vp < vmax - 5) { bg = '#f2f2f2'; fg = '#000'; txt = String(vp).padStart(3, '0'); } // uitvoering
    const bx = W * 0.3, bw = W * 0.4; c.fillStyle = bg; c.fillRect(bx, H * 0.1, bw, H * 0.8); c.strokeStyle = '#888'; c.lineWidth = 4; c.strokeRect(bx, H * 0.1, bw, H * 0.8);
    if (tv != null && tv < vp && Math.floor((info.t || 0) * 2) % 2) { c.fillStyle = '#000'; c.fillRect(bx, H * 0.1, bw, H * 0.8); }
    c.fillStyle = fg; c.font = `bold ${H * 0.55}px Arial`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(txt, W / 2, H / 2 + 4);
    c.fillStyle = '#8a9099'; c.font = `${H * 0.2}px Arial`; c.textAlign = 'left'; c.fillText('TVM 430', 8, H * 0.22); c.textAlign = 'right'; c.fillText(Math.round(v) + ' km/h', W - 8, H * 0.22);
    s.t.needsUpdate = true;
  }
  drawKVB(v, info) {
    const s = this.kvb, c = s.ctx, W = s.cv.width, H = s.cv.height, N = info.nat || {}; c.fillStyle = '#101010'; c.fillRect(0, 0, W, H);
    const seg = (t, x, col) => { c.fillStyle = col; c.font = `bold ${H * 0.5}px monospace`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, x, H / 2); };
    seg('KVB', W * 0.14, '#9aa0a6'); seg(N.kvb || (N.emergency ? 'FU' : N.service ? 'b' : '---'), W * 0.42, N.emergency || N.service ? '#ff3030' : '#30ff60');
    seg(String(Math.round(N.vPerm ?? info.limit ?? 0)).padStart(3, '0'), W * 0.78, '#ffb000'); s.t.needsUpdate = true;
  }
  drawTBL(info) {
    const s = this.tbl, c = s.ctx, W = s.cv.width, H = s.cv.height, N = info.nat || {}; c.fillStyle = '#20242a'; c.fillRect(0, 0, W, H);
    const blink = Math.floor((info.t || 0) * 2) % 2 === 0, lamps = [['TBL1+', true, '#d8d8d8'], ['!', N.warn && blink, '#ffd000'], ['ACK', N.ack, '#ffd000'], ['GEEL', !!N.mem, '#ffb000'], ['REM', N.service || N.emergency, '#ff3030']];
    const w = W / lamps.length; lamps.forEach(([t, on, col], i) => { c.fillStyle = on ? col : '#3a3f46'; c.beginPath(); c.arc(i * w + w / 2, H * 0.42, H * 0.26, 0, 7); c.fill(); c.fillStyle = '#c8ccd0'; c.font = `${H * 0.17}px Arial`; c.textAlign = 'center'; c.fillText(t, i * w + w / 2, H * 0.9); });
    s.t.needsUpdate = true;
  }
  drawDIS(info) {
    const s = this.dis, c = s.ctx, W = s.cv.width, H = s.cv.height; c.fillStyle = '#0a1830'; c.fillRect(0, 0, W, H);
    const rows = (info.ebula || []).filter(r => r.stop || r.name).slice(0, 3); c.fillStyle = '#f6c400'; c.font = 'bold 26px Arial'; c.textAlign = 'left'; c.fillText(_t('DIS · reizigersinfo'), 12, 32);
    c.fillStyle = '#fff'; c.font = '24px Arial'; rows.forEach((r, i) => c.fillText((r.name || r.txt || r.km || '').toString().slice(0, 26), 12, 80 + i * 44));
    if (!rows.length) c.fillText('—', 12, 80); s.t.needsUpdate = true;
  }
  drawSteam(b) {
    if (!b) return; const g = this.pressG, c = g.ctx, S = 256, cx = 128, cy = 128, R = 110; c.fillStyle = '#f2ead0'; c.fillRect(0, 0, S, S); c.beginPath(); c.arc(cx, cy, R, 0, 7); c.strokeStyle = '#3a2a1a'; c.lineWidth = 8; c.stroke();
    const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25, ang = x => a0 + (a1 - a0) * x / 20; c.fillStyle = '#c00'; c.beginPath(); c.arc(cx, cy, R * 0.9, ang(16), ang(16.3)); c.lineWidth = 10; c.strokeStyle = '#c00'; c.stroke();
    c.fillStyle = '#111'; c.font = 'bold 20px Georgia'; c.textAlign = 'center'; c.textBaseline = 'middle'; for (let x = 0; x <= 20; x += 4) c.fillText(x, cx + Math.cos(ang(x)) * R * 0.7, cy + Math.sin(ang(x)) * R * 0.7);
    c.strokeStyle = '#111'; c.lineWidth = 5; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(ang(b.p)) * R * 0.85, cy + Math.sin(ang(b.p)) * R * 0.85); c.stroke(); c.font = '16px Georgia'; c.fillText('Kesseldruck ' + b.p.toFixed(1) + ' bar', cx, cy + 50); g.t.needsUpdate = true;
    const q = this.glass, gc = q.ctx; gc.fillStyle = '#222'; gc.fillRect(0, 0, 64, 256); gc.fillStyle = '#88bbdd'; gc.fillRect(16, 256 - b.water * 240 - 8, 32, b.water * 240); gc.strokeStyle = '#fff'; gc.strokeRect(16, 8, 32, 240); q.t.needsUpdate = true;
  }
  pick(raycaster) { const hits = raycaster.intersectObjects(this.controls, false); return hits.length ? hits[0].object.userData.ctl : null; }
  setHover(ctl) { for (const m of this.controls) { const on = ctl && m.userData.ctl.id === ctl.id; if (m.material.emissive) { if (on) { m.userData._e = m.userData._e ?? m.material.emissiveIntensity; m.material.emissive.setHex(0x335577); } } } this.hover = ctl; }
  dispose() { this.group.traverse(o => { if (o.isMesh) { o.geometry.dispose(); if (o.material.map) o.material.map.dispose(); } }); }
}
