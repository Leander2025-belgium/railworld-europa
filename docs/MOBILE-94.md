# RailWorld Europe 9.4 – Mobile Edition

De mobiele versie is dezelfde webgame (zelfde account, licentie en cloud saves als op de pc). Op een aanraakscherm
(`pointer: coarse` of touch zonder muis) schakelt de game automatisch de aanraakbediening in (`src/ui/mobile.js`).

## Bediening
| Modus | Links | Rechts | Boven |
|---|---|---|---|
| Machinist | verticale tractie/rem-hendel (−1 … +1, glijdend, laat los = blijft staan) | noodrem ⛔, deuren, hoorn (vasthouden), ATP-bevestiging, SIFA/dodeman, vrijgave, tijdversnelling ⏩ | ☰ menu, ℹ extra HUD aan/uit, 📱 RailPhone, 🎥 camera |
| Lopen / passagier | zwevende joystick (raak de linkerhelft aan waar je wilt) | ✋ interactie (instappen, zitten, kopen …), 🏃 rennen aan/uit | idem |
| Conducteur | joystick | + 🚪 deuren sluiten, 🟢 vertreksein | idem |

Kijken/camera: veeg over het beeld (buiten de knoppen en de joystickzone). Multi-touch werkt (bijv. hendel en hoorn tegelijk). De interface houdt rekening
met de veilige zones (notch, home-indicator) via `env(safe-area-inset-*)` en is gemaakt voor liggend gebruik; wie in staande stand
rijdt, krijgt de vraag om het toestel te draaien. In compacte hoogte (≤ 500 px) wordt de rij-HUD kleiner en staat de
rechterkolom standaard uit (ℹ).

## Kwaliteitsprofielen
| Profiel | Bedoeld voor | Belangrijkste instellingen |
|---|---|---|
| Mobile Battery Saver | oudere telefoons, lange ritten | pixelratio 0,6, zicht 1,6 km, geen schaduw, 30 fps-limiet, dynamische resolutie |
| Mobile Balanced | standaard op telefoons | pixelratio 0,75, zicht 2,2 km, geen schaduw, 30 fps-limiet |
| Mobile Quality | recente telefoons | pixelratio 1,0, schaduw 1024, zicht 3,2 km |
| Tablet | tablets | pixelratio 1,0, schaduw 1024, zicht 4 km |
| Desktop Low … Ultra | pc | bestaande profielen |

De fps-limiet is een **bovengrens**, geen belofte. Er zijn **geen metingen op echte telefoons of tablets** gedaan; er
worden dus geen fps-cijfers voor mobiel geclaimd.

## Opgelost in 9.4 (gezien in de iPhone-emulatie)
- Zwevende bruine streepjes in de lucht boven Oostende: bovenleidingsdraden van 1–1,4 cm vielen zonder anti-aliasing
  (mobiele profielen) uiteen in losse pixels. Nu ook als 1-pixellijn getekend.
- HUD-elementen overlapten de aanraakknoppen (whyBox, meldingen, overstapknop, wandel-HUD): verplaatst; de test
  `mobile.cjs` controleert op 0 overlappingen.

## Getest
Playwright met het apparaatprofiel *iPhone 13 (liggend)*, Chromium + SwiftShader (software-rendering). Dat is
**emulatie**: aanraakgebeurtenissen, viewport en pixelratio kloppen, maar Safari/WebKit, echte GPU's, thermiek en
batterij niet. Getest: rit starten (±10 s), hendel → tractie 0,7, multi-touch (hendel −0,8 + hoorn), loslaten → rem 0,8,
joystick lopen (±3,3 m), overlapcontrole (0), gate-login en licentie-inwisselen, cloud sync iPhone → pc.
Niet getest: echte iPhone/iPad/Android, Safari, PWA-installatie op het beginscherm, langdurig batterijgebruik.
