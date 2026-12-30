# Laadketen v101 tegen v102 – gemeten resultaten

Bron: `docs/tests-10.2/load/load102.jsonl` (36 metingen, gemaakt met `tests/e2e/load102.cjs`).

**Let op:** gemeten in een container zonder GPU (Chromium met SwiftShader, softwarerendering op 4 CPU-kernen). De CPU-fasen (route, dienstregeling, wereldopbouw) zijn vergelijkbaar tussen de versies. De eerste beeldopbouw (shadercompilatie, `firstExposure`) is hier veel trager dan op een echte GPU. Dit is **geen hardwaremeting** en zegt niets over de absolute laadtijd op een iPhone of MacBook.

Waarden: mediaan, met tussen haakjes de kleinste en grootste waarde over de herhalingen (s). "Speelbaar" = van de klik op Start tot het eerste belichte beeld (`firstExposure`). "Spel klaar" = tot `running` (alles opgebouwd, vóór de eerste beeldopbouw).

## kf_chase_high · webgl2 · gecacht (zelfde profiel, opnieuw geladen)

| | v101 (n=3) | v102 (n=3) | verschil (mediaan) |
|---|---|---|---|
| Menu klaar | 4,1 (2,2–4,1) | 2,3 (2,2–4,9) | −45 % |
| Spel klaar (`running`) | 4,6 (4,6–4,7) | 4,0 (3,9–4,0) | −15 % |
| **Speelbaar (eerste beeld)** | 16,9 (15,7–17,5) | 16,9 (15,0–17,2) | +0 % |
| fase route | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | – |
| fase kits | 0,2 (0,1–0,2) | 0,1 (0,1–0,1) | −56 % |
| fase timetable | 0,3 (0,3–0,3) | 0,4 (0,4–0,4) | +14 % |
| fase trainModels | 0,1 (0,1–0,1) | 0,2 (0,2–0,3) | +109 % |
| fase trafficWarm | 0,0 (0,0–0,0) | 0,1 (0,0–0,1) | +6 % |
| fase renderer | 0,0 (0,0–0,0) | 0,1 (0,1–0,1) | +892 % |
| fase materials | 1,2 (1,2–1,2) | 0,8 (0,8–0,8) | −29 % |
| fase worldInit | 0,7 (0,7–0,7) | 0,6 (0,5–0,6) | −20 % |
| fase assets | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | −25 % |
| fase worldAround | 1,8 (1,8–1,9) | 1,4 (1,3–1,5) | −25 % |
| fase stations | 0,1 (0,1–0,1) | 0,1 (0,1–0,1) | −4 % |
| fase views | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | −12 % |
| fase prewarm | – | 0,1 (0,1–0,1) | – |
| fase running | 0,1 (0,1–0,1) | 0,1 (0,1–0,1) | +0 % |
| fase firstExposure | 8,3 (7,6–8,3) | 8,3 (8,3–8,5) | +1 % |
| Gedecodeerd volume (MB) | 117 | 102 | −13 % |
| JS-heap bij speelbaar (MB) | 368 | 368 | +0 % |

## kf_chase_high · webgl2 · koude start (leeg profiel)

