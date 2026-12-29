# Vergelijkingsbeelden 9.8 – 10.0 RC2 – 10.1

## Hoe gemaakt
- Opnametool: `tests/e2e/compare98.cjs` van 10.1, met dezelfde scènelijst (`SCJSON`) voor elke versie.
- Elke versie draaide in een eigen werkboom:
  - 9.8: `main`, commit 5c76659;
  - RC2: commit f6d57fa;
  - 10.1: deze branch.
- Profiel Hoog, 13:00 en 22:30, in WebGL2 én WebGPU.
- Rendering: SwiftShader. Dat is softwarerendering, geen hardware.
- Elk beeld toont drie panelen naast elkaar: 9.8 | RC2 | 10.1.
- Getal in de tabel: het gemiddelde absolute pixelverschil (0–255) tegenover 10.1, berekend op 480×270.

## Uitkomst
- **10.1 ziet er vrijwel hetzelfde uit als RC2.** Het verschil is in WebGL2 en WebGPU meestal 0–5 op 255. Het komt van wolken,
  rijdend verkeer en de HUD.
  - De geheugen- en renderwerken van 10.1 veranderen het beeld niet zichtbaar. Dat was ook de bedoeling. Het gaat om:
    - schaduwproxy's;
    - Int8-normalen;
    - CPU-kopieën die na upload worden vrijgegeven;
    - GTAO die de diepte van de hoofdpass hergebruikt.
  - Uitschieters:
    - Paris Nord (WebGL2, 10,8): wolken en verkeer. De knop "Overstappen" toont 2 in plaats van 1, door de nieuwe
      Londen-aansluiting.
    - Brugge luchtbeeld (WebGPU, 17,8): de camera staat iets verschoven door het streamen. De inhoud is dezelfde.
- **WebGPU 's nachts:** in 10.1 is het beeld bij de start iets helderder dan in RC2. De eerste lichtmeting geldt nu meteen; dat is
  de 10.1-oplossing voor de zwarte tunnelstarts. Na enkele seconden is RC2 even helder.
- **Tegenover 9.8** zijn de RC2-correcties zichtbaar. Voorbeelden:
  - de perronkap van Brugge is niet meer rood en dicht;
  - de nachtlucht is nieuw: de maan van 9.8 staat op dit tijdstip niet meer in beeld.
- Grafische nieuwigheden van 10.1 zitten niet in deze vaste standpunten, want 10.1 bracht vooral netwerk en stabiliteit. Beelden van de nieuwe
  routes (Kanaaltunnel/St Pancras, Strasbourg, Karlsruhe, Barcelona, Den Haag C) in beide renderers staan in
  `screenshots-10.1/nieuwe-routes/`. Die routes bestaan niet in 9.8 of RC2.

## Tabel

