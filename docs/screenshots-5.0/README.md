# Voor/na-vergelijking RailWorld 4.0 → 5.0 (20 paren)

Echte opnames uit de draaiende game: geen bewerkte of gegenereerde beelden.
* **Gemaakt met:** `tests/e2e/compare_versions.cjs`. Headless Chromium met SwiftShader-software-rendering, 1100 × 640, profiel Medium, 13:00, helder weer, zonder verkeer.
* **v4:** de opgeleverde `RAILWORLD-EUROPE-4.0.zip`. **v5:** deze versie.
* **Gelijke standpunten:** route, trein, startstation, starttijd en camera zijn per paar identiek.
* **Starttijd:** voor sommige routes start de game bij de eerste dienst na 13:00 uit de dienstregeling (bv. 14:22 Brussel-Zuid). Die tijd is in beide versies gelijk (zie de klok in beeld).
* **Logs:** `v4_log.json` en `v5_log.json`. Er zijn geen JS-fouten in beide runs.
* **Verschillen die geen grafische verbetering zijn**, staan bij de waarnemingen vermeld. Paren 04, 17 en 20 zijn in v5 **slechter** leesbaar door de nieuwe perronoverkappingen. Paren 13–15 (Antwerpen, ondergronds station) zijn in beide versies onbruikbaar als vergelijking.

| # | route | trein | camera | v4 | v5 | waarneming |
|---|---|---|---|---|---|---|
| 01 | oostende-brussel | nmbs_m7 | cab | [v4](v4/v4_01_oostende-brussel_cab.png) | [v5](v5/v5_01_oostende-brussel_cab.png) | Cabine M7 (NMBS-cabine met TBL1+-kastje, DIS) i.p.v. generieke motorwagencabine; GLB-bloembakken op het perron. |
| 02 | oostende-brussel | nmbs_m7 | chase | [v4](v4/v4_02_oostende-brussel_chase.png) | [v5](v5/v5_02_oostende-brussel_chase.png) | Perronoverkappingen (stijl city) nieuw; banken/afvalbakken zijn nu GLB-assets. |
| 03 | oostende-brussel | nmbs_m7 | drone | [v4](v4/v4_03_oostende-brussel_drone.png) | [v5](v5/v5_03_oostende-brussel_drone.png) | Overkappingen zichtbaar van bovenaf. |
| 04 | oostende-brussel | nmbs_m7 | side | [v4](v4/v4_04_oostende-brussel_side.png) | [v5](v5/v5_04_oostende-brussel_side.png) | **Regressie**: camera hangt net boven het nieuwe perrondak, trein verborgen (zie LIMITATIONS). |
| 05 | hamburg-hannover | ice4 | cab | [v4](v4/v4_05_hamburg-hannover_cab.png) | [v5](v5/v5_05_hamburg-hannover_cab.png) |  |
| 06 | hamburg-hannover | ice4 | chase | [v4](v4/v4_06_hamburg-hannover_chase.png) | [v5](v5/v5_06_hamburg-hannover_chase.png) |  |
| 07 | hamburg-hannover | ice4 | drone | [v4](v4/v4_07_hamburg-hannover_drone.png) | [v5](v5/v5_07_hamburg-hannover_drone.png) |  |
| 08 | hamburg-hannover | ice4 | side | [v4](v4/v4_08_hamburg-hannover_side.png) | [v5](v5/v5_08_hamburg-hannover_side.png) |  |
| 09 | brussel-koeln | ice406 | cab | [v4](v4/v4_09_brussel-koeln_cab.png) | [v5](v5/v5_09_brussel-koeln_cab.png) |  |
| 10 | brussel-koeln | ice406 | chase | [v4](v4/v4_10_brussel-koeln_chase.png) | [v5](v5/v5_10_brussel-koeln_chase.png) |  |
| 11 | brussel-koeln | ice406 | drone | [v4](v4/v4_11_brussel-koeln_drone.png) | [v5](v5/v5_11_brussel-koeln_drone.png) |  |
| 12 | brussel-koeln | ice406 | side | [v4](v4/v4_12_brussel-koeln_side.png) | [v5](v5/v5_12_brussel-koeln_side.png) | Brussel-Zuid: overkapping, GLB-bank en -bloembak, geanimeerde reiziger (rechts). |
| 13 | antwerpen-rotterdam | ns_icng | cab | [v4](v4/v4_13_antwerpen-rotterdam_cab.png) | [v5](v5/v5_13_antwerpen-rotterdam_cab.png) | Beide versies: Antwerpen-Centraal ligt in de ondergrondse tunnel; v4 toont alleen mist, v5 het tunnelinterieur (mistcorrectie). Geen bruikbare vergelijking. |
| 14 | antwerpen-rotterdam | ns_icng | chase | [v4](v4/v4_14_antwerpen-rotterdam_chase.png) | [v5](v5/v5_14_antwerpen-rotterdam_chase.png) | Trein ondergronds (tunnel), camera boven maaiveld: in beide versies niet zichtbaar. |
| 15 | antwerpen-rotterdam | ns_icng | drone | [v4](v4/v4_15_antwerpen-rotterdam_drone.png) | [v5](v5/v5_15_antwerpen-rotterdam_drone.png) | Idem; v5 toont meer van de stad door de mistcorrectie. |
| 16 | garmisch-innsbruck | talent2 | cab | [v4](v4/v4_16_garmisch-innsbruck_cab.png) | [v5](v5/v5_16_garmisch-innsbruck_cab.png) |  |
| 17 | garmisch-innsbruck | talent2 | chase | [v4](v4/v4_17_garmisch-innsbruck_chase.png) | [v5](v5/v5_17_garmisch-innsbruck_chase.png) | Overkappingen verbergen de trein vanuit de lage achtervolgcamera. |
| 18 | albula | rhb_allegra | cab | [v4](v4/v4_18_albula_cab.png) | [v5](v5/v5_18_albula_cab.png) |  |
| 19 | albula | rhb_allegra | chase | [v4](v4/v4_19_albula_chase.png) | [v5](v5/v5_19_albula_chase.png) | Overkappingen; trein nog deels zichtbaar. |
| 20 | kobenhavn-odense | dsb_ic3 | chase | [v4](v4/v4_20_kobenhavn-odense_chase.png) | [v5](v5/v5_20_kobenhavn-odense_chase.png) | Overkappingen verbergen de trein vanuit de lage achtervolgcamera. |

## Alleen in 5.0 (`nieuw/`)
Deze opnames hebben geen v4-tegenhanger, omdat de functie in v4 niet bestond:
* `tgv_cab.png`: TGV-cabine met TVM 430, KVB en manipulator, op Paris Nord – Lille-Europe.
* `tgv_ext.png`: TGV, buitenaanzicht.
* `m7_cab.png`: NMBS M7-cabine.
* `m7_ext.png`: M7, buitenaanzicht.
* `st_square.png`, `st_parking.png`, `st_hall.png`, `st_platform.png`, `st_walkers.png`: station Oostende met plein, hal, perron en geanimeerde reizigers (GLB-assets).
* `as_drone.png`, `as_side.png`: assets in het landschap, verspreid volgens het landgebruik.
* `xfer_1_button.png`, `xfer_2_menu.png`, `xfer_3_after.png`: doorreizen van Oostende–Brussel naar Brussel–Keulen zonder hoofdmenu.