| | v101 (n=3) | v102 (n=3) | verschil (mediaan) |
|---|---|---|---|
| Menu klaar | 1,6 (1,6–1,6) | 1,6 (1,6–1,6) | +1 % |
| Spel klaar (`running`) | 4,8 (4,8–4,8) | 4,5 (4,5–4,5) | −6 % |
| **Speelbaar (eerste beeld)** | 14,6 (14,5–14,6) | 15,3 (15,3–15,5) | +5 % |
| fase route | 0,1 (0,1–0,1) | 0,1 (0,1–0,1) | −1 % |
| fase kits | 0,1 (0,1–0,1) | 0,0 (0,0–0,0) | −72 % |
| fase timetable | 0,3 (0,3–0,3) | 0,4 (0,4–0,4) | +20 % |
| fase trainModels | 0,1 (0,1–0,1) | 0,2 (0,2–0,2) | +110 % |
| fase trafficWarm | 0,1 (0,1–0,1) | 0,1 (0,1–0,1) | +22 % |
| fase renderer | 0,0 (0,0–0,0) | 0,1 (0,1–0,1) | +793 % |
| fase materials | 1,2 (1,2–1,2) | 0,8 (0,8–0,8) | −32 % |
| fase worldInit | 0,7 (0,7–0,7) | 0,6 (0,6–0,6) | −16 % |
| fase assets | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | +0 % |
| fase worldAround | 1,9 (1,9–2,0) | 1,4 (1,4–1,5) | −24 % |
| fase stations | 0,1 (0,1–0,1) | 0,1 (0,1–0,1) | +1 % |
| fase views | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | −8 % |
| fase prewarm | – | 0,1 (0,1–0,1) | – |
| fase running | 0,1 (0,1–0,1) | 0,4 (0,4–0,5) | +438 % |
| fase firstExposure | 7,9 (7,8–7,9) | 8,1 (8,1–8,2) | +2 % |
| Gedecodeerd volume (MB) | 119 | 105 | −12 % |
| JS-heap bij speelbaar (MB) | 368 | 368 | +0 % |

## kf_chase_high · webgpu · gecacht (zelfde profiel, opnieuw geladen)

| | v101 (n=3) | v102 (n=3) | verschil (mediaan) |
|---|---|---|---|
| Menu klaar | 4,9 (4,8–5,0) | 4,3 (4,1–4,6) | −12 % |
| Spel klaar (`running`) | 4,8 (4,6–4,8) | 3,9 (3,9–4,0) | −17 % |
| **Speelbaar (eerste beeld)** | 35,9 (35,2–36,1) | 42,1 (41,6–43,0) | +17 % |
| fase route | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | – |
| fase kits | 0,2 (0,2–0,2) | 0,0 (0,0–0,1) | −74 % |
| fase timetable | 0,3 (0,3–0,3) | 0,4 (0,4–0,4) | +20 % |
| fase trainModels | 0,1 (0,1–0,1) | 0,2 (0,2–0,2) | +81 % |
| fase trafficWarm | 0,0 (0,0–0,0) | 0,1 (0,1–0,1) | +4 % |
| fase renderer | 0,1 (0,1–0,1) | 0,2 (0,2–0,2) | +188 % |
| fase materials | 0,9 (0,9–0,9) | 0,6 (0,5–0,6) | −37 % |
| fase worldInit | 0,8 (0,7–0,8) | 0,6 (0,6–0,6) | −23 % |
| fase assets | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | +75 % |
| fase worldAround | 2,2 (2,1–2,2) | 1,6 (1,6–1,7) | −24 % |
| fase stations | 0,2 (0,1–0,2) | 0,1 (0,1–0,1) | −25 % |
| fase views | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | +0 % |
| fase prewarm | – | 0,0 (0,0–0,0) | – |
| fase running | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | +0 % |
| fase firstExposure | 30,8 (30,5–31,1) | 38,1 (37,7–39,0) | +24 % |
| Gedecodeerd volume (MB) | 119 | 105 | −12 % |
| JS-heap bij speelbaar (MB) | 415 | 368 | −11 % |

## kf_chase_high · webgpu · koude start (leeg profiel)

