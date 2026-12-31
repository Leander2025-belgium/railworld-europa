# Laadketen v101 tegen v102 – gemeten resultaten

Bron: `docs/tests-10.2/load/load102b.jsonl` (60 metingen, gemaakt met `tests/e2e/load102.cjs`).

**Let op:** gemeten in een container zonder GPU (Chromium met SwiftShader, softwarerendering op 4 CPU-kernen). De CPU-fasen (route, dienstregeling, wereldopbouw) zijn vergelijkbaar tussen de versies. De eerste beeldopbouw (shadercompilatie, `firstExposure`) is hier veel trager dan op een echte GPU. Dit is **geen hardwaremeting** en zegt niets over de absolute laadtijd op een iPhone of MacBook.

Waarden: mediaan, met tussen haakjes de kleinste en grootste waarde over de herhalingen (s). "Speelbaar" = van de klik op Start tot het eerste belichte beeld (`firstExposure`). "Spel klaar" = tot `running` (alles opgebouwd, vóór de eerste beeldopbouw).

## kf_chase_high · webgl2 · gecachte route (zelfde profiel, pagina opnieuw geladen)

| | v101 (n=5) | v102 (n=5) | verschil (mediaan) |
|---|---|---|---|
| Menu klaar | 5,0 (4,1–5,1) | 5,2 (2,4–5,3) | +3 % |
| Spel klaar (`running`) | 4,6 (4,6–4,7) | 3,3 (3,2–3,4) | −28 % |
| **Speelbaar (eerste beeld)** | 15,7 (15,4–17,6) | 14,4 (14,2–14,6) | −8 % |
| fase route | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | – |
| fase kits | 0,1 (0,1–0,2) | 0,1 (0,1–0,1) | −59 % |
| fase timetable | 0,3 (0,3–0,3) | 0,3 (0,3–0,4) | +8 % |
| fase trainModels | 0,1 (0,1–0,1) | 0,1 (0,1–0,1) | +8 % |
| fase trafficWarm | 0,0 (0,0–0,0) | 0,0 (0,0–0,1) | +2 % |
| fase renderer | 0,0 (0,0–0,0) | 0,1 (0,1–0,1) | +850 % |
| fase materials | 1,2 (1,2–1,2) | 0,0 (0,0–0,0) | −100 % |
| fase worldInit | 0,7 (0,7–0,7) | 0,7 (0,7–0,7) | −4 % |
| fase assets | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | +0 % |
| fase worldAround | 1,8 (1,8–1,9) | 2,9 (2,8–3,0) | +57 % |
| fase stations | 0,1 (0,1–0,1) | 0,1 (0,1–0,2) | −2 % |
| fase views | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | +5 % |
| fase prewarm | – | 0,1 (0,1–0,1) | – |
| fase running | 0,1 (0,1–0,1) | 0,1 (0,1–0,1) | +6 % |
| fase firstExposure | 8,3 (8,0–8,3) | 8,4 (8,3–8,5) | +1 % |
| Gedecodeerd volume (MB) | 117 | 84 | −28 % |
| JS-heap bij speelbaar (MB) | 368 | 242 | −34 % |

## kf_chase_high · webgl2 · koude start (leeg profiel)

| | v101 (n=5) | v102 (n=5) | verschil (mediaan) |
|---|---|---|---|
| Menu klaar | 1,6 (1,6–1,6) | 1,6 (1,6–1,6) | +1 % |
| Spel klaar (`running`) | 4,8 (4,7–4,8) | 3,5 (3,4–3,5) | −26 % |
| **Speelbaar (eerste beeld)** | 15,6 (14,5–15,6) | 15,2 (15,1–15,6) | −2 % |
| fase route | 0,1 (0,1–0,1) | 0,1 (0,1–0,1) | +1 % |
| fase kits | 0,1 (0,1–0,1) | 0,0 (0,0–0,0) | −81 % |
| fase timetable | 0,3 (0,3–0,3) | 0,3 (0,3–0,3) | +4 % |
| fase trainModels | 0,1 (0,1–0,1) | 0,1 (0,1–0,1) | +7 % |
| fase trafficWarm | 0,0 (0,0–0,1) | 0,1 (0,0–0,1) | +8 % |
| fase renderer | 0,0 (0,0–0,0) | 0,1 (0,1–0,1) | +871 % |
| fase materials | 1,2 (1,2–1,2) | 0,0 (0,0–0,0) | −100 % |
| fase worldInit | 0,7 (0,7–0,7) | 0,7 (0,7–0,7) | +2 % |
| fase assets | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | +50 % |
| fase worldAround | 1,9 (1,9–1,9) | 3,1 (3,0–3,2) | +63 % |
| fase stations | 0,1 (0,1–0,1) | 0,1 (0,1–0,2) | +4 % |
| fase views | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | −27 % |
| fase prewarm | – | 0,1 (0,1–0,2) | – |
| fase running | 0,1 (0,1–0,1) | 0,1 (0,1–0,1) | −1 % |
| fase firstExposure | 8,0 (7,9–8,0) | 8,6 (8,6–8,8) | +8 % |
| Gedecodeerd volume (MB) | 119 | 87 | −27 % |
| JS-heap bij speelbaar (MB) | 368 | 242 | −34 % |

