// 9.0 Licentievoorbereiding – UITGESCHAKELD. Vanaf 10.0 wordt RailWorld Europe een commercieel product; deze module legt nu al de
// vorm vast waarin de rest van de code later naar een licentie vraagt, zodat er dan niets door de hele codebase hoeft te veranderen.
//
// In 9.0:
//   - LICENSING_ENABLED = false: er wordt niets gecontroleerd, niets geblokkeerd, geen sleutel gevraagd, geen netwerkverkeer.
//   - status() geeft altijd { active: false, edition: 'development' } terug; alle functies zijn vrij beschikbaar.
//   - can(feature) is altijd true. Er staan nog geen aanroepen in de game; nieuwe betaalde functies vragen het later via can().
//
// Ontwerp voor later (nog niet gebouwd): een getekend recht-token (Ed25519) per account/apparaat, offline te controleren met een
// ingebouwde publieke sleutel, met een ruime offline-termijn. De desktop-schil en de webversie gebruiken dezelfde tokens.
export const LICENSING_ENABLED = false;
export const EDITIONS = ['development', 'standard', 'premium']; // namen voor later; in 9.0 alleen 'development'

export function licenseStatus() {
  return { enabled: LICENSING_ENABLED, active: false, edition: 'development', reason: 'Het licentiesysteem is in 9.0 niet actief; alle functies zijn vrij.' };
}
export function can(_feature) { return true; } // 9.0: nooit beperken