| | v101 (n=3) | v102 (n=3) | verschil (mediaan) |
|---|---|---|---|
| Menu klaar | 1,6 (1,6–1,6) | 1,6 (1,6–1,6) | +1 % |
| Spel klaar (`running`) | 4,9 (4,9–4,9) | 4,1 (4,1–4,3) | −15 % |
| **Speelbaar (eerste beeld)** | 35,1 (35,0–35,6) | 43,7 (42,3–45,1) | +25 % |
| fase route | 0,1 (0,1–0,1) | 0,1 (0,1–0,1) | +1 % |
| fase kits | 0,1 (0,1–0,1) | 0,0 (0,0–0,0) | −74 % |
| fase timetable | 0,3 (0,3–0,3) | 0,4 (0,4–0,4) | +22 % |
| fase trainModels | 0,1 (0,1–0,1) | 0,2 (0,2–0,3) | +113 % |
| fase trafficWarm | 0,1 (0,1–0,1) | 0,1 (0,1–0,1) | +20 % |
| fase renderer | 0,1 (0,1–0,1) | 0,2 (0,2–0,2) | +137 % |
| fase materials | 0,9 (0,9–0,9) | 0,6 (0,6–0,6) | −38 % |
| fase worldInit | 0,7 (0,7–0,8) | 0,6 (0,6–0,6) | −21 % |
| fase assets | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | +20 % |
| fase worldAround | 2,2 (2,2–2,2) | 1,7 (1,7–1,8) | −21 % |
| fase stations | 0,1 (0,1–0,2) | 0,1 (0,1–0,1) | −7 % |
| fase views | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | +12 % |
| fase prewarm | – | 0,0 (0,0–0,0) | – |
| fase running | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | −9 % |
| fase firstExposure | 30,1 (29,8–30,4) | 39,2 (37,8–40,7) | +30 % |
| Gedecodeerd volume (MB) | 122 | 107 | −12 % |
| JS-heap bij speelbaar (MB) | 415 | 368 | −11 % |

## ost_cab_high · webgl2 · gecacht (zelfde profiel, opnieuw geladen)

| | v101 (n=3) | v102 (n=3) | verschil (mediaan) |
|---|---|---|---|
| Menu klaar | 3,7 (3,6–3,7) | 3,7 (3,6–3,8) | +0 % |
| Spel klaar (`running`) | 6,8 (6,8–7,0) | 4,6 (4,6–4,7) | −33 % |
| **Speelbaar (eerste beeld)** | 18,4 (18,3–18,5) | 13,9 (13,9–14,0) | −24 % |
| fase route | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | – |
| fase kits | 0,1 (0,1–0,1) | 0,1 (0,1–0,1) | −50 % |
| fase timetable | 0,2 (0,2–0,2) | 0,2 (0,2–0,2) | +18 % |
| fase trainModels | 0,2 (0,2–0,2) | 0,3 (0,3–0,3) | +60 % |
| fase trafficWarm | 0,1 (0,1–0,1) | 0,2 (0,2–0,2) | +70 % |
| fase renderer | 0,0 (0,0–0,0) | 0,1 (0,1–0,1) | +675 % |
| fase materials | 1,2 (1,2–1,2) | 0,7 (0,7–0,7) | −42 % |
| fase worldInit | 2,5 (2,5–2,5) | 1,0 (0,9–1,0) | −62 % |
| fase assets | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | +0 % |
| fase worldAround | 2,3 (2,3–2,4) | 1,8 (1,7–1,8) | −23 % |
| fase stations | 0,1 (0,1–0,2) | 0,1 (0,1–0,1) | −2 % |
| fase views | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | −13 % |
| fase prewarm | – | 0,1 (0,1–0,1) | – |
| fase running | 0,1 (0,1–0,1) | 0,1 (0,1–0,1) | +7 % |
| fase firstExposure | 8,8 (8,8–8,8) | 7,6 (7,5–7,7) | −14 % |
| Gedecodeerd volume (MB) | 192 | 125 | −35 % |
| JS-heap bij speelbaar (MB) | 497 | 497 | +0 % |

## ost_cab_high · webgl2 · koude start (leeg profiel)