## kf_chase_high · webgl2 · warme start (tweede rit in dezelfde sessie, zonder herladen)

| | v101 (n=5) | v102 (n=5) | verschil (mediaan) |
|---|---|---|---|
| Menu klaar | – | – | – |
| Spel klaar (`running`) | 3,3 (3,3–3,4) | 2,2 (2,2–2,3) | −33 % |
| **Speelbaar (eerste beeld)** | 20,5 (20,5–20,7) | 16,9 (16,7–17,1) | −18 % |
| fase route | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | – |
| fase kits | 0,1 (0,1–0,1) | 0,0 (0,0–0,0) | −100 % |
| fase timetable | 0,4 (0,4–0,4) | 0,4 (0,4–0,4) | +5 % |
| fase trainModels | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | – |
| fase trafficWarm | 0,1 (0,1–0,1) | 0,1 (0,1–0,1) | +0 % |
| fase renderer | 0,0 (0,0–0,0) | 0,1 (0,1–0,1) | +1250 % |
| fase materials | 1,0 (1,0–1,0) | 0,0 (0,0–0,0) | −97 % |
| fase worldInit | 0,3 (0,3–0,3) | 0,4 (0,4–0,5) | +59 % |
| fase assets | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | +0 % |
| fase worldAround | 1,3 (1,2–1,3) | 2,1 (2,1–2,2) | +66 % |
| fase stations | 0,1 (0,1–0,1) | 0,1 (0,1–0,1) | −1 % |
| fase views | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | +14 % |
| fase prewarm | – | 0,1 (0,0–0,1) | – |
| fase running | 0,1 (0,1–0,1) | 0,0 (0,0–0,0) | −80 % |
| fase firstExposure | 17,2 (17,1–17,3) | 12,9 (12,8–13,2) | −25 % |
| Gedecodeerd volume (MB) | 209 | 144 | −31 % |
| JS-heap bij speelbaar (MB) | 368 | 242 | −34 % |

## kf_chase_high · webgpu · gecachte route (zelfde profiel, pagina opnieuw geladen)

| | v101 (n=5) | v102 (n=5) | verschil (mediaan) |
|---|---|---|---|
| Menu klaar | 4,9 (4,5–5,0) | 5,6 (5,5–5,8) | +16 % |
| Spel klaar (`running`) | 4,6 (4,6–4,6) | 3,6 (3,5–3,8) | −22 % |
| **Speelbaar (eerste beeld)** | 33,6 (33,2–34,2) | 32,2 (31,8–32,7) | −4 % |
| fase route | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | – |
| fase kits | 0,2 (0,2–0,2) | 0,0 (0,0–0,0) | −92 % |
| fase timetable | 0,3 (0,3–0,3) | 0,3 (0,3–0,3) | +8 % |
| fase trainModels | 0,1 (0,1–0,1) | 0,1 (0,1–0,1) | +5 % |
| fase trafficWarm | 0,0 (0,0–0,0) | 0,0 (0,0–0,1) | +2 % |
| fase renderer | 0,1 (0,1–0,1) | 0,2 (0,2–0,3) | +205 % |
| fase materials | 0,9 (0,9–0,9) | 0,0 (0,0–0,0) | −100 % |
| fase worldInit | 0,7 (0,7–0,7) | 0,7 (0,7–0,7) | −7 % |
| fase assets | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | +0 % |
| fase worldAround | 2,1 (2,1–2,1) | 3,3 (3,3–3,5) | +58 % |
| fase stations | 0,1 (0,1–0,2) | 0,1 (0,1–0,1) | −14 % |
| fase views | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | +0 % |
| fase prewarm | – | 0,0 (0,0–0,0) | – |
| fase running | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | +0 % |
| fase firstExposure | 28,7 (28,5–29,4) | 28,4 (28,0–28,8) | −1 % |
| Gedecodeerd volume (MB) | 119 | 87 | −27 % |
| JS-heap bij speelbaar (MB) | 415 | 347 | −16 % |

## kf_chase_high · webgpu · koude start (leeg profiel)