| Beeld | WebGL2 9.8↔10.1 | WebGL2 RC2↔10.1 | WebGPU 9.8↔10.1 | WebGPU RC2↔10.1 | Beelden |
|---|---|---|---|---|---|
| 01_oostende-brussel_cab | 11.2 | 2.0 | 12.2 | 0.2 | [WebGL2](screenshots-10.1/vergelijking/webgl2/01_oostende-brussel_cab.jpg) · [WebGPU](screenshots-10.1/vergelijking/webgpu/01_oostende-brussel_cab.jpg) |
| 02_oostende-brussel_chase | 7.4 | 3.5 | 8.3 | 1.9 | [WebGL2](screenshots-10.1/vergelijking/webgl2/02_oostende-brussel_chase.jpg) · [WebGPU](screenshots-10.1/vergelijking/webgpu/02_oostende-brussel_chase.jpg) |
| 03_oostende-brussel_tr-front | 5.5 | 2.4 | 9.9 | 1.6 | [WebGL2](screenshots-10.1/vergelijking/webgl2/03_oostende-brussel_tr-front.jpg) · [WebGPU](screenshots-10.1/vergelijking/webgpu/03_oostende-brussel_tr-front.jpg) |
| 04_oostende-brussel_st-oostende-platform | 9.2 | 1.5 | 12.2 | 1.4 | [WebGL2](screenshots-10.1/vergelijking/webgl2/04_oostende-brussel_st-oostende-platform.jpg) · [WebGPU](screenshots-10.1/vergelijking/webgpu/04_oostende-brussel_st-oostende-platform.jpg) |
| 05_oostende-brussel_st-oostende-aerial | 7.7 | 1.1 | 9.8 | 1.6 | [WebGL2](screenshots-10.1/vergelijking/webgl2/05_oostende-brussel_st-oostende-aerial.jpg) · [WebGPU](screenshots-10.1/vergelijking/webgpu/05_oostende-brussel_st-oostende-aerial.jpg) |
| 06_oostende-brussel_st-brugge-platform | 38.9 | 0.4 | 34.2 | 0.1 | [WebGL2](screenshots-10.1/vergelijking/webgl2/06_oostende-brussel_st-brugge-platform.jpg) · [WebGPU](screenshots-10.1/vergelijking/webgpu/06_oostende-brussel_st-brugge-platform.jpg) |
| 07_oostende-brussel_st-brugge-aerial | 17.6 | 0.2 | 26.4 | 17.8 | [WebGL2](screenshots-10.1/vergelijking/webgl2/07_oostende-brussel_st-brugge-aerial.jpg) · [WebGPU](screenshots-10.1/vergelijking/webgpu/07_oostende-brussel_st-brugge-aerial.jpg) |
| 08_koeln-frankfurt_st-frankfurt-main-hbf-head | 5.7 | 0.6 | 10.4 | 0.1 | [WebGL2](screenshots-10.1/vergelijking/webgl2/08_koeln-frankfurt_st-frankfurt-main-hbf-head.jpg) · [WebGPU](screenshots-10.1/vergelijking/webgpu/08_koeln-frankfurt_st-frankfurt-main-hbf-head.jpg) |
| 09_koeln-frankfurt_st-frankfurt-main-hbf-aerial | 6.9 | 1.1 | 8.2 | 4.2 | [WebGL2](screenshots-10.1/vergelijking/webgl2/09_koeln-frankfurt_st-frankfurt-main-hbf-aerial.jpg) · [WebGPU](screenshots-10.1/vergelijking/webgpu/09_koeln-frankfurt_st-frankfurt-main-hbf-aerial.jpg) |
| 10_paris-lille_st-paris-nord-head | 7.6 | 10.8 | 7.1 | 0.1 | [WebGL2](screenshots-10.1/vergelijking/webgl2/10_paris-lille_st-paris-nord-head.jpg) · [WebGPU](screenshots-10.1/vergelijking/webgpu/10_paris-lille_st-paris-nord-head.jpg) |
| 11_paris-lille_st-paris-nord-aerial | 7.6 | 4.9 | 8.1 | 1.2 | [WebGL2](screenshots-10.1/vergelijking/webgl2/11_paris-lille_st-paris-nord-aerial.jpg) · [WebGPU](screenshots-10.1/vergelijking/webgpu/11_paris-lille_st-paris-nord-aerial.jpg) |
| 12_paris-lille_cab | 13.5 | 3.8 | 13.3 | 0.7 | [WebGL2](screenshots-10.1/vergelijking/webgl2/12_paris-lille_cab.jpg) · [WebGPU](screenshots-10.1/vergelijking/webgpu/12_paris-lille_cab.jpg) |
| 13_rotterdam-amsterdam_st-amsterdam-centraal-aerial | 6.0 | 1.7 | 13.9 | 0.1 | [WebGL2](screenshots-10.1/vergelijking/webgl2/13_rotterdam-amsterdam_st-amsterdam-centraal-aerial.jpg) · [WebGPU](screenshots-10.1/vergelijking/webgpu/13_rotterdam-amsterdam_st-amsterdam-centraal-aerial.jpg) |
| 14_oostende-brussel_cab | 11.2 | 2.4 | 9.9 | 0.0 | [WebGL2](screenshots-10.1/vergelijking/webgl2/14_oostende-brussel_cab.jpg) · [WebGPU](screenshots-10.1/vergelijking/webgpu/14_oostende-brussel_cab.jpg) |
| 15_oostende-brussel_chase | 13.3 | 1.7 | 10.2 | 4.0 | [WebGL2](screenshots-10.1/vergelijking/webgl2/15_oostende-brussel_chase.jpg) · [WebGPU](screenshots-10.1/vergelijking/webgpu/15_oostende-brussel_chase.jpg) |

## 10.0.2 (productie) ↔ 10.1: reizigersinterieurs