| | v101 (n=3) | v102 (n=3) | verschil (mediaan) |
|---|---|---|---|
| Menu klaar | 1,6 (1,6–1,6) | 1,6 (1,6–1,6) | −0 % |
| Spel klaar (`running`) | 7,8 (7,7–7,8) | 5,2 (5,2–5,4) | −32 % |
| **Speelbaar (eerste beeld)** | 19,5 (19,4–20,1) | 16,7 (16,5–17,0) | −14 % |
| fase route | 0,1 (0,1–0,1) | 0,1 (0,1–0,1) | −6 % |
| fase kits | 0,1 (0,1–0,1) | 0,0 (0,0–0,1) | −58 % |
| fase timetable | 0,2 (0,2–0,2) | 0,3 (0,3–0,3) | +29 % |
| fase trainModels | 0,2 (0,2–0,2) | 0,3 (0,3–0,3) | +66 % |
| fase trafficWarm | 0,2 (0,2–0,2) | 0,2 (0,2–0,2) | +46 % |
| fase renderer | 0,0 (0,0–0,0) | 0,1 (0,1–0,1) | +614 % |
| fase materials | 1,2 (1,2–1,2) | 0,7 (0,7–0,7) | −44 % |
| fase worldInit | 3,2 (3,2–3,3) | 1,1 (1,1–1,1) | −67 % |
| fase assets | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | −33 % |
| fase worldAround | 2,3 (2,2–2,3) | 1,8 (1,8–2,0) | −21 % |
| fase stations | 0,1 (0,1–0,2) | 0,1 (0,1–0,1) | −11 % |
| fase views | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | +8 % |
| fase prewarm | – | 0,1 (0,1–0,1) | – |
| fase running | 0,1 (0,1–0,1) | 0,4 (0,4–0,4) | +393 % |
| fase firstExposure | 9,0 (8,9–9,7) | 8,8 (8,6–8,9) | −3 % |
| Gedecodeerd volume (MB) | 195 | 128 | −35 % |
| JS-heap bij speelbaar (MB) | 497 | 497 | +0 % |

## ost_cab_high · webgpu · gecacht (zelfde profiel, opnieuw geladen)

| | v101 (n=3) | v102 (n=3) | verschil (mediaan) |
|---|---|---|---|
| Menu klaar | 4,4 (4,3–4,5) | 3,7 (3,6–3,8) | −17 % |
| Spel klaar (`running`) | 6,9 (6,8–7,1) | 4,7 (4,5–4,9) | −32 % |
| **Speelbaar (eerste beeld)** | 40,5 (39,9–42,4) | 50,7 (50,5–51,0) | +25 % |
| fase route | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | – |
| fase kits | 0,1 (0,1–0,1) | 0,0 (0,0–0,0) | −79 % |
| fase timetable | 0,2 (0,2–0,2) | 0,3 (0,2–0,3) | +34 % |
| fase trainModels | 0,2 (0,2–0,2) | 0,3 (0,3–0,3) | +51 % |
| fase trafficWarm | 0,1 (0,1–0,1) | 0,2 (0,2–0,3) | +64 % |
| fase renderer | 0,1 (0,1–0,1) | 0,2 (0,2–0,2) | +138 % |
| fase materials | 0,9 (0,8–0,9) | 0,4 (0,4–0,4) | −50 % |
| fase worldInit | 2,7 (2,6–2,8) | 1,0 (1,0–1,1) | −62 % |
| fase assets | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | −40 % |
| fase worldAround | 2,5 (2,4–2,5) | 2,0 (1,9–2,0) | −19 % |
| fase stations | 0,1 (0,1–0,1) | 0,1 (0,1–0,1) | −10 % |
| fase views | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | +7 % |
| fase prewarm | – | 0,0 (0,0–0,0) | – |
| fase running | 0,0 (0,0–0,0) | 0,0 (0,0–0,1) | +79 % |
| fase firstExposure | 33,6 (32,7–35,1) | 46,0 (45,6–46,0) | +37 % |
| Gedecodeerd volume (MB) | 195 | 128 | −35 % |
| JS-heap bij speelbaar (MB) | 527 | 527 | +0 % |

## ost_cab_high · webgpu · koude start (leeg profiel)