| | v101 (n=5) | v102 (n=5) | verschil (mediaan) |
|---|---|---|---|
| Menu klaar | 1,6 (1,5–1,6) | 1,6 (1,6–1,6) | +1 % |
| Spel klaar (`running`) | 4,8 (4,7–4,8) | 3,8 (3,7–3,8) | −21 % |
| **Speelbaar (eerste beeld)** | 33,2 (33,2–34,0) | 32,1 (31,8–32,6) | −4 % |
| fase route | 0,1 (0,1–0,1) | 0,1 (0,1–0,1) | +1 % |
| fase kits | 0,1 (0,1–0,1) | 0,0 (0,0–0,1) | −80 % |
| fase timetable | 0,3 (0,3–0,3) | 0,4 (0,3–0,4) | +10 % |
| fase trainModels | 0,1 (0,1–0,1) | 0,1 (0,1–0,1) | +14 % |
| fase trafficWarm | 0,0 (0,0–0,1) | 0,1 (0,1–0,1) | +4 % |
| fase renderer | 0,1 (0,1–0,1) | 0,2 (0,2–0,2) | +153 % |
| fase materials | 0,9 (0,9–0,9) | 0,0 (0,0–0,0) | −100 % |
| fase worldInit | 0,7 (0,7–0,7) | 0,7 (0,7–0,7) | −5 % |
| fase assets | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | +0 % |
| fase worldAround | 2,2 (2,1–2,2) | 3,5 (3,4–3,5) | +60 % |
| fase stations | 0,1 (0,1–0,1) | 0,1 (0,1–0,1) | −3 % |
| fase views | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | −12 % |
| fase prewarm | – | 0,0 (0,0–0,0) | – |
| fase running | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | +0 % |
| fase firstExposure | 28,4 (28,2–29,0) | 28,1 (27,8–28,6) | −1 % |
| Gedecodeerd volume (MB) | 122 | 90 | −27 % |
| JS-heap bij speelbaar (MB) | 415 | 347 | −16 % |

## kf_chase_high · webgpu · warme start (tweede rit in dezelfde sessie, zonder herladen)

| | v101 (n=5) | v102 (n=5) | verschil (mediaan) |
|---|---|---|---|
| Menu klaar | – | – | – |
| Spel klaar (`running`) | 5,9 (5,9–6,1) | 5,7 (5,5–5,9) | −5 % |
| **Speelbaar (eerste beeld)** | 43,2 (35,8–48,5) | 29,9 (23,9–59,3) | −31 % |
| fase route | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | – |
| fase kits | 0,4 (0,3–0,4) | 0,0 (0,0–0,0) | −100 % |
| fase timetable | 0,7 (0,6–3,2) | 1,2 (1,1–1,3) | +69 % |
| fase trainModels | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | – |
| fase trafficWarm | 0,1 (0,1–0,1) | 0,1 (0,1–0,1) | −8 % |
| fase renderer | 2,3 (0,0–2,4) | 0,6 (0,5–0,7) | −74 % |
| fase materials | 0,8 (0,7–0,8) | 0,2 (0,1–0,2) | −79 % |
| fase worldInit | 0,3 (0,3–0,3) | 1,1 (1,0–1,3) | +255 % |
| fase assets | 0,0 (0,0–0,0) | 0,1 (0,0–0,1) | +1440 % |
| fase worldAround | 1,3 (1,3–1,3) | 5,5 (5,4–5,8) | +335 % |
| fase stations | 0,1 (0,1–0,1) | 0,1 (0,1–0,1) | −3 % |
| fase views | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | −25 % |
| fase prewarm | – | 0,2 (0,0–0,2) | – |
| fase running | 0,0 (0,0–0,1) | 0,0 (0,0–0,0) | −45 % |
| fase firstExposure | 37,0 (29,2–42,4) | 24,1 (17,6–53,1) | −35 % |
| Gedecodeerd volume (MB) | 211 | 146 | −31 % |
| JS-heap bij speelbaar (MB) | 415 | 347 | −16 % |

## ost_cab_high · webgl2 · gecachte route (zelfde profiel, pagina opnieuw geladen)

| | v101 (n=5) | v102 (n=5) | verschil (mediaan) |
|---|---|---|---|
| Menu klaar | 3,6 (3,6–3,7) | 3,8 (2,1–4,9) | +5 % |
| Spel klaar (`running`) | 6,9 (6,8–7,0) | 4,4 (4,3–4,6) | −36 % |
| **Speelbaar (eerste beeld)** | 18,3 (18,2–20,1) | 15,1 (14,0–15,4) | −17 % |
| fase route | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | – |
| fase kits | 0,1 (0,1–0,1) | 0,1 (0,1–0,1) | −49 % |
| fase timetable | 0,2 (0,2–0,2) | 0,2 (0,2–0,2) | +8 % |
| fase trainModels | 0,2 (0,2–0,2) | 0,2 (0,2–0,3) | +7 % |
| fase trafficWarm | 0,1 (0,1–0,1) | 0,1 (0,1–0,1) | +15 % |
| fase renderer | 0,0 (0,0–0,0) | 0,1 (0,1–0,1) | +592 % |
| fase materials | 1,2 (1,2–1,2) | 0,0 (0,0–0,0) | −100 % |
| fase worldInit | 2,5 (2,5–2,6) | 1,2 (1,2–1,2) | −52 % |
| fase assets | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | +33 % |
| fase worldAround | 2,3 (2,2–2,4) | 3,9 (3,8–4,1) | +65 % |
| fase stations | 0,1 (0,1–0,2) | 0,1 (0,1–0,1) | −4 % |
| fase views | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | −3 % |
| fase prewarm | – | 0,1 (0,1–0,1) | – |
| fase running | 0,1 (0,1–0,1) | 0,1 (0,1–0,1) | +4 % |
| fase firstExposure | 8,8 (8,7–8,8) | 7,9 (7,6–8,2) | −10 % |
| Gedecodeerd volume (MB) | 192 | 121 | −37 % |
| JS-heap bij speelbaar (MB) | 1020 | 497 | −51 % |

