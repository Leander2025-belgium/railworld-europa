# Algemene soepelheid 10.1 tegen 10.2 – gemeten resultaten

Script: `tests/e2e/smooth102.cjs`, profiel `verylow`, 960×540. Per fase 20 s acties (reiziger: tot 120 s).

**Let op:** de metingen draaien in Chromium met SwiftShader (softwarerendering) in een container zonder GPU. Dit zijn **geen hardwarecijfers**.
- WebGL2 tekent hier slechts 3–7 beelden per seconde. Absolute FPS zeggen daarom niets; alleen de verhouding tussen de versies telt.
- WebGPU draait met `?gpuOffscreen`: het beeld wordt buiten beeld gerenderd. De FPS zijn dus niet vergelijkbaar met WebGL2.

Per fase is één run gemeten (n=1). De spreiding tussen identieke runs is groot: zie de nachtherhaling onderaan.

Kolommen:
- FPS;
- 1%-low: de FPS van het gemiddelde van de traagste 1 % beelden;
- p95 en p99: frametijd in ms;
- "lang>200": het aantal blokkades van de hoofdthread langer dan 200 ms;
- "langste": de langste blokkade in ms.

## webgl2

| Fase | 10.1 FPS | 10.2 FPS | 10.1 1%-low | 10.2 1%-low | 10.1 p95/p99 | 10.2 p95/p99 | 10.1 lang>200 / langste | 10.2 lang>200 / langste | actie gebeurd (10.2) |
|---|---|---|---|---|---|---|---|---|---|
| Rust op het perron | 3.9 | 4.9 | 0.9 | 0.9 | 462.2/1134.6 | 370.5/1064.7 | 78 / 923 | 3 / 891 |  |
| RailPhone openen/sluiten | 3.7 | 4.7 | 0.9 | 0.9 | 470.8/1145.5 | 371.5/1066.4 | 81 / 924 | 3 / 894 | opens=10 |
| Instellingen in het spel (pauzemenu + bediening) | 3.7 | 4.9 | 0.9 | 1 | 468.3/1143.5 | 367.4/1033.8 | 82 / 920 | 2 / 864 | dialogsSeen=10 |
| Machinist ↔ door de trein lopen | 3.1 | 3.7 | 0.8 | 0.9 | 711.4/1322.5 | 618.4/1081.9 | 65 / 1020 | 63 / 898 | timesWalking=6 |
| Regen | 3.2 | 4.4 | 0.8 | 0.9 | 570.2/1248.4 | 411.6/1072.8 | 65 / 975 | 90 / 888 | weather=lightRain |
| Sneeuw | 3.1 | 4.1 | 0.8 | 0.9 | 571/1255.2 | 420.8/1127.2 | 62 / 976 | 83 / 928 | weather=snow |
| Nacht (wissel naar 22:30) | 3.1 | 4.3 | 0.8 | 0.9 | 577.2/1252.8 | 421.3/1121.5 | 66 / 976 | 88 / 930 |  |
| Achtergrondtaken (autosave + 4× tijd) | 3.1 | 4.2 | 0.8 | 0.9 | 577/1255 | 424.2/1080.2 | 73 / 980 | 94 / 932 | autosaves=5 |
| Druk station (Brussel-Zuid, spits, 2e rit) | 2.7 | 3.7 | 0.2 | 0.3 | 495.3/1521.2 | 405.2/1091.5 | 110 / 4129 | 125 / 2193 | warmStart=True |
| Reiziger: instappen/overstapknop | 5 | 6.9 | 0.6 | 0.8 | 384.4/1030.6 | 255.4/915 | 49 / 2014 | 25 / 1911 | boards=1, alights=0, transferButton=3 |

## webgpu

| Fase | 10.1 FPS | 10.2 FPS | 10.1 1%-low | 10.2 1%-low | 10.1 p95/p99 | 10.2 p95/p99 | 10.1 lang>200 / langste | 10.2 lang>200 / langste | actie gebeurd (10.2) |
|---|---|---|---|---|---|---|---|---|---|
| Rust op het perron | 59.5 | 59.7 | 19.9 | 20.6 | 24.9/40.2 | 29.8/40.9 | 0 / 89 | 0 / 66 |  |
| RailPhone openen/sluiten | 59.5 | 59.8 | 21.3 | 22.8 | 25.8/36 | 28.1/40.4 | 0 / 67 | 0 / 0 | opens=15 |
| Instellingen in het spel (pauzemenu + bediening) | 34.1 | 34.4 | 8.2 | 7.9 | 100.8/113 | 102/115.2 | 0 / 62 | 0 / 55 | dialogsSeen=18 |
| Machinist ↔ door de trein lopen | 51.8 | 51.4 | 5.3 | 6.7 | 32/84.8 | 38/99.1 | 1 / 843 | 2 / 370 | timesWalking=7 |
| Regen | 59.4 | 58.7 | 19.3 | 18 | 27.1/38 | 32/45.6 | 0 / 75 | 0 / 75 | weather=lightRain |
| Sneeuw | 59.3 | 58.9 | 19.6 | 19.1 | 28.1/38.6 | 29.6/43.1 | 0 / 65 | 0 / 54 | weather=snow |
| Nacht (wissel naar 22:30) | 59.2 | 52.9 | 19.6 | 4.3 | 26.4/41 | 27.9/42.2 | 0 / 65 | 1 / 2034 |  |
| Achtergrondtaken (autosave + 4× tijd) | 59.4 | 57.5 | 21 | 17.1 | 28.1/41.1 | 34.8/47.3 | 0 / 0 | 0 / 53 | autosaves=5 |
| Druk station (Brussel-Zuid, spits, 2e rit) | 53.8 | 55 | 2.4 | 10.8 | 23.1/39.3 | 28.4/48.3 | 9 / 2741 | 8 / 2866 | warmStart=True |
| Reiziger: instappen/overstapknop | 20.6 | 20.2 | 7 | 6.9 | 106.9/117.1 | 108.3/120.6 | 6 / 453 | 4 / 590 | boards=1, alights=0, transferButton=3 |

## Nachtwissel herhaald (WebGPU, 2× per versie)

| Run | 10.1 langste blokkade | 10.2 langste blokkade |
|---|---|---|
| 1 | 1314 ms | 2005 ms |
| 2 | 2067 ms | 57 ms |

De wissel naar nacht geeft in **beide** versies af en toe een blokkade van 1,3–2,1 s. Waarschijnlijk is dat het opbouwen van de verlichting. Het is geen nieuwe fout van 10.2, maar wel een **open punt**.

## Wat niet of maar deels gemeten is
- **Uitstappen**: niet bereikt. In de meettijd kwam de trein niet tot stilstand bij de volgende stop; `alights` = 0 in beide versies. Instappen gebeurde wel echt, via een open deur.
- **Van de straat naar het perron**: de meting verplaatst de speler direct naar het station. Het wandelen zelf is niet gemeten.
- **Internationale wereldwissels**: niet in dit script. Zie de seamless-tests (`seamcross100`, `seamdrive_rc2`) in de eindvalidatie.
- **Overstappen**: alleen het openen van het overstapmenu is gemeten, niet een volledige overstap naar een andere trein.
- **Instellingen**: in 10.1 bestaat het venster 'Bediening aanpassen' niet in dezelfde vorm. Daar is alleen het pauzemenu gemeten.
