# PERFORMANCE — RailWorld Europe 9.0 — Complete Edition

**Belangrijk:** alle cijfers hieronder zijn echt gemeten, maar uitsluitend in de ontwikkelcontainer:
Linux, Node 22, Chromium met **SwiftShader (software-rendering, geen GPU)**. Ze zeggen iets over geheugen, streaming en
correctheid, **niets** over beeldsnelheid op echte hardware. Er is niet gemeten op een MacBook Air M4, in Safari, op iPad of op
een Windows-GPU. Daarom wordt voor die apparaten **geen** FPS-claim gemaakt (opdracht: "claim ze uitsluitend wanneer ze daadwerkelijk gemeten zijn").

## Gemeten (automatisch, herhaalbaar)
| Meting | Resultaat | Bron / commando |
|---|---|---|
| Streaming bij ~320 km/h (LGV Sud-Est, 36 km, tijdschaal 8×) | wereld rond de trein (±1,5 km) klaar in **97 %** van 67 metingen; max. 12 actieve chunks | `tests/e2e/speed90.cjs` → `docs/tests-9.0/speed90.json` |
| JS-heap tijdens die rit | start 235 MB → eind 214 MB, piek 295 MB (geen groei = geen lek in deze rit) | idem |
| Framerate-onafhankelijke fysica | zelfde eindsnelheid/positie bij 30/60/144 Hz en variabele stap (unit-test) | `tests/p90.test.mjs` |
| Camera zonder schokken bij 60/30/variabele fps | max. schok 0,0011 m | `tests/e2e/chase.cjs` (8.0) |
| Geen rendering in een verborgen tabblad | getest | `tests/p90.test.mjs` |
| Routegrootte | ±12–20 kB per km routebestand; landgebruik apart per route (`data/world/lc`) | `data/routes/index.json` (`sizeKB`) |

## Kwaliteitsprofielen
De profielen bestaan in `src/core/settings.js`: `battery`, `verylow`, `low`, `medium`, `high`, `ultra`, `cinematic`, `mobile`, `photo`,
`extreme` (Extreme Reality). Hogere niveaus verhogen schaduwresolutie, zichtafstand, vegetatiedichtheid en drukte monotoon
(unit-test `8.0 adaptief`). **Geen enkel profiel is op echte hardware gemeten**; er staan dus geen FPS-doelen per apparaat in dit document.

## Niet gemeten (eerlijk)
- FPS op echte GPU's (M4, Windows, iPad, telefoon) en in Safari/WebKit.
- VRAM-gebruik (niet uitleesbaar onder SwiftShader).
- Langeduurstabiliteit > 1 uur op echte hardware.

## Hoe zelf meten
1. `python3 -m http.server 8080` en open `http://localhost:8080`.
2. Control Center: `http://localhost:8080/tools/control/` toont live FPS, frametijd, heap en actieve chunks van een spel dat in een ander tabblad van dezelfde server draait.
3. Rij een route met het gewenste profiel; noteer gemiddelde en 1%-low FPS. Voeg resultaat + apparaat toe aan deze tabel.
