# v5/v6-vergelijkingsparen (6.0)

Echte opnames, geen bewerkingen behalve verkleinen en naast elkaar zetten. Links staat v5.0 (commit 5ab7a9c, als git-worktree), rechts v6.0. Beide zijn gemaakt met `SET=v6 node tests/e2e/compare_versions.cjs <spelmap> <uitmap> <label>`, met dezelfde route, trein, startstation, tijd, weer en camera. Beide draaiden in Chromium met SwiftShader (software-rendering) op 6 december 2026.

| Paar | Standpunt | Wat er te zien is |
|---|---|---|
| 01 | ICE 406, Brussel-Zuid, cabine | v6: eigen ICE-cabine op de schuine voorruit van het GLB-model; toetsenbalk onderaan. |
| 02 | ICE 406, Brussel-Zuid, achtervolgcamera | v6: GLB-model van de ICE 3 in plaats van het procedurele model (zie de opname zelf voor hoe groot het verschil is). |
| 03 | TGV Duplex, Paris Nord, cabine | v6: TGV-cabine met analoge klokken en ampèremeter. |
| 04 | TGV Duplex, Paris Nord, achtervolgcamera | v6: GLB-model van de TGV Duplex (zie de opname zelf voor hoe groot het verschil is). |
| 05 | M7, Oostende, cabine | v6: M7-cabine met ETCS-DMI. |
| 06 | M7, Oostende, achtervolgcamera | v6: andere, open perronoverkapping (stationsstijl van het nieuwe Oostende). Het GLB-model van de M7 verschilt van bovenaf weinig. |
| 07 | Oostende, luchtopname | **Nauwelijks verschil** vanuit dit standpunt. Het nieuwe stationsgebouw staat aan de kopzijde, buiten beeld. Zie `bewijs/station_oostende_aerial.png`. |
| 08 | Oostende, kopzijde | v6: het nieuwe stationsgebouw (middenpaviljoen met leien dak) is klein in de verte te zien; v5 heeft daar niets. Van dichterbij: `bewijs/station_oostende_*.png`. |
| 11 | Liège-Guillemins, luchtopname | v6: wit stalen en glazen gewelf over de sporen; v5: generieke perronoverkappingen en een bakstenen blok. |
| 12 | Liège-Guillemins, perron | v6: onder het gewelf. |
| 13 | Frankfurt (Main) Hbf, luchtopname | **Zwak paar:** de mist van de zichtafstand verbergt het grootste deel. De hallen zijn in v6 vaag zichtbaar. Zie `bewijs/station_frankfurt-main-hbf_aerial.png`. |
| 15 | Frankfurt (Main) Hbf, perron | v6: onder de tongewelfhallen. |

**Niet opgenomen:**
* Paar 14 (Frankfurt, kopzijde): de camera stond in beide versies in een OSM-gebouw. Het standpunt is mislukt.
* Paren 09 en 10 (M7-interieur beneden- en bovendek): het interieur bestaat alleen in reizigers- en conducteursmodus, terwijl `compare_versions.cjs` in machinistenmodus draait. Er is dus geen v5/v6-paar. Het v6-interieur staat in `bewijs/m7_interior_*.png` (gemaakt met `tests/e2e/cabs.cjs`).

**Toetsenbalk:** in een deel van de v6-opnames overlapt de balk het infopaneel linksonder. Die opnames zijn gemaakt vóór de correctie (commit 542031e), die tijdens de reeks is doorgevoerd. In de latere opnames staat het paneel erboven.
