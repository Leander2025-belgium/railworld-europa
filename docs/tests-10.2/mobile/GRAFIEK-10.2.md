# 10.2 Mobile Graphics Engine – waarom het beeld op een telefoon korrelig was en wat er veranderd is

## Oorzaak (uit de code en de profielwaarden, niet geschat)

1. **Renderresolutie ver onder de schermresolutie.** `pixelRatio` in een profiel is absoluut: de renderer gebruikt
   `min(devicePixelRatio, profiel.pixelRatio) × dynamische schaal`. Een iPhone heeft DPR 3. Met het profiel `mobile` (0,75)
   werd dus 0,75 / 3 = een kwart van de breedte en hoogte getekend: **6 % van de schermpixels**, daarna opgeblazen door de browser.
2. **Geen anti-aliasing** in de mobiele profielen. WebGL2: de canvas had `antialias: false` en de nabewerking (met MSAA)
   bestaat alleen bij `pixelRatio ≥ 1` of SMAA – de mobiele profielen hadden geen van beide. WebGPU: alleen TAA (vanaf High) gaf
   anti-aliasing; elk ander profiel had er geen.
3. **iPhones kregen het zuinigste profiel**: Safari meldt geen `deviceMemory`, waardoor de automatische keuze op `mobile` uitkwam.
4. **Dynamische resolutie** zakte tot 0,6 van dat al lage niveau voordat er iets anders verlaagd werd.
5. **Dunne geometrie**: de rijdraad en draagkabel zijn verder dan ~30 m lijnen van 1 pixel (`LineSegments`); zonder anti-aliasing
   zijn dat trapjes die bij beweging flikkeren. Sporen, dakranden en cabinestijlen hebben hetzelfde probleem in mindere mate.
6. **Cabineschermen** (snelheidsmeter, DMI, MFD's) werden zonder anisotrope filtering getekend: schuin bekeken wazig.

## Renderresolutie per profiel (berekend uit `src/core/settings.js`, zonder dynamische verlaging)

| Toestel | mobile (oud standaard) | mobileQuality / tablet | **mobileHD (nieuw)** | high |
|---|---|---|---|---|
| iPhone 13/14/15 (DPR 3, 390×844) | 293×633 (6 % px) | 390×844 (11 %) | **585×1266 (25 %)** | 585×1266 (25 %) |
| Pixel 7 (DPR 2,625) | 309×686 (8 %) | 412×915 (15 %) | **618×1373 (33 %)** | 618×1373 (33 %) |
| iPad (DPR 2, 820×1180) | 615×885 (14 %) | 820×1180 (25 %) | **1230×1770 (56 %)** | 1230×1770 (56 %) |

## Wat 10.2 verandert (eerst de rendertechniek, niet eerst de resolutie omlaag)

- **MSAA 4× op alle mobiele profielen**: WebGL2 via `antialias` op de canvas wanneer er geen nabewerking is
  (`src/rendering/renderer.js`), WebGPU via `pass(scene, camera, { samples: 4 })` wanneer er geen TAA/GTAO/SSR/bewegingsonscherpte
  is (`src/rendering/rendererGPU.js`). Randen, sporen, gebouwen en de 1-pixellijnen van de bovenleiding krijgen zo zachte randen.
- **Nieuw profiel Mobile HD** (`mobileHD`): pixelratio 1,5, MSAA, 30 bps, schaduwen 1024, kortere zichtafstand en minder
  begroeiing dan desktop, geen zware nabewerking (bloom, GTAO, SSR, TAA). De dynamische resolutie mag hier niet onder 0,8
  (`resFloor`): bij te weinig rekenkracht worden eerst de kwaliteitsniveaus verlaagd in plaats van het beeld korrelig te maken.
- **Automatische keuze**: telefoons met WebGPU en (bekend ≥ 8 GB geheugen, of iOS zonder geheugenopgave) krijgen Mobile HD;
  de rest houdt het bestaande mobiele profiel (nu met MSAA). Een profiel dat de speler zelf koos blijft staan; alleen een eerder
  automatisch gekozen profiel wordt één keer opnieuw bepaald (`AUTO_V` in `settings.js`).
- **Cabineschermen**: anisotrope filtering 8× (`src/trains/cab.js`).

## Nog niet bewezen

- Of Mobile HD op een echte iPhone stabiel 30 bps haalt, is **niet gemeten**: deze container heeft geen GPU (SwiftShader,
  softwarematig). Gebruik de snelle benchmark (hoofdmenu → Benchmark → Snel) op het toestel en de testversie uit
  `docs/TESTVERSIE-10.2.md`; het JSON-rapport bevat renderresolutie, profiel en beeldtijden.
- Temporele upscaling (TAA met lagere interne resolutie) is niet ingeschakeld op telefoons: TAA kost onder WebGPU extra
  geheugen en een volle-resolutie geschiedenisbuffer; eerst meten op echte toestellen.

## Beeldvergelijking (emulatie iPhone 13 liggend, DPR 3, Chromium/SwiftShader – geen echte telefoon)

`beeld/iphone13_cab_*.jpg` en `beeld/iphone13_chase_*.jpg`, van boven naar onder:
1. 10.1, profiel `mobile`: buffer 562×256 voor 2250×1026 schermpixels, geen anti-aliasing → trapjes op sporen, perrons, bovenleiding.
2. 10.2, profiel `mobile` (MSAA): zelfde buffer, randen zacht, maar nog onscherp door de lage resolutie.
3. 10.2, **Mobile HD**: buffer 1125×513 + MSAA: cabineschermen leesbaar, bovenleiding en draagkabels als doorlopende lijnen,
   ballast- en perrontexturen zichtbaar. Ook de knoppen gebruiken nu vectoriconen in plaats van emoji.
Of Mobile HD op een echte iPhone 30 bps haalt, moet de benchmark op het toestel uitwijzen.