**Hoe gemaakt.** Ik heb hetzelfde script (`tests/e2e/te7shots101.cjs`) gedraaid op de 10.0.2-code (`hotfix-10.0.2`, d8b451c) en op de 10.1-code. Instellingen: WebGL2 (SwiftShader, software), Oostende–Brussel, 13:00, zomer, helder. In beide versies stonden dezelfde trein, hetzelfde rijtuig, hetzelfde dek en dezelfde camerapositie.
- De weergavecode van 10.0.2 en RC2 verschilt alleen in `backend.js` (3 regels) en `packs.js`. De beelden 9.8 | RC2 | 10.1 hierboven gelden dus ook voor 10.0.2 (exterieur, stations, landschap).
- Ruwe gegevens:
  - `docs/tests-10.1/te7/vergelijking-1002/te7shots_op_1002_webgl2.json`;
  - `docs/tests-10.1/te7/te7shots101_webgl2.json`.
- Beelden: `docs/screenshots-10.1/vergelijking-1002/interieurs/*_1002-vs-101.jpg` (links 10.0.2, rechts 10.1), plus de tabel `vergelijking.json`.
- Beide runs: 15/15 beelden, geen JS-fouten, geen zwarte beelden.

**Correctie aan het script (29-12).** De actie `walk` schakelt aan en uit. Bij het tweede beeld van dezelfde trein ging de speler daardoor terug naar de cabine. De eerder vastgelegde 10.1-beelden 01 (TGV Duplex, rijtuig 5) en 04 (M6, benedendek) toonden dus de stuurpost in plaats van het reizigersinterieur. Het script roept `walk` nu alleen aan wanneer de speler nog niet loopt. De beelden zijn opnieuw gemaakt. De criteria zijn ongewijzigd: zitplaatsen > 0 en geen zwart beeld.

| # | Trein | Rijtuig/dek | 10.0.2 | 10.1 |
|---|---|---|---|---|
| 00 | TGV Duplex | 1 / boven | ice1st, 33 zitpl. (31 1e + 2 2e), wc 1 | dosto1, 30 zitpl. (30 1e), wc 1: echte dubbeldeks 1e klas |
| 01–02 | TGV Duplex | 5 / beneden, boven | dosto, **4 zitpl.**, geen wc | dosto, 42 zitpl., wc 1 |
| 03–04 | NMBS M6 | 2 / boven, beneden | dosto, 56 zitpl. (alleen 2e), geen wc | 48 zitpl. (20 1e + 28 2e), wc 1 |
| 05 | NS VIRM | 1 / boven | 56 zitpl. (alleen 2e), geen wc | 48 zitpl. (20 1e + 28 2e), wc 1 |
| 06 | NS ICNG | 0 | regio, 32 zitpl. (alleen 2e) | 25 zitpl. (21 1e + 4 2e): stuurstand met 1e klas |
| 07 | NMBS AM08 | 0 | regio, 56 zitpl. (alleen 2e) | 46 zitpl. (30 1e + 16 2e) |
| 08 | NMBS AM96 | 0 | regio, 32 zitpl. (alleen 2e) | 25 zitpl. (21 1e + 4 2e) |
| 09 | FLIRT | 0 | regio, 40 zitpl. (alleen 2e) | 32 zitpl. (24 1e + 8 2e) |
| 10–14 | ICE 3, ICE 4, Eurostar e320, Railjet, M7 | – | ongewijzigd | ongewijzigd (die waren al in 10.0 vernieuwd) |

**Wat het laat zien.**
- In 10.1 hebben de gemengde rijtuigen een echte scheiding tussen 1e en 2e klas, en hebben de dubbeldeksrijtuigen een toilet.
- De TGV Duplex heeft in rijtuig 5 nu volledige zitrijen in plaats van 4 losse stoelen.
- Er zijn minder zitplaatsen in de gemengde rijtuigen, omdat 1e klas ruimer is ingedeeld.

**Open punt (zichtbaar op beeld 01) – opgelost op 29-12.** Het benedendek van het TGV Duplex-rijtuig toonde een donker plafond (de onderkant van de bovenvloer) zonder plafondverlichting. Het benedendek van dubbeldeksrijtuigen met de interieurkit heeft nu een vlak plafond met twee lichtlijnen (zie TRAINS-10.1, gemeten met het criterium `ceilLit` in `tests/e2e/te7shots101.cjs`). Beeld 01 hierboven is vóór de fix gemaakt; de nieuwe beelden staan in de eindvalidatie.