## ost_cab_high · webgl2 · koude start (leeg profiel)

| | v101 (n=5) | v102 (n=5) | verschil (mediaan) |
|---|---|---|---|
| Menu klaar | 1,6 (1,6–1,6) | 1,6 (1,6–1,6) | +0 % |
| Spel klaar (`running`) | 7,6 (7,5–7,7) | 4,7 (4,6–4,7) | −39 % |
| **Speelbaar (eerste beeld)** | 19,4 (19,1–19,6) | 15,5 (15,4–15,7) | −20 % |
| fase route | 0,1 (0,1–0,1) | 0,1 (0,1–0,1) | +0 % |
| fase kits | 0,1 (0,1–0,1) | 0,0 (0,0–0,0) | −70 % |
| fase timetable | 0,2 (0,2–0,2) | 0,2 (0,2–0,2) | +6 % |
| fase trainModels | 0,2 (0,2–0,2) | 0,2 (0,2–0,2) | +9 % |
| fase trafficWarm | 0,2 (0,1–0,2) | 0,2 (0,2–0,2) | +17 % |
| fase renderer | 0,0 (0,0–0,0) | 0,1 (0,1–0,1) | +621 % |
| fase materials | 1,2 (1,2–1,2) | 0,0 (0,0–0,0) | −100 % |
| fase worldInit | 3,2 (3,1–3,2) | 1,3 (1,3–1,4) | −58 % |
| fase assets | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | +33 % |
| fase worldAround | 2,3 (2,3–2,3) | 4,1 (4,0–4,1) | +80 % |
| fase stations | 0,1 (0,1–0,1) | 0,1 (0,1–0,1) | +1 % |
| fase views | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | +15 % |
| fase prewarm | – | 0,2 (0,1–0,2) | – |
| fase running | 0,1 (0,1–0,1) | 0,1 (0,1–0,1) | +0 % |
| fase firstExposure | 9,1 (8,9–9,2) | 7,8 (7,8–7,9) | −14 % |
| Gedecodeerd volume (MB) | 195 | 124 | −36 % |
| JS-heap bij speelbaar (MB) | 1020 | 497 | −51 % |

## ost_cab_high · webgl2 · warme start (tweede rit in dezelfde sessie, zonder herladen)

| | v101 (n=5) | v102 (n=5) | verschil (mediaan) |
|---|---|---|---|
| Menu klaar | – | – | – |
| Spel klaar (`running`) | 5,1 (5,0–5,2) | 2,8 (2,6–2,8) | −46 % |
| **Speelbaar (eerste beeld)** | 21,8 (20,7–22,5) | 17,5 (17,3–17,6) | −20 % |
| fase route | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | – |
| fase kits | 0,1 (0,1–0,1) | 0,0 (0,0–0,0) | −100 % |
| fase timetable | 0,3 (0,2–0,3) | 0,2 (0,2–0,3) | −11 % |
| fase trainModels | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | – |
| fase trafficWarm | 0,1 (0,1–0,1) | 0,1 (0,1–0,1) | +4 % |
| fase renderer | 0,0 (0,0–0,0) | 0,1 (0,1–0,1) | +2025 % |
| fase materials | 1,0 (1,0–1,0) | 0,0 (0,0–0,0) | −98 % |
| fase worldInit | 1,8 (1,8–1,9) | 0,6 (0,6–0,7) | −65 % |
| fase assets | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | +67 % |
| fase worldAround | 1,7 (1,5–1,7) | 2,4 (2,2–2,5) | +47 % |
| fase stations | 0,1 (0,1–0,1) | 0,1 (0,1–0,1) | +0 % |
| fase views | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | −7 % |
| fase prewarm | – | 0,0 (0,0–0,1) | – |
| fase running | 0,1 (0,1–0,1) | 0,0 (0,0–0,0) | −77 % |
| fase firstExposure | 16,6 (15,7–17,3) | 13,2 (13,0–13,2) | −21 % |
| Gedecodeerd volume (MB) | 337 | 195 | −42 % |
| JS-heap bij speelbaar (MB) | 1020 | 497 | −51 % |

## ost_cab_high · webgpu · gecachte route (zelfde profiel, pagina opnieuw geladen)