| | v101 (n=3) | v102 (n=3) | verschil (mediaan) |
|---|---|---|---|
| Menu klaar | 1,6 (1,6–1,6) | 1,6 (1,6–1,6) | +3 % |
| Spel klaar (`running`) | 7,6 (7,4–7,8) | 5,1 (5,0–5,2) | −33 % |
| **Speelbaar (eerste beeld)** | 40,8 (40,0–43,3) | 51,8 (49,4–53,7) | +27 % |
| fase route | 0,1 (0,1–0,1) | 0,1 (0,1–0,1) | +11 % |
| fase kits | 0,1 (0,1–0,1) | 0,1 (0,0–0,1) | −20 % |
| fase timetable | 0,2 (0,2–0,2) | 0,3 (0,3–0,3) | +47 % |
| fase trainModels | 0,2 (0,2–0,2) | 0,3 (0,3–0,3) | +71 % |
| fase trafficWarm | 0,2 (0,2–0,2) | 0,2 (0,2–0,2) | +56 % |
| fase renderer | 0,1 (0,1–0,1) | 0,2 (0,2–0,2) | +99 % |
| fase materials | 0,9 (0,9–0,9) | 0,4 (0,4–0,4) | −52 % |
| fase worldInit | 3,2 (3,1–3,3) | 1,1 (1,1–1,1) | −66 % |
| fase assets | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | +0 % |
| fase worldAround | 2,4 (2,4–2,6) | 2,1 (2,1–2,2) | −14 % |
| fase stations | 0,1 (0,1–0,1) | 0,1 (0,1–0,1) | −3 % |
| fase views | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | +12 % |
| fase prewarm | – | 0,0 (0,0–0,1) | – |
| fase running | 0,0 (0,0–0,0) | 0,1 (0,0–0,1) | +112 % |
| fase firstExposure | 33,1 (32,4–35,3) | 46,3 (44,0–48,0) | +40 % |
| Gedecodeerd volume (MB) | 197 | 130 | −34 % |
| JS-heap bij speelbaar (MB) | 527 | 527 | +0 % |

## ost_cab_mobile · webgl2 · gecacht (zelfde profiel, opnieuw geladen)

| | v101 (n=3) | v102 (n=3) | verschil (mediaan) |
|---|---|---|---|
| Menu klaar | 2,3 (2,3–2,3) | 3,0 (2,9–3,0) | +30 % |
| Spel klaar (`running`) | 4,8 (4,7–4,8) | 3,1 (3,1–3,1) | −35 % |
| **Speelbaar (eerste beeld)** | 9,2 (9,2–9,3) | 7,7 (7,7–7,8) | −17 % |
| fase route | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | – |
| fase kits | 0,1 (0,1–0,1) | 0,1 (0,0–0,1) | −54 % |
| fase timetable | 0,2 (0,2–0,2) | 0,2 (0,2–0,2) | +9 % |
| fase trainModels | 0,2 (0,2–0,2) | 0,2 (0,2–0,2) | +5 % |
| fase trafficWarm | 0,1 (0,1–0,1) | 0,1 (0,1–0,1) | +2 % |
| fase renderer | 0,0 (0,0–0,0) | 0,1 (0,1–0,1) | +675 % |
| fase materials | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | – |
| fase worldInit | 2,0 (2,0–2,0) | 0,6 (0,6–0,6) | −68 % |
| fase assets | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | +33 % |
| fase worldAround | 1,9 (1,9–1,9) | 1,5 (1,5–1,5) | −20 % |
| fase stations | 0,1 (0,1–0,1) | 0,1 (0,1–0,2) | −16 % |
| fase views | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | +0 % |
| fase prewarm | – | 0,1 (0,1–0,1) | – |
| fase running | 0,1 (0,1–0,1) | 0,1 (0,1–0,1) | +4 % |
| fase firstExposure | 4,5 (4,3–4,5) | 4,5 (4,5–4,6) | +2 % |
| Gedecodeerd volume (MB) | 106 | 54 | −49 % |
| JS-heap bij speelbaar (MB) | 307 | 228 | −26 % |

## ost_cab_mobile · webgl2 · koude start (leeg profiel)