| | v101 (n=5) | v102 (n=5) | verschil (mediaan) |
|---|---|---|---|
| Menu klaar | 4,1 (3,9–4,2) | 4,9 (4,7–5,0) | +20 % |
| Spel klaar (`running`) | 6,6 (6,5–6,7) | 4,5 (4,4–4,6) | −32 % |
| **Speelbaar (eerste beeld)** | 38,5 (38,1–38,8) | 36,4 (36,2–37,4) | −5 % |
| fase route | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | – |
| fase kits | 0,1 (0,1–0,1) | 0,0 (0,0–0,0) | −63 % |
| fase timetable | 0,2 (0,2–0,2) | 0,2 (0,2–0,2) | +11 % |
| fase trainModels | 0,2 (0,2–0,2) | 0,2 (0,2–0,2) | +6 % |
| fase trafficWarm | 0,1 (0,1–0,1) | 0,1 (0,1–0,1) | +13 % |
| fase renderer | 0,1 (0,1–0,1) | 0,2 (0,2–0,2) | +171 % |
| fase materials | 0,9 (0,8–0,9) | 0,0 (0,0–0,0) | −100 % |
| fase worldInit | 2,5 (2,5–2,5) | 1,2 (1,2–1,2) | −52 % |
| fase assets | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | +100 % |
| fase worldAround | 2,4 (2,3–2,4) | 4,2 (4,1–4,2) | +76 % |
| fase stations | 0,1 (0,1–0,1) | 0,1 (0,1–0,1) | −4 % |
| fase views | 0,0 (0,0–0,1) | 0,0 (0,0–0,0) | +7 % |
| fase prewarm | – | 0,0 (0,0–0,1) | – |
| fase running | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | −17 % |
| fase firstExposure | 31,7 (31,2–32,0) | 31,7 (31,3–32,7) | −0 % |
| Gedecodeerd volume (MB) | 195 | 123 | −37 % |
| JS-heap bij speelbaar (MB) | 527 | 670 | +27 % |

## ost_cab_high · webgpu · koude start (leeg profiel)

| | v101 (n=5) | v102 (n=5) | verschil (mediaan) |
|---|---|---|---|
| Menu klaar | 1,6 (1,6–1,6) | 1,6 (1,6–1,6) | +0 % |
| Spel klaar (`running`) | 7,4 (7,4–7,5) | 4,8 (4,7–4,8) | −36 % |
| **Speelbaar (eerste beeld)** | 39,3 (38,9–39,6) | 36,6 (36,2–37,2) | −7 % |
| fase route | 0,1 (0,1–0,1) | 0,1 (0,1–0,1) | +5 % |
| fase kits | 0,1 (0,1–0,1) | 0,0 (0,0–0,1) | −67 % |
| fase timetable | 0,2 (0,2–0,2) | 0,2 (0,2–0,2) | +7 % |
| fase trainModels | 0,2 (0,2–0,2) | 0,2 (0,2–0,2) | +7 % |
| fase trafficWarm | 0,2 (0,1–0,2) | 0,2 (0,2–0,2) | +13 % |
| fase renderer | 0,1 (0,1–0,1) | 0,2 (0,2–0,2) | +127 % |
| fase materials | 0,9 (0,9–0,9) | 0,0 (0,0–0,0) | −100 % |
| fase worldInit | 3,1 (3,1–3,2) | 1,4 (1,4–1,4) | −57 % |
| fase assets | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | +75 % |
| fase worldAround | 2,4 (2,4–2,4) | 4,4 (4,4–4,4) | +83 % |
| fase stations | 0,1 (0,1–0,1) | 0,1 (0,1–0,1) | −1 % |
| fase views | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | +12 % |
| fase prewarm | – | 0,0 (0,0–0,0) | – |
| fase running | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | +0 % |
| fase firstExposure | 31,7 (31,4–31,9) | 31,6 (31,3–32,1) | −0 % |
| Gedecodeerd volume (MB) | 197 | 125 | −37 % |
| JS-heap bij speelbaar (MB) | 527 | 670 | +27 % |

## ost_cab_high · webgpu · warme start (tweede rit in dezelfde sessie, zonder herladen)

| | v101 (n=5) | v102 (n=5) | verschil (mediaan) |
|---|---|---|---|
| Menu klaar | – | – | – |
| Spel klaar (`running`) | 7,4 (7,2–8,0) | 5,5 (5,0–5,8) | −26 % |
| **Speelbaar (eerste beeld)** | 58,2 (48,8–67,5) | 30,3 (24,4–41,2) | −48 % |
| fase route | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | – |
| fase kits | 0,1 (0,1–0,2) | 0,0 (0,0–0,0) | −99 % |
| fase timetable | 0,3 (0,3–0,4) | 0,5 (0,4–0,7) | +51 % |
| fase trainModels | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | – |
| fase trafficWarm | 0,1 (0,1–2,4) | 0,2 (0,2–0,3) | +46 % |
| fase renderer | 2,1 (0,1–2,2) | 0,2 (0,2–0,5) | −88 % |
| fase materials | 0,7 (0,7–0,8) | 0,0 (0,0–0,1) | −94 % |
| fase worldInit | 2,3 (2,3–2,6) | 2,2 (1,5–2,5) | −5 % |
| fase assets | 0,0 (0,0–0,0) | 0,0 (0,0–0,1) | +825 % |
| fase worldAround | 1,5 (1,4–1,5) | 5,3 (4,7–5,6) | +261 % |
| fase stations | 0,1 (0,1–0,1) | 0,1 (0,1–0,1) | +3 % |
| fase views | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | −8 % |
| fase prewarm | – | 0,2 (0,0–0,2) | – |
| fase running | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | −31 % |
| fase firstExposure | 50,6 (40,5–60,0) | 24,6 (18,7–34,9) | −51 % |
| Gedecodeerd volume (MB) | 340 | 197 | −42 % |
| JS-heap bij speelbaar (MB) | 527 | 670 | +27 % |

## ost_cab_mobile · webgl2 · gecachte route (zelfde profiel, pagina opnieuw geladen)

| | v101 (n=5) | v102 (n=5) | verschil (mediaan) |
|---|---|---|---|
| Menu klaar | 2,3 (2,3–2,4) | 2,2 (1,8–3,0) | −4 % |
| Spel klaar (`running`) | 4,8 (4,7–4,9) | 3,0 (3,0–3,1) | −37 % |
| **Speelbaar (eerste beeld)** | 9,3 (9,1–9,4) | 7,5 (7,4–7,6) | −19 % |
| fase route | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | – |
| fase kits | 0,1 (0,1–0,1) | 0,1 (0,1–0,1) | −54 % |
| fase timetable | 0,2 (0,2–0,2) | 0,2 (0,2–0,2) | +3 % |
| fase trainModels | 0,2 (0,2–0,2) | 0,2 (0,2–0,2) | +5 % |
| fase trafficWarm | 0,1 (0,1–0,1) | 0,1 (0,1–0,1) | +2 % |
| fase renderer | 0,0 (0,0–0,0) | 0,1 (0,1–0,1) | +633 % |
| fase materials | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | – |
| fase worldInit | 2,0 (2,0–2,1) | 0,6 (0,6–0,6) | −68 % |
| fase assets | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | +33 % |
| fase worldAround | 2,0 (1,9–2,0) | 2,8 (2,8–2,9) | +45 % |
| fase stations | 0,1 (0,1–0,1) | 0,1 (0,1–0,2) | +2 % |
| fase views | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | +11 % |
| fase prewarm | – | 0,1 (0,1–0,1) | – |
| fase running | 0,0 (0,0–0,1) | 0,1 (0,0–0,1) | +2 % |
| fase firstExposure | 4,5 (4,2–4,6) | 4,4 (4,3–4,5) | −2 % |
| Gedecodeerd volume (MB) | 106 | 53 | −50 % |
| JS-heap bij speelbaar (MB) | 290 | 307 | +6 % |

## ost_cab_mobile · webgl2 · koude start (leeg profiel)

| | v101 (n=5) | v102 (n=5) | verschil (mediaan) |
|---|---|---|---|
| Menu klaar | 1,6 (1,5–1,6) | 1,6 (1,6–1,6) | +0 % |
| Spel klaar (`running`) | 5,7 (5,6–5,9) | 3,3 (3,2–3,3) | −42 % |
| **Speelbaar (eerste beeld)** | 10,1 (10,1–10,4) | 8,1 (8,0–8,1) | −20 % |
| fase route | 0,1 (0,1–0,1) | 0,1 (0,1–0,1) | −3 % |
| fase kits | 0,1 (0,1–0,1) | 0,0 (0,0–0,0) | −78 % |
| fase timetable | 0,2 (0,2–0,2) | 0,2 (0,2–0,2) | −3 % |
| fase trainModels | 0,2 (0,2–0,2) | 0,2 (0,2–0,2) | +7 % |
| fase trafficWarm | 0,2 (0,1–0,2) | 0,1 (0,1–0,2) | −2 % |
| fase renderer | 0,0 (0,0–0,0) | 0,1 (0,1–0,1) | +638 % |
| fase materials | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | – |
| fase worldInit | 2,7 (2,7–2,8) | 0,8 (0,7–0,8) | −72 % |
| fase assets | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | +0 % |
| fase worldAround | 2,0 (1,9–2,0) | 3,1 (3,0–3,1) | +55 % |
| fase stations | 0,2 (0,2–0,2) | 0,2 (0,1–0,2) | −14 % |
| fase views | 0,1 (0,0–0,1) | 0,0 (0,0–0,0) | −53 % |
| fase prewarm | – | 0,1 (0,1–0,1) | – |
| fase running | 0,1 (0,1–0,1) | 0,1 (0,1–0,1) | +0 % |
| fase firstExposure | 4,4 (4,3–4,5) | 4,6 (4,6–4,7) | +5 % |
| Gedecodeerd volume (MB) | 109 | 55 | −49 % |
| JS-heap bij speelbaar (MB) | 290 | 307 | +6 % |

## ost_cab_mobile · webgl2 · warme start (tweede rit in dezelfde sessie, zonder herladen)