| | v101 (n=3) | v102 (n=3) | verschil (mediaan) |
|---|---|---|---|
| Menu klaar | 1,6 (1,5–1,6) | 1,6 (1,6–1,6) | +2 % |
| Spel klaar (`running`) | 5,7 (5,7–5,7) | 3,7 (3,6–3,7) | −36 % |
| **Speelbaar (eerste beeld)** | 10,1 (10,1–10,2) | 8,7 (8,7–8,8) | −14 % |
| fase route | 0,1 (0,1–0,1) | 0,1 (0,1–0,1) | +3 % |
| fase kits | 0,1 (0,1–0,1) | 0,0 (0,0–0,0) | −78 % |
| fase timetable | 0,2 (0,2–0,2) | 0,2 (0,2–0,2) | +1 % |
| fase trainModels | 0,2 (0,2–0,2) | 0,2 (0,2–0,2) | +8 % |
| fase trafficWarm | 0,1 (0,1–0,2) | 0,2 (0,1–0,2) | +5 % |
| fase renderer | 0,0 (0,0–0,0) | 0,1 (0,1–0,1) | +654 % |
| fase materials | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | – |
| fase worldInit | 2,7 (2,7–2,7) | 0,8 (0,8–0,8) | −72 % |
| fase assets | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | +0 % |
| fase worldAround | 2,0 (2,0–2,0) | 1,6 (1,6–1,6) | −20 % |
| fase stations | 0,2 (0,2–0,2) | 0,1 (0,1–0,2) | −24 % |
| fase views | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | +0 % |
| fase prewarm | – | 0,1 (0,1–0,1) | – |
| fase running | 0,1 (0,1–0,1) | 0,3 (0,3–0,3) | +475 % |
| fase firstExposure | 4,4 (4,3–4,4) | 5,0 (4,9–5,0) | +15 % |
| Gedecodeerd volume (MB) | 108 | 56 | −48 % |
| JS-heap bij speelbaar (MB) | 307 | 228 | −26 % |

## ost_cab_mobile · webgpu · gecacht (zelfde profiel, opnieuw geladen)

| | v101 (n=3) | v102 (n=3) | verschil (mediaan) |
|---|---|---|---|
| Menu klaar | 2,2 (2,2–2,2) | 1,7 (1,7–1,8) | −23 % |
| Spel klaar (`running`) | 5,2 (5,2–5,3) | 3,3 (3,3–3,3) | −36 % |
| **Speelbaar (eerste beeld)** | 16,5 (16,4–17,1) | 24,5 (24,5–24,7) | +48 % |
| fase route | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | – |
| fase kits | 0,1 (0,1–0,1) | 0,0 (0,0–0,0) | −92 % |
| fase timetable | 0,2 (0,2–0,2) | 0,2 (0,2–0,2) | +9 % |
| fase trainModels | 0,2 (0,2–0,2) | 0,2 (0,2–0,2) | +4 % |
| fase trafficWarm | 0,1 (0,1–0,1) | 0,1 (0,1–0,1) | −4 % |
| fase renderer | 0,1 (0,1–0,1) | 0,2 (0,2–0,2) | +163 % |
| fase materials | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | – |
| fase worldInit | 2,1 (2,1–2,1) | 0,6 (0,6–0,7) | −69 % |
| fase assets | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | −25 % |
| fase worldAround | 2,2 (2,1–2,3) | 1,7 (1,7–1,7) | −22 % |
| fase stations | 0,1 (0,1–0,2) | 0,1 (0,1–0,1) | −24 % |
| fase views | 0,0 (0,0–0,0) | 0,0 (0,0–0,1) | +3 % |
| fase prewarm | – | 0,0 (0,0–0,0) | – |
| fase running | 0,0 (0,0–0,0) | 0,0 (0,0–0,1) | −39 % |
| fase firstExposure | 11,2 (11,1–11,9) | 21,2 (21,1–21,3) | +89 % |
| Gedecodeerd volume (MB) | 108 | 55 | −49 % |
| JS-heap bij speelbaar (MB) | 290 | 415 | +43 % |

## ost_cab_mobile · webgpu · koude start (leeg profiel)