| | v101 (n=5) | v102 (n=5) | verschil (mediaan) |
|---|---|---|---|
| Menu klaar | – | – | – |
| Spel klaar (`running`) | 3,5 (3,4–3,5) | 1,8 (1,7–1,8) | −48 % |
| **Speelbaar (eerste beeld)** | 10,0 (9,9–10,1) | 5,9 (5,5–6,0) | −41 % |
| fase route | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | – |
| fase kits | 0,1 (0,0–0,1) | 0,0 (0,0–0,0) | −100 % |
| fase timetable | 0,2 (0,2–0,2) | 0,2 (0,2–0,2) | −2 % |
| fase trainModels | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | – |
| fase trafficWarm | 0,1 (0,1–0,1) | 0,1 (0,1–0,1) | −1 % |
| fase renderer | 0,0 (0,0–0,0) | 0,1 (0,0–0,1) | +588 % |
| fase materials | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | – |
| fase worldInit | 1,8 (1,8–1,8) | 0,4 (0,4–0,4) | −79 % |
| fase assets | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | −25 % |
| fase worldAround | 1,1 (1,1–1,1) | 1,7 (1,6–1,7) | +54 % |
| fase stations | 0,1 (0,1–0,1) | 0,1 (0,1–0,1) | −9 % |
| fase views | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | −14 % |
| fase prewarm | – | 0,0 (0,0–0,0) | – |
| fase running | 0,1 (0,0–0,1) | 0,0 (0,0–0,0) | −74 % |
| fase firstExposure | 6,1 (6,0–6,3) | 3,6 (3,6–3,7) | −41 % |
| Gedecodeerd volume (MB) | 166 | 61 | −63 % |
| JS-heap bij speelbaar (MB) | 290 | 307 | +6 % |

## ost_cab_mobile · webgpu · gecachte route (zelfde profiel, pagina opnieuw geladen)

| | v101 (n=5) | v102 (n=5) | verschil (mediaan) |
|---|---|---|---|
| Menu klaar | 2,1 (2,1–2,2) | 3,0 (2,9–3,1) | +41 % |
| Spel klaar (`running`) | 5,2 (5,1–5,2) | 3,3 (3,2–3,5) | −36 % |
| **Speelbaar (eerste beeld)** | 16,1 (15,8–16,3) | 17,3 (16,8–17,4) | +8 % |
| fase route | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | – |
| fase kits | 0,1 (0,1–0,1) | 0,0 (0,0–0,0) | −93 % |
| fase timetable | 0,2 (0,2–0,2) | 0,2 (0,2–0,2) | +14 % |
| fase trainModels | 0,2 (0,2–0,2) | 0,2 (0,2–0,2) | +3 % |
| fase trafficWarm | 0,1 (0,1–0,1) | 0,1 (0,1–0,1) | +1 % |
| fase renderer | 0,1 (0,1–0,1) | 0,2 (0,2–0,2) | +167 % |
| fase materials | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | – |
| fase worldInit | 2,1 (2,0–2,1) | 0,7 (0,6–0,7) | −68 % |
| fase assets | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | +0 % |
| fase worldAround | 2,2 (2,1–2,2) | 3,1 (3,1–3,3) | +44 % |
| fase stations | 0,1 (0,1–0,2) | 0,1 (0,1–0,1) | −25 % |
| fase views | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | +0 % |
| fase prewarm | – | 0,0 (0,0–0,0) | – |
| fase running | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | +0 % |
| fase firstExposure | 10,9 (10,7–11,1) | 13,9 (13,5–14,0) | +28 % |
| Gedecodeerd volume (MB) | 109 | 55 | −49 % |
| JS-heap bij speelbaar (MB) | 415 | 347 | −16 % |

## ost_cab_mobile · webgpu · koude start (leeg profiel)

| | v101 (n=5) | v102 (n=5) | verschil (mediaan) |
|---|---|---|---|
| Menu klaar | 1,6 (1,6–1,6) | 1,6 (1,6–1,6) | +2 % |
| Spel klaar (`running`) | 6,0 (5,9–6,1) | 3,6 (3,6–3,7) | −41 % |
| **Speelbaar (eerste beeld)** | 17,4 (17,3–17,5) | 17,7 (17,4–18,0) | +1 % |
| fase route | 0,1 (0,1–0,1) | 0,1 (0,1–0,1) | +10 % |
| fase kits | 0,1 (0,1–0,1) | 0,0 (0,0–0,0) | −88 % |
| fase timetable | 0,2 (0,2–0,2) | 0,2 (0,2–0,2) | +5 % |
| fase trainModels | 0,2 (0,2–0,2) | 0,2 (0,2–0,2) | +9 % |
| fase trafficWarm | 0,2 (0,1–0,2) | 0,2 (0,1–0,2) | −1 % |
| fase renderer | 0,1 (0,1–0,1) | 0,2 (0,2–0,2) | +119 % |
| fase materials | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | – |
| fase worldInit | 2,8 (2,7–2,9) | 0,8 (0,8–0,8) | −73 % |
| fase assets | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | +25 % |
| fase worldAround | 2,2 (2,1–2,2) | 3,4 (3,3–3,5) | +55 % |
| fase stations | 0,2 (0,2–0,2) | 0,1 (0,1–0,2) | −17 % |
| fase views | 0,0 (0,0–0,1) | 0,0 (0,0–0,1) | +11 % |
| fase prewarm | – | 0,0 (0,0–0,0) | – |
| fase running | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | +3 % |
| fase firstExposure | 11,4 (11,3–11,5) | 14,0 (13,6–14,2) | +23 % |
| Gedecodeerd volume (MB) | 110 | 58 | −48 % |
| JS-heap bij speelbaar (MB) | 415 | 347 | −16 % |

## ost_cab_mobile · webgpu · warme start (tweede rit in dezelfde sessie, zonder herladen)

| | v101 (n=5) | v102 (n=5) | verschil (mediaan) |
|---|---|---|---|
| Menu klaar | – | – | – |
| Spel klaar (`running`) | 3,8 (3,7–3,9) | 3,0 (2,8–3,1) | −21 % |
| **Speelbaar (eerste beeld)** | 16,2 (15,0–17,9) | 17,5 (16,8–19,0) | +8 % |
| fase route | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | – |
| fase kits | 0,2 (0,2–0,3) | 0,0 (0,0–0,0) | −100 % |
| fase timetable | 0,3 (0,3–0,4) | 0,4 (0,3–0,5) | +44 % |
| fase trainModels | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | – |
| fase trafficWarm | 0,2 (0,1–0,2) | 0,2 (0,2–0,2) | +8 % |
| fase renderer | 0,0 (0,0–0,1) | 0,1 (0,1–0,3) | +775 % |
| fase materials | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | – |
| fase worldInit | 1,8 (1,7–1,9) | 1,0 (0,9–1,1) | −43 % |
| fase assets | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | +0 % |
| fase worldAround | 1,1 (1,1–1,2) | 2,9 (2,7–3,0) | +151 % |
| fase stations | 0,1 (0,1–0,1) | 0,1 (0,1–0,1) | −5 % |
| fase views | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | −9 % |
| fase prewarm | – | 0,0 (0,0–0,0) | – |
| fase running | 0,0 (0,0–0,0) | 0,0 (0,0–0,0) | +0 % |
| fase firstExposure | 12,4 (11,2–14,0) | 14,3 (13,8–15,9) | +15 % |
| Gedecodeerd volume (MB) | 168 | 63 | −63 % |
| JS-heap bij speelbaar (MB) | 415 | 347 | −16 % |

## Overzicht

| Scenario | Renderer | Start | Spel klaar v101 → v102 | Speelbaar v101 → v102 | Volume MB |
|---|---|---|---|---|---|
| kf_chase_high | webgl2 | gecacht | 4,6 → 3,3 s (−28 %) | 15,7 → 14,4 s (−8 %) | 117 → 84 |
| kf_chase_high | webgl2 | koud | 4,8 → 3,5 s (−26 %) | 15,6 → 15,2 s (−2 %) | 119 → 87 |
| kf_chase_high | webgl2 | warm | 3,3 → 2,2 s (−33 %) | 20,5 → 16,9 s (−18 %) | 209 → 144 |
| kf_chase_high | webgpu | gecacht | 4,6 → 3,6 s (−22 %) | 33,6 → 32,2 s (−4 %) | 119 → 87 |
| kf_chase_high | webgpu | koud | 4,8 → 3,8 s (−21 %) | 33,2 → 32,1 s (−4 %) | 122 → 90 |
| kf_chase_high | webgpu | warm | 5,9 → 5,7 s (−5 %) | 43,2 → 29,9 s (−31 %) | 211 → 146 |
| ost_cab_high | webgl2 | gecacht | 6,9 → 4,4 s (−36 %) | 18,3 → 15,1 s (−17 %) | 192 → 121 |
| ost_cab_high | webgl2 | koud | 7,6 → 4,7 s (−39 %) | 19,4 → 15,5 s (−20 %) | 195 → 124 |
| ost_cab_high | webgl2 | warm | 5,1 → 2,8 s (−46 %) | 21,8 → 17,5 s (−20 %) | 337 → 195 |
| ost_cab_high | webgpu | gecacht | 6,6 → 4,5 s (−32 %) | 38,5 → 36,4 s (−5 %) | 195 → 123 |
| ost_cab_high | webgpu | koud | 7,4 → 4,8 s (−36 %) | 39,3 → 36,6 s (−7 %) | 197 → 125 |
| ost_cab_high | webgpu | warm | 7,4 → 5,5 s (−26 %) | 58,2 → 30,3 s (−48 %) | 340 → 197 |
| ost_cab_mobile | webgl2 | gecacht | 4,8 → 3,0 s (−37 %) | 9,3 → 7,5 s (−19 %) | 106 → 53 |
| ost_cab_mobile | webgl2 | koud | 5,7 → 3,3 s (−42 %) | 10,1 → 8,1 s (−20 %) | 109 → 55 |
| ost_cab_mobile | webgl2 | warm | 3,5 → 1,8 s (−48 %) | 10,0 → 5,9 s (−41 %) | 166 → 61 |
| ost_cab_mobile | webgpu | gecacht | 5,2 → 3,3 s (−36 %) | 16,1 → 17,3 s (+8 %) | 109 → 55 |
| ost_cab_mobile | webgpu | koud | 6,0 → 3,6 s (−41 %) | 17,4 → 17,7 s (+1 %) | 110 → 58 |
| ost_cab_mobile | webgpu | warm | 3,8 → 3,0 s (−21 %) | 16,2 → 17,5 s (+8 %) | 168 → 63 |