| | v101 (n=3) | v102 (n=3) | verschil (mediaan) |
|---|---|---|---|
| Menu klaar | 1,6 (1,6–1,6) | 1,6 (1,6–1,6) | −3 % |
| Spel klaar (`running`) | 6,2 (6,1–6,3) | 3,6 (3,6–3,7) | −41 % |
| **Speelbaar (eerste beeld)** | 18,2 (18,1–18,2) | 24,9 (24,8–25,0) | +37 % |
| fase route | 0,1 (0,1–0,1) | 0,1 (0,1–0,1) | −4 % |
| fase kits | 0,1 (0,1–0,1) | 0,0 (0,0–0,0) | −89 % |
| fase timetable | 0,2 (0,2–0,2) | 0,2 (0,2–0,2) | +1 % |
| fase trainModels | 0,2 (0,2–0,2) | 0,2 (0,2–0,2) | +3 % |
| fase trafficWarm | 0,2 (0,2–0,2) | 0,2 (0,2–0,2) | −4 % |
| fase renderer | 0,1 (0,1–0,1) | 0,2 (0,2–0,2) | +111 % |
| fase materials | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | – |
| fase worldInit | 2,8 (2,8–3,0) | 0,8 (0,8–0,8) | −73 % |
| fase assets | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | +0 % |
| fase worldAround | 2,3 (2,2–2,3) | 1,7 (1,7–1,8) | −23 % |
| fase stations | 0,2 (0,2–0,2) | 0,1 (0,1–0,2) | −13 % |
| fase views | 0,0 (0,0–0,1) | 0,0 (0,0–0,1) | −5 % |
| fase prewarm | – | 0,0 (0,0–0,0) | – |
| fase running | 0,0 (0,0–0,0) | 0,0 (0,0–0,1) | +14 % |
| fase firstExposure | 11,9 (11,9–11,9) | 21,2 (21,1–21,2) | +79 % |
| Gedecodeerd volume (MB) | 110 | 58 | −48 % |
| JS-heap bij speelbaar (MB) | 290 | 415 | +43 % |

## Overzicht

| Scenario | Renderer | Start | Spel klaar v101 → v102 | Speelbaar v101 → v102 | Volume MB |
|---|---|---|---|---|---|
| kf_chase_high | webgl2 | gecacht | 4,6 → 4,0 s (−15 %) | 16,9 → 16,9 s (+0 %) | 117 → 102 |
| kf_chase_high | webgl2 | koud | 4,8 → 4,5 s (−6 %) | 14,6 → 15,3 s (+5 %) | 119 → 105 |
| kf_chase_high | webgpu | gecacht | 4,8 → 3,9 s (−17 %) | 35,9 → 42,1 s (+17 %) | 119 → 105 |
| kf_chase_high | webgpu | koud | 4,9 → 4,1 s (−15 %) | 35,1 → 43,7 s (+25 %) | 122 → 107 |
| ost_cab_high | webgl2 | gecacht | 6,8 → 4,6 s (−33 %) | 18,4 → 13,9 s (−24 %) | 192 → 125 |
| ost_cab_high | webgl2 | koud | 7,8 → 5,2 s (−32 %) | 19,5 → 16,7 s (−14 %) | 195 → 128 |
| ost_cab_high | webgpu | gecacht | 6,9 → 4,7 s (−32 %) | 40,5 → 50,7 s (+25 %) | 195 → 128 |
| ost_cab_high | webgpu | koud | 7,6 → 5,1 s (−33 %) | 40,8 → 51,8 s (+27 %) | 197 → 130 |
| ost_cab_mobile | webgl2 | gecacht | 4,8 → 3,1 s (−35 %) | 9,2 → 7,7 s (−17 %) | 106 → 54 |
| ost_cab_mobile | webgl2 | koud | 5,7 → 3,7 s (−36 %) | 10,1 → 8,7 s (−14 %) | 108 → 56 |
| ost_cab_mobile | webgpu | gecacht | 5,2 → 3,3 s (−36 %) | 16,5 → 24,5 s (+48 %) | 108 → 55 |
| ost_cab_mobile | webgpu | koud | 6,2 → 3,6 s (−41 %) | 18,2 → 24,9 s (+37 %) | 110 → 58 |
